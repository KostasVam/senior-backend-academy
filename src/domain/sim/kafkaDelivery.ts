/**
 * Kafka delivery semantics end to end: a producer, one partition, one consumer and the side
 * effect the consumer applies (for example a charge).
 *
 * Modelled:
 * - a send whose acknowledgement is lost leaves the producer unsure; its retry appends a second
 *   copy, unless the idempotent producer is on, in which case the broker recognises the
 *   producer's sequence number and keeps one copy;
 * - the consumer reads at its position and commits a position; after a crash it restarts at
 *   the committed offset. Committing before processing can lose a record (at most once);
 *   processing before committing can apply it twice (at least once);
 * - an idempotent consumer records each applied message id together with its effect (as in one
 *   database transaction) and skips ids it has already applied.
 *
 * Simplified: one partition, one producer session, no batching, no transactions, no
 * read_committed; a lost acknowledgement is an explicit action rather than a timeout. Pure.
 */
import type { SimModel } from './core'
import type { SimDefinition } from './registry'

export interface DeliveryConfig {
  messages: string[]
  idempotentProducer: boolean
  idempotentConsumer: boolean
}

export type SendStatus = 'unsent' | 'acked' | 'unacknowledged'

export interface DeliveryState {
  config: DeliveryConfig
  status: Record<string, SendStatus>
  /** The partition: each record carries its message id and the producer's sequence number. */
  log: { message: string; sequence: number }[]
  consumer: {
    alive: boolean
    /** Next offset to read; null while the consumer is down. */
    position: number | null
    committed: number
    /** Offset read but not yet processed. */
    inFlight: number | null
  }
  /** Times each message's side effect was applied. */
  effects: Record<string, number>
  /** Message ids an idempotent consumer has recorded as applied. */
  applied: string[]
}

export type DeliveryAction =
  | { type: 'send'; message: string }
  | { type: 'send-ack-lost'; message: string }
  | { type: 'retry'; message: string }
  | { type: 'poll' }
  | { type: 'process' }
  | { type: 'commit' }
  | { type: 'crash' }
  | { type: 'restart' }

export interface DeliveryObservation {
  copies: Record<string, number>
  /** Messages applied more than once. */
  duplicated: string[]
  /** Messages in the log whose offsets are all behind the committed offset but never applied. */
  lost: string[]
}

const append = (s: DeliveryState, message: string): DeliveryState['log'] => [
  ...s.log,
  { message, sequence: s.config.messages.indexOf(message) },
]

