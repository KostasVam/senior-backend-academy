/**
 * Publishing an event when an order is saved: two dual-write orders and the transactional outbox.
 *
 * Modelled:
 * - commit-then-publish: the service commits the order, then publishes. A crash between the two
 *   leaves an order nobody hears about;
 * - publish-then-commit: the service publishes, then commits. If the commit fails, consumers act
 *   on an order that does not exist;
 * - outbox: the order and an outbox row are written in one database transaction. A relay polls
 *   unpublished rows, publishes each and marks it published. A relay that crashes after
 *   publishing and before marking publishes the row again after it restarts, so delivery is at
 *   least once and the consumer must deduplicate by event id.
 *
 * Simplified: one service instance, one relay, one consumer that applies events in broker order,
 * no broker acknowledgement failures, and the relay marks each row immediately after it is
 * published (not in batches). A log-tailing relay (change data capture) behaves the same way
 * for these failures. Pure.
 */
import type { SimModel } from './core'
import type { SimDefinition } from './registry'

export type Pattern = 'commit-then-publish' | 'publish-then-commit' | 'outbox'
export const PATTERN_LABEL: Record<Pattern, string> = {
  'commit-then-publish': 'Dual write: commit, then publish',
  'publish-then-commit': 'Dual write: publish, then commit',
  outbox: 'Transactional outbox',
}

export interface OutboxConfig {
  pattern: Pattern
  orders: string[]
  idempotentConsumer: boolean
}

export interface OutboxRow {
  event: string
  order: string
  published: boolean
}

export interface OutboxState {
  config: OutboxConfig
  /** Committed orders. */
  db: string[]
  outbox: OutboxRow[]
  /** Events on the broker, in order; duplicates are separate entries. */
  broker: { event: string; order: string }[]
  /** Dual write: the order the service is half-way through, and what it still has to do. */
  pending: { order: string; next: 'publish' | 'commit' } | null
  serviceUp: boolean
  relay: { up: boolean; inHand: string | null }
  consumer: { offset: number; applied: string[]; effects: Record<string, number> }
  handled: string[]
}

export type OutboxAction =
  | { type: 'handle'; order: string }
  | { type: 'publish' }
  | { type: 'commit' }
  | { type: 'commit-fails' }
  | { type: 'service-crash' }
  | { type: 'service-restart' }
  | { type: 'relay-publish' }
  | { type: 'relay-mark' }
  | { type: 'relay-crash' }
  | { type: 'relay-restart' }
  | { type: 'consume' }

export interface OutboxObservation {
  /** Committed orders with no event on the broker and none waiting in the outbox. */
  lost: string[]
  /** Events on the broker for orders that were never committed. */
  phantom: string[]
  /** Orders whose event is on the broker more than once. */
  duplicatedOnBroker: string[]
  /** Orders whose effect was applied more than once. */
  appliedTwice: string[]
}

const eventOf = (order: string) => `${order}-created`

