/**
 * One thread's stack and a garbage-collected heap, inside a process's virtual address space.
 *
 * Modelled:
 * - each call pushes a frame holding the method's local variables; a return pops it, and its
 *   locals are gone. The stack has a fixed size; a call that does not fit fails with a
 *   StackOverflowError, which propagates up and pops the frames above main (main catches it);
 * - objects are allocated on the heap and referenced from locals. An object outlives the frame
 *   that created it if a reference to it is returned. An object no longer reachable from any
 *   frame stays in memory until the collector runs; the collector here marks from the frames,
 *   frees the rest and compacts the survivors to the start of the heap;
 * - the process reserves address ranges for the stack and the heap up front (virtual size), but
 *   a 4 KiB page becomes resident only when it is first touched (a page fault). Freed heap pages
 *   stay resident: the collector reuses them rather than returning them to the operating system.
 *
 * Simplified: tiny sizes (a 16 KiB stack, a 64 KiB heap, 1 KiB frames, 3 KiB objects), one
 * thread, no object-to-object references, no generations, and addresses chosen for readability.
 * Real JVMs differ in when they return memory to the operating system. Pure.
 */
import type { SimModel } from './core'
import type { SimDefinition } from './registry'

export const PAGE = 4096
export const STACK_TOP = 0x40000
export const STACK_LIMIT = 16 * 1024
export const HEAP_BASE = 0x10000
export const HEAP_LIMIT = 64 * 1024
export const FRAME = 1024
export const OBJECT = 3072

export interface MemoryConfig {
  /** Label prefix for allocated objects. */
  objectLabel: string
}

export interface Frame {
  method: string
  /** Lowest address of the frame; it occupies [base, base + FRAME). */
  base: number
  locals: Record<string, string | null>
}

export interface HeapObject {
  id: string
  addr: number
  size: number
  freed: boolean
}

export interface MemoryState {
  objectLabel: string
  frames: Frame[]
  objects: HeapObject[]
  heapTop: number
  /** Resident pages, by page number. */
  resident: number[]
  faults: number
  nextId: number
  errors: string[]
  gcRuns: number
}

export type MemoryAction =
  | { type: 'call'; method: string }
  | { type: 'return' }
  | { type: 'return-object' }
  | { type: 'new'; local: string }
  | { type: 'drop'; local: string }
  | { type: 'gc' }

export interface MemoryObservation {
  virtualBytes: number
  residentBytes: number
  stackUsed: number
  liveBytes: number
  /** Objects still in memory but reachable from no frame. */
  unreachable: string[]
  reachable: string[]
}

const hex = (n: number) => `0x${n.toString(16)}`
const pagesOf = (from: number, to: number) => {
  const out: number[] = []
  for (let p = Math.floor(from / PAGE); p <= Math.floor((to - 1) / PAGE); p++) out.push(p)
  return out
}

function touch(s: MemoryState, from: number, to: number): { resident: number[]; faults: number; fresh: number[] } {
  const fresh = pagesOf(from, to).filter((p) => !s.resident.includes(p))
  return { resident: [...s.resident, ...fresh].sort((a, b) => a - b), faults: s.faults + fresh.length, fresh }
}

const faultNote = (fresh: number[]) =>
  fresh.length ? ` First touch of page ${fresh.map(hex).join(', ')}: a page fault makes it resident.` : ''

function reachableIds(s: MemoryState): Set<string> {
  return new Set(s.frames.flatMap((f) => Object.values(f.locals).filter((v): v is string => v !== null)))
}

