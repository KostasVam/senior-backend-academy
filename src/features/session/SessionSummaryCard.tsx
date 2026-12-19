import { useMemo, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useApp, useMeta, useDerived } from '@/app/store'
import { moduleDef } from '@/content/curriculum'
import { now } from '@/domain/clock'
import { CONCEPT_STATE_LABEL } from '@/domain/concepts/states'
import { sessionSummary, type RaisedReason, type UncertainReason } from '@/domain/sessions/summary'
import { formatDuration } from '@/ui/labels'
import { Badge, Button, Callout, Card, CardHeader } from '@/ui/primitives'
import { STATE_TONE, useRunTarget } from '../concepts/useConceptActions'

const UNCERTAIN_LABEL: Record<UncertainReason, string> = {
  wrong: 'Wrong',
  guessed: 'Correct guess',
  unsure: 'Correct but unsure',
  'did-not-know': 'Did not know',
  'self-assessed': 'Self-assessed',
}
const RAISED_LABEL: Record<RaisedReason, string> = {
  'confident-wrong': 'Sure, but wrong',
  'did-not-know': 'Did not know',
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-1.5">
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </section>
  )
}

function None({ children }: { children: ReactNode }) {
  return <p className="text-[13px] text-muted">{children}</p>
}

export function SessionSummaryCard({ sessionId }: { sessionId: string }) {
  const content = useMeta()
  const derived = useDerived()
  // Attempts on the current item revisions, as every other view reads them.
  const attempts = derived.attempts
  const events = useApp((s) => s.events)
  const { run, error } = useRunTarget()
  const summary = useMemo(
    () =>
      sessionSummary({
        sessionId,
        knowledge: content.knowledge,
        knowledgeById: content.knowledgeById,
        lessons: content.lessons,
        questionIds: new Set(content.questionById.keys()),
        attempts,
        events,
        reviews: derived.reviews,
        evidenceOptions: derived.evidenceOptions,
        now: now(),
      }),
    [sessionId, content, derived, attempts, events],
  )
  if (!summary.answered) return null
  const title = (itemId: string) => content.questionById.get(itemId)?.title ?? itemId
  const reviewTotal = summary.reviews.withinDay + summary.reviews.withinWeek + summary.reviews.later

  return (
    <Card className="mt-4">
      <CardHeader
        title="Session summary"
        description="What you did, what your answers showed, and what comes next. Time and the number of answers are study activity, not evidence of learning; whether you retain a concept is checked on a later day."
      />
      {error && (
        <Callout tone="warn" className="mx-4">
          {error}
        </Callout>
      )}
      <div className="grid gap-5 p-4 md:grid-cols-2">
        <Section title="What you studied">
          <p className="text-[13px] text-muted">
            {summary.answered} {summary.answered === 1 ? 'answer' : 'answers'} in {formatDuration(summary.activeMs)} ·{' '}
            {summary.modules.map((m) => moduleDef(m).short).join(', ')}
          </p>
          {summary.concepts.length > 0 ? (
            <ul className="space-y-1 text-[13px]">
              {summary.concepts.map((l) => (
                <li key={l.concept.id} className="flex flex-wrap items-center gap-1.5">
                  <Link to={`/concepts/${l.concept.id}`} className="hover:underline">
                    {l.concept.title}
                  </Link>
                  {l.before === l.after ? (
                    <Badge tone={STATE_TONE[l.after]}>{CONCEPT_STATE_LABEL[l.after]}</Badge>
                  ) : (
                    <span
                      className="flex items-center gap-1"
                      aria-label={`from ${CONCEPT_STATE_LABEL[l.before]} to ${CONCEPT_STATE_LABEL[l.after]}`}
                    >
                      <Badge tone={STATE_TONE[l.before]}>{CONCEPT_STATE_LABEL[l.before]}</Badge>
                      <span aria-hidden="true">→</span>
                      <Badge tone={STATE_TONE[l.after]}>{CONCEPT_STATE_LABEL[l.after]}</Badge>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <None>None of these questions is mapped to a concept yet.</None>
          )}
          {summary.unmapped > 0 && summary.concepts.length > 0 && (
            <None>
              {summary.unmapped} {summary.unmapped === 1 ? 'answer is' : 'answers are'} on questions not yet mapped to a
              concept.
            </None>
          )}
        </Section>

        <Section title="Shown independently">
          {summary.shown.length ? (
            <p className="text-[13px]">
              Correct without guessing, on {summary.shown.map((c) => c.title).join(', ')}.
              {summary.newlyDemonstrated.length > 0 && (
                <> Now shown: {summary.newlyDemonstrated.map((c) => c.title).join(', ')}.</>
              )}
            </p>
          ) : (
            <None>
              No concept was shown independently this time. Answers within 18 hours of seeing the same question’s
              feedback, and guesses, do not count.
            </None>
          )}
        </Section>

        <Section title="Still uncertain">
          {summary.uncertain.length ? (
            <ul className="space-y-1 text-[13px]">
              {summary.uncertain.map((u, i) => (
                <li key={`${u.itemId}:${i}`} className="flex flex-wrap items-center gap-1.5">
                  <Badge tone={u.reason === 'wrong' || u.reason === 'did-not-know' ? 'bad' : 'warn'}>
                    {UNCERTAIN_LABEL[u.reason]}
                  </Badge>
                  <Link to={`/question/${u.itemId}`} className="hover:underline">
                    {title(u.itemId)}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <None>Every answer was correct and given with confidence.</None>
          )}
        </Section>

        <Section title="Misconceptions repaired">
          {summary.repaired.length ? (
            <ul className="space-y-1 text-[13px]">
              {summary.repaired.map((id) => (
                <li key={id}>
                  <Link to={`/question/${id}`} className="hover:underline">
                    {title(id)}
                  </Link>
                  <span className="text-muted">: wrong with confidence before, correct now.</span>
                </li>
              ))}
            </ul>
          ) : (
            <None>None this time.</None>
          )}
        </Section>

        <Section title="Raised for follow-up">
          {summary.raised.length ? (
            <ul className="space-y-1 text-[13px]">
              {summary.raised.map((r, i) => (
                <li key={`${r.itemId}:${i}`} className="flex flex-wrap items-center gap-1.5">
                  <Badge tone="bad">{RAISED_LABEL[r.reason]}</Badge>
                  <Link to={`/question/${r.itemId}`} className="hover:underline">
                    {title(r.itemId)}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <None>No new confident mistakes and no “I don’t know” answers.</None>
          )}
        </Section>

        <Section title="Reviews scheduled">
          {reviewTotal ? (
            <p className="text-[13px]">
              {summary.reviews.withinDay > 0 && <>{summary.reviews.withinDay} within a day. </>}
              {summary.reviews.withinWeek > 0 && <>{summary.reviews.withinWeek} within a week. </>}
              {summary.reviews.later > 0 && <>{summary.reviews.later} later.</>}
            </p>
          ) : (
            <None>No review was scheduled from these answers.</None>
          )}
        </Section>
      </div>
      {summary.next && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
          <div className="min-w-0 text-[13px]">
            <p className="font-medium">
              Next: {summary.next.action.title}{' '}
              <span className="font-normal text-muted">({summary.next.concept.title})</span>
            </p>
            <p className="text-muted">{summary.next.action.reason}</p>
          </div>
          <Button variant="primary" onClick={() => run(summary.next!.action.target, summary.next!.concept.title)}>
            Start
          </Button>
        </div>
      )}
    </Card>
  )
}
