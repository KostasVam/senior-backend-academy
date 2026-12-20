/**
 * Part 8.3 (P8.3.3): the adopted study plan inside the deterministic daily planner
 * (docs/AI_STUDY_PLAN_ARCHITECTURE.md, "Planner rules"). Synthetic histories only.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { GOAL_BY_ID } from '@/content/goals'
import type { ContentIndex } from '@/content/repository'
import {
  activityStatus,
  maxActivities,
  planForDay,
  STUDY_PLAN_TIER,
  targetKey,
  type DailyPlan,
} from '@/domain/plan/daily'
import { studyDayStart } from '@/domain/srs'
import { adoptProposal, type AdoptedStudyPlan } from '@/domain/studyPlan/adopt'
import { dayNumber, studyDate } from '@/domain/studyPlan/dates'
import { FOURTEEN_DAY_EXAMPLE, SEVEN_DAY_EXAMPLE } from '@/domain/studyPlan/examples'
import { learnerFacts } from '@/domain/studyPlan/facts'
import { activityDone, planDay, SHARE_CAP, targetExists } from '@/domain/studyPlan/progress'
import type { Proposal } from '@/domain/studyPlan/schema'
import { validateProposal } from '@/domain/studyPlan/validate'
import {
  DEFAULT_PLAN_SETTINGS,
  DEFAULT_SETTINGS,
  type Attempt,
  type LearningEvent,
  type PlanSettings,
} from '@/domain/types'
import { makeAttempt, testContent } from '../helpers'

let content: ContentIndex
beforeAll(async () => {
  content = await testContent()
})

/** 10:00 local time on a day of December 2026 (the examples start on Monday 14 December). */
const at = (day: number, hour = 10) => new Date(2026, 11, day, hour).getTime()
const dayOf = (day: number) => studyDayStart(at(day))
const SETTINGS: PlanSettings = { ...DEFAULT_PLAN_SETTINGS, minutes: 60, goalId: 'java-backend' }

function adopt(proposal: Proposal = SEVEN_DAY_EXAMPLE, now = at(13)): AdoptedStudyPlan {
  const facts = learnerFacts({
    content,
    attempts: [],
    events: [],
    settings: { ...DEFAULT_SETTINGS, plan: SETTINGS },
    now,
  })
  const result = validateProposal(proposal, { content, facts, goalIds: new Set(GOAL_BY_ID.keys()) })
  expect(result.errors).toEqual([])
  return adoptProposal(result, { id: 'plan-1', now })
}

function plan(
  o: {
    studyPlan?: AdoptedStudyPlan
    attempts?: Attempt[]
    events?: LearningEvent[]
    day?: number
    settings?: Partial<PlanSettings>
    interviewDate?: string
    goal?: string
  } = {},
): DailyPlan {
  return planForDay({
    content,
    attempts: o.attempts ?? [],
    events: o.events ?? [],
    settings: { ...SETTINGS, ...o.settings },
    goal: GOAL_BY_ID.get(o.goal ?? 'java-backend'),
    interviewDate: o.interviewDate,
    dailyReviewCap: 30,
    dayStart: dayOf(o.day ?? 14),
    ...(o.studyPlan ? { studyPlan: o.studyPlan } : {}),
  })
}

const fromPlan = (p: DailyPlan) => p.activities.filter((a) => a.source === 'study-plan')
const completed = (key: string, day: number): LearningEvent => ({
  id: `done-${key}-${day}`,
  type: 'plan-activity-completed',
  at: at(day, 12),
  activity: key,
})

describe('without an active plan the planner is unchanged (scenario J)', () => {
  it('gives the same day with no plan, a paused plan and a completed plan', () => {
    const adopted = adopt()
    for (const day of [14, 15, 19, 21]) {
      const base = plan({ day })
      expect(plan({ day, studyPlan: { ...adopted, status: 'paused', pausedAt: at(13) } })).toEqual(base)
      expect(plan({ day, studyPlan: { ...adopted, status: 'completed', completedAt: at(13) } })).toEqual(base)
      expect(base.activities.some((a) => a.source)).toBe(false)
    }
  })

  it('is deterministic: the same records give the same day', () => {
    const studyPlan = adopt()
    expect(plan({ studyPlan })).toEqual(plan({ studyPlan }))
  })
})

