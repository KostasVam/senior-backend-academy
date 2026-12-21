/**
 * Part 9B (AI-025): target roles order new material by transparent weights, and nothing else.
 */
import { describe, expect, it } from 'vitest'
import { GOAL_BY_ID } from '@/content/goals'
import { ROLE_PROFILES, roleScore, TARGET_ROLES, type TargetRole } from '@/domain/content/goal'
import { orderCandidates, planForDay, type Candidate, type DailyPlan } from '@/domain/plan/daily'
import { DEFAULT_PLAN_SETTINGS, type Attempt } from '@/domain/types'
import { DAY, makeAttempt, T0, testContent } from '../helpers'

const DAY_START = T0 + 60 * DAY

describe('target roles', async () => {
  const content = await testContent()
  const plan = (role: TargetRole | undefined, attempts: Attempt[] = [], minutes = 90, foundations?: 'include'): DailyPlan =>
    planForDay({
      content,
      attempts,
      events: [],
      settings: {
        ...DEFAULT_PLAN_SETTINGS,
        minutes,
        goalId: 'java-backend',
        ...(role ? { targetRole: role } : {}),
        ...(foundations ? { foundations } : {}),
      },
      goal: GOAL_BY_ID.get('java-backend'),
      interviewDate: undefined,
      dailyReviewCap: 30,
      dayStart: DAY_START,
    })
  const newKeys = (p: DailyPlan) => [...p.activities, ...p.extra].filter((a) => a.key.startsWith('new:')).map((a) => a.key)

  it('junior, mid and senior have no weights: senior plans exactly as with no role', () => {
    for (const role of ['junior', 'mid', 'senior'] as const)
      for (const c of content.knowledge) expect(roleScore(c, role).score).toBe(0)
    expect(plan('senior')).toEqual(plan(undefined))
  })

  it('lead and staff weights match the content they name, and every weight is explained', () => {
    for (const role of TARGET_ROLES) {
      const p = ROLE_PROFILES[role]
      expect(p.summary.length).toBeGreaterThan(10)
      for (const c of content.knowledge) {
        const { score, signals } = roleScore(c, role)
        expect(score).toBeGreaterThanOrEqual(0)
        expect(score).toBeLessThanOrEqual(1)
        expect(signals.length > 0).toBe(score > 0)
      }
    }
    expect(content.knowledge.some((c) => roleScore(c, 'lead').signals.includes('module leadership'))).toBe(true)
    expect(content.knowledge.some((c) => roleScore(c, 'staff').signals.includes('module system-design'))).toBe(true)
  })

  it('a Staff or Lead goal brings different new material forward, with the reason', () => {
    const senior = newKeys(plan('senior'))
    for (const role of ['lead', 'staff'] as const) {
      const p = plan(role)
      expect(newKeys(p)).not.toEqual(senior)
      const first = [...p.activities, ...p.extra].find((a) => a.key.startsWith('new:'))!
      expect(first.reason).toMatch(new RegExp(`Earlier for a ${role === 'lead' ? 'Lead' : 'Staff'} goal`))
    }
  })

  it('never moves repair, due reviews or prerequisite work: only new material is reordered', () => {
    const items = content.questions.filter((q) => q.interaction !== 'open').slice(0, 60)
    const history = items.map((q, i) =>
      makeAttempt({
        id: `h${i}`,
        itemId: q.id,
        answeredAt: DAY_START - 30 * DAY + i * 60_000,
        ...(i % 7 === 0 ? { grading: { kind: 'auto' as const, raw: 0, correct: false }, confidence: 'knew' as const } : {}),
      }),
    )
    const others = (p: DailyPlan) => p.activities.filter((a) => !a.key.startsWith('new:')).map((a) => a.key)
    const senior = plan('senior', history, 60)
    for (const role of ['lead', 'staff'] as const) {
      const p = plan(role, history, 60)
      const base = others(senior)
      // The same work outside new material, in the same order, as far as the senior plan has it.
      expect(others(p).filter((k) => base.includes(k))).toEqual(base.filter((k) => others(p).includes(k)))
      expect(p.activities.filter((a) => a.kind === 'repair' || a.kind === 'reviews').map((a) => a.key)).toEqual(
        senior.activities.filter((a) => a.kind === 'repair' || a.kind === 'reviews').map((a) => a.key),
      )
    }
  })

  // Part 9B review: with foundations included, new foundations carry role weights and share a kind
  // with prerequisite gaps. A weighted new concept must still never pass a gap.
  it('with foundations included, prerequisite gaps keep their places and none is dropped for new material', () => {
    const items = content.questions.filter((q) => q.interaction !== 'open').slice(0, 80)
    const history = items.map((q, i) =>
      makeAttempt({
        id: `f${i}`,
        itemId: q.id,
        answeredAt: DAY_START - 20 * DAY + i * 60_000,
        ...(i % 3 === 0 ? { grading: { kind: 'auto' as const, raw: 0, correct: false } } : {}),
      }),
    )
    const all = (p: DailyPlan) => [...p.activities, ...p.extra]
    const nonNew = (p: DailyPlan) => all(p).filter((a) => !a.key.startsWith('new:')).map((a) => a.key)
    for (const minutes of [30, 60, 90]) {
      const senior = plan('senior', history, minutes, 'include')
      for (const role of ['lead', 'staff'] as const) {
        const p = plan(role, history, minutes, 'include')
        expect(nonNew(p), `${role} ${minutes}`).toEqual(nonNew(senior))
        // Every planned non-new activity is still planned, in the same order.
        const planned = (q: DailyPlan) => q.activities.filter((a) => !a.key.startsWith('new:')).map((a) => a.key)
        expect(planned(p)).toEqual(planned(senior))
      }
    }
  })

  it('a new foundation whose weight ties an essential prerequisite gap does not pass it (the review case)', () => {
    const base = { reason: '', minutes: 10, target: { kind: 'concept' as const, conceptId: 'x' } }
    const gap: Candidate = { ...base, key: 'gap:a', kind: 'foundations', title: 'Gap', rank: 1, level: 2 }
    const fresh: Candidate = { ...base, key: 'new:concept:b', kind: 'foundations', title: 'New', rank: 2, level: 1, roleScore: 1 }
    const settings = { ...DEFAULT_PLAN_SETTINGS, foundations: 'include' as const }
    expect(orderCandidates([fresh, gap], settings, undefined).map((c) => c.key)).toEqual(['gap:a', 'new:concept:b'])
    // Between two new concepts, the weight does reorder.
    const other: Candidate = { ...fresh, key: 'new:concept:c', rank: 2, level: 1, roleScore: 0 }
    expect(orderCandidates([other, fresh], settings, undefined).map((c) => c.key)).toEqual(['new:concept:b', 'new:concept:c'])
  })
})
