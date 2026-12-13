import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react'
import { Link, useParams } from 'react-router'
import { recordAttempts, useApp, useContent } from '@/app/store'
import { moduleDef } from '@/content/curriculum'
import { newId, now } from '@/domain/clock'
import type { Exercise, PythonExercise, SqlExercise } from '@/domain/content/exercise'
import { exerciseScore, pythonScore, type PythonRun, type SqlTable } from '@/domain/exercise/grade'
import { explainStatement, type SqlRunOutput } from '@/domain/exercise/sqlRun'
import type { Attempt } from '@/domain/types'
import { CodeBlock } from '@/ui/CodeBlock'
import { DIFFICULTY_LABEL, formatDate } from '@/ui/labels'
import { Badge, Button, ButtonLink, Callout, Card, Collapsible, EmptyState } from '@/ui/primitives'
import { References } from '@/ui/question/Feedback'
import { ItemTools } from '@/ui/question/ItemTools'
import { RichText } from '@/ui/RichText'
import { useStopwatch } from '@/ui/useStopwatch'
import { pythonEngine, sqlEngine, type EngineStatus } from './engine/client'
import { ExerciseNext } from './ExerciseNext'

const draftKey = (id: string, rev: number) => `sba:code:${id}:${rev}`
const readDraft = (e: Exercise): string => {
  try {
    return localStorage.getItem(draftKey(e.id, e.rev)) ?? e.starter
  } catch {
    return e.starter
  }
}

type Output =
  | { kind: 'sql'; label: string; run: SqlRunOutput; verdict?: { ok: boolean; message: string } }
  | { kind: 'python'; label: string; run: PythonRun; submitted: boolean }
  | { kind: 'failure'; message: string }

export function ExercisePage() {
  const { id = '' } = useParams()
  const exercise = useContent().exerciseById.get(id)
  if (!exercise) {
    return (
      <EmptyState title="Exercise not found" action={<ButtonLink to="/code">All exercises</ButtonLink>}>
        No exercise has the id “{id}”.
      </EmptyState>
    )
  }
  return <ExerciseRunner key={exercise.id} exercise={exercise} />
}

function useEngineStatus(kind: Exercise['kind']): EngineStatus {
  const engine = kind === 'sql' ? sqlEngine : pythonEngine
  return useSyncExternalStore(
    (onChange) => engine.subscribe(onChange),
    () => engine.status,
  )
}

