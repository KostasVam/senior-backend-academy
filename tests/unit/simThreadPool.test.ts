/** The thread-pool-saturation model: determinism, invariants, bursts and observations. */
import { describe, expect, it } from 'vitest'
import { seededRandom } from '@/domain/sim/core'
import {
  expandArrivals,
  percentile,
  poissonCounts,
  poolModel as m,
  type PoolAction,
  type PoolConfig,
} from '@/domain/sim/threadPool'

const cfg = (over: Partial<PoolConfig> = {}): PoolConfig => ({
  workers: 2,
  serviceTicks: 4,
  queueCapacity: 3,
  arrivals: { kind: 'schedule', counts: [10] },
  ...over,
})

function run(config: PoolConfig, actions: PoolAction[]) {
  let s = m.init(config)
  for (const a of actions) {
    const r = m.apply(s, a)
    if (!r.ok) throw new Error(r.reason)
    s = r.state
  }
  return s
}

describe('thread pool model', () => {
  it('processes one instant per tick: completions, then the queue, then arrivals', () => {
    const s = run(cfg(), [{ type: 'advance', ticks: 1 }])
    expect(s.history).toEqual([{ t: 0, arrived: 10, started: 2, completed: 0, rejected: 5, busy: 2, queued: 3 }])
    const later = run(cfg(), [{ type: 'advance', ticks: 5 }])
    expect(later.history[4]).toEqual({ t: 4, arrived: 0, started: 2, completed: 2, rejected: 0, busy: 2, queued: 1 })
  })

  it('reports waits, throughput and utilisation', () => {
    const s = run(cfg(), [{ type: 'advance', ticks: 13 }])
    const o = m.observe(s)
    expect([o.waitP50, o.waitMax, o.waitMean]).toEqual([4, 8, 3.2])
    expect(s.completed).toBe(5)
    expect(o.throughput).toBeCloseTo(5 / 13)
    // 5 tasks × 4 ticks of work over 2 workers × 13 ticks.
    expect(o.utilisation).toBeCloseTo(20 / 26)
    expect(o.queueClearedAt).toBe(8)
  })

  it('a queue of capacity 0 rejects everything that finds the workers busy', () => {
    const s = run(cfg({ queueCapacity: 0 }), [{ type: 'advance', ticks: 1 }])
    expect([s.rejected, s.queue.length, s.running.length]).toEqual([8, 0, 2])
  })

  it('adds a sandbox burst at the next instant and refuses empty steps', () => {
    const s = run(cfg({ arrivals: { kind: 'schedule', counts: [] } }), [
      { type: 'advance', ticks: 3 },
      { type: 'burst', tasks: 4 },
      { type: 'advance', ticks: 1 },
    ])
    expect(s.history[3]).toMatchObject({ t: 3, arrived: 4, started: 2, queued: 2 })
    expect(m.apply(s, { type: 'advance', ticks: 0 }).ok).toBe(false)
    expect(m.apply(s, { type: 'burst', tasks: 0 }).ok).toBe(false)
  })

  it('draws the same Poisson schedule from the same seed, with about the requested mean', () => {
    expect(poissonCounts(5, 0.5, 200)).toEqual(poissonCounts(5, 0.5, 200))
    expect(poissonCounts(5, 0.5, 200)).not.toEqual(poissonCounts(6, 0.5, 200))
    const counts = expandArrivals({ kind: 'poisson', seed: 3, perTick: 0.18, ticks: 20000 })
    expect(counts.reduce((a, b) => a + b, 0) / counts.length).toBeCloseTo(0.18, 1)
  })

  it('computes nearest-rank percentiles', () => {
    expect(percentile([], 50)).toBeNull()
    expect(percentile([8, 0, 4, 0, 4], 50)).toBe(4)
    expect(percentile([0, 0, 4, 4, 8, 8, 12, 12, 16, 16], 50)).toBe(8)
  })

  it('keeps every invariant on seeded random walks', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const rand = seededRandom(seed)
      let s = m.init(
        cfg({
          workers: 1 + Math.floor(rand() * 3),
          queueCapacity: rand() < 0.3 ? null : Math.floor(rand() * 5),
          arrivals: { kind: 'poisson', seed, perTick: rand(), ticks: 100 },
        }),
      )
      for (let i = 0; i < 60; i++) {
        const options = m.actions(s)
        const r = m.apply(s, options[Math.floor(rand() * options.length)]!)
        expect(r.ok).toBe(true)
        if (r.ok) s = r.state
        expect(m.invariants(s)).toEqual([])
      }
    }
  })
})
