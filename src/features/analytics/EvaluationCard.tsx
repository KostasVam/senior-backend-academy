import { useMemo } from 'react'
import { useApp, useDerived, useMeta } from '@/app/store'
import { EVALUATION_PHASES, learningEvaluation, PHASE_LABEL } from '@/domain/analytics/evaluation'
import { now } from '@/domain/clock'
import { DataTable } from '@/ui/charts/ChartFrame'
import { Card, CardHeader } from '@/ui/primitives'

const LIMITATIONS = [
  'The questions in each phase differ, and so does their difficulty.',
  'You chose what to study and when, so the phases are not a controlled comparison.',
  'Prior experience shapes every phase, the first included.',
  'Seeing a question again makes it easier; delayed repeats are left out for that reason.',
  'Unsure answers count as correct here, and self-assessed answers rest on your own judgement.',
  'Retention is measured only where a delayed answer exists, which is often not yet.',
]

/** Results before and after instruction (specification section 33). Local and descriptive only. */
export function EvaluationCard() {
  const content = useMeta()
  const derived = useDerived()
  const events = useApp((s) => s.events)
  const evaluation = useMemo(
    () =>
      learningEvaluation({
        concepts: content.knowledge,
        lessons: content.lessons,
        attempts: derived.attempts,
        events,
        evidenceOptions: derived.evidenceOptions,
        now: now(),
      }),
    [content, derived, events],
  )
  const { phases } = evaluation

  return (
    <Card>
      <CardHeader
        level={3}
        title="Before and after lessons"
        description="Independent answers on the concepts a lesson has taught, by when they were given. A description of your own record, not a measure of what the application causes."
      />
      <div className="space-y-3 p-4 text-[13px]">
        {evaluation.concepts.length ? (
          <>
            <div className="overflow-x-auto">
              <DataTable
                data={{
                  columns: ['Phase', 'Concepts', 'Answers', 'Correct without guessing'],
                  rows: EVALUATION_PHASES.map((p) => [
                    PHASE_LABEL[p],
                    phases[p].concepts,
                    phases[p].answers,
                    phases[p].correct,
                  ]),
                }}
              />
            </div>
            <p className="text-muted">
              {evaluation.concepts.length} {evaluation.concepts.length === 1 ? 'concept' : 'concepts'} taught by a
              lesson so far. “Right after” is the first day after the first lesson activity on a concept; “a week or
              more later” counts only questions not answered before.
              {evaluation.repeatedDelayed > 0 &&
                ` ${evaluation.repeatedDelayed} delayed ${evaluation.repeatedDelayed === 1 ? 'answer was' : 'answers were'} on questions seen before and ${evaluation.repeatedDelayed === 1 ? 'is' : 'are'} left out.`}
            </p>
          </>
        ) : (
          <p className="text-muted">
            This appears once you have studied a lesson and answered questions on what it teaches.
          </p>
        )}
        <details>
          <summary className="cursor-pointer font-medium">Why these numbers prove little</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-muted">
            {LIMITATIONS.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </details>
      </div>
    </Card>
  )
}