describe('an active plan on a study day (scenario I)', () => {
  it('adds the plan’s next activities, labelled, after the planner’s own urgent work', () => {
    const studyPlan = adopt()
    const p = plan({ studyPlan })
    const mine = fromPlan(p)
    expect(mine.length).toBeGreaterThan(0)
    expect(mine[0]!.key).toBe(studyPlan.activities[0]!.key)
    for (const a of mine) {
      expect(a.kind).toBe('study-plan')
      expect(a.reason).toMatch(/^From your study plan: /)
    }
    expect(p.notes.join('\n')).toMatch(/Study plan “.+”, day 1 of 7: 0 of \d+ required activities done/)
    expect(p.activities.reduce((s, a) => s + a.minutes, 0)).toBeLessThanOrEqual(60)
    // The plan's review placeholder adds no second review block.
    expect(p.activities.filter((a) => a.target.kind === 'reviews').length).toBeLessThanOrEqual(1)
  })

  it('keeps repair and due reviews ahead of the plan (scenario R)', () => {
    const studyPlan = adopt()
    const confidentWrong = makeAttempt({
      itemId: 'collections-map-001',
      answeredAt: at(12),
      confidence: 'knew',
      grading: { kind: 'auto', raw: 0, correct: false },
    })
    const p = plan({ studyPlan, attempts: [confidentWrong], settings: { minutes: 90 } })
    const firstPlan = p.activities.findIndex((a) => a.source === 'study-plan')
    const urgent = p.activities.map((a, i) => [a.kind, i] as const).filter(([k]) => k === 'repair' || k === 'reviews')
    for (const [, i] of urgent) if (firstPlan >= 0) expect(i).toBeLessThan(firstPlan)
  })

  it('does not suggest an activity before its prerequisites are done', () => {
    const studyPlan = adopt()
    const p = planDay(studyPlan, { attempts: [], events: [] }, dayOf(14), {
      budget: 60,
      exists: (a) => targetExists(a.target, content),
      conceptsById: content.knowledgeById,
    })
    const ids = p.open.map((a) => a.id)
    expect(ids).toContain('a1')
    expect(ids).not.toContain('a2') // needs a1
    expect(ids).not.toContain('a4') // needs a2
  })

  it('moves on when an activity is done, from the learner’s own records only', () => {
    const studyPlan = adopt()
    const a1 = studyPlan.activities.find((a) => a.id === 'a1')!
    const a3 = studyPlan.activities.find((a) => a.id === 'a3')!
    const practice = a3.target.kind === 'practice' ? a3.target.itemIds : []
    const attempts = practice.map((itemId, i) => makeAttempt({ id: `p${i}`, itemId, answeredAt: at(14, 11 + i) }))
    const events = [completed(a1.key, 14)]
    const day2 = plan({ day: 15, studyPlan, attempts, events })
    const keys = fromPlan(day2).map((a) => a.key)
    expect(keys).not.toContain(a1.key)
    expect(keys).not.toContain(a3.key)
    expect(day2.notes.join('\n')).toMatch(/day 2 of 7: 2 of \d+ required activities done/)
  })

  it('counts nothing done before the plan was adopted, and never adds records (scenario L)', () => {
    const studyPlan = adopt(SEVEN_DAY_EXAMPLE, at(14, 9))
    const a1 = studyPlan.activities.find((a) => a.id === 'a1')!
    const before = completed(a1.key, 13)
    expect(
      activityDone(a1, { attempts: [], events: [before] }, studyPlan.adoptedAt, dayOf(15), content.knowledgeById),
    ).toBe(false)
    const attempts: Attempt[] = []
    const events: LearningEvent[] = [before]
    plan({ day: 15, studyPlan, attempts, events })
    expect(attempts).toEqual([])
    expect(events).toEqual([before])
  })
})

