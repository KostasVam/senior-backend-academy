import type { ChObservation, ChState } from '@/domain/sim/consistentHashing'
import { ScrollTable } from './ScrollTable'
import type { StateViewProps } from './views'

const th = 'p-1 text-left font-normal'
const pct = (x: number) => `${x.toFixed(1)}%`

/** Bars of keys per node for each scheme; decorative, the tables below carry the same figures. */
function LoadBars({ o }: { o: ChObservation }) {
  const top = Math.max(...o.schemes.flatMap((r) => r.load.map((l) => l.keys)), 1)
  return (
    <div className="grid gap-3 sm:grid-cols-3" aria-hidden="true">
      {o.schemes.map((r) => (
        <div key={r.id} className="min-w-0 space-y-1">
          <p className="text-xs font-semibold">{r.label}</p>
          {r.load.map((l) => (
            <div key={l.node} className="flex items-center gap-1 text-xs">
              <span className="w-12 shrink-0 font-mono">{l.node}</span>
              <span className="relative h-3 flex-1 rounded-sm border border-line">
                <span
                  className="absolute inset-y-0 left-0 rounded-sm bg-accent/60"
                  style={{ width: `${(100 * l.keys) / top}%` }}
                />
                <span
                  className="absolute inset-y-0 border-l-2 border-dashed border-fg"
                  style={{ left: `${(100 * r.mean) / top}%` }}
                />
              </span>
              <span className="w-10 shrink-0 text-right font-mono">{l.keys}</span>
            </div>
          ))}
        </div>
      ))}
      <p className="text-xs text-muted sm:col-span-3">The dashed line marks the mean load.</p>
    </div>
  )
}

export function ConsistentHashingView({ state, observation: o }: StateViewProps<ChState, ChObservation>) {
  return (
    <div className="space-y-4">
      <p className="text-sm">
        {o.keyCount} keys on {state.nodes.length} nodes ({state.nodes.join(', ')}) · V = {state.vnodes} virtual nodes
        per node for the third scheme
        {state.change ? ` · last change: ${state.change}` : ' · no change yet, so nothing has moved'}
      </p>
      <LoadBars o={o} />
      <ScrollTable label="Moved keys and load per scheme">
        <table className="w-full text-sm">
          <caption className="mb-1 text-left text-sm font-semibold">Moved keys and load per scheme</caption>
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className={th}>
                Scheme
              </th>
              <th scope="col" className={th}>
                Keys moved
              </th>
              <th scope="col" className={th}>
                Min load
              </th>
              <th scope="col" className={th}>
                Max load
              </th>
              <th scope="col" className={th}>
                Max/mean
              </th>
            </tr>
          </thead>
          <tbody>
            {o.schemes.map((r) => (
              <tr key={r.id} className="border-b border-line">
                <th scope="row" className={th}>
                  {r.label}
                </th>
                <td className="p-1 font-mono">
                  {r.moved} ({pct(r.movedPct)})
                </td>
                <td className="p-1 font-mono">{r.min}</td>
                <td className="p-1 font-mono">{r.max}</td>
                <td className="p-1 font-mono">{r.maxOverMean.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollTable>
      <ScrollTable label="Keys per node">
        <table className="w-full text-sm">
          <caption className="mb-1 text-left text-sm font-semibold">
            Keys per node (mean {(o.keyCount / state.nodes.length).toFixed(1)})
          </caption>
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className={th}>
                Node
              </th>
              {o.schemes.map((r) => (
                <th key={r.id} scope="col" className={th}>
                  {r.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {state.nodes.map((node, i) => (
              <tr key={node} className="border-b border-line">
                <th scope="row" className={`${th} font-mono`}>
                  {node}
                </th>
                {o.schemes.map((r) => (
                  <td key={r.id} className="p-1 font-mono">
                    {r.load[i]!.keys}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollTable>
      {state.change && (
        <div className="space-y-2">
          <p className="text-sm font-semibold">Where the moved keys went ({state.change})</p>
          {o.schemes.map((r) => (
            <div key={r.id} className="space-y-1 text-sm">
              <p>
                {r.label}:{' '}
                {r.moved === 0
                  ? 'no key moved.'
                  : `${r.moved} keys moved: ${r.transfers.map((t) => `${t.keys} from ${t.from} to ${t.to}`).join('; ')}.`}
              </p>
              {r.sample.length > 0 && (
                <p className="text-xs text-muted">
                  For example: {r.sample.map((m) => `${m.key} ${m.from} → ${m.to}`).join(', ')}.
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
