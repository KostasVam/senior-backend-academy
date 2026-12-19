/**
 * The study session summary (specification section 22): what a session studied, what it showed,
 * what stays uncertain, which misconceptions it repaired, what it raised for follow-up, which
 * reviews it scheduled, and a suggested next action.
 *
 * Study activity (answers, time), learning evidence (independent correct answers) and long-term
 * retention (a delayed correct answer, judged later) are kept apart: a session can show a
 * concept, but never that it is retained. Concept states before and after are derived from the
 * attempts, so nothing here is stored. Pure: the same inputs give the same summary.
 */
import { classifyEvidence } from '@/domain/evidence/classify'
import type { Concept } from '@/domain/content/knowledge'
import type { LessonMeta } from '@/content/meta'
import type { ModuleId } from '@/domain/content/schema'
import { computeConceptEvidence } from '@/domain/concepts/evidence'
import { conceptActions, type ConceptAction, type ConceptContext } from '@/domain/concepts/next'
import { conceptState, type ConceptState } from '@/domain/concepts/states'
import { DAY_MS } from '@/domain/constants'
import { attemptScore, effectiveConfidence, isCorrect } from '@/domain/scoring'
import { DEMONSTRATED_SCORE } from '@/domain/concepts/evidence'
import type { ReviewState } from '@/domain/srs'
import type { Attempt, LearningEvent } from '@/domain/types'

const SHOWN: ReadonlySet<ConceptState> = new Set(['demonstrated', 'retained'])

export interface ConceptSessionLine {
  concept: Concept
  before: ConceptState
  after: ConceptState
  /** Independent answers in this session that were correct without guessing. */
  shown: number
  /** Answers that were wrong, guessed, unsure or "I don't know". */
  uncertain: number
}

export type UncertainReason = 'wrong' | 'guessed' | 'unsure' | 'did-not-know' | 'self-assessed'
export type RaisedReason = 'confident-wrong' | 'did-not-know'

export interface SessionSummary {
  answered: number
  activeMs: number
  modules: ModuleId[]
  concepts: ConceptSessionLine[]
  /** Answers on items that no registry concept maps yet. */
  unmapped: number
  /** Concepts with at least one independent correct answer, without guessing, in this session. */
  shown: Concept[]
  /** Concepts this session moved into the demonstrated state. */
  newlyDemonstrated: Concept[]
  uncertain: { itemId: string; reason: UncertainReason }[]
  /** Items answered wrongly with confidence before, now answered correctly and independently. */
  repaired: string[]
  /** New confident mistakes and "I don't know" answers: questions to follow up. */
  raised: { itemId: string; reason: RaisedReason }[]
  /** When the items answered in this session come up for review. */
  reviews: { withinDay: number; withinWeek: number; later: number }
  next?: { concept: Concept; action: ConceptAction }
}

export interface SummaryInput {
  sessionId: string
  knowledge: readonly Concept[]
  knowledgeById: ReadonlyMap<string, Concept>
  lessons: readonly LessonMeta[]
  questionIds: ReadonlySet<string>
  attempts: readonly Attempt[]
  events: readonly LearningEvent[]
  reviews: ReadonlyMap<string, ReviewState>
  now: number
}

function uncertainReason(a: Attempt): UncertainReason | undefined {
  if (a.revealed || effectiveConfidence(a) === 'did-not-know') return 'did-not-know'
  if (!isCorrect(a)) return 'wrong'
  if (effectiveConfidence(a) === 'guessed') return 'guessed'
  if (a.grading.kind === 'self') return 'self-assessed'
  if (a.confidence === 'uncertain') return 'unsure'
  return undefined
}

/** A correct answer that counts as evidence: not revealed, not a guess, scored as demonstrated. */
function showsUnderstanding(a: Attempt): boolean {
  const c = effectiveConfidence(a)
  return !a.revealed && (c === 'knew' || c === 'uncertain') && attemptScore(a) >= DEMONSTRATED_SCORE
}

