/** Capacity workbench: unit conversions, input validation and each calculator against hand-worked figures. */
import { describe, expect, it } from 'vitest'
import {
  CALCULATOR_BY_ID,
  CALCULATORS,
  defaultInputs,
  formatQuantity,
  runCalculator,
  toBase,
  UNITS,
  unitOf,
  validateInputs,
} from '@/domain/studio/capacity'

const calc = (id: string) => CALCULATOR_BY_ID.get(id)!
const run = (id: string, inputs: Record<string, { value: number; unit: string }> = {}) => {
  const out = runCalculator(calc(id), inputs)
  if (!out.ok) throw new Error(JSON.stringify(out.errors))
  return out.computation
}
const value = (id: string, label: string, inputs = {}) => run(id, inputs).results.find((r) => r.label === label)!.value

describe('units', () => {
  it('converts to base units exactly', () => {
    expect(toBase('size', 1, 'GiB')).toBe(1024 ** 3)
    expect(toBase('size', 3, 'KB')).toBe(3000)
    expect(toBase('rate', 86_400, 'per-day')).toBeCloseTo(1, 12)
    expect(toBase('rate', 120, 'per-minute')).toBeCloseTo(2, 12)
    expect(toBase('throughput', 8, 'Mbit/s')).toBe(1e6)
    expect(toBase('duration', 250, 'ms')).toBe(0.25)
    expect(toBase('ratio', 90, 'percent')).toBeCloseTo(0.9, 12)
    expect(() => toBase('size', 1, 'per-day')).toThrow()
  })

  it('formats a value in the largest unit it reaches', () => {
    expect(formatQuantity(1e9, 'size')).toBe('1 GB')
    expect(formatQuantity(7_379_424_000_000, 'size')).toBe('7.38 TB')
    expect(formatQuantity(0.5, 'rate')).toBe('30 per minute')
    expect(formatQuantity(10_000, 'duration')).toBe('2.78 hours')
    expect(formatQuantity(6e6, 'throughput')).toBe('6 MB/s (48 Mbit/s)')
    expect(formatQuantity(0, 'rate')).toBe('0 per second')
  })
})

describe('every calculator', () => {
  it.each(CALCULATORS.map((c) => [c.id, c] as const))(
    '%s: declares its formula, assumptions and limitations, and computes from its defaults',
    (_id, c) => {
      expect(c.formula.length).toBeGreaterThan(10)
      expect(c.assumptions.length).toBeGreaterThan(0)
      expect(c.limitations.length).toBeGreaterThan(0)
      for (const i of c.inputs) expect(unitOf(i.dimension, i.unit), `${c.id}.${i.id}`).toBeDefined()
      expect(validateInputs(c, defaultInputs(c))).toEqual({})
      const out = runCalculator(c, {})
      expect(out.ok).toBe(true)
      if (!out.ok) return
      expect(out.computation.steps.length).toBeGreaterThan(0)
      expect(out.computation.results.some((r) => r.main)).toBe(true)
      for (const r of out.computation.results) expect(Number.isFinite(r.value), `${c.id}: ${r.label}`).toBe(true)
    },
  )

  it('covers each kind of estimate the workbench promises', () => {
    expect(CALCULATORS.map((c) => c.id).sort()).toEqual([
      'backlog',
      'bandwidth',
      'cache-db',
      'concurrency',
      'consumers',
      'event-volume',
      'read-write',
      'storage',
      'traffic',
    ])
  })
})

