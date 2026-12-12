/**
 * A bounded executor on an integer virtual clock: a fixed number of workers, a FIFO work queue
 * that is bounded or unbounded, and a reject policy for tasks that find both full.
 *
 * Modelled:
 * - time advances one tick at a time; at each instant t, in this order:
 *   1. every task whose service ends at t completes and frees its worker;
 *   2. queued tasks start on free workers, oldest first;
 *   3. the tasks arriving at t start on any worker still free, else join the queue while it has
 *      room, else are rejected;
 * - every task takes the same service time; the arrival schedule is given per tick, either
 *   written out or drawn once from a seeded Poisson source (no Math.random, no wall clock);
 * - a task's wait is its start instant minus its arrival instant.
 *
 * This is a fixed pool, like a ThreadPoolExecutor whose core and maximum sizes are equal and
 * whose threads have all started. Simplified: no threads above the core size, no keep-alive, no
 * caller-runs or discard policies, no context-switch cost, and workers are never limited by
 * another resource such as a CPU core or a database connection. Pure.
 */
import { seededRandom, type SimModel } from './core'
import type { SimDefinition } from './registry'

export type ArrivalPlan =
  /** counts[t] tasks arrive at instant t; nothing arrives after the list ends. */
  | { kind: 'schedule'; counts: number[] }
  /** A Poisson number of arrivals at each instant, with mean `perTick`, for `ticks` instants. */
  | { kind: 'poisson'; seed: number; perTick: number; ticks: number }

export interface PoolConfig {
  workers: number
  serviceTicks: number
  /** null: unbounded. */
  queueCapacity: number | null
  arrivals: ArrivalPlan
}

export interface TickRow {
  t: number
  arrived: number
  started: number
  completed: number
  rejected: number
  /** Busy workers and queue length after the instant is processed. */
  busy: number
  queued: number
}

export interface PoolState {
  config: PoolConfig
  /** Arrivals per instant, expanded once from the plan; bursts added in the sandbox go here. */
  arrivals: number[]
  /** The next instant to process. */
  clock: number
  /** End instant of each running task. */
  running: number[]
  /** Arrival instant of each queued task, oldest first. */
  queue: number[]
  /** Wait of every task that has started, in start order. */
  waits: number[]
  arrived: number
  completed: number
  rejected: number
  busyTicks: number
  history: TickRow[]
}

export type PoolAction = { type: 'advance'; ticks: number } | { type: 'burst'; tasks: number }

export interface PoolObservation {
  /** The last instant processed, or null before the first. */
  time: number | null
  busy: number
  queued: number
  waitP50: number | null
  waitMax: number | null
  waitMean: number | null
  /** Completed tasks per tick so far. */
  throughput: number
  /** Busy worker-ticks over available worker-ticks so far. */
  utilisation: number
  /** The last instant at which a non-empty queue became empty, or null. */
  queueClearedAt: number | null
}

/** Knuth's method; enough for small means. */
export function poissonCounts(seed: number, perTick: number, ticks: number): number[] {
  const rand = seededRandom(seed)
  const limit = Math.exp(-perTick)
  return Array.from({ length: ticks }, () => {
    let k = 0
    let p = rand()
    while (p > limit) {
      k++
      p *= rand()
    }
    return k
  })
}

export const expandArrivals = (plan: ArrivalPlan): number[] =>
  plan.kind === 'schedule' ? [...plan.counts] : poissonCounts(plan.seed, plan.perTick, plan.ticks)

/** Nearest-rank percentile of a list (p in 0..100). */
export function percentile(values: number[], p: number): number | null {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)]!
}

function step(s: PoolState): PoolState {
  const { workers, serviceTicks, queueCapacity } = s.config
  const t = s.clock
  const running = s.running.filter((end) => end > t)
  const completed = s.running.length - running.length
  const queue = [...s.queue]
  const waits = [...s.waits]
  let started = 0
  while (queue.length && running.length < workers) {
    waits.push(t - queue.shift()!)
    running.push(t + serviceTicks)
    started++
  }
  const arrived = s.arrivals[t] ?? 0
  let rejected = 0
  for (let i = 0; i < arrived; i++) {
    if (running.length < workers) {
      waits.push(0)
      running.push(t + serviceTicks)
      started++
    } else if (queueCapacity === null || queue.length < queueCapacity) queue.push(t)
    else rejected++
  }
  return {
    ...s,
    clock: t + 1,
    running,
    queue,
    waits,
    arrived: s.arrived + arrived,
    completed: s.completed + completed,
    rejected: s.rejected + rejected,
    busyTicks: s.busyTicks + running.length,
    history: [...s.history, { t, arrived, started, completed, rejected, busy: running.length, queued: queue.length }],
  }
}

