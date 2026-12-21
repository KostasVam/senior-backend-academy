import { describe, expect, it } from 'vitest'
import { GOAL_BY_ID, GOALS } from '@/content/goals'
import { validateGoals } from '@/content-tools/goals'
import { conceptRelevance, inGoalScope, type Goal } from '@/domain/content/goal'
import { activityStatus, maxActivities, planForDay, planProgress, type DailyPlan } from '@/domain/plan/daily'
import { DEFAULT_PLAN_SETTINGS, type Attempt, type LearningEvent, type PlanSettings } from '@/domain/types'
import { DAY, HOUR, makeAttempt, T0, testContent } from '../helpers'

const DAY_START = T0 + 30 * DAY
const wrong = { grading: { kind: 'auto' as const, raw: 0, correct: false } }

async function setup() {
  const content = await testContent()
  const plan = (
    opts: {
      settings?: Partial<PlanSettings>
      goal?: string
      attempts?: Attempt[]
      events?: LearningEvent[]
      interviewDate?: string
      dayStart?: number
    } = {},
  ): DailyPlan =>
    planForDay({
      content,
      attempts: opts.attempts ?? [],
      events: opts.events ?? [],
      settings: { ...DEFAULT_PLAN_SETTINGS, ...opts.settings },
      goal: opts.goal ? GOAL_BY_ID.get(opts.goal) : undefined,
      interviewDate: opts.interviewDate,
      dailyReviewCap: 30,
      dayStart: opts.dayStart ?? DAY_START,
    })
  return { content, plan }
}

const minutes = (p: DailyPlan) => p.activities.reduce((s, a) => s + a.minutes, 0)

describe('daily plan time budgets', () => {
  it('never plans more required work than the budget, for every budget', async () => {
    const { plan } = await setup()
    const attempts = [
      makeAttempt({ itemId: 'collections-map-001', answeredAt: DAY_START - 3 * DAY, ...wrong }),
      makeAttempt({ itemId: 'databases-tx-004', answeredAt: DAY_START - 5 * DAY }),
    ]
    for (const budget of [15, 30, 45, 60, 90, 120]) {
      for (const goal of [undefined, 'senior-backend', 'interview-7-days', 'cs-foundations']) {
        const p = plan({ settings: { minutes: budget }, attempts, ...(goal ? { goal } : {}) })
        expect(minutes(p)).toBeLessThanOrEqual(budget)
        expect(p.activities.length).toBeLessThanOrEqual(maxActivities(budget))
      }
    }
  })

  it('keeps a 15-minute session to one coherent activity', async () => {
    const { plan } = await setup()
    const p = plan({ settings: { minutes: 15 }, goal: 'senior-backend' })
    expect(p.activities).toHaveLength(1)
    expect(p.extra.length).toBeGreaterThan(0)
  })

  it('splits a long lesson rather than leaving a short session empty, and says the place is kept', async () => {
    const { plan } = await setup()
    const p = plan({ settings: { minutes: 15 }, goal: 'senior-backend' })
    const a = p.activities[0]!
    expect(a).toMatchObject({ kind: 'new-concept', target: { kind: 'lesson' } })
    expect(a.minutes).toBe(15)
    expect(a.reason).toMatch(/your place is kept/)
  })

  it('shrinks the review block to fit', async () => {
    const { content, plan } = await setup()
    // Twenty questions answered correctly long ago: all due again.
    const ids = content.questions
      .filter((q) => q.interaction !== 'open')
      .slice(0, 20)
      .map((q) => q.id)
    const attempts = ids.map((id, i) => makeAttempt({ itemId: id, answeredAt: DAY_START - 25 * DAY + i * 60_000 }))
    // Reviews only: in the default mode a 15-minute day may go to new material (Part 9B, AI-033).
    const p = plan({ settings: { minutes: 15, mode: 'review-only' }, attempts })
    const reviews = p.activities.find((a) => a.kind === 'reviews')
    expect(reviews).toBeDefined()
    expect(reviews!.minutes).toBe(15)
    expect(reviews!.target).toEqual({ kind: 'reviews', count: 10 })
  })
})

