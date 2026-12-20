/**
 * The daily learning plan: a short list of activities that fits the minutes the learner has,
 * chosen from the same signals as everything else (due reviews, concept states and their
 * suggested actions, subtopic mastery, the interview date). Nothing is stored except the
 * learner's own actions on the plan (skip, replace, postpone, mark done), which are learning
 * events.
 *
 * The plan for a day is computed from the state at the start of that day, so it does not
 * reshuffle while the learner works through it. Rules (docs/ALGORITHMS.md section 16):
 *
 *  1. Candidates, one per concept (plus an unseen transfer question on a demonstrated one), and
 *     one per lesson when several concepts point to the same lesson:
 *     - repair: a concept whose latest answer was a confident mistake, or repeated failures;
 *     - reviews: items due for spaced review, in one block;
 *     - delayed-check: a demonstrated concept due a check after a delay, or needing review;
 *     - practice: an objective not yet shown, or evidence that only recognised an option;
 *     - new-concept: a concept with no evidence, through its lesson (or Test Out, or primer);
 *     - foundations: a prerequisite with no correct answer, under a concept answered wrongly;
 *       or, with foundations included, a level 1 concept, through a Test Out first (a goal
 *       about foundations plans level 1 concepts as new material instead);
 *     - transfer: an unseen transfer question on a demonstrated concept;
 *     - module-practice: the weakest subtopic of the goal's modules;
 *     - rehearsal: a mock interview, when an interview is near or rehearsal is preferred.
 *  2. Order: postponed work first, then repair, then reviews, then the rest in an order set by
 *     the theory/practice balance, with preferred kinds first. Within a kind: more relevant to
 *     the goal first, then lower level.
 *  3. Interview horizon: the day before, no new material and only essential or expected
 *     concepts, rehearsal right after repair; within three days, new material only if
 *     essential; within seven days, only essential or expected concepts.
 *  3a. Project block (optional, P6.12): one next step on one project, at the length the learner
 *     chose, after repair and due reviews and before everything else. It gets its own place
 *     beyond the activity limit; when it does not fit, the plan says so and lists it as optional.
 *  4. Packing: at most 1 activity up to 15 minutes, 2 up to 30, 3 up to 60, 4 beyond, so a
 *     short session stays coherent. An activity is planned only if it fits what is left;
 *     reviews shrink to fit (at least 5 minutes), and a lesson can take what is left (at least
 *     10 minutes) because its progress is kept. What does not fit is offered as optional.
 */
import { moduleDef, subtopicDef } from '@/content/curriculum'
import type { MetaIndex } from '@/content/repository'
import type { Concept } from '@/domain/content/knowledge'
import {
  conceptRelevance,
  goalModules,
  inGoalScope,
  RELEVANCE_RANK,
  ROLE_MAX_LEVEL,
  roleScore,
  TARGET_ROLE_LABEL,
  type Goal,
} from '@/domain/content/goal'
import type { LessonMeta, QuestionMeta } from '@/content/meta'
import { MODULE_IDS, type ModuleId } from '@/domain/content/schema'
import type { ConceptEvidence } from '@/domain/concepts/evidence'
import { conceptActions, type ConceptAction, type ConceptActionTarget } from '@/domain/concepts/next'
import { conceptState, shownStatus } from '@/domain/concepts/states'
import type { MasteryReport } from '@/domain/mastery'
import { allocate, allocationNote, daysSinceNewMaterial, shareFor, type Allocation, type AllocationRule, type PlanMode } from '@/domain/plan/allocation'
import { deriveShared } from '@/domain/replay'
import { isDue } from '@/domain/srs'
import type { Attempt, LearningEvent, PlanActivityKind, PlanSettings, ProjectWorkspace } from '@/domain/types'
import { projectBlock, type ProjectBlock, type ProjectStep } from '@/domain/projects/plan'
import type { AdoptedActivity, AdoptedStudyPlan } from '@/domain/studyPlan/adopt'
import { planDay, targetExists, type PlanDay } from '@/domain/studyPlan/progress'

export type PlanTarget =
  | ConceptActionTarget
  | { kind: 'reviews'; count: number }
  | { kind: 'module'; module: ModuleId; subtopic?: string; count: number }
  | { kind: 'mock' }
  | { kind: 'project'; projectId: string; step: ProjectStep; route: string }
  /** A resource started through its own page: from an adopted study plan only (Part 8.3). */
  | { kind: 'resource'; ref: { kind: 'exercise' | 'design' | 'incident' | 'visualizer' | 'project'; id: string } }
  /* A project stage from a study plan is a 'project' resource, id `<project>/<stage>`. */

export interface PlanActivity {
  /** Stable for the same target, so actions on it can be recorded and matched later. */
  key: string
  kind: PlanActivityKind
  title: string
  reason: string
  minutes: number
  target: PlanTarget
  /** Postponed from an earlier day. */
  carried?: boolean
  conceptId?: string
  /** Set on activities that come from the adopted study plan; absent on the planner's own. */
  source?: 'study-plan'
}

export interface DailyPlan {
  budget: number
  activities: PlanActivity[]
  /** Activities that did not fit. None of them is required. */
  extra: PlanActivity[]
  /** Days until the interview, when there is one. */
  horizonDays?: number
  notes: string[]
  /** How due reviews and new material shared the time (Part 9B, AI-033); absent without due reviews. */
  schedule?: { mode: PlanMode; share: number; rule: AllocationRule; reviewCap?: number }
}

export const PLAN_KIND_LABEL: Record<PlanActivityKind, string> = {
  reviews: 'Due reviews',
  repair: 'Repair a misconception',
  'delayed-check': 'Delayed check',
  practice: 'Independent practice',
  'new-concept': 'New concept',
  foundations: 'Foundations refresh',
  transfer: 'Transfer',
  'module-practice': 'Topic practice',
  rehearsal: 'Interview rehearsal',
  project: 'Project work',
  'study-plan': 'From your study plan',
}

