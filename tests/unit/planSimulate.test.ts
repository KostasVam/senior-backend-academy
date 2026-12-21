/**
 * Part 9B (AI-033): the scheduling simulator. Small, synthetic concepts; the full grid over the
 * real curriculum is `npm run bench -- --suite schedule` (bench/suites/schedule.ts).
 */
import { describe, expect, it } from 'vitest'
import { introductionOrder, POLICIES, SIM_LEARNERS, simulate, type SimConcept } from '@/domain/plan/simulate'

const concepts: SimConcept[] = Array.from({ length: 60 }, (_, i) => ({
  id: `c${i}`,
  module: `m${i % 6}`,
  prerequisites: i >= 6 ? [`c${i - 6}`] : [],
  lessonMinutes: 15 + (i % 3) * 5,
  questions: 3 + (i % 3),
}))

describe('the scheduling simulator', () => {
  it('respects prerequisites in the order it introduces concepts', () => {
    const reversed = [...concepts].reverse()
    const order = introductionOrder(reversed).map((c) => c.id)
    for (const c of concepts) for (const p of c.prerequisites) expect(order.indexOf(p)).toBeLessThan(order.indexOf(c.id))
  })

  it('is deterministic and never plans over the budget', () => {
    for (const policy of POLICIES)
      for (const learner of SIM_LEARNERS)
        for (const minutes of [5, 15, 30, 60]) {
          const r = simulate({ concepts, policy, learner, days: 60, minutes, seed: 3 })
          expect(r.budgetViolations).toBe(0)
          expect(simulate({ concepts, policy, learner, days: 60, minutes, seed: 3 })).toEqual(r)
        }
  })

  it('with a backlog, review-first starves new material and 70/30 does not', () => {
    const learner = SIM_LEARNERS.find((l) => l.id === 'returning-backlog')!
    const first = simulate({ concepts, policy: 'review-first', learner, days: 90, minutes: 30 })
    const shared = simulate({ concepts, policy: '70/30', learner, days: 90, minutes: 30 })
    expect(shared.conceptsIntroduced).toBeGreaterThan(first.conceptsIntroduced)
    expect(shared.longestNewGap).toBeLessThan(first.longestNewGap)
    // The cost: reviews wait longer.
    expect(shared.backlogEnd).toBeGreaterThanOrEqual(first.backlogEnd)
  })

  it('without a backlog the policies plan the same long days', () => {
    const learner = SIM_LEARNERS.find((l) => l.id === 'consistent')!
    const a = simulate({ concepts, policy: 'review-first', learner, days: 90, minutes: 90 })
    const b = simulate({ concepts, policy: '70/30', learner, days: 90, minutes: 90 })
    expect({ ...b, policy: a.policy }).toEqual(a)
  })
})
