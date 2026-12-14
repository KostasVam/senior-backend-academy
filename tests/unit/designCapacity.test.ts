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
  'design-multi-region-ferry-platform': {
    'peak-bookings': (g) => (g('Bookings on a peak') * g('Share of the day') * 0.01) / 3600,
    'peak-searches': (g) =>
      ((g('Bookings on a peak') * g('Share of the day') * 0.01) / 3600) * g('Searches per booking'),
    'replication-rate': (g) =>
      ((g('Bookings on a peak') * g('Share of the day') * 0.01) / 3600) *
      g('Database rows changed') *
      g('Average size of one replicated'),
    'lost-bookings': (g) => ((g('Bookings on a peak') * g('Share of the day') * 0.01) / 3600) * g('Replication lag'),
    'rto-budget': (g) => g('Time to confirm') + g('Time to fence') + g('Time to scale') + g('DNS record lifetime'),
    'sync-cost': (g) => g('Commits per booking') * g('Round trip'),
  },
  'design-multi-tenant-fleet-saas': {
    'avg-ingest': (g) => g('Vehicles across all tenants') / g('Seconds between position reports'),
    'peak-ingest': (g) =>
      (g('Vehicles across all tenants') / g('Seconds between position reports')) * g('Daytime peak'),
    'daily-storage': (g) =>
      ((g('Vehicles across all tenants') / g('Seconds between position reports')) *
        DAY *
        g('Stored size of one position')) /
      1e9,
    retained: (g) =>
      ((g('Vehicles across all tenants') / g('Seconds between position reports')) *
        DAY *
        g('Stored size of one position') *
        g('Raw position retention')) /
      1e12,
    'largest-report': (g) =>
      (g('Vehicles of the largest tenant') *
        (DAY / g('Seconds between position reports')) *
        g('Days covered by a monthly')) /
      1e6,
    'largest-share': (g) => (g('Vehicles of the largest tenant') / g('Vehicles across all tenants')) * 100,
  },
  'design-enterprise-identity-platform': {
    'peak-signins': (g) => (g('Workforce and contractor accounts') * g('Share who sign in')) / 100 / 3600,
    'workload-tokens': (g) =>
      g('Workloads using client credentials') /
      (g('Lifetime of a workload access token') * 60 * (g('Share of the lifetime') / 100)),
    'cache-factor': (g) =>
      g('Service-to-service calls at peak') /
      (g('Workloads using client credentials') /
        (g('Lifetime of a workload access token') * 60 * (g('Share of the lifetime') / 100))),
    'jwks-rate': (g) => g('Workloads using client credentials') / (g('Key-set cache lifetime') * 60),
  },
  'design-order-management': {
    'peak-orders': (g) => (g('Orders on an average day') / DAY) * g('Peak-to-average'),
    'peak-events': (g) =>
      (g('Orders on an average day') / DAY) * g('Peak-to-average') * g('Events published per order within'),
    // Bytes per event (the given's second figure), seven days, replication factor 3.
    'kafka-storage': (g) =>
      (g('Orders on an average day') * g('Events published per order over') * 1000 * g('Kafka retention') * 3) / 1e9,
    'order-storage': (g) => (g('Orders on an average day') * 365 * g('Stored size per order') * 1000) / 1e12,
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
  'design-observability-platform': {
    'active-series': (g) => g('Running instances') * g('Active metric series per instance'),
    'samples-per-second': (g) =>
      (g('Running instances') * g('Active metric series per instance')) / g('Metric scrape interval'),
    'metric-raw-storage': (g) =>
      ((g('Running instances') * g('Active metric series per instance')) / g('Metric scrape interval')) *
      DAY *
      g('Stored bytes per metric sample') *
      g('Raw metric retention') /
      1e12,
    'log-stored-per-day': (g) =>
      (g('Log lines per second') * g('Average log line size') * DAY) / g('Log compression ratio') / 1e9,
    // Peak log bytes for the buffer target (minutes), before compression.
    'log-buffer': (g) =>
      (g('Log lines per second') *
        g('Peak factor') *
        g('Average log line size') *
        g('Collector buffer target') *
        60) /
      1e9,
    'unsampled-span-volume': (g) =>
      (g('Requests per second entering') * g('Spans per trace') * g('Encoded size of one span') * DAY) / 1e12,
    'traces-in-flight': (g) => g('Requests per second entering') * g('Peak factor') * g('Tail-sampling decision wait'),
    'sampler-buffer': (g) =>
      (g('Requests per second entering') *
        g('Peak factor') *
        g('Spans per trace') *
        g('Encoded size of one span') *
        g('Tail-sampling decision wait')) /
      1e9,
    'trace-storage-cost': (g) =>
      ((g('Requests per second entering') *
        g('Spans per trace') *
        g('Encoded size of one span') *
        DAY *
        (g('Share of traces kept') / 100) *
        g('Trace retention')) /
        1e9) *
      g('Fictional object storage price'),
    'customer-label-series': (g) =>
      g('Series per label combination') * g('Endpoints labelled') * g('Distinct customer ids'),
    'alerting-error-budget': (g) => g('SLO window') * 1440 * (1 - g('SLO of the alerting path') / 100),
    'expensive-query-samples': (g) =>
      (g('Series matched by the expensive') * ((g('Range of the expensive') * DAY) / g('Metric scrape interval'))) / 1e6,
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
