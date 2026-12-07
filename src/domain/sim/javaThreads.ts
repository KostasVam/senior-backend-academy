/**
 * Java threads interleaving over shared fields, one bytecode-like step at a time.
 *
 * Each program is a few lines of Java, compiled by hand into small steps: `count++` becomes a
 * read, an add and a write, so another thread can run between them. `synchronized` is a monitor
 * that one thread holds at a time; a thread that tries to enter a held monitor is BLOCKED until
 * the holder leaves, and then competes again. `compareAndSet` is one indivisible step.
 *
 * Observed on OpenJDK 17 (see docs/PART5_PLAN.md): two threads doing 5,000,000 plain `count++`
 * each ended below 10,000,000; the same loop under `synchronized` and with a CAS loop ended at
 * exactly 10,000,000, the CAS loop after thousands of failed attempts; unsynchronised lazy
 * initialisation constructed two objects in some trials; and two threads taking two monitors
 * in opposite order stayed BLOCKED, reported by `ThreadMXBean.findDeadlockedThreads` but never
 * resolved by the JVM.
 *
 * Simplified: execution is sequentially consistent (every write is immediately visible to every
 * thread, in program order). The Java Memory Model allows more outcomes than this for code
 * without happens-before edges (stale reads, reordering), so a correct-looking run here does not
 * make racy code correct. The JIT may also merge or remove steps. Pure.
 */
import type { SimModel } from './core'
import type { SimDefinition } from './registry'

export type Op =
  | { op: 'load'; reg: string; field: string }
  | { op: 'add'; reg: string; n: number }
  | { op: 'store'; field: string; reg: string }
  | { op: 'enter'; monitor: string }
  | { op: 'exit'; monitor: string }
  /** Atomically: if field == expect, set it to expect + 1 and ok = 1; otherwise ok = 0. */
  | { op: 'cas-inc'; field: string; expect: string; ok: string }
  | { op: 'jump-if-zero'; reg: string; to: number }
  | { op: 'jump-if-not-null'; reg: string; to: number }
  /** Allocates a new object: field = new id, and the shared construction count goes up. */
  | { op: 'construct'; field: string }

export interface ThreadProgram {
  /** Java source, one line per entry. */
  source: string[]
  /** Steps, each pointing at the source line it belongs to. */
  steps: { line: number; op: Op; text: string }[]
}

export interface ProgramDef {
  title: string
  fields: Record<string, number | null>
  threads: Record<string, ThreadProgram>
}

const INC_PLAIN: ThreadProgram = {
  source: ['count++;'],
  steps: [
    { line: 0, op: { op: 'load', reg: 'tmp', field: 'count' }, text: 'read count into a register' },
    { line: 0, op: { op: 'add', reg: 'tmp', n: 1 }, text: 'add 1 to the register' },
    { line: 0, op: { op: 'store', field: 'count', reg: 'tmp' }, text: 'write the register back to count' },
  ],
}

const INC_SYNC: ThreadProgram = {
  source: ['synchronized (lock) {', '  count++;', '}'],
  steps: [
    { line: 0, op: { op: 'enter', monitor: 'lock' }, text: 'enter the monitor of lock' },
    { line: 1, op: { op: 'load', reg: 'tmp', field: 'count' }, text: 'read count into a register' },
    { line: 1, op: { op: 'add', reg: 'tmp', n: 1 }, text: 'add 1 to the register' },
    { line: 1, op: { op: 'store', field: 'count', reg: 'tmp' }, text: 'write the register back to count' },
    { line: 2, op: { op: 'exit', monitor: 'lock' }, text: 'leave the monitor' },
  ],
}

const INC_CAS: ThreadProgram = {
  source: ['int cur;', 'do {', '  cur = count.get();', '} while (!count.compareAndSet(cur, cur + 1));'],
  steps: [
    { line: 2, op: { op: 'load', reg: 'cur', field: 'count' }, text: 'read count into cur' },
    { line: 3, op: { op: 'cas-inc', field: 'count', expect: 'cur', ok: 'ok' }, text: 'compareAndSet(cur, cur + 1)' },
    { line: 3, op: { op: 'jump-if-zero', reg: 'ok', to: 0 }, text: 'if it failed, loop and read again' },
  ],
}

