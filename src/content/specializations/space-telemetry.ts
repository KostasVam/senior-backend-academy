import { defineSpecialization } from '@/domain/content/specialization'

export default defineSpecialization({
  id: 'space-telemetry',
  kind: 'track',
  title: 'Space and telemetry software engineering',
  summary:
    'Backend processing of telemetry streams: validating events at the edge, ingesting them through a log, ordering and lateness, idempotent storage, backpressure and the observability that tells a quiet source from a stuck consumer.',
  audience:
    'Backend engineers who want to work on ground-side or industrial telemetry data pipelines (backend only), and Python engineers moving from request handling to streaming. Assumes basic Python and SQL.',
  foundations: ['python-built-in-types', 'python-exceptions-and-context-managers', 'sql-dml-basics', 'transaction-acid'],
  objectives: [
    'Define a versioned event contract and validate every message at the boundary, recording what was refused and why.',
    'Explain how partitions and keys decide ordering, and choose a key for a telemetry stream.',
    'Store at-least-once deliveries exactly once with an idempotency key, and explain when offsets may be committed.',
    'Distinguish event time from ingestion and processing time, and handle late and missing readings deliberately.',
    'Recognize backpressure and consumer lag, and explain partition skew with queueing arithmetic.',
    'Reason about which metrics would let an operator tell a quiet source from a stuck pipeline.',
  ],
  stages: [
    {
      id: 'contract',
      title: 'Event contracts and validation',
      summary:
        'A telemetry event is a contract between independent producers and consumers. Validate at the edge, version the schema, and keep evolving it without breaking older readers.',
      concepts: ['json-and-serialization', 'request-validation', 'api-contracts-and-errors', 'python-type-hints', 'deterministic-tests'],
      steps: [
        { kind: 'lesson', ref: 'web-api-design-essentials', why: 'Contracts, compatibility and error responses: the same rules apply to an event schema.' },
        { kind: 'lesson', ref: 'python-classes-modules-and-tooling', why: 'Dataclasses and type hints for a typed event model in Python.' },
        { kind: 'question', ref: 'kafka-operations-001', why: 'Which schema changes a backward-compatibility check accepts: schema evolution in a log.' },
      ],
      practice: ['python/object-model', 'kafka/ecosystem-operations'],
    },
    {
      id: 'ingestion',
      title: 'Ingestion through a log',
      summary:
        'An append-only log decouples producers from consumers. Partitions and keys decide ordering and parallelism; consumer groups and committed offsets decide what is processed after a restart.',
      concepts: ['append-only-log', 'kafka-partitions-ordering', 'consumer-groups-offsets', 'message-queue'],
      steps: [
        { kind: 'lesson', ref: 'messaging-and-kafka', why: 'Logs, partitions, keys, offsets and consumer groups in one place.' },
        { kind: 'comparison', ref: 'log-vs-queue', why: 'When a log and when a queue: retention, replay and fan-out.' },
        { kind: 'visualizer', ref: 'kafka-consumer-groups', why: 'Watch partitions move between consumers during a rebalance.' },
        { kind: 'project', ref: 'satellite-telemetry/pipeline', why: 'After the earlier stages of this project (contract and store): Publish and consume real records with a key of your choice.' },
      ],
      practice: ['kafka/producers', 'kafka/consumers'],
    },
    {
      id: 'exactly-once-effects',
      title: 'Duplicates, ordering and late data',
      summary:
        'Delivery is at least once, so storage must be idempotent. Readings arrive late, duplicated and out of order; event time, not arrival time, decides what they mean. Event time and lateness have no dedicated lesson; they are practised in satellite-telemetry/store and design-vessel-tracking.',
      concepts: ['delivery-guarantees', 'idempotency'],
      steps: [
        { kind: 'visualizer', ref: 'kafka-delivery-semantics', why: 'Where a crash between processing and committing leads to loss or duplication.' },
        { kind: 'comparison', ref: 'delivery-guarantees-compared', why: 'At most once, at least once and effectively once, side by side.' },
        { kind: 'exercise', ref: 'exercise-py-in-order-delivery', why: 'Deliver events once and in order per key, by hand.' },
        { kind: 'project', ref: 'satellite-telemetry/store', why: 'After the earlier stages of this project (contract): Store each reading once, flag late ones and record the gaps.' },
      ],
      practice: ['kafka/delivery-semantics'],
    },
    {
      id: 'flow-control',
      title: 'Backpressure, lag and partition skew',
      summary:
        'A consumer slower than its producers builds lag; one busy key can make one partition the bottleneck. Queueing arithmetic predicts both before a load test confirms them.',
      concepts: ['latency-throughput', 'hot-partitions', 'retries-backoff', 'timeouts'],
      steps: [
        { kind: 'lesson', ref: 'distributed-hot-partitions', why: 'Why one key or one partition limits the whole group.' },
        { kind: 'incident', ref: 'incident-kafka-rebalance-loop', why: 'Slow per-record processing exceeds max.poll.interval.ms, so the group rebalances repeatedly while lag grows.' },
        { kind: 'project', ref: 'satellite-telemetry/failures', why: 'A database outage: retries, lag and recovery measured.' },
        { kind: 'project', ref: 'satellite-telemetry/load', why: 'Lag with one consumer, three consumers and a constant key.' },
      ],
      practice: ['kafka/consumers', 'distributed-systems/resilience'],
    },
    {
      id: 'operations',
      title: 'Observability and operations',
      summary:
        'Logs that identify the message they concern, and the questions an operator asks during an outage. Metrics have no teaching item here: they come from the sre/observability practice questions and the satellite-telemetry review stage.',
      concepts: ['application-logging'],
      steps: [
        { kind: 'lesson', ref: 'web-state-configuration-and-logging', why: 'Logging practice and configuration for a long-running service.' },
        { kind: 'design', ref: 'design-vessel-tracking', why: 'Position reports from ships: the same ingestion problems in another domain.' },
      ],
      practice: ['sre/observability'],
    },
  ],
  advanced: ['replication', 'hash-partitioning', 'python-concurrency-models'],
  projects: [
    { ref: 'satellite-telemetry', why: 'The capstone: contract, generator, ingest, consumer and storage, with failure and load experiments.' },
    { ref: 'event-pipeline/consumer', why: 'An idempotent consumer in Java, for comparison with the Python pipeline.' },
  ],
  capstone: { project: 'satellite-telemetry', why: 'Builds every stage of this track in one pipeline and measures lag and recovery on real Kafka and PostgreSQL.' },
  goalId: 'space-telemetry',
  boundaries: [
    'This track covers backend telemetry processing on the ground. It does not cover embedded flight software, spacecraft control, mission operations or real space protocols such as CCSDS packet standards.',
    'It does not teach formal aerospace standards or safety processes, and completing it is not an aerospace qualification.',
    'The project uses synthetic events; alert thresholds are not anomaly detection.',
  ],
  review: {
    status: 'reviewed',
    method: 'reasoning',
    on: '2026-12-11',
    by: 'second-model',
    checks: ['claims', 'references'],
    limitations:
      'Two second models checked every reference, why, summary, objective and boundary against the items; a further model agent applied their findings, checked by the validator (references, assessability, goal scope, project-stage order) without a re-review. No human review.',
    fingerprint: '04b3814967cc540e',
  },
})
