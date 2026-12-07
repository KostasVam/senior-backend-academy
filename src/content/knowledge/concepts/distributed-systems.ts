/** Concept registry: distributed-systems. See src/domain/content/knowledge.ts. */
import { defineKnowledge } from '@/content/define'

export default defineKnowledge([
  {
    id: 'hash-partitioning',
    title: 'Hash-based partitioning (modulo vs consistent hashing, rebalancing)',
    aliases: [
      'sharding by hash',
      'hash mod N',
      'consistent hashing',
      'virtual nodes',
      'rendezvous hashing',
      'shard key',
    ],
    domain: 'distributed-systems',
    summary:
      'Hash partitioning assigns each key to a partition or node by hashing the key. hash(key) mod N spreads keys evenly but remaps most of them when N changes; consistent hashing with virtual nodes remaps only a small fraction. Hashing spreads distinct keys, not the load of one hot key.',
    modules: [
      {
        module: 'distributed-systems',
        subtopic: 'scaling-topology',
      },
      {
        module: 'system-design',
        subtopic: 'data-api-modeling',
      },
      {
        module: 'system-design',
        subtopic: 'scaling-tradeoffs',
      },
      {
        module: 'kafka',
        subtopic: 'producers',
      },
      {
        module: 'kafka',
        subtopic: 'ecosystem-operations',
      },
    ],
    objectives: [
      {
        id: 'hp-ring',
        level: 1,
        text: 'Describe hash partitioning and consistent hashing, including where the keys of a removed node go on a ring with one position per node versus virtual nodes.',
        relevance: 'essential',
      },
      {
        id: 'hp-remap',
        level: 2,
        text: 'Predict the share of keys that change owner when the node or partition count changes, under hash mod N and under consistent hashing.',
        relevance: 'essential',
      },
      {
        id: 'hp-skew',
        level: 3,
        text: 'Evaluate a shard or partition key for hot spots and skew, and compute the load on the busiest partition when one key dominates.',
        relevance: 'essential',
      },
      {
        id: 'hp-ordering-rebalance',
        level: 4,
        text: 'Reason about adding partitions or resharding with per-key ordering, hot keys and consumer or cache state in play, for example on a keyed Kafka topic.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['hash-function'],
    related: ['hash-table', 'kafka-partitions-ordering'],
    resources: [
      {
        kind: 'primer',
        id: 'distributed-systems/scaling-topology',
      },
      {
        kind: 'flashcard',
        id: 'concept-sysdesign-partition-key',
      },
      {
        kind: 'flashcard',
        id: 'concept-kafka-partition-count-and-keys',
      },
      {
        kind: 'flashcard',
        id: 'concept-databases-partitioning-vs-sharding',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'distsys-scaling-004',
        objective: 'hp-ring',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'distsys-scaling-001',
        objective: 'hp-remap',
        dimensions: ['mechanism', 'application'],
      },
      {
        kind: 'question',
        id: 'sysdesign-scaling-005',
        objective: 'hp-remap',
        dimensions: ['mechanism', 'application'],
      },
      {
        kind: 'question',
        id: 'kafka-producers-004',
        objective: 'hp-remap',
        dimensions: ['mechanism'],
      },
      {
        kind: 'question',
        id: 'sysdesign-modeling-001',
        objective: 'hp-skew',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'distsys-scaling-006',
        objective: 'hp-skew',
        dimensions: ['recall', 'communication'],
      },
      {
        kind: 'question',
        id: 'kafka-operations-002',
        objective: 'hp-ordering-rebalance',
        dimensions: ['recall', 'communication'],
      },
    ],
    readings: [
      {
        title: "Dynamo: Amazon's Highly Available Key-value Store (DeCandia et al.)",
        kind: 'paper',
        locator: 'SOSP 2007, section 4.2 Partitioning',
      },
      {
        title: 'Designing Data-Intensive Applications (Kleppmann)',
        kind: 'book',
        locator: 'Chapter 6, Partitioning by Hash of Key; Rebalancing Partitions',
      },
    ],
    review: {
      status: 'draft',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims'],
      limitations:
        'Reviewed by a second model, which found nothing wrong but fetched no source: the Dynamo paper and DDIA locators are unchecked. Stays draft until checked against a source.',
    },
  },
  {
    id: 'reconciliation',
    title: 'Reconciliation between ledgers and external systems',
    aliases: ['bank reconciliation', 'breaks', 'control totals', 'statement matching', 'settlement reconciliation'],
    domain: 'distributed-systems',
    summary:
      'Reconciliation compares an internal record, such as a ledger, with an independent external one, such as a bank statement, to find items that are missing, duplicated, mismatched in amount or different in timing. It is a detective control: every difference is explained or stays an open break.',
    modules: [
      {
        module: 'financial',
        subtopic: 'ledger-integrity',
      },
      {
        module: 'system-design',
        subtopic: 'full-designs',
      },
    ],
    objectives: [
      {
        id: 'rec-classify',
        level: 2,
        text: 'Classify reconciliation breaks such as timing difference, cut-off, duplicate posting and amount mismatch, and name the usual action for each.',
        relevance: 'expected',
      },
      {
        id: 'rec-match',
        level: 2,
        text: 'Write a full outer join on a reference that returns missing and mismatched records between a ledger and a bank statement.',
        relevance: 'expected',
      },
      {
        id: 'rec-controls',
        level: 3,
        text: 'Use control totals, cut-over rules and sign-off to prove completeness and accuracy of a migration or a daily reconciliation.',
        relevance: 'advanced',
      },
      {
        id: 'rec-design',
        level: 4,
        text: 'Design a reconciliation platform: ingestion from several sources, matching rules, break workflow, idempotent reruns and audit trail.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['financial-invariants', 'idempotency'],
    resources: [
      {
        kind: 'primer',
        id: 'financial/ledger-integrity',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'financial-ledger-001',
        objective: 'rec-classify',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'exercise',
        id: 'exercise-sql-reconciliation',
        objective: 'rec-match',
        dimensions: ['application'],
      },
      {
        kind: 'question',
        id: 'financial-ledger-002',
        objective: 'rec-controls',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'design',
        id: 'design-financial-reconciliation',
        objective: 'rec-design',
        dimensions: ['recall', 'communication'],
      },
    ],
    readings: [
      {
        title: 'Designing Data-Intensive Applications (Martin Kleppmann)',
        kind: 'book',
        locator: 'Chapter 12, Aiming for Correctness: Trust, but Verify',
      },
    ],
    review: {
      status: 'draft',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims'],
      limitations:
        'Reviewed by a second model; an off-topic reading was removed. The detective-control framing and break classification have no primary source checked. Stays draft.',
    },
  },
  {
    id: 'timeouts',
    title: 'Timeouts and deadline budgets',
    aliases: ['connect timeout', 'read timeout', 'deadline propagation', 'request deadline', 'time budget'],
    domain: 'distributed-systems',
    summary:
      'A timeout bounds how long a caller waits for an operation; clients expose separate connect, read, write and pool-acquisition timeouts. A deadline is an absolute time budget for a whole request, propagated so downstream work stops once the caller has given up.',
    modules: [
      {
        module: 'networking-api',
        subtopic: 'transport-protocols',
      },
      {
        module: 'distributed-systems',
        subtopic: 'resilience',
      },
      {
        module: 'concurrency',
        subtopic: 'executors-async',
      },
      {
        module: 'spring-hibernate',
        subtopic: 'web-cloud',
      },
    ],
    objectives: [
      {
        id: 'timeout-kinds',
        level: 1,
        text: 'Distinguish connect, read, write, pool-acquisition and overall request timeouts, and explain why an unbounded wait is a defect.',
        relevance: 'essential',
      },
      {
        id: 'timeout-config',
        level: 2,
        text: 'Set connect, read and acquisition timeouts and an overall deadline in client code, and match each setting to the failure it bounds.',
        relevance: 'essential',
      },
      {
        id: 'timeout-budget',
        level: 3,
        text: 'Allocate and propagate deadline budgets across a call chain so downstream work stops when the caller gives up, and judge timeout values against latency percentiles.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['tcp-connection'],
    related: ['retries-backoff', 'server-thread-pool', 'db-connection-pool'],
    resources: [
      {
        kind: 'primer',
        id: 'distributed-systems/resilience',
      },
      {
        kind: 'flashcard',
        id: 'concept-distsys-deadline-propagation',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'distsys-resilience-009',
        objective: 'timeout-kinds',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'networking-transport-007',
        objective: 'timeout-config',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'networking-transport-008',
        objective: 'timeout-config',
        dimensions: ['troubleshooting'],
      },
      {
        kind: 'question',
        id: 'concurrency-executors-006',
        objective: 'timeout-config',
        dimensions: ['application'],
      },
      {
        kind: 'question',
        id: 'spring-web-040',
        objective: 'timeout-config',
        dimensions: ['troubleshooting'],
      },
      {
        kind: 'question',
        id: 'distsys-resilience-003',
        objective: 'timeout-budget',
        dimensions: ['recognition', 'troubleshooting', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'distsys-resilience-007',
        objective: 'timeout-budget',
        dimensions: ['application', 'mechanism'],
      },
    ],
    readings: [
      {
        title: 'Site Reliability Engineering, chapter 22: Addressing Cascading Failures',
        url: 'https://sre.google/sre-book/addressing-cascading-failures/',
        kind: 'book',
      },
      {
        title: 'gRPC documentation: Deadlines',
        url: 'https://grpc.io/docs/guides/deadlines/',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: separate connect, read, write and pool-acquisition timeouts (client-library specific).',
      fingerprint: '0cb15d5555abab83',
    },
  },
  {
    id: 'retries-backoff',
    title: 'Retries with backoff and jitter',
    aliases: ['exponential backoff', 'jitter', 'retry storm', 'retry budget', 'retry amplification'],
    domain: 'distributed-systems',
    summary:
      'A retry repeats a failed operation, which is safe only when the failure is transient and the operation is idempotent. Exponential backoff with jitter spreads attempts in time; limits and budgets prevent retries from multiplying load on a struggling dependency (a retry storm).',
    modules: [
      {
        module: 'distributed-systems',
        subtopic: 'resilience',
      },
      {
        module: 'python',
        subtopic: 'functions-protocols',
      },
      {
        module: 'design-patterns',
        subtopic: 'creational-structural',
      },
      {
        module: 'rabbitmq',
        subtopic: 'reliability',
      },
    ],
    objectives: [
      {
        id: 'retry-fundamentals',
        level: 1,
        text: 'Define transient versus permanent failures, exponential backoff, jitter and retry limits, and state why retries require idempotent operations.',
        relevance: 'essential',
      },
      {
        id: 'retry-implement',
        level: 2,
        text: 'Implement bounded retries with exponential backoff and jitter that retry only transient errors and respect an overall deadline.',
        relevance: 'essential',
      },
      {
        id: 'retry-storms',
        level: 3,
        text: 'Evaluate retry amplification across tiers and design retry budgets, circuit breakers and load shedding that prevent retry storms.',
        relevance: 'advanced',
      },
      {
        id: 'retry-messaging',
        level: 4,
        text: 'Design delayed, bounded retry paths for asynchronous consumers (retry queues or topics, dead-letter destinations) that neither block the queue nor duplicate work.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['timeouts', 'idempotency'],
    related: ['delivery-guarantees', 'http-semantics'],
    resources: [
      {
        kind: 'primer',
        id: 'distributed-systems/resilience',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'distsys-resilience-010',
        objective: 'retry-fundamentals',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'distsys-resilience-005',
        objective: 'retry-implement',
        dimensions: ['application'],
      },
      {
        kind: 'exercise',
        id: 'exercise-py-retry-backoff',
        objective: 'retry-implement',
        dimensions: ['application'],
      },
      {
        kind: 'question',
        id: 'spring-web-040',
        objective: 'retry-implement',
        dimensions: ['troubleshooting'],
      },
      {
        kind: 'question',
        id: 'distsys-resilience-002',
        objective: 'retry-storms',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'incident',
        id: 'incident-retry-storm-cascade',
        objective: 'retry-storms',
        dimensions: ['recognition', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'patterns-creational-010',
        objective: 'retry-storms',
        dimensions: ['recall', 'communication'],
      },
      {
        kind: 'question',
        id: 'rabbitmq-reliability-002',
        objective: 'retry-messaging',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'kafka-delivery-003',
        objective: 'retry-messaging',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'rabbitmq-reliability-007',
        objective: 'retry-messaging',
        dimensions: ['recall', 'communication'],
      },
    ],
    readings: [
      {
        title: "AWS Builders' Library: Timeouts, retries, and backoff with jitter",
        url: 'https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/',
        kind: 'article',
      },
      {
        title: 'Site Reliability Engineering, chapter 21: Handling Overload',
        url: 'https://sre.google/sre-book/handling-overload/',
        kind: 'book',
        locator: 'Deciding to Retry',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: retry topics and dead-letter destinations for asynchronous consumers.',
      fingerprint: 'b6d3a3e6da908727',
    },
  },
  {
    id: 'message-queue',
    title: 'Message queues',
    aliases: [
      'point-to-point messaging',
      'work queue',
      'competing consumers',
      'message broker',
      'acknowledgement',
      'RabbitMQ',
    ],
    domain: 'distributed-systems',
    summary:
      'A message queue is a broker-held buffer in which each message is delivered to one consumer and removed after acknowledgement. Unacknowledged messages are redelivered; several consumers on one queue compete for messages, which scales work but weakens ordering.',
    modules: [
      {
        module: 'rabbitmq',
        subtopic: 'messaging-models',
      },
      {
        module: 'rabbitmq',
        subtopic: 'reliability',
      },
    ],
    objectives: [
      {
        id: 'queue-model',
        level: 1,
        text: 'Describe point-to-point queues: producers, a broker-held queue, consumers, and removal of a message once it is acknowledged.',
        relevance: 'essential',
      },
      {
        id: 'queue-ack-redelivery',
        level: 2,
        text: 'Explain acknowledgements, requeue, redelivery and prefetch, and what is lost or duplicated if a consumer acknowledges early or dies unacknowledged.',
        relevance: 'essential',
      },
      {
        id: 'queue-competing-consumers',
        level: 3,
        text: 'Evaluate competing consumers for scaling and ordering, estimate backlog drain time, and choose between a queue and a log.',
        relevance: 'expected',
      },
    ],
    related: ['delivery-guarantees', 'consumer-groups-offsets'],
    alternatives: ['append-only-log'],
    resources: [
      {
        kind: 'primer',
        id: 'rabbitmq/messaging-models',
      },
      {
        kind: 'primer',
        id: 'rabbitmq/reliability',
      },
      {
        kind: 'flashcard',
        id: 'concept-rabbitmq-queue-versus-log',
      },
      {
        kind: 'flashcard',
        id: 'concept-rabbitmq-prefetch-window',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'rabbitmq-models-004',
        objective: 'queue-model',
        dimensions: ['recognition'],
      },
      {
        kind: 'question',
        id: 'rabbitmq-reliability-001',
        objective: 'queue-ack-redelivery',
        dimensions: ['troubleshooting', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'rabbitmq-reliability-006',
        objective: 'queue-ack-redelivery',
        dimensions: ['troubleshooting', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'rabbitmq-models-005',
        objective: 'queue-competing-consumers',
        dimensions: ['application'],
      },
      {
        kind: 'question',
        id: 'rabbitmq-models-001',
        objective: 'queue-competing-consumers',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'rabbitmq-models-002',
        objective: 'queue-competing-consumers',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'rabbitmq-models-003',
        objective: 'queue-competing-consumers',
        dimensions: ['recall', 'communication'],
      },
    ],
    readings: [
      {
        title: 'RabbitMQ documentation: Consumer Acknowledgements and Publisher Confirms',
        url: 'https://www.rabbitmq.com/docs/confirms',
        kind: 'official',
      },
      {
        title: 'Designing Data-Intensive Applications (Kleppmann)',
        kind: 'book',
        locator: 'Chapter 11, Messaging systems: message brokers compared with partitioned logs',
      },
    ],
    versions: [
      {
        tech: 'RabbitMQ',
        range: '3.x and 4.x',
        note: 'Queue semantics described apply to classic and quorum queues.',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: ordering under competing consumers and backlog estimation (DDIA not fetched).',
      fingerprint: '017308ce33213da9',
    },
  },
  {
    id: 'append-only-log',
    title: 'Append-only logs and offsets',
    aliases: ['commit log', 'event log', 'log segments', 'log compaction', 'offset'],
    domain: 'distributed-systems',
    summary:
      'An append-only log stores immutable records in order and addresses each by an offset. Readers keep their own position, so records can be re-read; retention deletes whole segments by age or size, while compaction keeps the latest record per key.',
    modules: [
      {
        module: 'kafka',
        subtopic: 'architecture-replication',
      },
      {
        module: 'kafka',
        subtopic: 'ecosystem-operations',
      },
      {
        module: 'rabbitmq',
        subtopic: 'messaging-models',
      },
    ],
    objectives: [
      {
        id: 'log-model',
        level: 1,
        text: 'Describe an append-only log: immutable records appended at the end, addressed by offset, with each reader tracking its own position.',
        relevance: 'essential',
      },
      {
        id: 'log-retention-compaction',
        level: 2,
        text: 'Explain retention by segment and compaction by key, and predict which records a reader sees after each.',
        relevance: 'expected',
      },
      {
        id: 'log-vs-queue',
        level: 3,
        text: 'Choose between a log and a queue for replay, several independent readers and per-message acknowledgement.',
        relevance: 'expected',
      },
      {
        id: 'log-replication-internals',
        level: 4,
        text: 'Reason about log end offset, high watermark and leader-epoch truncation when a replicated log changes leader.',
        relevance: 'specialist',
      },
    ],
    related: ['kafka-partitions-ordering', 'consumer-groups-offsets'],
    alternatives: ['message-queue'],
    resources: [
      {
        kind: 'primer',
        id: 'kafka/architecture-replication',
      },
      {
        kind: 'primer',
        id: 'kafka/ecosystem-operations',
      },
      {
        kind: 'flashcard',
        id: 'concept-rabbitmq-queue-versus-log',
      },
      {
        kind: 'flashcard',
        id: 'concept-kafka-high-watermark',
      },
      {
        kind: 'flashcard',
        id: 'concept-kafka-leader-epoch',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'kafka-replication-009',
        objective: 'log-model',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'kafka-operations-004',
        objective: 'log-retention-compaction',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'kafka-operations-003',
        objective: 'log-retention-compaction',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'rabbitmq-models-002',
        objective: 'log-vs-queue',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'rabbitmq-models-003',
        objective: 'log-vs-queue',
        dimensions: ['recall', 'communication'],
      },
      {
        kind: 'question',
        id: 'kafka-replication-002',
        objective: 'log-replication-internals',
        dimensions: ['recognition', 'mechanism'],
      },
    ],
    readings: [
      {
        title: 'Apache Kafka documentation: Design, Log Compaction',
        url: 'https://kafka.apache.org/documentation/#compaction',
        kind: 'official',
      },
      {
        title: 'Kafka: The Definitive Guide, 2nd edition (Shapira, Palino, Sivaram, Petty)',
        kind: 'book',
        locator: 'Chapter 6, Kafka Internals: Physical Storage (Segments)',
      },
    ],
    versions: [
      {
        tech: 'Apache Kafka',
        range: '0.10.1+',
        note: 'Time-based retention and rolling use record timestamps.',
      },
      {
        tech: 'Apache Kafka',
        range: '0.11+',
        note: 'Leader-epoch based truncation (KIP-101).',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: the high watermark and leader-epoch truncation objective.',
      fingerprint: 'c7d2f8ce986cb639',
    },
  },
  {
    id: 'kafka-partitions-ordering',
    title: 'Kafka partitions, keys and ordering',
    aliases: ['partition key', 'per-key ordering', 'custom partitioner', 'hot partition', 'partition count'],
    domain: 'distributed-systems',
    summary:
      'A Kafka topic is split into partitions, each an ordered log. The default partitioner maps a record key to a partition by hash, so records with one key stay in order; there is no ordering across partitions, and adding partitions changes the key-to-partition mapping.',
    modules: [
      {
        module: 'kafka',
        subtopic: 'producers',
      },
      {
        module: 'kafka',
        subtopic: 'ecosystem-operations',
      },
    ],
    objectives: [
      {
        id: 'kafka-ordering-scope',
        level: 1,
        text: 'State that Kafka orders records only within a partition and that records with the same key go to the same partition.',
        relevance: 'essential',
      },
      {
        id: 'kafka-key-mapping',
        level: 2,
        text: 'Predict the partition for a key and how changing the partition count or the partitioner alters the mapping and per-key order.',
        relevance: 'expected',
      },
      {
        id: 'kafka-skew-tradeoffs',
        level: 3,
        text: 'Evaluate key choice, hot partitions and partition-count changes: ordering versus parallelism, re-keying and replay.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['append-only-log', 'hash-partitioning'],
    related: ['consumer-groups-offsets'],
    resources: [
      {
        kind: 'primer',
        id: 'kafka/producers',
      },
      {
        kind: 'flashcard',
        id: 'concept-kafka-partition-count-and-keys',
      },
      {
        kind: 'flashcard',
        id: 'concept-sysdesign-partition-key',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'kafka-producers-005',
        objective: 'kafka-ordering-scope',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'kafka-producers-004',
        objective: 'kafka-key-mapping',
        dimensions: ['mechanism'],
      },
      {
        kind: 'question',
        id: 'kafka-operations-002',
        objective: 'kafka-skew-tradeoffs',
        dimensions: ['recall', 'communication'],
      },
    ],
    readings: [
      {
        title: 'Apache Kafka documentation: Introduction, Main concepts and terminology',
        url: 'https://kafka.apache.org/documentation/#introduction',
        kind: 'official',
      },
      {
        title: 'Kafka: The Definitive Guide, 2nd edition (Shapira, Palino, Sivaram, Petty)',
        kind: 'book',
        locator: 'Chapter 3, Kafka Producers: Partitions',
      },
    ],
    versions: [
      {
        tech: 'Apache Kafka',
        range: 'all versions',
        note: 'Partitions can be added to a topic but never removed; existing records are not moved.',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: the murmur2 default partitioner and that adding partitions changes the key mapping.',
      fingerprint: '0828b97c44e3d80c',
    },
  },
  {
    id: 'consumer-groups-offsets',
    title: 'Consumer groups, offset commits and rebalancing',
    aliases: [
      'consumer lag',
      'committed offset',
      'auto.offset.reset',
      'rebalance',
      'cooperative rebalancing',
      'static membership',
    ],
    domain: 'distributed-systems',
    summary:
      'Consumers in a Kafka group divide the partitions of a topic, each partition having one owner in the group at a time. The committed offset records the next record to read; after a rebalance a new owner resumes from it, so commit timing decides duplicates or loss.',
    modules: [
      {
        module: 'kafka',
        subtopic: 'consumers',
      },
    ],
    objectives: [
      {
        id: 'cg-assignment',
        level: 1,
        text: 'Explain that each partition is owned by one group member at a time, that parallelism is capped by partition count, and what consumer lag measures.',
        relevance: 'essential',
      },
      {
        id: 'cg-offset-commit',
        level: 2,
        text: 'Commit the offset of the next record to read after processing, and explain auto.offset.reset, synchronous versus asynchronous commits and the duplicates each order permits.',
        relevance: 'essential',
      },
      {
        id: 'cg-rebalance',
        level: 3,
        text: 'Explain rebalance triggers and protocols (eager, cooperative, static membership) and diagnose rebalance loops from heartbeat and poll timeouts.',
        relevance: 'expected',
      },
      {
        id: 'cg-safe-processing',
        level: 4,
        text: 'Review consumer code for rebalance and shutdown safety: commit only processed offsets, handle revocation and wakeup, and tolerate redelivery.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['kafka-partitions-ordering'],
    related: ['delivery-guarantees'],
    resources: [
      {
        kind: 'primer',
        id: 'kafka/consumers',
      },
      {
        kind: 'flashcard',
        id: 'concept-kafka-committed-offset',
      },
      {
        kind: 'flashcard',
        id: 'concept-kafka-two-liveness-checks',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'kafka-consumers-004',
        objective: 'cg-assignment',
        dimensions: ['recognition', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'kafka-consumers-005',
        objective: 'cg-offset-commit',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'kafka-consumers-001',
        objective: 'cg-offset-commit',
        dimensions: ['application'],
      },
      {
        kind: 'question',
        id: 'kafka-consumers-006',
        objective: 'cg-offset-commit',
        dimensions: ['troubleshooting', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'testing-async-001',
        objective: 'cg-offset-commit',
        dimensions: ['mechanism', 'troubleshooting', 'transfer'],
      },
      {
        kind: 'question',
        id: 'kafka-consumers-002',
        objective: 'cg-rebalance',
        dimensions: ['recognition'],
      },
      {
        kind: 'question',
        id: 'kafka-consumers-007',
        objective: 'cg-rebalance',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'incident',
        id: 'incident-kafka-rebalance-loop',
        objective: 'cg-rebalance',
        dimensions: ['recognition', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'kafka-consumers-040',
        objective: 'cg-safe-processing',
        dimensions: ['troubleshooting'],
      },
    ],
    readings: [
      {
        title: 'Apache Kafka documentation: Consumer configs (auto.offset.reset)',
        url: 'https://kafka.apache.org/documentation/#consumerconfigs',
        kind: 'official',
      },
      {
        title: 'Apache Kafka documentation: Consumer Rebalance Protocol',
        url: 'https://kafka.apache.org/documentation/#consumer_rebalance_protocol',
        kind: 'official',
      },
    ],
    versions: [
      {
        tech: 'Apache Kafka',
        range: '2.3+',
        note: 'Static membership (KIP-345), introduced for the classic protocol.',
      },
      {
        tech: 'Apache Kafka',
        range: '2.4+',
        note: 'Incremental cooperative rebalancing for consumers (KIP-429); a classic-protocol feature.',
      },
      {
        tech: 'Apache Kafka',
        range: '4.0+',
        note: 'KIP-848 consumer group protocol is generally available; clients opt in with group.protocol=consumer.',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: that the committed offset is the next record to read; eager, cooperative and static rebalancing beyond the configuration page.',
      fingerprint: 'cf7d1ab71ce86c3d',
    },
  },
  {
    id: 'delivery-guarantees',
    title: 'Delivery guarantees',
    aliases: ['at-most-once', 'at-least-once', 'exactly-once', 'exactly-once semantics', 'EOS', 'effectively-once'],
    domain: 'distributed-systems',
    summary:
      'At-most-once delivery may lose messages but never duplicates; at-least-once never loses but may duplicate; exactly-once is not achievable for delivery alone, so systems combine at-least-once with idempotent or transactional processing. The order of acknowledgement and processing decides which applies.',
    modules: [
      {
        module: 'kafka',
        subtopic: 'delivery-semantics',
      },
      {
        module: 'rabbitmq',
        subtopic: 'reliability',
      },
      {
        module: 'distributed-systems',
        subtopic: 'transactions-messaging',
      },
    ],
    objectives: [
      {
        id: 'dg-definitions',
        level: 1,
        text: 'Define at-most-once, at-least-once and exactly-once delivery and state which failure, loss or duplication, each tolerates.',
        relevance: 'essential',
      },
      {
        id: 'dg-ack-order',
        level: 2,
        text: 'Choose when to acknowledge, commit or confirm relative to processing to obtain a given guarantee, in consumer and producer code.',
        relevance: 'essential',
      },
      {
        id: 'dg-exactly-once-effect',
        level: 3,
        text: 'Evaluate exactly-once claims: at-least-once delivery plus idempotent processing or atomic commit, and where external side effects break the guarantee.',
        relevance: 'essential',
      },
      {
        id: 'dg-kafka-eos',
        level: 4,
        text: 'Explain the Kafka idempotent producer, transactions, read_committed isolation and zombie fencing, and what they do not cover.',
        relevance: 'specialist',
      },
    ],
    prerequisites: ['consumer-groups-offsets', 'message-queue'],
    related: ['idempotency', 'transactional-outbox', 'retries-backoff'],
    resources: [
      {
        kind: 'primer',
        id: 'kafka/delivery-semantics',
      },
      {
        kind: 'primer',
        id: 'distributed-systems/transactions-messaging',
      },
      {
        kind: 'flashcard',
        id: 'concept-distsys-exactly-once',
      },
      {
        kind: 'flashcard',
        id: 'concept-kafka-transaction-scope',
      },
      {
        kind: 'flashcard',
        id: 'concept-kafka-idempotent-producer-scope',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'kafka-delivery-004',
        objective: 'dg-definitions',
        dimensions: ['recognition'],
      },
      {
        kind: 'question',
        id: 'rabbitmq-reliability-004',
        objective: 'dg-ack-order',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'kafka-producers-006',
        objective: 'dg-ack-order',
        dimensions: ['application'],
      },
      {
        kind: 'question',
        id: 'kafka-consumers-001',
        objective: 'dg-ack-order',
        dimensions: ['application'],
      },
      {
        kind: 'question',
        id: 'kafka-delivery-006',
        objective: 'dg-exactly-once-effect',
        dimensions: ['troubleshooting', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'kafka-delivery-005',
        objective: 'dg-exactly-once-effect',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'kafka-delivery-001',
        objective: 'dg-exactly-once-effect',
        dimensions: ['recall', 'communication'],
      },
      {
        kind: 'incident',
        id: 'incident-kafka-duplicate-processing',
        objective: 'dg-exactly-once-effect',
        dimensions: ['recognition', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'rabbitmq-models-006',
        objective: 'dg-exactly-once-effect',
        dimensions: ['recall', 'communication'],
      },
      {
        kind: 'question',
        id: 'rabbitmq-reliability-003',
        objective: 'dg-exactly-once-effect',
        dimensions: ['recall', 'communication', 'application'],
      },
      {
        kind: 'question',
        id: 'networking-api-007',
        objective: 'dg-exactly-once-effect',
        dimensions: ['recall', 'communication', 'transfer'],
      },
      {
        kind: 'question',
        id: 'kafka-producers-003',
        objective: 'dg-kafka-eos',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'kafka-delivery-002',
        objective: 'dg-kafka-eos',
        dimensions: ['recognition', 'troubleshooting', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'kafka-delivery-007',
        objective: 'dg-kafka-eos',
        dimensions: ['recognition', 'mechanism'],
      },
    ],
    readings: [
      {
        title: 'Apache Kafka documentation: Message delivery semantics',
        url: 'https://kafka.apache.org/documentation/#semantics',
        kind: 'official',
      },
      {
        title: 'KIP-447: Producer scalability for exactly once semantics',
        url: 'https://cwiki.apache.org/confluence/display/KAFKA/KIP-447%3A+Producer+scalability+for+exactly+once+semantics',
        kind: 'spec',
      },
    ],
    versions: [
      {
        tech: 'Apache Kafka',
        range: '0.11+',
        note: 'Transactions (KIP-98).',
      },
      {
        tech: 'Apache Kafka clients',
        range: '3.0+',
        note: 'enable.idempotence=true and acks=all are the defaults.',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: "exactly-once is not achievable for delivery alone" is a simplified model, not Kafka text.',
      fingerprint: 'e4c60a1b75b8cdeb',
    },
  },
  {
    id: 'idempotency',
    title: 'Idempotency',
    aliases: ['idempotent operations', 'idempotency key', 'deduplication', 'idempotent consumer', 'inbox pattern'],
    domain: 'distributed-systems',
    summary:
      'An operation is idempotent if performing it several times has the same effect as performing it once. Non-idempotent operations are made safe to retry with an idempotency key or a deduplication record, written atomically with the effect and guarded by a unique constraint.',
    modules: [
      {
        module: 'distributed-systems',
        subtopic: 'transactions-messaging',
      },
      {
        module: 'networking-api',
        subtopic: 'http-semantics',
      },
      {
        module: 'redis-caching',
        subtopic: 'locks-limits-idempotency',
      },
      {
        module: 'financial',
        subtopic: 'ledger-integrity',
      },
    ],
    objectives: [
      {
        id: 'idem-definition',
        level: 1,
        text: 'Define idempotent and safe operations, identify naturally idempotent HTTP methods and operations, and explain why retries need idempotency.',
        relevance: 'essential',
      },
      {
        id: 'idem-key-dedup',
        level: 2,
        text: 'Implement idempotency keys and consumer deduplication with a unique constraint, stored response and request fingerprint, and choose a sound deduplication identifier.',
        relevance: 'essential',
      },
      {
        id: 'idem-concurrency',
        level: 3,
        text: "Diagnose races and gaps in deduplication: concurrent same-key requests, check-then-act, dedup records outside the effect's transaction, and key expiry.",
        relevance: 'essential',
      },
      {
        id: 'idem-system-design',
        level: 4,
        text: 'Design an idempotency mechanism across HTTP and messaging boundaries, covering scope, storage, replay semantics, expiry and failure modes.',
        relevance: 'advanced',
      },
    ],
    related: ['delivery-guarantees', 'http-semantics', 'retries-backoff', 'transactional-outbox'],
    resources: [
      {
        kind: 'primer',
        id: 'distributed-systems/transactions-messaging',
      },
      {
        kind: 'primer',
        id: 'redis-caching/locks-limits-idempotency',
      },
      {
        kind: 'flashcard',
        id: 'concept-financial-idempotency-key',
      },
      {
        kind: 'flashcard',
        id: 'concept-distsys-exactly-once',
      },
      {
        kind: 'flashcard',
        id: 'concept-kafka-idempotent-producer-scope',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'networking-http-002',
        objective: 'idem-definition',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'distsys-txmsg-006',
        objective: 'idem-definition',
        dimensions: ['recognition'],
      },
      {
        kind: 'question',
        id: 'arch-styles-008',
        objective: 'idem-key-dedup',
        dimensions: ['mechanism'],
      },
      {
        kind: 'question',
        id: 'distsys-txmsg-008',
        objective: 'idem-key-dedup',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'distsys-txmsg-007',
        objective: 'idem-key-dedup',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'exercise',
        id: 'exercise-py-in-order-delivery',
        objective: 'idem-key-dedup',
        dimensions: ['application'],
      },
      {
        kind: 'question',
        id: 'distsys-txmsg-003',
        objective: 'idem-concurrency',
        dimensions: ['recognition', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'redis-locks-005',
        objective: 'idem-concurrency',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'networking-http-003',
        objective: 'idem-concurrency',
        dimensions: ['recall', 'communication'],
      },
      {
        kind: 'question',
        id: 'rabbitmq-models-006',
        objective: 'idem-concurrency',
        dimensions: ['recall', 'communication'],
      },
      {
        kind: 'question',
        id: 'patterns-applied-010',
        objective: 'idem-system-design',
        dimensions: ['recall', 'communication', 'application'],
      },
      {
        kind: 'design',
        id: 'design-idempotency-service',
        objective: 'idem-system-design',
        dimensions: ['recall', 'communication'],
      },
      {
        kind: 'question',
        id: 'financial-ledger-003',
        objective: 'idem-system-design',
        dimensions: ['recall', 'communication'],
      },
      {
        kind: 'question',
        id: 'algorithms-patterns-003',
        objective: 'idem-system-design',
        dimensions: ['recall', 'communication'],
      },
    ],
    readings: [
      {
        title: 'RFC 9110: HTTP Semantics, Idempotent Methods',
        url: 'https://www.rfc-editor.org/rfc/rfc9110',
        kind: 'spec',
        locator: 'Section 9.2.2',
      },
      {
        title: "AWS Builders' Library: Making retries safe with idempotent APIs",
        url: 'https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/',
        kind: 'article',
      },
    ],
    versions: [
      {
        tech: 'IETF draft-ietf-httpapi-idempotency-key-header',
        range: 'Internet-Draft, not yet an RFC',
        note: 'Status codes 400, 409 and 422 for the header are taken from the draft.',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: unique-constraint and key-expiry guidance (design guidance).',
      fingerprint: '6b1dd5388cda0847',
    },
  },
  {
    id: 'transactional-outbox',
    title: 'Transactional outbox',
    aliases: ['outbox pattern', 'dual write problem', 'CDC outbox', 'Debezium outbox', 'polling publisher'],
    domain: 'distributed-systems',
    summary:
      'The outbox pattern avoids the dual write of database and broker: the event is inserted into an outbox table in the same transaction as the business change, and a relay (a poller or change data capture) publishes it afterwards. Publication is at-least-once, so consumers must be idempotent.',
    modules: [
      {
        module: 'distributed-systems',
        subtopic: 'transactions-messaging',
      },
      {
        module: 'kafka',
        subtopic: 'ecosystem-operations',
      },
    ],
    objectives: [
      {
        id: 'outbox-problem',
        level: 1,
        text: 'Explain the dual-write problem: a database commit and a broker publish cannot be made atomic, so a crash between them loses or invents events.',
        relevance: 'essential',
      },
      {
        id: 'outbox-mechanism',
        level: 2,
        text: 'Describe the outbox: write the event row in the business transaction, relay it afterwards, accept at-least-once publication and make consumers idempotent.',
        relevance: 'essential',
      },
      {
        id: 'outbox-operations',
        level: 3,
        text: 'Compare polling relays with change data capture, and diagnose ordering, stalls, backlog growth and cleanup of an outbox.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['transaction-acid', 'delivery-guarantees', 'idempotency'],
    related: ['message-queue'],
    resources: [
      {
        kind: 'primer',
        id: 'distributed-systems/transactions-messaging',
      },
      {
        kind: 'flashcard',
        id: 'concept-distsys-outbox',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'arch-tactical-005',
        objective: 'outbox-problem',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'distsys-txmsg-006',
        objective: 'outbox-problem',
        dimensions: ['recognition'],
      },
      {
        kind: 'question',
        id: 'distsys-txmsg-002',
        objective: 'outbox-mechanism',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'kafka-operations-005',
        objective: 'outbox-mechanism',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'distsys-txmsg-005',
        objective: 'outbox-operations',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'arch-styles-007',
        objective: 'outbox-operations',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'incident',
        id: 'incident-outbox-publishing-stall',
        objective: 'outbox-operations',
        dimensions: ['recognition', 'troubleshooting'],
      },
    ],
    readings: [
      {
        title: 'Microservices.io: Pattern: Transactional outbox',
        url: 'https://microservices.io/patterns/data/transactional-outbox.html',
        kind: 'article',
      },
      {
        title: 'Debezium documentation: Outbox Event Router',
        url: 'https://debezium.io/documentation/reference/stable/transformations/outbox-event-router.html',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: outbox cleanup.',
      fingerprint: 'b13ad16e6bb6a006',
    },
  },
])
