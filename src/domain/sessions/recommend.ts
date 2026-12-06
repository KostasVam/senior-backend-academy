/**
 * "What should I do next?" is answered by a fixed, documented ladder of rules.
 * The first rule that applies wins.
 *
 *  1. No diagnostic yet                         -> take a diagnostic
 *  2. 10 or more reviews due                    -> weakness trainer (reviews first)
 *  3. 3 or more confident-and-wrong answers     -> weakness trainer
 *  4. A stage of the active track is incomplete -> practise that stage
 *  5. No mock interview in the last 7 days      -> mock interview
 *  6. Otherwise                                 -> timed exam
 */
import { DAY_MS } from '@/domain/constants'
import type { Track } from '@/domain/content/schema'
import type { MasteryReport } from '@/domain/mastery'
import type { ReviewState } from '@/domain/srs'
import { isDue } from '@/domain/srs'
import type { Attempt } from '@/domain/types'
import type { WeaknessCandidate } from './weakness'

export interface Recommendation {
  kind: 'diagnostic' | 'reviews' | 'misconceptions' | 'track-stage' | 'mock' | 'exam'
  title: string
  reason: string
  /** Route to open. */
  to: string
}

export interface StageProgress {
  stageId: string
  title: string
  /** Mean mastery over the stage's subtopics that have content. */
  mastery: number
  tested: number
  total: number
  complete: boolean
}

export const STAGE_EXIT = { minMastery: 0.6, minTestedShare: 0.75 } as const

export function trackProgress(track: Track, mastery: MasteryReport): StageProgress[] {
  return track.stages.map((stage) => {
    const rows = stage.focus.flatMap((f) =>
      [...mastery.subtopics.values()].filter(
        (s) => s.module === f.module && s.state !== 'no-content' && (!f.subtopics?.length || f.subtopics.includes(s.subtopic)),
      ),
    )
    const tested = rows.filter((r) => r.itemsAttempted > 0).length
    const value = rows.length ? rows.reduce((sum, r) => sum + r.mastery, 0) / rows.length : 0
    return {
      stageId: stage.id,
      title: stage.title,
      mastery: value,
      tested,
      total: rows.length,
      complete: rows.length > 0 && value >= STAGE_EXIT.minMastery && tested / rows.length >= STAGE_EXIT.minTestedShare,
    }
  })
}

export function recommend(input: {
  attempts: readonly Attempt[]
  reviews: ReadonlyMap<string, ReviewState>
  weaknesses: readonly WeaknessCandidate[]
  mastery: MasteryReport
  track: Track | undefined
  now: number
}): Recommendation {
  const { attempts, reviews, weaknesses, mastery, track, now } = input
  if (!attempts.some((a) => a.mode === 'diagnostic')) {
    return {
      kind: 'diagnostic',
      title: 'Take a diagnostic assessment',
      reason: 'There is no diagnostic on record, so nothing is known yet about where your gaps are.',
      to: '/diagnostic',
    }
  }
  const due = [...reviews.values()].filter((r) => isDue(r, now) && !r.itemId.startsWith('fc-') && !r.itemId.startsWith('concept-')).length
  if (due >= 10) {
    return {
      kind: 'reviews',
      title: `Clear ${due} due reviews`,
      reason: 'Reviews are scheduled for the moment you are about to forget. Leaving them makes the earlier study less effective.',
      to: '/trainer',
    }
  }
  const misconceptions = weaknesses.filter((w) => w.reason === 'misconception').length
  if (misconceptions >= 3) {
    return {
      kind: 'misconceptions',
      title: `Revisit ${misconceptions} confident mistakes`,
      reason: 'Being sure and wrong is the most damaging outcome in an interview, and the most useful thing to correct.',
      to: '/trainer',
    }
  }
  if (track) {
    const next = trackProgress(track, mastery).find((s) => !s.complete)
    if (next) {
      return {
        kind: 'track-stage',
        title: `Continue the track: ${next.title}`,
        reason: `This stage is at ${Math.round(next.mastery * 100)}% mastery with ${next.tested} of ${next.total} subtopics tested.`,
        to: `/track#${next.stageId}`,
      }
    }
  }
  const lastMock = attempts.filter((a) => a.mode === 'mock').reduce((max, a) => Math.max(max, a.answeredAt), 0)
  if (now - lastMock > 7 * DAY_MS) {
    return {
      kind: 'mock',
      title: 'Run a mock interview',
      reason: 'It has been more than a week since you last practised explaining answers aloud under time pressure.',
      to: '/interviews',
    }
  }
  return {
    kind: 'exam',
    title: 'Sit a timed exam',
    reason: 'Reviews are under control and the track is complete. A timed exam checks that the knowledge holds without feedback.',
    to: '/exam',
  }
}
