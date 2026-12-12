/**
 * Concept learning states: a plain-language reading of the concept evidence, for the concept
 * as a whole and for each evidence dimension. These are application policies, not measurements:
 * the thresholds below are choices, documented in docs/ALGORITHMS.md section 13.
 *
 * Concept state, first rule that applies:
 *  1. not-assessed    no independent attempt. Assisted practice alone gives "learning" instead.
 *                     Lack of evidence is never treated as lack of knowledge.
 *  2. needs-practice  the most recent independent answer on the concept was wrong, or a guess.
 *  3. learning        correct so far, but not enough to call it demonstrated (the reason says
 *                     which condition is missing; the interface shows "Not enough evidence").
 *  4. demonstrated    the latest answer is correct, and the correct independent answers cover
 *                     two or more distinct items, at least one beyond recognising an option,
 *                     and at least one graded automatically.
 *  5. retained        demonstrated, plus a delayed correct answer (below) on a question not
 *                     seen before. A delayed correct answer only on a repeated question is
 *                     reported, but does not make the concept retained.
 *  6. needs-review    demonstrated or retained, but the last correct answer is old: three weeks
 *                     for demonstrated, eight weeks for retained.
 *
 * A delayed correct answer is an independent correct answer given at least a week after an
 * earlier independent correct answer on the same concept, and not within 18 hours after
 * studying a lesson that teaches the concept. It is described as:
 *  - same-item:   the question had been seen before (a familiar item);
 *  - new-item:    a question of the concept not seen before;
 *  - new-context: a question not seen before that the registry maps as transfer.
 *
 * Per dimension, the same idea in a simpler form: not assessed, learning (assisted only),
 * needs practice (latest answer wrong), not enough evidence (one distinct item correct),
 * demonstrated (two or more), needs review (last correct three weeks old or more).
 *
 * Reading, viewing examples and skipping are learning events; they never change a state except
 * that a lesson studied just before an answer stops that answer counting as delayed evidence.
 */
import { INDEPENDENCE_WINDOW_MS } from '@/domain/constants'
import type { Concept, DeclarableDimension } from '@/domain/content/knowledge'
import type { LessonMeta } from '@/content/meta'
import type { LearningEvent } from '@/domain/types'
import type { ConceptEvidence, DimensionEvidence, TimelineEntry } from './evidence'
import { RETENTION_GAP_MS } from './testOut'

export type ConceptState = 'not-assessed' | 'learning' | 'needs-practice' | 'demonstrated' | 'needs-review' | 'retained'

export type DimensionState =
  'not-assessed' | 'learning' | 'needs-practice' | 'not-enough-evidence' | 'demonstrated' | 'needs-review'

export type RetentionKind = 'same-item' | 'new-item' | 'new-context'

export const CONCEPT_STATE_LABEL: Record<ConceptState, string> = {
  'not-assessed': 'Not assessed',
  learning: 'Learning',
  'needs-practice': 'Needs practice',
  demonstrated: 'Demonstrated',
  'needs-review': 'Needs review',
  retained: 'Retained',
}

export const DIMENSION_STATE_LABEL: Record<DimensionState, string> = {
  'not-assessed': 'Not assessed',
  learning: 'Learning',
  'needs-practice': 'Needs practice',
  'not-enough-evidence': 'Not enough evidence',
  demonstrated: 'Demonstrated',
  'needs-review': 'Needs review',
}

export const RETENTION_KIND_LABEL: Record<RetentionKind, string> = {
  'same-item': 'a question seen before',
  'new-item': 'a question not seen before',
  'new-context': 'a new question in a different context',
}

/** A demonstrated concept needs review once its last correct answer is this old. */
export const REVIEW_AFTER_MS = 21 * 24 * 3_600_000
/** A retained concept needs review once its last correct answer is this old. */
export const REVIEW_AFTER_RETAINED_MS = 56 * 24 * 3_600_000
/** An answer this soon after studying a lesson on the concept is not delayed evidence. */
export const STUDY_WINDOW_MS = INDEPENDENCE_WINDOW_MS
/** Learning events that count as studying the concept's material. */
const STUDY_EVENTS: ReadonlySet<LearningEvent['type']> = new Set([
  'lesson-started',
  'segment-completed',
  'example-viewed',
])

