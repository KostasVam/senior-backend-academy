import type { IsolationObservation, IsolationState, TxStatus } from '@/domain/sim/pgIsolation'
import { ScrollTable } from './ScrollTable'
import { LEVEL_LABEL, TXS } from '@/domain/sim/pgIsolation'
import type { LockTx, LocksObservation, LocksState } from '@/domain/sim/pgLocks'
import { Badge, type Tone } from '@/ui/primitives'
import type { StateViewProps } from './views'

const STATUS: Record<TxStatus, { label: string; tone: Tone }> = {
  'not-started': { label: 'Not started', tone: 'neutral' },
  active: { label: 'Running', tone: 'info' },
  waiting: { label: 'Waiting for a lock', tone: 'warn' },
  failed: { label: 'Failed', tone: 'bad' },
  committed: { label: 'Committed', tone: 'ok' },
  'rolled-back': { label: 'Rolled back', tone: 'neutral' },
}

export function IsolationView({ state, observation }: StateViewProps<IsolationState, IsolationObservation>) {
  const rows = Object.keys(state.versions)
  return (
    <div className="space-y-4">
      <p className="text-sm">
        Isolation level: <span className="font-semibold">{LEVEL_LABEL[state.level]}</span>
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {TXS.map((n) => {
          const t = state.tx[n]
          const view = observation.view[n]
          return (
            <div key={n} className="space-y-1 rounded border border-line p-3 text-sm">
              <div className="flex items-center gap-2">
                <span className="font-semibold">{n}</span>
                <Badge tone={STATUS[t.status].tone}>{STATUS[t.status].label}</Badge>
              </div>
              {state.level !== 'read-committed' && t.status !== 'not-started' && (
                <p className="text-muted">
                  Snapshot:{' '}
                  {t.snapshot === null
                    ? 'not taken yet (taken by the first statement)'
                    : `commits up to #${t.snapshot}`}
                </p>
              )}
              {view && <p>Would read now: {rows.map((r) => `${r} = ${view[r]}`).join(', ')}</p>}
              {Object.keys(t.writes).length > 0 && (
                <p>
                  Uncommitted changes:{' '}
                  {Object.entries(t.writes)
                    .map(([r, v]) => `${r} = ${v}`)
                    .join(', ')}
                </p>
              )}
              {t.waitingFor && (
                <p>
                  Waiting for {t.waitingFor.holder} to release {t.waitingFor.write.row}.
                </p>
              )}
              {t.error && <p className="font-mono text-xs">{t.error}</p>}
            </div>
          )
        })}
      </div>
      <ScrollTable label="Committed data">
        <table className="w-full text-sm">
          <caption className="mb-1 text-left text-sm font-semibold">Committed data</caption>
          <thead>
            <tr className="border-b border-line text-left">
              <th scope="col" className="p-1">
                Row
              </th>
              <th scope="col" className="p-1">
                Committed value
              </th>
              <th scope="col" className="p-1">
                Versions (value at commit #)
              </th>
              <th scope="col" className="p-1">
                Write lock held by
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r} className="border-b border-line">
                <th scope="row" className="p-1 text-left font-normal">
                  {r}
                </th>
                <td className="p-1 font-semibold">{observation.committed[r]}</td>
                <td className="p-1 text-muted">{state.versions[r]!.map((v) => `${v.value} @${v.at}`).join(' → ')}</td>
                <td className="p-1">{observation.lockHolder[r] ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollTable>
    </div>
  )
}

const POS: Record<LockTx, { x: number; y: number }> = {
  T1: { x: 60, y: 40 },
  T2: { x: 240, y: 40 },
  T3: { x: 150, y: 130 },
}

/** The waits-for graph: an arrow from a waiting transaction to the one it waits for. */
function WaitsForGraph({ order, observation }: { order: LockTx[]; observation: LocksObservation }) {
  const inCycle = new Set(observation.cycle)
  return (
    <svg
      viewBox={`0 0 300 ${order.length === 3 ? 170 : 84}`}
      className={`${order.length === 3 ? 'h-40' : 'h-20'} w-full max-w-sm`}
      aria-hidden="true"
    >
      <defs>
        <marker
          id="wf-arrow"
          viewBox="0 0 10 10"
          refX="9"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto-start-reverse"
        >
          <path d="M0,0 L10,5 L0,10 z" className="fill-current" />
        </marker>
      </defs>
      {observation.waitsFor.map((e, i) => {
        const a = POS[e.from]
        const b = POS[e.to]
        const dx = b.x - a.x
        const dy = b.y - a.y
        const len = Math.hypot(dx, dy)
        const k = 28 / len
        // Two opposite arrows run side by side: the perpendicular flips with the direction,
        // so the same offset puts them on opposite sides of the centre line.
        const off = order.length === 2 ? 7 : 0
        const ox = -(dy / len) * off
        const oy = (dx / len) * off
        return (
          <path
            key={i}
            d={`M${a.x + dx * k + ox},${a.y + dy * k + oy} L${b.x - dx * k + ox},${b.y - dy * k + oy}`}
            className={`fill-none ${inCycle.has(e.from) && inCycle.has(e.to) ? 'stroke-bad text-bad' : 'stroke-fg text-fg'}`}
            strokeWidth={inCycle.has(e.from) && inCycle.has(e.to) ? 2.5 : 1.5}
            strokeDasharray={inCycle.has(e.from) && inCycle.has(e.to) ? undefined : '5 4'}
            markerEnd="url(#wf-arrow)"
          />
        )
      })}
      {order.map((n) => (
        <g key={n}>
          <circle cx={POS[n].x} cy={POS[n].y} r="24" className="fill-surface stroke-line-strong" strokeWidth="1.5" />
          <text x={POS[n].x} y={POS[n].y + 5} textAnchor="middle" className="fill-fg text-[14px] font-semibold">
            {n}
          </text>
        </g>
      ))}
    </svg>
  )
}

export function LocksView({ state, observation }: StateViewProps<LocksState, LocksObservation>) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-[auto_1fr]">
        <div>
          <h3 className="text-sm font-semibold">Who waits for whom</h3>
          <WaitsForGraph order={state.order} observation={observation} />
          <p className="text-xs text-muted">Solid arrows are part of a cycle; dashed arrows are ordinary waits.</p>
        </div>
        <div className="space-y-2 text-sm">
          {observation.waitsFor.length === 0 ? (
            <p className="text-muted">Nobody is waiting.</p>
          ) : (
            <ul className="list-disc pl-5">
              {observation.waitsFor.map((e, i) => (
                <li key={i}>
                  {e.from} waits for {e.to} (row {e.row})
                </li>
              ))}
            </ul>
          )}
          <p>
            {observation.cycle.length ? (
              <>
                <Badge tone="bad">Deadlock</Badge> Cycle: {[...observation.cycle, observation.cycle[0]].join(' → ')}.
                Nobody in it can move until one fails.
              </>
            ) : (
              'No cycle: every wait will end when its holder finishes.'
            )}
          </p>
        </div>
      </div>
      <ScrollTable label="Transactions">
        <table className="w-full text-sm">
          <caption className="mb-1 text-left text-sm font-semibold">Transactions</caption>
          <thead>
            <tr className="border-b border-line text-left">
              <th scope="col" className="p-1">
                Transaction
              </th>
              <th scope="col" className="p-1">
                Status
              </th>
              <th scope="col" className="p-1">
                Holds
              </th>
              <th scope="col" className="p-1">
                Waiting for
              </th>
            </tr>
          </thead>
          <tbody>
            {state.order.map((n) => {
              const t = state.tx[n]!
              return (
                <tr key={n} className="border-b border-line">
                  <th scope="row" className="p-1 text-left font-normal">
                    {n}
                  </th>
                  <td className="p-1">
                    <Badge tone={STATUS[t.status].tone}>{STATUS[t.status].label}</Badge>
                    {t.error && <span className="ml-2 font-mono text-xs">{t.error}</span>}
                  </td>
                  <td className="p-1">
                    {Object.entries(t.holds)
                      .map(([r, m]) => `${r} ${m === 'share' ? 'FOR SHARE' : 'FOR UPDATE'}`)
                      .join(', ') || '—'}
                  </td>
                  <td className="p-1">
                    {t.waiting ? `${t.waiting.row} ${t.waiting.mode === 'share' ? 'FOR SHARE' : 'FOR UPDATE'}` : '—'}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </ScrollTable>
    </div>
  )
}
