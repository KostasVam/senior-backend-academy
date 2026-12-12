import type { PoolObservation, PoolState } from '@/domain/sim/threadPool'
import { ScrollTable } from './ScrollTable'
import type { StateViewProps } from './views'

const th = 'p-1 text-left font-normal'
const RECENT = 12
const fmt = (n: number | null, digits = 0) => (n === null ? '—' : n.toFixed(digits))

export function ThreadPoolView({ state, observation: o }: StateViewProps<PoolState, PoolObservation>) {
  const { workers, serviceTicks, queueCapacity } = state.config
  const shownQueue = Math.min(state.queue.length, 24)
  const rows = state.history.slice(-RECENT)
  return (
    <div className="space-y-3">
      <p className="text-sm">
        {workers} workers · service time {serviceTicks} ticks · queue{' '}
        {queueCapacity === null ? 'unbounded' : `capacity ${queueCapacity}`} · overflow is rejected.{' '}
        {o.time === null ? 'Nothing has happened yet.' : `After t=${o.time}.`}
      </p>
      <div className="space-y-2" aria-hidden="true">
        <div className="flex flex-wrap items-center gap-1 text-xs">
          <span className="w-16 shrink-0">Workers</span>
          {Array.from({ length: workers }, (_, i) => {
            const end = state.running[i]
            return (
              <span
                key={i}
                className={`rounded border px-2 py-1 font-mono ${end === undefined ? 'border-line text-muted' : 'border-accent bg-accent/20'}`}
              >
                {end === undefined ? 'idle' : `busy → t=${end}`}
              </span>
            )
          })}
        </div>
        <div className="flex flex-wrap items-center gap-1 text-xs">
          <span className="w-16 shrink-0">Queue</span>
          {state.queue.length === 0 && <span className="text-muted">empty</span>}
          {state.queue.slice(0, shownQueue).map((arrival, i) => (
            <span key={i} className="rounded border border-warn bg-warn/20 px-1 font-mono">
              in@{arrival}
            </span>
          ))}
          {state.queue.length > shownQueue && <span>+{state.queue.length - shownQueue} more</span>}
          {queueCapacity !== null &&
            Array.from({ length: queueCapacity - state.queue.length }, (_, i) => (
              <span key={`free-${i}`} className="rounded border border-dashed border-line px-1 font-mono text-muted">
                free
              </span>
            ))}
        </div>
      </div>
      <p className="text-sm">
        Busy {o.busy} of {workers} · queued {o.queued} · arrived {state.arrived} · completed {state.completed} ·
        rejected {state.rejected}. Wait per started task: median (p50) {fmt(o.waitP50)} ticks, mean {fmt(o.waitMean, 2)}
        , max {fmt(o.waitMax)}. Throughput {o.throughput.toFixed(3)} tasks per tick against a capacity of{' '}
        {(workers / serviceTicks).toFixed(3)}; utilisation {(o.utilisation * 100).toFixed(1)}%.{' '}
        {o.queueClearedAt === null
          ? 'The queue has not yet built up and drained.'
          : `The queue last drained to empty at t=${o.queueClearedAt}.`}
      </p>
      <p className="text-sm">
        Workers:{' '}
        {Array.from({ length: workers }, (_, i) =>
          state.running[i] === undefined ? 'idle' : `busy until t=${state.running[i]}`,
        ).join(', ')}
        . Queue, oldest first:{' '}
        {state.queue.length === 0
          ? 'empty'
          : `arrived at t=${state.queue.slice(0, shownQueue).join(', ')}${state.queue.length > shownQueue ? ` and ${state.queue.length - shownQueue} more` : ''}`}
        .
      </p>
      <ScrollTable label="Most recent ticks">
        <table className="w-full text-sm">
          <caption className="mb-1 text-left text-sm font-semibold">
            {rows.length < state.history.length ? `The last ${RECENT} ticks` : 'Every tick so far'}
          </caption>
          <thead>
            <tr className="border-b border-line text-left">
              {['t', 'Arrived', 'Started', 'Completed', 'Rejected', 'Busy', 'Queued'].map((h) => (
                <th key={h} scope="col" className="p-1">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.t} className="border-b border-line">
                <th scope="row" className={th}>
                  {r.t}
                </th>
                <td className="p-1">{r.arrived}</td>
                <td className="p-1">{r.started}</td>
                <td className="p-1">{r.completed}</td>
                <td className="p-1">{r.rejected ? <strong>{r.rejected}</strong> : 0}</td>
                <td className="p-1">{r.busy}</td>
                <td className="p-1">{r.queued}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="p-1 text-muted">
                  No ticks yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </ScrollTable>
    </div>
  )
}
