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
 * Within each slot, an item on an essential objective not yet shown is preferred, and places
 * left after the four slots go first to essential objectives still uncovered, so that a test
 * answered correctly can cover what a demonstrated concept requires (states.ts).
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
import type { QuestionMeta } from '@/content/meta'
import type { Rng } from '@/domain/rng'
import { classifyEvidence, isConfidentMistake, type EvidenceOptions } from '@/domain/evidence/classify'
import type { Attempt } from '@/domain/types'
import { computeConceptEvidence } from './evidence'
import { conceptState, demonstrationGapFor, type StateContext } from './states'

export const TEST_OUT_PER_CONCEPT = 4
/** With several concepts, fewer items each, and a cap on the whole session. */
export const TEST_OUT_PER_CONCEPT_IN_GROUP = 3
export const TEST_OUT_MAX_ITEMS = 12
/**
 * "Retained" is decided by the concept state rule (states.ts): a correct answer on a question not
 * seen before, at least this long after the concept was demonstrated. Re-exported for the UI.
 */
export { RETENTION_GAP_MS } from '@/domain/constants'

export type TestOutSlot = 'objective' | 'recall' | 'mechanism' | 'application' | 'misconception'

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
  questions: ReadonlyMap<string, QuestionMeta>,
  attempts: readonly Attempt[],
  now: number,
  rng: Rng,
  options: EvidenceOptions,
): TestOutPlan {
  const recent = new Set(
    attempts.filter((a) => now - (a.feedbackAt ?? a.answeredAt) < INDEPENDENCE_WINDOW_MS).map((a) => a.itemId),
  )
  const facts = classifyEvidence(
    attempts.filter((a) => a.itemKind !== 'flashcard' && a.answeredAt <= now),
    options,
  )
  const confidentWrong = new Set(facts.filter(isConfidentMistake).map((f) => f.attempt.itemId))
  const correctItems = new Set(facts.filter((f) => f.independent && f.correct).map((f) => f.attempt.itemId))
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
    // Essential objectives without an independent correct answer yet.
    const needed = new Set(
      concept.objectives
        .filter((o) => o.relevance === 'essential')
        .filter((o) => !concept.assessments.some((m) => m.objective === o.id && correctItems.has(m.id)))
        .map((o) => o.id),
    )
    const take = (slot: TestOutSlot, match: (m: (typeof pool)[number]) => boolean) => {
      if (plan.itemIds.length >= TEST_OUT_MAX_ITEMS) return
      if (Object.values(plan.slots).filter((s) => s.conceptId === concept.id).length >= perConcept) return
      const candidates = pool.filter((x) => !used.has(x.id) && match(x))
      const m = candidates.find((x) => needed.has(x.objective)) ?? candidates[0]
      if (!m) return
      needed.delete(m.objective)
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
    // Remaining places: essential objectives still uncovered first, then any distinct item.
    for (const id of [...needed]) take('objective', (m) => m.objective === id)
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


/**
 * The outcome of a Test Out session for one concept. `sessionAttempts` are the attempts made
 * in the session; `history` is every attempt on the current item revisions (`Derived.attempts`),
 * used to decide independence, demonstration and retention by the concept state rule.
 * `ctx` gives the lesson events, so that an answer just after studying is not called retention.
 */
export function testOutOutcome(
  concept: Concept,
  sessionAttempts: readonly Attempt[],
  history: readonly Attempt[],
  options: EvidenceOptions,
  ctx: Pick<StateContext, 'events' | 'lessons'> = { events: [], lessons: [] },
): ConceptTestOutResult {
  const mapping = new Map(concept.assessments.map((m) => [m.id, m]))
  const facts = new Map(classifyEvidence(history.filter((a) => a.itemKind !== 'flashcard'), options).map((f) => [f.attempt.id, f]))
  // A repeat within 18 hours of feedback, or an answer given with a hint, is not independent evidence: leave it out.
  const answeredHere = sessionAttempts.filter((a) => mapping.has(a.itemId))
  const mine = answeredHere.filter((a) => facts.get(a.id)?.independent)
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
        ? 'The questions answered here were repeats within 18 hours or used a hint, so they are not independent evidence.'
        : 'No question on this concept was answered, so the test says nothing about it.',
    )
  }

  const isCorrect = (a: Attempt) => Boolean(facts.get(a.id)?.independent && facts.get(a.id)?.correct)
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

  // Every answer here was correct. Whether that demonstrates the concept is decided by the one
  // rule of the concept states, over everything answered so far.
  const end = Math.max(...answeredHere.map((a) => a.answeredAt))
  const evidence = computeConceptEvidence([concept], history, end, options).get(concept.id)
  const gap = demonstrationGapFor(concept, evidence, end)
  if (gap) return result('not-independently-demonstrated', gap, correct.length)

  // Retention by the one rule of the concept states (P9A.13 review: Test Out had its own).
  const state = conceptState(concept, evidence, { ...ctx, now: end })
  const retained = state.retention.some((r) => r.kind !== 'same-item' && r.at >= Math.min(...mine.map((a) => a.answeredAt)))
  return retained
    ? result(
        'retained',
        'Correct now on a question not seen before, at least a week after the concept was demonstrated: the knowledge has lasted.',
        correct.length,
      )
    : result(
        'demonstrated',
        'Every answer was correct, on more than one question and beyond recognising an option. A check in a week or more would show whether it lasts.',
        correct.length,
      )
}
