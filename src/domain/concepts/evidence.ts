/**
 * Concept evidence: what the attempt history shows about each registry concept, kept apart
 * by evidence dimension and by source.
 *
 * - Only attempts on items that the registry maps to the concept count, and each counts
 *   only for the objective and dimensions of its mapping.
 * - Independent and assisted attempts are kept apart. Guided lesson practice, attempts
 *   within 18 hours of feedback on the same item, and revealed answers are never
 *   independent.
 * - Self-assessed attempts are counted separately from automatically graded ones.
 * - Recall written before the options of a choice question is counted as recall only when
 *   the learner rated it against the explanation, and always as self-assessed.
 *
 * This is the base of the per-concept view. Learning states and retention (states.ts) are
 * derived from it. Nothing here is stored.
 */
import type { Concept, DeclarableDimension } from '@/domain/content/knowledge'
import { attemptScore, classifyAttempts, effectiveConfidence } from '@/domain/scoring'
import type { Attempt } from '@/domain/types'

/** A correct answer is one scoring at least this after confidence and hints. A guess (0.25) never reaches it. */
export const DEMONSTRATED_SCORE = 0.7

export interface DimensionEvidence {
  /** Independent attempts and how many were correct. */
  independent: number
  independentCorrect: number
  /** Of those, how many were self-assessed. */
  selfAssessed: number
  /** Assisted attempts: guided practice, dependent repeats. Shown, never counted as independent. */
  assisted: number
  /** Distinct items with an independent correct answer. Repeating one item does not raise it. */
  distinctItemsCorrect: number
  lastIndependentAt?: number
  lastCorrectAt?: number
  /** Whether the most recent independent attempt in this dimension was correct. */
  latestCorrect?: boolean
  /** Independent wrong answers given with "I knew it": the strongest sign of a misconception. */
  confidentWrong: number
}

export interface ConceptEvidence {
  conceptId: string
  byDimension: Partial<Record<DeclarableDimension, DimensionEvidence>>
  /** Objective ids with at least one independent correct answer. */
  objectivesDemonstrated: string[]
  /** Items of the concept the learner has attempted at all. */
  itemsAttempted: number
  itemsMapped: number
  /** All independent attempts on the concept's items, oldest first, for retention analysis. */
  timeline: TimelineEntry[]
  /** When each attempted item of the concept was first answered, independently or not. */
  firstSeen: Record<string, number>
}

export interface TimelineEntry {
  itemId: string
  at: number
  correct: boolean
  objective: string
  dimensions: DeclarableDimension[]
  /** Graded by the learner against a rubric rather than automatically. */
  self: boolean
}

/** Whether an attempt counts as correct for concept evidence: not revealed, and scoring at least DEMONSTRATED_SCORE. */
export function evidenceCorrect(attempt: Attempt): boolean {
  return !attempt.revealed && attemptScore(attempt) >= DEMONSTRATED_SCORE
}

/** A wrong answer (by `evidenceCorrect`) given with "I knew it": the strongest sign of a misconception. */
export function isConfidentWrong(attempt: Attempt): boolean {
  return !evidenceCorrect(attempt) && effectiveConfidence(attempt) === 'knew'
}

function empty(): DimensionEvidence {
  return {
    independent: 0,
    independentCorrect: 0,
    selfAssessed: 0,
    assisted: 0,
    distinctItemsCorrect: 0,
    confidentWrong: 0,
  }
}

