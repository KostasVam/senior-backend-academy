/**
 * A scheduling simulator for the review and new-material split (Part 9B, AI-033).
 *
 * It answers "how does each policy spend the days?", not "how much does a learner remember?":
 * answers are drawn with a fixed success rate per learner, so the numbers describe scheduling
 * behaviour (backlog, delays, new material introduced, unused time), not retention.
 *
 * The model, kept small so that its assumptions are visible:
 * - Concepts are introduced in an order that respects prerequisites. Introducing one takes the
 *   minutes of its first lesson (at least 10); a lesson can be spread over days.
 * - An introduced concept adds its questions (at most `itemsPerConcept`) to the review pool,
 *   each first answered on the day it is introduced and then scheduled by the app's own SRS
 *   (`applyReview`).
 * - A day's due reviews are a block of at most 30 at 1.5 minutes each, most overdue first, as
 *   in the daily plan; the time split is the planner's own `allocate`.
 * - There is no repair, project or rehearsal time: those keep their place before the split in
 *   the planner, so leaving them out shows the split itself.
 *
 * Pure and deterministic for a seed.
 */
import { DAY_MS, SRS } from '@/domain/constants'
import { allocate, type PlanMode } from '@/domain/plan/allocation'
import { applyReview, type ReviewState } from '@/domain/srs'

export interface SimConcept {
  id: string
  module: string
  prerequisites: readonly string[]
  /** Minutes of the concept's first lesson; 0 when it has none (then a 10-minute primer). */
  lessonMinutes: number
  questions: number
}

export type Policy = 'review-first' | '70/30' | '80/20' | '60/40' | 'adaptive'

export const POLICIES: readonly Policy[] = ['review-first', '70/30', '80/20', '60/40', 'adaptive']

export interface SimLearner {
  id: string
  /** The chance of a correct review answer. */
  success: number
  /** Study days in a week (1 to 7), spread evenly. */
  daysPerWeek: number
  /** Due items already waiting on day 0, from earlier study. */
  backlog: number
}

export const SIM_LEARNERS: readonly SimLearner[] = [
  { id: 'consistent', success: 0.85, daysPerWeek: 7, backlog: 0 },
  { id: 'casual', success: 0.75, daysPerWeek: 4, backlog: 0 },
  { id: 'returning-backlog', success: 0.8, daysPerWeek: 6, backlog: 150 },
  { id: 'struggling', success: 0.6, daysPerWeek: 5, backlog: 40 },
]

export interface SimResult {
  policy: Policy
  learner: string
  days: number
  minutes: number
  conceptsIntroduced: number
  /** Distinct foundation domains among the introduced concepts. */
  modulesReached: number
  reviewsDone: number
  backlogEnd: number
  backlogMax: number
  /** Days a review waited beyond its due day, at most, over reviews done and those still due. */
  maxReviewDelayDays: number
  /** Study days on which reviews were due and none were done. */
  reviewStarvedDays: number
  /** The longest run of study days without new material while new material was available. */
  longestNewGap: number
  budgetViolations: number
  unusedMinutes: number
  /** Reviews per introduced item. */
  repetition: number
}

const PER_REVIEW = 1.5
const MIN_REVIEWS = 5
const MIN_LESSON = 10
const REVIEW_CAP = SRS.dailyReviewCap

function shareOf(policy: Policy, dueMinutes: number, budget: number): { mode: PlanMode; share?: number } {
  switch (policy) {
    case 'review-first':
      return { mode: 'review-only' }
    case '80/20':
      return { mode: 'mixed', share: 0.8 }
    case '60/40':
      return { mode: 'mixed', share: 0.6 }
    case 'adaptive':
      // The review share rises with the backlog: 60% with none, up to 85% at three days' worth.
      return { mode: 'mixed', share: 0.6 + 0.25 * Math.min(1, dueMinutes / (3 * budget)) }
    default:
      return { mode: 'mixed', share: 0.7 }
  }
}

