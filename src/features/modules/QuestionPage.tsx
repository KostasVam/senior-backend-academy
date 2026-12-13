import { Link, useNavigate, useParams } from 'react-router'
import { useContent, useDerived } from '@/app/store'
import { moduleDef } from '@/content/curriculum'
import { attemptScore } from '@/domain/scoring'
import { CONFIDENCE_LABEL, formatDateTime, MODE_LABEL, percent, relativeDay } from '@/ui/labels'
import { Badge, Button, ButtonLink, Card, CardHeader, Collapsible, EmptyState } from '@/ui/primitives'
import { Feedback } from '@/ui/question/Feedback'
import { ItemTools } from '@/ui/question/ItemTools'
import { QuestionMeta } from '@/ui/question/QuestionView'
import { RichText } from '@/ui/RichText'
import { Exhibits } from '@/ui/exhibits/Exhibit'
import { now } from '@/domain/clock'
import { startCustomPractice } from '../session/create'
import { interviewPrompt } from '@/domain/guided/handoff'
import { academyLink } from '@/ui/academyLink'
import { CopyForCoach } from '@/ui/CopyForCoach'

/** A single question: read it, answer it on its own, see its history and review the explanation. */
export function QuestionPage() {
  const { id = '' } = useParams()
  const content = useContent()
  const { history, reviews } = useDerived()
  const navigate = useNavigate()
  const question = content.questionById.get(id)
  if (!question) return <EmptyState title="Question not found" action={<ButtonLink to="/modules">Study modules</ButtonLink>} />
  const h = history.get(id)
  const review = reviews.get(id)
  const module = moduleDef(question.module)

  const answer = () => {
    const result = startCustomPractice(question.title, [question.id])
    if (result.ok) navigate(`/session/${result.session.id}`)
  }

  return (
    <div className="mx-auto max-w-4xl">
      <nav aria-label="Breadcrumb" className="mb-2 text-[13px] text-muted">
        <Link to="/modules" className="hover:underline">
          Study modules
        </Link>{' '}
        /{' '}
        <Link to={`/modules/${module.id}`} className="hover:underline">
          {module.short}
        </Link>{' '}
        / <span className="font-mono">{question.id}</span>
      </nav>
      <Card className="p-4 sm:p-6">
        <QuestionMeta question={question} />
        <h1 className="mt-3 text-xl font-semibold tracking-tight">{question.title}</h1>
        <RichText text={question.prompt} className="mt-3" />
        <div className="mt-4">
          <Exhibits exhibits={question.exhibits} />
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
          <Button variant="primary" icon="play" onClick={answer}>
            Answer this question
          </Button>
          <ItemTools itemId={question.id} />
        </div>
        <div className="mt-3">
          <CopyForCoach
            label="Copy for my Coach: practise this as an interview question"
            build={() => interviewPrompt(question, academyLink)}
          />
        </div>
      </Card>

      <Card className="mt-4">
        <CardHeader
          title="Your history"
          description={
            review
              ? `Next review ${relativeDay(review.dueAt, now())}; current interval ${review.intervalDays} day${review.intervalDays === 1 ? '' : 's'}.`
              : 'Not scheduled for review until you answer it.'
          }
        />
        {h ? (
          <ul className="divide-y divide-line text-[13px]">
            {[...h.attempts].reverse().map(({ attempt, independent }) => (
              <li key={attempt.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2">
                <span className="w-36 text-muted">{formatDateTime(attempt.answeredAt)}</span>
                <Badge>{MODE_LABEL[attempt.mode]}</Badge>
                <Badge tone={attempt.grading.kind === 'auto' ? (attempt.grading.correct ? 'ok' : 'bad') : 'info'}>
                  {attempt.revealed ? 'Revealed' : attempt.grading.kind === 'auto' ? (attempt.grading.correct ? 'Correct' : `Score ${percent(attempt.grading.raw)}`) : `Self ${percent(attempt.grading.raw)}`}
                </Badge>
                <span className="text-muted">{CONFIDENCE_LABEL[attempt.confidence]}</span>
                <span className="ml-auto tabular-nums">counted {percent(attemptScore(attempt))}</span>
                {!independent && (
                  <Badge title="Within 18 hours of seeing the answer: counts toward repeat accuracy, not mastery.">Repeat</Badge>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-4 py-4 text-[13px] text-muted">Not attempted yet.</p>
        )}
      </Card>

      <div className="mt-4">
        <Collapsible title={h ? 'Explanation and answer' : 'Explanation and answer (reveals the solution)'}>
          {question.interaction !== 'open' && (
            <p className="mb-3 rounded-md border border-line bg-surface-2 px-3 py-2 text-[13px]">
              Reading the answer before trying the question means a later attempt shows recognition, not recall.
            </p>
          )}
          <AnswerKey question={question} />
          <Feedback question={question} className="mt-4" />
        </Collapsible>
      </div>
    </div>
  )
}

function AnswerKey({ question }: { question: ReturnType<typeof useContent>['questions'][number] }) {
  switch (question.interaction) {
    case 'single':
    case 'multi': {
      const correct = new Set(Array.isArray(question.answer) ? question.answer : [question.answer])
      return (
        <ul className="space-y-2">
          {question.options.map((o) => (
            <li key={o.id} className={`rounded-md border px-3 py-2 ${correct.has(o.id) ? 'border-ok bg-ok-soft' : 'border-line bg-surface'}`}>
              <RichText text={o.text} />
              <p className="mt-1 text-[13px] text-muted">
                <strong className={correct.has(o.id) ? 'text-ok' : ''}>{correct.has(o.id) ? 'Correct. ' : 'Incorrect. '}</strong>
                <RichText inline text={o.rationale} />
              </p>
            </li>
          ))}
        </ul>
      )
    }
    case 'boolean':
      return (
        <p className="font-medium">
          The statement is <strong>{question.answer ? 'true' : 'false'}</strong>.
        </p>
      )
    case 'fill-blanks':
      return (
        <ol className="list-decimal space-y-1 pl-5 text-[13px]">
          {question.blanks.map((b) => {
            const right = b.options.find((o) => o.id === b.answer)
            return (
              <li key={b.id}>
                <code>{right?.text}</code>: <RichText inline text={right?.rationale ?? ''} />
              </li>
            )
          })}
        </ol>
      )
    case 'matching':
      return (
        <ul className="space-y-1 text-[13px]">
          {question.left.map((l) => (
            <li key={l.id}>
              <RichText inline text={l.text} /> → <strong><RichText inline text={question.right.find((r) => r.id === question.pairs[l.id])?.text ?? ''} /></strong>
            </li>
          ))}
        </ul>
      )
    case 'ordering':
      return (
        <ol className="list-decimal space-y-1 pl-5 text-[13px]">
          {question.order.map((id) => (
            <li key={id}>
              <RichText inline text={question.items.find((i) => i.id === id)?.text ?? id} />
            </li>
          ))}
        </ol>
      )
    case 'line-select':
      return <p className="text-[13px]">Answer: line{question.answer.length > 1 ? 's' : ''} {question.answer.join(', ')}.</p>
    case 'numeric':
      return (
        <p className="text-[13px]">
          Reference value: <strong className="font-mono">{question.expected.toLocaleString('en-US', { maximumFractionDigits: 6 })} {question.unit}</strong> (full credit within {question.fullWithinPct}%).
        </p>
      )
    case 'open':
      return null
  }
}
