/**
 * Capacity workbench: deterministic back-of-the-envelope calculators.
 *
 * Every calculator converts its inputs to base units (items, seconds, bytes, items per
 * second, bytes per second), computes, and reports each intermediate value with the
 * arithmetic that produced it. The results are estimates from the learner's inputs, never
 * measurements, and each calculator states what it assumes and what it leaves out.
 */
import { human } from '@/domain/estimation'
import type { CapacityCalc, StudioWork } from '@/domain/types'

export type Dimension = 'count' | 'rate' | 'size' | 'duration' | 'ratio' | 'factor' | 'throughput'

export interface Unit {
  id: string
  label: string
  /** Multiply a value in this unit by `toBase` to get base units. */
  toBase: number
}

const DAY = 86_400

export const UNITS: Record<Dimension, readonly Unit[]> = {
  count: [
    { id: 'one', label: 'items', toBase: 1 },
    { id: 'thousand', label: 'thousand', toBase: 1e3 },
    { id: 'million', label: 'million', toBase: 1e6 },
    { id: 'billion', label: 'billion', toBase: 1e9 },
  ],
  rate: [
    { id: 'per-second', label: 'per second', toBase: 1 },
    { id: 'per-minute', label: 'per minute', toBase: 1 / 60 },
    { id: 'per-hour', label: 'per hour', toBase: 1 / 3600 },
    { id: 'per-day', label: 'per day', toBase: 1 / DAY },
    { id: 'per-month', label: 'per 30-day month', toBase: 1 / (30 * DAY) },
  ],
  size: [
    { id: 'B', label: 'bytes', toBase: 1 },
    { id: 'KB', label: 'KB (1,000 B)', toBase: 1e3 },
    { id: 'MB', label: 'MB', toBase: 1e6 },
    { id: 'GB', label: 'GB', toBase: 1e9 },
    { id: 'TB', label: 'TB', toBase: 1e12 },
    { id: 'PB', label: 'PB', toBase: 1e15 },
    { id: 'KiB', label: 'KiB (1,024 B)', toBase: 1024 },
    { id: 'MiB', label: 'MiB', toBase: 1024 ** 2 },
    { id: 'GiB', label: 'GiB', toBase: 1024 ** 3 },
  ],
  duration: [
    { id: 'ms', label: 'milliseconds', toBase: 1e-3 },
    { id: 's', label: 'seconds', toBase: 1 },
    { id: 'min', label: 'minutes', toBase: 60 },
    { id: 'h', label: 'hours', toBase: 3600 },
    { id: 'day', label: 'days', toBase: DAY },
    { id: 'year', label: 'years (365 days)', toBase: 365 * DAY },
  ],
  ratio: [
    { id: 'percent', label: '%', toBase: 0.01 },
    { id: 'fraction', label: 'as a fraction', toBase: 1 },
  ],
  factor: [{ id: 'x', label: '×', toBase: 1 }],
  throughput: [
    { id: 'B/s', label: 'bytes/s', toBase: 1 },
    { id: 'KB/s', label: 'KB/s', toBase: 1e3 },
    { id: 'MB/s', label: 'MB/s', toBase: 1e6 },
    { id: 'GB/s', label: 'GB/s', toBase: 1e9 },
    { id: 'Mbit/s', label: 'Mbit/s', toBase: 125_000 },
    { id: 'Gbit/s', label: 'Gbit/s', toBase: 1.25e8 },
  ],
}

export function unitOf(dimension: Dimension, id: string): Unit | undefined {
  return UNITS[dimension].find((u) => u.id === id)
}

export function toBase(dimension: Dimension, value: number, unit: string): number {
  const u = unitOf(dimension, unit)
  if (!u) throw new Error(`Unknown unit ${unit} for ${dimension}`)
  return value * u.toBase
}

export interface InputDef {
  id: string
  label: string
  dimension: Dimension
  value: number
  unit: string
  /** Must be greater than zero. Otherwise zero is allowed; negative values never are. */
  positive?: boolean
  integer?: boolean
  /** Lower bound in base units (for example, a peak factor of at least 1). */
  min?: number
  hint?: string
}

