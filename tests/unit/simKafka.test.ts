import { describe, expect, it } from 'vitest'
import { replay } from '@/domain/sim/core'
import { consumerGroupModel as g, rangeAssign } from '@/domain/sim/kafkaConsumerGroups'
import { deliveryModel as d } from '@/domain/sim/kafkaDelivery'

describe('Kafka consumer group model', () => {
  it('assigns with the range strategy: contiguous blocks, the first members get the extra partitions', () => {
    expect(rangeAssign(5, ['c2', 'c1'])).toEqual(['c1', 'c1', 'c1', 'c2', 'c2'])
    expect(rangeAssign(2, ['c1', 'c2', 'c3'])).toEqual(['c1', 'c2'])
    expect(rangeAssign(3, [])).toEqual([null, null, null])
  })

  it('measures lag from the committed offset, not from the position', () => {
    const out = replay(g, {
      config: { partitions: 1, maxPollRecords: 5, initialMembers: ['c1'], initialRecords: 5 },
      actions: [{ type: 'poll', member: 'c1' }],
    })
    const last = out.frames.at(-1)!.state
    expect(last.position[0]).toBe(5)
    expect(g.observe(last).lag[0]).toBe(5)
  })

  it('matches the Kafka 4.1.0 runs: range split for 1 to 5 members over four partitions, eager revoke, replay only without a commit', () => {
    const owners = (n: number) => rangeAssign(4, ['c1', 'c2', 'c3', 'c4', 'c5'].slice(0, n) as never)
    expect(owners(2)).toEqual(['c1', 'c1', 'c2', 'c2'])
    expect(owners(3)).toEqual(['c1', 'c1', 'c2', 'c3'])
    expect(owners(5)).toEqual(['c1', 'c2', 'c3', 'c4'])
    const run = (commit: boolean) => {
      const out = replay(g, {
        config: { partitions: 2, maxPollRecords: 4, initialMembers: ['c1', 'c2'], initialRecords: 4 },
        actions: [
          { type: 'poll', member: 'c1' },
          ...(commit ? [{ type: 'commit', member: 'c1' } as const] : []),
          { type: 'leave', member: 'c1' },
          { type: 'poll', member: 'c2' },
        ],
      })
      return g.observe(out.frames.at(-1)!.state).duplicates[0]
    }
    expect(run(true)).toBe(0)
    expect(run(false)).toBe(4)
  })

  it('rejects impossible actions instead of inventing behaviour', () => {
    const s = g.init({ partitions: 1, maxPollRecords: 1, initialMembers: ['c1', 'c2'], initialRecords: 1 })
    expect(g.apply(s, { type: 'poll', member: 'c2' })).toMatchObject({ ok: false })
    expect(g.apply(s, { type: 'join', member: 'c1' })).toMatchObject({ ok: false })
    expect(g.apply(s, { type: 'session-timeout', member: 'c1' })).toMatchObject({ ok: false })
  })

  it('offers only actions that apply, in every state of a random walk', () => {
    let s = g.init({ partitions: 3, maxPollRecords: 2, initialMembers: ['c1'], initialRecords: 2 })
    for (let i = 0; i < 200; i++) {
      const options = g.actions(s)
      const step = g.apply(s, options[(i * 7) % options.length]!)
      expect(step.ok).toBe(true)
      if (step.ok) s = step.state
      expect(g.invariants(s)).toEqual([])
    }
  })
})

describe('Kafka delivery model', () => {
  const config = { messages: ['m1', 'm2'], idempotentProducer: false, idempotentConsumer: false }

  it('the idempotent producer removes only retry duplicates; a consumer crash still repeats work', () => {
    const run = (idempotentProducer: boolean) =>
      replay(d, {
        config: { ...config, idempotentProducer },
        actions: [
          { type: 'send-ack-lost', message: 'm1' },
          { type: 'retry', message: 'm1' },
          { type: 'poll' },
          { type: 'process' },
          { type: 'crash' },
          { type: 'restart' },
          { type: 'poll' },
          { type: 'process' },
        ],
      }).frames.at(-1)!.state
    expect(d.observe(run(false)).copies['m1']).toBe(2)
    expect(d.observe(run(true)).copies['m1']).toBe(1)
    expect(run(true).effects['m1']).toBe(2)
  })

  it('reports a message as lost only when the commit has passed it without an effect', () => {
    const s = replay(d, {
      config,
      actions: [{ type: 'send', message: 'm1' }, { type: 'poll' }, { type: 'commit' }],
    }).frames.at(-1)!.state
    expect(d.observe(s).lost).toEqual(['m1'])
    expect(d.observe(d.init(config)).lost).toEqual([])
  })

  it('offers only actions that apply, in every state of a random walk', () => {
    for (const flags of [
      { idempotentProducer: false, idempotentConsumer: false },
      { idempotentProducer: true, idempotentConsumer: true },
    ]) {
      let s = d.init({ messages: ['m1', 'm2', 'm3'], ...flags })
      for (let i = 0; i < 200; i++) {
        const options = d.actions(s)
        const step = d.apply(s, options[(i * 5) % options.length]!)
        expect(step.ok).toBe(true)
        if (step.ok) s = step.state
        expect(d.invariants(s)).toEqual([])
      }
    }
  })
})
