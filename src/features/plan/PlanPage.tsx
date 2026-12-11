import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { recordEvents, updateSettings, useApp, useMeta } from '@/app/store'
import { CURRICULUM } from '@/content/curriculum'
import { GOAL_BY_ID, GOALS } from '@/content/goals'
import { newId, now } from '@/domain/clock'
import { TARGET_ROLE_LABEL, TARGET_ROLES } from '@/domain/content/goal'
import {
  ACTIVITY_STATUS_LABEL,
  activityStatus,
  PLAN_KIND_LABEL,
  planForDay,
  type ActivityStatus,
  type PlanActivity,
} from '@/domain/plan/daily'
import { studyDayStart } from '@/domain/srs'
import { PROJECT_BLOCK_MINUTES } from '@/domain/projects/plan'
import { DEFAULT_PLAN_SETTINGS, type LearningEvent, type PlanActivityKind, type PlanSettings } from '@/domain/types'
import {
  Badge,
  Button,
  Callout,
  Card,
  CardHeader,
  Checkbox,
  Collapsible,
  Field,
  Input,
  PageHeader,
  Segmented,
  Select,
  Textarea,
  type Tone,
} from '@/ui/primitives'
import { useRunTarget } from '../concepts/useConceptActions'
import { startPractice, startWeakness } from '../session/create'

const BUDGETS = [15, 30, 45, 60, 90, 120] as const
const STATUS_TONE: Record<ActivityStatus, Tone> = {
  todo: 'neutral',
  started: 'info',
  done: 'ok',
  skipped: 'neutral',
  postponed: 'neutral',
}
const PREFERABLE: PlanActivityKind[] = [
  'practice',
  'new-concept',
  'delayed-check',
  'transfer',
  'module-practice',
  'rehearsal',
]

function record(type: LearningEvent['type'], activity: PlanActivity, reason?: string) {
  recordEvents([
    {
      id: newId(),
      type,
      at: now(),
      activity: activity.key,
      ...(activity.conceptId ? { conceptId: activity.conceptId.split('#')[0]! } : {}),
      ...(reason?.trim() ? { reason: reason.trim() } : {}),
    },
  ])
}

/** Starts what a planned activity points to. */
function useStartActivity() {
  const navigate = useNavigate()
  const { run, error } = useRunTarget()
  const [own, setOwn] = useState<string | null>(null)
  const start = (a: PlanActivity) => {
    setOwn(null)
    const t = a.target
    if (t.kind === 'reviews') {
      const r = startWeakness(t.count)
      if (r.ok) navigate(`/session/${r.session.id}`)
      else setOwn(r.reason)
    } else if (t.kind === 'module') {
      const r = startPractice(
        { module: t.module, subtopic: t.subtopic, count: t.count, includeOpen: false },
        'immediate',
      )
      if (r.ok) navigate(`/session/${r.session.id}`)
      else setOwn(r.reason)
    } else if (t.kind === 'mock') navigate('/interviews')
    else if (t.kind === 'project') navigate(t.route)
    else run(t, a.title)
  }
  return { start, error: own ?? error }
}

