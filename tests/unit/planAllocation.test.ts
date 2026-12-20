/**
 * Part 9B (AI-033): how a day's minutes are shared between due reviews and new material.
 * The pure rule (`allocation.ts`) and the daily planner that applies it.
 */
import { describe, expect, it } from 'vitest'
import { GOAL_BY_ID } from '@/content/goals'
import { allocate, daysSinceNewMaterial, type PlanMode } from '@/domain/plan/allocation'
import { planForDay, type DailyPlan } from '@/domain/plan/daily'
import { DEFAULT_PLAN_SETTINGS, type Attempt, type LearningEvent, type PlanSettings } from '@/domain/types'
import { DAY, makeAttempt, T0, testContent } from '../helpers'

const DAY_START = T0 + 60 * DAY
const base = { minReviews: 5, slots: 3, daysSinceNew: Infinity }

describe('allocate', () => {
  it('leaves the day unchanged when reviews fit their share, there is no new material, or reviews only', () => {
    expect(allocate({ ...base, available: 30, reviewMinutes: 15, newMinutes: 10, mode: 'mixed' }).rule).toBe('unchanged')
    expect(allocate({ ...base, available: 30, reviewMinutes: 45, newMinutes: undefined, mode: 'mixed' }).rule).toBe('unchanged')
    expect(allocate({ ...base, available: 30, reviewMinutes: 45, newMinutes: 10, mode: 'review-only' }).rule).toBe('unchanged')
  })

  it('caps reviews at about 70% by minutes, and keeps a whole piece of new material', () => {
    for (const available of [30, 45, 60, 90]) {
      const a = allocate({ ...base, available, reviewMinutes: 200, newMinutes: 10, mode: 'mixed' })
      expect(a.rule).toBe('share')
      expect(a.reviewCap! + Math.max(10, Math.ceil(0.3 * available))).toBe(available)
      expect(a.reviewCap! / available).toBeGreaterThanOrEqual(0.6)
      expect(a.reviewCap! / available).toBeLessThanOrEqual(0.7)
    }
  })

  it('swaps the shares in "new material first"', () => {
    const a = allocate({ ...base, available: 60, reviewMinutes: 200, newMinutes: 10, mode: 'new-focus' })
    expect(a).toMatchObject({ rule: 'share', reviewCap: 18, share: expect.closeTo(0.3) })
  })

  it('on short days, puts new material every few days and reviews on the others', () => {
    const day = (daysSinceNew: number) => allocate({ ...base, available: 15, reviewMinutes: 45, newMinutes: 10, mode: 'mixed', slots: 1, daysSinceNew })
    expect(day(Infinity)).toMatchObject({ rule: 'deficit-new-day', reviewCap: 5, newPlacement: 'first', everyDays: 3 })
    expect(day(1).rule).toBe('deficit-review-day')
    expect(day(2).rule).toBe('deficit-review-day')
    expect(day(3).rule).toBe('deficit-new-day')
  })

  it('a day that holds one activity alternates even when reviews are few', () => {
    expect(allocate({ ...base, available: 15, reviewMinutes: 6, newMinutes: 10, mode: 'mixed', slots: 1 }).rule).toBe('deficit-new-day')
    expect(allocate({ ...base, available: 15, reviewMinutes: 6, newMinutes: 10, mode: 'mixed', slots: 1, daysSinceNew: 1 }).rule).toBe('deficit-review-day')
  })

  it('caps reviews a little when both would nearly fit, instead of leaving minutes unused', () => {
    expect(allocate({ ...base, available: 30, reviewMinutes: 21, newMinutes: 10, mode: 'mixed' })).toMatchObject({ rule: 'share', reviewCap: 20 })
    expect(allocate({ ...base, available: 30, reviewMinutes: 20, newMinutes: 10, mode: 'mixed' }).rule).toBe('unchanged')
  })

  it('says so when no new material fits in the day', () => {
    expect(allocate({ ...base, available: 5, reviewMinutes: 45, newMinutes: 10, mode: 'mixed' }).rule).toBe('no-room')
  })

  it('a configurable share: 80/20 and 60/40', () => {
    expect(allocate({ ...base, available: 60, reviewMinutes: 200, newMinutes: 10, mode: 'mixed', share: 0.8 }).reviewCap).toBe(48)
    expect(allocate({ ...base, available: 60, reviewMinutes: 200, newMinutes: 10, mode: 'mixed', share: 0.6 }).reviewCap).toBe(36)
  })
})

describe('daysSinceNewMaterial', () => {
  const ev = (type: string, at: number, activity?: string) => ({ type, at, ...(activity ? { activity } : {}) })
  it('reads lessons and completed new-material plan activities, before the day only', () => {
    expect(daysSinceNewMaterial([], DAY_START)).toBe(Infinity)
    expect(daysSinceNewMaterial([ev('lesson-started', DAY_START - 2 * DAY + 1000)], DAY_START)).toBe(2)
    expect(daysSinceNewMaterial([ev('plan-activity-completed', DAY_START - 1000, 'new:lesson:x')], DAY_START)).toBe(1)
    expect(daysSinceNewMaterial([ev('plan-activity-completed', DAY_START - 1000, 'reviews')], DAY_START)).toBe(Infinity)
    expect(daysSinceNewMaterial([ev('lesson-started', DAY_START + 1000)], DAY_START)).toBe(Infinity)
  })
})

