/**
 * The preview of a validated proposal, with the learner's bounded edits (docs/AI_STUDY_PLAN_ARCHITECTURE.md,
 * "Import and preview"). Everything the coach wrote is shown as plain text and labelled as the
 * coach's; titles of activities are the Academy's own.
 */
import { useMemo } from 'react'
import { useApp } from '@/app/store'
import { GOAL_BY_ID } from '@/content/goals'
import type { MetaIndex } from '@/content/repository'
import { now } from '@/domain/clock'
import { planForDay, type DailyPlan } from '@/domain/plan/daily'
import { studyDayStart } from '@/domain/srs'
import {
  adoptProposal,
  canMove,
  move,
  removeOptional,
  setMinutesPerDay,
  setRequired,
  setStartDate,
  setStudyDays,
} from '@/domain/studyPlan/adopt'
import { WEEKDAYS, type Weekday } from '@/domain/studyPlan/constants'
import { WEEKDAY_LABEL } from './shared'
import { dayNumber, dayString, studyDate } from '@/domain/studyPlan/dates'
import type { Proposal } from '@/domain/studyPlan/schema'
import type { Issue, ValidationResult } from '@/domain/studyPlan/validate'
import { DEFAULT_PLAN_SETTINGS, type PlanSettings } from '@/domain/types'
import { Badge, Button, Callout, Card, CardHeader, Checkbox, Field, Input } from '@/ui/primitives'

const PURPOSE_LABEL: Record<string, string> = {
  learn: 'Learn',
  practise: 'Practise',
  retrieve: 'Retrieve',
  review: 'Review',
  apply: 'Apply',
  assess: 'Assess',
  project: 'Project',
}

export function IssueList({ title, issues, tone }: { title: string; issues: readonly Issue[]; tone: 'bad' | 'warn' }) {
  if (!issues.length) return null
  return (
    <Callout tone={tone} title={title}>
      <ul className="list-disc space-y-1 pl-5">
        {issues.map((i, n) => (
          <li key={`${i.code}-${n}`}>
            {i.message}
            {i.path ? <span className="text-muted"> ({i.path})</span> : null}
          </li>
        ))}
      </ul>
    </Callout>
  )
}

/** The plan Today would show on the plan's first study day, with and without the plan. */
function useEffectOnToday(result: ValidationResult, content: MetaIndex, plan: PlanSettings) {
  const attempts = useApp((s) => s.attempts)
  const events = useApp((s) => s.events)
  const settings = useApp((s) => s.settings)
  const projects = useApp((s) => s.projects)
  return useMemo(() => {
    if (!result.proposal || result.errors.length || !result.window) return undefined
    const today = dayNumber(studyDate(now())) ?? 0
    const first = result.window.studyDays.find((d) => d >= today) ?? result.window.start
    const [y, m, d] = dayString(first).split('-').map(Number) as [number, number, number]
    const dayStart = studyDayStart(new Date(y, m - 1, d, 12).getTime())
    const studyPlan = adoptProposal(result, { id: 'preview', now: Math.min(now(), dayStart) })
    const input = {
      content,
      attempts,
      events,
      settings: plan,
      goal: plan.goalId ? GOAL_BY_ID.get(plan.goalId) : undefined,
      interviewDate: settings.interviewDate,
      dailyReviewCap: settings.dailyReviewCap,
      dayStart,
      projects,
    }
    const titles = (p: DailyPlan) => p.activities.map((a) => ({ key: a.key, title: a.title, fromPlan: !!a.source }))
    return {
      date: dayString(first),
      without: titles(planForDay(input)),
      with: titles(planForDay({ ...input, studyPlan })),
    }
  }, [result, content, plan, attempts, events, settings.interviewDate, settings.dailyReviewCap, projects])
}

