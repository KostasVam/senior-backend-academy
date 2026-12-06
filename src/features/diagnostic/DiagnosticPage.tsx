import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useApp, useContent } from '@/app/store'
import { DIAGNOSTIC } from '@/domain/constants'
import { isDiagnosticEligible, type DiagnosticSize } from '@/domain/sessions/diagnostic'
import { Button, Callout, Card, PageHeader, Segmented } from '@/ui/primitives'
import { startDiagnostic } from '../session/create'
import { SessionHistory } from '../session/SessionHistory'

export function DiagnosticPage() {
  const content = useContent()
  const navigate = useNavigate()
  const sessions = useApp((s) => s.sessions)
  const [size, setSize] = useState<DiagnosticSize>(40)
  const [error, setError] = useState<string | null>(null)
  const eligible = content.questions.filter(isDiagnosticEligible).length
  const active = Object.values(sessions).find((s) => s.mode === 'diagnostic' && s.status === 'active')

  const start = () => {
    const r = startDiagnostic(size)
    if (r.ok) navigate(`/session/${r.session.id}`)
    else setError(r.reason)
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="Diagnostic assessment"
        description="A stratified sample of the curriculum to find where your gaps are. No feedback until the end, no hints, and questions you have seen recently are avoided."
      />
      {active && (
        <Callout tone="info" title="A diagnostic is in progress">
          <Link to={`/session/${active.id}`} className="underline">
            Continue {active.title}
          </Link>
        </Callout>
      )}
      <Card className="p-5">
        <h2 className="text-sm font-semibold">Length</h2>
        <div className="mt-2">
          <Segmented label="Number of questions" value={size} onChange={setSize} options={DIAGNOSTIC.sizes.map((n) => ({ value: n, label: `${n} questions` }))} />
        </div>
        <ul className="mt-4 list-disc space-y-1 pl-5 text-[13px] text-muted">
          <li>
            <strong className="text-fg">20 questions</strong> (about 25 minutes) cannot cover 21 modules, so questions are spread across 8 domains and the report is at domain level.
          </li>
          <li>
            <strong className="text-fg">40 or 60 questions</strong> are spread across modules, weighted toward the areas that matter most for senior backend roles, with a difficulty mix of roughly 20% foundational, 40% intermediate, 30% advanced and 10%
            expert.
          </li>
          <li>Only automatically graded questions are used. Leadership is assessed through open questions in mock interviews instead.</li>
          <li>For each answer, say how sure you were. A correct guess is reported as a gap, not as knowledge.</li>
        </ul>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button variant="primary" icon="play" onClick={start} disabled={!eligible}>
            Start the diagnostic
          </Button>
          <span className="text-[13px] text-muted">{eligible} eligible questions in the bank.</span>
        </div>
        {error && (
          <Callout tone="warn" className="mt-3">
            {error}
          </Callout>
        )}
      </Card>
      <SessionHistory mode="diagnostic" title="Previous diagnostics" />
    </div>
  )
}
