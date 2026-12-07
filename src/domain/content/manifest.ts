/**
 * The resource manifest: everything specification section 31 asks a resource to declare, for
 * any resource a lesson or concept page can point to.
 *
 * For existing kinds the manifest is derived, not stored: the concept registry says which
 * concepts and objectives an item serves, the objectives carry the levels, the concepts carry
 * prerequisites and version notes, and lessons carry their duration and assumptions. A Part 5
 * kind (a visualizer, for example) supplies the same shape through its own registry entry and
 * the same rules apply: opening it gives no credit, and evidence comes only from attempts.
 * Pure. See docs/PART5_CONTRACT.md.
 */
import type { Concept, ResourceRef } from './knowledge'
import type { Lesson } from './lesson'
import { RESOURCE_DESCRIPTORS, type AssessmentMode } from './resources'

type VersionNote = Concept['versions'][number]

export interface ResourceManifest {
  ref: ResourceRef
  /** Concepts the resource serves, with the objectives it gives evidence for (empty for study material). */
  concepts: { concept: string; objectives: string[] }[]
  /** Levels of the objectives it serves, lowest first. */
  levels: number[]
  /** Expected minutes, where the content declares them. */
  minutes?: number
  /** Concepts to understand first: prerequisites of the served concepts that are not served themselves. */
  prerequisites: string[]
  assessment: AssessmentMode
  producesEvidence: boolean
  completion: string
  /** Version-specific behaviour noted on the served concepts. */
  versions: VersionNote[]
  /** Stated assumptions, where the content declares them (worked examples). */
  assumptions: string[]
}

export function resourceManifest(
  ref: ResourceRef,
  knowledge: readonly Concept[],
  lessons: readonly Lesson[],
): ResourceManifest {
  const descriptor = RESOURCE_DESCRIPTORS[ref.kind]
  const served = new Map<string, Set<string>>()
  const serve = (concept: string, objective?: string) => {
    const set = served.get(concept) ?? new Set<string>()
    if (objective) set.add(objective)
    served.set(concept, set)
  }

  let minutes: number | undefined
  let assumptions: string[] = []
  const [lessonId, segmentId] = ref.id.split('/')
  const lesson =
    ref.kind === 'lesson' || ref.kind === 'worked-example' ? lessons.find((l) => l.id === lessonId) : undefined
  if (lesson && ref.kind === 'lesson') {
    for (const o of lesson.objectives) serve(o.concept, o.objective)
    minutes = lesson.minutes
  } else if (lesson) {
    const segment = lesson.segments.find((s) => s.id === segmentId)
    if (segment?.type === 'worked-example') assumptions = [...segment.assumptions]
    for (const o of lesson.objectives) serve(o.concept)
  }
  for (const c of knowledge) {
    for (const a of c.assessments) if (a.kind === ref.kind && a.id === ref.id) serve(c.id, a.objective)
    if (c.resources.some((r) => r.kind === ref.kind && r.id === ref.id)) serve(c.id)
  }

  const concepts = [...served].map(([concept, objectives]) => ({ concept, objectives: [...objectives].sort() }))
  const byId = new Map(knowledge.map((c) => [c.id, c]))
  const levels = new Set<number>()
  const prerequisites = new Set<string>()
  const versions: VersionNote[] = []
  for (const { concept, objectives } of concepts) {
    const c = byId.get(concept)
    if (!c) continue
    for (const o of c.objectives) if (objectives.includes(o.id)) levels.add(o.level)
    for (const p of c.prerequisites) if (!served.has(p)) prerequisites.add(p)
    versions.push(...c.versions)
  }

  return {
    ref,
    concepts,
    levels: [...levels].sort((a, b) => a - b),
    ...(minutes !== undefined ? { minutes } : {}),
    prerequisites: [...prerequisites].sort(),
    assessment: descriptor.assessment,
    producesEvidence: descriptor.producesEvidence,
    completion: descriptor.completion,
    versions,
    assumptions,
  }
}