const LAZY: ThreadProgram = {
  source: ['if (instance == null) {', '  instance = new Helper();', '}'],
  steps: [
    { line: 0, op: { op: 'load', reg: 'seen', field: 'instance' }, text: 'read instance' },
    { line: 0, op: { op: 'jump-if-not-null', reg: 'seen', to: 3 }, text: 'if it is not null, skip the body' },
    { line: 1, op: { op: 'construct', field: 'instance' }, text: 'construct a Helper and assign it' },
  ],
}

const LAZY_SYNC: ThreadProgram = {
  source: ['synchronized (lock) {', '  if (instance == null) {', '    instance = new Helper();', '  }', '}'],
  steps: [
    { line: 0, op: { op: 'enter', monitor: 'lock' }, text: 'enter the monitor of lock' },
    { line: 1, op: { op: 'load', reg: 'seen', field: 'instance' }, text: 'read instance' },
    { line: 1, op: { op: 'jump-if-not-null', reg: 'seen', to: 4 }, text: 'if it is not null, skip the body' },
    { line: 2, op: { op: 'construct', field: 'instance' }, text: 'construct a Helper and assign it' },
    { line: 4, op: { op: 'exit', monitor: 'lock' }, text: 'leave the monitor' },
  ],
}

const nested = (first: string, second: string): ThreadProgram => ({
  source: [`synchronized (${first}) {`, `  synchronized (${second}) {`, '    transfer();', '  }', '}'],
  steps: [
    { line: 0, op: { op: 'enter', monitor: first }, text: `enter the monitor of ${first}` },
    { line: 1, op: { op: 'enter', monitor: second }, text: `enter the monitor of ${second}` },
    { line: 2, op: { op: 'load', reg: 'tmp', field: 'transfers' }, text: 'read transfers' },
    { line: 2, op: { op: 'add', reg: 'tmp', n: 1 }, text: 'add 1' },
    { line: 2, op: { op: 'store', field: 'transfers', reg: 'tmp' }, text: 'write transfers' },
    { line: 3, op: { op: 'exit', monitor: second }, text: `leave ${second}` },
    { line: 4, op: { op: 'exit', monitor: first }, text: `leave ${first}` },
  ],
})

export const PROGRAMS = {
  'plain-increment': {
    title: 'count++ on a plain field',
    fields: { count: 0 },
    threads: { A: INC_PLAIN, B: INC_PLAIN },
  },
  'synchronized-increment': {
    title: 'count++ inside synchronized',
    fields: { count: 0 },
    threads: { A: INC_SYNC, B: INC_SYNC },
  },
  'cas-increment': { title: 'A compareAndSet loop', fields: { count: 0 }, threads: { A: INC_CAS, B: INC_CAS } },
  'lazy-init': {
    title: 'Check-then-act lazy initialisation',
    fields: { instance: null },
    threads: { A: LAZY, B: LAZY },
  },
  'lazy-init-synchronized': {
    title: 'Lazy initialisation inside synchronized',
    fields: { instance: null },
    threads: { A: LAZY_SYNC, B: LAZY_SYNC },
  },
  'opposite-monitors': {
    title: 'Two monitors taken in opposite order',
    fields: { transfers: 0 },
    threads: { A: nested('accountA', 'accountB'), B: nested('accountB', 'accountA') },
  },
  'same-order-monitors': {
    title: 'Two monitors taken in the same order',
    fields: { transfers: 0 },
    threads: { A: nested('accountA', 'accountB'), B: nested('accountA', 'accountB') },
  },
} satisfies Record<string, ProgramDef>

export type ProgramId = keyof typeof PROGRAMS

export interface ThreadsConfig {
  program: ProgramId
}

export type JThreadState = 'RUNNABLE' | 'BLOCKED' | 'TERMINATED'