/** Time estimates in minutes. Rough, and shown as such. */
export const MINUTES = {
  perReview: 1.5,
  perQuestion: 3,
  testOut: 8,
  repair: 10,
  primer: 10,
  prerequisite: 8,
  modulePractice: 12,
  mock: 30,
  minReviews: 5,
  minLesson: 10,
} as const

export const MAX_EXTRA = 3

export function maxActivities(budget: number): number {
  return budget <= 15 ? 1 : budget <= 30 ? 2 : budget <= 60 ? 3 : 4
}

export interface PlanInput {
  settings: PlanSettings
  goal: Goal | undefined
  /** The interview, as a timestamp, from the settings. */
  interviewAt?: number
  concepts: readonly Concept[]
  conceptsById: ReadonlyMap<string, Concept>
  questions: ReadonlyMap<string, QuestionMeta>
  lessons: readonly LessonMeta[]
  /** Evidence as of the start of the day. */
  evidence: ReadonlyMap<string, ConceptEvidence>
  /** Attempts before the start of the day. */
  attempts: readonly Attempt[]
  /** All learning events; plan actions of today and earlier days are read from them. */
  events: readonly LearningEvent[]
  /** Reviews due at the start of the day. */
  dueReviews: number
  dailyReviewCap: number
  mastery: MasteryReport
  dayStart: number
  /** The project block's next step and length, when the learner enabled one. */
  project?: ProjectBlock & { minutes: number }
  /** The learner chose a project block, but that project is marked finished. */
  projectFinished?: boolean
  /** The adopted study plan and where it stands today (Part 8.3); absent without one. */
  studyPlan?: { plan: AdoptedStudyPlan; day: PlanDay }
  /** Code Lab exercises that exist, with their minutes (Part 9B, AI-047). */
  exerciseMinutes?: ReadonlyMap<string, number>
  /** The review share in mixed mode (Part 9B, AI-033); defaults to `REVIEW_SHARE`. For the simulator. */
  reviewShare?: number
}

const DAY = 24 * 3_600_000
const FLEX_ORDER: Record<PlanSettings['balance'], PlanActivityKind[]> = {
  balanced: ['delayed-check', 'practice', 'new-concept', 'foundations', 'transfer', 'module-practice', 'rehearsal'],
  theory: ['new-concept', 'foundations', 'delayed-check', 'practice', 'transfer', 'module-practice', 'rehearsal'],
  practice: ['practice', 'delayed-check', 'module-practice', 'transfer', 'new-concept', 'foundations', 'rehearsal'],
}

export function targetKey(target: PlanTarget): string {
  switch (target.kind) {
    case 'reviews':
      return 'reviews'
    case 'mock':
      return 'mock'
    case 'module':
      return `module:${target.module}${target.subtopic ? `/${target.subtopic}` : ''}`
    case 'lesson':
      return `lesson:${target.lessonId}`
    case 'primer':
      return `primer:${target.id}`
    case 'test-out':
      return `test-out:${[...target.conceptIds].sort().join('+')}`
    case 'practice':
      return `practice:${[...target.itemIds].sort().join('+')}`
    case 'concept':
      return `concept:${target.conceptId}`
    case 'exercise':
      // The same key as an exercise from a study plan, so that the two are one activity.
      return `resource:exercise:${target.id}`
    case 'project':
      return `project:${target.projectId}`
    case 'resource':
      return target.ref.kind === 'project' ? `project:${target.ref.id}` : `resource:${target.ref.kind}:${target.ref.id}`
  }
}

/** Days from the start of today until the interview, at least 1, or undefined without one. */
export function horizonOf(
  goal: Goal | undefined,
  interviewAt: number | undefined,
  dayStart: number,
): number | undefined {
  if (goal?.horizonDays) return goal.horizonDays
  if (goal?.kind !== 'interview' || interviewAt === undefined || !Number.isFinite(interviewAt)) return undefined
  return Math.max(1, Math.ceil((interviewAt - dayStart) / DAY))
}

/** A planned activity before packing (exported for tests). */
export interface Candidate extends PlanActivity {
  rank: number
  level: number
  /** A lesson can be started with less than its full time. */
  splittable?: boolean
  /** Reviews shrink to fit. */
  divisible?: boolean
  /** The tier of a study-plan activity: within the day's share, or one ahead of it. */
  planTier?: number
  /** Listed only in case there is time (a study-plan activity the day before the interview). */
  extraOnly?: boolean
  /** How strongly new material matches the target role (Part 9B, AI-025); orders it within its kind. */
  roleScore?: number
  /** A study-plan activity's purpose: only `learn` is new material for the split (Part 9B review). */
  planPurpose?: AdoptedActivity['purpose']
}

const exerciseMinuteCache = new WeakMap<object, ReadonlyMap<string, number>>()
function exerciseMinutes(exercises: readonly { id: string; estimatedMinutes: number }[]): ReadonlyMap<string, number> {
  let hit = exerciseMinuteCache.get(exercises)
  if (!hit) exerciseMinuteCache.set(exercises, (hit = new Map(exercises.map((e) => [e.id, e.estimatedMinutes]))))
  return hit
}

