import type { DeliveryObservation, DeliveryState } from '@/domain/sim/kafkaDelivery'
import { ScrollTable } from './ScrollTable'
import type { GroupObservation, GroupState } from '@/domain/sim/kafkaConsumerGroups'
import { Badge } from '@/ui/primitives'
import type { StateViewProps } from './views'

const cell = 'flex h-7 w-7 items-center justify-center rounded border text-[11px] font-mono'

/** One square per offset: its number of times processed is written inside, so colour is never the only cue. */
function OffsetStrip({
  processed,
  committed,
  position,
}: {
  processed: number[]
  committed: number
  position: number | null
}) {
  return (
    <div className="flex flex-wrap items-center gap-1" aria-hidden="true">
      {processed.map((n, o) => (
        <div key={o} className="relative">
          {o === committed && <span className="absolute -top-3 left-0 text-[10px] text-muted">C</span>}
          {position !== null && o === position && (
            <span className="absolute -top-3 right-0 text-[10px] text-accent">P</span>
          )}
          <div
            className={`${cell} ${n === 0 ? 'border-line text-muted' : n === 1 ? 'border-ok bg-ok/15' : 'border-bad bg-bad/15 font-semibold'}`}
          >
            {n === 0 ? '·' : `${n}×`}
          </div>
        </div>
      ))}
      {committed === processed.length && <span className="text-[10px] text-muted">C</span>}
    </div>
  )
}

