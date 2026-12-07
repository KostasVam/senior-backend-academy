import { describe, expect, it } from 'vitest'
import { seededRandom } from '@/domain/sim/core'
import { outboxModel as m, type OutboxConfig, type Pattern } from '@/domain/sim/outbox'

const cfg = (pattern: Pattern, idempotentConsumer = false): OutboxConfig => ({
  pattern,
  orders: ['o1', 'o2'],
  idempotentConsumer,
})

/** Deterministic pseudo-random walks over the sandbox actions. */
function walk(config: OutboxConfig, seed: number, length = 120) {
  let s = m.init(config)
  const rand = seededRandom(seed)
  const seen = { lost: false, phantom: false, duplicate: false, appliedTwice: false }
  for (let i = 0; i < length; i++) {
    const options = m.actions(s)
    const r = m.apply(s, options[Math.floor(rand() * options.length)]!)
    expect(r.ok).toBe(true)
    if (r.ok) s = r.state
    expect(m.invariants(s)).toEqual([])
    const o = m.observe(s)
    seen.lost ||= o.lost.length > 0
    seen.phantom ||= o.phantom.length > 0
    seen.duplicate ||= o.duplicatedOnBroker.length > 0
    seen.appliedTwice ||= o.appliedTwice.length > 0
  }
  return seen
}

describe('transactional outbox model', () => {
  it('never loses an event or publishes a phantom with the outbox, whatever crashes', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const seen = walk(cfg('outbox'), seed)
      expect(seen.lost).toBe(false)
      expect(seen.phantom).toBe(false)
    }
  })

  it('can duplicate with the outbox, and the idempotent consumer still applies each event once', () => {
    const plain = Array.from({ length: 60 }, (_, i) => walk(cfg('outbox'), i + 1))
    expect(plain.some((s) => s.duplicate && s.appliedTwice)).toBe(true)
    for (let seed = 1; seed <= 60; seed++) expect(walk(cfg('outbox', true), seed).appliedTwice).toBe(false)
  })

  it('loses events with commit-then-publish and publishes phantoms with publish-then-commit', () => {
    const a = Array.from({ length: 60 }, (_, i) => walk(cfg('commit-then-publish'), i + 1))
    expect(a.some((s) => s.lost)).toBe(true)
    expect(a.some((s) => s.phantom)).toBe(false)
    const b = Array.from({ length: 60 }, (_, i) => walk(cfg('publish-then-commit'), i + 1))
    expect(b.some((s) => s.phantom)).toBe(true)
  })
})
