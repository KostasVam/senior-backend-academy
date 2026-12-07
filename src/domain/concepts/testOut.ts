/**
 * Test Out: a short independent check on one or more registry concepts, for a learner who
 * believes they already know them.
 *
 * Selection, per concept, from the questions the registry maps to it:
 *  1. recall: asked recall-first, so the learner answers from memory before seeing options;
 *  2. mechanism: an item mapped with the mechanism dimension;
 *  3. application: an item mapped with application, troubleshooting or transfer;
 *  4. misconception check: an item the learner once answered wrongly while sure, otherwise
 *     the unused item on the concept's highest-level objective.
 * Items are distinct, and items answered in the last 18 hours are left out, because their
 * attempts would not be independent. Questions never answered before are preferred, so that a
 * check after a delay tests the concept rather than memory of one question. A slot without a
 * candidate is skipped.
 *
 * The outcome describes this test only. It is never a permanent label of the learner, and a
 * concept the test could not reach is reported as not assessed, not as unknown.
 */
import { INDEPENDENCE_WINDOW_MS } from '@/domain/constants'
import type { Concept, DeclarableDimension } from '@/domain/content/knowledge'
import type { Question } from '@/domain/content/schema'
import type { Rng } from '@/domain/rng'
import { attemptScore, classifyAttempts, effectiveConfidence } from '@/domain/scoring'
import type { Attempt } from '@/domain/types'
import { DEMONSTRATED_SCORE } from './evidence'

export const TEST_OUT_PER_CONCEPT = 4
/** With several concepts, fewer items each, and a cap on the whole session. */
export const TEST_OUT_PER_CONCEPT_IN_GROUP = 3
export const TEST_OUT_MAX_ITEMS = 12
/** "Retained" needs an independent correct answer on the concept at least this long before the test. */
export const RETENTION_GAP_MS = 7 * 24 * 3_600_000

export type TestOutSlot = 'recall' | 'mechanism' | 'application' | 'misconception'

export interface TestOutPlan {
  itemIds: string[]
  /** Items to ask recall-first. */
  recallItems: string[]
  /** Which concept and slot each item serves. */
  slots: Record<string, { conceptId: string; slot: TestOutSlot }>
  /** Concepts with fewer than two questions available: Test Out cannot demonstrate them. */
  tooFewItems: string[]
}

const APPLICATION: readonly DeclarableDimension[] = ['application', 'troubleshooting', 'transfer']

export function buildTestOut(
  concepts: readonly Concept[],
  questions: ReadonlyMap<string, Question>,
  attempts: readonly Attempt[],
  now: number,
  rng: Rng,
): TestOutPlan {
  const recent = new Set(
    attempts.filter((a) => now - (a.feedbackAt ?? a.answeredAt) < INDEPENDENCE_WINDOW_MS).map((a) => a.itemId),
  )
  const confidentWrong = new Set(
    attempts
      .filter((a) => !a.revealed && attemptScore(a) < DEMONSTRATED_SCORE && effectiveConfidence(a) === 'knew')
      .map((a) => a.itemId),
  )
  const seen = new Set(attempts.map((a) => a.itemId))
  const perConcept = concepts.length > 1 ? TEST_OUT_PER_CONCEPT_IN_GROUP : TEST_OUT_PER_CONCEPT
  const used = new Set<string>()
  const plan: TestOutPlan = { itemIds: [], recallItems: [], slots: {}, tooFewItems: [] }

  for (const concept of concepts) {
    const levelOf = new Map(concept.objectives.map((o) => [o.id, o.level]))
    // Shuffled, then unseen questions first; the sort is stable, so the shuffle orders each group.
    const pool = rng
      .shuffle(concept.assessments.filter((m) => m.kind === 'question' && questions.has(m.id) && !recent.has(m.id)))
      .sort((a, b) => Number(seen.has(a.id)) - Number(seen.has(b.id)))
    if (pool.length < 2) plan.tooFewItems.push(concept.id)
    const take = (slot: TestOutSlot, match: (m: (typeof pool)[number]) => boolean) => {
      if (plan.itemIds.length >= TEST_OUT_MAX_ITEMS) return
      if (Object.values(plan.slots).filter((s) => s.conceptId === concept.id).length >= perConcept) return
      const m = pool.find((x) => !used.has(x.id) && match(x))
      if (!m) return
      used.add(m.id)
      plan.itemIds.push(m.id)
      plan.slots[m.id] = { conceptId: concept.id, slot }
      if (slot === 'recall' && questions.get(m.id)!.interaction !== 'open') plan.recallItems.push(m.id)
    }
    // A choice question asked recall-first tests recall; an open question tests it directly.
    take('recall', (m) => m.dimensions.includes('recall') || questions.get(m.id)!.interaction !== 'open')
    take('mechanism', (m) => m.dimensions.includes('mechanism'))
    take('application', (m) => m.dimensions.some((d) => APPLICATION.includes(d)))
    take('misconception', (m) => confidentWrong.has(m.id))
    if (!Object.values(plan.slots).some((s) => s.conceptId === concept.id && s.slot === 'misconception')) {
      const unused = pool.filter((m) => !used.has(m.id))
      const highest = Math.max(0, ...unused.map((m) => levelOf.get(m.objective) ?? 0))
      take('misconception', (m) => levelOf.get(m.objective) === highest)
    }
    // Fill the remaining places for this concept with any distinct item.
    while (
      Object.values(plan.slots).filter((s) => s.conceptId === concept.id).length < Math.min(perConcept, pool.length)
    ) {
      const before = plan.itemIds.length
      take('mechanism', () => true)
      if (plan.itemIds.length === before) break
    }
  }
  return plan
}

