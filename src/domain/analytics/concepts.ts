/**
 * Concept-level learning analytics (specification section 28): evidence by dimension, concepts
 * recognised but not yet recalled, delayed retention, and the review workload by day.
 *
 * Every figure is a count of concepts or items, shown with the amount it rests on. Nothing is
 * folded into an overall percentage, and none of it predicts an interview outcome. Pure.
 */
import { DECLARABLE_DIMENSIONS, type Concept, type DeclarableDimension } from '@/domain/content/knowledge'
import { DAY_MS } from '@/domain/constants'
import type { ConceptContext } from '@/domain/concepts/next'
import { conceptState, type ConceptStateResult } from '@/domain/concepts/states'
import { studyDayStart, type ReviewState } from '@/domain/srs'

export interface DimensionTally {
  dimension: DeclarableDimension
  /** Concepts with at least one mapped question that gives this kind of evidence. */
  assessable: number
  /** Concepts with an independent answer giving this kind of evidence. */
  answered: number
  /** Concepts where this kind of evidence is demonstrated (or was, and needs review). */
  demonstrated: number
}

export interface RetentionTally {
  /** Demonstrated, with no delayed evidence yet and the check not yet due. */
  waiting: number
  /** Demonstrated, and a delayed check is due. */
  checkDue: number
  retained: number
  needsReview: number
}

export interface ReviewWorkload {
  /** Due before today's study day began. */
  overdue: number
  today: number
  /** Due on each of the next seven study days. */
  nextDays: number[]
}

export interface ConceptAnalytics {
  total: number
  /** Concepts with at least one independent answer. */
  withEvidence: number
  dimensions: DimensionTally[]
  /** Recognition demonstrated, recall assessable but not demonstrated. */
  recognisedNotRecalled: Concept[]
  retention: RetentionTally
  workload: ReviewWorkload
}

const SHOWN_DIMENSION = new Set(['demonstrated', 'needs-review'])

export function conceptAnalytics(
  concepts: readonly Concept[],
  ctx: ConceptContext,
  reviews: ReadonlyMap<string, ReviewState>,
): ConceptAnalytics {
  const states = new Map<string, ConceptStateResult>(
    concepts.map((c) => [c.id, conceptState(c, ctx.evidence.get(c.id), ctx)]),
  )
  const assessableDims = (c: Concept) =>
    new Set(c.assessments.filter((a) => ctx.questionIds.has(a.id)).flatMap((a) => a.dimensions))

  const dimensions: DimensionTally[] = DECLARABLE_DIMENSIONS.map((dimension) => {
    let assessable = 0
    let answered = 0
    let demonstrated = 0
    for (const c of concepts) {
      if (assessableDims(c).has(dimension)) assessable++
      if ((ctx.evidence.get(c.id)?.byDimension[dimension]?.independent ?? 0) > 0) answered++
      if (SHOWN_DIMENSION.has(states.get(c.id)!.dimensions[dimension]?.state ?? '')) demonstrated++
    }
    return { dimension, assessable, answered, demonstrated }
  })

  const recognisedNotRecalled = concepts.filter((c) => {
    const d = states.get(c.id)!.dimensions
    return (
      SHOWN_DIMENSION.has(d.recognition?.state ?? '') &&
      assessableDims(c).has('recall') &&
      !SHOWN_DIMENSION.has(d.recall?.state ?? '')
    )
  })

  const retention: RetentionTally = { waiting: 0, checkDue: 0, retained: 0, needsReview: 0 }
  for (const s of states.values()) {
    if (s.state === 'retained') retention.retained++
    else if (s.state === 'needs-review') retention.needsReview++
    else if (s.state === 'demonstrated') {
      if (s.delayedCheckDueAt !== undefined && ctx.now >= s.delayedCheckDueAt) retention.checkDue++
      else retention.waiting++
    }
  }

  const day = studyDayStart(ctx.now)
  const workload: ReviewWorkload = { overdue: 0, today: 0, nextDays: Array.from({ length: 7 }, () => 0) }
  for (const r of reviews.values()) {
    const offset = Math.floor((r.dueAt - day) / DAY_MS)
    if (offset < 0) workload.overdue++
    else if (offset === 0) workload.today++
    else if (offset <= 7) workload.nextDays[offset - 1]!++
  }

  return {
    total: concepts.length,
    withEvidence: concepts.filter((c) => (ctx.evidence.get(c.id)?.timeline.length ?? 0) > 0).length,
    dimensions,
    recognisedNotRecalled,
    retention,
    workload,
  }
}
