/**
 * The lesson engine: which segments of a lesson a learner should take, and why.
 *
 * - Every segment stays available. The engine only marks it `recommended`, `optional` or
 *   `checkpoint`, with a one-sentence reason, so an experienced learner can skip what their
 *   evidence already covers and a learner without evidence gets instruction first.
 * - Lack of evidence is never treated as failure: "no evidence yet" and "answered wrongly"
 *   lead to different reasons.
 * - Reading a segment never changes the evidence; only attempts do.
 *
 * Pure functions of the lesson, the registry, the concept evidence and the learning events.
 */
import type { Concept } from '@/domain/content/knowledge'
import {
  DEPTHS,
  INDEPENDENT_STAGES,
  type Depth,
  type Lesson,
  type PracticeRef,
  type Segment,
} from '@/domain/content/lesson'
import type { Attempt, LearningEvent } from '@/domain/types'
import { hasIndependentEvidence, type ConceptEvidence } from '../concepts/evidence'
import { shownStatus } from '../concepts/states'

export type SegmentAdvice = 'recommended' | 'optional' | 'checkpoint'

export interface PlannedSegment {
  segment: Segment
  advice: SegmentAdvice
  reason: string
  /** For explanations: the depth to open first. The learner can switch. */
  depth?: Depth
}

export interface PrerequisiteStatus {
  conceptId: string
  title: string
  status: 'demonstrated' | 'no-evidence' | 'not-yet-demonstrated'
}

export interface LessonPlan {
  segments: PlannedSegment[]
  prerequisites: PrerequisiteStatus[]
  /** Lesson objectives already answered correctly and independently. */
  objectivesDemonstrated: number
  objectivesTotal: number
  /** Minutes for the recommended segments and checkpoints only. */
  estimatedMinutes: number
}

/** Two or more independent mistakes on a taught concept, and no success: offer the most basic explanation. */
const STRUGGLE_MISTAKES = 2

function title(concepts: ReadonlyMap<string, Concept>, id: string): string {
  return concepts.get(id)?.title ?? id
}

function firstAvailable(segment: Extract<Segment, { type: 'explanation' }>, preferred: readonly Depth[]): Depth {
  for (const d of preferred) if (segment.depths[d]) return d
  return DEPTHS.find((d) => segment.depths[d])!
}

export function planLesson(
  lesson: Lesson,
  concepts: ReadonlyMap<string, Concept>,
  evidence: ReadonlyMap<string, ConceptEvidence>,
  now: number,
): LessonPlan {
  const prerequisites: PrerequisiteStatus[] = lesson.prerequisites.map((id) => {
    const status = shownStatus(concepts.get(id), evidence.get(id), now)
    return {
      conceptId: id,
      title: title(concepts, id),
      status: status === 'shown' ? 'demonstrated' : status === 'tried' ? 'not-yet-demonstrated' : 'no-evidence',
    }
  })

  const demonstrated = lesson.objectives.filter((o) =>
    evidence.get(o.concept)?.objectivesDemonstrated.includes(o.objective),
  ).length
  const all = demonstrated === lesson.objectives.length
  const taughtIds = [...new Set(lesson.objectives.map((o) => o.concept))]
  const anyEvidence = taughtIds.some((id) => hasIndependentEvidence(evidence.get(id)))
  const struggling = taughtIds.filter((id) => {
    const e = evidence.get(id)
    if (!e || shownStatus(concepts.get(id), e, now) === 'shown') return false
    return e.timeline.filter((t) => !t.correct).length >= STRUGGLE_MISTAKES
  })

  const segments: PlannedSegment[] = lesson.segments.map((segment): PlannedSegment => {
    if (lesson.completion.attempt.includes(segment.id)) {
      return { segment, advice: 'checkpoint', reason: 'Answer this on your own: it is what shows the lesson worked.' }
    }
    switch (segment.type) {
      case 'prerequisites': {
        const missing = prerequisites.filter((p) => p.status !== 'demonstrated')
        if (!missing.length)
          return { segment, advice: 'optional', reason: 'You have answered every prerequisite correctly on your own.' }
        const wrong = missing.filter((p) => p.status === 'not-yet-demonstrated')
        return {
          segment,
          advice: 'recommended',
          reason: wrong.length
            ? `Your answers on ${wrong.map((p) => p.title).join(', ')} do not show ${wrong.length === 1 ? 'it' : 'them'} yet; review before going on.`
            : `There is no evidence yet on ${missing.map((p) => p.title).join(', ')}. That is not a failure: check them or test out.`,
        }
      }
      case 'diagnostic':
        return anyEvidence
          ? { segment, advice: 'optional', reason: 'You already have independent answers on this topic.' }
          : { segment, advice: 'recommended', reason: 'Start here: good answers let you skip the explanation.' }
      case 'explanation':
        if (struggling.length) {
          return {
            segment,
            advice: 'recommended',
            reason: `Several answers on ${struggling.map((id) => title(concepts, id)).join(', ')} were wrong: start from the foundational explanation.`,
            depth: firstAvailable(segment, ['foundational', 'mechanism', 'refresher', 'production']),
          }
        }
        if (all) {
          return {
            segment,
            advice: 'optional',
            reason: 'You have answered these objectives independently; a refresher is enough.',
            depth: firstAvailable(segment, ['refresher', 'production', 'mechanism', 'foundational']),
          }
        }
        return demonstrated > 0
          ? {
              segment,
              advice: 'recommended',
              reason: 'Part of this is already shown in your answers; the mechanism is what remains.',
              depth: firstAvailable(segment, ['mechanism', 'foundational', 'refresher', 'production']),
            }
          : {
              segment,
              advice: 'recommended',
              reason: 'No independent answers on this yet.',
              depth: firstAvailable(segment, ['foundational', 'mechanism', 'refresher', 'production']),
            }
      case 'diagram':
      case 'worked-example':
      case 'guided':
        return all
          ? {
              segment,
              advice: 'optional',
              reason: 'Your independent answers already cover this; it is here if you want it.',
            }
          : {
              segment,
              advice: 'recommended',
              reason:
                segment.type === 'guided'
                  ? 'Practice with support. It is recorded as assisted, not as independent evidence.'
                  : 'Study this before answering on your own.',
            }
      case 'summary':
        return { segment, advice: 'optional', reason: 'A recap of what to remember.' }
      default:
        // Independent stages that are not checkpoints.
        return { segment, advice: 'recommended', reason: 'Answer on your own.' }
    }
  })

  const recommended = segments.filter((s) => s.advice !== 'optional').length
  return {
    segments,
    prerequisites,
    objectivesDemonstrated: demonstrated,
    objectivesTotal: lesson.objectives.length,
    estimatedMinutes: Math.max(5, Math.round((lesson.minutes * recommended) / Math.max(1, lesson.segments.length))),
  }
}

