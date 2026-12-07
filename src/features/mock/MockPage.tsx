import { useCallback, useState } from 'react'
import { Link, useParams } from 'react-router'
import { deleteSession, saveSession, useApp, useContent } from '@/app/store'
import { now } from '@/domain/clock'
import type { QuestionOf } from '@/domain/content/schema'
import { attemptScore } from '@/domain/scoring'
import type { BlockRole } from '@/domain/sessions/mock'
import type { Response, SessionRecord } from '@/domain/types'
import { cn } from '@/ui/cn'
import { Countdown } from '@/ui/Countdown'
import { formatDateTime, formatDuration, percent } from '@/ui/labels'
import { Badge, Button, ButtonLink, Callout, Card, EmptyState, PageHeader, Stat, Textarea } from '@/ui/primitives'
import { Feedback } from '@/ui/question/Feedback'
import { QuestionView } from '@/ui/question/QuestionView'
import { RichText } from '@/ui/RichText'
import { useStopwatch } from '@/ui/useStopwatch'
import { finishSession, gradeNow, patchDraft, responseOf } from '../session/engine'
import { mockStateOf, SPOKEN_ANSWER, type MockState } from './startMock'

type Open = QuestionOf<'open'>
type OpenResponse = Extract<Response, { interaction: 'open' }>

const ROLE_LABEL: Record<BlockRole, string> = { 'warm-up': 'Warm-up', 'deep-dive': 'Deep dive', design: 'Design discussion', behavioural: 'Behavioural' }

export function MockPage() {
  const { id = '' } = useParams()
  const session = useApp((s) => s.sessions[id])
  const content = useContent()
  if (!session || session.mode !== 'mock') {
    return (
      <EmptyState title="Interview not found" action={<ButtonLink to="/interviews">Mock interviews</ButtonLink>}>
        It may have been deleted.
      </EmptyState>
    )
  }
  const st = mockStateOf(session)
  const questions = st.blocks.map((b) => content.questionById.get(b.itemId)).filter((q): q is Open => q?.interaction === 'open')
  return (
    <div>
      <PageHeader title={session.title} description={`Started ${formatDateTime(session.startedAt)}`} />
      {st.phase === 'interview' && <Interview session={session} st={st} questions={questions} />}
      {st.phase === 'review' && <Review session={session} st={st} questions={questions} />}
      {st.phase === 'done' && <Summary session={session} questions={questions} />}
    </div>
  )
}

function toReview(session: SessionRecord, st: MockState): void {
  // The moment the references become visible starts the 18-hour independence window.
  const t = now()
  const answers = { ...session.answers }
  for (const id of session.itemIds) {
    const draft = answers[id]
    if (draft) answers[id] = { ...draft, answeredAt: draft.answeredAt ?? t, referenceShownAt: t }
  }
  saveSession({ ...session, answers, state: { ...st, phase: 'review' } as unknown as Record<string, unknown> })
  window.scrollTo({ top: 0 })
}

