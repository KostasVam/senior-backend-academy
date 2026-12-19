/**
 * Concept evidence: what the attempt history shows about each registry concept, kept apart
 * by evidence dimension, by objective and by source.
 *
 * - Only attempts on items that the registry maps to the concept count, and each counts
 *   only for the objective and dimensions of its mapping.
 * - Each attempt is classified once (domain/evidence/classify.ts): independent or assisted
 *   (hint, guided practice, guided Studio work, incident starting hypotheses, a repeat within
 *   18 hours of feedback), its method (automatic, executable, self, design, incident) and
 *   whether it is correct by the rule of that method.
 * - Self-assessed answers and designs are counted apart from automatically graded ones.
 * - Recall written before the options of a choice question is counted as recall only when
 *   the learner rated it against the explanation, and always as self-assessed.
 *
 * This is the base of the per-concept view. Learning states and retention (states.ts) are
 * derived from it. Nothing here is stored.
 */
import type { Concept, DeclarableDimension } from '@/domain/content/knowledge'
import {
  classifyEvidence,
  correctFor,
  DEMONSTRATED_SCORE,
  isConfidentMistake,
  type EvidenceFact,
  type EvidenceOptions,
  type Method,
} from '@/domain/evidence/classify'
import type { Attempt } from '@/domain/types'

export { DEMONSTRATED_SCORE }

export interface DimensionEvidence {
  /** Independent attempts and how many were correct. */
  independent: number
  independentCorrect: number
  /** Of those, how many were not graded automatically (self-assessed answers and designs). */
  selfAssessed: number
  /** Assisted attempts: hints, guided practice, dependent repeats. Shown, never counted as independent. */
  assisted: number
  /** Distinct items with an independent correct answer. Repeating one item does not raise it. */
  distinctItemsCorrect: number
  lastIndependentAt?: number
  lastCorrectAt?: number
  /** Whether the most recent independent attempt in this dimension was correct. */
  latestCorrect?: boolean
  /** Independent confident mistakes (`isConfidentMistake`). */
  confidentWrong: number
}

/** Evidence for one objective of a concept. */
export interface ObjectiveEvidence {
  /** Independent attempts on the objective's items. */
  independent: number
  /** Distinct items with an independent correct answer. */
  distinctCorrect: number
  /** Distinct items with an independent correct answer graded automatically or by tests. */
  automaticCorrect: number
  /** Assisted attempts. */
  assisted: number
  latestCorrect?: boolean
  lastCorrectAt?: number
  lastIndependentAt?: number
}

export interface ConceptEvidence {
  conceptId: string
  byDimension: Partial<Record<DeclarableDimension, DimensionEvidence>>
  /** Per objective id. Objectives without any attempt are absent. */
  byObjective: Record<string, ObjectiveEvidence>
  /** Objective ids with at least one independent correct answer. */
  objectivesDemonstrated: string[]
  /** Items of the concept the learner has attempted at all. */
  itemsAttempted: number
  itemsMapped: number
  /** Whether any mapped item is graded without the learner's judgement (a choice or numeric question, an exercise). */
  automaticAvailable: boolean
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
  method: Method
  /** Graded without the learner's own judgement (a choice, a numeric answer, an exercise's tests). */
  automatic: boolean
  /** A confident mistake (`isConfidentMistake`). */
  confidentMistake: boolean
}

