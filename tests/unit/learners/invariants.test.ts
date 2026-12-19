/**
 * Part 9A (P9A.12): boundary tests at each threshold of the evidence model, and metamorphic
 * tests: changes to a history that must never make the Academy conclude more than before.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { GOAL_BY_ID } from '@/content/goals'
import { buildCoachContext } from '@/domain/coach/context'
import type { ContentIndex } from '@/content/repository'
import { INDEPENDENCE_WINDOW_MS, RETENTION_GAP_MS, REVIEW_AFTER_MS, REVIEW_AFTER_RETAINED_MS, SELF_ASSESSMENT_CAP } from '@/domain/constants'
import { isShown, type ConceptState } from '@/domain/concepts/states'
import { classifyEvidence, DEMONSTRATED_SCORE, evidenceOptions, isConfidentMistake } from '@/domain/evidence/classify'
import { planForDay } from '@/domain/plan/daily'
import { studyDayStart } from '@/domain/srs'
import { DEFAULT_PLAN_SETTINGS, type Attempt, type LearningEvent } from '@/domain/types'
import { testContent } from '../../helpers'
import { answer, answers, DAY, demonstrationSet, HOUR, itemsOf, snapshotOf, START, view } from './builder'

const snap = (projects: unknown[]) => snapshotOf([], [], { projects: projects as never })

let content: ContentIndex
beforeAll(async () => {
  content = await testContent()
})

const CONCEPT = 'db-connection-pool'
/** Higher is a stronger conclusion. */
const RANK: Record<ConceptState, number> = {
  'not-assessed': 0,
  learning: 1,
  'needs-practice': 1,
  'needs-review': 2,
  demonstrated: 3,
  retained: 4,
}
const stateAt = (attempts: Attempt[], now: number, events: LearningEvent[] = []) => view(content, CONCEPT, attempts, now, events).state

describe('boundaries', () => {
  it(`a self-graded score of ${DEMONSTRATED_SCORE} after the cap is correct; just below is not`, () => {
    const open = content.questions.find((q) => q.interaction === 'open')!.id
    const fact = (raw: number) => classifyEvidence([answer(content, open, START, { raw })], evidenceOptions(content))[0]!
    const boundary = DEMONSTRATED_SCORE / SELF_ASSESSMENT_CAP
    expect(fact(Math.min(1, boundary + 1e-9)).correct).toBe(true)
    expect(fact(boundary - 0.001).correct).toBe(false)
  })

  it('an automatic answer counts only when fully correct: partial credit is not a correct answer (P9A.13 review)', () => {
    const item = itemsOf(content, CONCEPT, { automatic: true })[0]!
    const fact = (o: Parameters<typeof answer>[3]) => classifyEvidence([answer(content, item, START, o)], evidenceOptions(content))[0]!
    // A multi-select with one distractor among the right options: raw 0.75, graded wrong.
    const partial = fact({ raw: 0.75 })
    expect(partial.attempt.grading.correct).toBe(false)
    expect(partial.correct).toBe(false)
    expect(isConfidentMistake(partial)).toBe(true)
    expect(fact({ raw: 1 }).correct).toBe(true)
    // Fully correct but unsure: 1 x 0.75 still reaches the threshold; a guess (0.25) never does.
    expect(fact({ raw: 1, confidence: 'uncertain' }).correct).toBe(true)
    expect(fact({ raw: 1, confidence: 'guessed' }).correct).toBe(false)
  })

  it('an answer started 18 hours after feedback on the same item is independent; a moment earlier it is a repeat', () => {
    const item = itemsOf(content, CONCEPT, { automatic: true })[0]!
    const first = answer(content, item, START)
    const second = (startedAt: number) =>
      classifyEvidence([first, answer(content, item, startedAt + 60_000, { extra: { startedAt } })], evidenceOptions(content))[1]!
    expect(second(START + INDEPENDENCE_WINDOW_MS).independent).toBe(true)
    expect(second(START + INDEPENDENCE_WINDOW_MS - 1).assistance).toEqual(['repeat'])
  })

  it('retention needs a new question at least seven days after the concept was first demonstrated', () => {
    const transferFree = demonstrationSet(content, CONCEPT)
    const unseen = itemsOf(content, CONCEPT, { automatic: true }).find((id) => !transferFree.includes(id))!
    const shown = answers(content, transferFree, START)
    const demonstratedAt = START + (transferFree.length - 1) * HOUR
    const at = (t: number) => stateAt([...shown, answer(content, unseen, t)], t + 1).state
    expect(at(demonstratedAt + RETENTION_GAP_MS)).toBe('retained')
    expect(at(demonstratedAt + RETENTION_GAP_MS - HOUR)).toBe('demonstrated')
  })

  it('a demonstrated concept needs review 21 days after its last correct answer, a retained one after 56', () => {
    const set = demonstrationSet(content, CONCEPT)
    const shown = answers(content, set, START)
    const last = START + (set.length - 1) * HOUR
    expect(stateAt(shown, last + REVIEW_AFTER_MS - 1).state).toBe('demonstrated')
    expect(stateAt(shown, last + REVIEW_AFTER_MS).state).toBe('needs-review')
    const unseen = itemsOf(content, CONCEPT, { automatic: true }).find((id) => !set.includes(id))!
    const retainedAt = last + 8 * DAY
    const retained = [...shown, answer(content, unseen, retainedAt)]
    expect(stateAt(retained, retainedAt + REVIEW_AFTER_RETAINED_MS - 1).state).toBe('retained')
    expect(stateAt(retained, retainedAt + REVIEW_AFTER_RETAINED_MS).state).toBe('needs-review')
  })
})

