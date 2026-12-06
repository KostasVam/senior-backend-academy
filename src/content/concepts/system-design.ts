import { defineConcepts } from '@/content/define'

export default defineConcepts('system-design', [
  {
    id: 'concept-sysdesign-peak-vs-average',
    subtopic: 'requirements-estimation',
    front: 'In capacity estimation, which quantities are sized from the peak rate and which from the average?',
    back: 'Anything that must keep up in real time is sized from the **peak** plus headroom: instances, connections, partitions, bandwidth, IOPS. Anything that accumulates is sized from the **average** multiplied by time: storage, monthly transfer, cost. Using the average for the first group fails at the busiest hour; using the peak for the second overpays several times.',
    tags: ['capacity-estimation', 'peak-traffic', 'storage'],
  },
  {
    id: 'concept-sysdesign-non-functional-requirements',
    subtopic: 'requirements-estimation',
    front: 'How do you turn "it should be fast and reliable" into a usable non-functional requirement?',
    back: 'Give it a measurement, a threshold and a scope: "99% of search requests answer within 300 ms at 2,000 requests per second", "99.9% of checkouts succeed over 30 days", "no acknowledged order is lost when one zone fails". Only quantified requirements can decide between designs, and each one should be traceable to a design choice.',
    tags: ['requirements', 'non-functional', 'slo'],
  },
  {
    id: 'concept-sysdesign-partition-key',
    subtopic: 'data-api-modeling',
    front: 'What are the properties of a good partition (shard) key?',
    back: 'It appears in the most frequent queries, so they touch one partition; it has many distinct values and no dominant one, so data and load spread evenly; and it is stable, so rows do not move. A key that is too coarse creates hot partitions; one that is unrelated to the queries turns every read into a scatter-gather.',
    tags: ['partition-key', 'sharding', 'hot-partition'],
  },
  {
    id: 'concept-sysdesign-fan-out',
    subtopic: 'data-api-modeling',
    front: 'Fan-out on write versus fan-out on read: when does each fit?',
    back: 'Fan-out on **write** precomputes each reader\'s view when data is written: reads are cheap, writes cost one insert per recipient. It fits read-heavy workloads with bounded audiences. Fan-out on **read** stores once and assembles at query time: writes are cheap, reads are expensive. It fits write-heavy workloads or authors with huge audiences. Many systems mix the two.',
    tags: ['read-heavy', 'write-heavy', 'fan-out'],
  },
  {
    id: 'concept-sysdesign-sync-vs-async',
    subtopic: 'scaling-tradeoffs',
    front: 'What do you gain and what do you pay when a synchronous call between services is replaced by asynchronous messaging?',
    back: 'Gain: the caller no longer needs the callee to be up or fast, peaks are buffered, and consumers scale independently. Price: no immediate result, so the user-facing flow becomes eventually consistent; messages can be duplicated or reordered, so handlers must be idempotent; and failures hide in queues, so lag and dead letters must be monitored.',
    tags: ['synchronous', 'asynchronous', 'messaging', 'coupling'],
  },
  {
    id: 'concept-sysdesign-cache-miss-ratio',
    subtopic: 'scaling-tradeoffs',
    front: 'A cache hit ratio falls from 98% to 90%. What happens to the load on the database behind it?',
    back: 'It grows fivefold. The database serves the misses, and the miss ratio went from 2% to 10%. Hit ratios close to 100% hide how dependent the backend is on the cache: a small drop, a restart or a key-pattern change can multiply backend load, so size and protect the backend for a degraded cache.',
    tags: ['caching', 'hit-ratio', 'capacity'],
  },
])
