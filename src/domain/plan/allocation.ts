/**
 * How a day's minutes are shared between due reviews and new material (Part 9B, AI-033).
 *
 * Before Part 9B, due reviews were one block of up to 30 items at 1.5 minutes each, placed
 * before any new material, so a day of 45 minutes or less with a backlog held reviews only, for
 * as long as the backlog lasted. Part 9B keeps reviews first and caps their share of the time:
 *
 * - **Mixed** (the default): about `REVIEW_SHARE` (70%) of the time left after repair goes to
 *   reviews, and the rest to one piece of new material.
 * - **Reviews only**: the Part 9A behaviour, unchanged.
 * - **New material first**: the shares are swapped (about 30% reviews).
 *
 * The split is by minutes, not by count. It applies only when reviews would take more than their
 * share and there is new material to study; otherwise nothing changes: no filler is added and no
 * time is held back for material that does not exist.
 *
 * On a day too short for the smaller share to hold the smallest piece of new material (a lesson
 * can be started with 10 minutes), or one that holds a single activity (15 minutes or less), new
 * material comes every few days instead, so that over a week it gets about its share: a "deficit"
 * rule that reads when new material was last studied.
 *
 * Pure: the daily planner and the simulator (`simulate.ts`) use the same function.
 */
import { DAY_MS } from '@/domain/constants'

export type PlanMode = 'mixed' | 'review-only' | 'new-focus'

export const PLAN_MODES: readonly PlanMode[] = ['mixed', 'review-only', 'new-focus']

export const PLAN_MODE_LABEL: Record<PlanMode, string> = {
  mixed: 'Reviews and new material',
  'review-only': 'Reviews only',
  'new-focus': 'New material first',
}

/** The share of the time for due reviews when they would take more (mixed mode). */
export const REVIEW_SHARE = 0.7

/** How far below its share the review time may fall so that a whole piece of new material fits. */
export const REVIEW_SHARE_TOLERANCE = 0.1

export interface AllocationInput {
  /** Minutes left after repair and other work that always comes first. */
  available: number
  /** Minutes the due reviews would take, uncapped. */
  reviewMinutes: number
  /** The smallest start of the new material that would be chosen; undefined when there is none. */
  newMinutes: number | undefined
  /** The smallest review block worth doing. */
  minReviews: number
  /** How many more activities the day can hold (the planner limits activities by day length). */
  slots: number
  mode: PlanMode
  /** Defaults to `REVIEW_SHARE`. */
  share?: number
  /** Whole days since new material was last studied; Infinity when never. */
  daysSinceNew: number
}

export type AllocationRule =
  /** Nothing to share: reviews fit their share, or there is no new material, or reviews only. */
  | 'unchanged'
  /** Reviews capped at their share; new material gets the rest. */
  | 'share'
  /** A short day on which new material is due under the deficit rule. */
  | 'deficit-new-day'
  /** A short day on which reviews keep the whole time; new material comes in a few days. */
  | 'deficit-review-day'
  /** The day is shorter than the smallest piece of new material. */
  | 'no-room'

export interface Allocation {
  rule: AllocationRule
  /** The cap on review minutes; undefined when reviews are not capped. */
  reviewCap?: number
  /** New material is placed, and where: after the reviews, or first (a deficit day). */
  newPlacement?: 'after-reviews' | 'first'
  /** The share used, after the mode. */
  share: number
  /** On short days: new material every this many days. */
  everyDays?: number
}

export function shareFor(mode: PlanMode, share = REVIEW_SHARE): number {
  return mode === 'new-focus' ? 1 - share : share
}

export function allocate(input: AllocationInput): Allocation {
  const share = shareFor(input.mode, input.share)
  const { available, reviewMinutes, newMinutes, slots } = input
  if (input.mode === 'review-only' || newMinutes === undefined || available <= 0 || slots <= 0) return { rule: 'unchanged', share }
  // Reviews within their share, and new material fits after them: nothing to share.
  if (reviewMinutes <= share * available && slots >= 2 && reviewMinutes + newMinutes <= available) return { rule: 'unchanged', share }
  if (newMinutes > available) return { rule: 'no-room', share }
  if (slots >= 2) {
    // The epsilon keeps 0.3 × 60 at 18: (1 - 0.7) is a little above 0.3 in floating point.
    const reserve = Math.max(Math.ceil((1 - share) * available - 1e-9), newMinutes)
    const reviewCap = available - reserve
    // A normal day: reviews keep about their share, and at least the smallest review block.
    if (reviewCap >= (share - REVIEW_SHARE_TOLERANCE) * available && reviewCap >= input.minReviews)
      return { rule: 'share', share, reviewCap, newPlacement: 'after-reviews' }
  }
  // A short day: new material every few days, so that over the days it gets about its share.
  const perDay = (1 - share) * available
  const everyDays = Math.max(1, Math.ceil(newMinutes / perDay))
  if (input.daysSinceNew >= everyDays)
    return { rule: 'deficit-new-day', share, reviewCap: available - newMinutes, newPlacement: 'first', everyDays }
  return { rule: 'deficit-review-day', share, everyDays }
}

