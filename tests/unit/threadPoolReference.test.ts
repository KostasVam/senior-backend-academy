/**
 * An independent reference for the thread-pool-saturation visualizer.
 *
 * `reference` below recomputes queue lengths, busy workers, waits and rejections with its own
 * per-task method: it walks the tasks in arrival order and gives each one the earliest free
 * worker, instead of stepping a clock as the model does. It imports nothing from the model; the
 * model is imported only to compare its results with these.
 *
 * Shared rules (the model's stated assumptions): FIFO queue, fixed service time S, a worker
 * that finishes at t can start another task at t, queued tasks start before tasks arriving at
 * the same instant, and a task that finds no free worker and a full queue is rejected.
 */
import { describe, expect, it } from 'vitest'
import { replay } from '@/domain/sim/core'
import { definition, poissonCounts, poolModel } from '@/domain/sim/threadPool'

interface Ref {
  waits: number[]
  rejected: number
  busy: number[]
  queued: number[]
  /** Last t at which a non-empty queue became empty, or null. */
  clearedAt: number | null
}

function reference(counts: number[], workers: number, S: number, cap: number | null, ticks: number): Ref {
  const free = Array<number>(workers).fill(0)
  const accepted: { arrival: number; start: number }[] = []
  let rejected = 0
  counts.forEach((n, a) => {
    for (let k = 0; k < n; k++) {
      const i = free.indexOf(Math.min(...free))
      const waiting = accepted.filter((x) => x.start > a).length
      if (free[i]! > a && cap !== null && waiting >= cap) {
        rejected++
        continue
      }
      const start = Math.max(a, free[i]!)
      free[i] = start + S
      accepted.push({ arrival: a, start })
    }
  })
  const busy: number[] = []
  const queued: number[] = []
  let clearedAt: number | null = null
  for (let t = 0; t < ticks; t++) {
    busy.push(accepted.filter((x) => x.start <= t && t < x.start + S).length)
    queued.push(accepted.filter((x) => x.arrival <= t && t < x.start).length)
    if (t > 0 && queued[t - 1]! > 0 && queued[t] === 0) clearedAt = t
  }
  const waits = accepted.filter((x) => x.start < ticks).map((x) => x.start - x.arrival)
  return { waits, rejected, busy, queued, clearedAt }
}

/** A small linear congruential generator, separate from the model's seeded source. */
function lcg(seed: number) {
  let x = seed
  return () => {
    x = (x * 1103515245 + 12345) % 2147483648
    return x / 2147483648
  }
}

function runModel(counts: number[], workers: number, S: number, cap: number | null, ticks: number) {
  const r = poolModel.apply(
    poolModel.init({ workers, serviceTicks: S, queueCapacity: cap, arrivals: { kind: 'schedule', counts } }),
    { type: 'advance', ticks },
  )
  if (!r.ok) throw new Error(r.reason)
  return r.state
}

function expectMatch(counts: number[], workers: number, S: number, cap: number | null, ticks: number) {
  const ref = reference(counts, workers, S, cap, ticks)
  const s = runModel(counts, workers, S, cap, ticks)
  expect(s.waits).toEqual(ref.waits)
  expect(s.rejected).toBe(ref.rejected)
  expect(s.history.map((h) => h.busy)).toEqual(ref.busy)
  expect(s.history.map((h) => h.queued)).toEqual(ref.queued)
  expect(poolModel.observe(s).queueClearedAt).toBe(ref.clearedAt)
  return ref
}