export function buildDailyPlan(input: PlanInput): DailyPlan {
  const { settings, goal, dayStart } = input
  const budget = settings.minutes
  const horizon = horizonOf(goal, input.interviewAt, dayStart)
  const candidates = collectCandidates(input, horizon)
  if (input.project) {
    const p = input.project
    const target: PlanTarget = { kind: 'project', projectId: p.projectId, step: p.step, route: p.route }
    candidates.push({ key: targetKey(target), kind: 'project', title: p.title, reason: p.reason, minutes: p.minutes, target, rank: 0, level: 0 })
  }
  if (input.studyPlan) candidates.push(...studyPlanCandidates(input.studyPlan.day, horizon))

  // Plan actions recorded today, and work postponed on earlier days.
  const today = input.events.filter((e) => e.at >= dayStart && e.at < dayStart + DAY && e.activity)
  const replaced = new Set(today.filter((e) => e.type === 'plan-activity-replaced').map((e) => e.activity!))
  const postponedEarlier = new Set(
    input.events
      .filter(
        (e) => e.type === 'plan-activity-postponed' && e.at < dayStart && e.at >= dayStart - 14 * DAY && e.activity,
      )
      .map((e) => e.activity!),
  )

  const sorted = orderCandidates(
    candidates
      .filter((c) => !replaced.has(c.key))
      .map((c) => (postponedEarlier.has(c.key) ? { ...c, carried: true } : c)),
    settings,
    horizon,
  )
  const limit = maxActivities(budget) + (input.project ? 1 : 0)

  // Part 9B (AI-033): the time between due reviews and new material.
  const split = splitTime(sorted, input, horizon, limit)
  const ordered = split.ordered

  const activities: PlanActivity[] = []
  const extra: PlanActivity[] = []
  let left = budget
  const concepts = new Set<string>()
  const keys = new Set<string>()
  for (const c of ordered) {
    if ((c.conceptId && concepts.has(c.conceptId)) || keys.has(c.key)) continue
    keys.add(c.key)
    let minutes = c.minutes
    const capped = c.kind === 'reviews' && split.reviewCap !== undefined
    if (capped) minutes = Math.min(minutes, split.reviewCap!)
    if (split.movedCap?.key === c.key && split.movedCap.minutes >= MINUTES.minLesson) minutes = Math.min(minutes, split.movedCap.minutes)
    if (activities.length < limit && !c.extraOnly && !(capped && minutes < MINUTES.minReviews)) {
      if (minutes > left && c.divisible && left >= MINUTES.minReviews) minutes = left
      if (minutes > left && c.splittable && left >= MINUTES.minLesson) minutes = left
      if (minutes <= left) {
        activities.push(finish(c, minutes))
        left -= minutes
        if (c.conceptId) concepts.add(c.conceptId)
        continue
      }
    }
    if (extra.length < MAX_EXTRA) {
      extra.push(finish(c, c.minutes))
      if (c.conceptId) concepts.add(c.conceptId)
    }
  }

  const notes: string[] = []
  const planned = activities.reduce((s, a) => s + a.minutes, 0)
  notes.push(
    activities.length
      ? `About ${planned} of your ${budget} minutes are planned. Times are rough estimates.`
      : 'Nothing fits or nothing is waiting right now. That is fine: there is no catching up to do.',
  )
  if (horizon !== undefined) {
    notes.push(
      horizon <= 1
        ? 'The interview is close: no new material, only repair, review and rehearsal.'
        : horizon <= 3
          ? `About ${horizon} days to the interview: new material only where it is essential.`
          : horizon <= 7
            ? `About ${horizon} days to the interview: essential and expected topics only.`
            : `About ${horizon} days to the interview.`,
    )
  }
  if (split.note) notes.push(split.note)
  notes.push(
    `At ${budget} minutes on ${settings.daysPerWeek} ${settings.daysPerWeek === 1 ? 'day' : 'days'} a week, that is about ${Math.round((budget * settings.daysPerWeek) / 6) / 10} hours a week.`,
  )
  if (input.project && extra.some((a) => a.kind === 'project'))
    notes.push(
      `Your ${input.project.minutes}-minute project block did not fit after repair and due reviews, which keep their place. It is listed below; a shorter block, or more minutes, would make room.`,
    )
  if (input.project && horizon !== undefined && horizon <= 3)
    notes.push('The interview is close, so the project block comes after repair, reviews and rehearsal.')
  if (input.projectFinished) notes.push('The project chosen for your project block is marked finished. Choose another one in the plan settings, or turn the block off.')
  if (input.studyPlan) notes.push(...studyPlanNotes(input.studyPlan, horizon))
  if (extra.length) notes.push('More is listed below in case you have time. None of it is required.')
  const schedule = split.allocation
    ? {
        mode: settings.mode ?? 'mixed',
        share: split.allocation.share,
        rule: split.allocation.rule,
        ...(split.reviewCap !== undefined ? { reviewCap: split.reviewCap } : {}),
      }
    : undefined
  return { budget, activities, extra, ...(horizon !== undefined ? { horizonDays: horizon } : {}), notes, ...(schedule ? { schedule } : {}) }
}

function finish(c: Candidate, minutes: number): PlanActivity {
  const out: PlanActivity = { key: c.key, kind: c.kind, title: c.title, reason: c.reason, minutes, target: c.target }
  if (c.carried) out.carried = true
  if (c.conceptId) out.conceptId = c.conceptId
  if (c.planTier !== undefined) out.source = 'study-plan'
  if (c.target.kind === 'reviews' && minutes < c.minutes) {
    const count = Math.max(1, Math.floor(minutes / MINUTES.perReview))
    out.target = { kind: 'reviews', count }
    out.title = `Review ${count} due ${count === 1 ? 'item' : 'items'}`
  }
  if (c.splittable && minutes < c.minutes)
    out.reason = `${c.reason} This is part of a ${c.minutes}-minute lesson; your place is kept.`
  return out
}

function tierOf(c: Candidate, horizon: number | undefined): number {
  if (c.carried) return 0
  if (c.planTier !== undefined) return c.planTier
  if (c.kind === 'repair') return 1
  if (c.kind === 'rehearsal' && horizon !== undefined && horizon <= 1) return 2
  if (c.kind === 'reviews') return 3
  // Urgent interview preparation keeps its place: close to the interview the block comes after rehearsal.
  if (c.kind === 'project') return horizon !== undefined && horizon <= 3 ? 4.5 : 3.5
  if (c.kind === 'rehearsal' && horizon !== undefined && horizon <= 3) return 4
  return 5
}

/** New material for the split: a new concept, or a foundation refresh of an unstudied concept. */
function isNewMaterial(c: Candidate): boolean {
  return c.kind === 'new-concept' || (c.kind === 'foundations' && c.key.startsWith('new:'))
}

interface Split {
  ordered: Candidate[]
  reviewCap?: number
  /** New material (moved to today, or placed by the split), split to leave the rest of the day its minutes. */
  movedCap?: { key: string; minutes: number }
  note?: string
  allocation?: Allocation
}

/** The tier of flexible work (new material, practice, refreshers): everything below it is placed first. */
const FLEX_TIER = 5

