import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useContent } from '@/app/store'
import { moduleDef } from '@/content/curriculum'
import { DIFFICULTIES, type Difficulty, type ModuleId } from '@/domain/content/schema'
import { practicePool } from '@/domain/sessions/practice'
import { DIFFICULTY_LABEL } from '@/ui/labels'
import { Button, Callout, Checkbox, Field, Segmented, Select } from '@/ui/primitives'
import { startPractice } from '../session/create'

/** Topic practice setup: scope, difficulty, size and feedback timing. */
export function StartPractice({ module, subtopic: initialSubtopic }: { module?: ModuleId; subtopic?: string }) {
  const content = useContent()
  const navigate = useNavigate()
  const [subtopic, setSubtopic] = useState(initialSubtopic ?? '')
  const [difficulties, setDifficulties] = useState<Difficulty[]>([])
  const [count, setCount] = useState(10)
  const [feedback, setFeedback] = useState<'immediate' | 'delayed'>('immediate')
  const [includeOpen, setIncludeOpen] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const pool = practicePool(content.questions, { module, subtopic: subtopic || undefined, difficulties, includeOpen: includeOpen && feedback === 'immediate' })
  const def = module ? moduleDef(module) : undefined

  const start = () => {
    const result = startPractice({ module, subtopic: subtopic || undefined, difficulties, count, includeOpen }, feedback)
    if (result.ok) navigate(`/session/${result.session.id}`)
    else setError(result.reason)
  }

  return (
    <div className="space-y-4">
      {def && (
        <Field label="Subtopic">
          <Select value={subtopic} onChange={(e) => setSubtopic(e.target.value)}>
            <option value="">All subtopics</option>
            {def.subtopics.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <fieldset>
        <legend className="mb-1.5 text-[13px] font-medium">Difficulty</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {DIFFICULTIES.map((d) => (
            <Checkbox key={d} checked={difficulties.includes(d)} onChange={(on) => setDifficulties(on ? [...difficulties, d] : difficulties.filter((x) => x !== d))}>
              {DIFFICULTY_LABEL[d]}
            </Checkbox>
          ))}
        </div>
        <p className="mt-1 text-xs text-muted">None selected means all levels.</p>
      </fieldset>
      <div className="flex flex-wrap items-end gap-4">
        <div>
          <p className="mb-1.5 text-[13px] font-medium">Questions</p>
          <Segmented label="Number of questions" value={count} onChange={setCount} options={[5, 10, 20].map((n) => ({ value: n, label: String(n) }))} />
        </div>
        <div>
          <p className="mb-1.5 text-[13px] font-medium">Feedback</p>
          <Segmented
            label="Feedback timing"
            value={feedback}
            onChange={setFeedback}
            options={[
              { value: 'immediate', label: 'After each question' },
              { value: 'delayed', label: 'At the end' },
            ]}
          />
        </div>
      </div>
      <Checkbox checked={includeOpen && feedback === 'immediate'} disabled={feedback === 'delayed'} onChange={setIncludeOpen}>
        Include open interview questions (self-assessed)
        {feedback === 'delayed' && <span className="block text-xs text-muted">Open questions need the reference answer straight away, so they are left out when feedback comes at the end.</span>}
      </Checkbox>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" icon="play" onClick={start} disabled={!pool.length}>
          Start practice
        </Button>
        <span className="text-[13px] text-muted">{pool.length} questions match. Unseen questions come first, then those seen longest ago.</span>
      </div>
      {error && <Callout tone="warn">{error}</Callout>}
    </div>
  )
}
