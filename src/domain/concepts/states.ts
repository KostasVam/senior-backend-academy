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
 *                     every essential objective the curriculum can assess, and at least one
 *                     answer graded automatically (a choice, a numeric answer or an exercise's
 *                     tests; not a self-assessed answer, a design or an incident). Where the
 *                     curriculum has no item for an essential objective, or no automatically
 *                     graded item for the concept, that condition is waived and reported as a
 *                     limitation of the curriculum, never as the learner's.
 *  5. retained        demonstrated, plus a delayed correct answer (below) on a question not
 *                     seen before. A delayed correct answer only on a repeated question is
 *                     reported, but does not make the concept retained.
 *  6. needs-review    demonstrated or retained, but the last correct answer is old: three weeks
 *                     for demonstrated, eight weeks for retained.
 *
 * A delayed correct answer is an independent correct answer given at least a week after the
 * concept was demonstrated (`demonstratedSince`: when the rule was last met after the latest
 * wrong answer), and not within 18 hours after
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
import { DAY_MS as DAY, INDEPENDENCE_WINDOW_MS, RETENTION_GAP_MS, REVIEW_AFTER_MS, REVIEW_AFTER_RETAINED_MS } from '@/domain/constants'
import type { Concept, DeclarableDimension } from '@/domain/content/knowledge'
import type { LessonMeta } from '@/content/meta'
import type { LearningEvent } from '@/domain/types'
import { objectivesLatestCorrect, type ConceptEvidence, type DimensionEvidence, type TimelineEntry } from './evidence'
import { eventsByLesson, lessonsByConcept } from './indexes'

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

export { REVIEW_AFTER_MS, REVIEW_AFTER_RETAINED_MS } from '@/domain/constants'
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
  /** When the concept was first demonstrated, which retention is measured from. */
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
  /** Objective coverage, for the evidence breakdown. */
  coverage: ObjectiveCoverage
  /** Conditions waived because the curriculum cannot assess them, in plain words. Empty when none. */
  limitations: string[]
}

export interface StateContext {
  events: readonly LearningEvent[]
  lessons: readonly LessonMeta[]
  now: number
}

/** The states that mean the concept was shown: one definition for every progress view. */
export const SHOWN_STATES: ReadonlySet<ConceptState> = new Set(['demonstrated', 'needs-review', 'retained'])
export const isShown = (state: ConceptState): boolean => SHOWN_STATES.has(state)

/**
 * Whether a concept is shown: the same answer as `isShown(conceptState(...).state)`, without the
 * retention analysis, for views that only need shown or not (paths, specializations, projects,
 * prerequisites). Shown does not depend on lessons or events, only on the answers.
 */
export function conceptShown(concept: Concept, e: ConceptEvidence | undefined, now: number): boolean {
  const timeline = (e?.timeline ?? []).filter((t) => t.at <= now)
  if (!timeline.at(-1)?.correct) return false
  return !demonstrationGapFor(concept, e, now)
}

/** The three-way status the progress views show: shown, tried (independent answers, not shown yet), or none. */
export type ShownStatus = 'shown' | 'tried' | 'none'

/** The one wording of the shown status, wherever it appears. */
export const SHOWN_STATUS_LABEL: Record<ShownStatus, string> = {
  shown: 'Shown',
  tried: 'Not shown yet',
  none: 'No evidence yet',
}
/** What each status means, for a tooltip or a legend. */
export const SHOWN_STATUS_MEANING: Record<ShownStatus, string> = {
  shown:
    'Demonstrated, retained or due for review: correct on your own on more than one question, covering every essential objective the curriculum can assess.',
  tried: 'Answered on your own, but the answers do not show it yet. The concept page says what is missing.',
  none: 'No answer on your own yet. That says nothing either way about what you know.',
}
export function shownStatus(concept: Concept | undefined, e: ConceptEvidence | undefined, now: number): ShownStatus {
  if (concept && conceptShown(concept, e, now)) return 'shown'
  return (e?.timeline ?? []).some((t) => t.at <= now) ? 'tried' : 'none'
}

/** What the curriculum can assess for a concept, and how much of it the answers cover. */
export interface ObjectiveCoverage {
  /** Essential objectives with at least one assessment item. */
  essentialAssessable: number
  /** Of those, objectives with an independent correct answer. */
  essentialShown: number
  /** Essential objectives the curriculum has no item for: a curriculum limitation. */
  essentialWithoutItems: string[]
  /** The first essential objective that can be assessed but has no correct answer yet. */
  nextEssential?: { id: string; text: string } | undefined
  /** Non-essential objectives with items but no independent attempt: reported, never required. */
  othersUntested: number
  /** Whether any item of the concept can be graded automatically. */
  automaticAvailable: boolean
}


