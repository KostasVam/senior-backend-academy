/**
 * Part 9B (AI-033): how a day's minutes are shared between due reviews and new material.
 * The pure rule (`allocation.ts`) and the daily planner that applies it.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { GOAL_BY_ID } from '@/content/goals'
import { allocate, daysSinceNewMaterial, type PlanMode } from '@/domain/plan/allocation'
import { planForDay, type DailyPlan } from '@/domain/plan/daily'
import { SettingsSchema } from '@/domain/persistence/schema'
import { DEFAULT_PLAN_SETTINGS, DEFAULT_SETTINGS, type Attempt, type LearningEvent, type PlanSettings } from '@/domain/types'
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

  // Part 9B review: lessons alone missed Test Outs, primers and lessons continued over several days.
  it('also counts a continued lesson, a Test Out and a first answer outside a diagnostic', () => {
    const at = (daysAgo: number) => DAY_START - daysAgo * DAY + 3_600_000
    const answer = (itemId: string, daysAgo: number, mode: string) => ({ itemId, answeredAt: at(daysAgo), mode })
    expect(daysSinceNewMaterial([ev('segment-completed', at(2))], DAY_START)).toBe(2)
    expect(daysSinceNewMaterial([], DAY_START, [answer('q1', 3, 'test-out')])).toBe(3)
    expect(daysSinceNewMaterial([], DAY_START, [answer('q1', 4, 'practice')])).toBe(4)
    // A second answer to the same question is a review, not new material.
    expect(daysSinceNewMaterial([], DAY_START, [answer('q1', 6, 'practice'), answer('q1', 1, 'weakness')])).toBe(6)
    // With concepts known, practice on a concept answered before is not new material (wave 2).
    const conceptsOf = (id: string) => ({ q1: ['c1'], q2: ['c1'], q3: ['c2'] })[id]
    expect(daysSinceNewMaterial([], DAY_START, [answer('q1', 5, 'practice'), answer('q2', 1, 'practice')], conceptsOf)).toBe(5)
    expect(daysSinceNewMaterial([], DAY_START, [answer('q1', 5, 'practice'), answer('q3', 2, 'practice')], conceptsOf)).toBe(2)
    // A diagnostic samples what is known; it is not new material.
    expect(daysSinceNewMaterial([], DAY_START, [answer('q2', 1, 'diagnostic')])).toBe(Infinity)
    // Answers from today do not count for today.
    expect(daysSinceNewMaterial([], DAY_START, [{ itemId: 'q3', answeredAt: DAY_START + 1000, mode: 'practice' }])).toBe(Infinity)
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
        makeAttempt({
          id: `w${id}${k}`,
          itemId: id,
          answeredAt: DAY_START - (n + k) * 3_600_000,
          grading: { kind: 'auto', raw: 0, correct: false },
          confidence: 'knew',
        }),
      )
    // A HashMap question: in the goal's scope, so its confident mistake is repaired.
    const p = plan(60, { attempts: [...backlog, ...wrong('collections-map-001', 5)] })
    const kinds = p.activities.map((a) => a.kind)
    expect(kinds).toContain('repair')
    expect(kinds.indexOf('repair')).toBeLessThan(kinds.indexOf('reviews'))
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

  it('reviews moved from yesterday keep their place on a short day; new material does not take it', () => {
    const moved: LearningEvent = { id: 'm1', type: 'plan-activity-postponed', at: DAY_START - 3_600_000, activity: 'reviews' }
    for (const minutes of [15, 30, 45]) {
      const p = plan(minutes, { events: [moved] })
      expect(p.activities[0], `${minutes}`).toMatchObject({ kind: 'reviews', carried: true })
      expect(total(p)).toBeLessThanOrEqual(minutes)
    }
  })

  it('a custom interview dated tomorrow holds no new material either, and stays within the budget', () => {
    const tomorrow = new Date(DAY_START + DAY).toISOString().slice(0, 10)
    for (const mode of ['mixed', 'new-focus'] as const)
      for (const minutes of [15, 45, 90]) {
        const p = planForDay({
          content,
          attempts: backlog,
          events: [],
          settings: { ...DEFAULT_PLAN_SETTINGS, minutes, goalId: 'custom-interview', mode },
          goal: GOAL_BY_ID.get('custom-interview'),
          interviewDate: tomorrow,
          dailyReviewCap: 30,
          dayStart: DAY_START,
        })
        expect(p.horizonDays, `${mode} ${minutes}`).toBe(1)
        expect(p.activities.some((a) => a.kind === 'new-concept')).toBe(false)
        expect(total(p)).toBeLessThanOrEqual(minutes)
      }
  })

  // Part 9B review (P2): the project block keeps its place and its minutes; new material comes after it.
  it('keeps the project block, and sets its minutes aside before sharing', () => {
    const p = plan(60, { extra: { project: { projectId: 'lru-cache', minutes: 15 } } })
    const kinds = p.activities.map((a) => a.kind)
    expect(kinds).toContain('project')
    expect(total(p)).toBeLessThanOrEqual(60)
    expect(kinds).toContain('new-concept')
    expect(kinds.indexOf('project')).toBeLessThan(kinds.indexOf('new-concept'))
    expect(p.activities.find((a) => a.kind === 'reviews')!.minutes).toBeLessThanOrEqual(Math.ceil(0.7 * 45))
  })

  // Part 9B review (wave 2): minutes set aside for the project block were taken by uncapped reviews,
  // and a block that leaves no room for reviews was set aside anyway.
  it('a project block that fits beside the smallest review block keeps its minutes on every rule', () => {
    const lesson = (daysAgo: number): LearningEvent => ({ id: `l${daysAgo}`, type: 'lesson-started', at: DAY_START - daysAgo * DAY + 3_600_000, lessonId: 'x' })
    for (const events of [[], [lesson(1)], [lesson(2)]]) {
      const p = plan(45, { events, extra: { project: { projectId: 'lru-cache', minutes: 30 } } })
      expect(p.activities.map((a) => a.kind), JSON.stringify(events)).toContain('project')
      expect(p.activities.find((a) => a.kind === 'reviews')?.minutes ?? 0).toBeLessThanOrEqual(15)
      expect(total(p)).toBeLessThanOrEqual(45)
    }
  })

  it('a project block as long as the day does not push out the reviews, which keep priority', () => {
    const p = plan(30, { extra: { project: { projectId: 'lru-cache', minutes: 30 } } })
    expect(p.activities[0]!.kind).toBe('reviews')
    expect(p.extra.some((a) => a.kind === 'project')).toBe(true)
    expect(p.notes.join(' ')).toMatch(/project block did not fit/)
    expect(total(p)).toBeLessThanOrEqual(30)
  })

  it('reviews postponed more than a day ago do not make every short day a review day', () => {
    const old: LearningEvent = { id: 'o1', type: 'plan-activity-postponed', at: DAY_START - 10 * DAY, activity: 'reviews' }
    expect(plan(15, { events: [old] }).activities.map((a) => a.kind)).toEqual(['new-concept'])
  })

  // Part 9B review (P3): new material moved from an earlier day is today's new material.
  it('a postponed piece of new material keeps its first place and nothing more is set aside', () => {
    const today = plan(45)
    const fresh = today.activities.find((a) => a.key.startsWith('new:'))!
    expect(fresh).toBeDefined()
    const postponed: LearningEvent = { id: 'p1', type: 'plan-activity-postponed', at: DAY_START + 3_600_000, activity: fresh.key }
    const tomorrow = planForDay({
      content,
      attempts: backlog,
      events: [postponed],
      settings: { ...DEFAULT_PLAN_SETTINGS, minutes: 45, goalId: 'java-backend' },
      goal: GOAL_BY_ID.get('java-backend'),
      interviewDate: undefined,
      dailyReviewCap: 30,
      dayStart: DAY_START + DAY,
    })
    expect(tomorrow.activities[0]).toMatchObject({ key: fresh.key, carried: true })
    // Only the moved piece: no second piece of new material, and no note about a share for it.
    expect([...tomorrow.activities, ...tomorrow.extra].filter((a) => a.key.startsWith('new:'))).toHaveLength(1)
    // The moved lesson is split so that due reviews keep about their share (Part 9B review, wave 2).
    const reviews = tomorrow.activities.find((a) => a.kind === 'reviews')!
    expect(reviews.minutes).toBeGreaterThanOrEqual(Math.floor(0.6 * 45))
    expect(total(tomorrow)).toBeLessThanOrEqual(45)
  })

  // Part 9B review (P6): a one-activity day taken by repair says nothing about new material.
  it('on a one-activity day that repair takes, the plan does not promise new material', () => {
    const wrong = Array.from({ length: 2 }, (_, k) =>
      makeAttempt({
        id: `r${k}`,
        itemId: 'collections-map-001',
        answeredAt: DAY_START - (5 + k) * 3_600_000,
        grading: { kind: 'auto', raw: 0, correct: false },
        confidence: 'knew',
      }),
    )
    const p = plan(15, { attempts: [...backlog, ...wrong] })
    expect(p.activities.map((a) => a.kind)).toEqual(['repair'])
    expect(p.notes.join(' ')).not.toMatch(/new material/i)
  })
})

// Part 9B review (P5): the mode is an optional field of the synced plan settings. Version 3.9.0
// reads the same settings without it, and zod objects drop unknown keys, so a 3.9.0 device that
// writes the settings back drops the mode: the plan falls back to the default, "mixed".
describe('the plan mode in stored settings', () => {
  const withMode = (mode: PlanMode) => ({ ...DEFAULT_SETTINGS, plan: { ...DEFAULT_PLAN_SETTINGS, mode } })
  // The 3.9.0 settings schema: the current one without the mode (the only difference, by git diff).
  const plan39 = SettingsSchema.shape.plan.unwrap().omit({ mode: true })
  const Settings39 = SettingsSchema.extend({ plan: plan39.optional() })

  it('this version keeps the mode through a save and a read', () => {
    for (const mode of ['mixed', 'review-only', 'new-focus'] as const)
      expect(SettingsSchema.parse(JSON.parse(JSON.stringify(withMode(mode)))).plan?.mode).toBe(mode)
  })

  it('3.9.0 reads settings with a mode, and a rewrite there returns the plan to the default', () => {
    const stored = JSON.parse(JSON.stringify(withMode('review-only')))
    const rewritten = Settings39.parse(stored)
    expect(rewritten.plan).toBeDefined()
    expect('mode' in rewritten.plan!).toBe(false)
    expect(SettingsSchema.parse(rewritten).plan?.mode ?? 'mixed').toBe('mixed')
  })
})

// Part 9B review (P6): a 25-hour day (the autumn change) counted as two days.
describe('days since new material across a daylight-saving change (Europe/Athens)', () => {
  const tz = process.env.TZ
  beforeAll(() => {
    process.env.TZ = 'Europe/Athens'
  })
  afterAll(() => {
    if (tz === undefined) delete process.env.TZ
    else process.env.TZ = tz
  })

  it('a lesson early on the 25-hour day before is one day back; on the 23-hour day too', () => {
    const lesson = (at: number) => [{ type: 'lesson-started', at }]
    // 2027-10-31 has 25 hours in Athens; the next day starts at midnight on 1 November.
    expect(daysSinceNewMaterial(lesson(new Date(2027, 9, 31, 0, 30).getTime()), new Date(2027, 10, 1).getTime())).toBe(1)
    expect(daysSinceNewMaterial(lesson(new Date(2027, 9, 30, 23, 30).getTime()), new Date(2027, 10, 1).getTime())).toBe(2)
    // 2027-03-28 has 23 hours.
    expect(daysSinceNewMaterial(lesson(new Date(2027, 2, 28, 0, 30).getTime()), new Date(2027, 2, 29).getTime())).toBe(1)
    expect(daysSinceNewMaterial(lesson(new Date(2027, 2, 27, 23, 30).getTime()), new Date(2027, 2, 29).getTime())).toBe(2)
  })
})
