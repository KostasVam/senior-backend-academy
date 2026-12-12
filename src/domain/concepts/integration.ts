/**
 * How the engineering labs connect to the concept registry, read from the content only.
 *
 * A visualizer names the concept objectives it illustrates; everything else here is derived from
 * that and from the registry, so there is one source of truth for links:
 * - lessons that teach the same concepts come before it (study and worked examples);
 * - its own questions check the idea without the simulation (the evidence);
 * - applications are the design scenarios, incidents and code exercises where the idea is used:
 *   the ones the entry names, else the registry's assessments of its concepts;
 * - knowledge paths that include it.
 * Pure.
 */
import type { KnowledgePath } from '@/domain/content/explorer'
import type { Concept } from '@/domain/content/knowledge'
import type { LessonMeta } from '@/content/meta'
import type { Visualizer } from '@/domain/content/visualizer'

export type ApplicationKind = 'design' | 'incident' | 'exercise'
export interface Application {
  kind: ApplicationKind
  id: string
  /** What to transfer, when the visualizer names it. */
  why?: string
}

export const visualizerConcepts = (v: Visualizer): string[] => [...new Set(v.objectives.map((o) => o.concept))]

/** Visualizers that illustrate a concept. */
export const visualizersOf = (conceptId: string, visualizers: readonly Visualizer[]): Visualizer[] =>
  visualizers.filter((v) => v.objectives.some((o) => o.concept === conceptId))

/** Lessons with an objective on any concept the visualizer illustrates. */
export function lessonsFor<L extends LessonMeta>(v: Visualizer, lessons: readonly L[]): L[] {
  const concepts = new Set(visualizerConcepts(v))
  return lessons.filter((l) => l.objectives.some((o) => concepts.has(o.concept)))
}

/** Where the idea is applied: the entry's own list, else the registry's non-question assessments. */
export function applicationsFor(v: Visualizer, conceptById: ReadonlyMap<string, Concept>): Application[] {
  if (v.apply.length) return v.apply.map((a) => ({ kind: a.kind, id: a.id, why: a.why }))
  const seen = new Set<string>()
  const out: Application[] = []
  for (const id of visualizerConcepts(v))
    for (const a of conceptById.get(id)?.assessments ?? []) {
      if (a.kind === 'question' || seen.has(`${a.kind}:${a.id}`)) continue
      seen.add(`${a.kind}:${a.id}`)
      out.push({ kind: a.kind, id: a.id })
    }
  return out
}

/** Knowledge paths that include a visualizer step. */
export const pathsUsing = (visualizerId: string, paths: readonly KnowledgePath[]): KnowledgePath[] =>
  paths.filter((p) => p.steps.some((s) => s.kind === 'visualizer' && s.ref === visualizerId))

/** The registry concepts that assess an item, and their prerequisites that it does not assess itself. */
function assessedConcepts(
  kind: 'design' | 'incident',
  id: string,
  content: { knowledge: readonly Concept[]; knowledgeById: ReadonlyMap<string, Concept> },
) {
  const concepts = content.knowledge.filter((c) => c.assessments.some((a) => a.kind === kind && a.id === id))
  const own = new Set(concepts.map((c) => c.id))
  const prerequisites = [...new Set(concepts.flatMap((c) => c.prerequisites))]
    .filter((p) => !own.has(p))
    .map((p) => content.knowledgeById.get(p))
    .filter((c) => c !== undefined)
  return { concepts, prerequisites }
}

/**
 * What to prepare before an incident, from start-up data only, for the incident list: the lessons that
 * name it as a resource, and the prerequisites of the concepts it assesses. Incidents have no
 * prerequisite field of their own; these links are the content's statement of what comes first.
 */
export function incidentPreparation<L extends LessonMeta>(
  id: string,
  content: { knowledge: readonly Concept[]; knowledgeById: ReadonlyMap<string, Concept>; lessons: readonly L[] },
): { lessons: L[]; prerequisites: Concept[] } {
  const lessons = content.lessons.filter((l) => l.resources.some((r) => r.kind === 'incident' && r.id === id))
  return { lessons, prerequisites: assessedConcepts('incident', id, content).prerequisites }
}

/**
 * What a design scenario or incident connects to: the registry concepts it assesses, what to
 * know first (their prerequisites that it does not assess itself), simulations of those
 * concepts and the knowledge paths that include it.
 */
export function labConnections(
  kind: 'design' | 'incident',
  id: string,
  content: {
    knowledge: readonly Concept[]
    knowledgeById: ReadonlyMap<string, Concept>
    visualizers: readonly Visualizer[]
    paths: readonly KnowledgePath[]
  },
) {
  const { concepts, prerequisites } = assessedConcepts(kind, id, content)
  const own = new Set(concepts.map((c) => c.id))
  const visualizers = content.visualizers.filter((v) => v.objectives.some((o) => own.has(o.concept)))
  const paths = content.paths.filter((p) => p.steps.some((s) => s.kind === kind && s.ref === id))
  return { concepts, prerequisites, visualizers, paths }
}