describe('what the plan puts first', () => {
  it('starts a new learner on material, with nothing framed as failure', async () => {
    const { plan } = await setup()
    const p = plan({ settings: { minutes: 60 }, goal: 'senior-backend' })
    expect(p.activities.map((a) => a.kind)).not.toContain('repair')
    expect(p.activities.map((a) => a.kind)).not.toContain('reviews')
    expect(p.activities.some((a) => a.kind === 'new-concept')).toBe(true)
    for (const n of p.notes) expect(n).not.toMatch(/missed|behind|streak|fail/i)
  })

  it('repairs a confident mistake before anything else', async () => {
    const { plan } = await setup()
    const attempts = [
      makeAttempt({ itemId: 'collections-map-001', answeredAt: DAY_START - 2 * DAY, confidence: 'knew', ...wrong }),
    ]
    const p = plan({ settings: { minutes: 30 }, attempts })
    expect(p.activities[0]).toMatchObject({ kind: 'repair', conceptId: 'java-hashmap' })
  })

  it('follows the theory and practice balance', async () => {
    const { plan } = await setup()
    const theory = plan({ settings: { minutes: 120, balance: 'theory' }, goal: 'java-backend' })
    const practice = plan({ settings: { minutes: 120, balance: 'practice' }, goal: 'java-backend' })
    expect(theory.activities[0]!.kind).toBe('new-concept')
    expect(practice.activities[0]!.kind).toBe('module-practice')
  })

  it('leaves foundation-level material out unless asked, and includes it as a Test Out when asked', async () => {
    const { content, plan } = await setup()
    const isFoundation = (id: string | undefined) =>
      id !== undefined && Math.min(...content.knowledgeById.get(id)!.objectives.map((o) => o.level)) <= 1
    const all = (p: DailyPlan) => [...p.activities, ...p.extra]
    const asNeeded = plan({ settings: { minutes: 120 }, goal: 'senior-backend' })
    expect(all(asNeeded).some((a) => isFoundation(a.conceptId))).toBe(false)
    // Preferred, so the check does not depend on how many new concepts the goal has: with
    // 'theory', foundations otherwise come after all of them and fall out of a full plan.
    const included = plan({
      settings: { minutes: 120, foundations: 'include', balance: 'theory', preferred: ['foundations'] },
      goal: 'distributed-systems',
    })
    const refresh = all(included).filter((a) => a.kind === 'foundations')
    expect(refresh.length).toBeGreaterThan(0)
    for (const a of refresh) {
      expect(isFoundation(a.conceptId)).toBe(true)
      // A Test Out first where the concept has two or more questions; otherwise its lesson or primer.
      const questions = content.knowledgeById
        .get(a.conceptId!)!
        .assessments.filter((m) => m.kind === 'question' && content.questionById.has(m.id))
      if (questions.length >= 2) expect(a.target.kind).toBe('test-out')
    }
  })

  it('plans foundation material as new material for a goal about foundations', async () => {
    const { plan } = await setup()
    const p = plan({ settings: { minutes: 60 }, goal: 'cs-foundations' })
    expect(p.activities.length).toBeGreaterThan(0)
    expect(p.activities.some((a) => a.kind === 'new-concept')).toBe(true)
  })
})

describe('interview horizons', () => {
  it('the day before: no new material, and rehearsal', async () => {
    const { plan } = await setup()
    const p = plan({ settings: { minutes: 60 }, goal: 'interview-tomorrow' })
    const kinds = [...p.activities, ...p.extra].map((a) => a.kind)
    for (const k of ['new-concept', 'foundations', 'module-practice', 'transfer'] as const)
      expect(kinds).not.toContain(k)
    expect(kinds).toContain('rehearsal')
    expect(p.horizonDays).toBe(1)
  })

  it('within three days: new material only where it is essential', async () => {
    const { content, plan } = await setup()
    const p = plan({ settings: { minutes: 120 }, goal: 'interview-3-days' })
    const goal = GOAL_BY_ID.get('interview-3-days')
    for (const a of [...p.activities, ...p.extra].filter((x) => x.kind === 'new-concept')) {
      expect(conceptRelevance(content.knowledgeById.get(a.conceptId!)!, goal)).toBe('essential')
    }
  })

  it('a custom interview goal counts days from the interview date and uses the priorities', async () => {
    const { content, plan } = await setup()
    const date = new Date(DAY_START + 5 * DAY).toISOString().slice(0, 10)
    const p = plan({ settings: { minutes: 120, priorities: ['kafka'] }, goal: 'custom-interview', interviewDate: date })
    expect(p.horizonDays).toBeGreaterThanOrEqual(5)
    expect(p.horizonDays).toBeLessThanOrEqual(6)
    const goal = GOAL_BY_ID.get('custom-interview')
    for (const a of [...p.activities, ...p.extra].filter((x) => x.conceptId && !x.conceptId.includes('#'))) {
      expect(inGoalScope(content.knowledgeById.get(a.conceptId!)!, goal, content.questionById, ['kafka'])).toBe(true)
    }
  })
})

