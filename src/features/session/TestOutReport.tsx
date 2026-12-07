import { Link } from 'react-router'
import { useApp, useContent } from '@/app/store'
import { TEST_OUT_OUTCOME_LABEL, testOutOutcome, type TestOutOutcome } from '@/domain/concepts/testOut'
import type { SessionRecord } from '@/domain/types'
import { Badge, Card, CardHeader, type Tone } from '@/ui/primitives'

const TONE: Record<TestOutOutcome, Tone> = {
  'not-assessed': 'neutral',
  unfamiliar: 'bad',
  partial: 'warn',
  'not-independently-demonstrated': 'info',
  demonstrated: 'ok',
  retained: 'ok',
}

/** Per-concept outcomes of a Test Out session. */
export function TestOutReport({ session }: { session: SessionRecord }) {
  const content = useContent()
  const history = useApp((s) => s.attempts)
  const ids = (session.config.params.testOut as string[] | undefined) ?? []
  const tooFew = new Set((session.config.params.tooFewItems as string[] | undefined) ?? [])
  const mine = history.filter((a) => a.sessionId === session.id)
  const rows = ids.flatMap((id) => {
    const concept = content.knowledgeById.get(id)
    return concept ? [{ concept, result: testOutOutcome(concept, mine, history, session.startedAt) }] : []
  })
  return (
    <Card className="mt-4">
      <CardHeader
        title="Test Out results"
        description="Each result describes this test, not you. It is based only on independent answers given here; earlier answers count only for “Retained”."
      />
      <ul className="divide-y divide-line">
        {rows.map(({ concept, result }) => (
          <li key={concept.id} className="flex flex-wrap items-start justify-between gap-2 p-4">
            <div className="min-w-0">
              <Link to={`/concepts/${concept.id}`} className="font-medium hover:underline">
                {concept.title}
              </Link>
              <p className="mt-0.5 text-[13px] text-muted">{result.reason}</p>
              {tooFew.has(concept.id) && (
                <p className="mt-0.5 text-[13px] text-muted">
                  This concept has fewer than two questions available, so a Test Out cannot demonstrate it.
                </p>
              )}
            </div>
            <div className="text-right">
              <Badge tone={TONE[result.outcome]}>{TEST_OUT_OUTCOME_LABEL[result.outcome]}</Badge>
              {result.answered > 0 && (
                <p className="mt-1 text-xs text-muted">
                  {result.correct} of {result.answered} correct
                </p>
              )}
            </div>
          </li>
        ))}
      </ul>
    </Card>
  )
}