export interface RetentionEvidence {
  itemId: string
  at: number
  /** The earlier correct answer it is measured from. */
  earlierAt: number
  kind: RetentionKind
}

export interface DimensionStateResult {
  state: DimensionState
  reason: string
}

export interface ConceptStateResult {
  state: ConceptState
  /** One sentence on why, shown with the state. */
  reason: string
  /** False when the state is "learning" because the correct answers are too few or too narrow. */
  enoughEvidence: boolean
  dimensions: Partial<Record<DeclarableDimension, DimensionStateResult>>
  /** Delayed correct answers, oldest first. */
  retention: RetentionEvidence[]
  /** Delayed correct answers not counted because a lesson on the concept was studied just before. */
  afterStudy: number
  /** When a delayed check becomes meaningful, for a demonstrated concept without retention evidence. */
  delayedCheckDueAt?: number
}

export interface StateContext {
  events: readonly LearningEvent[]
  lessons: readonly LessonMeta[]
  now: number
}

const DAY = 24 * 3_600_000

export function conceptState(concept: Concept, e: ConceptEvidence | undefined, ctx: StateContext): ConceptStateResult {
  const dimensions = dimensionStates(concept, e, ctx.now)
  const timeline = (e?.timeline ?? []).filter((t) => t.at <= ctx.now)
  const { retention, afterStudy } = delayedEvidence(concept, e, timeline, ctx)
  const base = { dimensions, retention, afterStudy }

  if (!timeline.length) {
    const assisted = e ? Object.values(e.byDimension).some((d) => d.assisted > 0) : false
    return assisted
      ? {
          ...base,
          state: 'learning',
          enoughEvidence: false,
          reason: 'Only guided practice or repeats within 18 hours so far. An answer on your own is needed to show it.',
        }
      : {
          ...base,
          state: 'not-assessed',
          enoughEvidence: false,
          reason: 'No independent answer yet. That says nothing either way about what you know.',
        }
  }

  const latest = timeline.at(-1)!
  if (!latest.correct) {
    return {
      ...base,
      state: 'needs-practice',
      enoughEvidence: true,
      reason:
        'The most recent answer on this concept was wrong, or a guess. The explanation of that answer shows what to look at.',
    }
  }

  const correct = timeline.filter((t) => t.correct)
  const missing = demonstrationGap(correct)
  if (missing) return { ...base, state: 'learning', enoughEvidence: false, reason: missing }

  const sinceCorrect = ctx.now - latest.at
  const strong = retention.filter((r) => r.kind !== 'same-item')
  if (strong.length) {
    return sinceCorrect >= REVIEW_AFTER_RETAINED_MS
      ? {
          ...base,
          state: 'needs-review',
          enoughEvidence: true,
          reason: `Retained earlier, but the last correct answer was ${Math.floor(sinceCorrect / DAY)} days ago.`,
        }
      : {
          ...base,
          state: 'retained',
          enoughEvidence: true,
          reason: 'Correct again at least a week after an earlier correct answer, on a question not seen before.',
        }
  }
  if (sinceCorrect >= REVIEW_AFTER_MS) {
    return {
      ...base,
      state: 'needs-review',
      enoughEvidence: true,
      reason: `Demonstrated, but the last correct answer was ${Math.floor(sinceCorrect / DAY)} days ago.`,
    }
  }
  const sameItemOnly = retention.length > 0
  return {
    ...base,
    state: 'demonstrated',
    enoughEvidence: true,
    reason: sameItemOnly
      ? 'Demonstrated. A later correct answer came only on a question seen before, so retention is not yet shown.'
      : 'Demonstrated. Whether it lasts shows only in a check a week or more after the first correct answer.',
    delayedCheckDueAt: correct[0]!.at + RETENTION_GAP_MS,
  }
}