/**
 * Shares the time between due reviews and new material (Part 9B, AI-033; `allocation.ts`).
 * Work with a fixed place keeps it, and its minutes are set aside before the split: work that comes
 * before the reviews (moved work, repair, rehearsal the day before the interview) and work that
 * comes after them (the project block, rehearsal close to the interview). The time left is shared.
 * The new material that gets the share is the adopted study plan's next activity when there is
 * one (the learner chose it), otherwise the planner's own; it goes after that fixed work.
 */
function splitTime(sorted: Candidate[], input: PlanInput, horizon: number | undefined, limit: number): Split {
  const reviews = sorted.find((c) => c.kind === 'reviews')
  if (!reviews) return { ordered: sorted }
  const budget = input.settings.minutes
  const mode = input.settings.mode ?? 'mixed'
  // The reviews' own tier: moved from yesterday they come first, but repair still comes before them.
  const reviewTier = tierOf({ ...reviews, carried: false }, horizon)
  const fromPlan = (c: Candidate) => c.planTier !== undefined
  // New material moved from an earlier day keeps its first place and is today's new material: the
  // split still caps the reviews for it, but places nothing more (Part 9B review).
  const moved = sorted.find((c) => c.carried && isNewMaterial(c))
  const fixed = sorted.filter((c) => c !== reviews && c !== moved && !fromPlan(c) && tierOf(c, horizon) < FLEX_TIER)
  // Slots as the packing fills them: work before the reviews, then the reviews, then the rest.
  const before = fixed.filter((c) => tierOf(c, horizon) < reviewTier).slice(0, limit - (moved ? 1 : 0))
  const beforeMinutes = before.reduce((sum, c) => sum + c.minutes, 0)
  // Work after the reviews (the project block, rehearsal close to the interview) has its minutes set
  // aside only when the smallest review block still fits beside it: reviews keep priority over it,
  // as before Part 9B (Part 9B review: setting aside what does not fit let reviews take it anyway).
  const after: Candidate[] = []
  let room = budget - beforeMinutes - (moved?.minutes ?? 0)
  for (const c of fixed.filter((x) => tierOf(x, horizon) > reviewTier)) {
    if (after.length >= Math.max(0, limit - before.length - (moved ? 1 : 0) - 1)) break
    if (room - c.minutes < MINUTES.minReviews) continue
    after.push(c)
    room -= c.minutes
  }
  const kept = [...before, ...after]
  // The time shared between reviews and new material (moved new material included).
  const available = Math.max(0, budget - beforeMinutes - after.reduce((sum, c) => sum + c.minutes, 0))
  // The new material that gets the share: what was moved to today; else the study plan's next
  // activity when it teaches something new (the learner chose it); else the planner's own.
  const fresh =
    moved ??
    sorted.find((c) => c.planTier === STUDY_PLAN_TIER && c.planPurpose === 'learn') ??
    sorted.find((c) => isNewMaterial(c) && tierOf(c, horizon) >= FLEX_TIER)
  const smallest = fresh ? (fresh.splittable ? Math.min(fresh.minutes, MINUTES.minLesson) : fresh.minutes) : undefined
  const allocation = allocate({
    available,
    reviewMinutes: reviews.minutes,
    newMinutes: smallest,
    minReviews: MINUTES.minReviews,
    slots: limit - kept.length,
    mode,
    ...(input.reviewShare !== undefined ? { share: input.reviewShare } : {}),
    // Reviews the learner moved here from yesterday make a short day a review day; new material
    // moved here makes it a new-material day (Part 9B review).
    daysSinceNew: moved
      ? Infinity
      : movedFromYesterday(input, reviews.key)
        ? 0
        : daysSinceNewMaterial(input.events, input.dayStart, input.attempts, conceptsOfItems(input.concepts)),
  })
  const due = reviews.target.kind === 'reviews' ? reviews.target.count : 0
  const modeNote =
    mode === 'review-only' && fresh && reviews.minutes > shareFor('mixed') * available
      ? 'Reviews only: due reviews take the time they need, and new material waits. Choose "Reviews and new material" to keep time for both.'
      : undefined
  const note = allocationNote(allocation, available, due, reviews.minutes) ?? modeNote
  // With work set aside after the reviews, reviews never take its minutes, whatever the rule.
  const reviewCap = allocation.reviewCap ?? (after.length ? available : undefined)
  const capped = reviewCap !== undefined ? { reviewCap } : {}
  if (moved) {
    // The moved piece keeps its first place, and, when it can be split, the reviews keep their share.
    const newCap = reviewCap !== undefined && moved.splittable ? { movedCap: { key: moved.key, minutes: available - reviewCap } } : {}
    return { ordered: sorted, ...capped, ...newCap, ...(note ? { note } : {}), allocation }
  }
  if (!fresh || !allocation.newPlacement) return { ordered: sorted, ...capped, ...(note ? { note } : {}), allocation }
  const placed: Candidate = {
    ...fresh,
    reason:
      allocation.newPlacement === 'first'
        ? `${fresh.reason} On short days new material comes every few days; today is one of them.`
        : `${fresh.reason} It keeps a place next to the reviews, so that new material is not crowded out.`,
  }
  const rest = sorted.filter((c) => c !== fresh)
  // After the reviews and the fixed work that follows them; on a new-material day, before the reviews.
  const firstFlex = rest.findIndex((c) => fromPlan(c) || tierOf(c, horizon) >= FLEX_TIER)
  const at = allocation.newPlacement === 'first' ? rest.indexOf(reviews) : firstFlex === -1 ? rest.length : firstFlex
  // Placed first on a short day, a lesson takes its share and leaves the set-aside work its minutes.
  const newCap = reviewCap !== undefined && fresh.splittable ? { movedCap: { key: fresh.key, minutes: available - reviewCap } } : {}
  return {
    ordered: [...rest.slice(0, at), placed, ...rest.slice(at)],
    ...capped,
    ...newCap,
    ...(note ? { note } : {}),
    allocation,
  }
}