export interface JThread {
  pc: number
  regs: Record<string, number | null>
  state: JThreadState
  /** Monitors held, in the order entered. */
  holds: string[]
}

export interface ThreadsState {
  program: ProgramId
  fields: Record<string, number | null>
  threads: Record<string, JThread>
  owner: Record<string, string | null>
  /** Objects constructed so far (for lazy initialisation). */
  constructed: number
  casFailures: number
}

export type ThreadsAction = { type: 'step'; thread: string }

export interface ThreadsObservation {
  /** Source line each live thread is on. */
  line: Record<string, number | null>
  /** Threads that cannot run, and the monitor each is waiting for. */
  blockedOn: Record<string, string>
  /** True when no thread can make progress but some have not finished. */
  deadlocked: boolean
  /** Increments a correct program would have made by now, where that applies. */
  expectedCount: number | null
}

const def = (s: { program: ProgramId }): ProgramDef => PROGRAMS[s.program]

function runnable(s: ThreadsState, name: string): boolean {
  const t = s.threads[name]!
  if (t.state === 'TERMINATED') return false
  const step = def(s).threads[name]!.steps[t.pc]!
  return !(step.op.op === 'enter' && s.owner[step.op.monitor] && s.owner[step.op.monitor] !== name)
}

/** Unblocks threads waiting for a monitor that is now free; they still have to win it on their next step. */
function wake(s: ThreadsState): ThreadsState {
  const threads = { ...s.threads }
  for (const [n, t] of Object.entries(threads))
    if (t.state === 'BLOCKED' && runnable(s, n)) threads[n] = { ...t, state: 'RUNNABLE' }
  return { ...s, threads }
}