describe('daily adaptation', () => {
  it('a missed day is not piled onto the next one (scenarios K and P)', () => {
    const studyPlan = adopt()
    const required = studyPlan.activities.filter((a) => a.required && a.target.kind !== 'reviews')
    const average = required.reduce((s, a) => s + a.minutes, 0) / 5
    // Nothing done on Monday to Wednesday.
    const thursday = plan({ day: 17, studyPlan })
    const minutes = fromPlan(thursday)
      .slice(0, -1)
      .reduce((s, a) => s + a.minutes, 0)
    expect(minutes).toBeLessThanOrEqual(Math.ceil(average * SHARE_CAP))
    expect(thursday.notes.join('\n')).toMatch(/continues where you left off/)
  })

  it('less time today means fewer plan activities (scenario N)', () => {
    const studyPlan = adopt()
    const short = plan({ studyPlan, settings: { minutes: 15 } })
    const long = plan({ studyPlan, settings: { minutes: 90 } })
    expect(short.activities.length).toBeLessThanOrEqual(1)
    expect(short.activities.reduce((s, a) => s + a.minutes, 0)).toBeLessThanOrEqual(15)
    expect(fromPlan(long).length).toBeGreaterThanOrEqual(fromPlan(short).length)
  })

  it('rest days, days before the start and days after the end add nothing and say why', () => {
    const studyPlan = adopt()
    const saturday = plan({ day: 19, studyPlan })
    expect(fromPlan(saturday)).toEqual([])
    expect(saturday.notes.join('\n')).toMatch(/not a study day/)
    const before = plan({ day: 13, studyPlan })
    expect(fromPlan(before)).toEqual([])
    expect(before.notes.join('\n')).toMatch(/starts on 2026-12-14/)
    const after = plan({ day: 22, studyPlan })
    expect(fromPlan(after)).toEqual([])
    expect(after.notes.join('\n')).toMatch(/ended on 2026-12-20/)
  })

  it('the day before an interview, plan activities are only optional (scenario O)', () => {
    const studyPlan = adopt()
    const p = plan({ studyPlan, goal: 'interview-tomorrow' })
    expect(fromPlan(p)).toEqual([])
    expect(p.extra.some((a) => a.source === 'study-plan')).toBe(true)
    expect(p.notes.join('\n')).toMatch(/interview is close/)
  })

  it('removed activities are not suggested; activities that no longer exist are named, not replaced (scenario Q)', () => {
    const studyPlan = adopt()
    const edited: AdoptedStudyPlan = {
      ...studyPlan,
      activities: studyPlan.activities.map((a) =>
        a.id === 'a1'
          ? { ...a, removed: true }
          : a.id === 'a3'
            ? { ...a, target: { kind: 'lesson', lessonId: 'no-such-lesson' }, key: 'lesson:no-such-lesson' }
            : a,
      ),
    }
    const p = plan({ studyPlan: edited })
    const keys = fromPlan(p).map((a) => a.key)
    expect(keys).not.toContain(studyPlan.activities[0]!.key)
    expect(keys).not.toContain('lesson:no-such-lesson')
    expect(p.notes.join('\n')).toMatch(/1 activity of your study plan no longer exists/)
  })

  it('every activity done: what is left is optional (scenario Z)', () => {
    const studyPlan = adopt()
    const events = studyPlan.activities.map((a) => completed(a.key, 14))
    const p = plan({ day: 15, studyPlan, events })
    expect(p.notes.join('\n')).toMatch(/Everything required is done/)
    expect(fromPlan(p)).toEqual([])
  })

  it('the 14-day example works the same way', () => {
    const studyPlan = adopt(FOURTEEN_DAY_EXAMPLE)
    const p = plan({ studyPlan })
    expect(fromPlan(p).length).toBeGreaterThan(0)
    expect(p.notes.join('\n')).toMatch(/day 1 of 14/)
  })
})

describe('study-plan resources', () => {
  it('a resource target has its own key and is done by its own attempt', () => {
    const target = { kind: 'resource' as const, ref: { kind: 'incident' as const, id: 'incident-jvm-memory-leak' } }
    expect(targetKey(target)).toBe('resource:incident:incident-jvm-memory-leak')
    expect(targetKey({ kind: 'resource', ref: { kind: 'project', id: 'lru-cache/contract' } })).toBe(
      'project:lru-cache/contract',
    )
    const activity = {
      key: targetKey(target),
      kind: 'study-plan' as const,
      title: 't',
      reason: 'r',
      minutes: 20,
      target,
    }
    const today = { attempts: [] as Attempt[], events: [] as LearningEvent[] }
    expect(activityStatus(activity, today, content.knowledgeById)).toBe('todo')
    today.attempts.push(makeAttempt({ itemId: 'incident-jvm-memory-leak', itemKind: 'incident', answeredAt: at(14) }))
    expect(activityStatus(activity, today, content.knowledgeById)).toBe('done')
  })

  it('the tier sits after reviews and the project block, before the planner’s own new material', () => {
    expect(STUDY_PLAN_TIER).toBeGreaterThan(4.5)
    expect(STUDY_PLAN_TIER).toBeLessThan(5)
  })
})

