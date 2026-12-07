/**
 * The thread-interleaving model against what OpenJDK 17 did (docs/PART5_PLAN.md, P5B.4): plain
 * increments can be lost, synchronized and CAS increments are not, unsynchronised lazy
 * initialisation can construct twice, and opposite-order monitors deadlock without recovery.
 */
import { describe, expect, it } from 'vitest'
import { replay } from '@/domain/sim/core'
import { PROGRAMS, threadsModel as m, type ProgramId, type ThreadsState } from '@/domain/sim/javaThreads'

const run = (program: ProgramId, order: string) => {
  const out = replay(m, {
    config: { program },
    actions: [...order].map((thread) => ({ type: 'step' as const, thread })),
  })
  expect(out.error).toBeUndefined()
  expect(out.broken).toBeUndefined()
  return out.frames.at(-1)!.state
}

/** Every complete interleaving of the program, by depth-first search over runnable threads. */
function finals(program: ProgramId): ThreadsState[] {
  const out: ThreadsState[] = []
  const walk = (s: ThreadsState, depth: number) => {
    expect(depth).toBeLessThan(200)
    expect(m.invariants(s)).toEqual([])
    const options = m.actions(s)
    if (!options.length) return void out.push(s)
    for (const a of options) {
      const r = m.apply(s, a)
      expect(r.ok).toBe(true)
      if (r.ok) walk(r.state, depth + 1)
    }
  }
  walk(m.init({ program }), 0)
  return out
}

describe('Java thread interleaving model', () => {
  it('can lose a plain increment, but only when both reads precede both writes', () => {
    const counts = new Set(finals('plain-increment').map((s) => s.fields['count']))
    expect(counts).toEqual(new Set([1, 2]))
    expect(run('plain-increment', 'AAABBB').fields['count']).toBe(2)
    expect(run('plain-increment', 'ABAABB').fields['count']).toBe(1)
  })

  it('never loses a synchronized or CAS increment, in any interleaving', () => {
    for (const p of ['synchronized-increment', 'cas-increment'] as const) {
      const all = finals(p)
      expect(all.length).toBeGreaterThan(1)
      for (const s of all) expect(s.fields['count']).toBe(2)
    }
    expect(run('cas-increment', 'ABAABBBBB').casFailures).toBe(1)
  })

  it('constructs two Helpers only without the monitor', () => {
    expect(new Set(finals('lazy-init').map((s) => s.constructed))).toEqual(new Set([1, 2]))
    expect(new Set(finals('lazy-init-synchronized').map((s) => s.constructed))).toEqual(new Set([1]))
  })

  it('deadlocks with opposite monitor order and never with the same order', () => {
    const stuck = run('opposite-monitors', 'ABAB')
    expect(m.observe(stuck).deadlocked).toBe(true)
    expect(m.actions(stuck)).toEqual([])
    expect(Object.values(stuck.threads).map((t) => t.state)).toEqual(['BLOCKED', 'BLOCKED'])
    expect(finals('opposite-monitors').some((s) => m.observe(s).deadlocked)).toBe(true)
    for (const s of finals('same-order-monitors')) {
      expect(m.observe(s).deadlocked).toBe(false)
      expect(s.fields['transfers']).toBe(2)
    }
  })

  it('maps every step to a source line that exists', () => {
    for (const p of Object.values(PROGRAMS))
      for (const t of Object.values(p.threads)) for (const st of t.steps) expect(st.line).toBeLessThan(t.source.length)
  })
})