/**
 * Minutes left for the recommended steps not yet finished, at the lesson's average time per
 * step. An estimate for planning, not a measure of anything.
 */
export function remainingMinutes(lesson: Lesson, plan: LessonPlan, done: ReadonlySet<string>): number {
  const perStep = lesson.minutes / Math.max(1, lesson.segments.length)
  const left = plan.segments.filter((s) => s.advice !== 'optional' && !done.has(s.segment.id)).length
  return Math.round(perStep * left)
}

export interface LessonProgress {
  started: boolean
  /** When the lesson was first opened or answered from. */
  startedAt?: number
  /** Segment ids the learner finished reading or answered. */
  done: Set<string>
  /** Checkpoint segments with an attempt made in this lesson. */
  checkpointsAttempted: string[]
  completed: boolean
}

/** Progress is derived from events and attempts; nothing about it is stored. */
export function lessonProgress(
  lesson: Lesson,
  events: readonly LearningEvent[],
  attempts: readonly Attempt[],
): LessonProgress {
  const mine = events.filter((e) => e.lessonId === lesson.id)
  const done = new Set(
    mine
      .filter((e) => e.type === 'segment-completed' || e.type === 'activity-skipped')
      .flatMap((e) => (e.segmentId ? [e.segmentId] : [])),
  )
  const fromLesson = attempts.filter((a) => a.context?.lessonId === lesson.id)
  const times = [...mine.map((e) => e.at), ...fromLesson.map((a) => a.startedAt)]
  const startedAt = times.length ? Math.min(...times) : undefined
  const answered = new Set(
    lesson.segments.filter((s) => segmentAttempts(lesson, s, attempts, startedAt).length > 0).map((s) => s.id),
  )
  for (const id of answered) done.add(id)
  const checkpointsAttempted = lesson.completion.attempt.filter((id) => answered.has(id))
  return {
    started: startedAt !== undefined,
    ...(startedAt !== undefined ? { startedAt } : {}),
    done,
    checkpointsAttempted,
    completed: checkpointsAttempted.length === lesson.completion.attempt.length,
  }
}

/**
 * Attempts that answer a practice segment. Questions are answered inside the lesson and carry
 * its context. Exercises, design scenarios and incidents open in their own players, whose
 * attempts carry no context: an attempt on the item made after the lesson started counts.
 */
export function segmentAttempts(
  lesson: Lesson,
  segment: Segment,
  attempts: readonly Attempt[],
  startedAt: number | undefined,
): Attempt[] {
  const refs: PracticeRef[] = segment.type === 'diagnostic' ? segment.items : 'item' in segment ? [segment.item] : []
  if (!refs.length) return []
  const external = new Set(refs.filter((r) => r.kind !== 'question').map((r) => r.id))
  return attempts.filter(
    (a) =>
      (a.context?.lessonId === lesson.id && a.context.segmentId === segment.id) ||
      (external.has(a.itemId) && startedAt !== undefined && a.startedAt >= startedAt),
  )
}

/** The lesson stage recorded on an attempt made from a segment, or undefined for reading segments. */
export function stageOf(segment: Segment): 'diagnostic' | 'guided' | 'recall' | 'application' | 'transfer' | undefined {
  if (segment.type === 'guided') return 'guided'
  return (INDEPENDENT_STAGES as readonly string[]).includes(segment.type)
    ? (segment.type as 'diagnostic' | 'recall' | 'application' | 'transfer')
    : undefined
}