/** True when the activity was postponed on the study day before `dayStart` (not earlier). */
function movedFromYesterday(input: PlanInput, key: string): boolean {
  const yesterday = new Date(input.dayStart)
  yesterday.setDate(yesterday.getDate() - 1)
  const from = yesterday.getTime()
  return input.events.some((e) => e.type === 'plan-activity-postponed' && e.activity === key && e.at >= from && e.at < input.dayStart)
}

const conceptIndex = new WeakMap<readonly Concept[], ReadonlyMap<string, readonly string[]>>()
/** The concepts each question gives evidence for, from the concepts' assessment mappings. */
function conceptsOfItems(concepts: readonly Concept[]): (itemId: string) => readonly string[] | undefined {
  let index = conceptIndex.get(concepts)
  if (!index) {
    const map = new Map<string, string[]>()
    for (const c of concepts) for (const m of c.assessments) map.set(m.id, [...(map.get(m.id) ?? []), c.id])
    conceptIndex.set(concepts, (index = map))
  }
  return (id) => index.get(id)
}

/** The order the planner tries candidates in (exported for tests). */
export function orderCandidates(list: Candidate[], settings: PlanSettings, horizon: number | undefined): Candidate[] {
  const flex = FLEX_ORDER[settings.balance]
  const preferred = new Set(settings.preferred)
  const tier = (c: Candidate): number => tierOf(c, horizon)
  const flexIndex = (c: Candidate) => (preferred.has(c.kind) ? -1 : 0) * 100 + flex.indexOf(c.kind)
  const sorted = [...list].sort(
    (a, b) =>
      tier(a) - tier(b) ||
      (tier(a) === 5 ? flexIndex(a) - flexIndex(b) : 0) ||
      a.rank - b.rank ||
      a.level - b.level ||
      a.key.localeCompare(b.key),
  )
  // The target role reorders new material among the places new material already has, and nothing
  // else: repair, reviews, prerequisite gaps and practice keep exactly their places (AI-025; Part 9B
  // review: a shared comparison let a weighted new concept pass an essential prerequisite gap).
  if (!sorted.some((c) => isNewMaterial(c) && c.roleScore)) return sorted
  const fresh = sorted.flatMap((c, i) => (isNewMaterial(c) ? [{ c, i }] : []))
  const reordered = [...fresh].sort(
    (a, b) =>
      tier(a.c) - tier(b.c) ||
      (tier(a.c) === 5 ? flexIndex(a.c) - flexIndex(b.c) : 0) ||
      a.c.rank - (a.c.roleScore ?? 0) - (b.c.rank - (b.c.roleScore ?? 0)) ||
      a.c.level - b.c.level ||
      a.i - b.i,
  )
  fresh.forEach(({ i }, k) => (sorted[i] = reordered[k]!.c))
  return sorted
}

