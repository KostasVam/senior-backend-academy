import { useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { useApp, useContent } from '@/app/store'
import { now } from '@/domain/clock'
import type { Question } from '@/domain/content/schema'
import { shouldShuffle } from '@/domain/presentation'
import { WEAKNESS_REASON_LABEL, type WeaknessReason } from '@/domain/sessions/weakness'
import type { Confidence, Response, SessionRecord } from '@/domain/types'
import { cn } from '@/ui/cn'
import { Countdown } from '@/ui/Countdown'
import { Icon } from '@/ui/Icon'
import { MODE_LABEL } from '@/ui/labels'
import { Badge, Button, ButtonLink, Callout, Card, EmptyState, Kbd } from '@/ui/primitives'
import { ConfidencePicker } from '@/ui/question/ConfidencePicker'
import { CONFIDENCE_KEY } from '@/ui/question/confidenceKeys'
import { Feedback } from '@/ui/question/Feedback'
import { ItemTools } from '@/ui/question/ItemTools'
import { QuestionView } from '@/ui/question/QuestionView'
import { RichText } from '@/ui/RichText'
import { useHotkeys } from '@/ui/useHotkeys'
import { useStopwatch } from '@/ui/useStopwatch'
import { RecallGate, RecallRating } from '@/ui/question/RecallGate'
import { draftAnswered, draftOf, finishSession, gradeNow, isRecallFirst, lessonContextOf, outcomeOf, patchDraft, rateRecall, responseOf, submitAll } from './engine'
import { recordEvents, saveSession, toggleBookmark } from '@/app/store'
import { newId } from '@/domain/clock'
import { withFromToday } from '@/domain/guided/next'
import { StudyControls } from '../guided/StudyBar'

function Navigator({ session, questions, onJump }: { session: SessionRecord; questions: Question[]; onJump: (index: number) => void }) {
  return (
    <nav aria-label="Questions in this session">
      <ol className="flex flex-wrap gap-1.5">
        {questions.map((q, i) => {
          const draft = session.answers[q.id]
          const answered = draftAnswered(q, draft) || draft?.confidence === 'did-not-know'
          const current = i === session.cursor
          return (
            <li key={q.id}>
              <button
                type="button"
                onClick={() => onJump(i)}
                aria-current={current ? 'step' : undefined}
                aria-label={`Question ${i + 1}, ${answered ? 'answered' : 'not answered'}${draft?.flagged ? ', flagged' : ''}`}
                className={cn(
                  'relative grid size-9 place-items-center rounded border text-[13px] tabular-nums',
                  current ? 'border-accent ring-2 ring-accent' : 'border-line',
                  answered ? 'bg-accent-soft font-semibold' : 'bg-surface text-muted',
                )}
              >
                {i + 1}
                {draft?.flagged && <Icon name="flag" size={10} className="absolute -top-1 -right-1 text-warn" />}
              </button>
            </li>
          )
        })}
      </ol>
      <p className="mt-2 text-xs text-muted">Filled: answered. Flag: marked for review.</p>
    </nav>
  )
}

const SHORTCUTS: [string, string][] = [
  ['1–9', 'Select an option'],
  ['K U G D', 'Confidence: sure, uncertain, guessing, don’t know'],
  ['Enter', 'Check answer / next question'],
  ['← →', 'Previous / next question (exam and diagnostic)'],
  ['H', 'Show a hint'],
  ['F', 'Flag for review'],
  ['B', 'Bookmark'],
  ['?', 'Show or hide this list'],
]

export function SessionPage() {
  const { id = '' } = useParams()
  // Started from the daily plan: the report (or the lesson) keeps the way back to Today.
  const fromToday = useSearchParams()[0].get('from') === 'today'
  const back = (route: string) => (fromToday ? withFromToday(route) : route)
  const navigate = useNavigate()
  const content = useContent()
  const session = useApp((s) => s.sessions[id])
  const attempts = useApp((s) => s.attempts)
  const [confirming, setConfirming] = useState(false)
  const [showKeys, setShowKeys] = useState(false)
  const questionId = session?.itemIds[session.cursor] ?? ''
  const take = useStopwatch(`${id}:${questionId}`)

  const live = () => useApp.getState().sessions[id]
  const question = content.questionById.get(questionId)

  /** Adds the time spent on the current item to its draft. Call before leaving the item or grading it. */
  const commitTime = () => {
    const s = live()
    if (!s || !question || s.status !== 'active') return
    const draft = draftOf(s, question)
    if (draft.attemptId) return
    patchDraft(s, question, { activeMs: draft.activeMs + take() })
  }

  const immediate = session?.config.feedback === 'immediate'
  const draft = session && question ? draftOf(session, question) : undefined
  const graded = Boolean(draft?.attemptId)
  const attempt = graded ? attempts.find((a) => a.id === draft?.attemptId) : undefined
  const isLast = session ? session.cursor >= session.itemIds.length - 1 : true
  const answered = question && draft ? draftAnswered(question, draft) || question.interaction === 'ordering' : false
  const isOpen = question?.interaction === 'open'
  const referenceShown = Boolean(draft?.referenceShownAt)
  const lesson = session ? lessonContextOf(session) : undefined
  const recallPending = Boolean(session && question && !graded && isRecallFirst(session, question) && !draft?.recall)

  const goTo = (index: number) => {
    const s = live()
    if (!s) return
    commitTime()
    const latest = live()!
    saveSession({ ...latest, cursor: Math.max(0, Math.min(latest.itemIds.length - 1, index)) })
    setConfirming(false)
    window.scrollTo?.({ top: 0 })
  }
  const finish = () => {
    const s = live()
    if (!s) return
    commitTime()
    if (s.config.feedback === 'delayed') submitAll(live()!, content)
    else finishSession(live()!)
    // A lesson practice session returns to its lesson instead of a one-question report.
    if (lesson) navigate(back(`/lessons/${lesson.lessonId}?segment=${lesson.segmentId}`), { replace: true })
    else navigate(back(`/session/${id}/report`), { replace: true })
  }
  const check = (revealed = false) => {
    const s = live()
    if (!s || !question) return
    commitTime()
    gradeNow(live()!, question, { revealed })
  }
  const showReference = () => {
    const s = live()
    if (!s || !question) return
    commitTime()
    const t = now()
    patchDraft(live()!, question, { referenceShownAt: t, answeredAt: t, response: responseOf(live()!, question) })
  }
  const revealOptions = (recall: { text: string; dontKnow: boolean }) => {
    const s = live()
    if (!s || !question) return
    const t = now()
    patchDraft(s, question, { recall: { ...recall, at: t } })
    recordEvents([{ id: newId(), type: 'recall-attempted', at: t, itemId: question.id, ...(lesson ? { lessonId: lesson.lessonId, segmentId: lesson.segmentId } : {}) }])
  }
  const setConfidence = (confidence: Confidence) => {
    const s = live()
    if (s && question && !graded && !referenceShown && !recallPending) patchDraft(s, question, { confidence })
  }
  const setResponse = (response: Response) => {
    const s = live()
    if (s && question) patchDraft(s, question, { response })
  }
  const useHint = () => {
    const s = live()
    if (!s || !question || graded || !s.config.hintsAllowed) return
    const d = draftOf(s, question)
    if (d.hintsUsed < (question.hints?.length ?? 0)) patchDraft(s, question, { hintsUsed: d.hintsUsed + 1 })
  }
  const primary = () => {
    if (!session || !question) return
    if (!immediate) {
      if (isLast) setConfirming(true)
      else goTo(session.cursor + 1)
      return
    }
    if (graded) {
      if (isLast) finish()
      else goTo(session.cursor + 1)
    } else if (isOpen) {
      if (!referenceShown && draft?.confidence) showReference()
      else if (referenceShown) check()
    } else if (answered && draft?.confidence) check()
  }

  const selectOption = (index: number) => {
    const input = document.querySelector<HTMLInputElement>(`[data-option-index="${index}"] input`)
    if (input && !input.disabled) input.click()
  }
  const hotkeys: Record<string, () => void> = {
    enter: primary,
    'mod+enter': primary,
    h: useHint,
    b: () => question && toggleBookmark(question.id),
    f: () => {
      const s = live()
      if (s && question && !immediate) patchDraft(s, question, { flagged: !draftOf(s, question).flagged })
    },
    '?': () => setShowKeys((v) => !v),
    arrowright: () => !immediate && session && goTo(session.cursor + 1),
    arrowleft: () => !immediate && session && goTo(session.cursor - 1),
  }
  for (let i = 1; i <= 9; i++) hotkeys[String(i)] = () => selectOption(i - 1)
  for (const [key, confidence] of Object.entries(CONFIDENCE_KEY)) hotkeys[key] = () => setConfidence(confidence)
  useHotkeys(hotkeys, Boolean(session && session.status === 'active'))

  if (!session) {
    return (
      <EmptyState title="This session does not exist" action={<ButtonLink to="/modules">Go to study modules</ButtonLink>}>
        It may have been deleted, or it belongs to a different browser.
      </EmptyState>
    )
  }
  if (session.status !== 'active') return <Navigate to={back(lesson ? `/lessons/${lesson.lessonId}?segment=${lesson.segmentId}` : `/session/${id}/report`)} replace />
  if (!question) {
    return (
      <EmptyState title="This question is no longer available" action={<Button onClick={finish}>End the session</Button>}>
        The content was changed after the session started.
      </EmptyState>
    )
  }

  const questions = session.itemIds.map((qid) => content.questionById.get(qid)).filter((q): q is Question => Boolean(q))
  const answeredCount = questions.filter((q) => (immediate ? session.answers[q.id]?.attemptId : draftAnswered(q, session.answers[q.id]) || session.answers[q.id]?.confidence === 'did-not-know')).length
  const reason = (session.config.params.reasons as Record<string, WeaknessReason> | undefined)?.[question.id]
  const response = responseOf(session, question)
  const hints = question.hints ?? []
  const shuffle = shouldShuffle(question, session.config.shuffleOptions)
  const unanswered = questions.length - answeredCount
  const withoutConfidence = questions.filter((q) => draftAnswered(q, session.answers[q.id]) && !session.answers[q.id]?.confidence).length

  return (
    <div className="mx-auto max-w-4xl">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-muted">
            {lesson ? (
              <Link to={`/lessons/${lesson.lessonId}?segment=${lesson.segmentId}`} className="underline">
                Back to the lesson
              </Link>
            ) : (
              MODE_LABEL[session.mode]
            )}
          </p>
          <h1 className="truncate text-lg font-semibold tracking-tight">{session.title}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {session.deadlineAt && <Countdown deadlineAt={session.deadlineAt} onExpire={finish} />}
          <span className="text-sm text-muted tabular-nums" aria-live="polite">
            Question {session.cursor + 1} of {questions.length}
          </span>
          <Button size="sm" variant="ghost" icon="help" onClick={() => setShowKeys((v) => !v)} aria-expanded={showKeys}>
            Shortcuts
          </Button>
          <StudyControls
            fromToday={fromToday}
            fallback={lesson ? `/lessons/${lesson.lessonId}?segment=${lesson.segmentId}` : '/'}
            exitNote="Nothing is submitted: your answers so far are kept and the session stays open to resume."
          />
        </div>
      </header>

      <div className="mb-4 h-1 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label="Session progress" aria-valuemin={0} aria-valuemax={questions.length} aria-valuenow={answeredCount}>
        <div className="h-full bg-accent" style={{ width: `${(answeredCount / Math.max(1, questions.length)) * 100}%` }} />
      </div>

      {showKeys && (
        <Card className="mb-4 p-4">
          <h2 className="mb-2 text-sm font-semibold">Keyboard shortcuts</h2>
          <dl className="grid gap-x-6 gap-y-1.5 text-[13px] sm:grid-cols-2">
            {SHORTCUTS.map(([key, text]) => (
              <div key={key} className="flex items-center gap-2">
                <dt className="w-20 shrink-0">
                  <Kbd>{key}</Kbd>
                </dt>
                <dd className="text-muted">{text}</dd>
              </div>
            ))}
          </dl>
        </Card>
      )}

      <Card className="p-4 sm:p-6">
        {reason && (
          <p className="mb-3 text-[13px]">
            <Badge tone="warn">Why this is here</Badge> <span className="text-muted">{WEAKNESS_REASON_LABEL[reason]}</span>
          </p>
        )}
        <QuestionView
          key={question.id}
          question={question}
          response={response}
          onChange={setResponse}
          disabled={graded || referenceShown}
          reveal={graded && !isOpen}
          seed={session.seed}
          shuffle={shuffle}
          showTitle={immediate}
          hideAnswer={recallPending}
        />
        {recallPending && <RecallGate onReveal={revealOptions} />}

        {!graded && session.config.hintsAllowed && hints.length > 0 && (
          <div className="mt-4 space-y-2">
            {hints.slice(0, draft?.hintsUsed ?? 0).map((hint, i) => (
              <Callout key={i} tone="info" title={`Hint ${i + 1}`}>
                <RichText text={hint} />
              </Callout>
            ))}
            {(draft?.hintsUsed ?? 0) < hints.length && (
              <Button size="sm" onClick={useHint}>
                Show hint {(draft?.hintsUsed ?? 0) + 1} of {hints.length} (reduces the score)
              </Button>
            )}
          </div>
        )}

        {!graded && !recallPending && (
          <div className="mt-5 border-t border-line pt-4">
            <ConfidencePicker value={draft?.confidence} onChange={setConfidence} disabled={referenceShown} />
            {immediate && !isOpen && (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Button variant="primary" disabled={!answered || !draft?.confidence} onClick={() => check()}>
                  Check answer
                </Button>
                <Button variant="ghost" onClick={() => check(true)}>
                  I don’t know: show the answer
                </Button>
                {(!answered || !draft?.confidence) && <span className="text-[13px] text-muted">Answer and choose a confidence level to continue.</span>}
              </div>
            )}
            {immediate && isOpen && !referenceShown && (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Button variant="primary" disabled={!draft?.confidence} onClick={showReference}>
                  Show reference answer
                </Button>
                {!draft?.confidence && <span className="text-[13px] text-muted">Choose a confidence level first. Writing is optional if you rehearse aloud.</span>}
              </div>
            )}
          </div>
        )}

        {immediate && isOpen && referenceShown && !graded && (
          <div className="mt-5 border-t border-line pt-4">
            <Feedback
              question={question}
              rubricTicked={response.interaction === 'open' ? (response.rubric ?? {}) : {}}
              onRubricChange={(rubric) => response.interaction === 'open' && setResponse({ ...response, rubric })}
              answerText={response.interaction === 'open' ? response.text : undefined}
            />
            <div className="mt-4">
              <Button variant="primary" onClick={() => check()}>
                Save self-assessment
              </Button>
            </div>
          </div>
        )}

        {graded && attempt && (
          <div className="mt-5 border-t border-line pt-4" aria-live="polite">
            <Feedback question={question} outcome={outcomeOf(attempt)} rubricTicked={response.interaction === 'open' ? (response.rubric ?? {}) : undefined} answerText={response.interaction === 'open' ? response.text : undefined} />
            {attempt.recall && <RecallRating recall={attempt.recall} onRate={(rating) => rateRecall(attempt, rating)} />}
          </div>
        )}
      </Card>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ItemTools itemId={question.id} />
          {!immediate && (
            <Button size="sm" icon="flag" aria-pressed={Boolean(draft?.flagged)} className={draft?.flagged ? '!border-warn !bg-warn-soft' : ''} onClick={() => patchDraft(live()!, question, { flagged: !draft?.flagged })}>
              {draft?.flagged ? 'Flagged' : 'Flag for review'}
            </Button>
          )}
        </div>
        <div className="flex items-center gap-2">
          {!immediate && (
            <Button disabled={session.cursor === 0} onClick={() => goTo(session.cursor - 1)}>
              Previous
            </Button>
          )}
          {immediate && graded && (
            <Button variant="primary" onClick={primary}>
              {isLast ? 'Finish session' : 'Next question'}
            </Button>
          )}
          {!immediate && !isLast && (
            <Button variant="primary" onClick={() => goTo(session.cursor + 1)}>
              Next
            </Button>
          )}
          {!immediate && (
            <Button variant={isLast ? 'primary' : 'secondary'} onClick={() => setConfirming(true)}>
              Submit…
            </Button>
          )}
          {immediate && (
            <Button variant="ghost" onClick={() => (unanswered > 0 ? setConfirming(true) : finish())}>
              End session
            </Button>
          )}
        </div>
      </div>

      {confirming && (
        <Callout tone={unanswered ? 'warn' : 'info'} title={immediate ? 'End this session?' : 'Submit this session?'} className="mt-4">
          <p>
            {unanswered ? `${unanswered} of ${questions.length} questions are unanswered and will be reported as not attempted. ` : 'Every question has an answer. '}
            {withoutConfidence > 0 && `${withoutConfidence} answer${withoutConfidence > 1 ? 's have' : ' has'} no confidence level and will be recorded as uncertain. `}
            Answers cannot be changed afterwards.
          </p>
          <div className="mt-3 flex gap-2">
            <Button variant="primary" onClick={finish}>
              {immediate ? 'End and see the report' : 'Submit and see the report'}
            </Button>
            <Button onClick={() => setConfirming(false)}>Keep working</Button>
          </div>
        </Callout>
      )}

      {!immediate && (
        <Card className="mt-4 p-4">
          <Navigator session={session} questions={questions} onJump={goTo} />
        </Card>
      )}

      <p className="mt-4 text-xs text-muted">
        Progress is saved on this device as you go. <Link to="/analytics/scoring" className="underline">How scores work</Link>
      </p>
    </div>
  )
}