function Interview({ session, st, questions }: { session: SessionRecord; st: MockState; questions: Open[] }) {
  const q = questions[st.current]
  const block = st.blocks.find((b) => b.itemId === q?.id)
  const take = useStopwatch(`${session.id}:${q?.id ?? ''}`)
  const [confirmEnd, setConfirmEnd] = useState(false)
  const expire = useCallback(() => {
    const latest = useApp.getState().sessions[session.id]
    if (latest && mockStateOf(latest).phase === 'interview') toReview(latest, mockStateOf(latest))
  }, [session.id])

  if (!q || !block) {
    return (
      <Callout tone="warn" title="This interview refers to questions that no longer exist">
        <Button className="mt-2" onClick={() => toReview(session, st)}>
          Go to the review
        </Button>
      </Callout>
    )
  }
  const response = responseOf(session, q) as OpenResponse
  const asked = st.asked[q.id] ?? 0
  const setResponse = (next: OpenResponse) => {
    const draft = session.answers[q.id]
    patchDraft(session, q, { response: next, activeMs: (draft?.activeMs ?? 0) + take() })
  }
  /** With an interviewer nothing is typed, so a question that was asked gets a stand-in answer text and can be marked. */
  const spoken = (): SessionRecord => (st.interviewer && !response.text.trim() ? patchDraft(session, q, { response: { ...response, text: SPOKEN_ANSWER } }) : session)
  const go = (index: number) => {
    const base = spoken()
    const draft = base.answers[q.id]
    const s = draft ? saveSession({ ...base, answers: { ...base.answers, [q.id]: { ...draft, activeMs: draft.activeMs + take() } } }) : base
    saveSession({ ...s, state: { ...st, current: index } as unknown as Record<string, unknown> })
    window.scrollTo({ top: 0 })
  }
  const askNext = () => saveSession({ ...session, state: { ...st, asked: { ...st.asked, [q.id]: asked + 1 } } as unknown as Record<string, unknown> })

  return (
    <div className="space-y-4">
      <div className="sticky top-0 z-10 -mx-1 flex flex-wrap items-center gap-3 border-b border-line bg-bg/95 px-1 py-2 backdrop-blur">
        <span className="text-sm font-medium">
          Question {st.current + 1} of {questions.length}
        </span>
        <Badge tone="accent">{ROLE_LABEL[block.role]}</Badge>
        <span className="text-xs text-muted">about {formatDuration(block.budgetSeconds * 1000)} including follow-ups</span>
        <span className="ml-auto">{session.deadlineAt && <Countdown deadlineAt={session.deadlineAt} onExpire={expire} />}</span>
      </div>
      <nav aria-label="Interview questions" className="flex flex-wrap gap-1.5">
        {questions.map((x, i) => (
          <button
            key={x.id}
            type="button"
            onClick={() => go(i)}
            aria-current={i === st.current ? 'step' : undefined}
            className={cn('h-8 min-w-8 rounded border px-2 text-[13px] tabular-nums', i === st.current ? 'border-accent bg-accent-soft font-semibold' : 'border-line hover:bg-surface-2', (session.answers[x.id]?.response as OpenResponse | undefined)?.text?.trim() && i !== st.current && 'border-ok')}
          >
            {i + 1}
          </button>
        ))}
      </nav>
      {st.interviewer && (
        <Callout tone="warn" title="This is the interviewer's screen">
          Read the question aloud and let the candidate answer without seeing this page. Tick a point only when they made it unprompted. Ask the follow-ups in order while the time for this question lasts; if they are stuck, move on rather than hint. The box under the question is for
          your notes.
        </Callout>
      )}
      <Card className="p-5">
        <QuestionView question={q} response={response} onChange={(r) => setResponse(r as OpenResponse)} disabled={false} reveal={false} seed={session.seed} shuffle={false} />
      </Card>
      {st.interviewer && (
        <Card className="border-l-4 border-l-accent p-5">
          <p className="mb-2 text-xs font-semibold tracking-wide text-accent uppercase">Interviewer's sheet: what to listen for</p>
          <Feedback
            question={q}
            rubricTicked={response.rubric ?? {}}
            onRubricChange={(rubric) => setResponse({ ...response, text: response.text.trim() ? response.text : SPOKEN_ANSWER, rubric })}
            followUpTicked={response.followUpPoints ?? {}}
            onFollowUpTick={(followUpPoints) => setResponse({ ...response, text: response.text.trim() ? response.text : SPOKEN_ANSWER, followUpPoints })}
          />
        </Card>
      )}
      {Array.from({ length: asked }, (_, i) => {
        const f = q.followUps[i]
        if (!f) return null
        return (
          <Card key={i} className="border-l-4 border-l-accent p-5">
            <p className="mb-1 text-xs font-semibold tracking-wide text-accent uppercase">Interviewer follow-up {i + 1}</p>
            <RichText text={f.prompt} className="font-medium" />
            <Textarea
              rows={4}
              className="mt-3"
              aria-label={`Your answer to follow-up ${i + 1}`}
              value={response.followUps?.[String(i)] ?? ''}
              onChange={(e) => setResponse({ ...response, followUps: { ...response.followUps, [String(i)]: e.target.value } })}
            />
          </Card>
        )
      })}
      <div className="flex flex-wrap items-center gap-2">
        {!st.interviewer && asked < block.followUps && (
          <Button onClick={askNext} disabled={!response.text.trim()} title={response.text.trim() ? undefined : 'Answer the question first'}>
            Ask me the next follow-up ({asked + 1} of {block.followUps})
          </Button>
        )}
        {st.current < questions.length - 1 ? (
          <Button variant="primary" onClick={() => go(st.current + 1)}>
            Next question →
          </Button>
        ) : (
          <Button variant="primary" onClick={() => toReview(spoken(), st)}>
            Finish the interview
          </Button>
        )}
        <span className="ml-auto">
          {confirmEnd ? (
            <span className="flex items-center gap-2 text-[13px]">
              End now and review?
              <Button size="sm" variant="danger" onClick={() => toReview(session, st)}>
                End interview
              </Button>
              <Button size="sm" onClick={() => setConfirmEnd(false)}>
                Keep going
              </Button>
            </span>
          ) : (
            <Button size="sm" variant="ghost" onClick={() => setConfirmEnd(true)}>
              End early
            </Button>
          )}
        </span>
      </div>
      <p className="text-xs text-muted">{st.interviewer ? 'Ticks and notes save as you go. A question counts as asked once you tick a point or move on from it.' : 'Your answers save as you type.'} When time runs out the interview moves to the review automatically.</p>
    </div>
  )
}

