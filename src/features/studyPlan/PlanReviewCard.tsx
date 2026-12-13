/** The review of the adopted plan so far, from the learner's own records, with a copy for the coach. */
import { useMemo } from 'react'
import { useApp, useMeta } from '@/app/store'
import { now } from '@/domain/clock'
import { CONCEPT_STATE_LABEL } from '@/domain/concepts/states'
import type { AdoptedStudyPlan } from '@/domain/studyPlan/adopt'
import { planReview, planReviewText } from '@/domain/studyPlan/review'
import { CopyForCoach } from '@/ui/CopyForCoach'
import { Card, CardHeader } from '@/ui/primitives'

export function PlanReviewCard({ plan }: { plan: AdoptedStudyPlan }) {
  const content = useMeta()
  const attempts = useApp((s) => s.attempts)
  const events = useApp((s) => s.events)
  const settings = useApp((s) => s.settings)
  const review = useMemo(
    () =>
      planReview({
        plan,
        content,
        attempts,
        events,
        interviewDate: settings.interviewDate,
        budget: settings.plan?.minutes ?? plan.minutesPerDay,
        now: now(),
      }),
    [plan, content, attempts, events, settings.interviewDate, settings.plan?.minutes],
  )
  return (
    <Card>
      <CardHeader
        title="Review so far"
        description="From your own records since you adopted the plan. Finishing activities is effort; only your answers are evidence."
      />
      <div className="space-y-3 px-4 pb-4 text-sm">
        <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
          <li>
            Required done: {review.requiredDone} of {review.requiredTotal}
          </li>
          <li>
            Optional done: {review.optionalDone} of {review.optionalTotal}
          </li>
          <li>Skipped in Today: {review.skipped}</li>
          <li>Moved to the next day: {review.postponed}</li>
          <li>Answers since adopting: {review.answers}</li>
          <li>
            Measured time:{' '}
            {review.measuredMinutes !== undefined ? `about ${review.measuredMinutes} min on answers` : 'not measured'}
          </li>
          <li>Plan estimate for what is done: {review.estimatedDoneMinutes} min</li>
        </ul>
        {review.focus.length > 0 && (
          <div>
            <p className="font-medium">Focus concepts</p>
            <ul className="mt-1 space-y-0.5">
              {review.focus.map((f) => (
                <li key={f.id}>
                  {f.title}: <span className="text-muted">{CONCEPT_STATE_LABEL[f.state]}</span>
                </li>
              ))}
            </ul>
            <p className="mt-1 text-[13px] text-muted">“Not assessed” means no evidence yet, not a weakness.</p>
          </div>
        )}
        {review.prerequisiteGaps.length > 0 && (
          <div>
            <p className="font-medium">Prerequisites with evidence against them</p>
            <ul className="mt-1 list-disc pl-5">
              {review.prerequisiteGaps.map((g) => (
                <li key={g.id}>
                  {g.title} <span className="text-muted">(for {g.of})</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {review.misconceptions.length > 0 && (
          <div>
            <p className="font-medium">Answered wrong with full confidence, not yet put right</p>
            <ul className="mt-1 list-disc pl-5">
              {review.misconceptions.slice(0, 8).map((m) => (
                <li key={m.itemId}>{m.title}</li>
              ))}
            </ul>
          </div>
        )}
        <CopyForCoach label="Copy the review for my coach" build={() => planReviewText(plan, review)} />
      </div>
    </Card>
  )
}
