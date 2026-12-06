import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useContent } from '@/app/store'
import { CURRICULUM } from '@/content/curriculum'
import { DIFFICULTIES, type Difficulty, type ModuleId } from '@/domain/content/schema'
import { isExamEligible } from '@/domain/sessions/exam'
import { DIFFICULTY_LABEL } from '@/ui/labels'
import { Button, Callout, Card, Checkbox, PageHeader, Segmented } from '@/ui/primitives'
import { startExam } from '../session/create'
import { SessionHistory } from '../session/SessionHistory'

export function ExamPage() {
  const content = useContent()
  const navigate = useNavigate()
  const [count, setCount] = useState(25)
  const [modules, setModules] = useState<ModuleId[]>([])
  const [difficulties, setDifficulties] = useState<Difficulty[]>([])
  const [timing, setTiming] = useState<'auto' | 'fixed'>('auto')
  const [minutes, setMinutes] = useState(30)
  const [error, setError] = useState<string | null>(null)
  const pool = content.questions.filter(
    (q) => isExamEligible(q) && (!modules.length || modules.includes(q.module)) && (!difficulties.length || difficulties.includes(q.difficulty)),
  )

  const start = () => {
    const r = startExam({ count, modules, difficulties, minutes: timing === 'fixed' ? minutes : undefined })
    if (r.ok) navigate(`/session/${r.session.id}`)
    else setError(r.reason)
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="Exam mode"
        description="Timed, shuffled questions and options, no hints and no feedback until you submit. The deadline is absolute: it keeps running if you close the tab, and the exam submits itself when time runs out."
      />
      <Card className="space-y-5 p-5">
        <div>
          <p className="mb-1.5 text-[13px] font-medium">Questions</p>
          <Segmented label="Number of questions" value={count} onChange={setCount} options={[15, 25, 40, 60].map((n) => ({ value: n, label: String(n) }))} />
        </div>
        <div>
          <p className="mb-1.5 text-[13px] font-medium">Time limit</p>
          <div className="flex flex-wrap items-center gap-3">
            <Segmented
              label="Time limit"
              value={timing}
              onChange={setTiming}
              options={[
                { value: 'auto', label: 'From question estimates' },
                { value: 'fixed', label: 'Fixed' },
              ]}
            />
            {timing === 'fixed' && (
              <label className="flex items-center gap-2 text-[13px]">
                <input
                  type="number"
                  min={5}
                  max={240}
                  value={minutes}
                  onChange={(e) => setMinutes(Math.max(5, Math.min(240, Number(e.target.value) || 30)))}
                  className="h-10 w-20 rounded-md border border-line-strong bg-surface px-2"
                />
                minutes
              </label>
            )}
          </div>
          {timing === 'auto' && <p className="mt-1 text-xs text-muted">The sum of each question’s estimated time plus 10%.</p>}
        </div>
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium">Difficulty</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {DIFFICULTIES.map((d) => (
              <Checkbox key={d} checked={difficulties.includes(d)} onChange={(on) => setDifficulties(on ? [...difficulties, d] : difficulties.filter((x) => x !== d))}>
                {DIFFICULTY_LABEL[d]}
              </Checkbox>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium">Modules</legend>
          <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
            {CURRICULUM.filter((m) => content.questionsByModule.get(m.id)?.some(isExamEligible)).map((m) => (
              <Checkbox key={m.id} checked={modules.includes(m.id)} onChange={(on) => setModules(on ? [...modules, m.id] : modules.filter((x) => x !== m.id))}>
                {m.short}
              </Checkbox>
            ))}
          </div>
          <p className="mt-1 text-xs text-muted">None selected means the whole curriculum, weighted by importance.</p>
        </fieldset>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary" icon="play" onClick={start} disabled={!pool.length}>
            Start the exam
          </Button>
          <span className="text-[13px] text-muted">
            {pool.length} questions available{pool.length < count ? `; the exam will have ${pool.length}` : ''}.
          </span>
        </div>
        {error && <Callout tone="warn">{error}</Callout>}
      </Card>
      <SessionHistory mode="exam" title="Previous exams" />
    </div>
  )
}
