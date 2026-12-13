/** The adopted plan: where it stands, from the learner's own records, and its lifecycle actions. */
import { useState } from 'react'
import { Link } from 'react-router'
import { updateSettings, useApp } from '@/app/store'
import { now } from '@/domain/clock'
import { withFromToday } from '@/domain/guided/next'
import { completePlan, pausePlan, removeActivity, resumePlan, type AdoptedStudyPlan } from '@/domain/studyPlan/adopt'
import { WEEKDAYS } from '@/domain/studyPlan/constants'
import { studyTargetRoute } from '@/domain/studyPlan/target'
import { Badge, Button, ButtonLink, Callout, Card, CardHeader, Meter, type Tone } from '@/ui/primitives'
import { PlanReviewCard } from './PlanReviewCard'
import { usePlanDay, WEEKDAY_LABEL } from './shared'

type RowState = 'done' | 'next' | 'open' | 'waiting' | 'removed' | 'missing' | 'reviews'
const ROW_LABEL: Record<RowState, string> = {
  done: 'Done',
  next: 'Next',
  open: 'Open',
  waiting: 'After earlier activities',
  removed: 'Removed',
  missing: 'No longer in the Academy',
  reviews: 'Your due reviews',
}
const ROW_TONE: Record<RowState, Tone> = {
  done: 'ok',
  next: 'info',
  open: 'neutral',
  waiting: 'neutral',
  removed: 'neutral',
  missing: 'warn',
  reviews: 'neutral',
}

const STATE_TEXT = {
  'not-started': 'Not started yet',
  'study-day': 'Today is a study day',
  'rest-day': 'Today is a rest day',
  ended: 'The plan’s dates are over',
  paused: 'Paused',
  completed: 'Closed',
} as const

export function ActivePlan({ plan, onReplace }: { plan: AdoptedStudyPlan; onReplace: () => void }) {
  const day = usePlanDay(plan)
  const daily = useApp((s) => s.settings.plan)
  const dailyPaused = !daily || !!daily.paused
  const [confirmRemove, setConfirmRemove] = useState(false)
  const set = (next: AdoptedStudyPlan | undefined) => updateSettings({ studyPlan: next })
  const open = new Set(day.open.map((a) => a.id))
  const next = day.open[0]?.id
  const missing = new Set(day.missing.map((a) => a.id))
  const rowState = (id: string, removed?: boolean, reviews?: boolean): RowState =>
    reviews
      ? 'reviews'
      : removed
        ? 'removed'
        : missing.has(id)
          ? 'missing'
          : day.done.has(id)
            ? 'done'
            : id === next
              ? 'next'
              : open.has(id)
                ? 'open'
                : 'waiting'
  const state = plan.status === 'active' ? day.state : plan.status

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title={plan.title} description={plan.objective} />
        <div className="space-y-3 px-4 pb-4 text-sm">
          <p>
            <Badge tone={plan.status === 'active' ? 'info' : 'neutral'}>{STATE_TEXT[state]}</Badge>{' '}
            <span className="text-muted">
              {day.startDate} to {day.endDate}
              {day.day ? ` · day ${day.day} of ${day.days}` : ''} ·{' '}
              {WEEKDAYS.filter((d) => plan.studyDays.includes(d))
                .map((d) => WEEKDAY_LABEL[d])
                .join(', ')}{' '}
              · about {plan.minutesPerDay} min a day
            </span>
          </p>
          <Meter
            value={day.requiredTotal ? day.requiredDone / day.requiredTotal : 0}
            label={`${day.requiredDone} of ${day.requiredTotal} required activities done`}
            tone="accent"
          />
          <p className="text-[13px] text-muted">
            {day.requiredDone} of {day.requiredTotal} required activities done. Done means your own records show it, or
            you marked it done in Today. A plan adds nothing to your evidence.
          </p>
          {plan.status === 'active' && dailyPaused && (
            <Callout tone="warn">
              Your daily plan is {daily ? 'paused' : 'not set up'}, so Today shows nothing from this study plan either.{' '}
              <Link to="/plan">Open Today</Link>
            </Callout>
          )}
          {plan.status === 'active' && day.behind && (
            <Callout tone="info">
              The required activities left do not fit the days left at a steady pace. Nothing is piled onto one day; you
              can remove activities here or ask your coach for a shorter plan.
            </Callout>
          )}
          <div className="flex flex-wrap gap-2">
            {plan.status === 'active' && (
              <ButtonLink to="/plan" variant="primary" size="sm">
                Open Today
              </ButtonLink>
            )}
            {plan.status === 'active' && (
              <Button size="sm" onClick={() => set(pausePlan(plan, now()))}>
                Pause plan
              </Button>
            )}
            {plan.status === 'paused' && (
              <Button size="sm" variant="primary" onClick={() => set(resumePlan(plan))}>
                Resume plan
              </Button>
            )}
            {plan.status !== 'completed' && (
              <Button size="sm" onClick={() => set(completePlan(plan, now()))}>
                Close plan
              </Button>
            )}
            <Button size="sm" onClick={onReplace}>
              Import a new plan
            </Button>
            {!confirmRemove ? (
              <Button size="sm" variant="ghost" onClick={() => setConfirmRemove(true)}>
                Remove plan
              </Button>
            ) : (
              <span className="flex flex-wrap items-center gap-2" role="group" aria-label="Confirm removal">
                <span className="text-[13px]">Remove this plan? Your records stay as they are.</span>
                <Button size="sm" variant="danger" onClick={() => set(undefined)}>
                  Remove
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirmRemove(false)}>
                  Keep
                </Button>
              </span>
            )}
          </div>
          {plan.status === 'paused' && (
            <p className="text-[13px] text-muted">
              Paused: Today is the Academy’s own plan, and nothing counts as missed.
            </p>
          )}
        </div>
      </Card>

      <Card>
        <CardHeader title="Activities" description="Start them from Today, where they appear in order on study days." />
        <ol className="divide-y divide-line">
          {plan.activities.map((a, i) => {
            const s = rowState(a.id, a.removed, a.target.kind === 'reviews')
            const route = s === 'missing' ? undefined : studyTargetRoute(a.target)
            return (
              <li key={a.id} className="flex flex-wrap items-start justify-between gap-2 p-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="text-muted">{i + 1}.</span>
                    <Badge tone={ROW_TONE[s]}>{ROW_LABEL[s]}</Badge>
                    {!a.required && <Badge>Optional</Badge>}
                    <span className="text-muted">about {a.minutes} min</span>
                  </div>
                  <p className={`mt-1 font-medium ${s === 'done' || s === 'removed' ? 'text-muted' : ''}`}>
                    {route ? <Link to={withFromToday(route)}>{a.title}</Link> : a.title}
                  </p>
                  {a.why && <p className="mt-0.5 text-[13px] text-muted">Coach: {a.why}</p>}
                </div>
                {plan.status !== 'completed' &&
                  (s === 'open' || s === 'next' || s === 'waiting' || s === 'missing') && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => set(removeActivity(plan, a.id))}
                      aria-label={`Remove activity ${i + 1} from the plan`}
                    >
                      Remove
                    </Button>
                  )}
              </li>
            )
          })}
        </ol>
      </Card>

      <PlanReviewCard plan={plan} />

      {plan.previous && (
        <p className="text-[13px] text-muted">
          Before this: “{plan.previous.title}”, {plan.previous.done} of {plan.previous.total} required activities done.
        </p>
      )}
    </div>
  )
}
