/** Shared by the study-plan page's components. */
import { useMemo } from 'react'
import { useApp, useMeta } from '@/app/store'
import { now } from '@/domain/clock'
import type { AdoptedStudyPlan } from '@/domain/studyPlan/adopt'
import type { Weekday } from '@/domain/studyPlan/constants'
import { planDay, targetExists } from '@/domain/studyPlan/progress'

export const WEEKDAY_LABEL: Record<Weekday, string> = {
  sun: 'Sun',
  mon: 'Mon',
  tue: 'Tue',
  wed: 'Wed',
  thu: 'Thu',
  fri: 'Fri',
  sat: 'Sat',
}

/** Where the adopted plan stands now, from the learner's own records. */
export function usePlanDay(plan: AdoptedStudyPlan) {
  const content = useMeta()
  const attempts = useApp((s) => s.attempts)
  const events = useApp((s) => s.events)
  const budget = useApp((s) => s.settings.plan?.minutes ?? plan.minutesPerDay)
  return useMemo(
    () =>
      planDay(plan, { attempts, events }, now(), {
        budget,
        exists: (a) => targetExists(a.target, content),
        conceptsById: content.knowledgeById,
      }),
    [plan, attempts, events, budget, content],
  )
}
