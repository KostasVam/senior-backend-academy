/**
 * Turns an attempt into a score between 0 and 1.
 *
 *   automatic:      correctness × confidence factor × hint factor
 *   self-assessed:  SELF_ASSESSMENT_CAP × rubric fraction
 *   blended:        the stored value (lab and incident scores are already final)
 *
 * A correct guess earns a quarter of full credit: roughly the chance rate on a
 * four-option question, so it is not mistaken for understanding.
 */
import { CONFIDENCE_FACTOR, HINT_FACTOR, HINT_FLOOR, INDEPENDENCE_WINDOW_MS, SELF_ASSESSMENT_CAP } from './constants'
import type { Attempt, Confidence } from './types'

export function effectiveConfidence(attempt: Pick<Attempt, 'confidence' | 'grading'>): Confidence {
  // "I don't know" followed by a correct selection is treated as a guess.
  if (attempt.confidence === 'did-not-know' && attempt.grading.raw > 0) return 'guessed'
  return attempt.confidence
}

export function hintFactor(hintsUsed: number): number {
  return hintsUsed <= 0 ? 1 : Math.max(HINT_FLOOR, HINT_FACTOR ** hintsUsed)
}

export function attemptScore(attempt: Attempt): number {
  if (attempt.revealed) return 0
  switch (attempt.grading.kind) {
    case 'blended':
      return attempt.grading.raw
    case 'self':
      return SELF_ASSESSMENT_CAP * attempt.grading.raw
    case 'auto':
      return attempt.grading.raw * CONFIDENCE_FACTOR[effectiveConfidence(attempt)] * hintFactor(attempt.hintsUsed)
  }
}

export interface ClassifiedAttempt {
  attempt: Attempt
  /** False when the learner saw feedback on this item less than 18 hours earlier, or answered it as guided practice in a lesson. */
  independent: boolean
  /** First attempt ever recorded for the item. */
  first: boolean
}

/**
 * Marks each attempt as independent or not. Dependent attempts stay in history
 * and in "repeat accuracy" but do not count toward mastery or scheduling.
 */
export function classifyAttempts(attempts: readonly Attempt[]): ClassifiedAttempt[] {
  const sorted = [...attempts].sort((a, b) => a.answeredAt - b.answeredAt || a.id.localeCompare(b.id))
  const lastFeedback = new Map<string, number>()
  return sorted.map((attempt) => {
    const previous = lastFeedback.get(attempt.itemId)
    lastFeedback.set(attempt.itemId, Math.max(previous ?? 0, attempt.feedbackAt))
    return {
      attempt,
      first: previous === undefined,
      independent: attempt.context?.stage !== 'guided' && (previous === undefined || attempt.startedAt - previous >= INDEPENDENCE_WINDOW_MS),
    }
  })
}

/**
 * Whether the attempt counts as a correct answer for plain accuracy statistics. An incident is
 * correct when its root cause was found (`grading.correct`): a good mitigation with a wrong
 * diagnosis is a partial score, not a correct answer (Part 9A, AI-008).
 */
export function isCorrect(attempt: Attempt): boolean {
  if (attempt.revealed) return false
  if (attempt.grading.kind === 'auto' || attempt.itemKind === 'incident') return attempt.grading.correct
  return attempt.grading.raw >= 0.7
}
