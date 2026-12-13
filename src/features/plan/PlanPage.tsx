import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { updateSettings, useApp, useMeta } from '@/app/store'
import { GOAL_BY_ID } from '@/content/goals'
import { now } from '@/domain/clock'
import { activityStatus, planForDay } from '@/domain/plan/daily'
import { studyDayStart } from '@/domain/srs'
import { DEFAULT_PLAN_SETTINGS, type PlanSettings } from '@/domain/types'
import { Button, ButtonLink, Callout, Card, CardHeader, PageHeader } from '@/ui/primitives'
import { ActivityRow, PlanActionsHelp } from './ActivityRow'
import { useStartActivity } from './useStartActivity'
import { PlanSettingsForm } from './PlanSettingsForm'

export function PlanPage() {
  const content = useMeta()
  const settings = useApp((s) => s.settings)
  const attempts = useApp((s) => s.attempts)
  const events = useApp((s) => s.events)
  const projects = useApp((s) => s.projects)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<PlanSettings>(DEFAULT_PLAN_SETTINGS)
  const plan = settings.plan
  const save = (next: PlanSettings) => updateSettings({ plan: next })
  const dayStart = studyDayStart(now())
  const goal = plan?.goalId ? GOAL_BY_ID.get(plan.goalId) : undefined

  // The plan uses the state at the start of the day, so today's answers do not reshuffle it.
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
  const today = {
    attempts: attempts.filter((a) => a.answeredAt >= dayStart),
    events: events.filter((e) => e.at >= dayStart),
  }

  // The dashboard's "Start" links here with the activity to start, so one click begins it.
  const [params, setParams] = useSearchParams()
  const requested = params.get('start')
  const autoStart = useStartActivity()
  useEffect(() => {
    if (!requested || !daily) return
    setParams({}, { replace: true })
    const activity = [...daily.activities, ...daily.extra].find((a) => a.key === requested)
    if (activity) autoStart.start(activity)
    // Runs once per request; autoStart is a new object on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requested, daily])

  if (!plan) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <PageHeader
          title="Today"
          description="A short daily plan that fits the time you have, built from your goal and your answers."
        />
        <Card>
          <CardHeader
            title="Set up your plan"
            description="Choose a goal and how much time you have. You can change any of this later."
          />
          <PlanSettingsForm settings={draft} onChange={setDraft} />
          <div className="px-4 pb-4">
            <Button variant="primary" onClick={() => save(draft)}>
              Use these settings
            </Button>
          </div>
        </Card>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader
        title="Today"
        description={goal ? `Goal: ${goal.title}` : 'No particular goal: everything is in scope.'}
        actions={
          <>
            <Button onClick={() => setEditing((v) => !v)}>{editing ? 'Close settings' : 'Plan settings'}</Button>
            <ButtonLink variant="ghost" to="/study-plan">
              Study plan
            </ButtonLink>
            <Button variant="ghost" onClick={() => updateSettings({ plan: { ...plan, paused: !plan.paused } })}>
              {plan.paused ? 'Resume plan' : 'Pause plan'}
            </Button>
          </>
        }
      />
      {autoStart.error && (
        <Callout tone="warn" title="That activity could not be started">
          {autoStart.error}
        </Callout>
      )}
      {editing && (
        <Card>
          <PlanSettingsForm settings={plan} onChange={save} />
        </Card>
      )}
      {plan.paused || !daily ? (
        <Callout>The plan is paused. Nothing is due and nothing counts as missed. Resume it whenever you like.</Callout>
      ) : (
        <>
          <Card>
            <CardHeader title={`Plan for today · ${daily.budget} minutes`} />
            {daily.activities.length ? (
              <ul className="divide-y divide-line">
                {daily.activities.map((a) => (
                  <ActivityRow key={a.key} activity={a} status={activityStatus(a, today, content.knowledgeById)} />
                ))}
              </ul>
            ) : (
              <p className="p-4 text-sm text-muted">Nothing is planned for today.</p>
            )}
            <ul className="space-y-1 border-t border-line p-4 text-[13px] text-muted">
              {daily.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
            <div className="border-t border-line p-4">
              <PlanActionsHelp />
            </div>
          </Card>
          {daily.extra.length > 0 && (
            <Card>
              <CardHeader title="If you have more time" description="Optional. Nothing here is expected today." />
              <ul className="divide-y divide-line">
                {daily.extra.map((a) => (
                  <ActivityRow key={a.key} activity={a} optional />
                ))}
              </ul>
            </Card>
          )}
          <p className="text-[13px] text-muted">
            Finishing an activity is study, not proof of learning: what you can do on your own shows on the{' '}
            <Link to="/concepts" className="underline">
              concept pages
            </Link>
            .
          </p>
        </>
      )}
    </div>
  )
}
