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
        id: 'sysdesign-scaling-012',
        objective: 'hp-skew',
        dimensions: [
          'application',
          'communication',
        ],
      },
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
      {
        kind: 'incident',
        id: 'incident-kafka-hot-partition',
        objective: 'hp-ordering-rebalance',
        dimensions: ['application'],
      },
    ],
    readings: [
      {
        title: "Dynamo: Amazon's Highly Available Key-value Store (DeCandia et al.)",
        url: 'https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf',
        kind: 'paper',
        locator:
          'SOSP 2007, section 4.2 Partitioning Algorithm (ring, virtual nodes) and section 6.2 (load distribution)',
      },
      {
        title: 'Apache Cassandra documentation: Dynamo (consistent hashing, token ring, vnodes)',
        url: 'https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html',
        kind: 'official',
      },
      {
        title: 'Redis Cluster specification: key distribution model (16384 hash slots, CRC16, hash tags)',
        url: 'https://redis.io/docs/latest/operate/oss_and_stack/reference/cluster-spec/',
        kind: 'spec',
      },
      {
        title: 'Apache Kafka documentation: design, the producer and load balancing (partition by key)',
        url: 'https://kafka.apache.org/42/design/design/',
        kind: 'official',
      },
      {
        title: 'Apache Kafka documentation: basic operations, modifying topics (adding partitions)',
        url: 'https://kafka.apache.org/42/operations/basic-kafka-operations/',
        kind: 'official',
      },
      {
        title: 'Designing Data-Intensive Applications (Kleppmann)',
        kind: 'book',
        locator: 'Chapter 6, Partitioning by Hash of Key; Rebalancing Partitions',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: 'fa097a18c06ea39f',
      limitations:
        "Reviewed earlier (2026-12-07); that review's scope still applies. Part 7A added assessment sysdesign-scaling-012 (hp-skew); an independent model checked that each linked item genuinely assesses the objective at the stated dimensions. No human review.",
    },
  },
  {
    id: 'hot-partitions',
    title: 'Hot partitions and key skew',
    aliases: ['hot key', 'hot shard', 'data skew', 'partition skew', 'key salting'],
    domain: 'distributed-systems',
    summary:
      'A hot partition is a partition that receives far more traffic than the others because a few keys dominate the key distribution. Its single owner (one consumer, one leader, one node) saturates while the rest sit idle, and adding consumers or partitions does not split one key. Remedies are key redesign, salting or isolation, each with a cost in ordering or read complexity.',
    modules: [
      { module: 'kafka', subtopic: 'consumers' },
      { module: 'kafka', subtopic: 'ecosystem-operations' },
      { module: 'distributed-systems', subtopic: 'scaling-topology' },
      { module: 'system-design', subtopic: 'data-api-modeling' },
    ],
    objectives: [
      {
        id: 'hot-skew',
        level: 2,
        text: 'Explain how a skewed key distribution (a few dominant keys or tenants) overloads one partition while average utilisation looks healthy, and compute the load on the busiest partition.',
        relevance: 'essential',
      },
      {
        id: 'hot-limits',
        level: 2,
        text: 'Explain why the single owner of a partition (one consumer in a group, one leader) caps its throughput, so that extra consumers beyond the partition count do not add parallelism and do not fix a hot partition.',
        relevance: 'essential',
      },
      {
        id: 'hot-diagnose',
        level: 3,
        text: 'Diagnose a hot partition from per-partition input rate, consumed rate and lag, and tell it apart from a uniform capacity shortage and from a stuck record.',
        relevance: 'expected',
      },
      {
        id: 'hot-mitigate',
        level: 4,
        text: 'Evaluate remedies for a hot key: repartitioning, key redesign, salting with bounded buckets and dedicated isolation, including their cost in per-key ordering, read fan-out and migration risk.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['hash-partitioning', 'kafka-partitions-ordering', 'consumer-groups-offsets'],
    related: ['replication', 'latency-throughput', 'hash-table'],
    resources: [
      { kind: 'primer', id: 'distributed-systems/scaling-topology' },
      { kind: 'primer', id: 'kafka/consumers' },
      { kind: 'flashcard', id: 'concept-sysdesign-partition-key' },
      { kind: 'flashcard', id: 'concept-kafka-partition-count-and-keys' },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'sysdesign-scaling-012',
        objective: 'hot-mitigate',
        dimensions: [
          'transfer',
        ],
      },
      {
        kind: 'design',
        id: 'design-rate-limiter',
        objective: 'hot-skew',
        dimensions: ['application', 'transfer'],
      },
      {
        kind: 'question',
        id: 'sysdesign-modeling-001',
        objective: 'hot-skew',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'kafka-consumers-004',
        objective: 'hot-limits',
        dimensions: ['mechanism', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'kafka-consumers-008',
        objective: 'hot-diagnose',
        dimensions: ['troubleshooting', 'application'],
      },
      {
        kind: 'incident',
        id: 'incident-kafka-hot-partition',
        objective: 'hot-diagnose',
        dimensions: ['recognition', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'kafka-operations-002',
        objective: 'hot-mitigate',
        dimensions: ['mechanism', 'application', 'communication'],
      },
      {
        kind: 'question',
        id: 'distsys-scaling-006',
        objective: 'hot-mitigate',
        dimensions: ['application', 'transfer', 'communication'],
      },
    ],
    readings: [
      {
        title: 'Apache Kafka documentation: basic operations, modifying topics (adding partitions)',
        url: 'https://kafka.apache.org/42/operations/basic-kafka-operations/',
        kind: 'official',
      },
      {
        title:
          'Apache Kafka documentation: design (producer partitioning by key; one consumer per partition in a group)',
        url: 'https://kafka.apache.org/42/design/design/',
        kind: 'official',
      },
      {
        title: 'Amazon DynamoDB Developer Guide: best practices for designing and using partition keys',
        url: 'https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-partition-key-design.html',
        kind: 'official',
      },
      {
        title: 'Amazon DynamoDB Developer Guide: using write sharding to distribute workloads evenly',
        url: 'https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-partition-key-sharding.html',
        kind: 'official',
      },
      {
        title: 'Designing Data-Intensive Applications (Kleppmann)',
        kind: 'book',
        locator: 'Chapter 6, Partitioning: Skewed Workloads and Relieving Hot Spots',
      },
    ],
    versions: [
      {
        tech: 'Apache Kafka',
        range: 'all versions',
        note: 'Partitions can be added to a topic but not reduced. Existing data is not redistributed, and the hash(key) mod partition count mapping of keys can change for new records.',
      },
      {
        tech: 'Apache Kafka',
        range: '4.2+',
        note: 'Share groups (KIP-932) were a preview in 4.1 and announced as production-ready in 4.2. They are a separate group type in which several consumers can read the same partition. This concept describes ordinary consumer groups.',
      },
      {
        tech: 'Amazon DynamoDB',
        range: 'current documentation',
        note: 'Each partition is designed for at most 3,000 read units and 1,000 write units per second; write sharding adds a random or calculated suffix to the partition key and requires queries over all suffixes.',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: 'ed248226f7b96ddb',
      limitations:
        "Reviewed earlier (2026-12-08); that review's scope still applies. Part 7A added assessment sysdesign-scaling-012 (hot-mitigate); an independent model checked that each linked item genuinely assesses the objective at the stated dimensions. No human review.",
    },
  },
  {
    id: 'reconciliation',
    title: 'Reconciliation between ledgers and external systems',
    aliases: ['bank reconciliation', 'breaks', 'control totals', 'statement matching', 'settlement reconciliation'],
    domain: 'distributed-systems',
    summary:
      'Reconciliation compares an internal record, such as a ledger, with an independent external one, such as a bank statement, to find items that are missing, duplicated, mismatched in amount or different in timing. In payments, for example, a provider payout is matched with the settled transactions it contains, and payouts the merchant triggers itself must be reconciled by the merchant.',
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
        title: 'Stripe documentation: payout reconciliation (matching a payout to the transactions it settles)',
        url: 'https://docs.stripe.com/payouts/reconciliation',
        kind: 'official',
      },
      {
        title:
          'Stripe documentation: payout reconciliation report (payout timing, itemized report, instant and manual payouts)',
        url: 'https://docs.stripe.com/reports/payout-reconciliation',
        kind: 'official',
      },
      {
        title: 'Wikipedia: Bank reconciliation (reasons for differences, resolution, internal control)',
        url: 'https://en.wikipedia.org/wiki/Bank_reconciliation',
        kind: 'article',
      },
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
        'Stays draft. Stripe payout reconciliation (re-fetched) supports matching a payout to its transactions and self-reconciling manual payouts; Adyen pages thin; PCAOB 403. No authoritative source for break classes and actions, full outer join matching, control totals, cut-over sign-off or platform design.',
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
        kind: 'design',
        id: 'design-fraud-detection',
        objective: 'timeout-budget',
        dimensions: ['application', 'transfer', 'troubleshooting'],
      },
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
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '627ff2453fff7dc1',
      limitations:
        "Reviewed earlier (2026-12-07); that review's scope still applies. Part 7A added design assessment links only; an independent model checked that each linked design's scored criteria assess the objective. No human review.",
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
    id: 'circuit-breakers',
    title: 'Circuit breakers',
    aliases: [
      'circuit breaker',
      'fail fast',
      'closed open half-open',
      'Resilience4j circuit breaker',
      'Hystrix-style breaker',
    ],
    domain: 'distributed-systems',
    summary:
      'A circuit breaker watches the outcomes of calls to one dependency and, once failures or slow calls pass a threshold, rejects calls immediately instead of making them. It then lets a few trial calls through (half-open) to detect recovery, so a failing dependency stops consuming caller resources.',
    modules: [
      { module: 'distributed-systems', subtopic: 'resilience' },
      { module: 'concurrency', subtopic: 'executors-async' },
      { module: 'spring-hibernate', subtopic: 'web-cloud' },
      { module: 'rabbitmq', subtopic: 'reliability' },
    ],
    objectives: [
      {
        id: 'cb-states',
        level: 2,
        text: 'Trace a breaker through its closed, open and half-open states for a sequence of calls, and explain why half-open admits only a few probes.',
        relevance: 'essential',
      },
      {
        id: 'cb-config',
        level: 3,
        text: 'Choose and critique breaker settings (failure-rate and slow-call thresholds, count-based or time-based window, minimum number of calls, wait in open state, which errors count) and explain why no universal values exist.',
        relevance: 'expected',
      },
      {
        id: 'cb-composition',
        level: 3,
        text: 'Compose a breaker with timeouts, retries and bulkheads in a sound order, and explain why a breaker without a timeout never sees a call that hangs.',
        relevance: 'expected',
      },
      {
        id: 'cb-scope',
        level: 3,
        text: 'Decide when a breaker is the right tool compared with retries, rate limiters, bulkheads and timeouts, scope one breaker per dependency, and apply the idea outside synchronous calls.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['timeouts', 'retries-backoff'],
    related: ['cascading-failure', 'server-thread-pool', 'latency-throughput'],
    resources: [
      { kind: 'primer', id: 'distributed-systems/resilience' },
      { kind: 'incident', id: 'incident-retry-storm-cascade' },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'distsys-resilience-006',
        objective: 'cb-states',
        dimensions: ['mechanism', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'distsys-resilience-014',
        objective: 'cb-config',
        dimensions: ['application', 'troubleshooting'],
      },
      { kind: 'question', id: 'spring-web-003', objective: 'cb-composition', dimensions: ['recognition', 'mechanism'] },
      {
        kind: 'question',
        id: 'patterns-creational-010',
        objective: 'cb-composition',
        dimensions: ['application', 'communication'],
      },
      {
        kind: 'question',
        id: 'distsys-resilience-001',
        objective: 'cb-scope',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'rabbitmq-reliability-007',
        objective: 'cb-scope',
        dimensions: ['transfer', 'communication'],
      },
    ],
    readings: [
      {
        title: 'Martin Fowler: CircuitBreaker',
        url: 'https://martinfowler.com/bliki/CircuitBreaker.html',
        kind: 'article',
      },
      {
        title: 'Resilience4j documentation: CircuitBreaker',
        url: 'https://resilience4j.readme.io/docs/circuitbreaker',
        kind: 'official',
      },
    ],
    versions: [
      {
        tech: 'Resilience4j',
        range: 'defaults as listed in its CircuitBreaker documentation (the page names no version)',
        note: 'Defaults listed there: sliding window COUNT_BASED of 100 calls, failureRateThreshold 50, slowCallRateThreshold 100, slowCallDurationThreshold 60 s, minimumNumberOfCalls 100, waitDurationInOpenState 60 s, permittedNumberOfCallsInHalfOpenState 10. Other libraries differ.',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-08',
      by: 'second-model',
      checks: ['claims', 'references', 'versions'],
      fingerprint: 'cd00376ad438629f',
      limitations:
        'Second-model docs review; no human expert review. Remapping of distsys-resilience-014 to cb-config and spring-web-003 to cb-composition reviewed. Resilience4j defaults checked against its documentation page only; other libraries and versions not checked.',
    },
  },
  {
    id: 'cascading-failure',
    title: 'Cascading failures and overload',
    aliases: [
      'cascading failure',
      'retry storm',
      'metastable failure',
      'overload',
      'load shedding',
      'backpressure',
      'bulkhead',
    ],
    domain: 'distributed-systems',
    summary:
      'A cascading failure is a failure that grows through positive feedback: one component slowing or failing raises the load or resource use of others until they fail too. Typical drivers are resource exhaustion, retry amplification, growing queues and recovery surges; bounded queues, shedding, backpressure and bulkheads break the loop.',
    modules: [
      { module: 'distributed-systems', subtopic: 'resilience' },
      { module: 'concurrency', subtopic: 'executors-async' },
      { module: 'spring-hibernate', subtopic: 'web-cloud' },
      { module: 'system-design', subtopic: 'requirements-estimation' },
    ],
    objectives: [
      {
        id: 'cf-resources',
        level: 2,
        text: "Explain how a slow or failed dependency exhausts threads, connections or memory in its callers, and size the effect with Little's law (concurrency = arrival rate x time in system).",
        relevance: 'essential',
      },
      {
        id: 'cf-amplification',
        level: 3,
        text: 'Calculate retry amplification across tiers and identify the feedback loops, including work for callers that have already given up, that keep a system overloaded after the trigger has passed.',
        relevance: 'essential',
      },
      {
        id: 'cf-load-control',
        level: 3,
        text: 'Choose bounded queues, load shedding, backpressure and bulkheads for a given overload, and explain why adding retries or capacity can make some incidents worse.',
        relevance: 'advanced',
      },
      {
        id: 'cf-recovery',
        level: 4,
        text: 'Plan recovery from a cascade: break the feedback loop first, ramp traffic back in steps, and account for thundering herds, cold caches and metastable states.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['retries-backoff', 'server-thread-pool', 'latency-throughput'],
    related: ['circuit-breakers', 'timeouts', 'db-connection-pool', 'sync-async-communication'],
    resources: [
      { kind: 'primer', id: 'distributed-systems/resilience' },
      { kind: 'incident', id: 'incident-retry-storm-cascade' },
    ],
    assessments: [
      {
        kind: 'design',
        id: 'design-ticket-booking',
        objective: 'cf-load-control',
        dimensions: ['application', 'transfer', 'troubleshooting'],
      },
      {
        kind: 'design',
        id: 'design-notification-platform',
        objective: 'cf-load-control',
        dimensions: ['application', 'transfer', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'distsys-resilience-007',
        objective: 'cf-resources',
        dimensions: ['application', 'mechanism'],
      },
      { kind: 'question', id: 'sysdesign-estimation-006', objective: 'cf-resources', dimensions: ['application'] },
      {
        kind: 'question',
        id: 'kafka-producers-007',
        objective: 'cf-resources',
        dimensions: ['recognition', 'troubleshooting'],
      },
      {
        kind: 'incident',
        id: 'incident-hikari-pool-exhaustion',
        objective: 'cf-resources',
        dimensions: ['troubleshooting'],
      },
      {
        kind: 'question',
        id: 'distsys-resilience-002',
        objective: 'cf-amplification',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'distsys-resilience-003',
        objective: 'cf-amplification',
        dimensions: ['mechanism', 'troubleshooting'],
      },
      { kind: 'question', id: 'distsys-resilience-001', objective: 'cf-load-control', dimensions: ['recognition'] },
      {
        kind: 'question',
        id: 'concurrency-executors-002',
        objective: 'cf-load-control',
        dimensions: ['application', 'communication'],
      },
      {
        kind: 'question',
        id: 'distsys-resilience-008',
        objective: 'cf-load-control',
        dimensions: ['application', 'transfer', 'communication'],
      },
      {
        kind: 'incident',
        id: 'incident-retry-storm-cascade',
        objective: 'cf-recovery',
        dimensions: ['recognition', 'troubleshooting'],
      },
    ],
    readings: [
      {
        title: 'Site Reliability Engineering, chapter 22: Addressing Cascading Failures',
        url: 'https://sre.google/sre-book/addressing-cascading-failures/',
        kind: 'book',
        locator: 'Queue Management; Load Shedding and Graceful Degradation; Retries; Slow Startup and Cold Caching',
      },
      {
        title: 'Site Reliability Engineering, chapter 21: Handling Overload',
        url: 'https://sre.google/sre-book/handling-overload/',
        kind: 'book',
      },
      {
        title: "AWS Builders' Library: Using load shedding to avoid overload",
        url: 'https://aws.amazon.com/builders-library/using-load-shedding-to-avoid-overload/',
        kind: 'article',
      },
      {
        title: 'Metastable Failures in Distributed Systems (Bronson, Aghayev, Charapko, Zhu; HotOS 2021)',
        url: 'https://sigops.org/s/conferences/hotos/2021/papers/hotos21-s11-bronson.pdf',
        kind: 'paper',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '85f69ea60fbe5669',
      limitations:
        "Reviewed earlier (2026-12-08); that review's scope still applies. Part 7A added design assessment links only; an independent model checked that each linked design's scored criteria assess the objective. No human review.",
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
        kind: 'design',
        id: 'design-vessel-tracking',
        objective: 'kafka-skew-tradeoffs',
        dimensions: ['application', 'transfer'],
      },
      {
        kind: 'design',
        id: 'design-event-driven-ecommerce',
        objective: 'kafka-skew-tradeoffs',
        dimensions: ['application', 'transfer'],
      },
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
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '627d478fdd058696',
      limitations:
        "Reviewed earlier (2026-12-07); that review's scope still applies. Part 7A added design assessment links only; an independent model checked that each linked design's scored criteria assess the objective. No human review.",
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
        kind: 'design',
        id: 'design-notification-platform',
        objective: 'cg-rebalance',
        dimensions: ['troubleshooting'],
      },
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
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: 'cff6843be3a175b4',
      limitations:
        "Reviewed earlier (2026-12-07); that review's scope still applies. Part 7A added design assessment links only; an independent model checked that each linked design's scored criteria assess the objective. No human review.",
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
        kind: 'design',
        id: 'design-vessel-tracking',
        objective: 'dg-exactly-once-effect',
        dimensions: ['application', 'troubleshooting'],
      },
      {
        kind: 'design',
        id: 'design-payment-processing',
        objective: 'dg-exactly-once-effect',
        dimensions: ['application', 'transfer'],
      },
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
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: 'e15ba55186b5edfe',
      limitations:
        "Reviewed earlier (2026-12-07); that review's scope still applies. Part 7A added design assessment links only; an independent model checked that each linked design's scored criteria assess the objective. No human review.",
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
        id: 'networking-api-011',
        objective: 'idem-key-dedup',
        dimensions: ['application'],
      },
      {
        kind: 'design',
        id: 'design-double-entry-ledger',
        objective: 'idem-concurrency',
        dimensions: ['application', 'transfer', 'troubleshooting'],
      },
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
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '383fc7c0f3ec01a4',
      limitations:
        "Reviewed earlier (2026-12-07); that review's scope still applies. Part 7A added a design-double-entry-ledger link (idem-concurrency) and assessment networking-api-011 (idem-key-dedup); an independent model checked that each linked item genuinely assesses the objective at the stated dimensions. No human review.",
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
        kind: 'design',
        id: 'design-order-management',
        objective: 'outbox-operations',
        dimensions: ['application'],
      },
      {
        kind: 'design',
        id: 'design-payment-processing',
        objective: 'outbox-mechanism',
        dimensions: ['application', 'communication'],
      },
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
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '8bdc0c15ab23c267',
      limitations:
        "Reviewed earlier (2026-12-07); that review's scope still applies. Part 7A added design assessment links only; an independent model checked that each linked design's scored criteria assess the objective. No human review.",
    },
  },
  {
    id: 'schema-evolution',
    title: 'Schema evolution of events: compatibility, meaning and replay',
    aliases: [
      'schema compatibility',
      'backward compatibility',
      'forward compatibility',
      'schema registry',
      'Avro schema resolution',
      'event replay',
      'change data capture',
      'CDC',
    ],
    domain: 'distributed-systems',
    summary:
      'Events outlive the code that wrote them: a log is read by consumers deployed at other times and replayed years later. Schema evolution keeps old and new readers able to decode old and new events, and keeps the meaning of each field stable, which no schema check can verify.',
    modules: [{ module: 'kafka', subtopic: 'ecosystem-operations' }],
    objectives: [
      {
        id: 'se-compat-modes',
        level: 2,
        text: 'Classify a schema change as backward, forward or fully compatible from the reader and writer rules, and derive the producer and consumer rollout order it requires.',
        relevance: 'expected',
      },
      {
        id: 'se-semantic',
        level: 3,
        text: 'Distinguish compatibility of the representation from compatibility of the meaning, and detect a change that still deserializes but breaks business correctness, such as a unit change.',
        relevance: 'advanced',
      },
      {
        id: 'se-replay',
        level: 3,
        text: 'Plan a replay of historical events through a new reader: offset reset or re-read, retention limits, idempotent consumers, suppressed side effects and downstream throttling.',
        relevance: 'advanced',
      },
      {
        id: 'se-cdc',
        level: 3,
        text: 'Explain what raw table change data capture couples consumers to, and when to publish a contract event through an outbox instead.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['consumer-groups-offsets', 'json-and-serialization'],
    related: ['transactional-outbox', 'idempotency', 'append-only-log'],
    resources: [{ kind: 'primer', id: 'kafka/ecosystem-operations' }],
    assessments: [
      {
        kind: 'design',
        id: 'design-event-driven-ecommerce',
        objective: 'se-replay',
        dimensions: ['application', 'transfer'],
      },
      {
        kind: 'question',
        id: 'kafka-operations-001',
        objective: 'se-compat-modes',
        dimensions: ['mechanism', 'application'],
      },
      {
        kind: 'question',
        id: 'kafka-operations-009',
        objective: 'se-semantic',
        dimensions: ['troubleshooting', 'communication', 'application'],
      },
      {
        kind: 'incident',
        id: 'incident-event-schema-semantic-break',
        objective: 'se-semantic',
        dimensions: ['recognition', 'troubleshooting'],
      },
      { kind: 'question', id: 'kafka-operations-005', objective: 'se-cdc', dimensions: ['recognition'] },
    ],
    readings: [
      {
        title: 'Apache Avro 1.12.0 Specification: Schema Resolution',
        url: 'https://avro.apache.org/docs/1.12.0/specification/#schema-resolution',
        kind: 'spec',
      },
      {
        title: 'Confluent documentation: Schema Evolution and Compatibility for Schema Registry',
        url: 'https://docs.confluent.io/platform/current/schema-registry/fundamentals/schema-evolution.html',
        kind: 'official',
      },
      {
        title: 'Apache Kafka 4.2 documentation: Basic Kafka Operations (managing consumer groups)',
        url: 'https://kafka.apache.org/42/operations/basic-kafka-operations/',
        kind: 'official',
      },
      {
        title: 'Designing Data-Intensive Applications (Martin Kleppmann)',
        kind: 'book',
        locator: 'Chapter 4, Encoding and Evolution',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '7b3d95d5ad3a7028',
      limitations:
        "Reviewed earlier (2026-12-12); that review's scope still applies. Part 7A added design assessment links only; an independent model checked that each linked design's scored criteria assess the objective. No human review.",
    },
  },
  {
    id: 'distributed-system-model',
    title: 'Distributed systems: networks, partial failure and unknown outcomes',
    aliases: [
      'partial failure',
      'unreliable network',
      'fallacies of distributed computing',
      'unknown outcome',
      'failure containment',
      'graceful degradation',
    ],
    domain: 'distributed-systems',
    summary:
      'A distributed system is processes on different machines that cooperate only by messages over a network that can lose, delay, duplicate or reorder them. Parts can fail while others run, and a caller cannot tell a lost request, a slow server and a lost reply apart, so the outcome of a call can be unknown.',
    modules: [
      {
        module: 'distributed-systems',
        subtopic: 'resilience',
      },
    ],
    objectives: [
      {
        id: 'dsm-premise',
        level: 1,
        text: 'Explain why a caller cannot distinguish a lost request, a slow server and a lost reply, and what that implies for timeouts, retries and idempotency.',
        relevance: 'essential',
      },
      {
        id: 'dsm-partial',
        level: 2,
        text: 'Give examples of partial failure, such as a slow dependency, a down replica or an isolated zone, and match each to the mechanism that contains it: timeout, retry with backoff, circuit breaker, bulkhead or load shedding.',
        relevance: 'essential',
      },
      {
        id: 'dsm-degrade',
        level: 3,
        text: 'Decide per dependency whether to fail open, fail closed or degrade gracefully, and state the risk of each choice.',
        relevance: 'expected',
      },
    ],
    prerequisites: [],
    related: ['timeouts', 'retries-backoff', 'idempotency'],
    resources: [
      {
        kind: 'primer',
        id: 'distributed-systems/resilience',
      },
    ],
    assessments: [
      {
        kind: 'design',
        id: 'design-ticket-booking',
        objective: 'dsm-degrade',
        dimensions: ['application', 'transfer', 'troubleshooting'],
      },
      {
        kind: 'design',
        id: 'design-fraud-detection',
        objective: 'dsm-degrade',
        dimensions: ['application', 'transfer', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'distsys-resilience-012',
        objective: 'dsm-premise',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'distsys-resilience-001',
        objective: 'dsm-partial',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'distsys-resilience-004',
        objective: 'dsm-degrade',
        dimensions: ['application', 'communication'],
      },
    ],
    readings: [
      {
        title: 'Wikipedia: Fallacies of distributed computing',
        url: 'https://en.wikipedia.org/wiki/Fallacies_of_distributed_computing',
        kind: 'article',
      },
      {
        title: 'Designing Data-Intensive Applications (Kleppmann)',
        kind: 'book',
        locator: 'Chapter 8, The Trouble with Distributed Systems',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '4a70d64fbf675266',
      limitations:
        "Reviewed earlier (2026-12-07); that review's scope still applies. Part 7A added design assessment links only; an independent model checked that each linked design's scored criteria assess the objective. No human review.",
    },
  },
  {
    id: 'sync-async-communication',
    title: 'Synchronous and asynchronous communication',
    aliases: [
      'request-response',
      'asynchronous messaging',
      'polling',
      'webhook',
      'fire and forget',
      'temporal coupling',
    ],
    domain: 'distributed-systems',
    summary:
      "In synchronous communication the caller waits for the answer, so both sides must be up and the caller inherits the callee's latency and failures. In asynchronous communication the caller hands off work through a message, a queue or a status resource and continues, trading simplicity for decoupling in time and extra states to handle.",
    modules: [
      {
        module: 'distributed-systems',
        subtopic: 'transactions-messaging',
      },
      {
        module: 'networking-api',
        subtopic: 'api-styles-evolution',
      },
    ],
    objectives: [
      {
        id: 'sac-patterns',
        level: 1,
        text: 'Distinguish synchronous request-response from asynchronous messaging, and choose an interaction pattern (request-response, streaming, webhook, queue) for an integration need.',
        relevance: 'essential',
      },
      {
        id: 'sac-async-contract',
        level: 2,
        text: 'Describe the contract of a long-running operation exposed asynchronously: an accepted response, a status resource, polling or a callback, and an idempotency key.',
        relevance: 'expected',
      },
      {
        id: 'sac-queue-choice',
        level: 2,
        text: 'Judge when a message broker decouples producer and consumer better than a direct call, and whether a queue or a log fits a workload.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['distributed-system-model'],
    related: ['message-queue', 'delivery-guarantees', 'idempotency'],
    resources: [],
    assessments: [
      {
        kind: 'question',
        id: 'networking-api-004',
        objective: 'sac-patterns',
        dimensions: ['recognition'],
      },
      {
        kind: 'question',
        id: 'sysdesign-modeling-002',
        objective: 'sac-async-contract',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'rabbitmq-models-002',
        objective: 'sac-queue-choice',
        dimensions: ['recognition', 'application'],
      },
    ],
    readings: [
      {
        title: 'Designing Data-Intensive Applications (Kleppmann)',
        kind: 'book',
        locator: 'Chapter 4, Modes of Dataflow; Chapter 11, Messaging Systems',
      },
      {
        title: 'RFC 9110: HTTP Semantics, section 15.3.3 202 Accepted',
        url: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.3.3',
        kind: 'spec',
      },
      {
        title: 'Apache Kafka documentation: Design, the producer and the consumer (push versus pull)',
        url: 'https://kafka.apache.org/42/design/design/',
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
        'RFC 9110 section 15.3.3 fetched (202 means accepted but not completed, response should describe status and point to a status monitor). Queue versus log rests on the reviewed messaging items. Webhook and polling patterns, Kafka push versus pull and the DDIA chapters were not checked.',
      fingerprint: '0cf85f3c33e09bf9',
    },
  },
  {
    id: 'latency-throughput',
    title: 'Latency, throughput and queueing',
    aliases: ['latency', 'throughput', 'percentile', 'p99', 'tail latency', "Little's law", 'utilisation', 'batching'],
    domain: 'distributed-systems',
    summary:
      'Latency is how long one request takes and throughput is how many complete per unit of time. Adding capacity raises throughput but not the time of a request that does not wait. Queues grow as utilisation nears capacity, latency is reported as percentiles, and batching trades latency for throughput.',
    modules: [
      {
        module: 'system-design',
        subtopic: 'requirements-estimation',
      },
      {
        module: 'distributed-systems',
        subtopic: 'scaling-topology',
      },
    ],
    objectives: [
      {
        id: 'lt-define',
        level: 1,
        text: 'Define latency and throughput, say how they differ, and predict how adding workers changes each at low and at high load.',
        relevance: 'essential',
      },
      {
        id: 'lt-littles',
        level: 2,
        text: "Apply Little's law to concurrency under a slowdown, and explain the latency-throughput trade-off of batching.",
        relevance: 'expected',
      },
      {
        id: 'lt-tail',
        level: 3,
        text: 'Explain tail latency: why percentiles matter, how fan-out amplifies slow tails, and why waiting time grows steeply as utilisation approaches 100%.',
        relevance: 'advanced',
      },
    ],
    prerequisites: [],
    related: ['timeouts'],
    resources: [],
    assessments: [
      {
        kind: 'question',
        id: 'distsys-scaling-007',
        objective: 'lt-define',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'sysdesign-estimation-006',
        objective: 'lt-littles',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'kafka-producers-002',
        objective: 'lt-littles',
        dimensions: ['application', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'sysdesign-estimation-007',
        objective: 'lt-tail',
        dimensions: ['mechanism', 'application'],
      },
      {
        kind: 'question',
        id: 'sysdesign-scaling-007',
        objective: 'lt-tail',
        dimensions: ['mechanism'],
      },
    ],
    readings: [
      {
        title: 'Google SRE Book: Monitoring Distributed Systems (latency, traffic, histograms)',
        url: 'https://sre.google/sre-book/monitoring-distributed-systems/',
        kind: 'book',
        locator: 'Chapter 6',
      },
      {
        title: 'Apache Kafka documentation: Design, Efficiency (batching trades latency for throughput)',
        url: 'https://kafka.apache.org/42/design/design/',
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
        'Google SRE monitoring chapter fetched (latency definition, percentiles, histograms, tail compounding). Little law figures and 1 - 0.98^20 recomputed in Python. Little law statement, throughput as completed requests per time and the Kafka batching trade-off were not checked in a source; queueing near full utilisation rests on reviewed items.',
      fingerprint: '9877bfc989a862a7',
    },
  },
  {
    id: 'availability-redundancy',
    title: 'Availability, redundancy and failure domains',
    aliases: [
      'nines',
      'uptime',
      'downtime budget',
      'serial dependencies',
      'redundancy',
      'failure domain',
      'availability zone',
      'SLO',
    ],
    domain: 'distributed-systems',
    summary:
      'Availability is the share of time, or of requests, in which a service works. Hard dependencies in series multiply availabilities, so a chain is less available than its weakest link, while redundancy across independent failure domains raises it. Targets are stated in nines and tracked as an error budget.',
    modules: [
      {
        module: 'distributed-systems',
        subtopic: 'resilience',
      },
      {
        module: 'sre',
        subtopic: 'reliability-targets',
      },
    ],
    objectives: [
      {
        id: 'av-target',
        level: 1,
        text: 'Express availability as a measurable target over a window, relate nines to allowed downtime, and tell time-based from request-based measurement.',
        relevance: 'essential',
      },
      {
        id: 'av-budget',
        level: 2,
        text: 'Compute the share of an error budget consumed by an outage that affects part of the traffic for a while.',
        relevance: 'expected',
      },
      {
        id: 'av-compose',
        level: 2,
        text: 'Compute the availability of dependencies in series and of independent replicas, and explain what a failure domain such as an availability zone protects against.',
        relevance: 'expected',
      },
    ],
    prerequisites: [],
    related: ['distributed-system-model'],
    resources: [],
    assessments: [
      {
        kind: 'question',
        id: 'sysdesign-estimation-004',
        objective: 'av-target',
        dimensions: ['recognition'],
      },
      {
        kind: 'question',
        id: 'sre-targets-001',
        objective: 'av-budget',
        dimensions: ['application'],
      },
      {
        kind: 'question',
        id: 'distsys-resilience-013',
        objective: 'av-compose',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'infra-delivery-004',
        objective: 'av-compose',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'sre-targets-002',
        objective: 'av-compose',
        dimensions: ['application'],
      },
    ],
    readings: [
      {
        title: 'Google SRE Book: Embracing Risk (availability, request success rate, error budgets)',
        url: 'https://sre.google/sre-book/embracing-risk/',
        kind: 'book',
        locator: 'Chapter 3',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: 'a8a74e5f093f445a',
      limitations:
        "Reviewed 2026-12-07 (SRE Embracing Risk fetched; series, parallel and budget arithmetic recomputed); that scope still applies. Part 7E mapped sre-targets-002 to av-compose; an independent model checked the fit (series and replica half of the objective). No human review.",
    },
  },
  {
    id: 'replication',
    title: 'Replication: leaders, followers and lag',
    aliases: [
      'leader-follower',
      'primary-replica',
      'synchronous replication',
      'asynchronous replication',
      'replication lag',
      'in-sync replicas',
      'read replicas',
    ],
    domain: 'distributed-systems',
    summary:
      'Replication keeps copies of data on several machines for availability and read capacity. In leader-follower replication writes go to a leader and followers copy its log, synchronously or asynchronously. Asynchronous followers lag and can lose recent writes on failover, and synchronous replication makes commits wait.',
    modules: [
      {
        module: 'distributed-systems',
        subtopic: 'consistency-models',
      },
      {
        module: 'databases',
        subtopic: 'internals-operations',
      },
      {
        module: 'kafka',
        subtopic: 'architecture-replication',
      },
    ],
    objectives: [
      {
        id: 'rep-model',
        level: 1,
        text: 'Describe leader-follower replication, say what it protects against and what it does not, and define terms such as follower, lag and in-sync replica.',
        relevance: 'essential',
      },
      {
        id: 'rep-lag',
        level: 3,
        text: 'Design a read path over asynchronous replicas that handles lag, for example read-your-writes by routing or a log-position token, and weigh the cost of synchronous replication.',
        relevance: 'essential',
      },
      {
        id: 'rep-quorum',
        level: 3,
        text: 'Choose read and write quorum sizes so that every read overlaps every successful write, and state how many failures the choice tolerates.',
        relevance: 'expected',
      },
      {
        id: 'rep-failover',
        level: 3,
        text: 'Predict what is lost and what clients observe when an asynchronous standby is promoted, and estimate the recovery point from write rate and lag.',
        relevance: 'expected',
      },
      {
        id: 'rep-fencing',
        level: 4,
        text: 'Design a failover that cannot produce two writable primaries, using fencing or leader leases, and bring the old primary back on the new timeline.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['distributed-system-model'],
    related: ['consistency-models', 'coordination-basics', 'append-only-log'],
    resources: [],
    assessments: [
      {
        kind: 'design',
        id: 'design-url-shortener',
        objective: 'rep-lag',
        dimensions: ['application', 'troubleshooting'],
      },
      {
        kind: 'design',
        id: 'design-multi-region-ferry-platform',
        objective: 'rep-failover',
        dimensions: ['application', 'transfer'],
      },
      {
        kind: 'design',
        id: 'design-idempotency-service',
        objective: 'rep-failover',
        dimensions: ['transfer', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'infra-delivery-004',
        objective: 'rep-model',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'kafka-replication-004',
        objective: 'rep-model',
        dimensions: ['recognition'],
      },
      {
        kind: 'question',
        id: 'distsys-consistency-006',
        objective: 'rep-lag',
        dimensions: ['application'],
      },
      {
        kind: 'question',
        id: 'databases-ops-002',
        objective: 'rep-lag',
        dimensions: ['application', 'communication'],
      },
      {
        kind: 'question',
        id: 'sysdesign-modeling-008',
        objective: 'rep-lag',
        dimensions: ['application'],
      },
      {
        kind: 'question',
        id: 'distsys-consensus-001',
        objective: 'rep-quorum',
        dimensions: ['application'],
      },
      {
        kind: 'question',
        id: 'databases-ops-011',
        objective: 'rep-failover',
        dimensions: ['application'],
      },
      {
        kind: 'question',
        id: 'databases-ops-012',
        objective: 'rep-failover',
        dimensions: ['mechanism', 'application', 'troubleshooting'],
      },
      {
        kind: 'incident',
        id: 'incident-stale-reads-after-failover',
        objective: 'rep-failover',
        dimensions: ['recognition', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'databases-ops-010',
        objective: 'rep-fencing',
        dimensions: ['mechanism', 'application', 'communication'],
      },
      {
        kind: 'question',
        id: 'kafka-replication-002',
        objective: 'rep-fencing',
        dimensions: ['mechanism', 'transfer'],
      },
    ],
    readings: [
      {
        title:
          'PostgreSQL 16 documentation: Log-Shipping Standby Servers (streaming replication, synchronous replication)',
        url: 'https://www.postgresql.org/docs/16/warm-standby.html',
        kind: 'official',
      },
      {
        title: 'Apache Kafka documentation: Design, Replication',
        url: 'https://kafka.apache.org/42/design/design/',
        kind: 'official',
      },
      {
        title: "Dynamo: Amazon's Highly Available Key-value Store (DeCandia et al.)",
        url: 'https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf',
        kind: 'paper',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '13671818ad14cd52',
      limitations:
        "Reviewed earlier (2026-12-11); that review's scope still applies. Part 7A added design assessment links only (idempotency service, multi-region ferry platform rep-failover, url-shortener rep-lag); an independent model checked that each design's scored criteria assess the objective. No human review.",
    },
  },
  {
    id: 'consistency-models',
    title: 'Consistency models: eventual, session guarantees and linearizability',
    aliases: [
      'eventual consistency',
      'read-your-writes',
      'monotonic reads',
      'linearizability',
      'CAP theorem',
      'PACELC',
      'stale read',
    ],
    domain: 'distributed-systems',
    summary:
      'A consistency model states what reads may return in a replicated system. Eventual consistency promises only convergence once writes stop, session guarantees such as read-your-writes add per-client rules, and linearizability makes operations appear atomic in real-time order at the cost of availability under partitions.',
    modules: [
      {
        module: 'distributed-systems',
        subtopic: 'consistency-models',
      },
    ],
    objectives: [
      {
        id: 'con-eventual',
        level: 1,
        text: 'State what eventual consistency guarantees and what it does not, and recognise a stale or reordered read as expected behaviour.',
        relevance: 'essential',
      },
      {
        id: 'con-session',
        level: 2,
        text: 'Name the guarantee a symptom shows to be missing, such as read-your-writes, monotonic reads or consistent prefix, and give a mechanism that provides it.',
        relevance: 'essential',
      },
      {
        id: 'con-strong',
        level: 3,
        text: 'Classify a history as linearizable or only sequentially consistent, and explain the CAP and PACELC trade-offs of choosing a consistency level per operation.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['replication'],
    related: ['coordination-basics', 'distributed-system-model'],
    resources: [
      {
        kind: 'primer',
        id: 'distributed-systems/consistency-models',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'distsys-consistency-004',
        objective: 'con-eventual',
        dimensions: ['recognition'],
      },
      {
        kind: 'question',
        id: 'distsys-consistency-002',
        objective: 'con-session',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'distsys-consistency-006',
        objective: 'con-session',
        dimensions: ['application'],
      },
      {
        kind: 'question',
        id: 'distsys-consistency-001',
        objective: 'con-strong',
        dimensions: ['mechanism', 'application'],
      },
      {
        kind: 'question',
        id: 'distsys-consistency-005',
        objective: 'con-strong',
        dimensions: ['recognition', 'mechanism'],
      },
    ],
    readings: [
      {
        title: 'Jepsen: Linearizability',
        url: 'https://jepsen.io/consistency/models/linearizable',
        kind: 'official',
      },
      {
        title: 'Jepsen: Read Your Writes',
        url: 'https://jepsen.io/consistency/models/read-your-writes',
        kind: 'official',
      },
      {
        title: 'Designing Data-Intensive Applications (Kleppmann)',
        kind: 'book',
        locator: 'Chapter 5, Problems with Replication Lag; Chapter 9, Linearizability',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Jepsen pages fetched: linearizable (definition, cannot be totally or sticky available), read your writes (sticky available), monotonic reads (can be totally available). Jepsen has no consistent prefix page. CAP, PACELC and the session guarantee mechanisms were not checked in a paper; sequential versus linearizable rests on reviewed items.',
      fingerprint: '8b4d51de4244daba',
    },
  },
  {
    id: 'coordination-basics',
    title: 'Coordination basics: quorums, logical clocks, leader election and leases',
    aliases: [
      'quorum',
      'majority',
      'Lamport clock',
      'logical clock',
      'leader election',
      'Raft',
      'lease',
      'fencing token',
    ],
    domain: 'distributed-systems',
    summary:
      'Coordination lets machines agree without a shared clock. A majority quorum tolerates minority failures, logical clocks order causally related events, and consensus protocols such as Raft elect one leader per term. A lock or lease can expire while its holder is paused, so protected resources check fencing tokens.',
    modules: [
      {
        module: 'distributed-systems',
        subtopic: 'consensus-coordination',
      },
    ],
    objectives: [
      {
        id: 'co-quorum',
        level: 1,
        text: 'Compute the majority quorum of a cluster and the failures it tolerates, and explain why growing a cluster from three to four members does not add fault tolerance.',
        relevance: 'essential',
      },
      {
        id: 'co-clocks',
        level: 2,
        text: 'Apply Lamport logical clocks to order events and find the bug in an implementation that breaks the clock condition.',
        relevance: 'expected',
      },
      {
        id: 'co-vector-clocks',
        level: 3,
        text: 'Merge and compare vector clocks to classify two events as before, after or concurrent, detect conflicting writes, and explain why physical timestamps and Lamport clocks cannot detect concurrency.',
        relevance: 'advanced',
      },
      {
        id: 'co-leader',
        level: 3,
        text: 'Explain how a leader or lock holder is chosen and kept safe: terms and randomized election timeouts, leases with an expiry and ownership token, and fencing tokens.',
        relevance: 'expected',
      },
      {
        id: 'co-fencing',
        level: 3,
        text: "Enforce a fencing token at the protected resource, explain why renewing a lease or checking ownership before a write cannot stop a paused owner's late write, and name the side effects that need idempotency keys.",
        relevance: 'advanced',
      },
    ],
    prerequisites: ['replication'],
    related: ['consistency-models', 'timeouts'],
    resources: [
      {
        kind: 'primer',
        id: 'distributed-systems/consensus-coordination',
      },
    ],
    assessments: [
      {
        kind: 'design',
        id: 'design-interest-accrual-engine',
        objective: 'co-fencing',
        dimensions: ['application', 'transfer', 'troubleshooting'],
      },
      {
        kind: 'design',
        id: 'design-job-scheduler',
        objective: 'co-fencing',
        dimensions: ['application', 'transfer'],
      },
      {
        kind: 'question',
        id: 'distsys-consensus-004',
        objective: 'co-quorum',
        dimensions: ['mechanism', 'application'],
      },
      {
        kind: 'question',
        id: 'distsys-consensus-005',
        objective: 'co-clocks',
        dimensions: ['troubleshooting'],
      },
      {
        kind: 'exercise',
        id: 'exercise-py-vector-clocks',
        objective: 'co-vector-clocks',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'distsys-consensus-009',
        objective: 'co-vector-clocks',
        dimensions: ['mechanism', 'communication'],
      },
      {
        kind: 'question',
        id: 'distsys-consensus-007',
        objective: 'co-leader',
        dimensions: ['mechanism'],
      },
      {
        kind: 'question',
        id: 'redis-locks-001',
        objective: 'co-leader',
        dimensions: ['application'],
      },
      {
        kind: 'question',
        id: 'distsys-consensus-008',
        objective: 'co-leader',
        dimensions: ['mechanism', 'application'],
      },
      {
        kind: 'exercise',
        id: 'exercise-py-lease-fencing',
        objective: 'co-fencing',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'distsys-consensus-010',
        objective: 'co-fencing',
        dimensions: ['transfer', 'troubleshooting', 'communication'],
      },
      {
        kind: 'incident',
        id: 'incident-lease-expiry-stale-writer',
        objective: 'co-fencing',
        dimensions: ['recognition', 'troubleshooting'],
      },
    ],
    readings: [
      {
        title: 'In Search of an Understandable Consensus Algorithm (Ongaro and Ousterhout)',
        url: 'https://raft.github.io/raft.pdf',
        kind: 'paper',
      },
      {
        title: 'Time, Clocks, and the Ordering of Events in a Distributed System (Lamport)',
        url: 'https://lamport.azurewebsites.net/pubs/time-clocks.pdf',
        kind: 'paper',
      },
      {
        title: 'How to do distributed locking (Kleppmann, 2016)',
        url: 'https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html',
        kind: 'article',
      },
      {
        title: 'The Chubby lock service for loosely-coupled distributed systems (Burrows, OSDI 2006)',
        url: 'https://www.usenix.org/legacy/events/osdi06/tech/full_papers/burrows/burrows_html/',
        kind: 'paper',
        locator: 'Section 2.4, Locks and sequencers',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: 'e429ace4605e1ac0',
      limitations:
        "Reviewed earlier (2026-12-12); that review's scope still applies. Part 7A added design assessment links only; an independent model checked that each linked design's scored criteria assess the objective. No human review.",
    },
  },
  {
    id: 'rate-limiting',
    title: 'Rate limiting',
    aliases: [
      'token bucket',
      'leaky bucket',
      'fixed window',
      'sliding window',
      'sliding log',
      'throttling',
      '429 Too Many Requests',
    ],
    domain: 'distributed-systems',
    summary:
      'A rate limiter admits a set amount of work per client or scope over time and rejects or delays the rest. Fixed windows, sliding logs, sliding-window counters and token buckets differ in how they treat bursts and window edges. A limit shared by several instances needs atomic updates, expiry, an agreed clock and an explicit choice for when its store is down.',
    modules: [
      {
        module: 'redis-caching',
        subtopic: 'locks-limits-idempotency',
      },
      {
        module: 'distributed-systems',
        subtopic: 'resilience',
      },
    ],
    objectives: [
      {
        id: 'rl-algorithms',
        level: 2,
        text: 'Compare fixed-window, sliding-log, sliding-window and token-bucket limiters by bursts, window edges and memory, and work out what each admits for a given sequence of requests.',
        relevance: 'essential',
      },
      {
        id: 'rl-shared-state',
        level: 3,
        text: 'Design a limiter shared by several instances with atomic updates, expiry, an agreed clock and an explicit failure policy, and state which guarantees it gives and which it does not.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['shared-mutable-state'],
    related: ['cascading-failure', 'hot-partitions', 'timeouts', 'idempotency'],
    resources: [
      {
        kind: 'primer',
        id: 'redis-caching/locks-limits-idempotency',
      },
      {
        kind: 'project',
        id: 'rate-limiter',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'redis-locks-003',
        objective: 'rl-algorithms',
        dimensions: ['mechanism', 'application'],
      },
      {
        kind: 'question',
        id: 'redis-locks-004',
        objective: 'rl-algorithms',
        dimensions: ['mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-patterns-006',
        objective: 'rl-algorithms',
        dimensions: ['application'],
      },
      {
        kind: 'question',
        id: 'redis-data-004',
        objective: 'rl-shared-state',
        dimensions: ['troubleshooting'],
      },
      {
        kind: 'design',
        id: 'design-rate-limiter',
        objective: 'rl-shared-state',
        dimensions: ['application', 'communication'],
      },
    ],
    readings: [
      {
        title: 'Stripe engineering blog: Scaling your API with rate limiters (2017)',
        url: 'https://stripe.com/blog/rate-limiters',
        kind: 'article',
      },
      {
        title: 'Cloudflare blog: How we built rate limiting capable of scaling to millions of domains (2017)',
        url: 'https://blog.cloudflare.com/counting-things-a-lot-of-different-things/',
        kind: 'article',
      },
      {
        title: 'Redis documentation: Scripting with Lua',
        url: 'https://redis.io/docs/latest/develop/programmability/eval-intro/',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'reasoning',
      on: '2026-12-08',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'A second model judged each question and design mapping against its objective; one question moved from the algorithms to the shared-state objective. Stripe, Cloudflare and Redis Lua pages fetched when the readings were added. No human review.',
      fingerprint: 'a751abb2f420e349',
    },
  },
  {
    id: 'capacity-and-headroom',
    title: 'Capacity, headroom and cost per unit of work',
    aliases: [
      'capacity planning',
      'headroom',
      'utilisation target',
      'N+1',
      'N+2',
      'zone reserve',
      'M/M/1',
      'M/M/c',
      'Kingman',
      'cost per request',
      'unit cost',
      'rightsizing',
    ],
    domain: 'distributed-systems',
    summary:
      'Capacity planning sizes a service for its forecast peak with headroom: for queueing delay, which grows steeply as utilisation nears 100%, and for losing an instance or a zone. Queueing models give the shape of that curve under stated assumptions, not exact latencies. The headroom has a price, visible as cost per request, tenant or GB.',
    modules: [
      { module: 'system-design', subtopic: 'requirements-estimation' },
      { module: 'system-design', subtopic: 'scaling-tradeoffs' },
      { module: 'sre', subtopic: 'reliability-targets' },
    ],
    objectives: [
      {
        id: 'ch-queueing',
        level: 3,
        text: "Explain how utilisation drives waiting time using Little's law and the M/M/1 or M/M/c curve, state the model's assumptions, and say how variability in arrivals and service times moves the curve.",
        relevance: 'expected',
      },
      {
        id: 'ch-headroom',
        level: 2,
        text: "Size a fleet for a forecast peak with a utilisation target and N+1 or failure-domain headroom, working back from the degraded state, and size thread or connection limits with Little's law.",
        relevance: 'essential',
      },
      {
        id: 'ch-estimate',
        level: 3,
        text: 'Estimate capacity from stated assumptions: separate average from peak, include replication and headroom, find the assumption the result is most sensitive to, and say what a benchmark must confirm.',
        relevance: 'expected',
      },
      {
        id: 'ch-cost',
        level: 3,
        text: 'Compute cost per unit of work (request, tenant, GB) and compare scaling out, optimising and reducing headroom on cost, break-even and risk, stating which inputs are assumptions.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['latency-throughput', 'availability-redundancy'],
    related: ['cascading-failure', 'rate-limiting'],
    resources: [{ kind: 'primer', id: 'system-design/requirements-estimation' }],
    assessments: [
      {
        kind: 'question',
        id: 'sysdesign-scaling-013',
        objective: 'ch-cost',
        dimensions: ['application'],
      },
      {
        kind: 'question',
        id: 'sysdesign-estimation-017',
        objective: 'ch-estimate',
        dimensions: [
          'application',
          'communication',
        ],
      },
      {
        kind: 'question',
        id: 'sysdesign-scaling-007',
        objective: 'ch-queueing',
        dimensions: ['recognition', 'mechanism'],
      },
      { kind: 'question', id: 'sysdesign-estimation-006', objective: 'ch-headroom', dimensions: ['application'] },
      { kind: 'question', id: 'sysdesign-estimation-003', objective: 'ch-headroom', dimensions: ['application'] },
      { kind: 'question', id: 'sre-targets-005', objective: 'ch-headroom', dimensions: ['application', 'transfer'] },
      { kind: 'question', id: 'sysdesign-estimation-014', objective: 'ch-cost', dimensions: ['application'] },
      {
        kind: 'question',
        id: 'sysdesign-estimation-015',
        objective: 'ch-cost',
        dimensions: ['application', 'transfer', 'communication'],
      },
      {
        kind: 'question',
        id: 'sysdesign-estimation-016',
        objective: 'ch-queueing',
        dimensions: ['mechanism', 'application', 'communication'],
      },
    ],
    readings: [
      {
        title: 'Google SRE Book: Introduction (demand forecasting and capacity planning, provisioning, efficiency)',
        url: 'https://sre.google/sre-book/introduction/',
        kind: 'book',
        locator: 'Chapter 1',
      },
      {
        title: 'Google SRE Book: Handling Overload (capacity measured in resources, per-customer limits)',
        url: 'https://sre.google/sre-book/handling-overload/',
        kind: 'book',
        locator: 'Chapter 21',
      },
      {
        title: 'Performance Modeling and Design of Computer Systems (Harchol-Balter)',
        kind: 'book',
        locator: "Chapter 6 (Little's law and operational laws); Part IV (M/M/1 and M/M/k server farms)",
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: 'fd4338d21a3e5c31',
      limitations:
        "Reviewed earlier (2026-12-12); that review's scope still applies. Part 7A added objective ch-estimate and assessments sysdesign-estimation-017 and sysdesign-scaling-013; an independent model checked that each linked item genuinely assesses the objective at the stated dimensions. No human review.",
    },
  },
  {
    id: 'sagas-and-compensation',
    title: 'Sagas, compensation and workflow recovery',
    aliases: [
      'saga',
      'saga pattern',
      'compensating transaction',
      'orchestration',
      'choreography',
      'pivot transaction',
      'durable workflow',
    ],
    domain: 'distributed-systems',
    summary:
      'A saga runs an operation across several services as a sequence of local transactions, each with a compensating action that undoes it semantically if a later step fails. It is atomic only in the eventual sense and not isolated. Its state is persisted, steps and compensations are idempotent and retried until they succeed, and a compensation that cannot succeed goes to a person.',
    modules: [
      {
        module: 'distributed-systems',
        subtopic: 'transactions-messaging',
      },
    ],
    objectives: [
      {
        id: 'saga-model',
        level: 3,
        text: 'Model a cross-service operation as a saga: local transactions with persisted states, a compensating action per step, and a defined end state for every path.',
        relevance: 'essential',
      },
      {
        id: 'saga-recovery',
        level: 3,
        text: 'Design saga recovery: durable state, timeouts, steps and compensations retried idempotently until they succeed, the pivot step after which only forward recovery is possible, and a manual path for a compensation that cannot succeed.',
        relevance: 'expected',
      },
      {
        id: 'saga-style',
        level: 3,
        text: 'Compare orchestration with choreography for a given flow, and say what each makes hard: visibility of state, coupling, changing the flow, and handling failures.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['transactional-outbox', 'idempotency'],
    related: ['delivery-guarantees', 'reconciliation', 'timeouts'],
    resources: [
      {
        kind: 'primer',
        id: 'distributed-systems/transactions-messaging',
      },
    ],
    assessments: [
      {
        kind: 'design',
        id: 'design-order-management',
        objective: 'saga-recovery',
        dimensions: ['application', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'distsys-txmsg-009',
        objective: 'saga-recovery',
        dimensions: ['application', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'distsys-txmsg-010',
        objective: 'saga-model',
        dimensions: ['transfer', 'application'],
      },
      {
        kind: 'question',
        id: 'distsys-txmsg-004',
        objective: 'saga-style',
        dimensions: ['application', 'communication'],
      },
    ],
    readings: [
      {
        title: 'Hector Garcia-Molina and Kenneth Salem, Sagas (ACM SIGMOD 1987)',
        url: 'https://dl.acm.org/doi/10.1145/38713.38742',
        kind: 'paper',
      },
      {
        title: 'Microservices.io: Pattern: Saga',
        url: 'https://microservices.io/patterns/data/saga.html',
        kind: 'article',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: 'ddf9e85078efb322',
      limitations:
        'Part 7A. An independent model checked the objectives, levels and assessment mappings against the linked items, and the readings (microservices.io saga pattern fetched; the 1987 Sagas paper confirmed by search). Findings applied and re-checked. No human review.',
    },
  },
  {
    id: 'multi-region-trade-offs',
    title: 'Multi-region trade-offs: ownership, failover and recovery targets',
    aliases: [
      'multi-region',
      'active-passive',
      'active-active',
      'warm standby',
      'regional failover',
      'disaster recovery',
      'home region',
    ],
    domain: 'distributed-systems',
    summary:
      'Running in several regions trades latency, cost and complexity for surviving a regional failure. The topology follows from recovery targets (RTO and RPO) and cost, not the other way round. Data with invariants needs one writer at a time, so active-active works by giving each key a home region, and asynchronous replication always risks losing the writes not yet copied when a region fails.',
    modules: [
      {
        module: 'system-design',
        subtopic: 'scaling-tradeoffs',
      },
      {
        module: 'distributed-systems',
        subtopic: 'scaling-topology',
      },
    ],
    objectives: [
      {
        id: 'mr-options',
        level: 3,
        text: 'Choose between one region with restorable backups, active-passive with a warm standby, and active-active with a home region per key, from stated RTO and RPO targets, cost and complexity.',
        relevance: 'expected',
      },
      {
        id: 'mr-ownership',
        level: 3,
        text: 'Explain why data with invariants needs one writer at a time across regions, what multi-writer replication with last-writer-wins loses, and how a home region per key avoids it.',
        relevance: 'expected',
      },
      {
        id: 'mr-failover',
        level: 3,
        text: 'Plan a regional failover and failback: who decides, how the old region is fenced, what asynchronous replication loses and how it is reconciled, and how drills prove the plan.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['replication', 'database-backup-recovery'],
    related: ['consistency-models', 'coordination-basics'],
    resources: [
      {
        kind: 'primer',
        id: 'system-design/scaling-tradeoffs',
      },
      {
        kind: 'incident',
        id: 'incident-stale-reads-after-failover',
      },
    ],
    assessments: [
      {
        kind: 'design',
        id: 'design-multi-region-ferry-platform',
        objective: 'mr-failover',
        dimensions: ['application', 'troubleshooting', 'communication'],
      },
      {
        kind: 'question',
        id: 'sysdesign-scaling-008',
        objective: 'mr-options',
        dimensions: ['application', 'communication'],
      },
      {
        kind: 'question',
        id: 'distsys-scaling-008',
        objective: 'mr-ownership',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'distsys-scaling-009',
        objective: 'mr-failover',
        dimensions: ['application', 'transfer'],
      },
    ],
    readings: [
      {
        title: 'AWS whitepaper: Disaster recovery options in the cloud',
        url: 'https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/disaster-recovery-options-in-the-cloud.html',
        kind: 'official',
      },
      {
        title: 'Martin Kleppmann, Designing Data-Intensive Applications',
        kind: 'book',
        locator: 'Chapter 5, Replication: multi-leader replication and handling write conflicts',
      },
    ],
    review: {
      status: 'draft',
      on: '2026-12-14',
    },
  },
])
