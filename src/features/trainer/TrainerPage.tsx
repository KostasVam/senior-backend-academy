import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useContent, useDerived } from '@/app/store'
import { CURRICULUM, moduleDef } from '@/content/curriculum'
import type { ModuleId } from '@/domain/content/schema'
import { WEAKNESS_REASON_LABEL, type WeaknessReason } from '@/domain/sessions/weakness'
import { Badge, Button, Callout, Card, CardHeader, Field, PageHeader, Segmented, Select, Stat } from '@/ui/primitives'
import { startWeakness } from '../session/create'
import { SessionHistory } from '../session/SessionHistory'

const REASONS: WeaknessReason[] = ['misconception', 'failed', 'due', 'guessed', 'uncertain', 'untested']

export function TrainerPage() {
  const content = useContent()
  const { weaknesses } = useDerived()
  const navigate = useNavigate()
  const [count, setCount] = useState(15)
  const [module, setModule] = useState<ModuleId | ''>('')
  const [error, setError] = useState<string | null>(null)
  const counts = Object.fromEntries(REASONS.map((r) => [r, weaknesses.filter((w) => w.reason === r).length])) as Record<WeaknessReason, number>
  const top = weaknesses.filter((w) => w.reason !== 'untested').slice(0, 12)

  const start = () => {
    const r = startWeakness(count, module || undefined)
    if (r.ok) navigate(`/session/${r.session.id}`)
    else setError(r.reason)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Weakness trainer"
        description="Questions chosen from your own history: confident mistakes first, then wrong answers, due reviews, lucky guesses and untested areas. Each question says why it was picked."
      />
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {REASONS.map((r) => (
          <Stat key={r} label={WEAKNESS_REASON_LABEL[r]} value={counts[r]} />
        ))}
      </div>
      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <p className="mb-1.5 text-[13px] font-medium">Questions</p>
            <Segmented label="Number of questions" value={count} onChange={setCount} options={[10, 15, 25].map((n) => ({ value: n, label: String(n) }))} />
          </div>
          <Field label="Module" className="w-64">
            <Select value={module} onChange={(e) => setModule(e.target.value as ModuleId | '')}>
              <option value="">All modules</option>
              {CURRICULUM.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.short}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <p className="text-[13px] text-muted">
          A session reserves room for each kind of weakness (40% mistakes, 25% due reviews, 15% low-confidence answers, 20% untested), takes at most 3 questions per subtopic and 40% from one module, and skips anything you saw in the last 18 hours,
          because re-answering from short-term memory does not show retention.{' '}
          <Link className="underline" to="/analytics/scoring">
            How this works
          </Link>
        </p>
        <Button variant="primary" icon="play" onClick={start}>
          Start training
        </Button>
        {error && <Callout tone="info">{error}</Callout>}
      </Card>

      {top.length > 0 && (
        <Card>
          <CardHeader title="Highest priority right now" />
          <ul className="divide-y divide-line">
            {top.map((w) => {
              const q = content.questionById.get(w.itemId)
              if (!q) return null
              return (
                <li key={w.itemId}>
                  <Link to={`/question/${q.id}`} className="flex flex-wrap items-center gap-3 px-4 py-2 text-[13px] hover:bg-surface-2">
                    <span className="min-w-0 flex-1 truncate max-sm:basis-full">{q.title}</span>
                    <span className="text-xs text-muted">{moduleDef(q.module).short}</span>
                    <Badge tone={w.reason === 'misconception' || w.reason === 'failed' ? 'bad' : w.reason === 'due' ? 'accent' : 'warn'}>{WEAKNESS_REASON_LABEL[w.reason]}</Badge>
                  </Link>
                </li>
              )
            })}
          </ul>
        </Card>
      )}
      <SessionHistory mode="weakness" title="Previous training sessions" />
    </div>
  )
}
