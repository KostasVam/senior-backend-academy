import { describe, expect, it } from 'vitest'
import { replay, seededRandom, type SimModel } from '@/domain/sim/core'

/** A counter that may not go below zero or above its limit; `jump` breaks the invariant on purpose. */
type Action = 'inc' | 'dec' | 'jump'
const counter: SimModel<{ limit: number }, { n: number; limit: number }, Action, { left: number }> = {
  id: 'counter',
  init: ({ limit }) => ({ n: 0, limit }),
  apply: (s, a) => {
    if (a === 'inc')
      return s.n < s.limit
        ? { ok: true, state: { ...s, n: s.n + 1 }, events: [`n is ${s.n + 1}`] }
        : { ok: false, reason: 'at the limit' }
    if (a === 'dec')
      return s.n > 0
        ? { ok: true, state: { ...s, n: s.n - 1 }, events: [`n is ${s.n - 1}`] }
        : { ok: false, reason: 'already zero' }
    return { ok: true, state: { ...s, n: s.limit + 5 }, events: ['jumped'] }
  },
  observe: (s) => ({ left: s.limit - s.n }),
  invariants: (s) => (s.n > s.limit ? [`n ${s.n} is above the limit ${s.limit}`] : []),
  actions: (s) => [...(s.n < s.limit ? (['inc'] as const) : []), ...(s.n > 0 ? (['dec'] as const) : [])],
  describe: (a) => a,
}

describe('simulation core', () => {
  it('replays a run as a fold, so any prefix is the state after that many steps', () => {
    const run = { config: { limit: 3 }, actions: ['inc', 'inc', 'dec', 'inc'] as Action[] }
    const full = replay(counter, run)
    expect(full.frames.map((f) => f.state.n)).toEqual([0, 1, 2, 1, 2])
    expect(full.frames[2]!.events).toEqual(['n is 2'])
    expect(replay(counter, run, 2).frames.at(-1)!.state.n).toBe(2)
    // Replaying again gives equal states: nothing depends on hidden history.
    expect(replay(counter, run)).toEqual(full)
  })

  it('stops at the first impossible action and says why', () => {
    const out = replay(counter, { config: { limit: 1 }, actions: ['inc', 'inc', 'dec'] })
    expect(out.frames).toHaveLength(2)
    expect(out.error).toEqual({ index: 1, reason: 'at the limit' })
  })

  it('reports the first frame that breaks an invariant', () => {
    const out = replay(counter, { config: { limit: 2 }, actions: ['inc', 'jump'] })
    expect(out.broken).toEqual({ index: 2, problems: ['n 7 is above the limit 2'] })
  })

  it('draws the same pseudo-random sequence for the same seed', () => {
    const a = seededRandom(42)
    const b = seededRandom(42)
    const xs = Array.from({ length: 5 }, () => a())
    expect(Array.from({ length: 5 }, () => b())).toEqual(xs)
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true)
    expect(seededRandom(43)()).not.toBe(xs[0])
  })
})