describe('thread pool model against an independent reference', () => {
  it('burst of 10, S=4, 2 workers, queue 3: exactly 5 rejected, waits 0 0 4 4 8', () => {
    // By hand. t=0: tasks 1-2 take the two workers (wait 0, busy until 4); tasks 3-5 fill the
    // queue (3 slots); tasks 6-10 find no worker and no slot: 5 rejected.
    // t=4: 1-2 finish; 3-4 start (wait 4), busy until 8. t=8: 3-4 finish; 5 starts (wait 8),
    // busy until 12; one worker idle. Queue: 3 at t=0..3, 1 at t=4..7, empty from t=8.
    const ref = expectMatch([10], 2, 4, 3, 13)
    expect(ref.rejected).toBe(5)
    expect(ref.waits).toEqual([0, 0, 4, 4, 8])
    expect(ref.queued.slice(0, 9)).toEqual([3, 3, 3, 3, 1, 1, 1, 1, 0])
    expect(ref.clearedAt).toBe(8)
  })

  it('the same burst with an unbounded queue rejects nothing, and its max wait grows to 16', () => {
    // By hand: pairs start at t=0, 4, 8, 12, 16, so waits are 0 0 4 4 8 8 12 12 16 16.
    const ref = expectMatch([10], 2, 4, null, 21)
    expect(ref.rejected).toBe(0)
    expect(ref.waits).toEqual([0, 0, 4, 4, 8, 8, 12, 12, 16, 16])
    // Twice the burst: still no rejection, and the longest wait doubles.
    const twice = expectMatch([20], 2, 4, null, 41)
    expect(twice.rejected).toBe(0)
    expect(Math.max(...twice.waits)).toBe(36)
  })

  it('recovery after a burst on steady load: t=48 unbounded, t=24 with a queue of 3', () => {
    // One task every 4 ticks (t=0, 4, ..., 56) plus 10 more at t=12; 2 workers, S=4.
    // Before t=12 one worker is enough and nothing queues. At t=12, 11 tasks arrive, both
    // workers are free: 2 start, 9 queue (unbounded). Every 4 ticks after that, 2 queued tasks
    // start and 1 new task arrives, so the queue is 8 at t=16, 7 at t=20, ..., 1 at t=44, and at
    // t=48 the last queued task and the new arrival both start: empty at t=48. The 9th burst task
    // starts at t=32, the longest wait, 20.
    // With a queue of 3: at t=12, 2 start, 3 queue, 6 rejected. t=16: 2 start, 1 arrives (1+1=2
    // queued). t=20: 2 start, 1 arrives (1 queued). t=24: the queued task and the arrival start:
    // empty at t=24. Longest wait: the 3rd queued burst task, 20 - 12 = 8.
    const counts = Array.from({ length: 60 }, (_, t) => (t % 4 === 0 ? 1 : 0) + (t === 12 ? 10 : 0))
    const unbounded = expectMatch(counts, 2, 4, null, 60)
    expect(unbounded.clearedAt).toBe(48)
    expect(unbounded.rejected).toBe(0)
    expect(Math.max(...unbounded.waits)).toBe(20)
    expect(unbounded.queued[16]).toBe(8)
    expect(unbounded.queued[44]).toBe(1)
    const bounded = expectMatch(counts, 2, 4, 3, 60)
    expect(bounded.clearedAt).toBe(24)
    expect(bounded.rejected).toBe(6)
    expect(Math.max(...bounded.waits)).toBe(8)
  })

  it('matches on seeded random schedules across pool shapes', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const rand = lcg(seed)
      const workers = 1 + Math.floor(rand() * 4)
      const S = 1 + Math.floor(rand() * 6)
      const cap = rand() < 0.3 ? null : Math.floor(rand() * 6)
      const counts = Array.from({ length: 80 }, () => (rand() < 0.1 ? Math.floor(rand() * 8) : rand() < 0.4 ? 1 : 0))
      expectMatch(counts, workers, S, cap, 120)
    }
  })

  it('draws Poisson arrivals: the share of ticks with no arrival is close to e^-λ', () => {
    // 20,000 ticks: the standard error of the share is below 0.004, so 0.01 is about 2.5 of them.
    for (const perTick of [0.1, 0.18, 0.5, 1]) {
      const counts = poissonCounts(3, perTick, 20000)
      const zeroShare = counts.filter((n) => n === 0).length / counts.length
      expect(Math.abs(zeroShare - Math.exp(-perTick)), `λ=${perTick}`).toBeLessThan(0.01)
    }
  })

  it('matches every guided scenario, including the seeded Poisson runs', () => {
    for (const sc of definition.scenarios) {
      const last = replay(poolModel, sc.run).frames.at(-1)!.state
      const { workers, serviceTicks, queueCapacity } = sc.run.config
      // The expanded arrivals are input data; the reference does its own queueing on them.
      const ref = reference(last.arrivals, workers, serviceTicks, queueCapacity, last.clock)
      expect(last.waits, sc.id).toEqual(ref.waits)
      expect(last.rejected, sc.id).toBe(ref.rejected)
      expect(
        last.history.map((h) => h.queued),
        sc.id,
      ).toEqual(ref.queued)
    }
  })
})
