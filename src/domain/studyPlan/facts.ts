/**
 * What the validator needs to know about the learner, computed once from the existing records with
 * the existing rules (derive, conceptState). The validator itself stays a pure function of these
 * facts, so it is fast to test and never reads storage.
 */
import type { MetaIndex } from '@/content/repository'
import { conceptState, type ConceptState } from '@/domain/concepts/states'
import { derive } from '@/domain/replay'
import { isDue } from '@/domain/srs'
import type { Attempt, LearningEvent, Settings } from '@/domain/types'
import { studyDate } from './dates'

export interface LearnerFacts {
  now: number
  /** Today's calendar day, YYYY-MM-DD, by the study day. */
  today: string
  goalId?: string
  /** The learner's own minutes on a study day, when they have a plan. */
  minutesPerDay?: number
  interviewDate?: string
  dueReviews: number
  completedLessons: ReadonlySet<string>
  /** `lesson/segment`. */
  completedSegments: ReadonlySet<string>
  /** Questions and exercises answered at least once. */
  attemptedItems: ReadonlySet<string>
  conceptState: (id: string) => ConceptState | undefined
  /** The site's curriculum version, when it could be read (online, built site). */
  siteCurriculumVersion?: string
  /** The newest cloud revision this device has seen, when sync is on. */
  cloudRevision?: number
}

export function learnerFacts(input: {
  content: MetaIndex
  attempts: readonly Attempt[]
  events: readonly LearningEvent[]
  settings: Settings
  now: number
  siteCurriculumVersion?: string
  cloudRevision?: number
}): LearnerFacts {
  const { content, now, settings } = input
  const derived = derive(content, input.attempts, settings.interviewDate, now)
  const dueReviews = [...derived.reviews.values()].filter(
    (r) => isDue(r, now) && !r.itemId.startsWith('fc-') && !r.itemId.startsWith('concept-'),
  ).length
  const ctx = { events: input.events, lessons: content.lessons, now }
  const states = new Map<string, ConceptState>()
  const stateOf = (id: string): ConceptState | undefined => {
    const known = states.get(id)
    if (known) return known
    const concept = content.knowledgeById.get(id)
    if (!concept) return undefined
    const state = conceptState(concept, derived.conceptEvidence.get(id), ctx).state
    states.set(id, state)
    return state
  }
  const plan = settings.plan
  return {
    now,
    today: studyDate(now),
    ...(plan?.goalId ? { goalId: plan.goalId } : {}),
    ...(plan ? { minutesPerDay: plan.minutes } : {}),
    ...(settings.interviewDate ? { interviewDate: settings.interviewDate } : {}),
    dueReviews,
    completedLessons: new Set(
      input.events.filter((e) => e.type === 'lesson-completed' && e.lessonId).map((e) => e.lessonId!),
    ),
    completedSegments: new Set(
      input.events
        .filter((e) => e.type === 'segment-completed' && e.lessonId && e.segmentId)
        .map((e) => `${e.lessonId}/${e.segmentId}`),
    ),
    attemptedItems: new Set(input.attempts.map((a) => a.itemId)),
    conceptState: stateOf,
    ...(input.siteCurriculumVersion && input.siteCurriculumVersion !== 'unknown'
      ? { siteCurriculumVersion: input.siteCurriculumVersion }
      : {}),
    ...(input.cloudRevision !== undefined ? { cloudRevision: input.cloudRevision } : {}),
  }
}
