/**
 * The guided Home (docs/PART8_2_PLAN.md, section 5.2): one thing to continue, today's plan by
 * purpose, the goal, and the AI Coach. Everything comes from existing sources: the learner's
 * stored work and the daily plan. No new recommendation, no invented percentage, no streak.
 */
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useOnboardingClosed } from '@/app/onboardingFlag'
import { updateSettings, useApp, useMeta } from '@/app/store'
import { useSyncStatus } from '@/app/sync/status'
import { GOAL_BY_ID } from '@/content/goals'
import { now } from '@/domain/clock'
import { unfinishedWork, type ContinueItem } from '@/domain/guided/continue'
import { isNewProfile } from '@/domain/guided/onboarding'
import { TODAY_GROUP, TODAY_GROUP_LABEL, TODAY_GROUP_ORDER } from '@/domain/guided/hubs'
import { PLAN_KIND_LABEL } from '@/domain/plan/daily'
import type { CoachSettings } from '@/domain/types'
import { formatDate } from '@/ui/labels'
import { Badge, Button, ButtonLink, Card, CardHeader, Collapsible, PageHeader } from '@/ui/primitives'
import { ActivityRow, PlanActionsHelp } from '../plan/ActivityRow'
import { PlanSettingsForm } from '../plan/PlanSettingsForm'
import { useTodayPlan, type TodayPlan } from '../plan/useTodayProgress'
import { nextStepPrompt } from '@/domain/guided/handoff'
import { academyLink } from '@/ui/academyLink'
import { CopyForCoach } from '@/ui/CopyForCoach'

