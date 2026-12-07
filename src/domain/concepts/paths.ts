/**
 * Progress on a knowledge path, read from evidence only.
 *
 * - A concept step shows what independent answers on that concept show.
 * - A practice step (question, exercise, design, incident) shows the learner's last attempt on
 *   that item.
 * - Lesson and comparison steps are reading. Opening them is not evidence, so they carry no
 *   status and do not count towards progress.
 * Pure.
 */
import type { KnowledgePath, PathStep, PathStepKind, Comparison } from '@/domain/content/explorer'
import type { Lesson } from '@/domain/content/lesson'
import type { ItemHistory } from '@/domain/analytics/selectors'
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

/** Comparison pages that discuss a concept. */
export function comparisonsOf(conceptId: string, comparisons: readonly Comparison[]): Comparison[] {
  return comparisons.filter((c) => c.concepts.includes(conceptId))
}

/** Paths that pass through a concept, directly or through a lesson that teaches it. */
export function pathsThrough(
  conceptId: string,
  paths: readonly KnowledgePath[],
  lessons: readonly Lesson[],
): KnowledgePath[] {
  const teaching = new Set(lessons.filter((l) => l.objectives.some((o) => o.concept === conceptId)).map((l) => l.id))
  return paths.filter((p) =>
    p.steps.some((s) => (s.kind === 'concept' && s.ref === conceptId) || (s.kind === 'lesson' && teaching.has(s.ref))),
  )
}