function collectCandidates(input: PlanInput, horizon: number | undefined): Candidate[] {
  const { settings, goal, dayStart } = input
  const out: Candidate[] = []
  const priorities = settings.priorities as ModuleId[]
  const maxLevel = Math.min(goal?.scope.maxLevel ?? 4, ROLE_MAX_LEVEL[settings.targetRole ?? 'senior'])
  const interviewSoon = horizon !== undefined && horizon <= 7
  const ctx = {
    concepts: input.conceptsById,
    evidence: input.evidence,
    lessons: input.lessons,
    questionIds: new Set(input.questions.keys()),
    ...(input.exerciseMinutes ? { exerciseIds: new Set(input.exerciseMinutes.keys()) } : {}),
    attempts: input.attempts,
    events: input.events.filter((e) => e.at < dayStart),
    now: dayStart,
  }

  // Reviews: one block, capped like the weakness trainer.
  const reviews = Math.min(input.dueReviews, input.dailyReviewCap)
  if (reviews > 0) {
    out.push({
      key: 'reviews',
      kind: 'reviews',
      title: `Review ${reviews} due ${reviews === 1 ? 'item' : 'items'}`,
      reason: 'Spaced reviews are scheduled for when an answer is about to be forgotten.',
      minutes: Math.max(MINUTES.minReviews, Math.round(reviews * MINUTES.perReview)),
      target: { kind: 'reviews', count: reviews },
      rank: 0,
      level: 0,
      divisible: true,
    })
  }

  for (const concept of input.concepts) {
    if (!inGoalScope(concept, goal, input.questions, priorities)) continue
    const relevance = conceptRelevance(concept, goal)
    const rank = RELEVANCE_RANK[relevance]
    if (interviewSoon && rank > RELEVANCE_RANK.expected) continue
    const level = Math.min(...concept.objectives.map((o) => o.level))
    // For a goal about foundations, level 1 material is the new material itself.
    const isFoundation = level <= 1 && !goal?.foundational
    const e = input.evidence.get(concept.id)
    const actions = conceptActions(concept, ctx)
    const first = actions[0]
    if (!first) continue
    const base = { rank, level, conceptId: concept.id }
    const lessonOf = (a: ConceptAction) =>
      a.target.kind === 'lesson'
        ? input.lessons.find((l) => l.id === (a.target as { lessonId: string }).lessonId)
        : undefined

    switch (first.rule) {
      case 'misconception':
      case 'repeated-failure':
        out.push({
          ...base,
          key: `repair:${targetKey(first.target)}`,
          kind: 'repair',
          title: `${concept.title}: ${first.title.toLowerCase()}`,
          reason: first.reason,
          minutes: first.target.kind === 'lesson' ? MINUTES.repair : MINUTES.primer,
          target: first.target,
        })
        break
      case 'prerequisite-gap': {
        if (settings.foundations === 'skip' || (horizon !== undefined && horizon <= 1)) break
        const prereq = first.target.kind === 'concept' ? input.conceptsById.get(first.target.conceptId) : undefined
        if (!prereq) break
        const questions = prereq.assessments.filter((m) => m.kind === 'question' && input.questions.has(m.id)).length
        out.push({
          ...base,
          key: `foundations:${prereq.id}`,
          kind: 'foundations',
          title: `Check the foundation: ${prereq.title}`,
          reason: first.reason,
          minutes: questions >= 2 ? MINUTES.testOut : MINUTES.prerequisite,
          target:
            questions >= 2 ? { kind: 'test-out', conceptIds: [prereq.id] } : { kind: 'concept', conceptId: prereq.id },
        })
        break
      }
      case 'no-evidence': {
        if (horizon !== undefined && (horizon <= 1 || (horizon <= 3 && rank > RELEVANCE_RANK.essential))) break
        if (level > maxLevel) break
        if (!goal?.relevance?.[concept.id] && relevance === 'specialist') break
        if (isFoundation && settings.foundations !== 'include') break
        const study = actions.find((a) => a.rule === 'no-evidence' && a.target.kind !== 'test-out')
        const testOut = actions.find((a) => a.target.kind === 'test-out')
        // A foundation refresh starts with a Test Out; new material with its lesson.
        const pick = isFoundation ? (testOut ?? study) : (study ?? testOut)
        if (!pick) break
        const lesson = lessonOf(pick)
        const role = settings.targetRole ?? 'senior'
        const fit = roleScore(concept, role)
        const roleNote =
          fit.score > 0 ? ` Earlier for a ${TARGET_ROLE_LABEL[role]} goal: ${fit.signals.join(', ')}.` : ''
        out.push({
          ...base,
          ...(fit.score > 0 ? { roleScore: fit.score } : {}),
          key: `new:${targetKey(pick.target)}`,
          kind: isFoundation ? 'foundations' : 'new-concept',
          title: lesson
            ? `Lesson: ${lesson.title}`
            : pick.target.kind === 'test-out'
              ? `Test out: ${concept.title}`
              : `Read about ${concept.title}`,
          reason: pick.reason + roleNote,
          minutes: lesson ? lesson.minutes : pick.target.kind === 'test-out' ? MINUTES.testOut : MINUTES.primer,
          target: lesson ? { kind: 'lesson', lessonId: lesson.id } : pick.target,
          ...(lesson ? { splittable: true } : {}),
        })
        break
      }
      case 'objectives-open':
      case 'narrow-evidence':
        if (first.target.kind === 'exercise') {
          // Part 9B (AI-047): an objective only a Code Lab exercise assesses.
          out.push({
            ...base,
            key: targetKey(first.target),
            kind: 'practice',
            title: `${concept.title}: ${first.title.toLowerCase()}`,
            reason: first.reason,
            minutes: input.exerciseMinutes?.get(first.target.id) ?? MINUTES.repair,
            target: first.target,
          })
          break
        }
        if (first.target.kind !== 'practice') break
        out.push({
          ...base,
          key: `practice:${targetKey(first.target)}`,
          kind: 'practice',
          title: `${concept.title}: ${first.title.toLowerCase()}`,
          reason: first.reason,
          minutes: first.target.itemIds.length * MINUTES.perQuestion,
          target: first.target,
        })
        break
      case 'retention-check':
        out.push({
          ...base,
          key: `check:${targetKey(first.target)}`,
          kind: 'delayed-check',
          title: `Delayed check: ${concept.title}`,
          reason: first.reason,
          minutes: MINUTES.testOut,
          target: first.target,
        })
        break
    }

    // Transfer: an unseen transfer question on a concept already demonstrated.
    if (horizon === undefined || horizon > 1) {
      const state = conceptState(concept, e, { events: ctx.events, lessons: input.lessons, now: dayStart })
      if (state.state === 'demonstrated' || state.state === 'retained') {
        const seen = new Set(Object.keys(e?.firstSeen ?? {}))
        const transfer = concept.assessments.find(
          (m) =>
            m.kind === 'question' && m.dimensions.includes('transfer') && input.questions.has(m.id) && !seen.has(m.id),
        )
        if (transfer) {
          out.push({
            ...base,
            key: `transfer:${transfer.id}`,
            kind: 'transfer',
            title: `Transfer: ${concept.title} in a different setting`,
            reason: 'The concept is demonstrated. Applying it to an unfamiliar problem shows whether it transfers.',
            minutes: MINUTES.perQuestion + 1,
            target: { kind: 'practice', itemIds: [transfer.id] },
            conceptId: `${concept.id}#transfer`,
          })
        }
      }
    }
  }

  // Topic practice in the goal's modules: the weakest subtopic that has content.
  if (horizon === undefined || horizon > 1) {
    const modules = goalModules(goal, MODULE_IDS, priorities)
    const preferredModules = new Set(priorities)
    const rows = [...input.mastery.subtopics.values()]
      .filter((s) => modules.includes(s.module) && s.state !== 'no-content')
      .sort(
        (a, b) =>
          Number(preferredModules.has(b.module)) - Number(preferredModules.has(a.module)) ||
          a.mastery - b.mastery ||
          `${a.module}/${a.subtopic}`.localeCompare(`${b.module}/${b.subtopic}`),
      )
    const weakest = rows[0]
    if (weakest) {
      const count = Math.round(MINUTES.modulePractice / MINUTES.perQuestion) + 2
      out.push({
        key: `module:${weakest.module}/${weakest.subtopic}`,
        kind: 'module-practice',
        title: `Practise ${moduleDef(weakest.module).short}: ${subtopicDef(weakest.module, weakest.subtopic)?.title ?? weakest.subtopic}`,
        reason: weakest.itemsAttempted
          ? `The weakest subtopic of this goal so far, at ${Math.round(weakest.mastery * 100)}% mastery.`
          : 'A subtopic of this goal with no answers yet.',
        minutes: MINUTES.modulePractice,
        target: { kind: 'module', module: weakest.module, subtopic: weakest.subtopic, count },
        rank: 2,
        level: 2,
      })
    }
  }

  // Rehearsal: when an interview is near, or when the learner prefers it.
  if ((horizon !== undefined && horizon <= 7) || settings.preferred.includes('rehearsal')) {
    out.push({
      key: 'mock',
      kind: 'rehearsal',
      title: 'Mock interview',
      reason:
        horizon !== undefined
          ? 'Explaining answers aloud under time pressure is a different skill from recognising them. Practise it before the interview.'
          : 'You asked for rehearsal: practise explaining answers aloud under time pressure.',
      minutes: MINUTES.mock,
      target: { kind: 'mock' },
      rank: 0,
      level: 0,
    })
  }
  return out
}

