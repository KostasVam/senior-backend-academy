/**
 * Substantive coverage: whether a foundations topic is taught and assessed, as opposed to only
 * linked to a concept.
 *
 * A concept is substantive when all of the following hold:
 * - its review is not a draft;
 * - something teaches it: a lesson teaches one of its objectives, or it lists a primer, lesson
 *   or worked example as a resource;
 * - every objective has at least one mapped assessment;
 * - at least two questions are mapped, so Test Out can check it.
 *
 * A topic is substantive when every concept that models it is. This is still computed from
 * metadata: whether the linked instruction really teaches each objective is an editorial
 * judgement made in review, not something this function can see. Reports say so.
 */
import type { Concept, FoundationTopic } from './knowledge'
import type { LessonMeta } from '@/content/meta'

/** Questions a concept needs before Test Out can show it. */
export const TEST_OUT_MIN_QUESTIONS = 2

export interface ConceptSubstance {
  reviewed: boolean
  instruction: boolean
  objectives: number
  assessedObjectives: number
  questions: number
  testOut: boolean
  substantive: boolean
}

const TEACHING_KINDS = new Set(['primer', 'lesson', 'worked-example'])

export function conceptSubstance(
  concept: Concept,
  lessons: readonly LessonMeta[],
  questionIds?: ReadonlySet<string>,
): ConceptSubstance {
  const reviewed = concept.review.status !== 'draft'
  // A draft lesson is shown to learners but does not yet count as instruction.
  const instruction =
    lessons.some((l) => l.review.status !== 'draft' && l.objectives.some((o) => o.concept === concept.id)) ||
    concept.resources.some((r) => TEACHING_KINDS.has(r.kind))
  const assessed = new Set(concept.assessments.map((a) => a.objective))
  const assessedObjectives = concept.objectives.filter((o) => assessed.has(o.id)).length
  const questions = new Set(
    concept.assessments
      .filter((a) => a.kind === 'question' && (!questionIds || questionIds.has(a.id)))
      .map((a) => a.id),
  ).size
  const testOut = questions >= TEST_OUT_MIN_QUESTIONS
  return {
    reviewed,
    instruction,
    objectives: concept.objectives.length,
    assessedObjectives,
    questions,
    testOut,
    substantive: reviewed && instruction && assessedObjectives === concept.objectives.length && testOut,
  }
}

export type TopicStatus = 'substantive' | 'mapped' | 'deferred' | 'open'

export const TOPIC_STATUS_LABEL: Record<TopicStatus, string> = {
  substantive: 'Taught and assessed',
  mapped: 'Mapped, not yet substantive',
  deferred: 'Deferred',
  open: 'Not covered',
}

export function topicStatus(topic: FoundationTopic, substance: ReadonlyMap<string, ConceptSubstance>): TopicStatus {
  if (topic.deferred) return 'deferred'
  if (!topic.concepts.length) return 'open'
  return topic.concepts.every((id) => substance.get(id)?.substantive) ? 'substantive' : 'mapped'
}

export function substanceByConcept(
  concepts: readonly Concept[],
  lessons: readonly LessonMeta[],
  questionIds?: ReadonlySet<string>,
): Map<string, ConceptSubstance> {
  return new Map(concepts.map((c) => [c.id, conceptSubstance(c, lessons, questionIds)]))
}
