import { useMemo } from 'react'
import { useApp, useMeta } from '@/app/store'
import { GOAL_BY_ID } from '@/content/goals'
import { now } from '@/domain/clock'
import {
  activityStatus,
  planForDay,
  planProgress,
  type ActivityStatus,
  type DailyPlan,
  type PlanActivity,
  type PlanProgress,
} from '@/domain/plan/daily'
import { studyDayStart } from '@/domain/srs'

/** Where today's plan stands, or undefined when there is no plan or it is paused. */
export function useTodayProgress(): PlanProgress | undefined {
  return useTodayPlan()?.progress
}

export interface TodayPlan {
  daily: DailyPlan
  progress: PlanProgress
  /** Each planned activity's status today. */
  status: (activity: PlanActivity) => ActivityStatus
}

/** Today's plan as the Today page builds it, or undefined when there is no plan or it is paused. */
export function useTodayPlan(): TodayPlan | undefined {
  const content = useMeta()
  const settings = useApp((s) => s.settings)
  const attempts = useApp((s) => s.attempts)
  const events = useApp((s) => s.events)
  const projects = useApp((s) => s.projects)
  const plan = settings.plan
  const dayStart = studyDayStart(now())
  const goal = plan?.goalId ? GOAL_BY_ID.get(plan.goalId) : undefined

  // The plan uses the state at the start of the day, as on the plan page.
  const daily = useMemo(
    () =>
      plan && !plan.paused
        ? planForDay({
            content,
            attempts,
            events,
            settings: plan,
            goal,
            interviewDate: settings.interviewDate,
            dailyReviewCap: settings.dailyReviewCap,
            dayStart,
            projects,
            ...(settings.studyPlan ? { studyPlan: settings.studyPlan } : {}),
          })
        : undefined,
    [
      content,
      attempts,
      events,
      plan,
      goal,
      settings.interviewDate,
      settings.dailyReviewCap,
      dayStart,
      projects,
      settings.studyPlan,
    ],
  )
  if (!daily) return undefined
  const today = {
    attempts: attempts.filter((a) => a.answeredAt >= dayStart),
    events: events.filter((e) => e.at >= dayStart),
  }
  return {
    daily,
    progress: planProgress(daily, today, content.knowledgeById),
    status: (activity) => activityStatus(activity, today, content.knowledgeById),
  }
}