export type ActivityStatus = 'todo' | 'started' | 'done' | 'skipped' | 'postponed'

export const ACTIVITY_STATUS_LABEL: Record<ActivityStatus, string> = {
  todo: 'To do',
  started: 'Started',
  done: 'Done',
  skipped: 'Skipped',
  postponed: 'Moved to tomorrow',
}

/**
 * Whether a planned activity was done today, from today's attempts and events. Doing an
 * activity is study activity: it says nothing by itself about what was learned.
 */
export function activityStatus(
  activity: PlanActivity,
  today: { attempts: readonly Attempt[]; events: readonly LearningEvent[] },
  conceptsById: ReadonlyMap<string, Concept>,
): ActivityStatus {
  const mine = today.events.filter((e) => e.activity === activity.key)
  const last = mine.filter((e) => e.type !== 'plan-activity-replaced').at(-1)
  if (last?.type === 'plan-activity-completed') return 'done'
  if (last?.type === 'plan-activity-skipped') return 'skipped'
  if (last?.type === 'plan-activity-postponed') return 'postponed'
  const t = activity.target
  const attempted = (ids: Iterable<string>) => {
    const set = new Set(ids)
    return today.attempts.filter((a) => set.has(a.itemId))
  }
  switch (t.kind) {
    case 'reviews': {
      const n = today.attempts.filter((a) => a.mode === 'weakness').length
      return n >= t.count ? 'done' : n > 0 ? 'started' : 'todo'
    }
    case 'mock':
      return today.attempts.some((a) => a.mode === 'mock') ? 'done' : 'todo'
    case 'module': {
      const n = today.attempts.filter(
        (a) => a.mode === 'practice' && a.module === t.module && (!t.subtopic || a.subtopic === t.subtopic),
      ).length
      return n >= t.count ? 'done' : n > 0 ? 'started' : 'todo'
    }
    case 'lesson': {
      const events = today.events.filter((e) => e.lessonId === t.lessonId)
      if (events.some((e) => e.type === 'lesson-completed')) return 'done'
      return events.some((e) => e.type === 'segment-completed') ? 'started' : 'todo'
    }
    case 'test-out': {
      const items = t.conceptIds.flatMap((id) => conceptsById.get(id)?.assessments.map((m) => m.id) ?? [])
      return attempted(items).some((a) => a.mode === 'test-out') ? 'done' : 'todo'
    }
    case 'practice': {
      const done = new Set(attempted(t.itemIds).map((a) => a.itemId))
      return done.size >= t.itemIds.length ? 'done' : done.size ? 'started' : 'todo'
    }
    case 'exercise':
      return attempted([t.id]).length ? 'done' : 'todo'
    case 'project':
      // Project work happens in the learner's environment: recording progress on the project
      // today shows it started; the learner marks it done.
      return today.events.some((e) => e.projectId === t.projectId) ? 'started' : 'todo'
    case 'resource':
      // An exercise, design or incident leaves an attempt; a visualizer or a project stage does
      // not, so the learner marks it done.
      if (t.ref.kind === 'visualizer' || t.ref.kind === 'project') return 'todo'
      return attempted([t.ref.id]).length ? 'done' : 'todo'
    case 'primer':
    case 'concept':
      // Opening a page is not detected and gives no credit; the learner marks it done.
      return 'todo'
  }
}

export interface PlanProgress {
  /** Planned activities done today. Skipped and postponed ones are settled but not done. */
  done: number
  /** Planned activities settled today: done, skipped or postponed. */
  settled: number
  total: number
  /** The first planned activity not yet settled. */
  next?: PlanActivity
}

/** Where today's plan stands, for showing outside the plan page. Activity, not evidence. */
export function planProgress(
  plan: DailyPlan,
  today: { attempts: readonly Attempt[]; events: readonly LearningEvent[] },
  conceptsById: ReadonlyMap<string, Concept>,
): PlanProgress {
  const statuses = plan.activities.map((a) => [a, activityStatus(a, today, conceptsById)] as const)
  const open = statuses.find(([, s]) => s === 'todo' || s === 'started')
  return {
    done: statuses.filter(([, s]) => s === 'done').length,
    settled: statuses.filter(([, s]) => s !== 'todo' && s !== 'started').length,
    total: plan.activities.length,
    ...(open ? { next: open[0] } : {}),
  }
}

/**
 * The plan for the day that starts at `dayStart`, from the state at that moment: attempts made
 * later today do not change it. `interviewDate` is the settings' ISO date.
 */
export function planForDay(input: {
  content: MetaIndex
  attempts: readonly Attempt[]
  events: readonly LearningEvent[]
  settings: PlanSettings
  goal: Goal | undefined
  interviewDate: string | undefined
  dailyReviewCap: number
  dayStart: number
  /** The learner's project workspaces, for the optional project block. */
  projects?: Readonly<Record<string, ProjectWorkspace>>
  /** The adopted study plan (Part 8.3). Only an active one changes the day; without one nothing changes. */
  studyPlan?: AdoptedStudyPlan
}): DailyPlan {
  const before = input.attempts.filter((a) => a.answeredAt < input.dayStart)
  // Reused across the pages and hooks that plan the same day (P9B.5): the history before the day does not change during it.
  const base = deriveShared(input.content, before, input.interviewDate, input.dayStart)
  const dueReviews = [...base.reviews.values()].filter(
    (r) => isDue(r, input.dayStart) && !r.itemId.startsWith('fc-') && !r.itemId.startsWith('concept-'),
  ).length
  const interviewAt = input.interviewDate ? Date.parse(`${input.interviewDate}T09:00:00`) : undefined
  return buildDailyPlan({
    settings: input.settings,
    goal: input.goal,
    ...(interviewAt !== undefined && Number.isFinite(interviewAt) ? { interviewAt } : {}),
    concepts: input.content.knowledge,
    conceptsById: input.content.knowledgeById,
    questions: input.content.questionById,
    lessons: input.content.lessons,
    exerciseMinutes: exerciseMinutes(input.content.exercises),
    evidence: base.conceptEvidence,
    attempts: base.attempts.filter((a) => a.itemKind !== 'flashcard'),
    events: input.events,
    dueReviews,
    dailyReviewCap: input.dailyReviewCap,
    mastery: base.mastery,
    dayStart: input.dayStart,
    ...projectInput(input.content, base.conceptEvidence, input.settings, input.projects, base.computedAt),
    ...(input.studyPlan?.status === 'active'
      ? {
          studyPlan: {
            plan: input.studyPlan,
            day: planDay(input.studyPlan, { attempts: input.attempts, events: input.events }, input.dayStart, {
              budget: input.settings.minutes,
              exists: (a) => targetExists(a.target, input.content),
              conceptsById: input.content.knowledgeById,
            }),
          },
        }
      : {}),
  })
}

