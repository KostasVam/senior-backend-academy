/**
 * Part 8.3: an adopted study plan, and the learner's bounded edits before adopting.
 *
 * Adoption keeps only what the planner and the plan page need: the resolved targets, order,
 * minutes, the required flag and a short reason per activity, the title, objective, focus, dates and
 * minutes. The coach's rationale, assumptions and review notes are shown before adoption and not
 * stored. Activity progress is never stored here: it comes from the learner's attempts and events.
 */
import type { Proposal, Purpose, Weekday } from './schema'
import type { StudyTarget } from './target'
import type { ValidationResult } from './validate'

export const STUDY_PLAN_LIMITS = {
  title: 120,
  objective: 600,
  why: 200,
} as const

export interface AdoptedActivity {
  id: string
  key: string
  target: StudyTarget
  /** The Academy's title when adopted; the plan page shows the current one when it still exists. */
  title: string
  minutes: number
  required: boolean
  purpose: Purpose
  prerequisites: string[]
  conceptIds: string[]
  /** The coach's short reason, clipped; shown as the coach's words. */
  why?: string
  /** Removed from the plan by the learner after adoption. */
  removed?: boolean
}

export interface StudyPlanSummary {
  title: string
  adoptedAt: number
  endedAt: number
  done: number
  total: number
}

export interface AdoptedStudyPlan {
  id: string
  proposalId: string
  status: 'active' | 'paused' | 'completed'
  adoptedAt: number
  pausedAt?: number
  completedAt?: number
  title: string
  objective: string
  goalId?: string
  focusConcepts: string[]
  startDate: string
  days: number
  studyDays: Weekday[]
  minutesPerDay: number
  curriculumVersion?: string
  sourceRevision?: number
  sourceGeneratedAt?: string
  /** In plan order. */
  activities: AdoptedActivity[]
  /** The plan this one replaced, in one line; never more than one. */
  previous?: StudyPlanSummary
}

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text)

/** The adopted plan, from a proposal that validated without errors. */
export function adoptProposal(
  result: ValidationResult,
  options: { id: string; now: number; previous?: StudyPlanSummary },
): AdoptedStudyPlan {
  const proposal = result.proposal
  if (!proposal || result.errors.length) throw new Error('Only a proposal without errors can be adopted.')
  const { metadata, intent, time } = proposal
  return {
    id: options.id,
    proposalId: metadata.proposalId,
    status: 'active',
    adoptedAt: options.now,
    title: clip(intent.title, STUDY_PLAN_LIMITS.title),
    objective: clip(intent.objective, STUDY_PLAN_LIMITS.objective),
    ...(intent.goalId ? { goalId: intent.goalId } : {}),
    focusConcepts: [...intent.focusConcepts],
    startDate: time.startDate,
    days: time.days,
    studyDays: [...time.studyDays],
    minutesPerDay: time.minutesPerDay,
    ...(metadata.curriculumVersion ? { curriculumVersion: metadata.curriculumVersion } : {}),
    ...(metadata.sourceContext?.revision !== undefined ? { sourceRevision: metadata.sourceContext.revision } : {}),
    ...(metadata.sourceContext?.generatedAt ? { sourceGeneratedAt: metadata.sourceContext.generatedAt } : {}),
    activities: result.activities.map((a) => ({
      id: a.id,
      key: a.key,
      target: a.target,
      title: a.title,
      minutes: a.minutes,
      required: a.required,
      purpose: a.purpose,
      prerequisites: [...a.prerequisites],
      conceptIds: [...a.conceptIds],
      ...(a.why ? { why: clip(a.why, STUDY_PLAN_LIMITS.why) } : {}),
    })),
    ...(options.previous ? { previous: options.previous } : {}),
  }
}

// ---- the learner's bounded edits before adoption ----------------------------------------------------

/** Activities in plan order, as the validator orders them. */
function ordered(p: Proposal) {
  return p.activities.map((a, index) => ({ a, index })).sort((x, y) => x.a.order - y.a.order || x.index - y.index)
}

