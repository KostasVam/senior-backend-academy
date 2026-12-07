/**
 * Back-of-the-envelope estimation problems with fresh numbers each time.
 * Every problem is generated from a template, so the answer and the worked
 * steps are computed, never hand-written.
 */
import type { Rng } from './rng'

export interface EstimationProblem {
  kind: string
  title: string
  prompt: string
  /** The unit the answer is expected in, shown next to the input. */
  unit: string
  answer: number
  /** The calculation, one line per step, with the numbers rounded as you would on a whiteboard. */
  steps: string[]
  /** The shortcut worth remembering. */
  rule: string
}

const SECONDS_PER_DAY = 86_400

/** 1 234 567 -> "1.23 million"; keeps small numbers exact. */
export function human(n: number): string {
  const abs = Math.abs(n)
  const fmt = (v: number) => (v >= 100 ? v.toFixed(0) : (v >= 10 ? v.toFixed(1) : v.toFixed(2)).replace(/\.?0+$/, ''))
  if (abs >= 1e12) return `${fmt(n / 1e12)} trillion`
  if (abs >= 1e9) return `${fmt(n / 1e9)} billion`
  if (abs >= 1e6) return `${fmt(n / 1e6)} million`
  if (abs >= 1e4) return `${fmt(n / 1e3)} thousand`
  return Number.isInteger(n) ? n.toLocaleString('en-US') : fmt(n)
}

const pick = <T>(rng: Rng, items: readonly T[]): T => items[rng.int(items.length)]!

type Template = (rng: Rng) => EstimationProblem