export const threadsModel: SimModel<ThreadsConfig, ThreadsState, ThreadsAction, ThreadsObservation> = {
  id: 'java-thread-interleaving',

  init(config) {
    const p = PROGRAMS[config.program] as ProgramDef
    const monitors = new Set(
      Object.values(p.threads).flatMap((t) => t.steps.flatMap((x) => (x.op.op === 'enter' ? [x.op.monitor] : []))),
    )
    return {
      program: config.program,
      fields: { ...p.fields },
      threads: Object.fromEntries(
        Object.keys(p.threads).map((n) => [n, { pc: 0, regs: {}, state: 'RUNNABLE', holds: [] }]),
      ),
      owner: Object.fromEntries([...monitors].map((m) => [m, null])),
      constructed: 0,
      casFailures: 0,
    }
  },

  apply(s, a) {
    const prog = def(s).threads[a.thread]
    const t = s.threads[a.thread]
    if (!prog || !t) return { ok: false, reason: `There is no thread ${a.thread}.` }
    if (t.state === 'TERMINATED') return { ok: false, reason: `Thread ${a.thread} has finished.` }
    if (t.state === 'BLOCKED')
      return { ok: false, reason: `Thread ${a.thread} is BLOCKED and cannot run until the monitor is free.` }
    const step = prog.steps[t.pc]!
    const op = step.op
    const next = (patch: Partial<JThread>, state: Partial<ThreadsState> = {}): ThreadsState => {
      const pc = patch.pc ?? t.pc + 1
      const done = pc >= prog.steps.length
      return {
        ...s,
        ...state,
        threads: {
          ...s.threads,
          [a.thread]: { ...t, ...patch, pc: done ? prog.steps.length : pc, state: done ? 'TERMINATED' : 'RUNNABLE' },
        },
      }
    }
    const fin = (st: ThreadsState, events: string[]) => {
      const end = st.threads[a.thread]!.state === 'TERMINATED' ? [`Thread ${a.thread} finishes.`] : []
      return { ok: true as const, state: st, events: [...events, ...end] }
    }
    switch (op.op) {
      case 'load': {
        const v = s.fields[op.field] ?? null
        return fin(next({ regs: { ...t.regs, [op.reg]: v } }), [
          `${a.thread} reads ${op.field} = ${v === null ? 'null' : v}${op.reg === 'tmp' ? '' : ` into ${op.reg}`}.`,
        ])
      }
      case 'add': {
        const v = (t.regs[op.reg] ?? 0) + op.n
        return fin(next({ regs: { ...t.regs, [op.reg]: v } }), [
          `${a.thread} computes ${v} in its own register; the shared field is unchanged.`,
        ])
      }
      case 'store': {
        const v = t.regs[op.reg] ?? null
        const before = s.fields[op.field]
        return fin(next({}, { fields: { ...s.fields, [op.field]: v } }), [
          `${a.thread} writes ${op.field} = ${v}${before === v ? `, the value it already had: an increment is lost` : ''}.`,
        ])
      }
      case 'enter': {
        const holder = s.owner[op.monitor]
        if (holder && holder !== a.thread)
          return {
            ok: true,
            state: { ...s, threads: { ...s.threads, [a.thread]: { ...t, state: 'BLOCKED' } } },
            events: [
              `${a.thread} tries to enter the monitor of ${op.monitor}, held by ${holder}: ${a.thread} is BLOCKED.`,
            ],
          }
        return fin(next({ holds: [...t.holds, op.monitor] }, { owner: { ...s.owner, [op.monitor]: a.thread } }), [
          `${a.thread} enters the monitor of ${op.monitor}.`,
        ])
      }
      case 'exit': {
        const st = next(
          { holds: t.holds.filter((m) => m !== op.monitor) },
          { owner: { ...s.owner, [op.monitor]: null } },
        )
        const woken = wake(st)
        const unblocked = Object.keys(st.threads).filter(
          (n) => st.threads[n]!.state === 'BLOCKED' && woken.threads[n]!.state === 'RUNNABLE',
        )
        return fin(woken, [
          `${a.thread} leaves the monitor of ${op.monitor}.`,
          ...unblocked.map(
            (n) => `${n} is RUNNABLE again and will enter on its next step, unless another thread gets there first.`,
          ),
        ])
      }
      case 'cas-inc': {
        const expect = t.regs[op.expect] ?? null
        const cur = s.fields[op.field] ?? null
        if (cur === expect && cur !== null)
          return fin(next({ regs: { ...t.regs, [op.ok]: 1 } }, { fields: { ...s.fields, [op.field]: cur + 1 } }), [
            `${a.thread}: compareAndSet(${cur}, ${cur + 1}) succeeds, so ${op.field} = ${cur + 1}.`,
          ])
        return fin(next({ regs: { ...t.regs, [op.ok]: 0 } }, { casFailures: s.casFailures + 1 }), [
          `${a.thread}: compareAndSet(${expect}, ${expect === null ? '?' : expect + 1}) fails, because ${op.field} is now ${cur}. Nothing is written.`,
        ])
      }
      case 'jump-if-zero': {
        const jump = (t.regs[op.reg] ?? 0) === 0
        return fin(next({ pc: jump ? op.to : t.pc + 1 }), [
          jump ? `${a.thread} loops back to try again.` : `${a.thread} leaves the loop.`,
        ])
      }
      case 'jump-if-not-null': {
        const jump = t.regs[op.reg] !== null && t.regs[op.reg] !== undefined
        return fin(next({ pc: jump ? op.to : t.pc + 1 }), [
          jump
            ? `${a.thread} sees an instance and skips the construction.`
            : `${a.thread} saw null, so it will construct a Helper.`,
        ])
      }
      case 'construct': {
        const id = s.constructed + 1
        return fin(next({}, { constructed: id, fields: { ...s.fields, [op.field]: id } }), [
          `${a.thread} constructs Helper #${id} and assigns it to ${op.field}.${id > 1 ? ' A second Helper now exists; whoever used #1 holds a different object.' : ''}`,
        ])
      }
    }
  },

  observe(s) {
    const p = def(s)
    const line = Object.fromEntries(
      Object.entries(s.threads).map(([n, t]) => [n, t.state === 'TERMINATED' ? null : p.threads[n]!.steps[t.pc]!.line]),
    )
    const blockedOn: Record<string, string> = {}
    for (const [n, t] of Object.entries(s.threads)) {
      const step = p.threads[n]!.steps[t.pc]
      if (t.state === 'BLOCKED' && step?.op.op === 'enter') blockedOn[n] = step.op.monitor
    }
    const live = Object.keys(s.threads).filter((n) => s.threads[n]!.state !== 'TERMINATED')
    const deadlocked = live.length > 0 && live.every((n) => !runnable(s, n))
    const increments = ['plain-increment', 'synchronized-increment', 'cas-increment'].includes(s.program)
      ? Object.values(s.threads).filter((t) => t.state === 'TERMINATED').length
      : null
    return { line, blockedOn, deadlocked, expectedCount: increments }
  },

  invariants(s) {
    const out: string[] = []
    for (const [m, owner] of Object.entries(s.owner)) {
      const holders = Object.entries(s.threads)
        .filter(([, t]) => t.holds.includes(m))
        .map(([n]) => n)
      if (holders.length > 1) out.push(`${holders.join(' and ')} both hold the monitor of ${m}`)
      if ((owner ?? null) !== (holders[0] ?? null)) out.push(`the owner of ${m} is inconsistent`)
    }
    for (const [n, t] of Object.entries(s.threads)) {
      if (t.state === 'TERMINATED' && t.holds.length) out.push(`${n} finished while holding a monitor`)
      if (t.state === 'BLOCKED' && runnable(s, n)) out.push(`${n} is BLOCKED on a free monitor`)
    }
    if (s.program === 'synchronized-increment' || s.program === 'cas-increment') {
      const done = Object.values(s.threads).filter((t) => t.state === 'TERMINATED').length
      if ((s.fields['count'] ?? 0) < done) out.push('a correctly synchronised increment was lost')
    }
    return out
  },

  actions(s) {
    return Object.keys(s.threads)
      .filter((n) => s.threads[n]!.state === 'RUNNABLE')
      .map((thread) => ({ type: 'step' as const, thread }))
  },

  describe(a) {
    return `Run thread ${a.thread} one step`
  },
}