describe('goals and relevance', () => {
  it('keeps every concept activity inside the goal', async () => {
    const { content, plan } = await setup()
    const goal = GOAL_BY_ID.get('financial-systems')!
    const p = plan({ settings: { minutes: 120 }, goal: goal.id })
    for (const a of [...p.activities, ...p.extra].filter((x) => x.conceptId)) {
      const id = a.conceptId!.split('#')[0]!
      expect(inGoalScope(content.knowledgeById.get(id)!, goal, content.questionById)).toBe(true)
    }
  })

  it('lets a goal change how important a concept is, without changing the registry', async () => {
    const { content } = await setup()
    const memory = content.knowledgeById.get('jvm-memory-areas')!
    const general = conceptRelevance(memory, undefined)
    expect(conceptRelevance(memory, GOAL_BY_ID.get('production-engineering'))).toBe('essential')
    expect(conceptRelevance(memory, GOAL_BY_ID.get('complete'))).toBe(general)
  })

  it('offers something useful for every goal', async () => {
    const { plan } = await setup()
    for (const g of GOALS) {
      const p = plan({
        settings: { minutes: 60, priorities: ['databases'] },
        goal: g.id,
        interviewDate: new Date(DAY_START + 10 * DAY).toISOString().slice(0, 10),
      })
      expect(p.activities.length, g.id).toBeGreaterThan(0)
    }
  })

  it('validates goal references', async () => {
    const { content } = await setup()
    const raw = { knowledge: content.knowledge, tracks: content.tracks } as unknown as Parameters<
      typeof validateGoals
    >[0]
    const findings: string[] = []
    validateGoals(raw, (f) => findings.push(f.message))
    expect(findings).toEqual([])
    const bad: Goal = {
      id: 'bad',
      title: 'Bad goal',
      summary: 'A goal that points at things that do not exist.',
      kind: 'interview',
      scope: { concepts: ['no-such-concept'] },
      trackId: 'no-track',
    }
    validateGoals(raw, (f) => findings.push(f.message), {}, [bad])
    expect(findings).toEqual([
      'unknown concept "no-such-concept" in scope',
      'unknown track "no-track"',
      'an interview goal needs horizonDays, or usePriorities with the interview date from the settings',
    ])
  })
})