function when(at: number, t: number): string {
  const days = Math.floor((t - at) / 86_400_000)
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`
}

function ContinueCard({ unfinished, today }: { unfinished: ContinueItem[]; today: TodayPlan | undefined }) {
  const plan = useApp((s) => s.settings.plan)
  // The guide is offered only to a new profile that has not closed it; anyone else gets the full form.
  const isNew = useApp(isNewProfile)
  const guideClosed = useOnboardingClosed()
  const setup = isNew && !guideClosed ? '/get-started' : '/plan'
  const t = now()
  const first = unfinished[0]
  const next = today?.progress.next

  let body: React.ReactNode
  if (first) {
    body = (
      <>
        <div className="min-w-0">
          <p className="text-[13px] text-muted">
            {first.label} · last worked on {when(first.at, t)}
          </p>
          <h2 className="text-lg font-semibold">{first.title}</h2>
          {first.progress && <p className="mt-0.5 text-[13px] text-muted">{first.progress}</p>}
        </div>
        <ButtonLink variant="primary" icon="play" to={first.route}>
          Resume
        </ButtonLink>
      </>
    )
  } else if (next) {
    const started = today.status(next) === 'started'
    body = (
      <>
        <div className="min-w-0">
          <p className="text-[13px] text-muted">
            Next in today’s plan · {PLAN_KIND_LABEL[next.kind]}, about {next.minutes} min (an estimate)
          </p>
          <h2 className="text-lg font-semibold">{next.title}</h2>
          <p className="mt-0.5 text-[13px] text-muted">{next.reason}</p>
        </div>
        <ButtonLink variant="primary" icon="play" to={`/plan?start=${encodeURIComponent(next.key)}`}>
          {started ? 'Continue' : 'Start'}
        </ButtonLink>
      </>
    )
  } else if (!plan) {
    body = (
      <>
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">Set up your plan (about a minute)</h2>
          <p className="mt-0.5 text-[13px] text-muted">
            Choose a goal and the time you have, and the Academy suggests a short list for each study day. Or browse
            freely: nothing requires a plan.
          </p>
        </div>
        <span className="flex flex-wrap gap-2">
          <ButtonLink variant="primary" to={setup}>
            Set up your plan
          </ButtonLink>
          <ButtonLink to="/learn">Browse instead</ButtonLink>
        </span>
      </>
    )
  } else {
    body = (
      <>
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">
            {plan.paused ? 'Your plan is paused' : 'Nothing left in today’s plan'}
          </h2>
          <p className="mt-0.5 text-[13px] text-muted">
            {plan.paused
              ? 'Nothing is due and nothing counts as missed. Resume it on the Today page whenever you like.'
              : 'Everything planned for today is settled. Anything more is optional.'}
          </p>
        </div>
        <span className="flex flex-wrap gap-2">
          <ButtonLink to="/plan">Today</ButtonLink>
          <ButtonLink to="/learn">Browse</ButtonLink>
        </span>
      </>
    )
  }

  return (
    <Card className="border-accent p-4 sm:p-5">
      <p className="text-xs font-semibold tracking-wide text-accent uppercase">Continue learning</p>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-3">{body}</div>
      {unfinished.length > 1 && (
        <div className="mt-3 border-t border-line pt-3">
          <p className="text-[13px] font-medium">Also unfinished</p>
          <ul className="mt-1 space-y-1 text-[13px]">
            {unfinished.slice(1, 4).map((i) => (
              <li key={i.key}>
                <Link to={i.route} className="underline">
                  {i.title}
                </Link>{' '}
                <span className="text-muted">
                  · {i.label}
                  {i.progress ? `, ${i.progress}` : ''}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  )
}

function TodayCard({ today }: { today: TodayPlan }) {
  const { daily, progress } = today
  const groups = TODAY_GROUP_ORDER.map((g) => ({
    g,
    rows: daily.activities.filter((a) => TODAY_GROUP[a.kind] === g),
  })).filter((x) => x.rows.length > 0)
  return (
    <Card>
      <CardHeader
        title="Today’s learning"
        description={`${progress.done} of ${progress.total} done · ${daily.budget} minutes planned`}
        actions={
          <ButtonLink size="sm" to="/plan">
            Full plan
          </ButtonLink>
        }
      />
      {groups.length ? (
        groups.map(({ g, rows }) => (
          <section key={g} aria-labelledby={`today-${g}`} className="border-t border-line">
            <h3 id={`today-${g}`} className="px-4 pt-3 text-xs font-semibold tracking-wide text-muted uppercase">
              {TODAY_GROUP_LABEL[g]}
            </h3>
            <ul className="divide-y divide-line">
              {rows.map((a) => (
                <ActivityRow key={a.key} activity={a} status={today.status(a)} />
              ))}
            </ul>
          </section>
        ))
      ) : (
        <p className="p-4 text-sm text-muted">Nothing is planned for today.</p>
      )}
      {daily.extra.length > 0 && (
        <p className="border-t border-line px-4 py-3 text-[13px] text-muted">
          Optional: {daily.extra.length} more on the{' '}
          <Link to="/plan" className="underline">
            Today page
          </Link>{' '}
          if you have more time. None of it is expected.
        </p>
      )}
      <div className="border-t border-line p-4">
        <PlanActionsHelp />
      </div>
    </Card>
  )
}

function GoalCard() {
  const settings = useApp((s) => s.settings)
  const plan = settings.plan
  const [editing, setEditing] = useState(false)
  if (!plan) return null
  const goal = plan.goalId ? GOAL_BY_ID.get(plan.goalId) : undefined
  return (
    <Card>
      <CardHeader
        title="Your goal"
        actions={
          <Button
            size="sm"
            aria-expanded={editing}
            aria-controls="home-goal-editor"
            onClick={() => setEditing((v) => !v)}
          >
            {editing ? 'Close' : 'Edit'}
          </Button>
        }
      />
      <dl className="grid gap-x-6 gap-y-1 px-4 pb-4 text-[13px] sm:grid-cols-2">
        <div>
          <dt className="inline text-muted">Goal: </dt>
          <dd className="inline">{goal?.title ?? 'None: everything is in scope'}</dd>
        </div>
        <div>
          <dt className="inline text-muted">Time: </dt>
          <dd className="inline">
            {plan.minutes} minutes a day, {plan.daysPerWeek} days a week
          </dd>
        </div>
        {settings.interviewDate && (
          <div>
            <dt className="inline text-muted">Interview: </dt>
            <dd className="inline">{formatDate(Date.parse(`${settings.interviewDate}T09:00:00`))}</dd>
          </div>
        )}
        {plan.paused && (
          <div>
            <dt className="sr-only">State</dt>
            <dd>
              <Badge>Plan paused</Badge>
            </dd>
          </div>
        )}
        <div className="sm:col-span-2">
          <dt className="inline text-muted">Study plan: </dt>
          <dd className="inline">
            {settings.studyPlan && settings.studyPlan.status !== 'completed' ? (
              <>
                {settings.studyPlan.title}
                {settings.studyPlan.status === 'paused' ? ' (paused)' : ''} · <Link to="/study-plan">Open</Link>
              </>
            ) : (
              <Link to="/study-plan">Import a plan from your coach</Link>
            )}
          </dd>
        </div>
      </dl>
      {editing && (
        <div id="home-goal-editor" className="border-t border-line">
          <p className="px-4 pt-3 text-[13px] text-muted">
            The same settings as on the Today page. Changes are saved as you make them.
          </p>
          <PlanSettingsForm settings={plan} onChange={(next) => updateSettings({ plan: next })} />
        </div>
      )}
    </Card>
  )
}

const CLIENT_LABEL: Record<NonNullable<CoachSettings['preferredClient']>, string> = {
  claude: 'Claude',
  chatgpt: 'ChatGPT',
  other: 'another AI client',
  manual: 'manual export only',
}

/** Only for a learner who chose an AI client; the Academy works the same without one. */
function CoachCard() {
  const coach = useApp((s) => s.settings.coach)
  const sync = useSyncStatus()
  const client = coach?.preferredClient
  const plan = useApp((s) => s.settings.plan)
  const goal = plan?.goalId ? GOAL_BY_ID.get(plan.goalId)?.title : undefined
  if (!client || client === 'manual') return null
  const syncState = !sync.available
    ? 'not available on this site'
    : !sync.account
      ? 'not signed in'
      : sync.enabled
        ? 'on'
        : 'off'
  const sharing = !sync.available ? 'not available' : coach?.shareWithConnector ? 'on (this device)' : 'off'
  return (
    <Card>
      <CardHeader
        title="AI Coach"
        actions={
          <ButtonLink size="sm" to="/coach">
            Open the Coach page
          </ButtonLink>
        }
      />
      <dl className="space-y-1 px-4 pb-4 text-[13px]">
        <div>
          <dt className="inline text-muted">Your AI client: </dt>
          <dd className="inline">{CLIENT_LABEL[client]}</dd>
        </div>
        <div>
          <dt className="inline text-muted">Cloud sync: </dt>
          <dd className="inline">{syncState}</dd>
        </div>
        <div>
          <dt className="inline text-muted">Sharing with the connector: </dt>
          <dd className="inline">{sharing}</dd>
        </div>
      </dl>
      <p className="border-t border-line px-4 py-3 text-[13px] text-muted">
        This page cannot see your AI client. Ask your coach in your own client; the Coach page has the setup and an
        export to paste instead.
      </p>
      <div className="border-t border-line px-4 py-3">
        <CopyForCoach
          label="Copy for my Coach: what should I study next?"
          build={() =>
            nextStepPrompt(academyLink, {
              ...(plan ? { minutes: plan.minutes } : {}),
              ...(goal ? { goal } : {}),
            })
          }
        />
      </div>
    </Card>
  )
}

export function HomePage() {
  const meta = useMeta()
  const sessions = useApp((s) => s.sessions)
  const designs = useApp((s) => s.designs)
  const projects = useApp((s) => s.projects)
  const events = useApp((s) => s.events)
  const attempts = useApp((s) => s.attempts)
  const today = useTodayPlan()
  const unfinished = useMemo(
    () =>
      unfinishedWork(
        {
          sessions,
          designs,
          projects,
          events,
          attempts,
          lessonById: meta.lessonById,
          designById: meta.designById,
          incidentById: meta.incidentById,
          projectById: meta.projectById,
        },
        now(),
      ),
    [sessions, designs, projects, events, attempts, meta],
  )

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title="Home" description="Pick up where you left off, or start today’s next activity." />
      <ContinueCard unfinished={unfinished} today={today} />
      {today && <TodayCard today={today} />}
      <GoalCard />
      <CoachCard />
      <Collapsible title="Details">
        <p className="px-3 pb-3 text-[13px] text-muted">
          Statistics, charts and module mastery are on the{' '}
          <Link to="/dashboard" className="underline">
            Dashboard
          </Link>{' '}
          and under{' '}
          <Link to="/progress" className="underline">
            My Progress
          </Link>
          .
        </p>
      </Collapsible>
    </div>
  )
}
