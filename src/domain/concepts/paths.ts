/**
 * Progress on a knowledge path, read from evidence only.
 *
 * - A concept step shows what independent answers on that concept show.
 * - A practice step (question, exercise, design, incident) shows the learner's last attempt on
 *   that item.
 * - Lesson, comparison and visualizer steps are study. Opening them or running a simulation
 *   is not evidence, so they carry no status and do not count towards progress.
 * Pure.
 */
import type { KnowledgePath, PathStep, PathStepKind, Comparison } from '@/domain/content/explorer'
import type { LessonMeta } from '@/content/meta'
import type { ItemHistory } from '@/domain/analytics/selectors'
import type { ReviewState } from '@/domain/srs'
import { hasIndependentEvidence, hasIndependentSuccess, type ConceptEvidence } from './evidence'

export type StepStatus = 'shown' | 'tried' | 'none' | 'reading'

export const PRACTICE_KINDS: ReadonlySet<PathStepKind> = new Set(['question', 'exercise', 'design', 'incident'])

export interface PathEvidence {
  conceptEvidence: ReadonlyMap<string, ConceptEvidence>
  history: ReadonlyMap<string, ItemHistory>
}

export function stepStatus(step: PathStep, evidence: PathEvidence): StepStatus {
  if (step.kind === 'concept') {
    const e = evidence.conceptEvidence.get(step.ref)
    return hasIndependentSuccess(e) ? 'shown' : hasIndependentEvidence(e) ? 'tried' : 'none'
  }
  if (PRACTICE_KINDS.has(step.kind)) {
    const h = evidence.history.get(step.ref)
    return !h ? 'none' : h.lastCorrect ? 'shown' : 'tried'
  }
  return 'reading'
}

export interface PathProgress {
  statuses: StepStatus[]
  /** Steps that evidence can complete: concepts and practice. */
  countable: number
  shown: number
  tried: number
}

export function pathProgress(path: KnowledgePath, evidence: PathEvidence): PathProgress {
  const statuses = path.steps.map((s) => stepStatus(s, evidence))
  const countable = statuses.filter((s) => s !== 'reading').length
  return {
    statuses,
    countable,
    shown: statuses.filter((s) => s === 'shown').length,
    tried: statuses.filter((s) => s === 'tried').length,
  }
}

/**
 * Where to continue a path: the first concept or practice step without a correct answer, preceded
 * by the study steps (lessons, comparisons, simulations) placed just before it. Undefined when
 * every countable step has been answered correctly.
 */
export function nextPathStep(statuses: readonly StepStatus[]): number | undefined {
  let i = statuses.findIndex((s) => s !== 'reading' && s !== 'shown')
  if (i < 0) return undefined
  while (i > 0 && statuses[i - 1] === 'reading') i--
  return i
}

/**
 * Delayed retrieval for a path: which of its practice items the spaced-repetition schedule
 * (replayed from attempts) will bring back, and when. Nothing is scheduled by the path itself.
 */
export function pathReviews(path: KnowledgePath, reviews: ReadonlyMap<string, ReviewState>, now: number) {
  const scheduled = path.steps
    .filter((s) => PRACTICE_KINDS.has(s.kind))
    .map((s) => reviews.get(s.ref))
    .filter((r) => r !== undefined)
  const later = scheduled.filter((r) => r.dueAt > now).map((r) => r.dueAt)
  return {
    scheduled: scheduled.length,
    dueNow: scheduled.filter((r) => r.dueAt <= now).length,
    nextDueAt: later.length ? Math.min(...later) : undefined,
  }
}

/** Visualizers a path uses, in order. */
export const pathVisualizers = (path: KnowledgePath): string[] =>
  path.steps.filter((s) => s.kind === 'visualizer').map((s) => s.ref)

/** Comparison pages that discuss a concept. */
export function comparisonsOf(conceptId: string, comparisons: readonly Comparison[]): Comparison[] {
  return comparisons.filter((c) => c.concepts.includes(conceptId))
}

/** Paths that pass through a concept, directly or through a lesson that teaches it. */
export function pathsThrough(
  conceptId: string,
  paths: readonly KnowledgePath[],
  lessons: readonly LessonMeta[],
): KnowledgePath[] {
  const teaching = new Set(lessons.filter((l) => l.objectives.some((o) => o.concept === conceptId)).map((l) => l.id))
  return paths.filter((p) =>
    p.steps.some((s) => (s.kind === 'concept' && s.ref === conceptId) || (s.kind === 'lesson' && teaching.has(s.ref))),
  )
}
