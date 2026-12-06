/**
 * Spaced repetition: a softened SM-2.
 *
 * Review state is never stored. It is rebuilt by replaying the independent
 * attempts on an item in order, so changing a constant or importing progress
 * from another device simply produces a new, consistent schedule.
 *
 * | Outcome                                   | Grade | Repetitions | Next interval      | Ease  |
 * |-------------------------------------------|-------|-------------|--------------------|-------|
 * | Correct, knew it                          | 5     | +1          | 1, 3, then × ease  | +0.10 |
 * | Correct, uncertain                        | 4     | +1          | 1, 3, then × ease  |  0    |
 * | Correct with a hint, or nearly correct    | 3     | +1          | × 1.2              | −0.14 |
 * | Correct, but a guess                      | 2     | reset       | 2 days             | −0.15 |
 * | Incorrect, or did not know                | 1     | reset       | 1 day              | −0.20 |
 * | Incorrect but "knew it" (a misconception) | 0     | reset       | 1 day              | −0.30 |
 */
import { DAY_MS, HOUR_MS, SELF_GRADE_BANDS, SRS } from './constants'
import { hashString } from './rng'
import { classifyAttempts, effectiveConfidence } from './scoring'
import type { Attempt } from './types'

export type Grade = 0 | 1 | 2 | 3 | 4 | 5

export interface ReviewState {
  itemId: string
  ease: number
  /** Consecutive successful reviews. */
  reps: number
  intervalDays: number
  dueAt: number
  lapses: number
  lastGrade: Grade
  lastAt: number
}

export function gradeAttempt(attempt: Attempt): Grade {
  if (attempt.itemKind === 'flashcard') {
    const grade = (attempt.response as { grade?: number } | null)?.grade
    return grade === 1 || grade === 3 || grade === 4 || grade === 5 ? grade : 1
  }
  if (attempt.revealed) return 1
  const { raw, kind } = attempt.grading
  if (kind !== 'auto') {
    if (raw >= SELF_GRADE_BANDS.strong) return attempt.confidence === 'knew' ? 5 : 4
    if (raw >= SELF_GRADE_BANDS.fair) return 3
    if (raw >= SELF_GRADE_BANDS.weak) return 2
    return 1
  }
  const confidence = effectiveConfidence(attempt)
  if (raw === 1) {
    if (confidence === 'guessed') return 2
    if (attempt.hintsUsed > 0) return 3
    return confidence === 'knew' ? 5 : 4
  }
  if (raw >= 0.8) return confidence === 'guessed' ? 2 : 3
  if (confidence === 'knew') return 0
  return 1
}

/** Start of the study day containing `timestamp`, in local time with a 04:00 rollover. */
export function studyDayStart(timestamp: number): number {
  const shifted = new Date(timestamp - SRS.dayRolloverHour * HOUR_MS)
  shifted.setHours(0, 0, 0, 0)
  return shifted.getTime() + SRS.dayRolloverHour * HOUR_MS
}

function fuzz(itemId: string, reps: number, intervalDays: number): number {
  if (intervalDays < SRS.fuzzFromDays) return intervalDays
  const unit = (hashString(`${itemId}:${reps}`) % 2001) / 1000 - 1 // -1 .. 1
  return Math.max(1, Math.round(intervalDays * (1 + unit * SRS.fuzzRatio)))
}

export interface ScheduleOptions {
  /** Timestamp of an interview; intervals are capped at half the days remaining. */
  interviewAt?: number | undefined
}

export function applyReview(
  previous: ReviewState | undefined,
  itemId: string,
  grade: Grade,
  at: number,
  options: ScheduleOptions = {},
): ReviewState {
  const state = previous ?? {
    itemId,
    ease: SRS.initialEase,
    reps: 0,
    intervalDays: 0,
    dueAt: at,
    lapses: 0,
    lastGrade: grade,
    lastAt: at,
  }
  const ease = Math.min(SRS.maxEase, Math.max(SRS.minEase, state.ease + SRS.easeDelta[grade]))
  const success = grade >= 3

  // A success long before the item was due says little about retention, so it
  // does not lengthen the interval. A failure always counts.
  if (previous && success && state.reps > 0) {
    const elapsedDays = (at - state.lastAt) / DAY_MS
    if (elapsedDays < state.intervalDays / 2) {
      return { ...state, ease, lastGrade: grade }
    }
  }

  let reps: number
  let intervalDays: number
  let lapses = state.lapses
  if (grade >= 4) {
    reps = state.reps + 1
    intervalDays = reps === 1 ? SRS.firstIntervalDays : reps === 2 ? SRS.secondIntervalDays : Math.round(state.intervalDays * ease)
  } else if (grade === 3) {
    reps = state.reps + 1
    intervalDays = Math.max(SRS.firstIntervalDays, Math.round(Math.max(state.intervalDays, 1) * SRS.hardMultiplier))
  } else if (grade === 2) {
    reps = 0
    intervalDays = SRS.guessIntervalDays
  } else {
    reps = 0
    intervalDays = SRS.lapseIntervalDays
    lapses += 1
  }

  let cap: number = SRS.maxIntervalDays
  if (options.interviewAt && options.interviewAt > at) {
    cap = Math.max(1, Math.min(cap, Math.floor((options.interviewAt - at) / DAY_MS / 2)))
  }
  intervalDays = Math.min(cap, fuzz(itemId, reps, Math.max(1, intervalDays)))

  return {
    itemId,
    ease,
    reps,
    intervalDays,
    dueAt: studyDayStart(at) + intervalDays * DAY_MS,
    lapses,
    lastGrade: grade,
    lastAt: at,
  }
}

/** Rebuilds the review state of every item from its attempt history. */
export function replayReviews(attempts: readonly Attempt[], options: ScheduleOptions = {}): Map<string, ReviewState> {
  const states = new Map<string, ReviewState>()
  for (const { attempt, independent } of classifyAttempts(attempts)) {
    if (!independent) continue
    states.set(attempt.itemId, applyReview(states.get(attempt.itemId), attempt.itemId, gradeAttempt(attempt), attempt.answeredAt, options))
  }
  return states
}

export function isDue(state: ReviewState, now: number): boolean {
  return state.dueAt <= now
}

/** How overdue an item is, as a share of its interval (0 when not due). */
export function overdueRatio(state: ReviewState, now: number): number {
  if (state.dueAt > now) return 0
  return Math.min(1, (now - state.dueAt) / (Math.max(1, state.intervalDays) * DAY_MS))
}
