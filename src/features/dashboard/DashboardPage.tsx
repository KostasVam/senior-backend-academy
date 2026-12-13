import { useEffect } from 'react'
import { Link } from 'react-router'
import { useApp, useMeta, useDerived } from '@/app/store'
import { CURRICULUM, moduleDef } from '@/content/curriculum'
import { weeklyTrend } from '@/domain/analytics/selectors'
import { sessionRoute } from '@/domain/guided/continue'
import { now } from '@/domain/clock'
import { mark } from '@/domain/perf'
import { PLAN_KIND_LABEL } from '@/domain/plan/daily'
import { recommend } from '@/domain/sessions/recommend'
import { isDue } from '@/domain/srs'
import { BarList } from '@/ui/charts/BarList'
import { ChartFrame } from '@/ui/charts/ChartFrame'
import { LineChart } from '@/ui/charts/LineChart'
import { CONFIDENCE_LABEL, formatDate, formatDuration, percent } from '@/ui/labels'
import { MasteryBadge } from '@/ui/MasteryBadge'
import { Badge, ButtonLink, Callout, Card, CardHeader, EmptyState, Meter, PageHeader, Stat } from '@/ui/primitives'
import { useTodayProgress } from '../plan/useTodayProgress'

export function DashboardPage() {
  const content = useMeta()
  const derived = useDerived()
  // For scripts/measure-startup.ts: the first time the dashboard has rendered with progress.
  useEffect(() => mark('dashboard-ready'), [])
  const sessions = useApp((s) => s.sessions)
  const settings = useApp((s) => s.settings)
  const t = now()
  // With a daily plan, the dashboard shows the plan's next activity, so there is one recommendation.
  const planSettings = settings.plan
  const today = useTodayProgress()
  const { mastery, summary, reviews, history } = derived
  const track = content.tracks.find((tr) => tr.id === settings.activeTrackId) ?? content.tracks[0]
  const next = recommend({ attempts: derived.attempts, reviews, weaknesses: derived.weaknesses, mastery, track, now: t })
  const active = Object.values(sessions)
    .filter((s) => s.status === 'active')
    .sort((a, b) => b.updatedAt - a.updatedAt)
  const due = [...reviews.values()].filter((r) => isDue(r, t) && content.questionById.has(r.itemId)).length
  const dueWeek = [...reviews.values()].filter((r) => r.dueAt > t && r.dueAt < t + 7 * 86_400_000 && content.questionById.has(r.itemId)).length
  const modules = CURRICULUM.map((m) => ({ m, mm: mastery.modules.get(m.id) })).filter((r): r is { m: (typeof CURRICULUM)[number]; mm: NonNullable<typeof r.mm> } => Boolean(r.mm))
  const tested = modules.filter((r) => r.mm.itemsAttempted > 0)
  const weakest = [...tested]
    .filter((r) => r.mm.state !== 'strong')
    .sort((a, b) => a.mm.mastery - b.mm.mastery)
    .slice(0, 3)
  // A module is never listed as both strongest and needing work, and nothing at 0% is "strong".
  const strongest = [...tested]
    .filter((r) => r.mm.mastery > 0 && !weakest.includes(r))
    .sort((a, b) => b.mm.mastery - a.mm.mastery)
    .slice(0, 3)
  const recentMistakes = [...history.values()]
    .filter((h) => !h.lastCorrect && h.last.itemKind === 'question')
    .sort((a, b) => b.last.answeredAt - a.last.answeredAt)
    .slice(0, 6)
  const trend = weeklyTrend(derived.attempts, t)
  const timeByModule = CURRICULUM.map((m) => ({
    m,
    ms: derived.attempts.filter((a) => a.module === m.id && a.itemKind !== 'flashcard').reduce((s, a) => s + a.activeMs, 0),
  }))
    .filter((r) => r.ms > 0)
    .sort((a, b) => b.ms - a.ms)
    .slice(0, 6)
  const maxTime = Math.max(1, ...timeByModule.map((r) => r.ms))
  const daysToInterview = settings.interviewDate ? Math.ceil((Date.parse(`${settings.interviewDate}T09:00:00`) - t) / 86_400_000) : null
  const firstRun = derived.attempts.length === 0

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description="Where you stand, what is due, and what to do next. Scores are learning indicators, not predictions of interview outcomes."
        actions={
          daysToInterview !== null && daysToInterview >= 0 ? (
            <Badge tone="accent">
              Interview in {daysToInterview} day{daysToInterview === 1 ? '' : 's'}
            </Badge>
          ) : undefined
        }
      />

      {today ? (
        <Card className="mb-6 border-accent p-4 sm:p-5">
          <p className="text-xs font-semibold tracking-wide text-accent uppercase">
            Today’s plan · {today.done} of {today.total} done
          </p>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
            <div className="max-w-2xl min-w-0">
              {today.next ? (
                <>
                  <h2 className="text-lg font-semibold">{today.next.title}</h2>
                  <p className="mt-0.5 text-[13px] text-muted">
                    {PLAN_KIND_LABEL[today.next.kind]}, about {today.next.minutes} min. {today.next.reason}
                  </p>
                </>
              ) : (
                <>
                  <h2 className="text-lg font-semibold">Nothing left in today’s plan</h2>
                  <p className="mt-0.5 text-[13px] text-muted">
                    {today.total ? 'Every planned activity is settled. More is optional.' : 'Your plan has no activities for today.'}
                  </p>
                </>
              )}
            </div>
            {today.next ? (
              <div className="flex flex-wrap gap-2">
                <ButtonLink variant="primary" icon="play" to={`/plan?start=${encodeURIComponent(today.next.key)}`}>
                  Start
                </ButtonLink>
                <ButtonLink to="/plan">See today’s plan</ButtonLink>
              </div>
            ) : (
              <ButtonLink to="/plan">See the plan</ButtonLink>
            )}
          </div>
        </Card>
      ) : (
        <Card className="mb-6 border-accent p-4 sm:p-5">
          <p className="text-xs font-semibold tracking-wide text-accent uppercase">Suggested next</p>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
            <div className="max-w-2xl min-w-0">
              <h2 className="text-lg font-semibold">{next.title}</h2>
              <p className="mt-0.5 text-[13px] text-muted">{next.reason}</p>
              <p className="mt-1 text-[13px] text-muted">
                {planSettings?.paused ? (
                  <>
                    Your{' '}
                    <Link to="/plan" className="text-fg underline">
                      daily plan
                    </Link>{' '}
                    is paused.
                  </>
                ) : (
                  <>
                    <Link to="/plan" className="text-fg underline">
                      Set up a daily plan
                    </Link>{' '}
                    for a short list that fits the time you have.
                  </>
                )}
              </p>
            </div>
            <ButtonLink variant="primary" icon="play" to={next.to}>
              Start
            </ButtonLink>
          </div>
        </Card>
      )}

      {active.length > 0 && (
        <Callout tone="info" title={`${active.length} session${active.length > 1 ? 's' : ''} in progress`} className="mb-6">
          <ul className="mt-1 space-y-1">
            {active.slice(0, 3).map((s) => (
              <li key={s.id}>
                <Link className="underline" to={sessionRoute(s)}>
                  {s.title}
                </Link>{' '}
                <span className="text-muted">
                  · {Object.keys(s.answers).length} of {s.itemIds.length} touched
                </span>
              </li>
            ))}
          </ul>
        </Callout>
      )}

      {firstRun ? (
        <EmptyState
          title="No study history yet"
          action={
            <>
              <ButtonLink variant="primary" to="/diagnostic">
                Take a diagnostic
              </ButtonLink>
              <ButtonLink to="/track">See the accelerated track</ButtonLink>
            </>
          }
        >
          A diagnostic samples the whole curriculum in 20 to 60 questions and shows where to focus. Everything here fills in as you study. Progress is stored only in this browser.
        </EmptyState>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              label="Overall mastery"
              value={percent(mastery.overall.mastery)}
              hint={`${mastery.overall.subtopicsTested} of ${mastery.overall.subtopicsWithContent} subtopics tested`}
            />
            <Stat label="Reviews due" value={due} hint={`${dueWeek} more in the next 7 days`} />
            <Stat label="First-attempt accuracy" value={percent(summary.firstAttempt.accuracy)} hint={`${summary.uniqueItems} distinct items attempted`} />
            <Stat
              label="Study streak"
              value={`${summary.currentStreakDays} day${summary.currentStreakDays === 1 ? '' : 's'}`}
              hint={`${summary.studyDays} study days, ${formatDuration(summary.totalActiveMs)} in total`}
            />
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <ChartFrame
              title="Weekly score"
              description="Mean attempt score per week, which accounts for confidence and hints"
              table={{
                columns: ['Week of', 'Attempts', 'Accuracy', 'Mean score'],
                rows: trend.map((w) => [formatDate(w.weekStart), w.attempts, percent(w.accuracy), percent(w.meanScore)]),
              }}
            >
              {trend.some((w) => w.meanScore !== null) ? (
                <LineChart
                  series={[
                    {
                      name: 'Mean score',
                      points: trend.filter((w) => w.meanScore !== null).map((w) => [w.weekStart, Math.round((w.meanScore ?? 0) * 100)] as const),
                    },
                  ]}
                  xLabel="week"
                  unit="%"
                  formatX={(x) => new Date(x).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                  height={200}
                />
              ) : (
                <p className="py-10 text-center text-sm text-muted">No scored attempts in the last eight weeks.</p>
              )}
            </ChartFrame>

            <ChartFrame
              title="Confidence calibration"
              description="How often each stated confidence was right (auto-graded answers)"
              table={{
                columns: ['Confidence', 'Attempts', 'Correct', 'Accuracy'],
                rows: summary.calibration.map((c) => [CONFIDENCE_LABEL[c.confidence], c.attempts, c.correct, percent(c.accuracy)]),
              }}
            >
              <BarList
                rows={summary.calibration.map((c) => ({
                  key: c.confidence,
                  label: CONFIDENCE_LABEL[c.confidence],
                  value: c.accuracy,
                  display: percent(c.accuracy),
                  detail: `${c.attempts} answers`,
                }))}
              />
              <p className="mt-3 text-xs text-muted">Well calibrated means “I knew it” is nearly always right and “I guessed” is right about as often as chance.</p>
            </ChartFrame>
          </div>
        </>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader title="Module mastery" description="Untested modules are shown as untested, not as weak." actions={<ButtonLink size="sm" to="/analytics">Analytics</ButtonLink>} />
          <ul className="divide-y divide-line">
            {modules.map(({ m, mm }) => (
              <li key={m.id}>
                <Link
                  to={`/modules/${m.id}`}
                  className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)_auto] items-center gap-3 px-4 py-2 text-[13px] hover:bg-surface-2 max-sm:grid-cols-[minmax(0,1fr)_auto]"
                >
                  <span className="truncate">{m.short}</span>
                  <Meter value={mm.mastery} label={`${m.title} mastery`} className="max-sm:hidden" />
                  <span className="flex items-center gap-2">
                    <span className="w-10 text-right tabular-nums">{mm.itemsAttempted ? percent(mm.mastery) : ''}</span>
                    {/* Fixed width so bars and percentages line up whatever the badge says. */}
                    <span className="w-36 max-sm:w-auto">
                      <MasteryBadge state={mm.state} stale={mm.stale} />
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        <div className="space-y-6">
          {tested.length > 0 && (
            <Card>
              <CardHeader title="Strongest and weakest" description="Among tested modules only" />
              <div className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                <ModuleList title="Strongest" rows={strongest} empty="No module stands out yet." />
                <ModuleList title="Needs work" rows={weakest} empty="Every tested module is strong." />
              </div>
            </Card>
          )}

          <Card>
            <CardHeader title="Recent mistakes" actions={recentMistakes.length > 0 && <ButtonLink size="sm" to="/trainer">Weakness trainer</ButtonLink>} />
            {recentMistakes.length ? (
              <ul className="divide-y divide-line">
                {recentMistakes.map((h) => {
                  const q = content.questionById.get(h.itemId)
                  if (!q) return null
                  return (
                    <li key={h.itemId}>
                      <Link to={`/question/${q.id}`} className="block px-4 py-2 text-[13px] hover:bg-surface-2">
                        <span className="block truncate">{q.title}</span>
                        <span className="text-xs text-muted">
                          {moduleDef(q.module).short} · {h.last.confidence === 'knew' ? 'confident and wrong' : CONFIDENCE_LABEL[h.last.confidence].toLowerCase()}
                        </span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="px-4 py-4 text-[13px] text-muted">No incorrect answers on record.</p>
            )}
          </Card>

          {timeByModule.length > 0 && (
            <Card>
              <CardHeader title="Time spent by module" description="Active time on questions in a visible tab" />
              <div className="p-4">
                <BarList rows={timeByModule.map((r) => ({ key: r.m.id, label: r.m.short, value: r.ms / maxTime, display: formatDuration(r.ms) }))} />
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}

function ModuleList({ title, rows, empty }: { title: string; rows: { m: (typeof CURRICULUM)[number]; mm: { mastery: number } }[]; empty: string }) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-medium text-muted">{title}</p>
      <ul className="space-y-1 text-[13px]">
        {rows.length ? (
          rows.map(({ m, mm }) => (
            <li key={m.id} className="flex justify-between gap-2">
              <Link to={`/modules/${m.id}`} className="truncate hover:underline">
                {m.short}
              </Link>
              <span className="tabular-nums">{percent(mm.mastery)}</span>
            </li>
          ))
        ) : (
          <li className="text-muted">{empty}</li>
        )}
      </ul>
    </div>
  )
}