export interface ResultLine {
  label: string
  value: number
  dimension: Dimension
  /** Marks a figure the learner should read first. */
  main?: boolean
}

export interface Computation {
  results: ResultLine[]
  /** The arithmetic, one line per intermediate value. */
  steps: string[]
  /** Conditions the learner should notice, such as a backlog that never drains. */
  warnings: string[]
}

export interface Calculator {
  id: string
  title: string
  purpose: string
  inputs: readonly InputDef[]
  formula: string
  assumptions: readonly string[]
  limitations: readonly string[]
  compute(v: Record<string, number>): Computation
}

/** Rounded for reading: three significant figures below 1,000, whole numbers below 10,000, then in words. */
export function sig(n: number): string {
  if (!Number.isFinite(n)) return n > 0 ? '∞' : '—'
  if (n === 0) return '0'
  const abs = Math.abs(n)
  if (abs >= 1e4) return human(Number(n.toPrecision(3)))
  const digits = Math.max(0, 2 - Math.floor(Math.log10(abs)))
  return Number(n.toFixed(Math.min(digits, 6))).toLocaleString('en-US', { maximumFractionDigits: 6 })
}

const SCALES: Partial<Record<Dimension, readonly [number, string][]>> = {
  rate: [
    [1, 'per second'],
    [1 / 60, 'per minute'],
    [1 / 3600, 'per hour'],
    [1 / DAY, 'per day'],
  ],
  size: [
    [1e15, 'PB'],
    [1e12, 'TB'],
    [1e9, 'GB'],
    [1e6, 'MB'],
    [1e3, 'KB'],
    [1, 'bytes'],
  ],
  duration: [
    [365 * DAY, 'years'],
    [DAY, 'days'],
    [3600, 'hours'],
    [60, 'minutes'],
    [1, 'seconds'],
    [1e-3, 'ms'],
  ],
  throughput: [
    [1e9, 'GB/s'],
    [1e6, 'MB/s'],
    [1e3, 'KB/s'],
    [1, 'bytes/s'],
  ],
}

/** Formats a base-unit value in the most readable unit of its dimension: the largest unit it reaches one of. */
export function formatQuantity(value: number, dimension: Dimension): string {
  if (dimension === 'count') return sig(value)
  if (dimension === 'factor') return `${sig(value)}×`
  if (dimension === 'ratio') return `${sig(value * 100)}%`
  const scales = SCALES[dimension]!
  const abs = Math.abs(value)
  const [scale, label] =
    value === 0 || !Number.isFinite(value)
      ? scales.find(([s]) => s === 1)!
      : (scales.find(([s]) => abs >= s) ?? scales[scales.length - 1]!)
  const text = `${sig(value / scale)} ${label}`
  return dimension === 'throughput' ? `${text} (${sig((value * 8) / 1e6)} Mbit/s)` : text
}

const q = formatQuantity