export const poolModel: SimModel<PoolConfig, PoolState, PoolAction, PoolObservation> = {
  id: 'thread-pool-saturation',

  init(config) {
    return {
      config,
      arrivals: expandArrivals(config.arrivals),
      clock: 0,
      running: [],
      queue: [],
      waits: [],
      arrived: 0,
      completed: 0,
      rejected: 0,
      busyTicks: 0,
      history: [],
    }
  },

  apply(s, a) {
    if (a.type === 'burst') {
      if (!Number.isInteger(a.tasks) || a.tasks < 1) return { ok: false, reason: 'A burst needs at least one task.' }
      const arrivals = [...s.arrivals]
      while (arrivals.length <= s.clock) arrivals.push(0)
      arrivals[s.clock] = arrivals[s.clock]! + a.tasks
      return {
        ok: true,
        state: { ...s, arrivals },
        events: [`${a.tasks} extra tasks are scheduled to arrive at t=${s.clock}, the next instant.`],
      }
    }
    if (!Number.isInteger(a.ticks) || a.ticks < 1) return { ok: false, reason: 'Advance by at least one tick.' }
    let next = s
    for (let i = 0; i < a.ticks; i++) next = step(next)
    const rows = next.history.slice(s.history.length)
    const sum = (k: 'arrived' | 'started' | 'completed' | 'rejected') => rows.reduce((n, r) => n + r[k], 0)
    const last = rows[rows.length - 1]!
    return {
      ok: true,
      state: next,
      events: [
        `t=${rows[0]!.t}${rows.length > 1 ? `..${last.t}` : ''}: ${sum('arrived')} arrived, ${sum('started')} started, ${sum('completed')} completed, ${sum('rejected')} rejected. Now ${last.busy} of ${s.config.workers} workers busy and ${last.queued} queued.`,
      ],
    }
  },

  observe(s) {
    const last = s.history[s.history.length - 1]
    let queueClearedAt: number | null = null
    for (let i = 1; i < s.history.length; i++)
      if (s.history[i - 1]!.queued > 0 && s.history[i]!.queued === 0) queueClearedAt = s.history[i]!.t
    return {
      time: last ? last.t : null,
      busy: s.running.length,
      queued: s.queue.length,
      waitP50: percentile(s.waits, 50),
      waitMax: s.waits.length ? Math.max(...s.waits) : null,
      waitMean: s.waits.length ? s.waits.reduce((a, b) => a + b, 0) / s.waits.length : null,
      throughput: s.clock ? s.completed / s.clock : 0,
      utilisation: s.clock ? s.busyTicks / (s.clock * s.config.workers) : 0,
      queueClearedAt,
    }
  },

  invariants(s) {
    const out: string[] = []
    const { workers, queueCapacity } = s.config
    if (s.running.length > workers) out.push('more tasks are running than there are workers')
    if (queueCapacity !== null && s.queue.length > queueCapacity) out.push('the queue holds more than its capacity')
    if (s.queue.length > 0 && s.running.length < workers) out.push('a task is queued while a worker is idle')
    if (s.arrived !== s.waits.length + s.queue.length + s.rejected)
      out.push('arrived tasks do not equal started plus queued plus rejected')
    if (s.waits.length !== s.completed + s.running.length) out.push('started tasks do not equal completed plus running')
    if (s.waits.some((w) => w < 0)) out.push('a task started before it arrived')
    if (s.queue.some((a, i) => i > 0 && a < s.queue[i - 1]!)) out.push('the queue is not in arrival order')
    return out
  },

  actions() {
    return [
      { type: 'advance', ticks: 1 },
      { type: 'advance', ticks: 10 },
      { type: 'burst', tasks: 10 },
    ]
  },

  describe(a) {
    return a.type === 'advance' ? `advance ${a.ticks} tick${a.ticks === 1 ? '' : 's'}` : `burst of ${a.tasks}`
  },
}

const advance = (ticks: number): PoolAction => ({ type: 'advance', ticks })

/** 10 tasks at t=0 and nothing more. */
const burstAtZero: ArrivalPlan = { kind: 'schedule', counts: [10] }
/** One task every 4 ticks for t=0..59 (half the capacity of 2 workers × 4 ticks), plus 10 more at t=12. */
const steadyWithBurst: ArrivalPlan = {
  kind: 'schedule',
  counts: Array.from({ length: 60 }, (_, t) => (t % 4 === 0 ? 1 : 0) + (t === 12 ? 10 : 0)),
}
const small = { workers: 2, serviceTicks: 4 }
/** Two workers, 10 ticks each: capacity 0.2 tasks per tick. */
const load = (perTick: number): PoolConfig => ({
  workers: 2,
  serviceTicks: 10,
  queueCapacity: null,
  arrivals: { kind: 'poisson', seed: 3, perTick, ticks: 20000 },
})