/** Whether an attempt counts as correct for concept evidence, by the rule of its method (evidence/classify.ts). */
export function evidenceCorrect(attempt: Attempt, options?: EvidenceOptions): boolean {
  return correctFor(attempt, options)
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

function emptyObjective(): ObjectiveEvidence {
  return { independent: 0, distinctCorrect: 0, automaticCorrect: 0, assisted: 0 }
}

/** The classified attempts that concept evidence reads: graded attempts up to `now`, flashcards excluded. */
export function conceptFacts(attempts: readonly Attempt[], now: number, options?: EvidenceOptions): EvidenceFact[] {
  return classifyEvidence(
    attempts.filter((a) => a.answeredAt <= now && a.itemKind !== 'flashcard'),
    options,
  )
}

export function computeConceptEvidence(
  concepts: readonly Concept[],
  attempts: readonly Attempt[],
  now: number,
  options?: EvidenceOptions,
): Map<string, ConceptEvidence> {
  const facts = conceptFacts(attempts, now, options)
  const byItem = new Map<string, EvidenceFact[]>()
  for (const f of facts) {
    const list = byItem.get(f.attempt.itemId)
    if (list) list.push(f)
    else byItem.set(f.attempt.itemId, [f])
  }
  const result = new Map<string, ConceptEvidence>()
  for (const concept of concepts) {
    const byDimension: ConceptEvidence['byDimension'] = {}
    const byObjective: ConceptEvidence['byObjective'] = {}
    const distinct = new Map<DeclarableDimension, Set<string>>()
    const objectiveItems = new Map<string, { all: Set<string>; automatic: Set<string> }>()
    const timeline: ConceptEvidence['timeline'] = []
    const firstSeen: Record<string, number> = {}
    let itemsAttempted = 0
    for (const mapping of concept.assessments) {
      const history = byItem.get(mapping.id) ?? []
      if (history.length) itemsAttempted++
      for (const fact of history) {
        const { attempt, independent, correct, automatic, method } = fact
        firstSeen[attempt.itemId] = Math.min(firstSeen[attempt.itemId] ?? Infinity, attempt.answeredAt)
        const o = (byObjective[mapping.objective] ??= emptyObjective())
        if (!independent) o.assisted++
        else {
          o.independent++
          if (attempt.answeredAt >= (o.lastIndependentAt ?? 0)) o.latestCorrect = correct
          o.lastIndependentAt = Math.max(o.lastIndependentAt ?? 0, attempt.answeredAt)
          if (correct) {
            o.lastCorrectAt = Math.max(o.lastCorrectAt ?? 0, attempt.answeredAt)
            const sets = objectiveItems.get(mapping.objective) ?? { all: new Set<string>(), automatic: new Set<string>() }
            sets.all.add(attempt.itemId)
            if (automatic) sets.automatic.add(attempt.itemId)
            objectiveItems.set(mapping.objective, sets)
          }
          timeline.push({
            itemId: attempt.itemId,
            at: attempt.answeredAt,
            correct,
            objective: mapping.objective,
            dimensions: [...mapping.dimensions],
            method,
            automatic,
            confidentMistake: isConfidentMistake(fact),
          })
        }
        for (const d of mapping.dimensions) {
          const e = (byDimension[d] ??= empty())
          if (!independent) {
            e.assisted++
            continue
          }
          e.independent++
          if (!automatic) e.selfAssessed++
          if (attempt.answeredAt >= (e.lastIndependentAt ?? 0)) e.latestCorrect = correct
          e.lastIndependentAt = Math.max(e.lastIndependentAt ?? 0, attempt.answeredAt)
          if (correct) {
            e.independentCorrect++
            e.lastCorrectAt = Math.max(e.lastCorrectAt ?? 0, attempt.answeredAt)
            const set = distinct.get(d) ?? new Set<string>()
            set.add(attempt.itemId)
            distinct.set(d, set)
          } else if (isConfidentMistake(fact)) e.confidentWrong++
        }
        // Recall written before the options appeared is recall evidence of its own, self-assessed.
        // It precedes any hint on the choice, so only guided practice and repeats make it assisted.
        const recallIndependent = !fact.assistance.some((a) => a === 'guided' || a === 'repeat')
        if (recallIndependent && attempt.recall && attempt.recall.selfRating !== undefined) {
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
    for (const [id, sets] of objectiveItems) {
      byObjective[id]!.distinctCorrect = sets.all.size
      byObjective[id]!.automaticCorrect = sets.automatic.size
    }
    timeline.sort((a, b) => a.at - b.at)
    result.set(concept.id, {
      conceptId: concept.id,
      byDimension,
      byObjective,
      objectivesDemonstrated: [...objectivesLatestCorrect(timeline)].sort(),
      itemsAttempted,
      itemsMapped: concept.assessments.length,
      automaticAvailable: concept.assessments.some(
        (m) => m.kind === 'exercise' || (m.kind === 'question' && !options?.openQuestions?.has(m.id)),
      ),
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
  /** Hints, guided practice and repeats within 18 hours of feedback. */
  assisted: number
  /** Independent answers not graded automatically (self-assessed answers and designs). */
  selfAssessed: number
  /** Independent confident mistakes. */
  confidentWrong: number
}

/** Answer counts per item, from attempts up to `now`, flashcards excluded. */
export function answerCountsByItem(attempts: readonly Attempt[], now: number, options?: EvidenceOptions): Map<string, AnswerCounts> {
  const out = new Map<string, AnswerCounts>()
  for (const fact of conceptFacts(attempts, now, options)) {
    const id = fact.attempt.itemId
    const c = out.get(id) ?? { independent: 0, assisted: 0, selfAssessed: 0, confidentWrong: 0 }
    if (!fact.independent) c.assisted++
    else {
      c.independent++
      if (!fact.automatic) c.selfAssessed++
      if (isConfidentMistake(fact)) c.confidentWrong++
    }
    out.set(id, c)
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

/**
 * True when some independent attempt on the concept was correct. This is "correct so far", a
 * weaker statement than a demonstrated concept (states.ts `isShown`), and is labelled as such.
 */
export function hasIndependentSuccess(e: ConceptEvidence | undefined): boolean {
  return Boolean(e && e.timeline.some((t) => t.correct))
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

/**
 * Objectives whose latest independent answer is correct (Part 9A review): a wrong answer on an
 * objective is not cancelled by an earlier correct one, nor by a correct answer on another objective.
 */
export function objectivesLatestCorrect(timeline: readonly TimelineEntry[]): Set<string> {
  const latest = new Map<string, boolean>()
  for (const t of timeline) latest.set(t.objective, t.correct)
  return new Set([...latest].filter(([, ok]) => ok).map(([o]) => o))
}