export const outboxModel: SimModel<OutboxConfig, OutboxState, OutboxAction, OutboxObservation> = {
  id: 'transactional-outbox',

  init(config) {
    return {
      config,
      db: [],
      outbox: [],
      broker: [],
      pending: null,
      serviceUp: true,
      relay: { up: true, inHand: null },
      consumer: { offset: 0, applied: [], effects: Object.fromEntries(config.orders.map((o) => [o, 0])) },
      handled: [],
    }
  },

  apply(s, a) {
    const pattern = s.config.pattern
    switch (a.type) {
      case 'handle': {
        if (!s.config.orders.includes(a.order)) return { ok: false, reason: `There is no order ${a.order}.` }
        if (s.handled.includes(a.order)) return { ok: false, reason: `${a.order} has already been handled.` }
        if (!s.serviceUp) return { ok: false, reason: 'The service is down.' }
        if (s.pending) return { ok: false, reason: `The service is still busy with ${s.pending.order}.` }
        const handled = [...s.handled, a.order]
        if (pattern === 'outbox')
          return {
            ok: true,
            state: {
              ...s,
              handled,
              db: [...s.db, a.order],
              outbox: [...s.outbox, { event: eventOf(a.order), order: a.order, published: false }],
            },
            events: [
              `The service saves ${a.order} and an outbox row for ${eventOf(a.order)} in one transaction, which commits. Both exist or neither does.`,
            ],
          }
        if (pattern === 'commit-then-publish')
          return {
            ok: true,
            state: { ...s, handled, db: [...s.db, a.order], pending: { order: a.order, next: 'publish' } },
            events: [`The service commits ${a.order}. It still has to publish ${eventOf(a.order)}.`],
          }
        return {
          ok: true,
          state: { ...s, handled, pending: { order: a.order, next: 'publish' } },
          events: [`The service starts a transaction for ${a.order}; it will publish first and commit afterwards.`],
        }
      }
      case 'publish': {
        if (!s.pending || s.pending.next !== 'publish')
          return { ok: false, reason: 'Nothing is waiting to be published.' }
        const o = s.pending.order
        const broker = [...s.broker, { event: eventOf(o), order: o }]
        if (pattern === 'commit-then-publish')
          return {
            ok: true,
            state: { ...s, broker, pending: null },
            events: [`The service publishes ${eventOf(o)}. Done.`],
          }
        return {
          ok: true,
          state: { ...s, broker, pending: { order: o, next: 'commit' } },
          events: [`The service publishes ${eventOf(o)} before ${o} is committed. Consumers can see it now.`],
        }
      }
      case 'commit': {
        if (!s.pending || s.pending.next !== 'commit')
          return { ok: false, reason: 'No transaction is waiting to commit.' }
        const o = s.pending.order
        return {
          ok: true,
          state: { ...s, db: [...s.db, o], pending: null },
          events: [`The transaction commits: ${o} is saved.`],
        }
      }
      case 'commit-fails': {
        if (!s.pending || s.pending.next !== 'commit')
          return { ok: false, reason: 'No transaction is waiting to commit.' }
        const o = s.pending.order
        return {
          ok: true,
          state: { ...s, pending: null },
          events: [
            `The commit fails (say, a constraint violation) and the transaction rolls back: ${o} does not exist, but ${eventOf(o)} is already out.`,
          ],
        }
      }
      case 'service-crash': {
        if (!s.serviceUp) return { ok: false, reason: 'The service is already down.' }
        const lost = s.pending
        return {
          ok: true,
          state: { ...s, serviceUp: false, pending: null },
          events: [
            lost
              ? lost.next === 'publish' && pattern === 'commit-then-publish'
                ? `The service crashes before publishing. ${lost.order} is committed, and nothing remembers that its event was never sent.`
                : `The service crashes; the open transaction for ${lost.order} is rolled back.`
              : 'The service crashes between requests.',
          ],
        }
      }
      case 'service-restart':
        if (s.serviceUp) return { ok: false, reason: 'The service is running.' }
        return {
          ok: true,
          state: { ...s, serviceUp: true },
          events: ['The service restarts with no memory of unfinished work.'],
        }
      case 'relay-publish': {
        if (pattern !== 'outbox') return { ok: false, reason: 'There is no relay in a dual write.' }
        if (!s.relay.up) return { ok: false, reason: 'The relay is down.' }
        if (s.relay.inHand) return { ok: false, reason: `The relay must first mark ${s.relay.inHand} as published.` }
        const row = s.outbox.find((r) => !r.published)
        if (!row) return { ok: false, reason: 'No unpublished outbox rows.' }
        return {
          ok: true,
          state: {
            ...s,
            broker: [...s.broker, { event: row.event, order: row.order }],
            relay: { ...s.relay, inHand: row.event },
          },
          events: [`The relay reads the oldest unpublished row and publishes ${row.event}.`],
        }
      }
      case 'relay-mark': {
        if (!s.relay.up || !s.relay.inHand) return { ok: false, reason: 'The relay has nothing to mark.' }
        const ev = s.relay.inHand
        return {
          ok: true,
          state: {
            ...s,
            outbox: s.outbox.map((r) => (r.event === ev ? { ...r, published: true } : r)),
            relay: { ...s.relay, inHand: null },
          },
          events: [`The relay marks ${ev} as published in the outbox table.`],
        }
      }
      case 'relay-crash': {
        if (pattern !== 'outbox' || !s.relay.up) return { ok: false, reason: 'No relay is running.' }
        return {
          ok: true,
          state: { ...s, relay: { up: false, inHand: null } },
          events: [
            s.relay.inHand
              ? `The relay crashes after publishing ${s.relay.inHand} and before marking it. The row still says unpublished.`
              : 'The relay crashes.',
          ],
        }
      }
      case 'relay-restart':
        if (pattern !== 'outbox' || s.relay.up) return { ok: false, reason: 'The relay is running.' }
        return {
          ok: true,
          state: { ...s, relay: { up: true, inHand: null } },
          events: ['The relay restarts and polls for unpublished rows again.'],
        }
      case 'consume': {
        const msg = s.broker[s.consumer.offset]
        if (!msg) return { ok: false, reason: 'No new events on the broker.' }
        const seen = s.consumer.applied.includes(msg.event)
        const skip = s.config.idempotentConsumer && seen
        const exists = s.db.includes(msg.order)
        const c = s.consumer
        return {
          ok: true,
          state: {
            ...s,
            consumer: {
              offset: c.offset + 1,
              applied: seen ? c.applied : [...c.applied, msg.event],
              effects: skip ? c.effects : { ...c.effects, [msg.order]: (c.effects[msg.order] ?? 0) + 1 },
            },
          },
          events: [
            skip
              ? `The consumer reads ${msg.event}, finds its id already recorded and skips it.`
              : `The consumer reads ${msg.event} and acts on it (say, reserves stock)${exists ? '' : `, but ${msg.order} does not exist in the database`}${seen ? ', a second time' : ''}.`,
          ],
        }
      }
    }
  },

  observe(s) {
    const onBroker = (o: string) => s.broker.filter((m) => m.order === o).length
    const lost = s.db.filter(
      (o) => onBroker(o) === 0 && !s.outbox.some((r) => r.order === o && !r.published) && s.pending?.order !== o,
    )
    const phantom = [...new Set(s.broker.map((m) => m.order))].filter(
      (o) => !s.db.includes(o) && s.pending?.order !== o,
    )
    const duplicatedOnBroker = s.config.orders.filter((o) => onBroker(o) > 1)
    const appliedTwice = s.config.orders.filter((o) => (s.consumer.effects[o] ?? 0) > 1)
    return { lost, phantom, duplicatedOnBroker, appliedTwice }
  },

  invariants(s) {
    const out: string[] = []
    if (s.consumer.offset > s.broker.length) out.push('the consumer is past the end of the broker')
    for (const r of s.outbox) if (!s.db.includes(r.order)) out.push(`outbox row ${r.event} has no order`)
    if (s.config.pattern === 'outbox')
      for (const o of s.db) if (!s.outbox.some((r) => r.order === o)) out.push(`${o} has no outbox row`)
    for (const [o, n] of Object.entries(s.consumer.effects))
      if (n > s.broker.filter((m) => m.order === o).length)
        out.push(`${o} was applied more often than it was delivered`)
    if (s.config.idempotentConsumer)
      for (const [o, n] of Object.entries(s.consumer.effects))
        if (n > 1) out.push(`${o} applied twice despite deduplication`)
    return out
  },

  actions(s) {
    const out: OutboxAction[] = []
    if (s.serviceUp && !s.pending)
      for (const o of s.config.orders) if (!s.handled.includes(o)) out.push({ type: 'handle', order: o })
    if (s.serviceUp && s.pending?.next === 'publish') out.push({ type: 'publish' })
    if (s.serviceUp && s.pending?.next === 'commit') out.push({ type: 'commit' }, { type: 'commit-fails' })
    out.push(s.serviceUp ? { type: 'service-crash' } : { type: 'service-restart' })
    if (s.config.pattern === 'outbox') {
      if (s.relay.up && !s.relay.inHand && s.outbox.some((r) => !r.published)) out.push({ type: 'relay-publish' })
      if (s.relay.up && s.relay.inHand) out.push({ type: 'relay-mark' })
      out.push(s.relay.up ? { type: 'relay-crash' } : { type: 'relay-restart' })
    }
    if (s.consumer.offset < s.broker.length) out.push({ type: 'consume' })
    return out
  },

  describe(a) {
    switch (a.type) {
      case 'handle':
        return `Service: handle ${a.order}`
      case 'publish':
        return 'Service: publish the event'
      case 'commit':
        return 'Service: commit'
      case 'commit-fails':
        return 'Service: commit fails'
      case 'service-crash':
        return 'Crash the service'
      case 'service-restart':
        return 'Restart the service'
      case 'relay-publish':
        return 'Relay: publish the next row'
      case 'relay-mark':
        return 'Relay: mark it published'
      case 'relay-crash':
        return 'Crash the relay'
      case 'relay-restart':
        return 'Restart the relay'
      case 'consume':
        return 'Consumer: read the next event'
    }
  },
}