const TEMPLATES: Record<string, Template> = {
  'peak-qps': (rng) => {
    const dau = pick(rng, [2e6, 5e6, 10e6, 20e6, 50e6])
    const actions = pick(rng, [5, 10, 20, 40])
    const peak = pick(rng, [2, 3, 5])
    const perDay = dau * actions
    const average = perDay / SECONDS_PER_DAY
    return {
      kind: 'peak-qps',
      title: 'Peak request rate',
      prompt: `A service has ${human(dau)} daily active users. Each makes ${actions} requests a day on average, and the peak hour runs at ${peak} times the daily average. What is the peak request rate?`,
      unit: 'requests per second',
      answer: average * peak,
      steps: [
        `Requests per day: ${human(dau)} × ${actions} = ${human(perDay)}.`,
        `Average rate: ${human(perDay)} ÷ 86,400 s ≈ ${human(average)} per second (a day is about 10^5 seconds).`,
        `Peak: ${human(average)} × ${peak} ≈ ${human(average * peak)} per second.`,
      ],
      rule: 'One million requests a day is about 12 per second.',
    }
  },
  'storage-year': (rng) => {
    const events = pick(rng, [10e6, 50e6, 200e6, 1e9])
    const bytes = pick(rng, [200, 500, 1000, 2000])
    const replicas = pick(rng, [2, 3])
    const perDay = events * bytes
    const perYear = perDay * 365 * replicas
    return {
      kind: 'storage-year',
      title: 'Storage for one year',
      prompt: `A system stores ${human(events)} events a day at ${bytes.toLocaleString('en-US')} bytes each, and keeps ${replicas} copies of everything. How much storage does one year of data need? Use 1 TB = 10^12 bytes.`,
      unit: 'TB',
      answer: perYear / 1e12,
      steps: [
        `Per day: ${human(events)} × ${bytes.toLocaleString('en-US')} B = ${human(perDay / 1e9)} GB.`,
        `Per year: × 365 = ${human((perDay * 365) / 1e12)} TB.`,
        `With ${replicas} copies: ${human(perYear / 1e12)} TB.`,
      ],
      rule: 'One million events of 1 KB are 1 GB. Multiply a daily figure by about 400 for a year with headroom.',
    }
  },
  bandwidth: (rng) => {
    const qps = pick(rng, [500, 2000, 5000, 20_000])
    const kb = pick(rng, [2, 10, 50, 200])
    const bytesPerSecond = qps * kb * 1000
    return {
      kind: 'bandwidth',
      title: 'Outbound bandwidth',
      prompt: `An API serves ${qps.toLocaleString('en-US')} responses per second, each ${kb} KB (1 KB = 1,000 bytes). How much outbound bandwidth is that?`,
      unit: 'Mbit/s',
      answer: (bytesPerSecond * 8) / 1e6,
      steps: [
        `Bytes per second: ${qps.toLocaleString('en-US')} × ${kb} KB = ${human(bytesPerSecond / 1e6)} MB/s.`,
        `Bits: × 8 = ${human((bytesPerSecond * 8) / 1e6)} Mbit/s.`,
      ],
      rule: 'Bandwidth is quoted in bits: multiply bytes by 8. 1 MB/s is 8 Mbit/s.',
    }
  },
  'cache-memory': (rng) => {
    const items = pick(rng, [1e6, 5e6, 20e6, 100e6])
    const value = pick(rng, [200, 500, 1000, 4000])
    const overhead = pick(rng, [50, 100])
    const total = items * (value + overhead)
    return {
      kind: 'cache-memory',
      title: 'Memory for a cache',
      prompt: `A cache holds ${human(items)} entries. Each value is ${value.toLocaleString('en-US')} bytes, and the key plus the store's bookkeeping add ${overhead} bytes per entry. How much memory does the data need? Use 1 GB = 10^9 bytes.`,
      unit: 'GB',
      answer: total / 1e9,
      steps: [`Per entry: ${value.toLocaleString('en-US')} + ${overhead} = ${(value + overhead).toLocaleString('en-US')} bytes.`, `Total: ${human(items)} × ${(value + overhead).toLocaleString('en-US')} B = ${human(total / 1e9)} GB.`],
      rule: 'One million entries of 1 KB are 1 GB. Per-entry overhead matters most when values are small.',
    }
  },
  concurrency: (rng) => {
    const qps = pick(rng, [200, 500, 1000, 4000])
    const ms = pick(rng, [20, 50, 100, 250])
    const inFlight = (qps * ms) / 1000
    return {
      kind: 'concurrency',
      title: 'Requests in flight',
      prompt: `A service receives ${qps.toLocaleString('en-US')} requests per second and each takes ${ms} ms on average. On average, how many requests are being processed at the same moment? (This is what a thread-per-request server needs in busy threads.)`,
      unit: 'requests in flight',
      answer: inFlight,
      steps: [`Little's law: in flight = arrival rate × time in system.`, `${qps.toLocaleString('en-US')} per second × ${ms / 1000} s = ${human(inFlight)}.`],
      rule: "Little's law: concurrency = throughput × latency. If latency doubles at the same load, the threads needed double too.",
    }
  },
  'pool-throughput': (rng) => {
    const pool = pick(rng, [10, 20, 30, 50])
    const ms = pick(rng, [5, 10, 20, 40])
    const perSecond = (pool * 1000) / ms
    return {
      kind: 'pool-throughput',
      title: 'What a connection pool can carry',
      prompt: `A service has a database connection pool of ${pool}. Each request holds one connection for ${ms} ms. What is the highest request rate the pool can sustain before requests start to wait for a connection?`,
      unit: 'requests per second',
      answer: perSecond,
      steps: [`One connection serves 1,000 ÷ ${ms} = ${1000 / ms} requests per second.`, `${pool} connections: ${pool} × ${1000 / ms} = ${human(perSecond)} per second.`],
      rule: 'Pool throughput = pool size ÷ hold time. A slow query lowers the ceiling for every request that shares the pool.',
    }
  },
  downtime: (rng) => {
    const slo = pick(rng, [99, 99.5, 99.9, 99.95, 99.99])
    const minutes = 30 * 24 * 60
    const allowed = (minutes * (100 - slo)) / 100
    return {
      kind: 'downtime',
      title: 'Error budget in minutes',
      prompt: `A service has an availability objective of ${slo}% over a 30-day month. How many minutes of full downtime does that allow?`,
      unit: 'minutes per month',
      answer: allowed,
      steps: [`A 30-day month has 30 × 24 × 60 = 43,200 minutes.`, `Allowed: 43,200 × ${(100 - slo).toFixed(2).replace(/\.?0+$/, '')}% = ${human(allowed)} minutes.`],
      rule: 'Three nines is about 43 minutes a month; each extra nine divides it by ten.',
    }
  },
  'serial-availability': (rng) => {
    const each = pick(rng, [99.9, 99.95, 99.5])
    const n = pick(rng, [3, 5, 10])
    const combined = 100 * (each / 100) ** n
    return {
      kind: 'serial-availability',
      title: 'Failure rate of a call chain',
      prompt: `A request must pass through ${n} services in sequence. Each is available ${each}% of the time, and their failures are independent. What percentage of requests fail somewhere along the path?`,
      unit: '% of requests',
      answer: 100 - combined,
      steps: [`Availabilities multiply: (${each / 100})^${n}.`, `Shortcut for small failure rates: the unavailabilities add up, ${n} × ${(100 - each).toFixed(2).replace(/\.?0+$/, '')}% ≈ ${(n * (100 - each)).toFixed(2).replace(/\.?0+$/, '')}%.`, `Exact: 100% − ${combined.toFixed(3)}% = ${(100 - combined).toFixed(3)}%, so the path is ${combined.toFixed(2)}% available.`],
      rule: 'In a chain, failure rates roughly add. Ten services at three nines give about two nines.',
    }
  },
  partitions: (rng) => {
    const mbIn = pick(rng, [60, 120, 300, 600])
    const perConsumer = pick(rng, [5, 10, 20])
    const headroom = 2
    const needed = (mbIn / perConsumer) * headroom
    return {
      kind: 'partitions',
      title: 'Partitions for a consumer group',
      prompt: `A topic receives ${mbIn} MB of messages per second at peak. One consumer instance can process ${perConsumer} MB per second, and you want to be able to run twice the consumers the peak needs, to catch up after an outage. Since a partition is read by one consumer of the group at a time, how many partitions does the topic need at least?`,
      unit: 'partitions',
      answer: needed,
      steps: [`Consumers to keep up at peak: ${mbIn} ÷ ${perConsumer} = ${mbIn / perConsumer}.`, `Twice that for catch-up: ${needed}.`, `Parallelism within a group is capped by the partition count, so at least ${needed} partitions.`],
      rule: 'Partition count sets the ceiling on consumer parallelism. Size it for catch-up, not for the steady state.',
    }
  },
  'id-space': (rng) => {
    const perSecond = pick(rng, [1000, 10_000, 100_000])
    const bits = pick(rng, [41, 48])
    const years = 2 ** bits / perSecond / (365 * SECONDS_PER_DAY)
    return {
      kind: 'id-space',
      title: 'How long an ID space lasts',
      prompt: `A system issues ${perSecond.toLocaleString('en-US')} sequential ids per second from a ${bits}-bit counter. After how many years is the counter exhausted?`,
      unit: 'years',
      answer: years,
      steps: [`Size: 2^${bits} ≈ ${human(2 ** bits)} (2^10 ≈ 10^3, so 2^${bits} ≈ ${bits === 41 ? '2 × 10^12' : '2.8 × 10^14'}).`, `Seconds: ${human(2 ** bits)} ÷ ${perSecond.toLocaleString('en-US')} = ${human(2 ** bits / perSecond)}.`, `A year is about 3.15 × 10^7 seconds: ${human(years)} years.`],
      rule: '2^10 is about a thousand, 2^32 about 4 billion. A year is about 31.5 million seconds (π × 10^7).',
    }
  },
}

