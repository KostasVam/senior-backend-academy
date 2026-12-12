/**
 * The resource contract: how a lesson, a concept page or a future visualizer refers to
 * anything a learner can open, and what opening or using it means for evidence.
 *
 * A resource is referenced as `{ kind, id }` (ResourceRef in knowledge.ts). Each kind has
 * one descriptor here. Visualizers have a route like any other kind; they did not change the
 * concept or evidence model.
 *
 * Rules every descriptor follows:
 * - Opening a resource never produces evidence. Evidence comes only from attempts, which
 *   the existing pipelines record (question, exercise, design and incident attempts).
 * - Completion of an assessable resource is read from the attempt history, not reported by
 *   the resource itself.
 */
import type { ResourceKind } from './knowledge'

export type AssessmentMode =
  /** Graded by the application from a keyed answer. */
  | 'auto'
  /** The learner compares their answer with a reference and rubric. */
  | 'self'
  /** Some interactions are graded automatically, others self-assessed. */
  | 'mixed'
  /** Study material: no assessment. */
  | 'none'

export interface ResourceDescriptor {
  kind: ResourceKind
  label: string
  /** The route that opens it, or undefined when the kind has no player yet. */
  route?: (id: string) => string
  /** Whether using it can produce mastery evidence (through attempts). */
  producesEvidence: boolean
  assessment: AssessmentMode
  /** What counts as completing it, in words shown to the learner and in the docs. */
  completion: string
}

function primerRoute(id: string): string {
  const [module = id] = id.split('/')
  return `/modules/${module}`
}

function projectRoute(id: string): string {
  const [project = id, stage] = id.split('/')
  return stage ? `/projects/${project}?stage=${stage}` : `/projects/${project}`
}

function lessonSegmentRoute(id: string): string {
  const [lesson = id, segment] = id.split('/')
  return segment ? `/lessons/${lesson}?segment=${segment}` : `/lessons/${lesson}`
}

export const RESOURCE_DESCRIPTORS: Record<ResourceKind, ResourceDescriptor> = {
  primer: {
    kind: 'primer',
    label: 'Primer',
    route: primerRoute,
    producesEvidence: false,
    assessment: 'none',
    completion: 'None: reading is study activity.',
  },
  lesson: {
    kind: 'lesson',
    label: 'Lesson',
    route: lessonSegmentRoute,
    producesEvidence: false,
    assessment: 'none',
    completion: 'An attempt on every checkpoint step. The attempts are the evidence; completing the lesson is not.',
  },
  'worked-example': {
    kind: 'worked-example',
    label: 'Worked example',
    route: lessonSegmentRoute,
    producesEvidence: false,
    assessment: 'none',
    completion: 'None: studying an example is study activity, recorded as an event.',
  },
  diagram: { kind: 'diagram', label: 'Diagram', producesEvidence: false, assessment: 'none', completion: 'None.' },
  visualizer: {
    kind: 'visualizer',
    label: 'Visualizer',
    route: (id) => `/visualizers/${id}`,
    producesEvidence: false,
    assessment: 'none',
    completion:
      'None: running a simulation and answering its predictions is guided practice, recorded as study events. The linked questions, answered without the simulation, are the evidence.',
  },
  question: {
    kind: 'question',
    label: 'Question',
    route: (id) => `/question/${id}`,
    producesEvidence: true,
    assessment: 'mixed',
    completion: 'An attempt. Choice and numeric answers are graded automatically; open answers are self-assessed.',
  },
  flashcard: {
    kind: 'flashcard',
    label: 'Flashcard',
    route: () => '/flashcards',
    producesEvidence: false,
    assessment: 'self',
    completion: 'A review. Flashcard grades schedule reviews and never count as mastery evidence.',
  },
  exercise: {
    kind: 'exercise',
    label: 'Code exercise',
    route: (id) => `/code/${id}`,
    producesEvidence: true,
    assessment: 'mixed',
    completion: 'A submitted attempt.',
  },
  design: {
    kind: 'design',
    label: 'System design scenario',
    route: (id) => `/lab/${id}`,
    producesEvidence: true,
    assessment: 'mixed',
    completion: 'A submitted design attempt.',
  },
  incident: {
    kind: 'incident',
    label: 'Incident',
    route: (id) => `/incidents/${id}`,
    producesEvidence: true,
    assessment: 'mixed',
    completion: 'A finished investigation.',
  },
  project: {
    kind: 'project',
    label: 'Engineering project',
    route: projectRoute,
    producesEvidence: false,
    assessment: 'none',
    completion:
      'Reported by the learner. The work is done in their own environment, which the Academy cannot see; its review questions are ordinary items.',
  },
}

export function resourceRoute(ref: { kind: ResourceKind; id: string }): string | undefined {
  return RESOURCE_DESCRIPTORS[ref.kind].route?.(ref.id)
}

/** Pages that are not resources (they produce no evidence and have no descriptor) but can be linked. */
export const conceptRoute = (id: string): string => `/concepts/${id}`
export const comparisonRoute = (id: string): string => `/compare/${id}`
export const pathRoute = (id: string): string => `/paths/${id}`
export const specializationRoute = (id: string): string => `/specializations/${id}`

/** Everything the curriculum catalogue lists (src/domain/coach/catalogue): resources and the linked pages above. */
export type CatalogueKind = ResourceKind | 'concept' | 'comparison' | 'path' | 'specialization'

const PAGE_ROUTES: Record<Exclude<CatalogueKind, ResourceKind>, (id: string) => string> = {
  concept: conceptRoute,
  comparison: comparisonRoute,
  path: pathRoute,
  specialization: specializationRoute,
}

/** The hash route of any catalogued kind, or undefined when the kind has no page. */
export function catalogueRoute(kind: CatalogueKind, id: string): string | undefined {
  return kind in PAGE_ROUTES
    ? PAGE_ROUTES[kind as keyof typeof PAGE_ROUTES](id)
    : resourceRoute({ kind: kind as ResourceKind, id })
}
