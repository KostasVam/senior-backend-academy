import type { ReactNode } from 'react'
import { ScrollTable } from './ScrollTable'
import type { OutboxObservation, OutboxState } from '@/domain/sim/outbox'
import { PATTERN_LABEL } from '@/domain/sim/outbox'
import { Badge } from '@/ui/primitives'
import type { StateViewProps } from './views'

function Box({ title, status, children }: { title: string; status?: ReactNode; children: ReactNode }) {
  return (
    <div className="space-y-2 rounded border border-line p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-semibold">{title}</h3>
        {status}
      </div>
      {children}
    </div>
  )
}

const up = (ok: boolean) => <Badge tone={ok ? 'ok' : 'bad'}>{ok ? 'Running' : 'Down'}</Badge>

export function OutboxView({ state, observation }: StateViewProps<OutboxState, OutboxObservation>) {
  const outbox = state.config.pattern === 'outbox'
  const c = state.consumer
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 text-xs">
        <Badge>{PATTERN_LABEL[state.config.pattern]}</Badge>
        <Badge>
          {state.config.idempotentConsumer ? 'Consumer records processed event ids' : 'Consumer does not deduplicate'}
        </Badge>
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <Box title="Order service" status={up(state.serviceUp)}>
          <p>{state.pending ? `Working on ${state.pending.order}: next it must ${state.pending.next}.` : 'Idle.'}</p>
        </Box>
        <Box title="Database">
          <p>Orders: {state.db.length ? state.db.join(', ') : 'none'}</p>
          {outbox && (
            <ul className="space-y-1">
              {state.outbox.map((r) => (
                <li key={r.event}>
                  outbox: {r.event}{' '}
                  <Badge tone={r.published ? 'neutral' : 'warn'}>{r.published ? 'published' : 'unpublished'}</Badge>
                </li>
              ))}
              {state.outbox.length === 0 && <li className="text-muted">Outbox table empty.</li>}
            </ul>
          )}
        </Box>
        {outbox && (
          <Box title="Relay" status={up(state.relay.up)}>
            <p>{state.relay.inHand ? `Published ${state.relay.inHand}, not marked yet.` : 'Nothing in hand.'}</p>
          </Box>
        )}
        <Box title="Broker and consumer">
          <ol className="space-y-1" aria-label="Events on the broker, oldest first">
            {state.broker.map((m, i) => (
              <li key={i}>
                <span className="font-mono text-xs text-muted">{i}</span> {m.event}
                {i < c.offset ? <span className="text-xs text-muted"> (read)</span> : null}
              </li>
            ))}
            {state.broker.length === 0 && <li className="text-muted">No events.</li>}
          </ol>
        </Box>
      </div>
      <ScrollTable label="Each order">
        <table className="w-full text-sm">
          <caption className="mb-1 text-left text-sm font-semibold">Each order</caption>
          <thead>
            <tr className="border-b border-line text-left">
              <th scope="col" className="p-1">
                Order
              </th>
              <th scope="col" className="p-1">
                Saved
              </th>
              <th scope="col" className="p-1">
                Events on the broker
              </th>
              <th scope="col" className="p-1">
                Times acted on
              </th>
              <th scope="col" className="p-1">
                Problem
              </th>
            </tr>
          </thead>
          <tbody>
            {state.config.orders.map((o) => (
              <tr key={o} className="border-b border-line">
                <th scope="row" className="p-1 text-left font-normal">
                  {o}
                </th>
                <td className="p-1">{state.db.includes(o) ? 'yes' : 'no'}</td>
                <td className="p-1">{state.broker.filter((m) => m.order === o).length}</td>
                <td className="p-1">{c.effects[o]}</td>
                <td className="p-1">
                  {observation.lost.includes(o) ? (
                    <Badge tone="bad">Event lost</Badge>
                  ) : observation.phantom.includes(o) ? (
                    <Badge tone="bad">Event for an order that does not exist</Badge>
                  ) : observation.appliedTwice.includes(o) ? (
                    <Badge tone="bad">Acted on twice</Badge>
                  ) : observation.duplicatedOnBroker.includes(o) ? (
                    <Badge tone="warn">Duplicate on the broker</Badge>
                  ) : (
                    <span className="text-muted">none</span>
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