const CALCULATORS_LIST: Calculator[] = [
  {
    id: 'traffic',
    title: 'Request rate from users',
    purpose: 'Average and peak requests per second from daily users and their activity.',
    inputs: [
      { id: 'users', label: 'Daily active users', dimension: 'count', value: 10, unit: 'million', positive: true },
      { id: 'perUser', label: 'Requests per user per day', dimension: 'count', value: 20, unit: 'one', positive: true },
      {
        id: 'peak',
        label: 'Peak factor over the daily average',
        dimension: 'factor',
        value: 3,
        unit: 'x',
        min: 1,
        hint: 'How many times the average the busiest period runs at.',
      },
    ],
    formula: 'average rate = users × requests per user ÷ 86,400 s; peak rate = average rate × peak factor',
    assumptions: [
      'The daily volume is spread over a 24-hour day before the peak factor is applied.',
      'The peak factor describes the busiest period you need to serve, such as the busiest hour.',
    ],
    limitations: [
      'Bursts shorter than the period the peak factor describes are not visible in this average.',
      'Retries, bots and background calls are not included unless you count them in the requests per user.',
    ],
    compute: ({ users, perUser, peak }) => {
      const perDay = users! * perUser!
      const avg = perDay / DAY
      const top = avg * peak!
      return {
        results: [
          { label: 'Requests per day', value: perDay, dimension: 'count' },
          { label: 'Average rate', value: avg, dimension: 'rate' },
          { label: 'Peak rate', value: top, dimension: 'rate', main: true },
        ],
        steps: [
          `Requests per day: ${sig(users!)} × ${sig(perUser!)} = ${sig(perDay)}.`,
          `Average: ${sig(perDay)} ÷ 86,400 s = ${sig(avg)} per second.`,
          `Peak: ${sig(avg)} × ${sig(peak!)} = ${sig(top)} per second.`,
        ],
        warnings: [],
      }
    },
  },
  {
    id: 'read-write',
    title: 'Read and write split',
    purpose: 'Splits a total request rate into reads and writes from a read-to-write ratio.',
    inputs: [
      { id: 'total', label: 'Total request rate', dimension: 'rate', value: 2000, unit: 'per-second', positive: true },
      {
        id: 'ratio',
        label: 'Reads per write',
        dimension: 'factor',
        value: 10,
        unit: 'x',
        hint: '10 means ten reads for every write.',
      },
    ],
    formula: 'writes = total ÷ (reads per write + 1); reads = total − writes',
    assumptions: ['Every request is either a read or a write.'],
    limitations: ['A request that reads and then writes counts once here; count it as both if it costs both.'],
    compute: ({ total, ratio }) => {
      const writes = total! / (ratio! + 1)
      const reads = total! - writes
      return {
        results: [
          { label: 'Reads', value: reads, dimension: 'rate', main: true },
          { label: 'Writes', value: writes, dimension: 'rate', main: true },
        ],
        steps: [
          `Writes: ${sig(total!)} ÷ (${sig(ratio!)} + 1) = ${sig(writes)} per second.`,
          `Reads: ${sig(total!)} − ${sig(writes)} = ${sig(reads)} per second.`,
        ],
        warnings: [],
      }
    },
  },
  {
    id: 'event-volume',
    title: 'Event volume',
    purpose: 'Turns a sustained rate into daily, monthly and yearly counts.',
    inputs: [
      { id: 'rate', label: 'Sustained event rate', dimension: 'rate', value: 500, unit: 'per-second', positive: true },
    ],
    formula: 'per day = rate × 86,400 s; per month = per day × 30; per year = per day × 365',
    assumptions: ['The rate is sustained around the clock; use the average, not the peak, for volumes.'],
    limitations: ['Seasonal growth and calendar effects are not modelled.'],
    compute: ({ rate }) => {
      const day = rate! * DAY
      return {
        results: [
          { label: 'Events per day', value: day, dimension: 'count', main: true },
          { label: 'Events per 30-day month', value: day * 30, dimension: 'count' },
          { label: 'Events per year', value: day * 365, dimension: 'count' },
        ],
        steps: [
          `Per day: ${q(rate!, 'rate')} is ${sig(day)} per day.`,
          `Per month: ${sig(day)} × 30 = ${sig(day * 30)}.`,
          `Per year: ${sig(day)} × 365 = ${sig(day * 365)}.`,
        ],
        warnings: [],
      }
    },
  },
  {
    id: 'storage',
    title: 'Storage growth and retention',
    purpose:
      'Storage added per day, and the total held once the retention period is full, including copies and overhead.',
    inputs: [
      {
        id: 'records',
        label: 'New records',
        dimension: 'rate',
        value: 60,
        unit: 'per-second',
        positive: true,
        hint: 'Choose the unit: per second, per day, …',
      },
      { id: 'size', label: 'Size of one record', dimension: 'size', value: 1, unit: 'KB', positive: true },
      { id: 'overhead', label: 'Index and metadata overhead', dimension: 'ratio', value: 30, unit: 'percent' },
      {
        id: 'copies',
        label: 'Stored copies (replication factor)',
        dimension: 'factor',
        value: 3,
        unit: 'x',
        integer: true,
        min: 1,
      },
      { id: 'retention', label: 'Retention', dimension: 'duration', value: 1, unit: 'year', positive: true },
    ],
    formula: 'per day = records per day × size × (1 + overhead) × copies; held = per day × retention in days',
    assumptions: [
      'Records are kept for the whole retention period and then deleted.',
      'Overhead is a flat share of the data size.',
    ],
    limitations: [
      'Compression is not modelled.',
      'Deletion and compaction lag, free-space headroom and backups are not included.',
    ],
    compute: ({ records, size, overhead, copies, retention }) => {
      const perDayRecords = records! * DAY
      const raw = perDayRecords * size!
      const perDay = raw * (1 + overhead!) * copies!
      const days = retention! / DAY
      const held = perDay * days
      return {
        results: [
          { label: 'Raw data per day', value: raw, dimension: 'size' },
          { label: 'Stored per day, with overhead and copies', value: perDay, dimension: 'size' },
          { label: 'Held once retention is full', value: held, dimension: 'size', main: true },
        ],
        steps: [
          `Records per day: ${q(records!, 'rate')} is ${sig(perDayRecords)} per day.`,
          `Raw per day: ${sig(perDayRecords)} × ${q(size!, 'size')} = ${q(raw, 'size')}.`,
          `With ${sig(overhead! * 100)}% overhead and ${sig(copies!)} copies: ${q(raw, 'size')} × ${sig(1 + overhead!)} × ${sig(copies!)} = ${q(perDay, 'size')}.`,
          `Retention of ${sig(days)} days: ${q(perDay, 'size')} × ${sig(days)} = ${q(held, 'size')}.`,
        ],
        warnings: [],
      }
    },
  },
  {
    id: 'bandwidth',
    title: 'Network throughput and replication traffic',
    purpose:
      'Bytes per second that a stream of messages or requests puts on the network, and the extra traffic its copies add.',
    inputs: [
      {
        id: 'rate',
        label: 'Message or request rate',
        dimension: 'rate',
        value: 1000,
        unit: 'per-second',
        positive: true,
      },
      { id: 'size', label: 'Payload size', dimension: 'size', value: 2, unit: 'KB', positive: true },
      {
        id: 'copies',
        label: 'Copies sent (replicas or subscribers)',
        dimension: 'factor',
        value: 3,
        unit: 'x',
        integer: true,
        min: 1,
      },
    ],
    formula: 'ingress = rate × size; replication = ingress × (copies − 1); total = ingress × copies',
    assumptions: ['Each copy carries the full payload.'],
    limitations: [
      'Protocol headers, TLS, acknowledgements and retransmissions add to this.',
      'Compression is not modelled.',
    ],
    compute: ({ rate, size, copies }) => {
      const ingress = rate! * size!
      const replication = ingress * (copies! - 1)
      return {
        results: [
          { label: 'Ingress', value: ingress, dimension: 'throughput' },
          { label: 'Replication traffic', value: replication, dimension: 'throughput' },
          { label: 'Total network throughput', value: ingress + replication, dimension: 'throughput', main: true },
        ],
        steps: [
          `Ingress: ${sig(rate!)} per second × ${q(size!, 'size')} = ${q(ingress, 'throughput')}.`,
          `Replication: ${q(ingress, 'throughput')} × (${sig(copies!)} − 1) = ${q(replication, 'throughput')}.`,
          `Total: ${q(ingress + replication, 'throughput')}.`,
        ],
        warnings: [],
      }
    },
  },
  {
    id: 'cache-db',
    title: 'Cache hit rate and database load',
    purpose: 'Queries that reach the database through a cache, and the load if the cache disappears.',
    inputs: [
      { id: 'reads', label: 'Read request rate', dimension: 'rate', value: 5000, unit: 'per-second' },
      { id: 'hit', label: 'Cache hit rate', dimension: 'ratio', value: 90, unit: 'percent' },
      { id: 'perMiss', label: 'Database queries per cache miss', dimension: 'factor', value: 1, unit: 'x' },
      { id: 'writes', label: 'Write rate (goes to the database)', dimension: 'rate', value: 200, unit: 'per-second' },
    ],
    formula: 'database queries = reads × (1 − hit rate) × queries per miss + writes; without the cache, hit rate = 0',
    assumptions: [
      'The hit rate is steady; misses spread evenly over time.',
      'Each write costs one database statement.',
    ],
    limitations: [
      'A cold or flushed cache, and many keys expiring together, produce bursts far above this average.',
      'Query cost differs; this counts queries, not CPU or I/O.',
    ],
    compute: ({ reads, hit, perMiss, writes }) => {
      const misses = reads! * (1 - hit!)
      const dbReads = misses * perMiss!
      const total = dbReads + writes!
      const cold = reads! * perMiss! + writes!
      return {
        results: [
          { label: 'Cache misses', value: misses, dimension: 'rate' },
          { label: 'Database queries', value: total, dimension: 'rate', main: true },
          { label: 'Database queries with the cache down', value: cold, dimension: 'rate' },
        ],
        steps: [
          `Misses: ${sig(reads!)} × (1 − ${sig(hit!)}) = ${sig(misses)} per second.`,
          `Database reads: ${sig(misses)} × ${sig(perMiss!)} = ${sig(dbReads)} per second; with writes: ${sig(dbReads)} + ${sig(writes!)} = ${sig(total)} per second.`,
          `Cache down: ${sig(reads!)} × ${sig(perMiss!)} + ${sig(writes!)} = ${sig(cold)} per second${total > 0 ? `, ${sig(cold / total)} times the normal load` : ''}.`,
        ],
        warnings:
          total > 0 && cold / total >= 5
            ? [
                `Losing the cache multiplies database load by ${sig(cold / total)}; the database must survive that or the cache becomes a single point of failure.`,
              ]
            : [],
      }
    },
  },
  {
    id: 'concurrency',
    title: 'Concurrent requests (Little’s law)',
    purpose: 'How many requests are in flight at once, and how many instances or connections that needs.',
    inputs: [
      { id: 'rate', label: 'Arrival rate', dimension: 'rate', value: 1000, unit: 'per-second', positive: true },
      {
        id: 'time',
        label: 'Time each request spends in the system',
        dimension: 'duration',
        value: 200,
        unit: 'ms',
        positive: true,
      },
      {
        id: 'perInstance',
        label: 'Concurrent requests one instance can hold',
        dimension: 'count',
        value: 50,
        unit: 'one',
        positive: true,
        integer: true,
        hint: 'Threads, connections or pool size per instance.',
      },
    ],
    formula: 'in flight = arrival rate × time in system; instances = ⌈in flight ÷ per instance⌉',
    assumptions: [
      'Steady state: arrivals and completions balance over the period.',
      'The time is the average time in the system, including waiting.',
    ],
    limitations: [
      'Little’s law relates long-run averages; tail latency raises concurrency during slow periods.',
      'Leaves no headroom: add it on top of the result.',
    ],
    compute: ({ rate, time, perInstance }) => {
      const inFlight = rate! * time!
      const instances = Math.ceil(inFlight / perInstance!)
      return {
        results: [
          { label: 'Requests in flight', value: inFlight, dimension: 'count', main: true },
          { label: 'Instances or pools needed, without headroom', value: instances, dimension: 'count', main: true },
          {
            label: 'Utilisation of that many',
            value: instances > 0 ? inFlight / (instances * perInstance!) : 0,
            dimension: 'ratio',
          },
        ],
        steps: [
          `In flight: ${sig(rate!)} per second × ${q(time!, 'duration')} = ${sig(inFlight)}.`,
          `Instances: ⌈${sig(inFlight)} ÷ ${sig(perInstance!)}⌉ = ${instances}.`,
        ],
        warnings: [],
      }
    },
  },
  {
    id: 'backlog',
    title: 'Queue backlog and drain time',
    purpose: 'Whether a backlog shrinks, and how long it takes, given the arrival rate and consumer capacity.',
    inputs: [
      { id: 'arrival', label: 'Arrival rate', dimension: 'rate', value: 800, unit: 'per-second' },
      { id: 'consumers', label: 'Consumers', dimension: 'count', value: 4, unit: 'one', integer: true },
      {
        id: 'perConsumer',
        label: 'Messages one consumer processes',
        dimension: 'rate',
        value: 250,
        unit: 'per-second',
      },
      { id: 'backlog', label: 'Current backlog', dimension: 'count', value: 2, unit: 'million' },
    ],
    formula: 'capacity = consumers × per consumer; net drain = capacity − arrival; drain time = backlog ÷ net drain',
    assumptions: ['Arrival and processing rates stay constant while the backlog drains.'],
    limitations: [
      'Rebalances, retries and poison messages reduce real capacity.',
      'Ordering constraints can stop extra consumers from helping (see the consumer capacity calculator).',
    ],
    compute: ({ arrival, consumers, perConsumer, backlog }) => {
      const capacity = consumers! * perConsumer!
      const net = capacity - arrival!
      const drains = net > 0
      const time = drains ? backlog! / net : Infinity
      return {
        results: [
          { label: 'Processing capacity', value: capacity, dimension: 'rate' },
          { label: drains ? 'Net drain rate' : 'Backlog growth rate', value: Math.abs(net), dimension: 'rate' },
          ...(drains ? [{ label: 'Time to drain', value: time, dimension: 'duration' as const, main: true }] : []),
        ],
        steps: [
          `Capacity: ${sig(consumers!)} × ${sig(perConsumer!)} = ${sig(capacity)} per second.`,
          drains
            ? `Net drain: ${sig(capacity)} − ${sig(arrival!)} = ${sig(net)} per second.`
            : `Arrivals exceed capacity by ${sig(-net)} per second.`,
          drains
            ? `Drain time: ${sig(backlog!)} ÷ ${sig(net)} = ${q(time, 'duration')}.`
            : 'The backlog never drains at these rates.',
        ],
        warnings: drains
          ? []
          : [
              net === 0
                ? 'Capacity equals the arrival rate: the backlog stays the same size.'
                : `The backlog grows by ${q(-net * 3600, 'count')} messages an hour. Add capacity or shed load.`,
            ],
      }
    },
  },
  {
    id: 'consumers',
    title: 'Consumer processing capacity',
    purpose: 'How many consumers a target rate needs, and whether the number of partitions allows it.',
    inputs: [
      {
        id: 'target',
        label: 'Target processing rate',
        dimension: 'rate',
        value: 2000,
        unit: 'per-second',
        positive: true,
      },
      {
        id: 'time',
        label: 'Processing time per message',
        dimension: 'duration',
        value: 20,
        unit: 'ms',
        positive: true,
      },
      {
        id: 'concurrency',
        label: 'Messages processed at once by one consumer',
        dimension: 'count',
        value: 1,
        unit: 'one',
        positive: true,
        integer: true,
      },
      {
        id: 'partitions',
        label: 'Partitions (the most consumers a group can use)',
        dimension: 'count',
        value: 24,
        unit: 'one',
        positive: true,
        integer: true,
      },
    ],
    formula:
      'per consumer = concurrency ÷ processing time; consumers = ⌈target ÷ per consumer⌉, at most one per partition',
    assumptions: [
      'Processing time is the same for every message.',
      'In a consumer group each partition is read by one consumer, so consumers beyond the partition count stay idle.',
    ],
    limitations: [
      'Processing several messages of one partition at once gives up per-partition ordering unless keys are tracked.',
      'Commit, rebalance and poll overhead are not included.',
    ],
    compute: ({ target, time, concurrency, partitions }) => {
      const per = concurrency! / time!
      const needed = Math.ceil(target! / per)
      const usable = Math.min(needed, partitions!)
      const maxRate = partitions! * per
      return {
        results: [
          { label: 'Throughput of one consumer', value: per, dimension: 'rate' },
          { label: 'Consumers needed', value: needed, dimension: 'count', main: true },
          { label: 'Most the partitions allow', value: maxRate, dimension: 'rate' },
        ],
        steps: [
          `One consumer: ${sig(concurrency!)} ÷ ${q(time!, 'duration')} = ${sig(per)} per second.`,
          `Consumers: ⌈${sig(target!)} ÷ ${sig(per)}⌉ = ${needed}.`,
          `With ${sig(partitions!)} partitions, at most ${sig(partitions!)} consumers do work: ${sig(maxRate)} per second.`,
        ],
        warnings:
          needed > partitions!
            ? [
                `The target needs ${needed} consumers but only ${usable} can be used. Add partitions, or process more messages at once per consumer.`,
              ]
            : [],
      }
    },
  },
]