export const deliveryModel: SimModel<DeliveryConfig, DeliveryState, DeliveryAction, DeliveryObservation> = {
  id: 'kafka-delivery-semantics',

  init(config) {
    return {
      config,
      status: Object.fromEntries(config.messages.map((m) => [m, 'unsent' as SendStatus])),
      log: [],
      consumer: { alive: true, position: 0, committed: 0, inFlight: null },
      effects: Object.fromEntries(config.messages.map((m) => [m, 0])),
      applied: [],
    }
  },

  apply(s, a) {
    const c = s.consumer
    switch (a.type) {
      case 'send':
      case 'send-ack-lost': {
        if (s.status[a.message] !== 'unsent') return { ok: false, reason: `${a.message} has already been sent.` }
        const lost = a.type === 'send-ack-lost'
        return {
          ok: true,
          state: {
            ...s,
            log: append(s, a.message),
            status: { ...s.status, [a.message]: lost ? 'unacknowledged' : 'acked' },
          },
          events: [
            `The broker appends ${a.message} at offset ${s.log.length}.`,
            lost
              ? `The acknowledgement is lost on the way back: the producer cannot tell whether ${a.message} was written.`
              : `The producer receives the acknowledgement.`,
          ],
        }
      }
      case 'retry': {
        if (s.status[a.message] !== 'unacknowledged')
          return { ok: false, reason: `${a.message} is not waiting for an acknowledgement.` }
        const sequence = s.config.messages.indexOf(a.message)
        const already = s.log.some((r) => r.sequence === sequence)
        const status = { ...s.status, [a.message]: 'acked' as SendStatus }
        if (s.config.idempotentProducer && already)
          return {
            ok: true,
            state: { ...s, status },
            events: [
              `The producer resends ${a.message} with the same sequence number.`,
              'The broker has already written that sequence for this producer, so it acknowledges without appending a second copy.',
            ],
          }
        return {
          ok: true,
          state: { ...s, log: append(s, a.message), status },
          events: [
            `The producer resends ${a.message}.`,
            already
              ? `The broker cannot tell it is a retry and appends a second copy at offset ${s.log.length}.`
              : `The broker appends it at offset ${s.log.length}.`,
          ],
        }
      }
      case 'poll': {
        if (!c.alive || c.position === null) return { ok: false, reason: 'The consumer is down.' }
        if (c.inFlight !== null) return { ok: false, reason: 'The consumer has not finished the record it holds.' }
        if (c.position >= s.log.length) return { ok: false, reason: 'There is nothing new to read.' }
        return {
          ok: true,
          state: { ...s, consumer: { ...c, inFlight: c.position, position: c.position + 1 } },
          events: [`The consumer reads offset ${c.position} (${s.log[c.position]!.message}).`],
        }
      }
      case 'process': {
        if (!c.alive || c.inFlight === null) return { ok: false, reason: 'The consumer holds no record to process.' }
        const message = s.log[c.inFlight]!.message
        const next = { ...s, consumer: { ...c, inFlight: null } }
        if (s.config.idempotentConsumer && s.applied.includes(message))
          return {
            ok: true,
            state: next,
            events: [`${message} is already recorded as applied, so the consumer skips the effect.`],
          }
        return {
          ok: true,
          state: {
            ...next,
            effects: { ...s.effects, [message]: s.effects[message]! + 1 },
            applied: s.config.idempotentConsumer ? [...s.applied, message] : s.applied,
          },
          events: [
            s.config.idempotentConsumer
              ? `The consumer applies ${message} and records its id in the same transaction.`
              : `The consumer applies ${message}'s effect.`,
          ],
        }
      }
      case 'commit': {
        if (!c.alive || c.position === null) return { ok: false, reason: 'The consumer is down.' }
        return {
          ok: true,
          state: { ...s, consumer: { ...c, committed: c.position } },
          events: [`The consumer commits offset ${c.position}: after a restart it will read from there.`],
        }
      }
      case 'crash': {
        if (!c.alive) return { ok: false, reason: 'The consumer is already down.' }
        return {
          ok: true,
          state: { ...s, consumer: { ...c, alive: false, position: null, inFlight: null } },
          events: [
            c.inFlight !== null
              ? `The consumer crashes while holding offset ${c.inFlight}, before processing it.`
              : 'The consumer crashes.',
          ],
        }
      }
      case 'restart': {
        if (c.alive) return { ok: false, reason: 'The consumer is running.' }
        return {
          ok: true,
          state: { ...s, consumer: { ...c, alive: true, position: c.committed } },
          events: [`The consumer restarts at the committed offset, ${c.committed}.`],
        }
      }
    }
  },

  observe(s) {
    const copies = Object.fromEntries(s.config.messages.map((m) => [m, s.log.filter((r) => r.message === m).length]))
    const behind = (m: string) => {
      const offsets = s.log.flatMap((r, i) => (r.message === m ? [i] : []))
      return offsets.length > 0 && offsets.every((o) => o < s.consumer.committed)
    }
    return {
      copies,
      duplicated: s.config.messages.filter((m) => s.effects[m]! > 1),
      lost: s.config.messages.filter((m) => s.effects[m] === 0 && behind(m)),
    }
  },

  invariants(s) {
    const out: string[] = []
    const c = s.consumer
    if (c.committed > s.log.length) out.push('the committed offset is beyond the end of the log')
    if (c.position !== null && (c.position < c.committed || c.position > s.log.length))
      out.push('the position is outside committed..end')
    if (c.inFlight !== null && (c.position === null || c.inFlight !== c.position - 1))
      out.push('the record in flight is not the last one read')
    if (s.config.idempotentProducer) {
      const seqs = s.log.map((r) => r.sequence)
      if (new Set(seqs).size !== seqs.length) out.push('the idempotent producer wrote a sequence twice')
    }
    if (s.config.idempotentConsumer && Object.values(s.effects).some((n) => n > 1))
      out.push('an idempotent consumer applied a message twice')
    return out
  },

  actions(s) {
    const out: DeliveryAction[] = []
    for (const m of s.config.messages) {
      if (s.status[m] === 'unsent') out.push({ type: 'send', message: m }, { type: 'send-ack-lost', message: m })
      if (s.status[m] === 'unacknowledged') out.push({ type: 'retry', message: m })
    }
    const c = s.consumer
    if (!c.alive) out.push({ type: 'restart' })
    else {
      if (c.inFlight === null && c.position !== null && c.position < s.log.length) out.push({ type: 'poll' })
      if (c.inFlight !== null) out.push({ type: 'process' })
      out.push({ type: 'commit' }, { type: 'crash' })
    }
    return out
  },

  describe(a) {
    switch (a.type) {
      case 'send':
        return `Send ${a.message}`
      case 'send-ack-lost':
        return `Send ${a.message}, acknowledgement lost`
      case 'retry':
        return `Retry ${a.message}`
      case 'poll':
        return 'Consumer reads the next record'
      case 'process':
        return 'Consumer applies the effect'
      case 'commit':
        return 'Consumer commits'
      case 'crash':
        return 'Consumer crashes'
      case 'restart':
        return 'Consumer restarts'
    }
  },
}

const two = ['m1', 'm2']
const consume: DeliveryAction[] = [{ type: 'poll' }, { type: 'process' }, { type: 'commit' }]