export function computeConceptEvidence(
  concepts: readonly Concept[],
  attempts: readonly Attempt[],
  now: number,
): Map<string, ConceptEvidence> {
  const classified = classifyAttempts(attempts.filter((a) => a.answeredAt <= now && a.itemKind !== 'flashcard'))
  const byItem = new Map<string, typeof classified>()
  for (const c of classified) {
    const list = byItem.get(c.attempt.itemId)
    if (list) list.push(c)
    else byItem.set(c.attempt.itemId, [c])
  }
  const result = new Map<string, ConceptEvidence>()
  for (const concept of concepts) {
    const byDimension: ConceptEvidence['byDimension'] = {}
    const distinct = new Map<DeclarableDimension, Set<string>>()
    const objectives = new Set<string>()
    const timeline: ConceptEvidence['timeline'] = []
    const firstSeen: Record<string, number> = {}
    let itemsAttempted = 0
    for (const mapping of concept.assessments) {
      const history = byItem.get(mapping.id) ?? []
      if (history.length) itemsAttempted++
      for (const { attempt, independent } of history) {
        const correct = evidenceCorrect(attempt)
        const self = attempt.grading.kind === 'self'
        firstSeen[attempt.itemId] = Math.min(firstSeen[attempt.itemId] ?? Infinity, attempt.answeredAt)
        if (independent) {
          timeline.push({
            itemId: attempt.itemId,
            at: attempt.answeredAt,
            correct,
            objective: mapping.objective,
            dimensions: [...mapping.dimensions],
            self,
          })
          if (correct) objectives.add(mapping.objective)
        }
        for (const d of mapping.dimensions) {
          const e = (byDimension[d] ??= empty())
          if (!independent) {
            e.assisted++
            continue
          }
          e.independent++
          if (self) e.selfAssessed++
          if (attempt.answeredAt >= (e.lastIndependentAt ?? 0)) e.latestCorrect = correct
          e.lastIndependentAt = Math.max(e.lastIndependentAt ?? 0, attempt.answeredAt)
          if (correct) {
            e.independentCorrect++
            e.lastCorrectAt = Math.max(e.lastCorrectAt ?? 0, attempt.answeredAt)
            const set = distinct.get(d) ?? new Set<string>()
            set.add(attempt.itemId)
            distinct.set(d, set)
          } else if (isConfidentWrong(attempt)) e.confidentWrong++
        }
        // Recall written before the options appeared is recall evidence of its own, self-assessed.
        if (independent && attempt.recall && attempt.recall.selfRating !== undefined) {
          const e = (byDimension.recall ??= empty())
          const recalled = !attempt.recall.dontKnow && attempt.recall.selfRating === 1
          e.independent++
          e.selfAssessed++
          if (attempt.answeredAt >= (e.lastIndependentAt ?? 0)) e.latestCorrect = recalled
          e.lastIndependentAt = Math.max(e.lastIndependentAt ?? 0, attempt.answeredAt)
          if (recalled) {
            e.independentCorrect++
            e.lastCorrectAt = Math.max(e.lastCorrectAt ?? 0, attempt.answeredAt)
            const set = distinct.get('recall') ?? new Set<string>()
            set.add(attempt.itemId)
            distinct.set('recall', set)
          }
        }
      }
    }
    for (const [d, set] of distinct) byDimension[d]!.distinctItemsCorrect = set.size
    timeline.sort((a, b) => a.at - b.at)
    result.set(concept.id, {
      conceptId: concept.id,
      byDimension,
      objectivesDemonstrated: [...objectives].sort(),
      itemsAttempted,
      itemsMapped: concept.assessments.length,
      timeline,
      firstSeen,
    })
  }
  return result
}

/**
 * Answers on a concept, each attempt counted once (unlike the per-dimension counts above, where
 * an attempt counts in every dimension its mapping lists). Independence and correctness are
 * those of `computeConceptEvidence`.
 */
export interface AnswerCounts {
  independent: number
  /** Guided practice and repeats within 18 hours of feedback. */
  assisted: number
  /** Independent answers graded by the learner. */
  selfAssessed: number
  /** Independent answers that are `isConfidentWrong`. */
  confidentWrong: number
}

/** Answer counts per item, from attempts up to `now`, flashcards excluded. */
export function answerCountsByItem(attempts: readonly Attempt[], now: number): Map<string, AnswerCounts> {
  const out = new Map<string, AnswerCounts>()
  for (const { attempt, independent } of classifyAttempts(
    attempts.filter((a) => a.answeredAt <= now && a.itemKind !== 'flashcard'),
  )) {
    const c = out.get(attempt.itemId) ?? { independent: 0, assisted: 0, selfAssessed: 0, confidentWrong: 0 }
    if (!independent) c.assisted++
    else {
      c.independent++
      if (attempt.grading.kind === 'self') c.selfAssessed++
      if (isConfidentWrong(attempt)) c.confidentWrong++
    }
    out.set(attempt.itemId, c)
  }
  return out
}

/** A concept's answer counts: the sum over its distinct mapped items. */
export function conceptAnswerCounts(concept: Concept, byItem: ReadonlyMap<string, AnswerCounts>): AnswerCounts {
  const total: AnswerCounts = { independent: 0, assisted: 0, selfAssessed: 0, confidentWrong: 0 }
  for (const id of new Set(concept.assessments.map((m) => m.id))) {
    const c = byItem.get(id)
    if (!c) continue
    total.independent += c.independent
    total.assisted += c.assisted
    total.selfAssessed += c.selfAssessed
    total.confidentWrong += c.confidentWrong
  }
  return total
}

/** True when some independent attempt on the concept was correct. */
export function hasIndependentSuccess(e: ConceptEvidence | undefined): boolean {
  return Boolean(e && Object.values(e.byDimension).some((d) => d.independentCorrect > 0))
}

/** True when the concept has independent attempts at all. Without them there is no evidence either way. */
export function hasIndependentEvidence(e: ConceptEvidence | undefined): boolean {
  return Boolean(e && Object.values(e.byDimension).some((d) => d.independent > 0))
}

export type EvidenceSummary = 'none' | 'not-yet' | 'some' | 'all'

/**
 * A plain description of the evidence, not a mastery state: whether the assessable
 * objectives (those with at least one mapped item) have an independent correct answer.
 * The learning state with retention is in states.ts.
 */
export function evidenceSummary(
  concept: Concept,
  e: ConceptEvidence | undefined,
): { summary: EvidenceSummary; shown: number; assessable: number } {
  const assessable = concept.objectives.filter((o) => concept.assessments.some((m) => m.objective === o.id))
  const shown = assessable.filter((o) => e?.objectivesDemonstrated.includes(o.id)).length
  const summary: EvidenceSummary = !hasIndependentEvidence(e)
    ? 'none'
    : shown === 0
      ? 'not-yet'
      : shown < assessable.length
        ? 'some'
        : 'all'
  return { summary, shown, assessable: assessable.length }
}
