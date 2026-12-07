import type { JThreadState, ProgramDef, ThreadsObservation, ThreadsState } from '@/domain/sim/javaThreads'
import { ScrollTable } from './ScrollTable'
import { PROGRAMS } from '@/domain/sim/javaThreads'
import { Badge, type Tone } from '@/ui/primitives'
import type { StateViewProps } from './views'

const STATE_TONE: Record<JThreadState, Tone> = { RUNNABLE: 'info', BLOCKED: 'warn', TERMINATED: 'neutral' }

const show = (v: number | null | undefined, field?: string) =>
  v === null || v === undefined ? 'null' : field === 'instance' ? `Helper #${v}` : String(v)

export function ThreadsView({ state, observation }: StateViewProps<ThreadsState, ThreadsObservation>) {
  const program = PROGRAMS[state.program] as ProgramDef
  return (
    <div className="space-y-4">
      {observation.deadlocked && (
        <p className="text-sm">
          <Badge tone="bad">Deadlock</Badge> Every unfinished thread is BLOCKED on a monitor another one holds. The JVM
          will not resolve this: the threads stay blocked until the process is restarted.
        </p>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        {Object.entries(state.threads).map(([name, t]) => {
          const prog = program.threads[name]!
          const step = prog.steps[t.pc]
          const current = observation.line[name]
          return (
            <div key={name} className="space-y-2 rounded border border-line p-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">Thread {name}</span>
                <Badge tone={STATE_TONE[t.state]}>{t.state}</Badge>
                {observation.blockedOn[name] && (
                  <span className="text-muted">waiting for {observation.blockedOn[name]}</span>
                )}
              </div>
              <pre className="overflow-x-auto rounded bg-surface-2 p-2 font-mono text-xs">
                {prog.source.map((line, i) => (
                  <div key={i} className={i === current ? 'rounded bg-accent/15 font-semibold' : undefined}>
                    <span aria-hidden="true">{i === current ? '▶ ' : '  '}</span>
                    {line}
                  </div>
                ))}
              </pre>
              <p>
                Next step: {step ? step.text : 'none (finished)'}
                {current !== null && current !== undefined && <span className="sr-only">, on line {current + 1}</span>}
              </p>
              {Object.keys(t.regs).length > 0 && (
                <p className="text-muted">
                  Own registers:{' '}
                  {Object.entries(t.regs)
                    .map(([r, v]) => `${r} = ${show(v, r === 'seen' ? 'instance' : undefined)}`)
                    .join(', ')}
                </p>
              )}
              {t.holds.length > 0 && <p>Holds: {t.holds.join(', ')}</p>}
            </div>
          )
        })}
      </div>
      <ScrollTable label="Shared memory">
        <table className="w-full text-sm">
          <caption className="mb-1 text-left text-sm font-semibold">Shared memory</caption>
          <thead>
            <tr className="border-b border-line text-left">
              <th scope="col" className="p-1">
                Field or monitor
              </th>
              <th scope="col" className="p-1">
                Value or owner
              </th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(state.fields).map(([f, v]) => (
              <tr key={f} className="border-b border-line">
                <th scope="row" className="p-1 text-left font-normal">
                  {f}
                </th>
                <td className="p-1 font-semibold">
                  {show(v, f)}
                  {observation.expectedCount !== null && f === 'count' && (
                    <span className="ml-2 font-normal text-muted">
                      ({observation.expectedCount} increment{observation.expectedCount === 1 ? '' : 's'} completed)
                    </span>
                  )}
                </td>
              </tr>
            ))}
            {Object.entries(state.owner).map(([m, owner]) => (
              <tr key={m} className="border-b border-line">
                <th scope="row" className="p-1 text-left font-normal">
                  monitor of {m}
                </th>
                <td className="p-1">{owner ? `held by ${owner}` : 'free'}</td>
              </tr>
            ))}
            {state.program.startsWith('lazy') && (
              <tr className="border-b border-line">
                <th scope="row" className="p-1 text-left font-normal">
                  Helpers constructed
                </th>
                <td className="p-1 font-semibold">{state.constructed}</td>
              </tr>
            )}
            {state.program === 'cas-increment' && (
              <tr className="border-b border-line">
                <th scope="row" className="p-1 text-left font-normal">
                  Failed compareAndSet attempts
                </th>
                <td className="p-1">{state.casFailures}</td>
              </tr>
            )}
          </tbody>
        </table>
      </ScrollTable>
    </div>
  )
}