describe('the daily plan with a review backlog', async () => {
  const content = await testContent()
  const items = content.questions.filter((q) => q.interaction !== 'open').slice(0, 120)
  const backlog: Attempt[] = items.map((q, i) => makeAttempt({ id: `b${i}`, itemId: q.id, answeredAt: DAY_START - 40 * DAY + i * 60_000 }))
  const plan = (minutes: number, opts: { mode?: PlanMode; attempts?: Attempt[]; events?: LearningEvent[]; interviewDate?: string; extra?: Partial<PlanSettings> } = {}): DailyPlan =>
    planForDay({
      content,
      attempts: opts.attempts ?? backlog,
      events: opts.events ?? [],
      settings: { ...DEFAULT_PLAN_SETTINGS, minutes, goalId: 'java-backend', ...(opts.mode ? { mode: opts.mode } : {}), ...opts.extra },
      goal: GOAL_BY_ID.get('java-backend'),
      interviewDate: opts.interviewDate,
      dailyReviewCap: 30,
      dayStart: DAY_START,
    })
  const total = (p: DailyPlan) => p.activities.reduce((s, a) => s + a.minutes, 0)

  it('never plans more than the budget, in every mode and at every length', () => {
    for (const mode of ['mixed', 'review-only', 'new-focus'] as const)
      for (const minutes of [5, 10, 15, 20, 30, 45, 60, 90]) {
        const p = plan(minutes, { mode })
        expect(total(p), `${mode} ${minutes}`).toBeLessThanOrEqual(minutes)
        expect(plan(minutes, { mode })).toEqual(p)
      }
  })

  it('explains the split, and why each activity is there', () => {
    const p = plan(30)
    expect(p.notes.join(' ')).toMatch(/20 of 30 minutes go to reviews/)
    const fresh = p.activities.find((a) => a.kind === 'new-concept')!
    expect(fresh.reason).toMatch(/not crowded out/)
    expect(p.activities[0]).toMatchObject({ kind: 'reviews', minutes: 20, target: { kind: 'reviews', count: 13 } })
  })

  it('"new material first" gives new material most of the time, after the smallest review block', () => {
    const p = plan(60, { mode: 'new-focus' })
    expect(p.activities[0]).toMatchObject({ kind: 'reviews', minutes: 18 })
    expect(p.activities.some((a) => a.kind === 'new-concept')).toBe(true)
  })

  it('on 15-minute days alternates: new material, then two review days', () => {
    const lesson = (daysAgo: number): LearningEvent => ({ id: `l${daysAgo}`, type: 'lesson-started', at: DAY_START - daysAgo * DAY + 3_600_000, lessonId: 'x' })
    expect(plan(15).activities.map((a) => a.kind)).toEqual(['new-concept'])
    expect(plan(15, { events: [lesson(1)] }).activities.map((a) => a.kind)).toEqual(['reviews'])
    expect(plan(15, { events: [lesson(1)] }).notes.join(' ')).toMatch(/Today is a review day/)
    expect(plan(15, { events: [lesson(3)] }).activities.map((a) => a.kind)).toEqual(['new-concept'])
  })

  it('adds no filler: without due reviews the day is what it was', () => {
    const p = plan(30, { attempts: [] })
    expect(p.notes.join(' ')).not.toMatch(/go to reviews/)
    expect(plan(30, { attempts: [], mode: 'review-only' })).toEqual(p)
  })

  it('keeps repair first: a misconception is repaired before the split', () => {
    const wrong = (id: string, n: number): Attempt[] =>
      Array.from({ length: 2 }, (_, k) =>
        makeAttempt({ id: `w${id}${k}`, itemId: id, answeredAt: DAY_START - (n + k) * 3_600_000, grading: { kind: 'auto', raw: 0, correct: false } }),
      )
    const target = content.questions.find((q) => q.interaction !== 'open' && !items.includes(q))!
    const p = plan(60, { attempts: [...backlog, ...wrong(target.id, 5)] })
    const kinds = p.activities.map((a) => a.kind)
    if (kinds.includes('repair')) expect(kinds.indexOf('repair')).toBeLessThan(kinds.indexOf('reviews'))
    expect(total(p)).toBeLessThanOrEqual(60)
  })

  it('the day before an interview holds no new material in any mode', () => {
    for (const mode of ['mixed', 'new-focus'] as const) {
      const p = planForDay({
        content,
        attempts: backlog,
        events: [],
        settings: { ...DEFAULT_PLAN_SETTINGS, minutes: 45, goalId: 'interview-tomorrow', mode },
        goal: GOAL_BY_ID.get('interview-tomorrow'),
        interviewDate: undefined,
        dailyReviewCap: 30,
        dayStart: DAY_START,
      })
      expect(p.activities.some((a) => a.kind === 'new-concept')).toBe(false)
    }
  })
})
