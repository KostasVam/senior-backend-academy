import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useApp, useContent } from '@/app/store'
import { CURRICULUM } from '@/content/curriculum'
import { MOCK } from '@/domain/constants'
import type { ModuleId } from '@/domain/content/schema'
import type { MockDuration } from '@/domain/sessions/mock'
import { Button, ButtonLink, Callout, Card, Checkbox, PageHeader, Segmented } from '@/ui/primitives'
import { SessionHistory } from '../session/SessionHistory'
import { startMock } from './startMock'

export function MockListPage() {
  const content = useContent()
  const navigate = useNavigate()
  const sessions = useApp((s) => s.sessions)
  const [minutes, setMinutes] = useState<MockDuration>(45)
  const [modules, setModules] = useState<ModuleId[]>([])
  const [interviewer, setInterviewer] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const openByModule = (m: ModuleId) => content.questionsByModule.get(m)?.filter((q) => q.interaction === 'open').length ?? 0
  const active = Object.values(sessions).find((s) => s.mode === 'mock' && s.status === 'active')

  const start = () => {
    const r = startMock(minutes, modules, interviewer)
    if (r.ok) navigate(`/interviews/${r.session.id}`)
    else setError(r.reason)
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="Mock interviews"
        description="A timed technical interview made of open questions. Each question comes with follow-ups that get harder, as a real interviewer would push. Reference answers stay hidden until the end; then you assess each answer against its rubric."
      />
      {active && (
        <Callout tone="info" title="An interview is in progress">
          <ButtonLink size="sm" className="mt-1" to={`/interviews/${active.id}`}>
            Continue {active.title}
          </ButtonLink>
        </Callout>
      )}
      <Card className="space-y-5 p-5">
        <div>
          <p className="mb-1.5 text-[13px] font-medium">Length</p>
          <Segmented label="Interview length" value={minutes} onChange={setMinutes} options={MOCK.durations.map((m) => ({ value: m, label: `${m} minutes` }))} />
          <p className="mt-1 text-xs text-muted">
            30 minutes: about 4 questions. 45 minutes adds a design discussion. 60 minutes: about 8 questions. Every interview ends with a behavioural question when one is available.
          </p>
        </div>
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium">Focus (optional)</legend>
          <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
            {CURRICULUM.filter((m) => openByModule(m.id) > 0).map((m) => (
              <Checkbox key={m.id} checked={modules.includes(m.id)} onChange={(on) => setModules(on ? [...modules, m.id] : modules.filter((x) => x !== m.id))}>
                {m.short} <span className="text-muted">({openByModule(m.id)})</span>
              </Checkbox>
            ))}
          </div>
          <p className="mt-1 text-xs text-muted">With no focus, questions lean toward important modules where your mastery is lowest, and avoid questions from mocks in the last 30 days.</p>
        </fieldset>
        <ul className="list-disc space-y-1 pl-5 text-[13px] text-muted">
          <li>Answer out loud first if you can, then write the key points. Typing is slower than talking, so the time budget is generous.</li>
          <li>Ask for the next follow-up when you have finished an answer. The follow-ups come in a fixed order; the application cannot judge your answer, so it does not pretend to adapt.</li>
          <li>Self-assessed scores are capped at 85%, because marking your own answer tends to be generous.</li>
        </ul>
        <div>
          <Checkbox checked={interviewer} onChange={setInterviewer}>
            Someone else will interview me
          </Checkbox>
          <p className="mt-1 ml-6.5 text-xs text-muted">
            Hand this screen to a friend or colleague. They read each question to you and see what a strong answer covers, the red flags and the follow-ups, and tick what you actually said. You answer aloud and do not look at the screen. They do not need to know the topic.
          </p>
        </div>
        <Button variant="primary" icon="play" onClick={start}>
          Start the interview
        </Button>
        {error && <Callout tone="warn">{error}</Callout>}
      </Card>
      <SessionHistory mode="mock" title="Previous interviews" routeFor={(id) => `/interviews/${id}`} />
    </div>
  )
}