describe('study days across a daylight-saving change (Europe/Athens)', () => {
  const tz = process.env.TZ
  beforeAll(() => {
    process.env.TZ = 'Europe/Athens'
  })
  afterAll(() => {
    if (tz === undefined) delete process.env.TZ
    else process.env.TZ = tz
  })

  for (const [name, y, m, d] of [
    ['spring', 2027, 2, 28],
    ['autumn', 2027, 9, 31],
  ] as const) {
    it(`numbers the days correctly over the ${name} change`, () => {
      const start = new Date(y, m, d - 2, 10)
      const startDate = studyDate(start.getTime())
      const studyPlan: AdoptedStudyPlan = {
        ...adopt(),
        startDate,
        days: 7,
        studyDays: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'],
      }
      for (let i = 0; i < 7; i++) {
        const dayStart = studyDayStart(new Date(y, m, d - 2 + i, 3, 30).getTime() + 3_600_000)
        expect(dayNumber(studyDate(dayStart))! - dayNumber(startDate)!).toBe(i)
        const day = planDay(studyPlan, { attempts: [], events: [] }, dayStart, {
          budget: 60,
          exists: () => true,
          conceptsById: content.knowledgeById,
        })
        expect(day.day).toBe(i + 1)
        expect(day.studyDaysLeft).toBe(7 - i)
      }
    })
  }
})

describe('the coach sees the plan only through the existing contract', () => {
  it('lists plan activities with kind study-plan and one note, within the deployed schema and budget', async () => {
    const { buildCoachContext, coachContextToJson } = await import('@/domain/coach/context')
    const { CoachContextSchema } = await import('@/domain/coach/schema')
    const { DATA_VERSION } = await import('@/domain/persistence/adapter')
    const studyPlan = adopt()
    const snapshot = {
      dataVersion: DATA_VERSION,
      attempts: [],
      sessions: [],
      itemState: [],
      designs: [],
      stories: [],
      events: [],
      projects: [],
      settings: { ...DEFAULT_SETTINGS, plan: SETTINGS, studyPlan },
    }
    const ctx = buildCoachContext({ snapshot, content, now: at(14), appVersion: 'test', options: {} })
    // The schema the deployed connector bundles: a field outside it would make every private tool fail.
    CoachContextSchema.parse(ctx)
    const today = ctx.recommendations.today
    const kinds = [...today.activities, ...today.optional].map((a) => a.kind)
    expect(kinds).toContain('study-plan')
    expect(today.notes.filter((n) => n.startsWith('Study plan “'))).toHaveLength(1)
    const json = coachContextToJson(ctx)
    expect(json).not.toContain('studyPlan')
    expect(json).not.toContain(SEVEN_DAY_EXAMPLE.intent.rationale)
    const without = buildCoachContext({
      snapshot: { ...snapshot, settings: { ...DEFAULT_SETTINGS, plan: SETTINGS } },
      content,
      now: at(14),
      appVersion: 'test',
      options: {},
    })
    expect(
      new TextEncoder().encode(json).length - new TextEncoder().encode(coachContextToJson(without)).length,
    ).toBeLessThan(2_000)
  })
})

