/**
 * Part 8.3: where an adopted study plan stands, from the learner's own records.
 *
 * Nothing here is stored: whether an activity is done comes from the same attempts and events that
 * record the activity anywhere else in the Academy (docs/AI_STUDY_PLAN_CONTRACT.md, "Activity
 * targets"), or from the learner marking it done in Today. A plan never adds evidence.
 */
import type { MetaIndex } from '@/content/repository'
import type { Concept } from '@/domain/content/knowledge'
import type { Attempt, LearningEvent } from '@/domain/types'
import type { AdoptedActivity, AdoptedStudyPlan } from './adopt'
import type { StudyTarget } from './target'
import { dayNumber, dayString, studyDate, studyDays } from './dates'

export interface PlanRecords {
  attempts: readonly Attempt[]
  events: readonly LearningEvent[]
}

/** Whether an activity was done in [since, until), by the records that the same resource leaves anywhere. */
export function activityDone(
  a: AdoptedActivity,
  records: PlanRecords,
  since: number,
  until: number,
  conceptsById: ReadonlyMap<string, Concept>,
): boolean {
  const events = records.events.filter((e) => e.at >= since && e.at < until)
  if (events.some((e) => e.type === 'plan-activity-completed' && e.activity === a.key)) return true
  const attempts = records.attempts.filter((x) => x.answeredAt >= since && x.answeredAt < until)
  const t = a.target
  switch (t.kind) {
    case 'lesson':
      return t.segmentId
        ? events.some((e) => e.type === 'segment-completed' && e.lessonId === t.lessonId && e.segmentId === t.segmentId)
        : events.some((e) => e.type === 'lesson-completed' && e.lessonId === t.lessonId)
    case 'practice': {
      const answered = new Set(attempts.map((x) => x.itemId))
      return t.itemIds.every((id) => answered.has(id))
    }
    case 'test-out': {
      const items = new Set(t.conceptIds.flatMap((id) => conceptsById.get(id)?.assessments.map((m) => m.id) ?? []))
      return attempts.some((x) => x.mode === 'test-out' && items.has(x.itemId))
    }
    case 'resource':
      // A submitted exercise, design or finished incident is an attempt on it. A visualizer or a
      // project stage is marked done by the learner: the Academy cannot see that work finish.
      return ['exercise', 'design', 'incident'].includes(t.ref.kind) && attempts.some((x) => x.itemId === t.ref.id)
    case 'primer':
    case 'concept':
    case 'project':
    case 'reviews':
      return false
  }
}

/** Whether the Academy still has what a target points at (content can change after adoption). */
export function targetExists(t: StudyTarget, content: MetaIndex): boolean {
  switch (t.kind) {
    case 'lesson': {
      const lesson = content.lessonById.get(t.lessonId)
      return !!lesson && (!t.segmentId || lesson.segments.some((s) => s.id === t.segmentId))
    }
    case 'primer':
      return content.primerBySubtopic.has(t.id)
    case 'practice':
      return t.itemIds.every((id) => content.questionById.has(id))
    case 'test-out':
      return t.conceptIds.every((id) => content.knowledgeById.has(id))
    case 'concept':
      return content.knowledgeById.has(t.conceptId)
    case 'project':
      return !!content.projectById.get(t.projectId)?.stages.some((s) => s.id === t.stageId)
    case 'resource': {
      const { kind, id } = t.ref
      if (kind === 'exercise') return content.exerciseById.has(id)
      if (kind === 'design') return content.designById.has(id)
      if (kind === 'incident') return content.incidentById.has(id)
      return content.visualizers.some((v) => v.id === id)
    }
    case 'reviews':
      return true
  }
}

export type PlanDayState =
  | 'paused'
  | 'completed'
  | 'not-started'
  | 'ended'
  /** Inside the plan, on a weekday it does not study. */
  | 'rest-day'
  | 'study-day'

export interface PlanDay {
  state: PlanDayState
  /** 1-based day of the plan, when inside it. */
  day?: number
  days: number
  /** Study days of the plan from today on, today included. */
  studyDaysLeft: number
  studyDaysTotal: number
  /** Activity ids done since adoption, before `dayStart`. */
  done: ReadonlySet<string>
  /** Not done, not removed, still in the curriculum, prerequisites done, in plan order (required first). */
  open: AdoptedActivity[]
  /** Activities whose resource no longer exists. */
  missing: AdoptedActivity[]
  requiredTotal: number
  requiredDone: number
  /** Minutes of required work for today: the remaining required minutes over the remaining days, capped. */
  share: number
  /** True when the open required work no longer fits the remaining days at the capped share. */
  behind: boolean
  startDate: string
  endDate: string
}

/** The cap on a day's share, as a multiple of the plan's average day: a missed day is not piled onto the next. */
export const SHARE_CAP = 1.25

/**
 * The plan as it stands at the start of the study day `dayStart`, from records before it (so the
 * day's plan does not reshuffle as the learner works).
 */
export function planDay(
  plan: AdoptedStudyPlan,
  records: PlanRecords,
  dayStart: number,
  options: { budget: number; exists: (a: AdoptedActivity) => boolean; conceptsById: ReadonlyMap<string, Concept> },
): PlanDay {
  const start = dayNumber(plan.startDate) ?? 0
  const end = start + plan.days
  const today = dayNumber(studyDate(dayStart)) ?? start
  const all = studyDays(start, plan.days, plan.studyDays)
  const left = all.filter((d) => d >= today)
  const active = plan.activities.filter((a) => !a.removed && a.target.kind !== 'reviews')
  const missing = active.filter((a) => !options.exists(a))
  const present = active.filter((a) => options.exists(a))
  const done = new Set(
    present.filter((a) => activityDone(a, records, plan.adoptedAt, dayStart, options.conceptsById)).map((a) => a.id),
  )
  const required = present.filter((a) => a.required)
  const requiredDone = required.filter((a) => done.has(a.id)).length
  // Part 9A (AI-023): a required activity never waits for an optional one, which may be skipped.
  const ready = (a: AdoptedActivity) =>
    a.prerequisites.every((p) => {
      const before = present.find((x) => x.id === p)
      return !before || done.has(p) || (a.required && !before.required)
    })
  const pending = present.filter((a) => !done.has(a.id) && ready(a))
  const open = [...pending.filter((a) => a.required), ...pending.filter((a) => !a.required)]
  const requiredLeft = required.filter((a) => !done.has(a.id)).reduce((s, a) => s + a.minutes, 0)
  const requiredAll = required.reduce((s, a) => s + a.minutes, 0)
  const average = all.length ? requiredAll / all.length : requiredAll
  const cap = Math.min(options.budget, Math.ceil(average * SHARE_CAP))
  const share = left.length ? Math.min(cap, Math.ceil(requiredLeft / left.length)) : 0
  const state: PlanDayState =
    plan.status === 'paused'
      ? 'paused'
      : plan.status === 'completed'
        ? 'completed'
        : today < start
          ? 'not-started'
          : today >= end
            ? 'ended'
            : all.includes(today)
              ? 'study-day'
              : 'rest-day'
  return {
    state,
    ...(today >= start && today < end ? { day: today - start + 1 } : {}),
    days: plan.days,
    studyDaysLeft: left.length,
    studyDaysTotal: all.length,
    done,
    open,
    missing,
    requiredTotal: required.length,
    requiredDone,
    share,
    behind: requiredLeft > left.length * cap,
    startDate: plan.startDate,
    endDate: dayString(end - 1),
  }
}
