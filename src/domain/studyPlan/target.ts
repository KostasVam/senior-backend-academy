/**
 * What a study-plan activity points at, once the Academy has resolved it against its own content.
 * Only resources the Academy can start and track are targets; nothing here is a URL.
 */
import type { MetaIndex } from '@/content/repository'
import { subtopicDef } from '@/content/curriculum'
import type { ModuleId } from '@/domain/content/schema'
import { resourceRoute } from '@/domain/content/resources'
import { MINUTES } from '@/domain/plan/daily'

/** Kinds started through their own page, with no planner target of their own before Part 8.3. */
export type ResourceTargetKind = 'exercise' | 'design' | 'incident' | 'visualizer'

export type StudyTarget =
  | { kind: 'lesson'; lessonId: string; segmentId?: string }
  | { kind: 'primer'; id: string }
  | { kind: 'practice'; itemIds: string[] }
  | { kind: 'test-out'; conceptIds: string[] }
  | { kind: 'concept'; conceptId: string }
  | { kind: 'project'; projectId: string; stageId: string }
  | { kind: 'resource'; ref: { kind: ResourceTargetKind; id: string } }
  | { kind: 'reviews' }

/**
 * A stable key per target, matching the daily planner's keys where the planner has the same target
 * (lesson, primer, practice, test-out, concept, reviews), so Today's actions apply unchanged.
 */
export function studyTargetKey(t: StudyTarget): string {
  switch (t.kind) {
    case 'lesson':
      return t.segmentId ? `lesson:${t.lessonId}/${t.segmentId}` : `lesson:${t.lessonId}`
    case 'primer':
      return `primer:${t.id}`
    case 'practice':
      return `practice:${[...t.itemIds].sort().join('+')}`
    case 'test-out':
      return `test-out:${[...t.conceptIds].sort().join('+')}`
    case 'concept':
      return `concept:${t.conceptId}`
    case 'project':
      return `project:${t.projectId}/${t.stageId}`
    case 'resource':
      return `resource:${t.ref.kind}:${t.ref.id}`
    case 'reviews':
      return 'reviews'
  }
}

/** The Academy's route for a target, from its own route table. */
export function studyTargetRoute(t: StudyTarget): string | undefined {
  switch (t.kind) {
    case 'lesson':
      return resourceRoute({ kind: 'lesson', id: t.segmentId ? `${t.lessonId}/${t.segmentId}` : t.lessonId })
    case 'primer':
      return resourceRoute({ kind: 'primer', id: t.id })
    case 'practice':
      return t.itemIds.length === 1 ? resourceRoute({ kind: 'question', id: t.itemIds[0]! }) : undefined
    case 'test-out':
      return t.conceptIds.length === 1 ? `/concepts/${t.conceptIds[0]}` : undefined
    case 'concept':
      return `/concepts/${t.conceptId}`
    case 'project':
      return resourceRoute({ kind: 'project', id: `${t.projectId}/${t.stageId}` })
    case 'resource':
      return resourceRoute(t.ref)
    case 'reviews':
      return undefined
  }
}

export interface TargetFacts {
  title: string
  /** The Academy's own estimate, when it has one. */
  minutes?: number
  /** Concepts the target teaches or assesses, from the content. */
  concepts: string[]
  /** Concepts to know first, from the content. */
  prerequisites: string[]
}

/** Title, estimate and concepts of a target from the content, or undefined when it does not exist. */
export function targetFacts(t: StudyTarget, content: MetaIndex): TargetFacts | undefined {
  const conceptTitle = (id: string) => content.knowledgeById.get(id)?.title ?? id
  const itemConcepts = (itemId: string) =>
    content.knowledge.filter((c) => c.assessments.some((a) => a.id === itemId)).map((c) => c.id)
  switch (t.kind) {
    case 'lesson': {
      const lesson = content.lessonById.get(t.lessonId)
      if (!lesson) return undefined
      const concepts = [...new Set(lesson.objectives.map((o) => o.concept))]
      if (!t.segmentId)
        return { title: lesson.title, minutes: lesson.minutes, concepts, prerequisites: [...lesson.prerequisites] }
      const segment = lesson.segments.find((s) => s.id === t.segmentId)
      if (!segment) return undefined
      return { title: `${lesson.title}: ${segment.title}`, concepts, prerequisites: [...lesson.prerequisites] }
    }
    case 'primer': {
      if (!content.primerBySubtopic.has(t.id)) return undefined
      const [module = '', subtopic = ''] = t.id.split('/')
      const title = subtopicDef(module as ModuleId, subtopic)?.title ?? subtopic
      return { title: `Primer: ${title}`, minutes: MINUTES.primer, concepts: [], prerequisites: [] }
    }
    case 'practice': {
      const questions = t.itemIds.map((id) => content.questionById.get(id))
      if (questions.some((q) => !q)) return undefined
      const seconds = questions.reduce((s, q) => s + (q!.estimatedSeconds ?? MINUTES.perQuestion * 60), 0)
      const title = questions.length === 1 ? questions[0]!.title : `Practise ${questions.length} questions`
      return {
        title,
        minutes: Math.max(1, Math.round(seconds / 60)),
        concepts: [...new Set(t.itemIds.flatMap(itemConcepts))],
        prerequisites: [],
      }
    }
    case 'test-out': {
      if (t.conceptIds.some((id) => !content.knowledgeById.has(id))) return undefined
      return {
        title: `Test out: ${t.conceptIds.map(conceptTitle).join(', ')}`,
        minutes: MINUTES.testOut * t.conceptIds.length,
        concepts: [...t.conceptIds],
        prerequisites: [],
      }
    }
    case 'concept': {
      const concept = content.knowledgeById.get(t.conceptId)
      if (!concept) return undefined
      return { title: concept.title, concepts: [concept.id], prerequisites: [...(concept.prerequisites ?? [])] }
    }
    case 'project': {
      const project = content.projectById.get(t.projectId)
      const stage = project?.stages.find((s) => s.id === t.stageId)
      if (!project || !stage) return undefined
      return {
        title: `${project.title}: ${stage.title}`,
        minutes: Math.round(stage.hours.min * 60),
        concepts: [],
        prerequisites: [...project.prerequisites],
      }
    }
    case 'resource': {
      const { kind, id } = t.ref
      if (kind === 'exercise') {
        const e = content.exerciseById.get(id)
        return e && { title: e.title, minutes: e.estimatedMinutes, concepts: itemConcepts(id), prerequisites: [] }
      }
      if (kind === 'design') {
        const d = content.designById.get(id)
        return d && { title: d.title, minutes: d.estimatedMinutes, concepts: itemConcepts(id), prerequisites: [] }
      }
      if (kind === 'incident') {
        const i = content.incidentById.get(id)
        return i && { title: i.title, minutes: i.budgetMinutes, concepts: itemConcepts(id), prerequisites: [] }
      }
      const v = content.visualizers.find((x) => x.id === id)
      return (
        v && {
          title: v.title,
          minutes: v.minutes,
          concepts: [...new Set(v.objectives.map((o) => o.concept))],
          prerequisites: [...v.prerequisites],
        }
      )
    }
    case 'reviews':
      return { title: 'Due reviews', concepts: [], prerequisites: [] }
  }
}