/** Renumbers `order` 1..n in the given sequence, so later moves are simple swaps. */
function renumber(p: Proposal, sequence: Proposal['activities']): Proposal {
  return { ...p, activities: sequence.map((a, i) => ({ ...a, order: i + 1 })) }
}

export function setStartDate(p: Proposal, startDate: string): Proposal {
  return { ...p, time: { ...p.time, startDate } }
}

export function setMinutesPerDay(p: Proposal, minutesPerDay: number): Proposal {
  return { ...p, time: { ...p.time, minutesPerDay } }
}

/** Fewer (or other) weekdays; at least one stays. */
export function setStudyDays(p: Proposal, studyDays: Weekday[]): Proposal {
  return studyDays.length ? { ...p, time: { ...p.time, studyDays } } : p
}

/** Removes an optional activity, and its id from others' prerequisites. Required ones stay. */
export function removeOptional(p: Proposal, id: string): Proposal {
  const target = p.activities.find((a) => a.id === id)
  if (!target || target.required) return p
  return {
    ...p,
    activities: p.activities
      .filter((a) => a.id !== id)
      .map((a) =>
        a.prerequisites?.includes(id) ? { ...a, prerequisites: a.prerequisites.filter((x) => x !== id) } : a,
      ),
  }
}

export function setRequired(p: Proposal, id: string, required: boolean): Proposal {
  return { ...p, activities: p.activities.map((a) => (a.id === id ? { ...a, required } : a)) }
}

/**
 * Whether an activity can move one place up or down without coming before one of its prerequisites
 * (or after an activity that needs it).
 */
export function canMove(p: Proposal, id: string, direction: -1 | 1): boolean {
  const seq = ordered(p).map((x) => x.a)
  const i = seq.findIndex((a) => a.id === id)
  const j = i + direction
  if (i < 0 || j < 0 || j >= seq.length) return false
  const [first, second] = direction === -1 ? [seq[j]!, seq[i]!] : [seq[i]!, seq[j]!]
  // After the swap `second` comes before `first`: not allowed when `second` needs `first`.
  return !(second.prerequisites ?? []).includes(first.id)
}

export function move(p: Proposal, id: string, direction: -1 | 1): Proposal {
  if (!canMove(p, id, direction)) return p
  const seq = ordered(p).map((x) => x.a)
  const i = seq.findIndex((a) => a.id === id)
  const j = i + direction
  ;[seq[i], seq[j]] = [seq[j]!, seq[i]!]
  return renumber(p, seq)
}

// ---- lifecycle after adoption ---------------------------------------------------------------

/** Pausing keeps the plan and changes nothing in Today; nothing is counted as missed. */
export function pausePlan(p: AdoptedStudyPlan, now: number): AdoptedStudyPlan {
  return p.status === 'active' ? { ...p, status: 'paused', pausedAt: now } : p
}

export function resumePlan(p: AdoptedStudyPlan): AdoptedStudyPlan {
  if (p.status !== 'paused') return p
  const { pausedAt: _pausedAt, ...rest } = p
  return { ...rest, status: 'active' }
}

/** The learner closes the plan; unfinished activities stay unfinished. */
export function completePlan(p: AdoptedStudyPlan, now: number): AdoptedStudyPlan {
  if (p.status === 'completed') return p
  const { pausedAt: _pausedAt, ...rest } = p
  return { ...rest, status: 'completed', completedAt: now }
}

/** Removes one activity after adoption; it stays listed as removed and is never suggested. */
export function removeActivity(p: AdoptedStudyPlan, id: string): AdoptedStudyPlan {
  return { ...p, activities: p.activities.map((a) => (a.id === id ? { ...a, removed: true } : a)) }
}

/** The one-line record of a plan that a new one replaces. */
export function planSummary(p: AdoptedStudyPlan, endedAt: number, done: number, total: number): StudyPlanSummary {
  return { title: p.title, adoptedAt: p.adoptedAt, endedAt, done, total }
}