export const CALCULATORS: readonly Calculator[] = CALCULATORS_LIST
export const CALCULATOR_BY_ID: ReadonlyMap<string, Calculator> = new Map(CALCULATORS_LIST.map((c) => [c.id, c]))

export type InputValues = Record<string, { value: number; unit: string }>

export function defaultInputs(calc: Calculator): InputValues {
  return Object.fromEntries(calc.inputs.map((i) => [i.id, { value: i.value, unit: i.unit }]))
}

/** Problems with the inputs, keyed by input id. Empty when every input is usable. */
export function validateInputs(calc: Calculator, inputs: InputValues): Record<string, string> {
  const errors: Record<string, string> = {}
  for (const def of calc.inputs) {
    const given = inputs[def.id]
    if (!given || !Number.isFinite(given.value)) {
      errors[def.id] = 'Enter a number.'
      continue
    }
    const unit = unitOf(def.dimension, given.unit)
    if (!unit) {
      errors[def.id] = `“${given.unit}” is not a unit of this quantity.`
      continue
    }
    const base = given.value * unit.toBase
    if (base < 0) errors[def.id] = 'Cannot be negative.'
    else if (def.positive && base === 0) errors[def.id] = 'Must be greater than zero.'
    else if (def.dimension === 'ratio' && base > 1) errors[def.id] = 'A rate of this kind cannot exceed 100%.'
    else if (def.min !== undefined && base < def.min) errors[def.id] = `Must be at least ${sig(def.min)}.`
    else if (def.integer && !Number.isInteger(Math.round(base * 1e9) / 1e9)) errors[def.id] = 'Must be a whole number.'
  }
  return errors
}