describe('synthetic histories (brief §27): the day stays coherent and deterministic with a plan', () => {
  const qs = () =>
    content.questions.filter((q) => q.module === 'java-jvm' || q.module === 'collections-streams').slice(0, 40)
  const old = (n: number, over: Partial<Attempt> = {}) =>
    qs()
      .slice(0, n)
      .map((q, i) =>
        makeAttempt({ id: `o${i}`, itemId: q.id, answeredAt: at(13) - 40 * 86_400_000 + i * 60_000, ...over }),
      )
  const histories: [
    string,
    () => {
      attempts?: Attempt[]
      events?: LearningEvent[]
      day?: number
      settings?: Partial<PlanSettings>
      goal?: string
    },
  ][] = [
    ['no assessment evidence', () => ({})],
    ['strong evidence with overdue reviews', () => ({ attempts: old(30) })],
    [
      'confident misconceptions',
      () => ({
        attempts: ['collections-map-001', 'java-contracts-005'].map((itemId, i) =>
          makeAttempt({
            id: `m${i}`,
            itemId,
            answeredAt: at(13, 18 + i),
            confidence: 'knew',
            grading: { kind: 'auto', raw: 0, correct: false },
          }),
        ),
      }),
    ],
    [
      'incomplete lessons',
      () => ({
        events: [
          {
            id: 's1',
            type: 'segment-completed',
            at: at(12),
            lessonId: 'hash-tables-and-hashmap',
            segmentId: content.lessonById.get('hash-tables-and-hashmap')!.segments[0]!.id,
          },
        ],
      }),
    ],
    [
      'mixed independent and assisted practice',
      () => ({
        attempts: [
          ...old(6),
          ...old(6, { hintsUsed: 1 }).map((a, i) => ({ ...a, id: `h${i}`, answeredAt: a.answeredAt + 86_400_000 })),
        ],
      }),
    ],
    ['pending project work', () => ({ settings: { project: { projectId: 'lru-cache', minutes: 20 } } })],
    ['limited study time', () => ({ settings: { minutes: 15 } })],
    ['interview preparation', () => ({ goal: 'interview-3-days' })],
    ['repeated missed study days', () => ({ day: 18 })],
    ['a plan that conflicts with required reviews', () => ({ attempts: old(40), settings: { minutes: 30 } })],
  ]

  it('when due reviews fill a short day in "reviews only", they stay and the plan waits (no plan activity is forced in)', () => {
    const p = plan({ studyPlan: adopt(), attempts: old(40), settings: { minutes: 30, mode: 'review-only' } })
    expect(p.activities[0]!.kind).toBe('reviews')
    expect(fromPlan(p)).toEqual([])
    expect(p.extra.some((a) => a.source === 'study-plan')).toBe(true)
  })

  // Part 9B (AI-033, acceptance K superseded by K′): by default reviews keep about 70% of the time
  // and the new-material share goes to the plan's next activity, which the learner chose.
  // Part 9B review (wave 2): only a plan activity that teaches something new takes the new-material share.
  it('a plan activity for practice is not given the new-material share', () => {
    const practise = structuredClone(SEVEN_DAY_EXAMPLE)
    practise.activities[0]!.purpose = 'practise'
    const p = plan({ studyPlan: adopt(practise), attempts: old(40), settings: { minutes: 30 } })
    for (const a of fromPlan(p)) expect(a.reason).not.toMatch(/not crowded out|today is one of them/)
    const learn = plan({ studyPlan: adopt(), attempts: old(40), settings: { minutes: 30 } })
    expect(fromPlan(learn)[0]?.reason).toMatch(/not crowded out|today is one of them/)
  })

  it('when due reviews fill a short day, reviews come first and the plan keeps the new-material share', () => {
    const p = plan({ studyPlan: adopt(), attempts: old(40), settings: { minutes: 30 } })
    expect(p.activities[0]!.kind).toBe('reviews')
    expect(p.activities[0]!.minutes).toBeLessThanOrEqual(21)
    expect(fromPlan(p).length).toBe(1)
    expect(p.activities.reduce((sum, a) => sum + a.minutes, 0)).toBeLessThanOrEqual(30)
  })

  for (const [name, make] of histories) {
    it(name, () => {
      const studyPlan = adopt()
      const h = make()
      const input = { ...h, studyPlan }
      const p = plan(input)
      const budget = h.settings?.minutes ?? 60
      expect(p.activities.reduce((sum, a) => sum + a.minutes, 0)).toBeLessThanOrEqual(budget)
      expect(p.activities.length).toBeLessThanOrEqual(maxActivities(budget) + (h.settings?.project ? 1 : 0))
      const concepts = p.activities.flatMap((a) => (a.conceptId ? [a.conceptId] : []))
      expect(new Set(concepts).size).toBe(concepts.length)
      // Repair, due reviews, moved work and the project block are never behind a plan activity.
      const firstPlan = p.activities.findIndex((a) => a.source === 'study-plan')
      if (firstPlan >= 0)
        p.activities.forEach((a, i) => {
          if (a.carried || a.kind === 'repair' || a.kind === 'reviews' || a.kind === 'project')
            expect(i).toBeLessThan(firstPlan)
        })
      expect(plan(input)).toEqual(p)
      expect(plan({ ...h, studyPlan: { ...studyPlan, status: 'paused' } })).toEqual(plan(h))
    })
  }
})
