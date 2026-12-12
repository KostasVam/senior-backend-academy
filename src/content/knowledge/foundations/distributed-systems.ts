/**
 * Foundations checklist: distributed-systems.
 *
 * The audit records what the content offered before Part 4 (2026-12-07). It was produced by a
 * model reading the content index and the items, and spot-checked by the maintainer; coverage
 * levels are editorial judgements. `concepts` lists the registry entries that now model a topic.
 */
import { defineFoundations } from '@/content/define'

export default defineFoundations('distributed-systems', [
  {
    id: 'processes-communicating-over-networks',
    title: 'Processes communicating over networks',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'networking-api-004' },
        { kind: 'question', id: 'networking-transport-007' },
        { kind: 'primer', id: 'networking-api/api-styles-evolution' },
        { kind: 'primer', id: 'networking-api/transport-protocols' },
        { kind: 'flashcard', id: 'concept-sysdesign-sync-vs-async' },
      ],
      note: 'Interaction patterns and network failure modes appear; no item on network fallacies, RPC semantics or unreliable links as a premise.',
    },
    concepts: ['distributed-system-model'],
  },
  {
    id: 'synchronous-and-asynchronous-communication',
    title: 'Synchronous and asynchronous communication',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'sysdesign-modeling-002' },
        { kind: 'question', id: 'networking-api-004' },
        { kind: 'question', id: 'rabbitmq-models-002' },
        { kind: 'primer', id: 'networking-api/api-styles-evolution' },
        { kind: 'primer', id: 'system-design/scaling-tradeoffs' },
        { kind: 'flashcard', id: 'concept-sysdesign-sync-vs-async' },
      ],
      note: 'Async APIs with polling, messaging versus requests and the trade-offs are covered.',
    },
    concepts: ['sync-async-communication'],
  },
  {
    id: 'latency-and-throughput',
    title: 'Latency and throughput',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'sysdesign-estimation-006' },
        { kind: 'question', id: 'sysdesign-estimation-007' },
        { kind: 'question', id: 'sysdesign-scaling-007' },
        { kind: 'question', id: 'kafka-producers-002' },
        { kind: 'primer', id: 'system-design/requirements-estimation' },
        { kind: 'flashcard', id: 'concept-sysdesign-peak-vs-average' },
      ],
      note: "Little's law, tail latency and batching trade-offs are covered; the definitions themselves are assumed.",
    },
    concepts: ['latency-throughput', 'capacity-and-headroom'],
  },
  {
    id: 'partial-failures',
    title: 'Partial failures',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'distsys-resilience-001' },
        { kind: 'question', id: 'distsys-resilience-002' },
        { kind: 'question', id: 'distsys-resilience-004' },
        { kind: 'primer', id: 'distributed-systems/resilience' },
        { kind: 'flashcard', id: 'concept-distsys-deadline-propagation' },
        { kind: 'incident', id: 'incident-retry-storm-cascade' },
      ],
      note: 'Cascading failure, failure modes of slow dependencies and degradation are covered; the primer states partial failure explicitly.',
    },
    concepts: ['distributed-system-model'],
  },
  {
    id: 'timeouts',
    title: 'Timeouts',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'networking-transport-007' },
        { kind: 'question', id: 'distsys-resilience-001' },
        { kind: 'question', id: 'distsys-resilience-003' },
        { kind: 'question', id: 'distsys-resilience-007' },
        { kind: 'primer', id: 'distributed-systems/resilience' },
        { kind: 'primer', id: 'networking-api/transport-protocols' },
        { kind: 'flashcard', id: 'concept-distsys-deadline-propagation' },
        { kind: 'incident', id: 'incident-retry-storm-cascade' },
      ],
      note: 'Client timeouts, deadline propagation and thread exhaustion are covered.',
    },
    concepts: ['timeouts'],
  },
  {
    id: 'retries',
    title: 'Retries',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'distsys-resilience-005' },
        { kind: 'question', id: 'distsys-resilience-002' },
        { kind: 'question', id: 'networking-http-002' },
        { kind: 'primer', id: 'distributed-systems/resilience' },
        { kind: 'exercise', id: 'exercise-py-retry-backoff' },
        { kind: 'incident', id: 'incident-retry-storm-cascade' },
      ],
      note: 'Backoff, jitter, retry amplification and retry safety are covered.',
    },
    concepts: ['retries-backoff'],
  },
  {
    id: 'idempotency',
    title: 'Idempotency',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'distsys-txmsg-008' },
        { kind: 'question', id: 'distsys-txmsg-006' },
        { kind: 'question', id: 'networking-http-003' },
        { kind: 'question', id: 'distsys-txmsg-007' },
        { kind: 'primer', id: 'distributed-systems/transactions-messaging' },
        { kind: 'flashcard', id: 'concept-financial-idempotency-key' },
        { kind: 'flashcard', id: 'concept-distsys-exactly-once' },
        { kind: 'design', id: 'design-idempotency-service' },
        { kind: 'incident', id: 'incident-kafka-duplicate-processing' },
      ],
      note: 'Idempotency keys, idempotent consumers and method idempotency are well covered.',
    },
    concepts: ['idempotency'],
  },
  {
    id: 'message-queues',
    title: 'Message queues',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'rabbitmq-models-004' },
        { kind: 'question', id: 'rabbitmq-models-002' },
        { kind: 'question', id: 'rabbitmq-reliability-004' },
        { kind: 'question', id: 'rabbitmq-models-005' },
        { kind: 'question', id: 'kafka-delivery-004' },
        { kind: 'primer', id: 'rabbitmq/messaging-models' },
        { kind: 'flashcard', id: 'concept-rabbitmq-queue-versus-log' },
      ],
      note: 'Competing consumers, acknowledgements, confirms and queue versus log are covered.',
    },
    concepts: ['message-queue', 'delivery-guarantees'],
  },
  {
    id: 'event-streams',
    title: 'Event streams',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'kafka-producers-005' },
        { kind: 'question', id: 'kafka-operations-004' },
        { kind: 'question', id: 'kafka-consumers-005' },
        { kind: 'question', id: 'kafka-replication-006' },
        { kind: 'question', id: 'rabbitmq-models-003' },
        { kind: 'primer', id: 'kafka/architecture-replication' },
        { kind: 'flashcard', id: 'concept-rabbitmq-queue-versus-log' },
        { kind: 'flashcard', id: 'concept-kafka-committed-offset' },
      ],
      note: 'Partitions, ordering, retention, offsets and consumer groups are covered.',
    },
    concepts: ['append-only-log', 'kafka-partitions-ordering', 'consumer-groups-offsets'],
  },
  {
    id: 'schema-evolution',
    title: 'Schema evolution and replay of events',
    audit: {
      coverage: 'advanced-only',
      found: [
        { kind: 'question', id: 'kafka-operations-001' },
        { kind: 'question', id: 'networking-api-002' },
        { kind: 'question', id: 'kafka-operations-005' },
        { kind: 'primer', id: 'kafka/ecosystem-operations' },
        { kind: 'design', id: 'design-event-driven-ecommerce' },
      ],
      note: 'Recorded in Part 7B: compatibility modes and upgrade order appear in a closed Avro question, the Kafka primer and a design injection; semantic breaks, replay procedure and raw CDC coupling were not taught.',
    },
    concepts: ['schema-evolution'],
  },
  {
    id: 'replication',
    title: 'Replication',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'kafka-replication-004' },
        { kind: 'question', id: 'kafka-replication-006' },
        { kind: 'question', id: 'databases-ops-002' },
        { kind: 'question', id: 'distsys-consistency-004' },
        { kind: 'question', id: 'distsys-consensus-001' },
        { kind: 'primer', id: 'distributed-systems/consistency-models' },
        { kind: 'flashcard', id: 'concept-redis-async-replication' },
        { kind: 'flashcard', id: 'concept-kafka-high-watermark' },
      ],
      note: 'Leader-follower, asynchronous lag and quorums are covered across Kafka, PostgreSQL and Redis.',
    },
    concepts: ['replication'],
  },
  {
    id: 'partitioning',
    title: 'Partitioning',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'distsys-scaling-004' },
        { kind: 'question', id: 'distsys-scaling-001' },
        { kind: 'question', id: 'sysdesign-scaling-005' },
        { kind: 'question', id: 'databases-ops-004' },
        { kind: 'question', id: 'kafka-producers-005' },
        { kind: 'question', id: 'distsys-scaling-006' },
        { kind: 'primer', id: 'distributed-systems/scaling-topology' },
        { kind: 'flashcard', id: 'concept-sysdesign-partition-key' },
        { kind: 'flashcard', id: 'concept-databases-partitioning-vs-sharding' },
      ],
      note: 'Hash partitioning, consistent hashing, shard keys and Kafka partitions are covered.',
    },
    concepts: ['hash-partitioning'],
  },
  {
    id: 'consistency',
    title: 'Consistency',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'distsys-consistency-004' },
        { kind: 'question', id: 'distsys-consistency-002' },
        { kind: 'question', id: 'distsys-consistency-005' },
        { kind: 'question', id: 'distsys-consistency-006' },
        { kind: 'question', id: 'sysdesign-modeling-008' },
        { kind: 'primer', id: 'distributed-systems/consistency-models' },
        { kind: 'flashcard', id: 'concept-distsys-cap-scope' },
      ],
      note: 'Eventual consistency, session guarantees, read-your-writes and CAP/PACELC are covered.',
    },
    concepts: ['consistency-models'],
  },
  {
    id: 'availability',
    title: 'Availability',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'sysdesign-estimation-004' },
        { kind: 'question', id: 'infra-delivery-004' },
        { kind: 'question', id: 'sre-targets-001' },
        { kind: 'question', id: 'distsys-consistency-005' },
        { kind: 'primer', id: 'sre/reliability-targets' },
        { kind: 'flashcard', id: 'concept-sre-sli-slo-sla' },
      ],
      note: 'Availability targets, error budgets and zone failure are covered; the availability definition and redundancy math appear mainly in advanced items.',
    },
    concepts: ['availability-redundancy'],
  },
  {
    id: 'basic-coordination',
    title: 'Basic coordination',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'distsys-consensus-004' },
        { kind: 'question', id: 'distsys-consensus-001' },
        { kind: 'question', id: 'redis-locks-001' },
        { kind: 'question', id: 'distsys-consensus-005' },
        { kind: 'primer', id: 'distributed-systems/consensus-coordination' },
        { kind: 'flashcard', id: 'concept-distsys-raft-terms' },
        { kind: 'flashcard', id: 'concept-redis-safe-lock-release' },
      ],
      note: 'Quorums, logical clocks, locks and leases are covered; leader election is only at advanced level.',
    },
    concepts: ['coordination-basics'],
  },
])