const cfg = (pattern: Pattern, idempotentConsumer = false): OutboxConfig => ({
  pattern,
  orders: ['o1', 'o2'],
  idempotentConsumer,
})
const A = <T extends OutboxAction['type']>(type: T, order?: string) =>
  (order ? { type, order } : { type }) as OutboxAction

export const definition: SimDefinition<OutboxConfig, OutboxState, OutboxAction, OutboxObservation> = {
  model: outboxModel,
  scenarios: [
    {
      id: 'commit-then-publish-crash',
      title: 'Dual write: commit, then publish, and crash in between',
      goal: 'Without a distributed transaction, an application cannot update two separate systems atomically. A crash between the two writes loses the event.',
      run: {
        config: cfg('commit-then-publish'),
        actions: [
          A('handle', 'o1'),
          A('publish'),
          A('consume'),
          A('handle', 'o2'),
          A('service-crash'),
          A('service-restart'),
        ],
      },
      narration: [
        'The service commits o1.',
        'It publishes o1-created.',
        'The consumer acts on o1.',
        'The service commits o2.',
        'The service crashes before publishing o2-created.',
        'It restarts. o2 exists, and nothing in this pattern will send an event for it.',
      ],
    },
    {
      id: 'publish-then-commit-rollback',
      title: 'Dual write: publish, then commit, and the commit fails',
      goal: 'Reversing the order swaps a lost event for an event about something that never happened.',
      run: {
        config: cfg('publish-then-commit'),
        actions: [A('handle', 'o1'), A('publish'), A('commit-fails'), A('consume')],
      },
      narration: [
        'The service begins saving o1.',
        'It publishes o1-created first.',
        'The commit fails and rolls back.',
        'The consumer acts on o1-created for an order that does not exist.',
      ],
    },
    {
      id: 'outbox-happy',
      title: 'Transactional outbox: the normal path',
      goal: 'The order and its event row commit together; a relay publishes the row afterwards.',
      run: {
        config: cfg('outbox'),
        actions: [A('handle', 'o1'), A('service-crash'), A('relay-publish'), A('relay-mark'), A('consume')],
      },
      narration: [
        'The service saves o1 and its outbox row in one transaction.',
        'The service crashes right after the commit. Nothing is lost: the event is a row in the database.',
        'The relay publishes o1-created.',
        'The relay marks the row published.',
        'The consumer acts on o1 once.',
      ],
    },
    {
      id: 'outbox-relay-crash',
      title: 'Transactional outbox: the relay crashes before marking',
      goal: 'The outbox never loses an event, but it can publish one twice: delivery is at least once.',
      run: {
        config: cfg('outbox'),
        actions: [
          A('handle', 'o1'),
          A('relay-publish'),
          A('relay-crash'),
          A('relay-restart'),
          A('relay-publish'),
          A('relay-mark'),
          A('consume'),
          A('consume'),
        ],
      },
      narration: [
        'The service saves o1 and its outbox row.',
        'The relay publishes o1-created.',
        'The relay crashes before marking the row.',
        'The relay restarts and sees the row as unpublished.',
        'It publishes o1-created again.',
        'This time it marks the row.',
        'The consumer acts on o1.',
        'The consumer reads the second copy and acts on o1 again.',
      ],
    },
    {
      id: 'outbox-idempotent-consumer',
      title: 'Transactional outbox with an idempotent consumer',
      goal: 'Recording processed event ids on the consumer side turns at-least-once delivery into one effect per event.',
      run: {
        config: cfg('outbox', true),
        actions: [
          A('handle', 'o1'),
          A('relay-publish'),
          A('relay-crash'),
          A('relay-restart'),
          A('relay-publish'),
          A('relay-mark'),
          A('consume'),
          A('consume'),
        ],
      },
      narration: [
        'The service saves o1 and its outbox row.',
        'The relay publishes o1-created.',
        'The relay crashes before marking the row.',
        'The relay restarts.',
        'It publishes o1-created again.',
        'It marks the row.',
        'The consumer acts on o1 and records the event id in the same transaction.',
        'The second copy finds the id recorded and is skipped.',
      ],
    },
  ],
  resolvers: {
    'o2-event': (_b, after) => (outboxModel.observe(after).lost.includes('o2') ? 'never' : 'later'),
    'phantom-consume': (_b, after) =>
      after.consumer.effects['o1'] === 1 && !after.db.includes('o1') ? 'acts-anyway' : 'ignored',
    'crash-after-commit': (_b, after) =>
      after.outbox.some((r) => r.order === 'o1' && !r.published) ? 'survives' : 'lost',
    'restart-republish': (_b, after) => String(after.broker.filter((m) => m.order === 'o1').length),
    'second-copy-effect': (_b, after) => String(after.consumer.effects['o1']),
  },
}