export function conceptState(concept: Concept, e: ConceptEvidence | undefined, ctx: StateContext): ConceptStateResult {
  const dimensions = dimensionStates(concept, e, ctx.now)
  const timeline = (e?.timeline ?? []).filter((t) => t.at <= ctx.now)
  const coverage = objectiveCoverage(concept, e, ctx.now)
  const demonstratedAt = demonstratedSince(concept, timeline, coverage.automaticAvailable)
  const { retention, afterStudy } = delayedEvidence(concept, e, timeline, ctx, demonstratedAt)
  const limitations = curriculumLimitations(concept, coverage)
  const base = { dimensions, retention, afterStudy, coverage, limitations }

  if (!timeline.length) {
    const assisted = e ? Object.values(e.byDimension).some((d) => d.assisted > 0) : false
    return assisted
      ? {
          ...base,
          state: 'learning',
          enoughEvidence: false,
          reason:
            'Only assisted answers so far: hints, guided practice, or repeats within 18 hours of seeing the answer. An answer on your own is needed to show it.',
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
  const missing = demonstrationGap(correct, coverage)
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
          reason: 'Correct again at least a week after it was demonstrated, on a question not seen before.',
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
      : 'Demonstrated. Whether it lasts shows only in a check a week or more after it was demonstrated.',
    delayedCheckDueAt: (demonstratedAt ?? latest.at) + RETENTION_GAP_MS,
  }
}

/** Whether there are correct answers and every one of them only recognised an option. */
export function recognitionOnly(correct: readonly TimelineEntry[]): boolean {
  return correct.length > 0 && !correct.some((t) => t.dimensions.some((d) => d !== 'recognition'))
}

/** Why the correct answers do not yet demonstrate the concept, or undefined when they do. */
function demonstrationGap(correct: readonly TimelineEntry[], coverage: ObjectiveCoverage): string | undefined {
  if (new Set(correct.map((t) => t.itemId)).size < 2)
    return 'One correct question is not enough evidence: a single answer can be a lucky one.'
  if (recognitionOnly(correct))
    return 'Every correct answer recognised an option. None yet shows the mechanism, recall or an application.'
  if (coverage.nextEssential)
    return `${coverage.essentialShown} of ${coverage.essentialAssessable} essential objectives shown so far. Not yet: “${coverage.nextEssential.text}”`
  if (coverage.automaticAvailable && !correct.some((t) => t.automatic))
    return 'Every correct answer was self-assessed, a design or an incident. One automatically graded answer would confirm it.'
  return undefined
}

/**
 * Why the independent correct answers on a concept do not yet demonstrate it, or undefined when
 * they do. The one rule, shared by the concept state and Test Out.
 */
export function demonstrationGapFor(concept: Concept, e: ConceptEvidence | undefined, now: number): string | undefined {
  const correct = (e?.timeline ?? []).filter((t) => t.correct && t.at <= now)
  return demonstrationGap(correct, objectiveCoverage(concept, e, now))
}

/** The concept's objectives against its items and the independent correct answers. */
export function objectiveCoverage(concept: Concept, e: ConceptEvidence | undefined, now: number): ObjectiveCoverage {
  const hasItems = (id: string) => concept.assessments.some((m) => m.objective === id)
  const essential = concept.objectives.filter((o) => o.relevance === 'essential')
  const assessable = essential.filter((o) => hasItems(o.id))
  const correctObjectives = objectivesLatestCorrect((e?.timeline ?? []).filter((t) => t.at <= now))
  const shown = assessable.filter((o) => correctObjectives.has(o.id))
  const next = assessable.find((o) => !shown.includes(o))
  const others = concept.objectives.filter((o) => o.relevance !== 'essential' && hasItems(o.id))
  return {
    essentialAssessable: assessable.length,
    essentialShown: shown.length,
    essentialWithoutItems: essential.filter((o) => !hasItems(o.id)).map((o) => o.id),
    nextEssential: next ? { id: next.id, text: next.text } : undefined,
    othersUntested: others.filter((o) => !e?.byObjective[o.id]?.independent).length,
    automaticAvailable:
      e?.automaticAvailable ?? concept.assessments.some((m) => m.kind === 'exercise' || m.kind === 'question'),
  }
}

function curriculumLimitations(concept: Concept, coverage: ObjectiveCoverage): string[] {
  const out: string[] = []
  if (coverage.essentialWithoutItems.length)
    out.push(
      `${coverage.essentialWithoutItems.length} essential ${coverage.essentialWithoutItems.length === 1 ? 'objective has' : 'objectives have'} no question or exercise yet, so ${coverage.essentialWithoutItems.length === 1 ? 'it is' : 'they are'} not required. That is a gap in the curriculum, not in what you know.`,
    )
  if (!coverage.automaticAvailable && concept.assessments.length)
    out.push(
      'No question on this concept is graded automatically, so it rests on self-assessed answers, designs or incidents. That is a gap in the curriculum.',
    )
  return out
}

/**
 * When the independent answers met the demonstrated rule, counted again after every wrong answer:
 * the correct answer at which the answers up to it cover two items, go beyond recognition, have
 * a correct latest answer on every assessable essential objective and include an automatic
 * answer where one is possible, with no wrong answer since. Retention is measured from here.
 * - Part 9A (AI-034): a correct answer a week after the first correct one is not retention when
 *   the concept was only demonstrated the day before.
 * - P9A.13 review: after a wrong answer the concept must be shown again, and retention is
 *   measured from then. Otherwise a correct answer minutes after a lapse would read as "retained"
 *   because the concept had been demonstrated a week before the lapse.
 */
export function demonstratedSince(
  concept: Concept,
  timeline: readonly TimelineEntry[],
  automaticAvailable: boolean,
): number | undefined {
  const required = new Set(
    concept.objectives
      .filter((o) => o.relevance === 'essential' && concept.assessments.some((m) => m.objective === o.id))
      .map((o) => o.id),
  )
  const items = new Set<string>()
  const latest = new Map<string, boolean>()
  let beyond = false
  let automatic = false
  let since: number | undefined
  for (const t of timeline) {
    latest.set(t.objective, t.correct)
    if (!t.correct) {
      since = undefined
      continue
    }
    items.add(t.itemId)
    beyond ||= t.dimensions.some((d) => d !== 'recognition')
    automatic ||= t.automatic
    const covered = [...required].every((o) => latest.get(o) === true)
    if (since === undefined && items.size >= 2 && beyond && covered && (automatic || !automaticAvailable)) since = t.at
  }
  return since
}


function delayedEvidence(
  concept: Concept,
  e: ConceptEvidence | undefined,
  timeline: readonly TimelineEntry[],
  ctx: StateContext,
  demonstratedAt: number | undefined,
): { retention: RetentionEvidence[]; afterStudy: number } {
  const retention: RetentionEvidence[] = []
  let afterStudy = 0
  if (demonstratedAt === undefined) return { retention, afterStudy }
  // When lessons on the concept were studied (P9B.5: from per-input indexes, not a scan per concept).
  const lessonIds = new Set((lessonsByConcept(ctx.lessons).get(concept.id) ?? []).map((l) => l.id))
  const byLesson = eventsByLesson(ctx.events)
  const studied: number[] = []
  for (const id of lessonIds) for (const ev of byLesson.get(id) ?? []) if (STUDY_EVENTS.has(ev.type)) studied.push(ev.at)
  for (const t of timeline) {
    if (!t.correct || t.at < demonstratedAt) continue
    if (t.at - demonstratedAt < RETENTION_GAP_MS) continue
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
    retention.push({ itemId: t.itemId, at: t.at, earlierAt: demonstratedAt, kind })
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

/**
 * Part 9B (AI-049): what keeps the review clock of a concept going. The clock ("needs review"
 * after three or eight weeks) runs from the latest correct answer, whatever the question; a
 * question answered before can be remembered as an answer rather than understood again. This
 * says when that is all there is. It is transparency only: no state, evidence or schedule
 * changes because of it.
 */
export interface ReviewClock {
  /** The latest correct answer, which the review clock runs from. */
  lastCorrectAt?: number
  /** That answer was on a question the learner had answered before. */
  lastCorrectFamiliar: boolean
  /** Correct answers since the concept was demonstrated. */
  correctSince: number
  /** Every one of them was on a question answered before: the concept is kept fresh only by familiar questions. */
  familiarOnly: boolean
}

export function reviewClock(concept: Concept, e: ConceptEvidence | undefined, now: number): ReviewClock {
  const timeline = (e?.timeline ?? []).filter((t) => t.at <= now)
  const correct = timeline.filter((t) => t.correct)
  const last = correct.at(-1)
  const familiar = (t: TimelineEntry) => (e?.firstSeen[t.itemId] ?? t.at) < t.at
  const since = demonstratedSince(concept, timeline, objectiveCoverage(concept, e, now).automaticAvailable)
  const after = since === undefined ? [] : correct.filter((t) => t.at > since)
  return {
    ...(last ? { lastCorrectAt: last.at } : {}),
    lastCorrectFamiliar: last ? familiar(last) : false,
    correctSince: after.length,
    familiarOnly: after.length > 0 && after.every(familiar),
  }
}