export function sessionSummary(input: SummaryInput): SessionSummary {
  const { sessionId, attempts, now } = input
  const own = attempts.filter((a) => a.sessionId === sessionId).sort((a, b) => a.answeredAt - b.answeredAt)
  const start = own.length ? Math.min(...own.map((a) => a.startedAt)) : now
  const earlier = attempts.filter((a) => a.sessionId !== sessionId && a.answeredAt < start)
  const independent = new Map(classifyEvidence(attempts.filter((a) => a.itemKind !== 'flashcard')).map((f) => [f.attempt.id, f.independent]))

  const conceptsOfItem = new Map<string, Concept[]>()
  for (const c of input.knowledge)
    for (const m of c.assessments) conceptsOfItem.set(m.id, [...(conceptsOfItem.get(m.id) ?? []), c])

  const context = (list: readonly Attempt[], at: number): ConceptContext => ({
    concepts: input.knowledgeById,
    evidence: computeConceptEvidence(input.knowledge, list, at),
    lessons: input.lessons,
    questionIds: input.questionIds,
    attempts: list,
    events: input.events.filter((e) => e.at <= at),
    now: at,
  })
  const beforeCtx = context(earlier, start)
  const afterCtx = context(
    attempts.filter((a) => a.answeredAt <= now),
    now,
  )

  const touched = new Map<string, Concept>()
  let unmapped = 0
  for (const a of own) {
    const cs = conceptsOfItem.get(a.itemId)
    if (!cs?.length) unmapped++
    for (const c of cs ?? []) touched.set(c.id, c)
  }

  const concepts: ConceptSessionLine[] = [...touched.values()].map((concept) => {
    const items = new Set(concept.assessments.map((m) => m.id))
    const mine = own.filter((a) => items.has(a.itemId))
    return {
      concept,
      before: conceptState(concept, beforeCtx.evidence.get(concept.id), beforeCtx).state,
      after: conceptState(concept, afterCtx.evidence.get(concept.id), afterCtx).state,
      shown: mine.filter((a) => independent.get(a.id) && showsUnderstanding(a)).length,
      uncertain: mine.filter((a) => uncertainReason(a) !== undefined).length,
    }
  })
  concepts.sort((a, b) => a.concept.title.localeCompare(b.concept.title))

  // An item counts as repaired when its latest earlier independent answer was confidently wrong.
  const latestEarlier = new Map<string, Attempt>()
  for (const a of earlier) if (independent.get(a.id)) latestEarlier.set(a.itemId, a)
  const repaired = [
    ...new Set(
      own
        .filter((a) => independent.get(a.id) && showsUnderstanding(a))
        .filter((a) => {
          const prev = latestEarlier.get(a.itemId)
          return prev !== undefined && !isCorrect(prev) && effectiveConfidence(prev) === 'knew'
        })
        .map((a) => a.itemId),
    ),
  ]

  const raised: SessionSummary['raised'] = []
  for (const a of own) {
    if (a.revealed || effectiveConfidence(a) === 'did-not-know')
      raised.push({ itemId: a.itemId, reason: 'did-not-know' })
    else if (!isCorrect(a) && effectiveConfidence(a) === 'knew')
      raised.push({ itemId: a.itemId, reason: 'confident-wrong' })
  }

  const reviews = { withinDay: 0, withinWeek: 0, later: 0 }
  for (const itemId of new Set(own.map((a) => a.itemId))) {
    const r = input.reviews.get(itemId)
    if (!r) continue
    const wait = r.dueAt - now
    if (wait <= DAY_MS) reviews.withinDay++
    else if (wait <= 7 * DAY_MS) reviews.withinWeek++
    else reviews.later++
  }

  // The next action: first on a concept with a new confident mistake, then one still uncertain,
  // then any concept touched.
  const raisedConcepts = new Set(
    raised
      .filter((r) => r.reason === 'confident-wrong')
      .flatMap((r) => (conceptsOfItem.get(r.itemId) ?? []).map((c) => c.id)),
  )
  const ranked = [...concepts].sort(
    (a, b) =>
      Number(raisedConcepts.has(b.concept.id)) - Number(raisedConcepts.has(a.concept.id)) || b.uncertain - a.uncertain,
  )
  let next: SessionSummary['next']
  for (const line of ranked) {
    const action = conceptActions(line.concept, afterCtx)[0]
    if (action) {
      next = { concept: line.concept, action }
      break
    }
  }

  return {
    answered: own.length,
    activeMs: own.reduce((s, a) => s + a.activeMs, 0),
    modules: [...new Set(own.map((a) => a.module))],
    concepts,
    unmapped,
    shown: concepts.filter((l) => l.shown > 0).map((l) => l.concept),
    newlyDemonstrated: concepts.filter((l) => SHOWN.has(l.after) && !SHOWN.has(l.before)).map((l) => l.concept),
    uncertain: own.flatMap((a) => {
      const reason = uncertainReason(a)
      return reason ? [{ itemId: a.itemId, reason }] : []
    }),
    repaired,
    raised,
    reviews,
    ...(next ? { next } : {}),
  }
}