function maxActivities(budget: number): number {
  return budget <= 15 ? 1 : budget <= 30 ? 2 : budget <= 60 ? 3 : 4
}

function random(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Concepts in an order that respects prerequisites, keeping the given order otherwise. */
export function introductionOrder(concepts: readonly SimConcept[]): SimConcept[] {
  const ids = new Set(concepts.map((c) => c.id))
  const done = new Set<string>()
  const out: SimConcept[] = []
  let pending = [...concepts]
  while (pending.length) {
    const ready = pending.filter((c) => c.prerequisites.every((p) => done.has(p) || !ids.has(p)))
    const next = ready.length ? ready : [pending[0]!]
    for (const c of next) {
      out.push(c)
      done.add(c.id)
    }
    const placed = new Set(next.map((c) => c.id))
    pending = pending.filter((c) => !placed.has(c.id))
  }
  return out
}

export function simulate(options: {
  concepts: readonly SimConcept[]
  policy: Policy
  learner: SimLearner
  days: number
  minutes: number
  seed?: number
  itemsPerConcept?: number
  start?: number
}): SimResult {
  const { policy, learner, days, minutes } = options
  const next = random(options.seed ?? 1)
  const order = introductionOrder(options.concepts)
  const perConcept = options.itemsPerConcept ?? 4
  const start = options.start ?? Date.UTC(2027, 0, 4, 9)
  const states = new Map<string, ReviewState>()
  const result: SimResult = {
    policy,
    learner: learner.id,
    days,
    minutes,
    conceptsIntroduced: 0,
    modulesReached: 0,
    reviewsDone: 0,
    backlogEnd: 0,
    backlogMax: 0,
    maxReviewDelayDays: 0,
    reviewStarvedDays: 0,
    longestNewGap: 0,
    budgetViolations: 0,
    unusedMinutes: 0,
    repetition: 0,
  }
  // Earlier study: items already due on day 0.
  for (let i = 0; i < learner.backlog; i++) {
    const id = `old-${i}`
    const first = applyReview(undefined, id, 4, start - 40 * DAY_MS)
    states.set(id, { ...first, dueAt: start - (1 + (i % 10)) * DAY_MS })
  }
  const modules = new Set<string>()
  let conceptIndex = 0
  let lessonLeft = order[0] ? Math.max(MIN_LESSON, order[0].lessonMinutes) : 0
  let lastNewDay = -Infinity
  let gap = 0

  for (let day = 0; day < days; day++) {
    const now = start + day * DAY_MS
    const studies = Math.floor(((day + 1) * learner.daysPerWeek) / 7) > Math.floor((day * learner.daysPerWeek) / 7)
    const due = [...states.values()].filter((s) => s.dueAt <= now).sort((a, b) => a.dueAt - b.dueAt || a.itemId.localeCompare(b.itemId))
    result.backlogMax = Math.max(result.backlogMax, due.length)
    if (!studies) continue

    const block = Math.min(due.length, REVIEW_CAP)
    const reviewMinutes = block > 0 ? Math.max(MIN_REVIEWS, Math.round(block * PER_REVIEW)) : 0
    const hasNew = conceptIndex < order.length
    const smallest = hasNew ? Math.min(lessonLeft, MIN_LESSON) : undefined
    const { mode, share } = shareOf(policy, due.length * PER_REVIEW, minutes)
    const daysSinceNew = lastNewDay === -Infinity ? Infinity : day - lastNewDay
    const limit = maxActivities(minutes)
    const allocation =
      reviewMinutes > 0
        ? allocate({ available: minutes, reviewMinutes, newMinutes: smallest, minReviews: MIN_REVIEWS, slots: limit, mode, ...(share !== undefined ? { share } : {}), daysSinceNew })
        : { rule: 'unchanged' as const, share: share ?? 0.7 }

    // Mirror the planner's loop: activities in order, each shrunk to fit, at most `limit`.
    let left = minutes
    let activities = 0
    let reviewTime = 0
    let newTime = 0
    const placeReviews = () => {
      if (reviewMinutes === 0 || activities >= limit) return
      let m = Math.min(reviewMinutes, allocation.reviewCap ?? Infinity)
      if (m > left) m = left >= MIN_REVIEWS ? left : 0
      if (m < MIN_REVIEWS) return
      reviewTime = m
      left -= m
      activities++
    }
    const placeNew = () => {
      if (!hasNew || activities >= limit) return
      let m = lessonLeft
      if (m > left) m = left >= MIN_LESSON ? left : 0
      if (m <= 0 || m > left) return
      newTime = m
      left -= m
      activities++
    }
    if (allocation.newPlacement === 'first') {
      placeNew()
      placeReviews()
    } else {
      placeReviews()
      placeNew()
    }

    if (reviewTime + newTime > minutes) result.budgetViolations++
    result.unusedMinutes += minutes - reviewTime - newTime
    if (block > 0 && reviewTime === 0) result.reviewStarvedDays++

    // Reviews: the most overdue first.
    const count = Math.min(due.length, Math.floor(reviewTime / PER_REVIEW))
    for (const s of due.slice(0, count)) {
      result.maxReviewDelayDays = Math.max(result.maxReviewDelayDays, Math.floor((now - s.dueAt) / DAY_MS))
      states.set(s.itemId, applyReview(s, s.itemId, next() < learner.success ? 4 : 1, now))
      result.reviewsDone++
    }

    // New material: progress through the current lesson; a finished one introduces the concept.
    if (newTime > 0) {
      lastNewDay = day
      let time = newTime
      while (time > 0 && conceptIndex < order.length) {
        const used = Math.min(time, lessonLeft)
        lessonLeft -= used
        time -= used
        if (lessonLeft > 0) break
        const c = order[conceptIndex]!
        modules.add(c.module)
        result.conceptsIntroduced++
        for (let q = 0; q < Math.min(perConcept, c.questions); q++) {
          const id = `${c.id}#${q}`
          states.set(id, applyReview(undefined, id, next() < learner.success ? 4 : 1, now))
        }
        conceptIndex++
        lessonLeft = order[conceptIndex] ? Math.max(MIN_LESSON, order[conceptIndex]!.lessonMinutes) : 0
      }
      gap = 0
    } else if (hasNew) {
      gap++
      result.longestNewGap = Math.max(result.longestNewGap, gap)
    }
  }
  const end = start + days * DAY_MS
  const stillDue = [...states.values()].filter((s) => s.dueAt <= end)
  result.backlogEnd = stillDue.length
  for (const s of stillDue) result.maxReviewDelayDays = Math.max(result.maxReviewDelayDays, Math.floor((end - s.dueAt) / DAY_MS))
  result.modulesReached = modules.size
  const items = [...states.keys()].filter((k) => !k.startsWith('old-')).length
  result.repetition = items ? Math.round((result.reviewsDone / items) * 100) / 100 : 0
  return result
}

/** The real curriculum as simulator concepts: lower objective levels first, then curriculum order. */
export function simConcepts(content: {
  knowledge: readonly { id: string; domain: string; prerequisites: readonly string[]; objectives: readonly { level: number }[]; assessments: readonly { kind: string }[] }[]
  lessons: readonly { minutes: number; objectives: readonly { concept: string }[] }[]
}): SimConcept[] {
  const firstLesson = new Map<string, number>()
  for (const l of content.lessons) for (const o of l.objectives) if (!firstLesson.has(o.concept)) firstLesson.set(o.concept, l.minutes)
  return content.knowledge
    .map((c, i) => ({ c, i, level: Math.min(...c.objectives.map((o) => o.level)) }))
    .sort((a, b) => a.level - b.level || a.i - b.i)
    .map(({ c }) => ({
      id: c.id,
      module: c.domain,
      prerequisites: c.prerequisites,
      lessonMinutes: firstLesson.get(c.id) ?? 0,
      questions: c.assessments.filter((a) => a.kind === 'question').length,
    }))
}