function ActivityRow({
  activity,
  status,
  optional,
}: {
  activity: PlanActivity
  status?: ActivityStatus
  optional?: boolean
}) {
  const { start, error } = useStartActivity()
  const [skipping, setSkipping] = useState(false)
  const [reason, setReason] = useState('')
  const closed = status === 'done' || status === 'skipped' || status === 'postponed'
  const manual = activity.target.kind === 'primer' || activity.target.kind === 'concept' || activity.target.kind === 'project'
  return (
    <li className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <Badge>{PLAN_KIND_LABEL[activity.kind]}</Badge>
            <span className="text-muted">about {activity.minutes} min</span>
            {activity.carried && <Badge tone="info">Moved from an earlier day</Badge>}
            {status && status !== 'todo' && <Badge tone={STATUS_TONE[status]}>{ACTIVITY_STATUS_LABEL[status]}</Badge>}
          </div>
          <p className={`mt-1 font-medium ${closed ? 'text-muted' : ''}`}>{activity.title}</p>
          <p className="mt-0.5 text-[13px] text-muted">{activity.reason}</p>
        </div>
        {!closed && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant={optional ? 'secondary' : 'primary'} onClick={() => start(activity)}>
              {status === 'started' ? 'Continue' : 'Start'}
            </Button>
            {!optional && (
              <>
                {manual && (
                  <Button size="sm" onClick={() => record('plan-activity-completed', activity)}>
                    Mark done
                  </Button>
                )}
                <Button size="sm" variant="ghost" onClick={() => record('plan-activity-replaced', activity)}>
                  Replace
                </Button>
                <Button size="sm" variant="ghost" onClick={() => record('plan-activity-postponed', activity)}>
                  Tomorrow
                </Button>
                {!skipping && (
                  <Button size="sm" variant="ghost" onClick={() => setSkipping(true)}>
                    Skip
                  </Button>
                )}
              </>
            )}
          </div>
        )}
      </div>
      {skipping && !closed && (
        <div className="mt-3">
          <Textarea
            placeholder="Why? (optional, for your own record)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            aria-label="Reason for skipping"
          />
          <div className="mt-2 flex gap-2">
            <Button size="sm" variant="primary" onClick={() => record('plan-activity-skipped', activity, reason)}>
              Skip it today
            </Button>
            <Button size="sm" onClick={() => setSkipping(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
      {error && (
        <Callout tone="warn" className="mt-3">
          {error}
        </Callout>
      )}
    </li>
  )
}

/** The optional project block: one project, a length within the daily minutes, and what it costs. */
function ProjectBlockSettings({ settings, onChange }: { settings: PlanSettings; onChange: (next: PlanSettings) => void }) {
  const projects = useMeta().projects
  const block = settings.project
  const [custom, setCustom] = useState(Boolean(block && !(PROJECT_BLOCK_MINUTES as readonly number[]).includes(block.minutes)))
  const setBlock = (next: PlanSettings['project']) => {
    const { project: _old, ...rest } = settings
    onChange(next ? { ...rest, project: next } : rest)
  }
  const clamp = (m: number) => Math.min(480, Math.max(5, Math.round(m)))
  const rest = block ? settings.minutes - block.minutes : settings.minutes
  return (
    <div className="space-y-2 sm:col-span-2">
      <p className="text-[13px] font-medium">Project block</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Project" hint="Optional. Work on one engineering project in your own environment, one step at a time.">
          <Select
            value={block?.projectId ?? ''}
            onChange={(e) => setBlock(e.target.value ? { projectId: e.target.value, minutes: block?.minutes ?? Math.min(30, settings.minutes) } : undefined)}
          >
            <option value="">No project block</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </Select>
        </Field>
        {block && (
          <Field label="Block length (minutes)">
            <div className="flex gap-2">
              <Select
                value={custom ? 'custom' : String(block.minutes)}
                onChange={(e) => {
                  if (e.target.value === 'custom') setCustom(true)
                  else {
                    setCustom(false)
                    setBlock({ ...block, minutes: Number(e.target.value) })
                  }
                }}
              >
                {PROJECT_BLOCK_MINUTES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
                <option value="custom">Custom</option>
              </Select>
              {custom && (
                <Input
                  type="number"
                  min={5}
                  max={480}
                  aria-label="Custom block length in minutes"
                  value={block.minutes}
                  onChange={(e) => Number.isFinite(Number(e.target.value)) && setBlock({ ...block, minutes: clamp(Number(e.target.value)) })}
                />
              )}
            </div>
          </Field>
        )}
      </div>
      {block && (
        <p className="text-xs text-muted">
          {rest >= 0
            ? `The block takes ${block.minutes} of your ${settings.minutes} minutes, leaving about ${rest} for everything else. Repair and due reviews still come first, so on a day with many reviews the block may not fit; the plan will say so.`
            : `The block is longer than your ${settings.minutes} daily minutes, so it will only be offered as optional. Shorten it or add minutes.`}{' '}
          Project work is study in your own environment: it never counts as evidence of what you know.
        </p>
      )}
    </div>
  )
}

/** Edits plan settings through `onChange`: saved at once when editing a plan, kept as a draft while setting one up. */
function PlanSettingsForm({ settings, onChange }: { settings: PlanSettings; onChange: (next: PlanSettings) => void }) {
  const interviewDate = useApp((s) => s.settings.interviewDate)
  const set = (patch: Partial<PlanSettings>) => onChange({ ...settings, ...patch })
  const setGoal = (goalId: string) => {
    const { goalId: _old, ...rest } = settings
    onChange(goalId ? { ...rest, goalId } : rest)
  }
  const toggle = <T,>(list: readonly T[], value: T, on: boolean): T[] =>
    on ? [...new Set([...list, value])] : list.filter((v) => v !== value)
  return (
    <div className="grid gap-4 p-4 sm:grid-cols-2">
      <Field
        label="Goal"
        hint={settings.goalId ? GOAL_BY_ID.get(settings.goalId)?.summary : 'No goal: everything is in scope.'}
      >
        <Select value={settings.goalId ?? ''} onChange={(e) => setGoal(e.target.value)}>
          <option value="">No particular goal</option>
          {GOALS.map((g) => (
            <option key={g.id} value={g.id}>
              {g.title}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Interview date" hint="Optional. Interview goals count the days to it.">
        <Input
          type="date"
          value={interviewDate ?? ''}
          onChange={(e) => updateSettings({ interviewDate: e.target.value || undefined })}
        />
      </Field>
      <div>
        <p className="mb-1 text-[13px] font-medium">Minutes on a study day</p>
        <Segmented
          label="Minutes on a study day"
          value={settings.minutes}
          options={BUDGETS.map((m) => ({ value: m, label: String(m) }))}
          onChange={(minutes) => set({ minutes })}
        />
      </div>
      <Field label="Study days a week">
        <Select value={settings.daysPerWeek} onChange={(e) => set({ daysPerWeek: Number(e.target.value) })}>
          {[1, 2, 3, 4, 5, 6, 7].map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Target role" hint="Sets how deep new material goes. It is your choice, not a rating of you.">
        <Select
          value={settings.targetRole ?? 'senior'}
          onChange={(e) => set({ targetRole: e.target.value as NonNullable<PlanSettings['targetRole']> })}
        >
          {TARGET_ROLES.map((r) => (
            <option key={r} value={r}>
              {TARGET_ROLE_LABEL[r]}
            </option>
          ))}
        </Select>
      </Field>
      <div>
        <p className="mb-1 text-[13px] font-medium">Theory and practice</p>
        <Segmented
          label="Theory and practice"
          value={settings.balance}
          options={[
            { value: 'theory', label: 'More theory' },
            { value: 'balanced', label: 'Balanced' },
            { value: 'practice', label: 'More practice' },
          ]}
          onChange={(balance) => set({ balance })}
        />
      </div>
      <div>
        <p className="mb-1 text-[13px] font-medium">Foundations</p>
        <Segmented
          label="Foundations"
          value={settings.foundations}
          options={[
            { value: 'skip', label: 'Skip' },
            { value: 'as-needed', label: 'When a prerequisite needs it' },
            { value: 'include', label: 'Include' },
          ]}
          onChange={(foundations) => set({ foundations })}
        />
      </div>
      <Collapsible title={`Preferred activities (${settings.preferred.length})`}>
        <div className="space-y-1.5">
          {PREFERABLE.map((k) => (
            <Checkbox
              key={k}
              checked={settings.preferred.includes(k)}
              onChange={(on) => set({ preferred: toggle(settings.preferred, k, on) })}
            >
              {PLAN_KIND_LABEL[k]}
            </Checkbox>
          ))}
        </div>
      </Collapsible>
      <ProjectBlockSettings settings={settings} onChange={onChange} />
      <Collapsible title={`Priority technologies (${settings.priorities.length})`} className="sm:col-span-2">
        <div className="grid gap-1.5 sm:grid-cols-3">
          {CURRICULUM.map((m) => (
            <Checkbox
              key={m.id}
              checked={settings.priorities.includes(m.id)}
              onChange={(on) => set({ priorities: toggle(settings.priorities, m.id as string, on) })}
            >
              {m.short}
            </Checkbox>
          ))}
        </div>
      </Collapsible>
    </div>
  )
}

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
          })
        : undefined,
    [content, attempts, events, plan, goal, settings.interviewDate, settings.dailyReviewCap, dayStart, projects],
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
