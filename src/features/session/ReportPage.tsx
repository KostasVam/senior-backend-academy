import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { useApp, useContent } from '@/app/store'
import { CURRICULUM, moduleDef, subtopicDef } from '@/content/curriculum'
import type { Question } from '@/domain/content/schema'
import { DIAGNOSTIC } from '@/domain/constants'
import { diagnosticReport, followUpResults, type DiagnosticSize, type FollowUpResult } from '@/domain/sessions/diagnostic'
import { attemptScore, isCorrect } from '@/domain/scoring'
import type { ModuleId } from '@/domain/content/schema'
import { BarList } from '@/ui/charts/BarList'
import { cn } from '@/ui/cn'
import { CONFIDENCE_LABEL, DIFFICULTY_LABEL, formatDuration, MODE_LABEL, percent } from '@/ui/labels'
import { Badge, Button, ButtonLink, Callout, Card, CardHeader, Collapsible, EmptyState, PageHeader, Stat } from '@/ui/primitives'
import { Feedback } from '@/ui/question/Feedback'
import { QuestionView } from '@/ui/question/QuestionView'
import { shouldShuffle } from '@/domain/presentation'
import { outcomeOf, responseOf } from './engine'
import { startCustomPractice, startDiagnostic, startDiagnosticFollowUp } from './create'
import { SessionSummaryCard } from './SessionSummaryCard'
import { TestOutReport } from './TestOutReport'

const GAP_LABEL = { incorrect: 'Incorrect', guessed: 'Correct guess', 'did-not-know': 'Did not know' } as const