function ExerciseRunner({ exercise }: { exercise: Exercise }) {
  const [code, setCode] = useState(() => readDraft(exercise))
  const [output, setOutput] = useState<Output | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [hints, setHints] = useState(0)
  const [failedSubmits, setFailedSubmits] = useState(0)
  const [finished, setFinished] = useState<'solved' | 'revealed' | null>(null)
  const startedAt = useRef(now())
  const take = useStopwatch(exercise.id)
  const status = useEngineStatus(exercise.kind)
  const previous = useApp((s) => s.attempts.findLast((a) => a.itemId === exercise.id && a.itemKind === 'exercise'))
  const escaped = useRef(false)

  useEffect(() => {
    try {
      if (code === exercise.starter) localStorage.removeItem(draftKey(exercise.id, exercise.rev))
      else localStorage.setItem(draftKey(exercise.id, exercise.rev), code)
    } catch {
      // Storage can be unavailable (private mode); the draft then lives only in this tab.
    }
  }, [code, exercise])

  const record = (solved: boolean, failed: number) => {
    const t = now()
    const attempt: Attempt = {
      id: newId(),
      itemId: exercise.id,
      itemKind: 'exercise',
      itemRev: exercise.rev,
      module: exercise.module,
      subtopic: exercise.subtopic,
      difficulty: exercise.difficulty,
      sessionId: `code-${exercise.id}`,
      mode: 'code',
      startedAt: startedAt.current,
      answeredAt: t,
      feedbackAt: t,
      activeMs: take(),
      response: { code, failedSubmits: failed },
      grading: { kind: 'auto', raw: exerciseScore({ solved, failedSubmits: failed }), correct: solved },
      // The code ran, so the result is evidence in itself: no separate confidence question.
      confidence: solved ? (failed === 0 ? 'knew' : 'uncertain') : 'did-not-know',
      hintsUsed: hints,
      revealed: !solved,
    }
    recordAttempts([attempt])
    setFinished(solved ? 'solved' : 'revealed')
  }

  const guard = async (label: string, work: () => Promise<void>) => {
    if (busy) return
    setBusy(label)
    try {
      await work()
    } catch (error) {
      setOutput({ kind: 'failure', message: error instanceof Error ? error.message : String(error) })
    } finally {
      setBusy(null)
    }
  }

  const run = (mode: 'run' | 'explain' | 'submit') =>
    guard(mode === 'submit' ? 'Checking' : 'Running', async () => {
      if (exercise.kind === 'sql') {
        if (mode === 'submit') {
          const result = await sqlEngine.call('submit', { setup: exercise.setup, solution: exercise.solution, ordered: exercise.ordered, check: exercise.check, datasets: exercise.datasets, sql: code }, 20)
          setOutput({ kind: 'sql', label: exercise.check ? 'Table after your statements' : 'Your result', run: result, verdict: result.verdict })
          settle(result.verdict.ok)
        } else {
          const sql = mode === 'explain' ? explainStatement(code) : code
          const result = await sqlEngine.call('run', { setup: exercise.setup, sql, check: mode === 'run' ? exercise.check : undefined })
          setOutput({ kind: 'sql', label: mode === 'explain' ? 'Execution plan' : exercise.check ? 'Table after your statements' : 'Result', run: result })
        }
      } else {
        const cases = mode === 'submit' ? exercise.cases : exercise.cases.filter((c) => c.example)
        const result = await pythonEngine.call('run', { source: code, testSetup: exercise.testSetup ?? '', cases })
        setOutput({ kind: 'python', label: mode === 'submit' ? 'All cases' : 'Example cases', run: result, submitted: mode === 'submit' })
        if (mode === 'submit') settle(pythonScore(result).correct)
      }
    })

  const settle = (passed: boolean) => {
    if (finished) return
    if (passed) record(true, failedSubmits)
    else setFailedSubmits((n) => n + 1)
  }

  const restart = () => {
    setFinished(null)
    setFailedSubmits(0)
    setHints(0)
    setOutput(null)
    setCode(exercise.starter)
    startedAt.current = now()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault()
      void run(event.shiftKey ? 'submit' : 'run')
      return
    }
    // Tab indents, as in an editor. Escape, then Tab, moves focus on, so the keyboard is never trapped.
    if (event.key === 'Tab' && !event.shiftKey && !event.altKey && !event.ctrlKey && !escaped.current) {
      event.preventDefault()
      const el = event.currentTarget
      const indent = exercise.kind === 'python' ? '    ' : '  '
      const { selectionStart, selectionEnd } = el
      setCode(code.slice(0, selectionStart) + indent + code.slice(selectionEnd))
      requestAnimationFrame(() => el.setSelectionRange(selectionStart + indent.length, selectionStart + indent.length))
    }
    escaped.current = event.key === 'Escape'
  }

  const examples = exercise.kind === 'python' ? exercise.cases.filter((c) => c.example) : []

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[13px] text-muted">
          <Link className="hover:underline" to="/code">
            Code Lab
          </Link>{' '}
          · {exercise.kind === 'sql' ? 'SQL on PostgreSQL' : 'Python'}
        </p>
        <h1 className="mt-1 text-xl font-semibold tracking-tight">{exercise.title}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
          <Badge>{moduleDef(exercise.module).short}</Badge>
          <Badge>{DIFFICULTY_LABEL[exercise.difficulty]}</Badge>
          <Badge>about {exercise.estimatedMinutes} min</Badge>
          {previous && (
            <span className="text-muted">
              Last time: {previous.grading.raw > 0 ? 'solved' : 'solution revealed'} on {formatDate(previous.answeredAt)}
            </span>
          )}
          <span className="ml-auto">
            <ItemTools itemId={exercise.id} compact />
          </span>
        </div>
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-2">
        <div className="space-y-3">
          <Card className="p-4">
            <RichText text={exercise.prompt} />
            {examples.length > 0 && (
              <div className="mt-3">
                <h2 className="mb-1 text-[13px] font-semibold">Examples</h2>
                <CodeBlock language="python" code={examples.map((c) => `>>> ${c.call}\n${c.expect}`).join('\n')} />
              </div>
            )}
          </Card>
          {exercise.kind === 'sql' && (
            <Collapsible title="Tables and data" defaultOpen>
              <CodeBlock language="sql" code={exercise.setup} />
              <p className="mt-2 text-xs text-muted">The tables are rebuilt from this script before every run, so you cannot break them.</p>
            </Collapsible>
          )}
          <Collapsible title={`Hints (${hints} of ${exercise.hints.length} shown)`}>
            <ol className="list-decimal space-y-2 pl-5 text-[13px]">
              {exercise.hints.slice(0, hints).map((h, i) => (
                <li key={i}>
                  <RichText text={h} />
                </li>
              ))}
            </ol>
            {hints < exercise.hints.length ? (
              <Button size="sm" className="mt-2" onClick={() => setHints((n) => n + 1)}>
                Show {hints ? 'the next' : 'a'} hint
              </Button>
            ) : (
              <p className="mt-2 text-xs text-muted">No more hints.</p>
            )}
            {!finished && <p className="mt-2 text-xs text-muted">Each hint lowers the score of this attempt a little.</p>}
          </Collapsible>
        </div>

        <div className="space-y-3">
          <div>
            <label htmlFor="code-editor" className="mb-1 block text-[13px] font-medium">
              Your {exercise.kind === 'sql' ? 'SQL' : 'Python'}
            </label>
            <textarea
              id="code-editor"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              onKeyDown={onKeyDown}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              rows={Math.min(28, Math.max(12, code.split('\n').length + 2))}
              aria-describedby="code-editor-help"
              className="block w-full resize-y rounded-md border border-line bg-code-bg px-3 py-2 font-mono text-[13px] leading-relaxed whitespace-pre focus-visible:outline-2 focus-visible:outline-accent"
            />
            <p id="code-editor-help" className="mt-1 text-xs text-muted">
              Ctrl+Enter runs, Ctrl+Shift+Enter submits. Tab indents; press Esc and then Tab to leave the editor.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" icon="play" disabled={Boolean(busy)} onClick={() => void run('run')}>
              {exercise.kind === 'python' ? 'Run examples' : 'Run'}
            </Button>
            {exercise.kind === 'sql' && (
              <Button variant="secondary" disabled={Boolean(busy)} onClick={() => void run('explain')}>
                Explain plan
              </Button>
            )}
            <Button variant="primary" icon="check" disabled={Boolean(busy)} onClick={() => void run('submit')}>
              Submit
            </Button>
            {!finished && (
              <Button variant="ghost" disabled={Boolean(busy)} onClick={() => record(false, failedSubmits)}>
                Show the solution
              </Button>
            )}
            {code !== exercise.starter && !finished && (
              <Button variant="ghost" disabled={Boolean(busy)} onClick={() => setCode(exercise.starter)}>
                Reset code
              </Button>
            )}
          </div>
          <p role="status" aria-live="polite" className="min-h-5 text-[13px] text-muted">
            {busy
              ? status === 'loading'
                ? `Loading the ${exercise.kind === 'sql' ? 'PostgreSQL' : 'Python'} engine. The first time this downloads about ${exercise.kind === 'sql' ? 15 : 14} MB.`
                : `${busy}…`
              : failedSubmits > 0 && !finished
                ? `${failedSubmits} submit${failedSubmits === 1 ? '' : 's'} did not pass. Running is free; each failed submit lowers the score a little.`
                : ''}
          </p>

          {output && <OutputView output={output} />}

          {finished && (
            <Card className="space-y-3 p-4">
              <Callout tone={finished === 'solved' ? 'ok' : 'info'} title={finished === 'solved' ? (failedSubmits ? `Solved after ${failedSubmits + 1} submits` : 'Solved on the first submit') : 'Solution revealed'}>
                {finished === 'solved'
                  ? 'This attempt is recorded. Compare your code with the reference below: passing is the start, and the alternatives are what an interviewer asks about next.'
                  : 'This attempt is recorded as not solved. Read the solution, then come back in a few days and write it without looking.'}
              </Callout>
              <Solution exercise={exercise} />
              <ExerciseNext exerciseId={exercise.id} />
              <Button onClick={restart}>Start again from the starter code</Button>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}

function Solution({ exercise }: { exercise: SqlExercise | PythonExercise }) {
  return (
    <>
      <CodeBlock language={exercise.kind === 'sql' ? 'sql' : 'python'} title="Reference solution" code={exercise.solution} />
      <RichText text={exercise.explanation} />
      <div>
        <h2 className="mb-1 text-[13px] font-semibold">Read</h2>
        <References references={exercise.references} />
      </div>
    </>
  )
}

const ROW_LIMIT = 200

function ResultTable({ table, label, totalRows }: { table: SqlTable; label: string; totalRows?: number | undefined }) {
  const count = totalRows ?? table.rows.length
  const plan = table.columns.length === 1 && table.columns[0] === 'QUERY PLAN'
  if (plan) return <CodeBlock language="plaintext" title={label} code={table.rows.map((r) => r[0] ?? '').join('\n')} />
  return (
    <figure className="overflow-hidden rounded-md border border-line">
      <figcaption className="border-b border-line bg-surface-2 px-3 py-1.5 text-xs text-muted">
        {label} · {count} row{count === 1 ? '' : 's'}
        {count > ROW_LIMIT ? `, first ${ROW_LIMIT} shown` : ''}
      </figcaption>
      <div className="max-h-96 overflow-auto">
        <table className="w-full border-collapse text-left font-mono text-xs">
          <thead className="sticky top-0 bg-surface">
            <tr>
              {table.columns.map((c, i) => (
                <th key={i} scope="col" className="border-b border-line px-3 py-1.5 font-semibold whitespace-nowrap">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.slice(0, ROW_LIMIT).map((row, r) => (
              <tr key={r} className="border-b border-line last:border-0">
                {row.map((cell, c) => (
                  <td key={c} className="px-3 py-1 whitespace-nowrap">
                    {cell === null ? <span className="text-muted italic">NULL</span> : cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  )
}

function OutputView({ output }: { output: Output }) {
  const body = useMemo(() => {
    if (output.kind === 'failure') {
      return (
        <Callout tone="bad" title="The code did not finish">
          {output.message}
        </Callout>
      )
    }
    if (output.kind === 'sql') {
      const { run, verdict } = output
      return (
        <>
          {verdict && (
            <Callout tone={verdict.ok ? 'ok' : 'warn'} title={verdict.ok ? 'Passed' : 'Not yet'}>
              {verdict.message}
            </Callout>
          )}
          {run.error && (
            <Callout tone="bad" title="PostgreSQL reported an error">
              <span className="font-mono text-[13px]">{run.error.message}</span>
              {run.error.position !== undefined && <span className="block text-xs">At character {run.error.position} of the statement.</span>}
            </Callout>
          )}
          {run.table && <ResultTable table={run.table} label={output.label} totalRows={run.totalRows} />}
          {!run.table && !run.error && <p className="text-[13px] text-muted">The statements ran and returned no rows{run.affected ? `; ${run.affected} row${run.affected === 1 ? '' : 's'} changed` : ''}.</p>}
        </>
      )
    }
    const { run } = output
    const score = pythonScore(run)
    return (
      <>
        {run.error ? (
          <Callout tone="bad" title="Your code raised an error while loading">
            <pre className="overflow-x-auto font-mono text-xs whitespace-pre-wrap">{run.error}</pre>
          </Callout>
        ) : (
          <Callout tone={score.correct ? 'ok' : 'warn'} title={`${output.label}: ${score.passed} of ${score.total} passed`}>
            {score.correct ? (output.submitted ? 'Every case passes.' : 'The examples pass. Submit to run the remaining cases.') : 'See the failing cases below.'}
          </Callout>
        )}
        {run.cases.length > 0 && (
          <ul className="space-y-1.5">
            {run.cases.map((c, i) => (
              <li key={i} className="rounded-md border border-line px-3 py-2 font-mono text-xs">
                <span className={c.ok ? 'text-ok' : 'text-bad'}>{c.ok ? 'pass' : 'FAIL'}</span> <span className="break-all">{c.call}</span>
                {!c.ok && (
                  <span className="mt-1 block break-all text-muted">
                    returned {c.got}
                    <br />
                    expected {c.expected}
                    {c.note && (
                      <>
                        <br />
                        {c.note}
                      </>
                    )}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        {run.stdout && <CodeBlock language="plaintext" title="Printed output" code={run.stdout.replace(/\n$/, '')} />}
      </>
    )
  }, [output])
  return (
    <section aria-label="Output" className="space-y-2">
      {body}
    </section>
  )
}