export function ProposalPreview({
  proposal,
  result,
  content,
  alsoMinutes,
  onAlsoMinutes,
  onChange,
}: {
  proposal: Proposal
  result: ValidationResult
  content: MetaIndex
  alsoMinutes: boolean
  onAlsoMinutes: (v: boolean) => void
  onChange: (p: Proposal) => void
}) {
  const settings = useApp((s) => s.settings)
  const { intent, time } = proposal
  const daily: PlanSettings = settings.plan ?? {
    ...DEFAULT_PLAN_SETTINGS,
    minutes: time.minutesPerDay,
    daysPerWeek: time.studyDays.length,
  }
  const effective: PlanSettings = alsoMinutes ? { ...daily, minutes: time.minutesPerDay } : daily
  const effect = useEffectOnToday(result, content, effective)
  const byId = new Map(result.activities.map((a) => [a.id, a]))
  const ordered = [...proposal.activities].sort((a, b) => a.order - b.order)
  const end = result.window ? dayString(result.window.end - 1) : undefined
  const goal = intent.goalId ? GOAL_BY_ID.get(intent.goalId) : undefined
  const required = result.activities.filter((a) => a.required)
  const toggleDay = (d: Weekday, on: boolean) =>
    onChange(setStudyDays(proposal, on ? [...time.studyDays, d] : time.studyDays.filter((x) => x !== d)))

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title={intent.title} description={intent.objective} />
        <dl className="grid grid-cols-1 gap-x-6 gap-y-2 px-4 pb-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted">Dates</dt>
            <dd>
              {time.startDate}
              {end ? ` to ${end}` : ''} · {time.days} days
            </dd>
          </div>
          <div>
            <dt className="text-muted">Study days</dt>
            <dd>
              {WEEKDAYS.filter((d) => time.studyDays.includes(d))
                .map((d) => WEEKDAY_LABEL[d])
                .join(', ')}{' '}
              · about {time.minutesPerDay} min a day
            </dd>
          </div>
          <div>
            <dt className="text-muted">Activities</dt>
            <dd>
              {result.activities.length} ({required.length} required)
            </dd>
          </div>
          <div>
            <dt className="text-muted">Goal</dt>
            <dd>{goal ? goal.title : intent.goalId ? intent.goalId : 'Not named'}</dd>
          </div>
          {intent.focusConcepts.length > 0 && (
            <div className="sm:col-span-2">
              <dt className="text-muted">Focus</dt>
              <dd>{intent.focusConcepts.map((c) => content.knowledgeById.get(c)?.title ?? c).join(', ')}</dd>
            </div>
          )}
        </dl>
      </Card>

      <IssueList title="This proposal cannot be adopted yet" issues={result.errors} tone="bad" />
      <IssueList title="Worth checking before you adopt" issues={result.warnings} tone="warn" />

      {(intent.rationale || intent.assumptions?.length || intent.uncertainties?.length) && (
        <Card>
          <CardHeader
            title="The coach’s reasoning"
            description="Written by your AI coach. The Academy has not checked it; your records stay the only evidence."
          />
          <div className="space-y-2 px-4 pb-4 text-sm">
            {intent.rationale && <p className="whitespace-pre-line">{intent.rationale}</p>}
            {!!intent.assumptions?.length && (
              <div>
                <p className="font-medium">Assumptions</p>
                <ul className="list-disc pl-5">
                  {intent.assumptions.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              </div>
            )}
            {!!intent.uncertainties?.length && (
              <div>
                <p className="font-medium">Uncertain</p>
                <ul className="list-disc pl-5">
                  {intent.uncertainties.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </Card>
      )}

      <Card>
        <CardHeader title="Adjust before adopting" description="Every change is checked again straight away." />
        <div className="grid gap-4 px-4 pb-4 sm:grid-cols-2">
          <Field label="Start date">
            <Input
              type="date"
              value={time.startDate}
              onChange={(e) => e.target.value && onChange(setStartDate(proposal, e.target.value))}
            />
          </Field>
          <Field label="Minutes on a study day" hint="For this plan.">
            <Input
              type="number"
              min={5}
              max={480}
              value={time.minutesPerDay}
              onChange={(e) => {
                const v = Math.round(Number(e.target.value))
                if (v >= 5 && v <= 480) onChange(setMinutesPerDay(proposal, v))
              }}
            />
          </Field>
          <fieldset className="sm:col-span-2">
            <legend className="mb-1 text-[13px] font-medium">Study days</legend>
            <div className="flex flex-wrap gap-3">
              {WEEKDAYS.map((d) => (
                <Checkbox
                  key={d}
                  checked={time.studyDays.includes(d)}
                  disabled={time.studyDays.length === 1 && time.studyDays.includes(d)}
                  onChange={(on) => toggleDay(d, on)}
                >
                  {WEEKDAY_LABEL[d]}
                </Checkbox>
              ))}
            </div>
          </fieldset>
          {settings.plan && settings.plan.minutes !== time.minutesPerDay && (
            <div className="sm:col-span-2">
              <Checkbox checked={alsoMinutes} onChange={onAlsoMinutes}>
                Also set my daily time to {time.minutesPerDay} minutes (now {settings.plan.minutes}). Without this,
                Today keeps {settings.plan.minutes} minutes and fits the plan into them.
              </Checkbox>
            </div>
          )}
          {!settings.plan && (
            <p className="text-sm text-muted sm:col-span-2">
              You have no daily plan yet. Adopting also sets one up with {time.minutesPerDay} minutes on{' '}
              {time.studyDays.length} days a week; you can change it in Today.
            </p>
          )}
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Activities"
          description="In order. Required ones first each day; optional ones if there is time."
        />
        <ol className="divide-y divide-line">
          {ordered.map((a, i) => {
            const resolved = byId.get(a.id)
            return (
              <li key={a.id} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="text-muted">{i + 1}.</span>
                      <Badge tone={a.required ? 'info' : 'neutral'}>{a.required ? 'Required' : 'Optional'}</Badge>
                      <Badge>{PURPOSE_LABEL[a.purpose] ?? a.purpose}</Badge>
                      <span className="text-muted">
                        about {a.minutes} min
                        {resolved?.academyMinutes !== undefined && resolved.academyMinutes !== a.minutes
                          ? ` (the Academy estimates ${resolved.academyMinutes})`
                          : ''}
                      </span>
                    </div>
                    <p className="mt-1 font-medium">{resolved?.title ?? `Activity ${a.id} (not found)`}</p>
                    {a.why && <p className="mt-0.5 text-[13px] text-muted">Coach: {a.why}</p>}
                    {!!a.prerequisites?.length && (
                      <p className="mt-0.5 text-[13px] text-muted">
                        After:{' '}
                        {a.prerequisites
                          .map((p) => {
                            const idx = ordered.findIndex((x) => x.id === p)
                            return idx >= 0 ? `${idx + 1}` : p
                          })
                          .join(', ')}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={!canMove(proposal, a.id, -1)}
                      onClick={() => onChange(move(proposal, a.id, -1))}
                      aria-label={`Move activity ${i + 1} up`}
                    >
                      Up
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={!canMove(proposal, a.id, 1)}
                      onClick={() => onChange(move(proposal, a.id, 1))}
                      aria-label={`Move activity ${i + 1} down`}
                    >
                      Down
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => onChange(setRequired(proposal, a.id, !a.required))}
                      aria-label={`${a.required ? 'Make optional' : 'Make required'}: activity ${i + 1}`}
                    >
                      {a.required ? 'Make optional' : 'Make required'}
                    </Button>
                    {!a.required && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => onChange(removeOptional(proposal, a.id))}
                        aria-label={`Remove activity ${i + 1}`}
                      >
                        Remove
                      </Button>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </ol>
      </Card>

      {effect && (
        <Card>
          <CardHeader
            title={`Effect on Today (${effect.date})`}
            description="What stays: repair, due reviews, moved work and interview practice keep their places; nothing is added to your records."
          />
          <div className="grid gap-4 px-4 pb-4 text-sm sm:grid-cols-2">
            <div>
              <p className="font-medium">Without the plan</p>
              <ul className="mt-1 list-disc pl-5">
                {effect.without.map((a) => (
                  <li key={a.key}>{a.title}</li>
                ))}
                {!effect.without.length && <li className="text-muted">Nothing planned</li>}
              </ul>
            </div>
            <div>
              <p className="font-medium">With the plan</p>
              <ul className="mt-1 list-disc pl-5">
                {effect.with.map((a) => (
                  <li key={a.key}>
                    {a.title}
                    {a.fromPlan ? <span className="text-muted"> (study plan)</span> : null}
                  </li>
                ))}
                {!effect.with.length && <li className="text-muted">Nothing planned</li>}
              </ul>
            </div>
          </div>
        </Card>
      )}
    </div>
  )
}