export const definition: SimDefinition<PoolConfig, PoolState, PoolAction, PoolObservation> = {
  model: poolModel,
  scenarios: [
    {
      id: 'burst-bounded',
      title: 'A burst meets a bounded queue',
      goal: 'With every worker busy and the queue full, the pool rejects the rest at once: the accepted tasks wait a bounded time.',
      run: {
        config: { ...small, queueCapacity: 3, arrivals: burstAtZero },
        actions: [advance(1), advance(4), advance(4), advance(4)],
      },
      narration: [
        't=0: 10 tasks arrive. 2 start, 3 fill the queue, and the other 5 are rejected.',
        't=4: the first two finish; the two oldest queued tasks start after waiting 4 ticks.',
        't=8: the last queued task starts after 8 ticks; one worker is now idle.',
        't=12: the pool is idle again. 5 tasks done, 5 rejected, longest wait 8 ticks.',
      ],
    },
    {
      id: 'burst-unbounded',
      title: 'The same burst meets an unbounded queue',
      goal: 'Nothing is rejected, but the overload reappears as waiting: the last task waits 16 ticks.',
      run: {
        config: { ...small, queueCapacity: null, arrivals: burstAtZero },
        actions: [advance(1), advance(16), advance(4)],
      },
      narration: [
        't=0: 10 tasks arrive. 2 start and 8 queue; none is rejected.',
        't=1..16: two queued tasks start every 4 ticks; the last two start at t=16, after waiting 16 ticks.',
        't=20: all 10 are done; the median wait was 8 ticks and the longest 16.',
      ],
    },
    {
      id: 'recovery-unbounded',
      title: 'Recovery after a burst, unbounded queue',
      goal: 'Steady load at half capacity leaves only 1 task per 4 ticks of spare capacity to drain a backlog of 9, so the queue takes until t=48 to clear.',
      run: {
        config: { ...small, queueCapacity: null, arrivals: steadyWithBurst },
        actions: [advance(12), advance(1), advance(36), advance(11)],
      },
      narration: [
        't=0..11: one task every 4 ticks keeps one worker busy and nothing queues.',
        't=12: the steady task and a burst of 10 arrive; 2 start and 9 queue.',
        't=13..48: every 4 ticks 2 tasks leave the queue and 1 joins, so it shrinks by only 1. It is empty at t=48, 36 ticks after the burst; the longest wait was 20 ticks.',
        't=49..59: back to the steady state; new tasks start without waiting.',
      ],
    },
    {
      id: 'recovery-bounded',
      title: 'Recovery after a burst, queue of 3',
      goal: 'The bounded queue rejects 6 tasks of the burst, so the backlog is small and clears by t=24 with a longest wait of 8 ticks.',
      run: {
        config: { ...small, queueCapacity: 3, arrivals: steadyWithBurst },
        actions: [advance(12), advance(1), advance(12), advance(35)],
      },
      narration: [
        't=0..11: the same steady load; nothing queues.',
        't=12: 11 tasks arrive; 2 start, 3 queue and 6 are rejected.',
        't=13..24: the queue clears at t=24, 12 ticks after the burst.',
        't=25..59: the steady state again. Compare: 6 rejected and a longest wait of 8, against 0 rejected and 20.',
      ],
    },
    {
      id: 'load-50',
      title: 'Random arrivals at 50% utilisation',
      goal: 'With random (Poisson) arrivals, waits appear even below capacity, but they stay short at 50%.',
      run: { config: load(0.1), actions: [advance(20000)] },
      narration: [
        '20,000 ticks at a mean of 0.1 arrivals per tick against a capacity of 0.2. Utilisation 50.6%; mean wait 1.67 ticks, median 0, longest 23.',
      ],
    },
    {
      id: 'load-90',
      title: 'Random arrivals at 90% utilisation',
      goal: 'The same pool at 90% utilisation: the mean wait is many times the 50% figure, not 1.8 times.',
      run: { config: load(0.18), actions: [advance(20000)] },
      narration: [
        '20,000 ticks at a mean of 0.18 arrivals per tick. Utilisation 91.1%; mean wait 17.5 ticks (about 10 times the 50% run), median 13, longest 77.',
      ],
    },
  ],
  resolvers: {
    'burst-rejects': (_b, after) => String(after.rejected),
    'unbounded-last-wait': (_b, after) => String(Math.max(...after.waits)),
    'recovery-time': (_b, after) => `t${poolModel.observe(after).queueClearedAt}`,
    'utilisation-wait': (_b, after) => {
      const base = poolModel.apply(poolModel.init(load(0.1)), advance(20000))
      if (!base.ok) return 'error'
      const ratio = poolModel.observe(after).waitMean! / poolModel.observe(base.state).waitMean!
      return ratio >= 5 ? 'ten-times' : ratio < 3 ? 'double' : 'between'
    },
  },
}