/** Whether there are correct answers and every one of them only recognised an option. */
export function recognitionOnly(correct: readonly TimelineEntry[]): boolean {
  return correct.length > 0 && !correct.some((t) => t.dimensions.some((d) => d !== 'recognition'))
}

/** Why the correct answers do not yet demonstrate the concept, or undefined when they do. */
function demonstrationGap(correct: readonly TimelineEntry[]): string | undefined {
  if (new Set(correct.map((t) => t.itemId)).size < 2)
    return 'One correct question is not enough evidence: a single answer can be a lucky one.'
  if (recognitionOnly(correct))
    return 'Every correct answer recognised an option. None yet shows the mechanism, recall or an application.'
  if (!correct.some((t) => !t.self))
    return 'Every correct answer was self-assessed. One automatically graded answer would confirm it.'
  return undefined
}

function delayedEvidence(
  concept: Concept,
  e: ConceptEvidence | undefined,
  timeline: readonly TimelineEntry[],
  ctx: StateContext,
): { retention: RetentionEvidence[]; afterStudy: number } {
  const lessonIds = new Set(
    ctx.lessons.filter((l) => l.objectives.some((o) => o.concept === concept.id)).map((l) => l.id),
  )
  const studied = ctx.events
    .filter((ev) => STUDY_EVENTS.has(ev.type) && ev.lessonId !== undefined && lessonIds.has(ev.lessonId))
    .map((ev) => ev.at)
  const retention: RetentionEvidence[] = []
  let afterStudy = 0
  let firstCorrect: number | undefined
  for (const t of timeline) {
    if (!t.correct) continue
    if (firstCorrect === undefined) {
      firstCorrect = t.at
      continue
    }
    if (t.at - firstCorrect < RETENTION_GAP_MS) continue
    if (studied.some((at) => at <= t.at && t.at - at < STUDY_WINDOW_MS)) {
      afterStudy++
      continue
    }
    const seenBefore = (e?.firstSeen[t.itemId] ?? t.at) < t.at
    const kind: RetentionKind = seenBefore
      ? 'same-item'
      : t.dimensions.includes('transfer')
        ? 'new-context'
        : 'new-item'
    retention.push({ itemId: t.itemId, at: t.at, earlierAt: firstCorrect, kind })
  }
  return { retention, afterStudy }
}

function dimensionStates(
  concept: Concept,
  e: ConceptEvidence | undefined,
  now: number,
): Partial<Record<DeclarableDimension, DimensionStateResult>> {
  const declared = new Set<DeclarableDimension>(concept.assessments.flatMap((m) => m.dimensions))
  for (const d of Object.keys(e?.byDimension ?? {}) as DeclarableDimension[]) declared.add(d)
  const out: Partial<Record<DeclarableDimension, DimensionStateResult>> = {}
  for (const d of declared) out[d] = dimensionState(e?.byDimension[d], now)
  return out
}

export function dimensionState(x: DimensionEvidence | undefined, now: number): DimensionStateResult {
  if (!x || x.independent === 0)
    return x?.assisted
      ? { state: 'learning', reason: 'Assisted practice only.' }
      : { state: 'not-assessed', reason: 'No independent answer yet.' }
  if (!x.latestCorrect)
    return { state: 'needs-practice', reason: 'The latest independent answer was wrong or a guess.' }
  if (x.distinctItemsCorrect < 2) return { state: 'not-enough-evidence', reason: 'Correct on one question only.' }
  if (x.lastCorrectAt !== undefined && now - x.lastCorrectAt >= REVIEW_AFTER_MS)
    return { state: 'needs-review', reason: 'The last correct answer is three weeks old or more.' }
  return { state: 'demonstrated', reason: `Correct on ${x.distinctItemsCorrect} different questions.` }
}
