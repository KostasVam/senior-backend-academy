import { useMemo, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { useContent, useDerived } from '@/app/store'
import { now } from '@/domain/clock'
import { drillStatus, pickDrillQuestions, type DrillStatus } from '@/domain/drills'
import { generateEstimation, gradeEstimate, human, parseEstimate, type EstimateGrade, type EstimationProblem } from '@/domain/estimation'
import { createRng } from '@/domain/rng'
import { percent } from '@/ui/labels'
import { Button, Callout, Card, Input, Meter, PageHeader } from '@/ui/primitives'
import { startCustomPractice } from '../session/create'

const SIZES = [5, 10] as const

export function DrillsPage() {
  const content = useContent()
  const derived = useDerived()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const status = useMemo(() => drillStatus(content.questions, derived.history), [content, derived.history])

  const start = (s: DrillStatus, count: number) => {
    const ids = pickDrillQuestions(s.drill, content.questions, derived.history, count, createRng(`drill-${s.drill.id}-${now()}`))
    const result = startCustomPractice(`Drill · ${s.drill.title}`, ids)
    if (result.ok) navigate(`/session/${result.session.id}`)
    else setError(result.reason)
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Skill Drills"
        description="The same question bank, cut by the skill you exercise instead of the topic. Each sitting takes questions you have not tried first, then the ones you got wrong, then the ones you have not seen for longest."
      />
      {error && (
        <Callout tone="bad" title="The drill could not start">
          {error}
        </Callout>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        {status.map((s) => (
          <Card key={s.drill.id} className="flex flex-col p-4">
            <h2 className="text-[15px] font-semibold">{s.drill.title}</h2>
            <p className="mt-1 flex-1 text-[13px] text-muted">{s.drill.text}</p>
            <Meter className="mt-3" value={s.total ? s.attempted / s.total : 0} label={`${s.drill.title}: share of questions attempted`} />
            <p className="mt-1.5 text-xs text-muted">
              {s.attempted} of {s.total} attempted{s.attempted ? ` · ${percent(s.correct / s.attempted)} right the last time` : ''}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {SIZES.filter((n, i) => i === 0 || s.total >= n).map((n, i) => (
                <Button key={n} size="sm" variant={i === 0 ? 'primary' : 'secondary'} {...(i === 0 ? { icon: 'play' as const } : {})} onClick={() => start(s, n)}>
                  {Math.min(n, s.total)} questions
                </Button>
              ))}
            </div>
          </Card>
        ))}
      </div>
      <EstimationGenerator />
    </div>
  )
}

const GRADE: Record<EstimateGrade, { tone: 'ok' | 'warn' | 'bad'; title: string }> = {
  right: { tone: 'ok', title: 'Right: within 10%' },
  close: { tone: 'warn', title: 'Right order of magnitude, off by more than 10%' },
  off: { tone: 'bad', title: 'Off by more than a factor of two' },
}

function EstimationGenerator() {
  const [rng] = useState(() => createRng(`estimation-${now()}`))
  const [problem, setProblem] = useState<EstimationProblem>(() => generateEstimation(rng))
  const [text, setText] = useState('')
  const [given, setGiven] = useState<number | null>(null)
  const [tally, setTally] = useState({ right: 0, close: 0, off: 0 })
  const invalid = text.trim() !== '' && Number.isNaN(parseEstimate(text))
  const grade = given === null ? null : gradeEstimate(given, problem.answer)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const value = parseEstimate(text)
    if (Number.isNaN(value) || given !== null) return
    setGiven(value)
    const g = gradeEstimate(value, problem.answer)
    setTally((t) => ({ ...t, [g]: t[g] + 1 }))
  }
  const next = () => {
    setProblem(generateEstimation(rng, problem.kind))
    setText('')
    setGiven(null)
  }

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[15px] font-semibold">Estimation with fresh numbers</h2>
        <p className="text-xs text-muted">
          This sitting: {tally.right} right · {tally.close} close · {tally.off} off
        </p>
      </div>
      <p className="mt-1 text-[13px] text-muted">Do it in your head or on paper, as at a whiteboard. Problems are generated, so they never run out; they are practice only and do not change your mastery scores.</p>

      <h3 className="mt-4 text-sm font-semibold">{problem.title}</h3>
      <p className="mt-1 text-sm">{problem.prompt}</p>
      <form onSubmit={submit} className="mt-3 flex flex-wrap items-end gap-2">
        <div>
          <label htmlFor="estimate" className="mb-1 block text-[13px] font-medium">
            Your estimate, in {problem.unit}
          </label>
          <Input id="estimate" className="w-48" inputMode="decimal" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} disabled={given !== null} aria-invalid={invalid} aria-describedby="estimate-help" />
        </div>
        {given === null ? (
          <Button type="submit" variant="primary" disabled={!text.trim() || invalid}>
            Check
          </Button>
        ) : (
          <Button type="button" variant="primary" onClick={next}>
            Next problem
          </Button>
        )}
      </form>
      <p id="estimate-help" className={invalid ? 'mt-1 text-xs text-bad' : 'mt-1 text-xs text-muted'}>
        {invalid ? 'Enter a number, for example 1200, 1.2k or 3.5m.' : 'A number; k, m and b are accepted, as in 12k or 3.5m.'}
      </p>

      {grade && given !== null && (
        <div className="mt-3 space-y-3" aria-live="polite">
          <Callout tone={GRADE[grade].tone} title={GRADE[grade].title}>
            You said {human(given)} {problem.unit}; the calculation gives {human(problem.answer)}.
          </Callout>
          <div>
            <h4 className="mb-1 text-[13px] font-semibold">Worked steps</h4>
            <ol className="list-decimal space-y-0.5 pl-5 text-[13px]">
              {problem.steps.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
          </div>
          <p className="text-[13px]">
            <span className="font-semibold">Worth remembering: </span>
            {problem.rule}
          </p>
        </div>
      )}
    </Card>
  )
}
