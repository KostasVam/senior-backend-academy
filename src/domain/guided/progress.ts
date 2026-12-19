/**
 * My Progress (docs/PART8_2_PLAN.md, section 5.7): eight plain counts, each taken from a
 * calculation the application already makes, never a percentage of readiness and never
 * activity presented as mastery.
 */
import type { Concept } from '../content/knowledge'
import { SHOWN_STATES, type ConceptStateResult } from '../concepts/states'
import type { EvidenceOptions } from '../evidence/classify'
import { confidentMistakesByItem, summarize } from '../analytics/selectors'
import { isDue, type ReviewState } from '../srs'
import { isCorrect } from '../scoring'
import type { Attempt, LearningEvent, ProjectWorkspace } from '../types'

export interface ProgressCounts {
  /** Lessons with a recorded start, and those completed. Primers are not recorded. */
  lessons: { started: number; completed: number }
  /** Concepts shown in independent answers (demonstrated, retained or due a review). */
  demonstrated: number
  retained: number
  conceptsTotal: number
  /** Items with an independent confident mistake that a later answer has not resolved. */
  misconceptions: number
  notAssessed: number
  /** Distinct items attempted, and exercises solved; projects are self-reported. */
  practical: {
    exercisesAttempted: number
    exercisesSolved: number
    designs: number
    incidents: number
    projectsStarted: number
    projectsFinished: number
  }
  /** Answers graded by the learner's own rubric (Analytics: self-assessed attempts). */
  selfAssessed: number
  reviewsDue: number
}

export function progressCounts(input: {
  knowledge: readonly Concept[]
  stateOf: (c: Concept) => ConceptStateResult
  attempts: readonly Attempt[]
  events: readonly LearningEvent[]
  reviews: ReadonlyMap<string, ReviewState>
  questionIds: ReadonlySet<string>
  projects: readonly ProjectWorkspace[]
  /** `Derived.evidenceOptions`. */
  evidenceOptions: EvidenceOptions
  now: number
}): ProgressCounts {
  const { attempts, now } = input
  const states = input.knowledge.map((c) => input.stateOf(c).state)
  const lessonsWith = (type: LearningEvent['type']) =>
    new Set(input.events.filter((e) => e.type === type && e.lessonId).map((e) => e.lessonId)).size
  const distinct = (kind: Attempt['itemKind'], ok?: boolean) =>
    new Set(
      attempts.filter((a) => a.itemKind === kind && a.answeredAt <= now && (!ok || isCorrect(a))).map((a) => a.itemId),
    ).size
  return {
    lessons: { started: lessonsWith('lesson-started'), completed: lessonsWith('lesson-completed') },
    demonstrated: states.filter((s) => SHOWN_STATES.has(s)).length,
    retained: states.filter((s) => s === 'retained').length,
    conceptsTotal: states.length,
    misconceptions: confidentMistakesByItem(attempts, now, input.evidenceOptions).filter((m) => !m.resolvedSince).length,
    notAssessed: states.filter((s) => s === 'not-assessed').length,
    practical: {
      exercisesAttempted: distinct('exercise'),
      exercisesSolved: distinct('exercise', true),
      designs: distinct('design'),
      incidents: distinct('incident'),
      projectsStarted: input.projects.length,
      projectsFinished: input.projects.filter((p) => p.finishedAt !== undefined).length,
    },
    selfAssessed: summarize(attempts, now, input.evidenceOptions).selfAssessedAttempts,
    reviewsDue: [...input.reviews.values()].filter((r) => isDue(r, now) && input.questionIds.has(r.itemId)).length,
  }
}