describe('calculations', () => {
  it('request rate: 10 million users × 20 requests, peak 3×', () => {
    expect(value('traffic', 'Requests per day')).toBe(200e6)
    expect(value('traffic', 'Average rate')).toBeCloseTo(2314.8148, 3)
    expect(value('traffic', 'Peak rate')).toBeCloseTo(6944.4444, 3)
  })

  it('read and write split: 2,000 per second at ten reads per write', () => {
    expect(value('read-write', 'Writes')).toBeCloseTo(181.818, 2)
    expect(value('read-write', 'Reads')).toBeCloseTo(1818.18, 1)
  })

  it('event volume: 500 per second', () => {
    expect(value('event-volume', 'Events per day')).toBe(43_200_000)
    expect(value('event-volume', 'Events per year')).toBe(43_200_000 * 365)
  })

  it('storage: 60 records per second of 1 KB, 30% overhead, 3 copies, one year', () => {
    expect(value('storage', 'Raw data per day')).toBeCloseTo(5.184e9, 0)
    expect(value('storage', 'Stored per day, with overhead and copies')).toBeCloseTo(5.184e9 * 1.3 * 3, 0)
    expect(value('storage', 'Held once retention is full')).toBeCloseTo(5.184e9 * 1.3 * 3 * 365, -3)
    // The same rate entered per day gives the same answer.
    expect(value('storage', 'Raw data per day', { records: { value: 5_184_000, unit: 'per-day' } })).toBeCloseTo(
      5.184e9,
      0,
    )
  })

  it('bandwidth: 1,000 messages of 2 KB, three copies', () => {
    expect(value('bandwidth', 'Ingress')).toBe(2e6)
    expect(value('bandwidth', 'Replication traffic')).toBe(4e6)
    expect(value('bandwidth', 'Total network throughput')).toBe(6e6)
  })

  it('cache and database: 90% hits on 5,000 reads plus 200 writes, and the load with the cache down', () => {
    const c = run('cache-db')
    expect(c.results.find((r) => r.label === 'Database queries')!.value).toBeCloseTo(700, 6)
    expect(c.results.find((r) => r.label === 'Database queries with the cache down')!.value).toBe(5200)
    expect(c.warnings).toHaveLength(1)
  })

  it('concurrency: 1,000 per second for 200 ms is 200 in flight, four instances of 50', () => {
    expect(value('concurrency', 'Requests in flight')).toBeCloseTo(200, 9)
    expect(value('concurrency', 'Instances or pools needed, without headroom')).toBe(4)
  })

  it('backlog: drains in 10,000 s at a net 200 per second, and never drains when arrivals exceed capacity', () => {
    expect(value('backlog', 'Time to drain')).toBe(10_000)
    const growing = run('backlog', { arrival: { value: 1200, unit: 'per-second' } })
    expect(growing.results.find((r) => r.label === 'Backlog growth rate')!.value).toBe(200)
    expect(growing.results.some((r) => r.label === 'Time to drain')).toBe(false)
    expect(growing.warnings[0]).toMatch(/grows by 720 thousand messages an hour/)
    expect(run('backlog', { arrival: { value: 1000, unit: 'per-second' } }).warnings[0]).toMatch(/stays the same size/)
  })

  it('consumers: 20 ms per message needs 40 consumers, more than 24 partitions allow', () => {
    const c = run('consumers')
    expect(c.results.find((r) => r.label === 'Throughput of one consumer')!.value).toBeCloseTo(50, 9)
    expect(c.results.find((r) => r.label === 'Consumers needed')!.value).toBe(40)
    expect(c.results.find((r) => r.label === 'Most the partitions allow')!.value).toBeCloseTo(1200, 9)
    expect(c.warnings[0]).toMatch(/needs 40 consumers but only 24/)
    expect(run('consumers', { concurrency: { value: 2, unit: 'one' } }).warnings).toEqual([])
  })
})

describe('input validation', () => {
  it('rejects impossible inputs with a reason, and computes nothing', () => {
    const errors = (id: string, inputs: Record<string, { value: number; unit: string }>) => {
      const out = runCalculator(calc(id), inputs)
      return out.ok ? {} : out.errors
    }
    expect(errors('cache-db', { hit: { value: 150, unit: 'percent' } }).hit).toMatch(/100%/)
    expect(errors('cache-db', { reads: { value: -5, unit: 'per-second' } }).reads).toMatch(/negative/)
    expect(errors('storage', { copies: { value: 2.5, unit: 'x' } }).copies).toMatch(/whole number/)
    expect(errors('storage', { copies: { value: 0, unit: 'x' } }).copies).toMatch(/at least 1/)
    expect(errors('traffic', { peak: { value: 0.5, unit: 'x' } }).peak).toMatch(/at least 1/)
    expect(errors('bandwidth', { size: { value: 0, unit: 'KB' } }).size).toMatch(/greater than zero/)
    expect(errors('bandwidth', { size: { value: 2, unit: 'per-day' } }).size).toMatch(/not a unit/)
    expect(errors('event-volume', { rate: { value: Number.NaN, unit: 'per-second' } }).rate).toMatch(/number/)
  })

  it('accepts a whole number written in a larger unit', () => {
    expect(
      validateInputs(calc('concurrency'), {
        ...defaultInputs(calc('concurrency')),
        perInstance: { value: 1.5, unit: 'thousand' },
      }),
    ).toEqual({})
  })

  it('offers only units of the right dimension', () => {
    for (const c of CALCULATORS) for (const i of c.inputs) expect(UNITS[i.dimension].length).toBeGreaterThan(0)
  })
})