const step = (thread: string): ThreadsAction => ({ type: 'step', thread })
const steps = (...ts: string[]) => ts.map(step)

export const definition: SimDefinition<ThreadsConfig, ThreadsState, ThreadsAction, ThreadsObservation> = {
  model: threadsModel,
  scenarios: [
    {
      id: 'lost-increment',
      title: 'Two threads increment a plain counter',
      goal: 'count++ is three steps. If both threads read before either writes, one increment disappears.',
      run: { config: { program: 'plain-increment' }, actions: steps('A', 'B', 'A', 'A', 'B', 'B') },
      narration: [
        'A reads count = 0.',
        'The scheduler switches to B, which also reads 0.',
        'A adds 1 in its register.',
        'A writes 1.',
        'B adds 1 to the 0 it read earlier.',
        'B writes 1 over A’s 1. Two increments ran; count is 1.',
      ],
    },
    {
      id: 'synchronized-increment',
      title: 'The same increment inside synchronized',
      goal: 'A monitor makes the three steps run without interruption by any thread that uses the same monitor.',
      run: {
        config: { program: 'synchronized-increment' },
        actions: steps('A', 'A', 'B', 'A', 'A', 'A', 'B', 'B', 'B', 'B', 'B'),
      },
      narration: [
        'A enters the monitor.',
        'A reads count = 0.',
        'B tries to enter and is BLOCKED: A holds the monitor.',
        'A adds 1.',
        'A writes 1.',
        'A leaves the monitor; B becomes runnable.',
        'B enters the monitor.',
        'B reads 1, the value A wrote.',
        'B adds 1.',
        'B writes 2.',
        'B leaves. count is 2.',
      ],
    },
    {
      id: 'cas-retry',
      title: 'A compareAndSet loop under contention',
      goal: 'Compare-and-set refuses a write based on a stale read, so the losing thread retries instead of overwriting.',
      run: { config: { program: 'cas-increment' }, actions: steps('A', 'B', 'A', 'A', 'B', 'B', 'B', 'B', 'B') },
      narration: [
        'A reads count = 0.',
        'B reads count = 0.',
        'A’s compareAndSet(0, 1) succeeds.',
        'A leaves the loop.',
        'B tries compareAndSet(0, 1), but count is 1 now.',
        'B loops back.',
        'B reads 1.',
        'B’s compareAndSet(1, 2) succeeds.',
        'B leaves the loop. count is 2, without a lock.',
      ],
    },
    {
      id: 'lazy-init-race',
      title: 'Check-then-act lazy initialisation',
      goal: 'Two threads can both see null and both construct: the check and the act are separate steps.',
      run: { config: { program: 'lazy-init' }, actions: steps('A', 'B', 'A', 'B', 'A', 'B') },
      narration: [
        'A reads instance: null.',
        'B reads instance: still null.',
        'A decides to construct.',
        'B decides to construct too.',
        'A constructs Helper #1.',
        'B constructs Helper #2 and overwrites the field.',
      ],
    },
    {
      id: 'lazy-init-synchronized',
      title: 'Lazy initialisation inside synchronized',
      goal: 'With the check and the construction under one monitor, the second thread sees the first thread’s object.',
      run: {
        config: { program: 'lazy-init-synchronized' },
        actions: steps('A', 'B', 'A', 'A', 'A', 'A', 'B', 'B', 'B', 'B'),
      },
      narration: [
        'A enters the monitor.',
        'B tries to enter and is BLOCKED.',
        'A reads instance: null.',
        'A decides to construct.',
        'A constructs Helper #1.',
        'A leaves; B becomes runnable.',
        'B enters the monitor.',
        'B reads instance: Helper #1.',
        'B skips the construction.',
        'B leaves. One Helper exists.',
      ],
    },
    {
      id: 'monitor-deadlock',
      title: 'Two transfers take two monitors in opposite order',
      goal: 'Each thread holds one monitor and waits for the other. The JVM does not break the deadlock, though a thread dump or ThreadMXBean can report it.',
      run: { config: { program: 'opposite-monitors' }, actions: steps('A', 'B', 'A', 'B') },
      narration: [
        'A enters accountA.',
        'B enters accountB.',
        'A tries to enter accountB: BLOCKED by B.',
        'B tries to enter accountA: BLOCKED by A. Neither can run again. A thread dump would show both BLOCKED and report a Java-level deadlock.',
      ],
    },
    {
      id: 'monitor-same-order',
      title: 'Two transfers take the monitors in the same order',
      goal: 'With one global order (for example, by account id), the second thread waits for the whole transfer instead of deadlocking.',
      run: {
        config: { program: 'same-order-monitors' },
        actions: steps('A', 'B', 'A', 'A', 'A', 'A', 'A', 'A', 'B', 'B', 'B', 'B', 'B', 'B', 'B'),
      },
      narration: [
        'A enters accountA.',
        'B tries accountA first as well: BLOCKED, holding nothing.',
        'A enters accountB.',
        'A reads transfers.',
        'A adds 1.',
        'A writes 1.',
        'A leaves accountB.',
        'A leaves accountA; B becomes runnable.',
        'B enters accountA.',
        'B enters accountB.',
        'B reads 1.',
        'B adds 1.',
        'B writes 2.',
        'B leaves accountB.',
        'B leaves accountA. Both transfers ran.',
      ],
    },
  ],
  resolvers: {
    'lost-count': (_b, after) => String(after.fields['count']),
    'blocked-or-not': (_b, after) => (after.threads['B']!.state === 'BLOCKED' ? 'blocked' : 'runs'),
    'cas-outcome': (_b, after) => (after.casFailures > 0 ? 'fails' : 'succeeds'),
    'helpers-made': (_b, after) => String(after.constructed),
    'deadlock-outcome': (_b, after) => (threadsModel.observe(after).deadlocked ? 'stuck' : 'resolved'),
  },
}