export function ConsumerGroupView({ state, observation }: StateViewProps<GroupState, GroupObservation>) {
  return (
    <div className="space-y-4">
      <div>
        <h3 className="mb-2 text-sm font-semibold">Group members (generation {state.generation})</h3>
        <ul className="flex flex-wrap gap-2 text-sm">
          {state.members.map((m) => {
            const owns = state.owner.flatMap((o, p) => (o === m.name ? [`P${p}`] : []))
            return (
              <li key={m.name} className="rounded border border-line px-2 py-1">
                <span className="font-medium">{m.name}</span>{' '}
                {!m.alive ? (
                  <Badge tone="bad">Crashed</Badge>
                ) : owns.length ? (
                  <span className="text-muted">{owns.join(', ')}</span>
                ) : (
                  <Badge tone="warn">Idle</Badge>
                )}
              </li>
            )
          })}
          {state.members.length === 0 && <li className="text-muted">The group is empty.</li>}
        </ul>
      </div>
      <div className="space-y-3">
        <h3 className="text-sm font-semibold">Partitions</h3>
        <p className="text-xs text-muted">
          Each square is an offset: · not processed yet, 1× processed once, 2× processed twice. C marks the committed
          offset, P the owner&apos;s position.
        </p>
        {state.leo.map((_, p) => (
          <div key={p} className="flex items-center gap-3">
            <span className="w-24 shrink-0 text-sm">
              P{p} · {state.owner[p] ?? 'no owner'}
            </span>
            <OffsetStrip
              processed={state.processed[p]!}
              committed={state.committed[p]!}
              position={state.position[p] ?? null}
            />
          </div>
        ))}
      </div>
      <ScrollTable label="State as a table">
        <table className="w-full text-sm">
          <caption className="mb-1 text-left text-sm font-semibold">State as a table</caption>
          <thead>
            <tr className="border-b border-line text-left">
              <th scope="col" className="p-1">
                Partition
              </th>
              <th scope="col" className="p-1">
                Owner
              </th>
              <th scope="col" className="p-1">
                Committed
              </th>
              <th scope="col" className="p-1">
                Position
              </th>
              <th scope="col" className="p-1">
                End
              </th>
              <th scope="col" className="p-1">
                Lag
              </th>
              <th scope="col" className="p-1">
                Processed more than once
              </th>
            </tr>
          </thead>
          <tbody>
            {state.leo.map((end, p) => (
              <tr key={p} className="border-b border-line">
                <th scope="row" className="p-1 text-left font-normal">
                  P{p}
                </th>
                <td className="p-1">
                  {state.owner[p] ?? '—'}
                  {observation.stalled.includes(p) ? ' (stalled)' : ''}
                </td>
                <td className="p-1">{state.committed[p]}</td>
                <td className="p-1">{state.position[p] ?? '—'}</td>
                <td className="p-1">{end}</td>
                <td className="p-1">{observation.lag[p]}</td>
                <td className="p-1">{observation.duplicates[p]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollTable>
      <p className="text-sm">
        Total lag {observation.totalLag}. {observation.idle.length ? `Idle: ${observation.idle.join(', ')}.` : ''}{' '}
        {observation.stalled.length ? `Stalled: ${observation.stalled.map((p) => `P${p}`).join(', ')}.` : ''}
      </p>
    </div>
  )
}

const STATUS_LABEL = {
  unsent: 'Not sent',
  acked: 'Acknowledged',
  unacknowledged: 'Waiting: acknowledgement lost',
} as const

export function DeliveryView({ state, observation }: StateViewProps<DeliveryState, DeliveryObservation>) {
  const c = state.consumer
  const seen = new Map<string, number>()
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 text-xs">
        <Badge>{state.config.idempotentProducer ? 'Idempotent producer on' : 'Idempotent producer off'}</Badge>
        <Badge>
          {state.config.idempotentConsumer ? 'Consumer records applied ids' : 'Consumer does not deduplicate'}
        </Badge>
      </div>
      <div>
        <h3 className="mb-2 text-sm font-semibold">Partition log</h3>
        <ol className="flex flex-wrap gap-2" aria-label="Records in the partition, by offset">
          {state.log.map((r, o) => {
            const copy = (seen.get(r.message) ?? 0) + 1
            seen.set(r.message, copy)
            return (
              <li key={o} className={`rounded border px-2 py-1 text-sm ${copy > 1 ? 'border-bad' : 'border-line'}`}>
                <span className="font-mono text-xs text-muted">{o}</span> {r.message}
                {copy > 1 && <span className="text-xs font-semibold"> (copy {copy})</span>}
                {o === c.committed && <span className="text-xs text-muted"> ← committed</span>}
                {c.inFlight === o && <span className="text-xs text-accent"> ← in hand</span>}
              </li>
            )
          })}
          {state.log.length === 0 && <li className="text-sm text-muted">Empty.</li>}
        </ol>
        <p className="mt-2 text-sm">
          Consumer: {c.alive ? `running, next offset ${c.position}` : 'down'} · committed offset {c.committed}
        </p>
      </div>
      <ScrollTable label="Each message">
        <table className="w-full text-sm">
          <caption className="mb-1 text-left text-sm font-semibold">Each message</caption>
          <thead>
            <tr className="border-b border-line text-left">
              <th scope="col" className="p-1">
                Message
              </th>
              <th scope="col" className="p-1">
                Producer
              </th>
              <th scope="col" className="p-1">
                Copies in the log
              </th>
              <th scope="col" className="p-1">
                Times applied
              </th>
              <th scope="col" className="p-1">
                Outcome
              </th>
            </tr>
          </thead>
          <tbody>
            {state.config.messages.map((m) => (
              <tr key={m} className="border-b border-line">
                <th scope="row" className="p-1 text-left font-normal">
                  {m}
                </th>
                <td className="p-1">{STATUS_LABEL[state.status[m]!]}</td>
                <td className="p-1">{observation.copies[m]}</td>
                <td className="p-1">{state.effects[m]}</td>
                <td className="p-1">
                  {observation.duplicated.includes(m) ? (
                    <Badge tone="bad">Applied more than once</Badge>
                  ) : observation.lost.includes(m) ? (
                    <Badge tone="bad">Lost: committed past, never applied</Badge>
                  ) : state.effects[m] === 1 ? (
                    <Badge tone="ok">Applied once</Badge>
                  ) : (
                    <span className="text-muted">Not applied yet</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollTable>
    </div>
  )
}
