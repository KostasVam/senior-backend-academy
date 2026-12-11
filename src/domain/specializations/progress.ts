/**
 * Progress on a specialization, read from evidence only (Part 6, P6.11). The same rules as
 * knowledge paths: concepts show what independent answers show, practice steps show the last
 * attempt, and lessons, comparisons, visualizers and projects are study, never counted. Project
 * reports in a workspace are shown separately and never complete a stage. Pure.
 */
import type { Specialization, SpecializationStage } from '@/domain/content/specialization'
import type { PathStep } from '@/domain/content/explorer'
import { hasIndependentEvidence, hasIndependentSuccess } from '@/domain/concepts/evidence'
import { stepStatus, type PathEvidence, type StepStatus } from '@/domain/concepts/paths'

export interface StageProgress {
  /** Core concepts with an independent correct answer, with independent answers but none correct, and without any. */
  concepts: { shown: number; tried: number; none: number; total: number }
  /** Status per step, in order; study steps are `reading`. */
  steps: StepStatus[]
}

export function stageProgress(stage: SpecializationStage, evidence: PathEvidence): StageProgress {
  const concepts = { shown: 0, tried: 0, none: 0, total: stage.concepts.length }
  for (const c of stage.concepts) {
    const e = evidence.conceptEvidence.get(c)
    if (hasIndependentSuccess(e)) concepts.shown++
    else if (hasIndependentEvidence(e)) concepts.tried++
    else concepts.none++
  }
  // A project step may name a stage (`project/stage`); it is study either way.
  const steps = stage.steps.map((s) => stepStatus(s as PathStep, evidence))
  return { concepts, steps }
}

export interface SpecializationProgress {
  stages: StageProgress[]
  /** Distinct core concepts across stages. */
  concepts: { shown: number; tried: number; total: number }
  /** The first stage with a core concept not yet shown, as the place to continue. */
  next: number | undefined
}

export function specializationProgress(s: Specialization, evidence: PathEvidence): SpecializationProgress {
  const stages = s.stages.map((st) => stageProgress(st, evidence))
  const core = [...new Set(s.stages.flatMap((st) => st.concepts))]
  const shown = core.filter((c) => hasIndependentSuccess(evidence.conceptEvidence.get(c))).length
  const tried = core.filter((c) => !hasIndependentSuccess(evidence.conceptEvidence.get(c)) && hasIndependentEvidence(evidence.conceptEvidence.get(c))).length
  const next = stages.findIndex((p) => p.concepts.shown < p.concepts.total)
  return { stages, concepts: { shown, tried, total: core.length }, next: next < 0 ? undefined : next }
}

/** The route of a step. A project stage opens the project page at that stage. */
export function stepRoute(step: Pick<PathStep, 'kind'> & { ref: string }): string {
  switch (step.kind) {
    case 'concept':
      return `/concepts/${step.ref}`
    case 'lesson':
      return `/lessons/${step.ref}`
    case 'comparison':
      return `/compare/${step.ref}`
    case 'visualizer':
      return `/visualizers/${step.ref}`
    case 'question':
      return `/question/${step.ref}`
    case 'exercise':
      return `/code/${step.ref}`
    case 'design':
      return `/lab/${step.ref}`
    case 'incident':
      return `/incidents/${step.ref}`
    case 'project': {
      const [project, stage] = step.ref.split('/')
      return stage ? `/projects/${project}?stage=${stage}` : `/projects/${project}`
    }
  }
}
