/**
 * Capacity estimates are reproducible: for every design with the Studio layer, each capacity step's
 * expected answer is recomputed here from the design's own givens (Part 7A, GAP-DESIGN-REVIEW-PROVENANCE).
 * A formula reads given values by label, so a changed given changes the recomputation, and every
 * step of an enriched or new design must have a formula. Agreement within 1% allows for the rounding
 * the worked answers state.
 */
import { describe, expect, it } from 'vitest'
import type { SystemDesignScenario } from '@/domain/content/schema'
import { testContent } from '../helpers'

type Given = (label: string) => number

/** The first number in the value of the given whose label starts with `label`. */
function givens(d: SystemDesignScenario): Given {
  return (label) => {
    const g = d.capacity.givens.find((x) => x.label.startsWith(label))
    if (!g) throw new Error(`${d.id}: no given "${label}"`)
    const m = /-?\d[\d,]*(?:\.\d+)?/.exec(g.value)
    if (!m) throw new Error(`${d.id}: given "${label}" has no number`)
    return Number(m[0].replace(/,/g, ''))
  }
}

const DAY = 86_400

const FORMULAS: Record<string, Record<string, (g: Given) => number>> = {
  'design-bank-transfer': {
    'peak-rate': (g) => (g('Transfers per day') / DAY) * g('Peak factor'),
    'cross-shard-share': (g) => ((g('Shards') - 1) / g('Shards')) * 100,
    // 80% of transfers are internal (the first given).
    'cross-shard-rate': (g) =>
      (g('Transfers per day') / DAY) * g('Peak factor') * 0.8 * ((g('Shards') - 1) / g('Shards')),
    // 20% are external, each pending for the average confirmation time.
    'pending-holds': (g) => ((g('Transfers per day') * 0.2) / DAY) * g('Average time from external') * 3600,
  },
  'design-event-driven-ecommerce': {
    // The average rate is a quarter of the peak; storage over the retention period times replication.
    'broker-storage': (g) =>
      ((g('Peak event rate') / 4) * g('Average event size') * 1000 * DAY * g('Retention') * 3) / 1e12,
    'min-partitions': (g) => Math.ceil(g('Order events') / g('Slowest consumer')),
    'catch-up': (g) =>
      (g('Order events') * 1800) / (g('Partitions chosen') * g('Slowest consumer') - g('Order events')) / 60,
    // 90 days of order events at the average rate (300/s, the second figure of the order-events given).
    replay: (g) => (90 * DAY * 300) / g('Replay throughput') / 3600,
  },
  'design-monolith-migration': {
    snapshot: (g) => (g('Origination data') * 1000) / g('Initial snapshot') / 60,
    'catch-up': (g) =>
      (g('Connector outage') * 60 * g('Peak change rate')) / (g('Rate at which') - g('Peak change rate')) / 60,
    'freeze-drain': (g) => (g('Replication lag') * g('Peak change rate')) / g('Rate at which'),
    'serial-availability': (g) => g('Length of a month') * 1440 * (1 - (g('Availability of the monolith') / 100) ** 2),
  },
  'design-ticket-booking': {
    'poll-load': (g) => g('People in the waiting room') / g('Waiting-room status'),
    'core-load': (g) => g('Admission rate') * g('Requests per admitted'),
    'sell-out': (g) =>
      g('Seats on sale') / (g('Admission rate') * (g('Admitted users') / 100) * g('Seats per purchase')),
    'admitted-share': (g) =>
      ((g('Admission rate') *
        (g('Seats on sale') / (g('Admission rate') * (g('Admitted users') / 100) * g('Seats per purchase')))) /
        g('People in the waiting room')) *
      100,
  },
  'design-payment-processing': {
    'peak-rate': (g) => (g('Payments per day') / DAY) * g('Peak factor'),
    'in-flight-normal': (g) =>
      (g('Payments per day') / DAY) * g('Peak factor') * (g('Average provider response') / 1000),
    'in-flight-degraded': (g) => (g('Payments per day') / DAY) * g('Peak factor') * g('Timeout on a provider call'),
    // 1 KB row plus 6 history rows of 0.5 KB (the rest of the "Stored per payment" given); KB = 1,000 bytes.
    'storage-year': (g) => (g('Payments per day') * 365 * (g('Stored per payment') + 6 * 0.5) * 1000) / 1e12,
    // 300 bytes per key record (the rest of the "Mutating API calls" given), 24-hour retention.
    'idempotency-store': (g) => (g('Payments per day') * g('Mutating API calls') * 300) / 1e9,
  },
  'design-idempotency-service': {
    records: (g) => (g('Mutating requests, average') * DAY) / 1e6,
    'full-bodies': (g) =>
      (g('Mutating requests, average') *
        DAY *
        (g('Record without response body') + g('Average stored response body'))) /
      1e9,
    references: (g) => (g('Mutating requests, average') * DAY * g('Record without response body')) / 1e9,
    'central-calls': (g) => g('Mutating requests, peak') * g('Central-service variant'),
    duplicates: (g) => (g('Mutating requests, average') * DAY * (g('Share of requests that are retries') / 100)) / 1e6,
  },
  'design-job-scheduler': {
    average: (g) => g('Runs per day') / DAY,
    burst: (g) => g('Jobs due at exactly') / 300,
    workers: (g) => Math.ceil(((g('Jobs due at exactly') / 300) * g('Average handler call')) / g('Concurrent calls')),
    heartbeats: (g) => ((g('Jobs due at exactly') / 300) * g('Average handler call')) / g('Lease heartbeat'),
    history: (g) => (g('Runs per day') * g('Run history') * 30) / 1e9,
  },
  'design-rate-limiter': {
    ops: (g) => g('Peak request rate') * g('Rules evaluated'),
    memory: (g) => (g('Live bucket entries') * g('Memory per bucket')) / 1e6,
    bandwidth: (g) => (g('Peak request rate') * g('Rules evaluated') * g('Network payload') * 8) / 1e6,
    // The partner's buckets sit on one shard; the rest of the traffic spreads evenly.
    'busiest-shard': (g) =>
      g('Largest partner key') * g('Rules evaluated') +
      ((g('Peak request rate') - g('Largest partner key')) * g('Rules evaluated')) / g('Redis Cluster shards'),
    'lease-ops': (g) => g('Largest partner key') / g('Token lease batch'),
    'lease-burst': (g) => g('Gateway instances') * g('Token lease batch'),
  },
}

describe('capacity answers are recomputed from the givens', async () => {
  const content = await testContent()

  it('every design with the Studio layer has a formula for every step', () => {
    for (const d of content.designs.filter((x) => x.studio)) {
      const f = FORMULAS[d.id]
      expect(f, d.id).toBeDefined()
      expect(Object.keys(f ?? {}).sort(), d.id).toEqual(d.capacity.steps.map((s) => s.id).sort())
    }
  })

  for (const [id, steps] of Object.entries(FORMULAS))
    it(id, () => {
      const d = content.designById.get(id)!
      const g = givens(d)
      for (const step of d.capacity.steps) {
        const computed = steps[step.id]!(g)
        expect(
          Math.abs(computed - step.expected) / Math.abs(step.expected),
          `${step.id}: ${computed} vs ${step.expected}`,
        ).toBeLessThanOrEqual(0.01)
      }
    })
})