export type Outcome =
  { ok: true; computation: Computation; base: Record<string, number> } | { ok: false; errors: Record<string, string> }

/** Validates, converts to base units and computes. Inputs missing from `inputs` use the calculator's defaults. */
export function runCalculator(calc: Calculator, inputs: InputValues): Outcome {
  const merged = { ...defaultInputs(calc), ...inputs }
  const errors = validateInputs(calc, merged)
  if (Object.keys(errors).length) return { ok: false, errors }
  const base = Object.fromEntries(
    calc.inputs.map((d) => [d.id, toBase(d.dimension, merged[d.id]!.value, merged[d.id]!.unit)]),
  )
  return { ok: true, computation: calc.compute(base), base }
}

// ---------------------------------------------------------------------------
// Saved calculations in a Studio workspace
// ---------------------------------------------------------------------------

export function addCalc(studio: StudioWork, calculatorId: string, id: string, at: number): StudioWork {
  const calc = CALCULATOR_BY_ID.get(calculatorId)
  if (!calc) throw new Error(`Unknown calculator ${calculatorId}`)
  const entry: CapacityCalc = {
    id,
    calculator: calculatorId,
    label: calc.title,
    inputs: defaultInputs(calc),
    note: '',
    createdAt: at,
    updatedAt: at,
  }
  return { ...studio, calcs: [...studio.calcs, entry] }
}

export function updateCalc(
  studio: StudioWork,
  id: string,
  patch: Partial<Pick<CapacityCalc, 'label' | 'inputs' | 'note'>>,
  at: number,
): StudioWork {
  return { ...studio, calcs: studio.calcs.map((c) => (c.id === id ? { ...c, ...patch, updatedAt: at } : c)) }
}

export function removeCalc(studio: StudioWork, id: string): StudioWork {
  return { ...studio, calcs: studio.calcs.filter((c) => c.id !== id) }
}