/** The tier of the plan's activities that fit the day's share; one more comes after the planner's own new material. */
export const STUDY_PLAN_TIER = 4.7
export const STUDY_PLAN_NEXT_TIER = 5.5

const PURPOSE_REASON: Record<AdoptedActivity['purpose'], string> = {
  learn: 'new material',
  practise: 'practice',
  retrieve: 'retrieval practice',
  review: 'a review',
  apply: 'applying what you learned',
  assess: 'a check of what you know',
  project: 'project work',
}

function planTarget(a: AdoptedActivity): PlanTarget | undefined {
  const t = a.target
  switch (t.kind) {
    case 'project':
      return { kind: 'resource', ref: { kind: 'project', id: `${t.projectId}/${t.stageId}` } }
    case 'reviews':
      // The planner's own review block covers it; a plan never adds a second one.
      return undefined
    default:
      return t
  }
}

/**
 * The adopted plan's candidates for today (docs/AI_STUDY_PLAN_ARCHITECTURE.md, "Planner rules"):
 * the next open activities, in plan order and required first, up to the day's share at tier 4.7,
 * and one more at tier 5.5. Repair, due reviews, carried work, interview rehearsal and the project
 * block keep their places before them. Missed days are never piled onto today: the share is capped.
 */
function studyPlanCandidates(day: PlanDay, horizon: number | undefined): Candidate[] {
  if (day.state !== 'study-day') return []
  const out: Candidate[] = []
  let used = 0
  for (const a of day.open) {
    const target = planTarget(a)
    if (!target) continue
    const urgent = horizon !== undefined && horizon <= 1
    const within = urgent ? false : out.length === 0 ? day.share > 0 : used + a.minutes <= day.share
    const why = a.why ? ` ${a.why}` : ''
    out.push({
      key: a.key,
      kind: 'study-plan',
      title: a.title,
      reason: `From your study plan: ${PURPOSE_REASON[a.purpose]}${a.required ? '' : ', optional'}.${why}`,
      minutes: a.minutes,
      target,
      ...(a.conceptIds[0] ? { conceptId: a.conceptIds[0] } : {}),
      rank: 0,
      level: 0,
      ...(target.kind === 'lesson' && !target.segmentId ? { splittable: true } : {}),
      planTier: within ? STUDY_PLAN_TIER : STUDY_PLAN_NEXT_TIER,
      planPurpose: a.purpose,
      ...(urgent ? { extraOnly: true } : {}),
    })
    if (!within) break
    used += a.minutes
  }
  return out
}

function studyPlanNotes(sp: NonNullable<PlanInput['studyPlan']>, horizon: number | undefined): string[] {
  const { plan, day } = sp
  const title = `“${plan.title}”`
  const count = `${day.requiredDone} of ${day.requiredTotal} required ${day.requiredTotal === 1 ? 'activity' : 'activities'} done`
  const notes: string[] = []
  switch (day.state) {
    case 'not-started':
      notes.push(`Your study plan ${title} starts on ${day.startDate}. Until then, today is the Academy’s own plan.`)
      break
    case 'ended':
      notes.push(
        `Your study plan ${title} ended on ${day.endDate}, with ${count}. Close or replace it on the Study plan page; nothing is carried over.`,
      )
      break
    case 'rest-day':
      notes.push(`Study plan ${title}: not a study day. It continues on the next one; nothing was missed.`)
      break
    case 'study-day': {
      const left = day.requiredTotal - day.requiredDone
      notes.push(
        `Study plan ${title}, day ${day.day} of ${day.days}: ${count}.` +
          (left === 0
            ? ' Everything required is done; what is left is optional.'
            : day.behind
              ? ' The rest does not fit the days left at a steady pace. Nothing is piled onto one day: the plan continues where you left off, and you can shorten it on the Study plan page.'
              : ' The plan continues where you left off.'),
      )
      if (horizon !== undefined && horizon <= 1)
        notes.push('The interview is close, so the study plan’s activities are listed only in case you have time.')
      break
    }
    case 'paused':
    case 'completed':
      break
  }
  if (day.missing.length)
    notes.push(
      `${day.missing.length} ${day.missing.length === 1 ? 'activity' : 'activities'} of your study plan no longer ${day.missing.length === 1 ? 'exists' : 'exist'} in the Academy and ${day.missing.length === 1 ? 'is' : 'are'} left out.`,
    )
  return notes
}

function projectInput(
  content: MetaIndex,
  evidence: ReadonlyMap<string, ConceptEvidence>,
  settings: PlanSettings,
  workspaces: Readonly<Record<string, ProjectWorkspace>> | undefined,
  now: number,
): Pick<PlanInput, 'project' | 'projectFinished'> {
  const chosen = settings.project
  const project = chosen ? content.projectById.get(chosen.projectId) : undefined
  if (!chosen || !project) return {}
  const block = projectBlock(project, workspaces?.[project.id], (id) => shownStatus(content.knowledgeById.get(id), evidence.get(id), now) === 'shown')
  return block ? { project: { ...block, minutes: chosen.minutes } } : { projectFinished: true }
}