export type TestOutOutcome =
  'not-assessed' | 'unfamiliar' | 'partial' | 'not-independently-demonstrated' | 'demonstrated' | 'retained'

export const TEST_OUT_OUTCOME_LABEL: Record<TestOutOutcome, string> = {
  'not-assessed': 'Not assessed',
  unfamiliar: 'Unfamiliar',
  partial: 'Partially understood',
  'not-independently-demonstrated': 'Understood, not yet independently demonstrated',
  demonstrated: 'Demonstrated',
  retained: 'Retained',
}

export interface ConceptTestOutResult {
  conceptId: string
  outcome: TestOutOutcome
  answered: number
  correct: number
  /** One sentence on why this outcome, shown with it. */
  reason: string
}

const RECOGNITION_ONLY: readonly DeclarableDimension[] = ['recognition']

/**
 * The outcome of a Test Out session for one concept. `sessionAttempts` are the attempts made
 * in the session; `history` is every attempt, used to decide independence and retention.
 */
export function testOutOutcome(
  concept: Concept,
  sessionAttempts: readonly Attempt[],
  history: readonly Attempt[],
  sessionStart: number,
): ConceptTestOutResult {
  const mapping = new Map(concept.assessments.map((m) => [m.id, m]))
  const independent = new Set(
    classifyAttempts(history)
      .filter((c) => c.independent)
      .map((c) => c.attempt.id),
  )
  // A repeat within 18 hours of feedback is neither right nor wrong as evidence: leave it out.
  const answeredHere = sessionAttempts.filter((a) => mapping.has(a.itemId))
  const mine = answeredHere.filter((a) => independent.has(a.id))
  const result = (outcome: TestOutOutcome, reason: string, correct = 0): ConceptTestOutResult => ({
    conceptId: concept.id,
    outcome,
    answered: mine.length,
    correct,
    reason,
  })
  if (!mine.length) {
    return result(
      'not-assessed',
      answeredHere.length
        ? 'The questions answered here had been answered within the last 18 hours, so they are not independent evidence.'
        : 'No question on this concept was answered, so the test says nothing about it.',
    )
  }

  const isCorrect = (a: Attempt) => independent.has(a.id) && !a.revealed && attemptScore(a) >= DEMONSTRATED_SCORE
  const correct = mine.filter(isCorrect)
  const wrong = mine.length - correct.length
  if (!correct.length)
    return result('unfamiliar', 'No answer was correct, or the correct ones were guesses. Start from the foundations.')
  if (wrong > 0)
    return result(
      'partial',
      `${correct.length} of ${mine.length} answers were correct. The others show what to study.`,
      correct.length,
    )

  const items = new Set(correct.map((a) => a.itemId))
  const beyondRecognition = correct.some((a) =>
    mapping.get(a.itemId)!.dimensions.some((d) => !RECOGNITION_ONLY.includes(d)),
  )
  const autoGraded = correct.some((a) => a.grading.kind !== 'self')
  if (items.size < 2)
    return result(
      'not-independently-demonstrated',
      'One correct answer is not enough to show the concept: a single answer can be a lucky one.',
      correct.length,
    )
  if (!beyondRecognition)
    return result(
      'not-independently-demonstrated',
      'Every correct answer only recognised the right option; none showed the mechanism or an application.',
      correct.length,
    )
  if (!autoGraded)
    return result(
      'not-independently-demonstrated',
      'Every correct answer was self-assessed. Answer one automatically graded question to confirm it.',
      correct.length,
    )

  const earlier = history.some(
    (a) => mapping.has(a.itemId) && a.answeredAt <= sessionStart - RETENTION_GAP_MS && isCorrect(a),
  )
  return earlier
    ? result('retained', 'Correct now, and also correct at least a week ago: the knowledge has lasted.', correct.length)
    : result(
        'demonstrated',
        'Every answer was correct, on more than one question and beyond recognising an option. A check in a week or more would show whether it lasts.',
        correct.length,
      )
}