export const memoryModel: SimModel<MemoryConfig, MemoryState, MemoryAction, MemoryObservation> = {
  id: 'process-memory',

  init(config) {
    const base = STACK_TOP - FRAME
    return {
      objectLabel: config.objectLabel,
      frames: [{ method: 'main', base, locals: {} }],
      objects: [],
      heapTop: HEAP_BASE,
      resident: pagesOf(base, STACK_TOP),
      faults: 1,
      nextId: 1,
      errors: [],
      gcRuns: 0,
    }
  },

  apply(s, a) {
    const top = s.frames.at(-1)!
    switch (a.type) {
      case 'call': {
        const base = top.base - FRAME
        if (base < STACK_TOP - STACK_LIMIT) {
          const frames = s.frames.slice(0, 1)
          return {
            ok: true,
            state: { ...s, frames, errors: [...s.errors, 'StackOverflowError'] },
            events: [
              `Calling ${a.method} needs ${FRAME} more bytes of stack, but the stack's ${STACK_LIMIT / 1024} KiB are used up: StackOverflowError.`,
              `The error propagates up the stack, popping the ${s.frames.length - 1} frames above main and their locals; in this model main catches it.`,
            ],
          }
        }
        const t = touch(s, base, top.base)
        return {
          ok: true,
          state: {
            ...s,
            frames: [...s.frames, { method: a.method, base, locals: {} }],
            resident: t.resident,
            faults: t.faults,
          },
          events: [
            `Call ${a.method}: a ${FRAME}-byte frame is pushed at ${hex(base)}, below ${top.method}'s.${faultNote(t.fresh)}`,
          ],
        }
      }
      case 'return':
      case 'return-object': {
        if (s.frames.length === 1) return { ok: false, reason: 'main has nothing to return to.' }
        const caller = s.frames.at(-2)!
        const refs = Object.values(top.locals).filter((v): v is string => v !== null)
        if (a.type === 'return-object') {
          const obj = refs.at(-1)
          if (!obj) return { ok: false, reason: `${top.method} holds no object to return.` }
          return {
            ok: true,
            state: {
              ...s,
              frames: [...s.frames.slice(0, -2), { ...caller, locals: { ...caller.locals, result: obj } }],
            },
            events: [
              `${top.method} returns ${obj} to ${caller.method}, which stores the reference in result. The frame is popped; the object stays reachable.`,
            ],
          }
        }
        return {
          ok: true,
          state: { ...s, frames: s.frames.slice(0, -1) },
          events: [
            `${top.method} returns and its frame is popped.${refs.length ? ` ${refs.join(', ')} ${refs.length === 1 ? 'is' : 'are'} still on the heap, but no frame refers to ${refs.length === 1 ? 'it' : 'them'} any more.` : ''}`,
          ],
        }
      }
      case 'new': {
        if (s.heapTop + OBJECT > HEAP_BASE + HEAP_LIMIT) {
          // As a JVM does, collect before giving up.
          const g = memoryModel.apply(s, { type: 'gc' })
          if (!g.ok) return g
          if (g.state.heapTop + OBJECT > HEAP_BASE + HEAP_LIMIT)
            return {
              ok: true,
              state: { ...g.state, errors: [...g.state.errors, 'OutOfMemoryError'] },
              events: [
                'The heap is full, so the collector runs first.',
                ...g.events,
                'Still no room for the object: OutOfMemoryError.',
              ],
            }
          const after = memoryModel.apply(g.state, a)
          if (!after.ok) return after
          return {
            ok: true,
            state: after.state,
            events: ['The heap is full, so the collector runs first.', ...g.events, ...after.events],
          }
        }
        const id = `${s.objectLabel}#${s.nextId}`
        const t = touch(s, s.heapTop, s.heapTop + OBJECT)
        return {
          ok: true,
          state: {
            ...s,
            objects: [...s.objects, { id, addr: s.heapTop, size: OBJECT, freed: false }],
            heapTop: s.heapTop + OBJECT,
            nextId: s.nextId + 1,
            frames: [...s.frames.slice(0, -1), { ...top, locals: { ...top.locals, [a.local]: id } }],
            resident: t.resident,
            faults: t.faults,
          },
          events: [
            `new: ${id} (${OBJECT} bytes) is allocated on the heap at ${hex(s.heapTop)}; the local ${a.local} in ${top.method} holds a reference to it.${faultNote(t.fresh)}`,
          ],
        }
      }
      case 'drop': {
        if (!top.locals[a.local]) return { ok: false, reason: `${top.method} has no reference in ${a.local}.` }
        return {
          ok: true,
          state: { ...s, frames: [...s.frames.slice(0, -1), { ...top, locals: { ...top.locals, [a.local]: null } }] },
          events: [`${a.local} = null in ${top.method}. ${top.locals[a.local]} is still on the heap.`],
        }
      }
      case 'gc': {
        const live = reachableIds(s)
        const survivors = s.objects.filter((o) => !o.freed && live.has(o.id))
        const freed = s.objects.filter((o) => !o.freed && !live.has(o.id))
        let addr = HEAP_BASE
        const moved = survivors.map((o) => {
          const n = { ...o, addr }
          addr += o.size
          return n
        })
        return {
          ok: true,
          state: { ...s, objects: moved, heapTop: addr, gcRuns: s.gcRuns + 1 },
          events: [
            `The collector marks everything reachable from the stack frames: ${survivors.map((o) => o.id).join(', ') || 'nothing'}.`,
            `${freed.length ? `It frees ${freed.map((o) => o.id).join(', ')} and` : 'Nothing to free; it'} compacts the survivors to the start of the heap. The heap pages stay resident.`,
          ],
        }
      }
    }
  },

  observe(s) {
    const live = reachableIds(s)
    const inHeap = s.objects.filter((o) => !o.freed)
    return {
      virtualBytes: STACK_LIMIT + HEAP_LIMIT,
      residentBytes: s.resident.length * PAGE,
      stackUsed: STACK_TOP - s.frames.at(-1)!.base,
      liveBytes: inHeap.reduce((a, o) => a + o.size, 0),
      unreachable: inHeap.filter((o) => !live.has(o.id)).map((o) => o.id),
      reachable: inHeap.filter((o) => live.has(o.id)).map((o) => o.id),
    }
  },

  invariants(s) {
    const out: string[] = []
    s.frames.forEach((f, i) => {
      if (f.base !== STACK_TOP - FRAME * (i + 1)) out.push(`frame ${f.method} is not where the stack puts it`)
    })
    if (STACK_TOP - s.frames.at(-1)!.base > STACK_LIMIT) out.push('the stack exceeds its limit')
    const ids = new Set(s.objects.map((o) => o.id))
    for (const r of reachableIds(s)) if (!ids.has(r)) out.push(`a local refers to ${r}, which no longer exists`)
    const sorted = [...s.objects].sort((a, b) => a.addr - b.addr)
    sorted.forEach((o, i) => {
      if (i > 0 && o.addr < sorted[i - 1]!.addr + sorted[i - 1]!.size) out.push('two objects overlap')
      if (o.addr + o.size > s.heapTop) out.push('an object lies above the allocation pointer')
    })
    for (const p of pagesOf(HEAP_BASE, Math.max(s.heapTop, HEAP_BASE + 1)))
      if (s.heapTop > HEAP_BASE && !s.resident.includes(p)) out.push('an allocated page is not resident')
    return out
  },

  actions(s) {
    const top = s.frames.at(-1)!
    const out: MemoryAction[] = [
      { type: 'call', method: `m${s.frames.length}` },
      { type: 'new', local: `o${Object.keys(top.locals).length + 1}` },
      { type: 'gc' },
    ]
    if (s.frames.length > 1) out.push({ type: 'return' })
    if (s.frames.length > 1 && Object.values(top.locals).some((v) => v)) out.push({ type: 'return-object' })
    for (const [k, v] of Object.entries(top.locals)) if (v) out.push({ type: 'drop', local: k })
    return out
  },

  describe(a) {
    switch (a.type) {
      case 'call':
        return `Call ${a.method}()`
      case 'return':
        return 'Return'
      case 'return-object':
        return 'Return the newest object'
      case 'new':
        return `${a.local} = new object`
      case 'drop':
        return `${a.local} = null`
      case 'gc':
        return 'Run the garbage collector'
    }
  },
}

