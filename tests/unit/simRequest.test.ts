import { describe, expect, it } from 'vitest'
import { replay, seededRandom } from '@/domain/sim/core'
import { definition, requestModel as m } from '@/domain/sim/requestLifecycle'

const final = (id: string) => replay(m, definition.scenarios.find((s) => s.id === id)!.run).frames.at(-1)!.state

describe('request lifecycle model', () => {
  it('adds up each scenario as the narration says', () => {
    expect(m.observe(final('cold-tls13')).totalMs).toBe(166)
    expect(m.observe(final('cold-tls13')).roundTrips).toBe(3)
    expect(m.observe(final('cold-tls12')).totalMs).toBe(206)
    expect(m.observe(final('cold-tls12')).roundTrips).toBe(4)
    const ka = final('keep-alive')
    expect(ka.requests.map((r) => r.done.reduce((a, g) => a + g.ms, 0))).toEqual([166, 56])
    const pool = final('pool-exhausted')
    expect(m.observe(pool).totalMs).toBe(325)
    expect(pool.requests[0]!.done.find((g) => g.stage === 'pool-wait')!.ms).toBe(159)
  })

  it('keeps every invariant on seeded random walks', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const rand = seededRandom(seed)
      let s = m.init({ ...definition.scenarios[3]!.run.config })
      for (let i = 0; i < 120; i++) {
        const options = m.actions(s)
        const r = m.apply(s, options[Math.floor(rand() * options.length)]!)
        expect(r.ok).toBe(true)
        if (r.ok) s = r.state
        expect(m.invariants(s)).toEqual([])
      }
    }
  })
})