export const ESTIMATION_KINDS = Object.keys(TEMPLATES)

/** A new problem. With `avoid`, a different kind from the previous one is chosen. */
export function generateEstimation(rng: Rng, avoid?: string): EstimationProblem {
  const kinds = ESTIMATION_KINDS.filter((k) => k !== avoid)
  return TEMPLATES[pick(rng, kinds)]!(rng)
}

export type EstimateGrade = 'right' | 'close' | 'off'

/** Within 10% is right; within a factor of two is the right order of magnitude; anything else is off. */
export function gradeEstimate(given: number, answer: number): EstimateGrade {
  if (!Number.isFinite(given) || answer === 0) return 'off'
  const ratio = given / answer
  if (ratio >= 0.9 && ratio <= 1.1) return 'right'
  if (ratio >= 0.5 && ratio <= 2) return 'close'
  return 'off'
}

/** Reads "12k", "3.5m", "1,200" and plain numbers; NaN for anything else. */
export function parseEstimate(text: string): number {
  const m = /^(\d+(?:\.\d+)?|\.\d+)([kmbt])?$/i.exec(text.replace(/[,\s_]/g, ''))
  if (!m) return NaN
  const scale = { k: 1e3, m: 1e6, b: 1e9, t: 1e12 }[(m[2] ?? '').toLowerCase()] ?? 1
  return Number(m[1]) * scale
}