describe('metamorphic: what must never raise a conclusion', () => {
  const set = () => demonstrationSet(content, CONCEPT)
  const now = START + 2 * DAY

  it('reading lessons alone changes nothing', () => {
    const lesson = content.lessons.find((l) => l.objectives.some((o) => o.concept === CONCEPT))
    const events: LearningEvent[] = lesson
      ? [
          { id: 'e1', type: 'lesson-started', at: START, lessonId: lesson.id } as LearningEvent,
          { id: 'e2', type: 'lesson-completed', at: START + HOUR, lessonId: lesson.id } as LearningEvent,
        ]
      : []
    expect(lesson).toBeDefined()
    expect(stateAt([], now, events)).toEqual(stateAt([], now))
    const shown = answers(content, set(), START)
    expect(RANK[stateAt(shown, now, events).state]).toBeLessThanOrEqual(RANK[stateAt(shown, now).state])
  })

  it('adding a hint to any answer never raises the state', () => {
    const shown = answers(content, set(), START)
    const base = RANK[stateAt(shown, now).state]
    shown.forEach((_, i) => {
      const hinted = shown.map((a, j) => (j === i ? { ...a, hintsUsed: 1 } : a))
      expect(RANK[stateAt(hinted, now).state]).toBeLessThanOrEqual(base)
    })
  })

  it('revealing the answer never creates a correct answer', () => {
    const shown = answers(content, set(), START).map((a) => ({ ...a, revealed: true }))
    for (const f of classifyEvidence(shown, evidenceOptions(content))) expect(f.correct).toBe(false)
    expect(isShown(stateAt(shown, now).state)).toBe(false)
  })

  it('repeating the same question at once adds no distinct independent question', () => {
    const shown = answers(content, set(), START)
    const repeat = answer(content, set()[0]!, START + 5 * HOUR)
    const distinct = (attempts: Attempt[]) =>
      new Set(classifyEvidence(attempts, evidenceOptions(content)).filter((f) => f.independent && f.correct).map((f) => f.attempt.itemId)).size
    expect(distinct([...shown, repeat])).toBe(distinct(shown))
    const fact = classifyEvidence([...shown, repeat], evidenceOptions(content)).find((f) => f.attempt.id === repeat.id)!
    expect(fact.independent).toBe(false)
    expect(fact.assistance).toEqual(['repeat'])
  })

  it('a correct answer on another concept does not change this concept', () => {
    const wrong = answers(content, set(), START, { correct: false })
    const other = demonstrationSet(content, 'java-hashmap')
    expect(stateAt([...wrong, ...answers(content, other, START + DAY)], now)).toEqual(stateAt(wrong, now))
  })

  it('a wrong answer on an essential objective is not cancelled by a later correct answer on another objective', () => {
    // java-hashmap: each essential objective has one question.
    const shownSet = demonstrationSet(content, 'java-hashmap')
    const shown = answers(content, shownSet, START)
    const keys = itemsOf(content, 'java-hashmap', { objective: 'jh-keys', automatic: true })[0]!
    const other = shownSet.find((id) => id !== keys)!
    const lapse = answer(content, keys, START + 10 * DAY, { correct: false })
    const later = answer(content, other, START + 11 * DAY)
    const s = view(content, 'java-hashmap', [...shown, lapse, later], START + 11 * DAY + HOUR).state
    expect(s.state).toBe('learning')
    expect(s.coverage.nextEssential?.id).toBe('jh-keys')
    // Answering that objective correctly again restores it.
    const fixed = answer(content, keys, START + 12 * DAY)
    expect(view(content, 'java-hashmap', [...shown, lapse, later, fixed], START + 12 * DAY + HOUR).state.state).toBe('demonstrated')
  })

  it('changing the learning goal leaves the facts and the concept state as they were', () => {
    const shown = answers(content, set(), START)
    const before = structuredClone(shown)
    for (const goalId of ['production-engineering', 'java-backend', 'cloud-platform-engineering'])
      planForDay({
        content,
        attempts: shown,
        events: [],
        settings: { ...DEFAULT_PLAN_SETTINGS, goalId },
        goal: GOAL_BY_ID.get(goalId),
        interviewDate: undefined,
        dailyReviewCap: 30,
        dayStart: studyDayStart(now),
      })
    expect(shown).toEqual(before)
    expect(stateAt(shown, now)).toEqual(stateAt(before, now))
  })

  it('replaying the same history at the same time gives the same result', () => {
    const shown = answers(content, set(), START)
    expect(view(content, CONCEPT, shown, now)).toEqual(view(content, CONCEPT, shown, now))
  })

  it('a project marked complete is not evidence', () => {
    const project = content.projects[0]!
    const done = {
      id: project.id,
      projectId: project.id,
      projectRev: 1,
      templateVersion: '1.0.0',
      assistance: 'independent',
      stages: Object.fromEntries(project.stages.map((s) => [s.id, { status: 'done', tasks: [], hints: [], note: '', updatedAt: START }])),
      acceptance: {},
      testReports: [],
      decisions: [],
      observations: [],
      review: [],
      interview: {},
      startedAt: START,
      updatedAt: START,
    }
    const without = buildCoachContext({ snapshot: snap([]), content, now, appVersion: 'test' })
    const withProject = buildCoachContext({ snapshot: snap([done]), content, now, appVersion: 'test' })
    expect(withProject.evidence).toEqual(without.evidence)
  })
})