export const definition: SimDefinition<DeliveryConfig, DeliveryState, DeliveryAction, DeliveryObservation> = {
  model: deliveryModel,
  scenarios: [
    {
      id: 'lost-ack',
      title: 'A lost acknowledgement, without the idempotent producer',
      goal: 'A retry after a lost acknowledgement can write the same message twice, and every copy is consumed.',
      run: {
        config: { messages: two, idempotentProducer: false, idempotentConsumer: false },
        actions: [
          { type: 'send', message: 'm1' },
          { type: 'send-ack-lost', message: 'm2' },
          { type: 'retry', message: 'm2' },
          ...consume,
          ...consume,
          ...consume,
        ],
      },
      narration: [
        'm1 is written and acknowledged.',
        'm2 is written, but the acknowledgement never reaches the producer.',
        'The producer retries m2, as it must if it does not want to lose it.',
        'The consumer reads m1…',
        '…applies it…',
        '…and commits.',
        'It reads m2…',
        '…applies it…',
        '…and commits.',
        'It reads the second copy of m2…',
        '…and applies m2 a second time.',
        'It commits. Each record was consumed exactly as designed, yet m2 took effect twice.',
      ],
    },
    {
      id: 'lost-ack-idempotent',
      title: 'The same lost acknowledgement, with the idempotent producer',
      goal: 'The idempotent producer removes duplicates caused by its own retries, and nothing else.',
      run: {
        config: { messages: two, idempotentProducer: true, idempotentConsumer: false },
        actions: [
          { type: 'send', message: 'm1' },
          { type: 'send-ack-lost', message: 'm2' },
          { type: 'retry', message: 'm2' },
          ...consume,
          ...consume,
        ],
      },
      narration: [
        'm1 is written and acknowledged.',
        'm2 is written, and the acknowledgement is lost.',
        'The producer retries m2 with the same producer id and sequence number.',
        'The consumer reads m1…',
        '…applies it…',
        '…and commits.',
        'It reads m2, the only copy…',
        '…applies it once…',
        '…and commits.',
      ],
    },
    {
      id: 'commit-first',
      title: 'Commit before processing: at most once',
      goal: 'Committing before the work is done means a crash in between skips the record for good.',
      run: {
        config: { messages: two, idempotentProducer: true, idempotentConsumer: false },
        actions: [
          { type: 'send', message: 'm1' },
          { type: 'send', message: 'm2' },
          { type: 'poll' },
          { type: 'commit' },
          { type: 'crash' },
          { type: 'restart' },
          { type: 'poll' },
          { type: 'process' },
          { type: 'commit' },
        ],
      },
      narration: [
        'm1 is written.',
        'm2 is written.',
        'The consumer reads m1.',
        'It commits offset 1 before doing the work.',
        'It crashes before applying m1.',
        'It restarts at the committed offset, 1.',
        'The next record it reads is m2.',
        'm2 is applied.',
        'It commits. m1 was never applied, and nothing will bring it back.',
      ],
    },
    {
      id: 'process-first',
      title: 'Process before committing: at least once',
      goal: 'Committing after the work means a crash in between applies the record again.',
      run: {
        config: { messages: two, idempotentProducer: true, idempotentConsumer: false },
        actions: [
          { type: 'send', message: 'm1' },
          { type: 'send', message: 'm2' },
          { type: 'poll' },
          { type: 'process' },
          { type: 'crash' },
          { type: 'restart' },
          { type: 'poll' },
          { type: 'process' },
          { type: 'commit' },
        ],
      },
      narration: [
        'm1 is written.',
        'm2 is written.',
        'The consumer reads m1.',
        'It applies m1.',
        'It crashes before committing.',
        'It restarts at the committed offset, 0.',
        'It reads m1 again.',
        'It applies m1 a second time.',
        'It commits. Nothing was lost, but m1 took effect twice.',
      ],
    },
    {
      id: 'process-first-idempotent',
      title: 'Process before committing, with an idempotent consumer',
      goal: 'At-least-once delivery plus an idempotent effect gives each message one effect.',
      run: {
        config: { messages: two, idempotentProducer: true, idempotentConsumer: true },
        actions: [
          { type: 'send', message: 'm1' },
          { type: 'send', message: 'm2' },
          { type: 'poll' },
          { type: 'process' },
          { type: 'crash' },
          { type: 'restart' },
          { type: 'poll' },
          { type: 'process' },
          { type: 'commit' },
        ],
      },
      narration: [
        'm1 is written.',
        'm2 is written.',
        'The consumer reads m1.',
        'It applies m1 and records the id m1 in the same database transaction.',
        'It crashes before committing the offset.',
        'It restarts at the committed offset, 0.',
        'It reads m1 again: delivery is still at least once.',
        'It finds m1 among the applied ids and skips the effect.',
        'It commits. Each message took effect once.',
      ],
    },
  ],
  resolvers: {
    'retry-copies': (_b, after) => (deliveryModel.observe(after).copies['m2']! > 1 ? 'two' : 'one'),
    'retry-copies-idempotent': (_b, after) => (deliveryModel.observe(after).copies['m2']! > 1 ? 'two' : 'one'),
    'after-restart': (_b, after) => after.log[after.consumer.inFlight!]!.message,
    'm1-effects': (_b, after) => (after.effects['m1']! > 1 ? 'twice' : after.effects['m1'] === 1 ? 'once' : 'never'),
    'm1-effects-idempotent': (_b, after) =>
      after.effects['m1']! > 1 ? 'twice' : after.effects['m1'] === 1 ? 'once' : 'never',
  },
}