describe('acting on the plan', () => {
  const event = (type: LearningEvent['type'], activity: string, at: number, reason?: string): LearningEvent => ({
    id: `${type}-${activity}-${at}`,
    type,
    at,
    activity,
    ...(reason ? { reason } : {}),
  })

  it('replacing an activity brings in the next one', async () => {
    const { plan } = await setup()
    const first = plan({ settings: { minutes: 30 }, goal: 'senior-backend' })
    const key = first.activities[0]!.key
    const after = plan({
      settings: { minutes: 30 },
      goal: 'senior-backend',
      events: [event('plan-activity-replaced', key, DAY_START + HOUR)],
    })
    expect(after.activities.map((a) => a.key)).not.toContain(key)
    expect(after.activities.length).toBeGreaterThan(0)
    expect(after.activities[0]!.key).toBe(first.extra[0]!.key)
  })

  it('reports progress: settled activities are skipped over, and only done ones count as done', async () => {
    const { content, plan } = await setup()
    // A budget large enough for three activities whatever the lesson lengths are.
    const today = plan({ settings: { minutes: 240 }, goal: 'senior-backend' })
    expect(today.activities.length).toBeGreaterThanOrEqual(3)
    const [first, second] = today.activities
    expect(planProgress(today, { attempts: [], events: [] }, content.knowledgeById)).toMatchObject({
      done: 0,
      settled: 0,
      total: today.activities.length,
      next: first,
    })
    const events = [
      event('plan-activity-skipped', first!.key, DAY_START + HOUR, 'Covered'),
      event('plan-activity-completed', second!.key, DAY_START + HOUR),
    ]
    const p = planProgress(today, { attempts: [], events }, content.knowledgeById)
    expect(p).toMatchObject({ done: 1, settled: 2 })
    expect(p.next).toBe(today.activities[2])
  })

  it('records a skip with its reason, and moves postponed work to the next day first', async () => {
    const { content, plan } = await setup()
    const today = plan({ settings: { minutes: 240 }, goal: 'senior-backend' })
    expect(today.activities.length).toBeGreaterThanOrEqual(2)
    const second = today.activities[1]!
    const skipped = event('plan-activity-skipped', second.key, DAY_START + HOUR, 'Already covered at work')
    expect(activityStatus(second, { attempts: [], events: [skipped] }, content.knowledgeById)).toBe('skipped')

    const postponed = event('plan-activity-postponed', second.key, DAY_START + HOUR)
    expect(activityStatus(second, { attempts: [], events: [postponed] }, content.knowledgeById)).toBe('postponed')
    const tomorrow = plan({
      settings: { minutes: 240 },
      goal: 'senior-backend',
      events: [postponed],
      dayStart: DAY_START + DAY,
    })
    expect(tomorrow.activities[0]).toMatchObject({ key: second.key, carried: true })
  })

  it('does not reshuffle while the learner works through the day', async () => {
    const { plan } = await setup()
    const morning = plan({ settings: { minutes: 60 }, goal: 'java-backend' })
    const work = [makeAttempt({ itemId: 'collections-map-001', answeredAt: DAY_START + 2 * HOUR })]
    const later = plan({ settings: { minutes: 60 }, goal: 'java-backend', attempts: work })
    expect(later.activities.map((a) => a.key)).toEqual(morning.activities.map((a) => a.key))
  })

  it('tells done, started and to-do apart from today’s work, without crediting a page view', async () => {
    const { content } = await setup()
    const practice = {
      key: 'p',
      kind: 'practice' as const,
      title: '',
      reason: '',
      minutes: 6,
      target: { kind: 'practice' as const, itemIds: ['a', 'b'] },
    }
    const one = [makeAttempt({ itemId: 'a', answeredAt: DAY_START + HOUR })]
    const both = [...one, makeAttempt({ itemId: 'b', answeredAt: DAY_START + 2 * HOUR })]
    expect(activityStatus(practice, { attempts: [], events: [] }, content.knowledgeById)).toBe('todo')
    expect(activityStatus(practice, { attempts: one, events: [] }, content.knowledgeById)).toBe('started')
    expect(activityStatus(practice, { attempts: both, events: [] }, content.knowledgeById)).toBe('done')

    const lesson = { ...practice, key: 'l', target: { kind: 'lesson' as const, lessonId: 'x' } }
    const read: LearningEvent = {
      id: 'e',
      type: 'segment-completed',
      at: DAY_START + HOUR,
      lessonId: 'x',
      segmentId: 's',
    }
    expect(activityStatus(lesson, { attempts: [], events: [read] }, content.knowledgeById)).toBe('started')

    const primer = {
      ...practice,
      key: 'r',
      target: { kind: 'primer' as const, id: 'databases/transactions-isolation' },
    }
    expect(activityStatus(primer, { attempts: [], events: [] }, content.knowledgeById)).toBe('todo')
    expect(
      activityStatus(
        primer,
        { attempts: [], events: [event('plan-activity-completed', 'r', DAY_START + HOUR)] },
        content.knowledgeById,
      ),
    ).toBe('done')
  })
})