function Review({ session, st, questions }: { session: SessionRecord; st: MockState; questions: Open[] }) {
  const answered = questions.filter((q) => (session.answers[q.id]?.response as OpenResponse | undefined)?.text?.trim())
  const save = () => {
    let s = session
    for (const q of answered) s = gradeNow(s, q).session
    s = finishSession(s)
    saveSession({ ...s, state: { ...st, phase: 'done' } as unknown as Record<string, unknown> })
    window.scrollTo({ top: 0 })
  }
  return (
    <div className="space-y-5">
      <Callout tone="info" title={st.interviewer ? 'Go through the marks together' : 'Assess your answers'}>
        {st.interviewer ? 'The ticks below are what the interviewer recorded. Read the reference answers together and correct any tick you both agree was wrong. Marks from another person are still capped like self-assessment, because the app cannot check them. ' : ''}
        For each question, compare your answer with the reference and tick only the rubric points your answer actually made. Then tick the key points you covered in each follow-up you answered. {answered.length} of {questions.length} questions were answered; unanswered ones are not scored.
      </Callout>
      {questions.map((q, i) => {
        const draft = session.answers[q.id]
        const r = (draft?.response as OpenResponse | undefined) ?? { interaction: 'open' as const, text: '' }
        const update = (next: OpenResponse) => patchDraft(session, q, { response: next })
        return (
          <Card key={q.id} className="p-5">
            <p className="text-xs text-muted">
              Question {i + 1} · {ROLE_LABEL[st.blocks.find((b) => b.itemId === q.id)?.role ?? 'deep-dive']}
            </p>
            <h2 className="mt-0.5 text-base font-semibold">
              <Link to={`/question/${q.id}`} className="hover:underline">
                {q.title}
              </Link>
            </h2>
            <RichText text={q.prompt} className="mt-2" />
            <h3 className="mt-4 mb-1 text-[13px] font-semibold">{st.interviewer ? "Interviewer's notes" : 'Your answer'}</h3>
            <p className="rounded-md bg-surface-2 px-3 py-2 text-[14px] whitespace-pre-wrap">{r.text.trim() || 'Not answered.'}</p>
            {r.text.trim() ? (
              <Feedback
                className="mt-4"
                question={q}
                rubricTicked={r.rubric ?? {}}
                onRubricChange={(rubric) => update({ ...r, rubric })}
                followUpTicked={r.followUpPoints ?? {}}
                onFollowUpTick={(followUpPoints) => update({ ...r, followUpPoints })}
                followUpAnswers={r.followUps}
                answerText={r.text}
              />
            ) : (
              <Feedback className="mt-4" question={q} />
            )}
          </Card>
        )
      })}
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={save}>
          Save my self-assessment
        </Button>
        <Button variant="ghost" icon="trash" onClick={() => deleteSession(session.id)}>
          Discard this interview
        </Button>
      </div>
    </div>
  )
}

function Summary({ session, questions }: { session: SessionRecord; questions: Open[] }) {
  const attempts = useApp((s) => s.attempts.filter((a) => a.sessionId === session.id))
  const byItem = new Map(attempts.map((a) => [a.itemId, a]))
  const scores = attempts.map(attemptScore)
  const mean = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Questions answered" value={`${attempts.length} of ${questions.length}`} />
        <Stat label="Mean self-assessed score" value={percent(mean)} hint="Capped at 85% per answer" />
        <Stat label="Time" value={formatDuration((session.submittedAt ?? now()) - session.startedAt)} />
      </div>
      <Card>
        <ul className="divide-y divide-line">
          {questions.map((q) => {
            const a = byItem.get(q.id)
            return (
              <li key={q.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-[13px]">
                <Link to={`/question/${q.id}`} className="min-w-0 flex-1 hover:underline">
                  {q.title}
                </Link>
                <span className="tabular-nums">{a ? percent(attemptScore(a)) : 'Not answered'}</span>
              </li>
            )
          })}
        </ul>
      </Card>
      <p className="text-[13px] text-muted">
        These are your own ratings against the rubric, so treat them as a study guide rather than a verdict. The questions return for review on the usual schedule.
      </p>
      <div className="flex gap-2">
        <ButtonLink variant="primary" to="/interviews">
          Another interview
        </ButtonLink>
        <ButtonLink to="/analytics">Analytics</ButtonLink>
      </div>
    </div>
  )
}