export function ReportPage() {
  const { id = '' } = useParams()
  const fromToday = useSearchParams()[0].get('from') === 'today'
  const content = useContent()
  const navigate = useNavigate()
  const session = useApp((s) => s.sessions[id])
  const allAttempts = useApp((s) => s.attempts)
  const sessions = useApp((s) => s.sessions)
  if (!session) return <EmptyState title="This session does not exist" action={<ButtonLink to="/">Dashboard</ButtonLink>} />
  if (session.status === 'active') {
    return (
      <EmptyState title="This session is still in progress" action={<ButtonLink variant="primary" to={`/session/${id}`}>Continue</ButtonLink>}>
        The report is available once you submit or end it.
      </EmptyState>
    )
  }
  const attempts = allAttempts.filter((a) => a.sessionId === id)
  const attemptByItem = new Map(attempts.map((a) => [a.itemId, a]))
  const questions = session.itemIds.map((q) => content.questionById.get(q)).filter((q): q is Question => Boolean(q))
  const auto = attempts.filter((a) => a.grading.kind === 'auto')
  const correct = auto.filter(isCorrect).length
  const confidentWrong = auto.filter((a) => a.confidence === 'knew' && !a.grading.correct && !a.revealed)
  const lucky = auto.filter((a) => a.grading.correct && (a.confidence === 'guessed' || a.confidence === 'did-not-know'))
  const selfAssessed = attempts.filter((a) => a.grading.kind === 'self')
  const totalMs = attempts.reduce((s, a) => s + a.activeMs, 0)
  const unanswered = questions.filter((q) => !attemptByItem.has(q.id))
  const missed = questions.filter((q) => {
    const a = attemptByItem.get(q.id)
    return !a || !isCorrect(a) || a.confidence === 'guessed'
  })
  // The label says what the list holds: unanswered questions are not "missed".
  const answeredMissed = missed.length - unanswered.length
  const practiseLabel =
    unanswered.length === 0
      ? `Practise the ${missed.length} missed or guessed`
      : answeredMissed === 0
        ? `Practise the ${missed.length} unanswered`
        : `Practise the ${missed.length} missed, guessed or unanswered`

  // Per-module breakdown (all modes); diagnostic adds its own domain view.
  const modules = CURRICULUM.filter((m) => questions.some((q) => q.module === m.id))
  const byModule = modules.map((m) => {
    const qs = questions.filter((q) => q.module === m.id && q.interaction !== 'open')
    const ok = qs.filter((q) => {
      const a = attemptByItem.get(q.id)
      return a && isCorrect(a)
    }).length
    return { m, asked: qs.length, ok }
  })
  const diagnostic =
    session.mode === 'diagnostic'
      ? diagnosticReport(
          { itemIds: session.itemIds, level: (session.config.params.level as 'module' | 'domain') ?? 'module', notAssessed: (session.config.params.notAssessed as ModuleId[]) ?? [] },
          content.questionById,
          attempts,
        )
      : null
  // Part 9B (P9B.8): follow-up checks of this diagnostic, shown next to it, never merged into it.
  const followUps = diagnostic ? followUpResults(session.id, Object.values(sessions), allAttempts) : new Map<string, FollowUpResult[]>()
  // Only follow-ups of groups this report shows (a group can vanish when the content changes).
  const followUpRows = diagnostic ? diagnostic.groups.flatMap((g) => (followUps.get(g.key) ?? []).map((f) => ({ g, f }))) : []

  const practiseMissed = () => {
    const result = startCustomPractice(`Review · ${session.title}`, missed.map((q) => q.id))
    if (result.ok) navigate(`/session/${result.session.id}`)
  }

  return (
    <div>
      <PageHeader
        title={`${MODE_LABEL[session.mode]} report`}
        description={`${session.title} · ${session.config.summary}`}
        actions={
          <>
            {missed.length > 0 && session.mode !== 'diagnostic' && (
              <Button variant="primary" onClick={practiseMissed}>
                {practiseLabel}
              </Button>
            )}
            {session.mode === 'diagnostic' && (
              <Button
                onClick={() => {
                  const r = startDiagnostic((session.config.params.size as DiagnosticSize) ?? 20)
                  if (r.ok) navigate(`/session/${r.session.id}`)
                }}
              >
                Take another diagnostic
              </Button>
            )}
            {fromToday && (
              <ButtonLink variant={missed.length > 0 && session.mode !== 'diagnostic' ? 'secondary' : 'primary'} to="/plan">
                Back to Today
              </ButtonLink>
            )}
            <ButtonLink to="/">Dashboard</ButtonLink>
          </>
        }
      />

      {session.mode === 'test-out' && <TestOutReport session={session} />}

      <SessionSummaryCard sessionId={id} />

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Correct (auto-graded)" value={auto.length ? `${correct} / ${auto.length}` : '–'} hint={auto.length ? percent(correct / auto.length) : 'No auto-graded answers'} />
        <Stat label="Confident and wrong" value={confidentWrong.length} hint="The most valuable items to revisit" />
        <Stat label="Correct guesses" value={lucky.length} hint="Not counted as understanding" />
        <Stat label="Time on questions" value={formatDuration(totalMs)} hint={unanswered.length ? `${unanswered.length} not answered` : 'All answered'} />
      </div>

      {selfAssessed.length > 0 && (
        <Callout tone="info" className="mt-4">
          {selfAssessed.length} answer{selfAssessed.length > 1 ? 's were' : ' was'} self-assessed against a rubric. Those scores are your own judgement and are capped at 85% toward mastery.
        </Callout>
      )}

      {diagnostic && (
        <Card className="mt-6">
          <CardHeader
            title={diagnostic.level === 'domain' ? 'Results by domain' : 'Results by module'}
            description={
              diagnostic.level === 'domain'
                ? `20 questions cannot cover 21 modules, so this short diagnostic reports by domain. Take the 40 or 60 question version for module-level results. Fewer than ${DIAGNOSTIC.minAnswersForConclusion} answers in a group are too few to say there is no gap (a threshold this app chose; even more answers show only that no gap was seen).`
                : `A few questions per module: treat this as a map of where to look, not a verdict. Fewer than ${DIAGNOSTIC.minAnswersForConclusion} answers in a module are too few to say there is no gap (a threshold this app chose; even more answers show only that no gap was seen).`
            }
          />
          <div className="p-4">
            <BarList
              rows={diagnostic.groups.map((g) => ({
                key: g.key,
                label: g.title,
                value: g.answered ? g.correct / g.answered : null,
                display: `${g.correct}/${g.answered}`,
                detail: `${
                  g.conclusion === 'gaps'
                    ? `${g.gaps.length} gap${g.gaps.length > 1 ? 's' : ''}`
                    : g.conclusion === 'no-gap-seen'
                      ? 'no gap seen in these questions'
                      : 'too few questions to tell'
                } · ${g.subtopicsAsked} of ${g.subtopicsTotal} subtopics asked${g.skipped.length ? ` · ${g.skipped.length} not answered` : ''}`,
              }))}
            />
            {diagnostic.groups.some((g) => g.conclusion !== 'no-gap-seen') && (
              <div className="mt-4">
                <p className="text-[13px] text-muted">
                  Optional: a focused check of {DIAGNOSTIC.followUpSize} more questions on one{' '}
                  {diagnostic.level === 'domain' ? 'domain' : 'module'}, on the gaps first and then on subtopics not asked.
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {diagnostic.groups
                    .filter((g) => g.conclusion !== 'no-gap-seen')
                    .map((g) => (
                      <Button
                        key={g.key}
                        size="sm"
                        onClick={() => {
                          const r = startDiagnosticFollowUp(g.title, g, diagnostic.level, session)
                          if (r.ok) navigate(`/session/${r.session.id}`)
                        }}
                      >
                        Check {g.title}
                      </Button>
                    ))}
                </div>
              </div>
            )}
            {followUpRows.length > 0 && (
              <div className="mt-4">
                <h3 className="text-sm font-semibold">Follow-up checks</h3>
                <p className="text-[13px] text-muted">
                  Checked after this diagnostic, with no hints and feedback at the end. The diagnostic's own result above is unchanged.
                </p>
                <ul className="mt-1 space-y-1 text-[13px]">
                  {followUpRows.map(({ g, f }) => (
                    <li key={f.sessionId}>
                      <Link to={`/session/${f.sessionId}${f.status === 'active' ? '' : '/report'}`} className="underline underline-offset-2">
                        {g.title}
                      </Link>
                      {': '}
                      {f.status === 'active'
                        ? 'in progress'
                        : `${f.correct} of ${f.answered} correct${f.answered < f.asked ? `, ${f.asked - f.answered} not answered` : ''}`}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {diagnostic.notAssessed.length > 0 && (
              <p className="mt-4 text-[13px] text-muted">
                Not assessed here: {diagnostic.notAssessed.map((m) => moduleDef(m).short).join(', ')}. These modules are self-assessed only (open interview questions), so they are practised in mock interviews instead.
              </p>
            )}
          </div>
          {diagnostic.groups.some((g) => g.gaps.length) && (
            <div className="border-t border-line p-4">
              <h3 className="mb-2 text-sm font-semibold">Gaps found</h3>
              <ul className="space-y-1 text-[13px]">
                {diagnostic.groups.flatMap((g) =>
                  g.gaps.map((gap) => (
                    <li key={gap.itemId} className="flex flex-wrap items-center gap-2">
                      <Badge tone={gap.reason === 'guessed' ? 'warn' : 'bad'}>{GAP_LABEL[gap.reason]}</Badge>
                      <span>
                        {moduleDef(gap.module).short} · {subtopicDef(gap.module, gap.subtopic)?.title ?? gap.subtopic}
                      </span>
                      <Link to={`/question/${gap.itemId}`} className="text-accent underline">
                        {content.questionById.get(gap.itemId)?.title}
                      </Link>
                    </li>
                  )),
                )}
              </ul>
            </div>
          )}
          {diagnostic.groups.some((g) => g.skipped.length) && (
            <div className="border-t border-line p-4">
              <h3 className="mb-2 text-sm font-semibold">Not answered</h3>
              <p className="mb-2 text-[13px] text-muted">A skipped question says nothing either way, so it is not counted as a gap.</p>
              <ul className="space-y-1 text-[13px]">
                {diagnostic.groups.flatMap((g) =>
                  g.skipped.map((s) => (
                    <li key={s.itemId} className="flex flex-wrap items-center gap-2">
                      <Badge tone="neutral">Not answered</Badge>
                      <span>
                        {moduleDef(s.module).short} · {subtopicDef(s.module, s.subtopic)?.title ?? s.subtopic}
                      </span>
                      <Link to={`/question/${s.itemId}`} className="text-accent underline">
                        {content.questionById.get(s.itemId)?.title}
                      </Link>
                    </li>
                  )),
                )}
              </ul>
            </div>
          )}
        </Card>
      )}

      {!diagnostic && byModule.length > 1 && (
        <Card className="mt-6">
          <CardHeader title="By module" />
          <div className="p-4">
            <BarList rows={byModule.filter((r) => r.asked).map((r) => ({ key: r.m.id, label: r.m.short, value: r.ok / r.asked, display: `${r.ok}/${r.asked}` }))} />
          </div>
        </Card>
      )}

      <Card className="mt-6">
        <CardHeader title="Question by question" description="Open any item to see your answer, the correct answer and the explanation." />
        <ol className="divide-y divide-line">
          {questions.map((q, i) => {
            const a = attemptByItem.get(q.id)
            const status = !a ? 'Not answered' : a.revealed ? 'Did not know' : a.grading.kind === 'self' ? `Self-assessed ${percent(a.grading.raw)}` : a.grading.correct ? 'Correct' : a.grading.raw > 0 ? `Partly ${percent(a.grading.raw)}` : 'Incorrect'
            const tone = !a ? 'neutral' : a.grading.kind === 'self' ? 'info' : a.grading.correct ? 'ok' : 'bad'
            return (
              <li key={q.id} className="px-4 py-2">
                <Collapsible
                  className="border-0"
                  title={
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-muted">{i + 1}</span>
                      <span className="min-w-0 flex-1">{q.title}</span>
                      <Badge tone={tone}>{status}</Badge>
                      {a && <span className={cn('text-xs text-muted')}>{CONFIDENCE_LABEL[a.confidence]}</span>}
                      <Badge>{DIFFICULTY_LABEL[q.difficulty]}</Badge>
                    </span>
                  }
                >
                  <QuestionView question={q} response={responseOf(session, q)} onChange={() => {}} disabled reveal={Boolean(a) && q.interaction !== 'open'} seed={session.seed} shuffle={shouldShuffle(q, session.config.shuffleOptions)} />
                  <div className="mt-4 border-t border-line pt-4">
                    <Feedback question={q} outcome={a ? outcomeOf(a) : undefined} rubricTicked={a && q.interaction === 'open' ? ((a.response as { rubric?: Record<string, boolean> }).rubric ?? {}) : undefined} answerText={a && q.interaction === 'open' ? (a.response as { text?: string }).text : undefined} />
                    {a && <p className="mt-3 text-xs text-muted">Counted toward mastery: {percent(attemptScore(a))}.</p>}
                  </div>
                </Collapsible>
              </li>
            )
          })}
        </ol>
      </Card>
    </div>
  )
}