/** Events that show new material was studied: a lesson begun, continued or finished. */
const NEW_MATERIAL_EVENTS = new Set(['lesson-started', 'segment-completed', 'lesson-completed'])

/**
 * Study days between the last study of new material before `dayStart` and `dayStart` (1: the day
 * before). New material is a lesson begun, continued or finished; a new-material activity of the
 * plan marked done; a Test Out; or, outside a diagnostic, the first answer on a concept not answered
 * before (a primer or a concept page leads to such answers). Part 9B review: lessons alone missed
 * Test Outs, primers and lessons continued over several days; and practice on concepts already
 * studied is not new material.
 *
 * `conceptsOf` maps a question to its concepts. Without it, the first answer to each question
 * counts instead.
 */
export function daysSinceNewMaterial(
  events: readonly { type: string; at: number; activity?: string | undefined }[],
  dayStart: number,
  attempts: readonly { itemId: string; answeredAt: number; mode: string }[] = [],
  conceptsOf?: (itemId: string) => readonly string[] | undefined,
): number {
  let last = -Infinity
  for (const e of events) {
    if (e.at >= dayStart) continue
    const isNew =
      NEW_MATERIAL_EVENTS.has(e.type) || (e.type === 'plan-activity-completed' && e.activity?.startsWith('new:') === true)
    if (isNew && e.at > last) last = e.at
  }
  // The first answer on each concept (or question), found without sorting the history.
  const firstOf = new Map<string, { answeredAt: number; mode: string }>()
  const note = (key: string, a: { answeredAt: number; mode: string }) => {
    const known = firstOf.get(key)
    if (!known || a.answeredAt < known.answeredAt) firstOf.set(key, a)
  }
  for (const a of attempts) {
    if (a.answeredAt >= dayStart) continue
    if (a.mode === 'test-out' && a.answeredAt > last) last = a.answeredAt
    if (conceptsOf) for (const c of conceptsOf(a.itemId) ?? []) note(c, a)
    else note(a.itemId, a)
  }
  for (const a of firstOf.values()) if (a.mode !== 'diagnostic' && a.answeredAt > last) last = a.answeredAt
  if (last === -Infinity) return Infinity
  return studyDaysBefore(last, dayStart)
}

/**
 * The number of study days from the one holding `at` to the one starting at `dayStart`: 1 for the
 * day before. Each earlier day starts at the same local clock time as `dayStart`, so days of 23 or
 * 25 hours (daylight saving) count as one day each.
 */
function studyDaysBefore(at: number, dayStart: number): number {
  const start = new Date(dayStart)
  for (let k = 1; k <= 400; k++) {
    const earlier = new Date(start)
    earlier.setDate(start.getDate() - k)
    if (at >= earlier.getTime()) return k
  }
  return Math.floor((dayStart - at) / DAY_MS) + 1
}

/** The plan note that explains the split, or undefined when nothing was shared. */
export function allocationNote(a: Allocation, available: number, due: number, reviewMinutes: number): string | undefined {
  const pct = Math.round(a.share * 100)
  switch (a.rule) {
    case 'share':
      return `${a.reviewCap} of ${available} minutes go to reviews (about ${pct}%; ${due} due would take about ${reviewMinutes}), and the rest to new material, so that new material is not crowded out. The reviews left wait for the next days.`
    case 'deficit-new-day':
      return `On a ${available}-minute day the smaller share cannot hold new material every day, so it comes about every ${a.everyDays} days; today is one of them. Due reviews take the rest of the time.`
    case 'deficit-review-day':
      return `On a ${available}-minute day new material comes about every ${a.everyDays} days, so that reviews keep about ${pct}% of the time over the days. Today is a review day.`
    case 'no-room':
      return `The smallest piece of new material does not fit in ${available} minutes, so the day holds reviews. More minutes would make room for new material.`
    default:
      return undefined
  }
}
