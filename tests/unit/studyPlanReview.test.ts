/**
 * Part 8.3 (P8.3.6): the plan review counts only the learner's own records, and the coach's view of
 * today follows new evidence without any added record (scenario Y). Synthetic data only.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { GOAL_BY_ID } from '@/content/goals'
import type { ContentIndex } from '@/content/repository'
import { buildCoachContext } from '@/domain/coach/context'
import { DATA_VERSION, type Snapshot } from '@/domain/persistence/adapter'
import { adoptProposal, type AdoptedStudyPlan } from '@/domain/studyPlan/adopt'
import { SEVEN_DAY_EXAMPLE } from '@/domain/studyPlan/examples'
import { learnerFacts } from '@/domain/studyPlan/facts'
import { planReview, planReviewText } from '@/domain/studyPlan/review'
import { validateProposal } from '@/domain/studyPlan/validate'
import { DEFAULT_PLAN_SETTINGS, DEFAULT_SETTINGS, type Attempt, type LearningEvent } from '@/domain/types'
import { makeAttempt, testContent } from '../helpers'

let content: ContentIndex
let plan: AdoptedStudyPlan
const at = (day: number, hour = 10) => new Date(2026, 11, day, hour).getTime()
const SETTINGS = { ...DEFAULT_PLAN_SETTINGS, minutes: 60, goalId: 'java-backend' }

beforeAll(async () => {
  content = await testContent()
  const facts = learnerFacts({
    content,
    attempts: [],
    events: [],
    settings: { ...DEFAULT_SETTINGS, plan: SETTINGS },
    now: at(13),
  })
  plan = adoptProposal(validateProposal(SEVEN_DAY_EXAMPLE, { content, facts, goalIds: new Set(GOAL_BY_ID.keys()) }), {
    id: 'p',
    now: at(13),
  })
})

const review = (attempts: Attempt[], events: LearningEvent[], now = at(16)) =>
  planReview({ plan, content, attempts, events, interviewDate: undefined, budget: 60, now })

describe('the plan review', () => {
  it('starts empty: nothing done, nothing measured, focus not assessed (never a weakness)', () => {
    const r = review([], [])
    expect(r.requiredDone).toBe(0)
    expect(r.requiredTotal).toBeGreaterThan(0)
    expect(r.answers).toBe(0)
    expect(r.measuredMinutes).toBeUndefined()
    expect(r.focus.every((f) => f.state === 'not-assessed')).toBe(true)
    const text = planReviewText(plan, r)
    expect(text).toContain('No time was measured.')
    expect(text).toContain('"Not assessed" means no evidence yet, not a weakness.')
    expect(text).not.toMatch(/https?:\/\//)
  })

  it('counts done, skipped and postponed activities and measured time from the records since adoption', () => {
    const a1 = plan.activities.find((a) => a.id === 'a1')!
    const a3 = plan.activities.find((a) => a.id === 'a3')!
    const items = a3.target.kind === 'practice' ? a3.target.itemIds : []
    const attempts = [
      ...items.map((itemId, i) => makeAttempt({ id: `x${i}`, itemId, answeredAt: at(14, 11 + i), activeMs: 90_000 })),
      // Before adoption: not counted.
      makeAttempt({ id: 'old', itemId: 'collections-map-001', answeredAt: at(12), activeMs: 600_000 }),
    ]
    const events: LearningEvent[] = [
      { id: 'e1', type: 'plan-activity-completed', at: at(14, 12), activity: a1.key },
      { id: 'e2', type: 'plan-activity-skipped', at: at(15, 12), activity: plan.activities[1]!.key },
      { id: 'e3', type: 'plan-activity-postponed', at: at(15, 13), activity: plan.activities[3]!.key },
      // An action on something outside the plan is not the plan's.
      { id: 'e4', type: 'plan-activity-skipped', at: at(15, 14), activity: 'reviews-other' },
    ]
    const r = review(attempts, events)
    expect(r.requiredDone).toBe(2)
    expect(r.skipped).toBe(1)
    expect(r.postponed).toBe(1)
    expect(r.answers).toBe(items.length)
    expect(r.measuredMinutes).toBe(Math.floor((items.length * 90_000) / 60_000))
    expect(r.remaining).not.toContain(a1.title)
    expect(planReviewText(plan, r)).toContain(`Required activities done: 2 of ${r.requiredTotal}.`)
  })

  it('names confident mistakes made since adoption until they are put right', () => {
    const wrong = makeAttempt({
      id: 'w',
      itemId: 'collections-map-001',
      answeredAt: at(14),
      confidence: 'knew',
      grading: { kind: 'auto', raw: 0, correct: false },
    })
    expect(review([wrong], []).misconceptions.map((m) => m.itemId)).toEqual(['collections-map-001'])
    const right = makeAttempt({ id: 'r', itemId: 'collections-map-001', answeredAt: at(15) })
    expect(review([wrong, right], []).misconceptions).toEqual([])
  })

  it('names a prerequisite gap only with evidence against it, and sets the estimate beside the measured time', () => {
    expect(review([], []).prerequisiteGaps).toEqual([])
    const focus = plan.focusConcepts.map((id) => content.knowledgeById.get(id)!).find((c) => c.prerequisites?.length)
    const pre = focus && content.knowledgeById.get(focus.prerequisites![0]!)
    expect(pre?.assessments.length).toBeGreaterThan(0)
    const wrong = pre!.assessments.slice(0, 4).flatMap((m, i) =>
      [0, 1].map((k) =>
        makeAttempt({
          id: `g${i}-${k}`,
          itemId: m.id,
          answeredAt: at(14, 9 + i) + k * 60_000,
          confidence: 'uncertain',
          grading: { kind: 'auto', raw: 0, correct: false },
        }),
      ),
    )
    const r = review(wrong, [])
    expect(r.prerequisiteGaps.map((g) => g.id)).toEqual([pre!.id])
    expect(planReviewText(plan, r)).toContain('Prerequisites with evidence against them:')
    const a1 = plan.activities.find((a) => a.id === 'a1')!
    const done = review([], [{ id: 'd', type: 'plan-activity-completed', at: at(14), activity: a1.key }])
    expect(done.estimatedDoneMinutes).toBe(a1.minutes)
    expect(planReviewText(plan, done)).toContain(`The plan estimated ${a1.minutes} minutes for the activities done.`)
  })

  it('adds no record: the inputs are not changed', () => {
    const attempts: Attempt[] = []
    const events: LearningEvent[] = []
    planReviewText(plan, review(attempts, events))
    expect(attempts).toEqual([])
    expect(events).toEqual([])
  })
})

describe('scenario Y: new evidence changes the coach’s view of today, with no added record', () => {
  it('a confident mistake made today shows as repair tomorrow, and the plan steps back', () => {
    const base: Snapshot = {
      dataVersion: DATA_VERSION,
      attempts: [],
      sessions: [],
      itemState: [],
      designs: [],
      stories: [],
      events: [],
      projects: [],
      settings: { ...DEFAULT_SETTINGS, plan: SETTINGS, studyPlan: plan },
    }
    const before = buildCoachContext({ snapshot: base, content, now: at(15), appVersion: 't', options: {} })
    const wrong = makeAttempt({
      id: 'w',
      itemId: 'collections-map-001',
      answeredAt: at(14, 18),
      confidence: 'knew',
      grading: { kind: 'auto', raw: 0, correct: false },
    })
    const after = buildCoachContext({
      snapshot: { ...base, attempts: [wrong] },
      content,
      now: at(15),
      appVersion: 't',
      options: {},
    })
    const kinds = (c: typeof before) => c.recommendations.today.activities.map((a) => a.kind)
    expect(kinds(before)).not.toContain('repair')
    expect(kinds(after)[0]).toBe('repair')
    expect(kinds(after)).toContain('study-plan')
    expect(after.recommendations.today.activities).not.toEqual(before.recommendations.today.activities)
    expect(base.events).toEqual([])
  })
})