const call = (method: string): MemoryAction => ({ type: 'call', method })
const alloc = (local: string): MemoryAction => ({ type: 'new', local })

export const definition: SimDefinition<MemoryConfig, MemoryState, MemoryAction, MemoryObservation> = {
  model: memoryModel,
  scenarios: [
    {
      id: 'frames-and-objects',
      title: 'Frames come and go; objects wait for the collector',
      goal: 'Locals live in stack frames and vanish on return; the objects they pointed to stay on the heap until a collection finds them unreachable.',
      run: {
        config: { objectLabel: 'Order' },
        actions: [
          call('handle'),
          alloc('order'),
          call('price'),
          { type: 'return' },
          { type: 'return' },
          { type: 'gc' },
        ],
      },
      narration: [
        'main calls handle(): a new frame.',
        'handle creates an Order; its local order refers to it.',
        'handle calls price(): another frame, below.',
        'price returns: its frame is popped.',
        'handle returns: its frame and the local order are gone. Order#1 is still on the heap, unreachable.',
        'The collector runs and frees Order#1.',
      ],
    },
    {
      id: 'object-escapes',
      title: 'An object that outlives its frame',
      goal: 'Returning a reference lets an object outlive the method that created it; the collector keeps it as long as some frame refers to it.',
      run: {
        config: { objectLabel: 'Order' },
        actions: [call('create'), alloc('order'), { type: 'return-object' }, { type: 'gc' }],
      },
      narration: [
        'main calls create().',
        'create allocates Order#1.',
        'create returns the reference; main stores it in result.',
        'The collector runs: main still refers to Order#1, so it survives.',
      ],
    },
    {
      id: 'stack-overflow',
      title: 'Recursion without a base case',
      goal: 'Every call needs stack space; a fixed-size stack runs out after a bounded depth, however much heap is free.',
      run: { config: { objectLabel: 'Node' }, actions: Array.from({ length: 16 }, () => call('recurse')) },
      narration: [
        ...Array.from(
          { length: 15 },
          (_, i) => `Call recurse(), depth ${i + 1}: ${i + 2} KiB of the 16 KiB stack in use.`,
        ),
        'One more call does not fit: StackOverflowError. The error propagates up and the frames above main are popped.',
      ],
    },
    {
      id: 'virtual-vs-resident',
      title: 'Reserved, resident and freed memory',
      goal: 'A process reserves far more address space than it touches; pages become resident on first use and stay resident after the objects in them are freed.',
      run: {
        config: { objectLabel: 'Buffer' },
        actions: [
          alloc('a'),
          alloc('b'),
          alloc('c'),
          { type: 'drop', local: 'a' },
          { type: 'drop', local: 'b' },
          { type: 'gc' },
        ],
      },
      narration: [
        'Allocate Buffer#1: the first heap page is touched and becomes resident.',
        'Buffer#2 spills into a second page: another page fault.',
        'Buffer#3 touches a third page.',
        'a = null: Buffer#1 is unreachable but still occupies memory.',
        'b = null.',
        'The collector frees two buffers and moves Buffer#3 down. Live data shrank; resident memory did not.',
      ],
    },
  ],
  resolvers: {
    'after-return': (_b, after) => (memoryModel.observe(after).unreachable.includes('Order#1') ? 'until-gc' : 'gone'),
    'escaped-gc': (_b, after) => (after.objects.some((o) => o.id === 'Order#1') ? 'kept' : 'freed'),
    'overflow-call': (_b, after) => (after.errors.includes('StackOverflowError') ? 'stack-overflow' : 'fits'),
    'resident-after-gc': (before, after) => (after.resident.length === before.resident.length ? 'stays' : 'drops'),
  },
}
