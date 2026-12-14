import { defineSpecialization } from '@/domain/content/specialization'

export default defineSpecialization({
  id: 'distributed-messaging',
  kind: 'track',
  title: 'Distributed systems and messaging',
  summary:
    'How services fail and recover together: partial failure, timeouts and retries, partitioning, replication and consistency, Kafka and queues, Redis for limits and caches, and idempotency and the outbox for correct messaging.',
  audience:
    'Backend engineers building services that call each other or exchange events. Assumes HTTP and basic SQL.',
  foundations: ['http-semantics', 'tcp-connection', 'transaction-acid', 'database-backup-recovery'],
  objectives: [
    'Explain partial failure and unknown outcomes, and set timeouts that fit a deadline budget.',
    'Design retries with backoff and jitter and know when circuit breakers prevent cascading failure.',
    'Choose a partition key and explain hot partitions and rebalancing.',
    'Compare replication and consistency models, describe quorum and leader election at a basic level, and detect concurrent writes with vector clocks.',
    'Explain Kafka partitions, consumer groups, offsets and delivery guarantees, and when to use a log or a queue.',
    'Make consumers idempotent and publish reliably with a transactional outbox.',
    'Implement and reason about a distributed rate limiter backed by Redis.',
  ],
  stages: [
    {
      id: 'failure-and-time',
      title: 'Partial failure and timeouts',
      summary:
        'Networks lose and delay messages, so a caller cannot know whether a request succeeded. Latency, availability and synchronous versus asynchronous communication frame the timeouts you set.',
      concepts: ['distributed-system-model', 'sync-async-communication', 'latency-throughput', 'availability-redundancy', 'timeouts'],
      steps: [
        { kind: 'lesson', ref: 'distributed-systems-basics', why: 'Failure, communication, latency and availability.' },
        { kind: 'lesson', ref: 'the-life-of-a-request', why: 'Where time goes in one request, including timeouts.' },
        { kind: 'visualizer', ref: 'request-lifecycle', why: 'DNS, TCP, TLS and a waiting pool as sources of delay.' },
      ],
      practice: ['distributed-systems/resilience'],
    },
    {
      id: 'resilience',
      title: 'Retries and resilience',
      summary:
        'Retries with backoff and jitter, circuit breakers and cascading overload, and how an unbounded retry turns a short outage into a long one.',
      concepts: ['retries-backoff', 'circuit-breakers', 'cascading-failure'],
      steps: [
        { kind: 'lesson', ref: 'resilience-circuit-breakers-and-cascading-failure', why: 'Breakers and how overload spreads.' },
        { kind: 'exercise', ref: 'exercise-py-retry-backoff', why: 'A retry decorator with exponential backoff.' },
        { kind: 'incident', ref: 'incident-retry-storm-cascade', why: 'A shop-wide outage that outlives a 38-second database switchover.' },
        { kind: 'project', ref: 'rate-limiter/failure', why: 'After the earlier stages of this project (bucket): What the limiter does when Redis is slow or gone.' },
      ],
      practice: ['distributed-systems/resilience'],
    },
    {
      id: 'partitioning',
      title: 'Partitioning and hot keys',
      summary:
        'Splitting data and traffic by hash, why modulo hashing moves most keys when nodes change, consistent hashing, and the skew that one hot key causes. Consistent hashing has a visualizer and scaling-topology practice questions.',
      concepts: ['hash-partitioning', 'hot-partitions', 'kafka-partitions-ordering'],
      steps: [
        { kind: 'lesson', ref: 'distributed-hot-partitions', why: 'Why one key or partition limits the whole system.' },
        { kind: 'visualizer', ref: 'consistent-hashing', why: 'Add or remove a node under hash mod N, a ring and a ring with virtual nodes, and count which keys move and how even the load stays.' },
        { kind: 'comparison', ref: 'replication-vs-partitioning', why: 'Sharding for scale versus replicas for availability.' },
        { kind: 'visualizer', ref: 'kafka-consumer-groups', why: 'Partition assignment across consumers.' },
        { kind: 'incident', ref: 'incident-kafka-hot-partition', why: 'Rollups fall behind while most consumers idle: a skewed key, per-partition lag, and remedies that keep per-key order.' },
      ],
      practice: ['distributed-systems/scaling-topology', 'kafka/producers'],
    },
    {
      id: 'replication-consistency',
      title: 'Replication, consistency and coordination',
      summary:
        'Leaders, followers and replication lag, consistency models from eventual to linearizable, and quorums, logical clocks, leader election and leases. Consensus is covered through practice questions and a consensus-cluster guided practice in the replication lesson.',
      concepts: ['replication', 'consistency-models', 'coordination-basics'],
      steps: [
        { kind: 'lesson', ref: 'distributed-replication-consistency-and-coordination', why: 'Replication, consistency and coordination in one place.' },
        { kind: 'lesson', ref: 'distributed-clocks-and-causality', why: 'Why physical timestamps cannot order events across machines, and what Lamport and vector clocks capture instead.' },
        { kind: 'exercise', ref: 'exercise-py-vector-clocks', why: 'Merge and compare vector clocks, and find the writes that are concurrent and so conflict.' },
        { kind: 'lesson', ref: 'distributed-leases-and-fencing', why: 'Why a lease alone cannot stop a paused holder, and the fencing check the storage must make.' },
        { kind: 'incident', ref: 'incident-lease-expiry-stale-writer', why: 'A paused reconciler resumes after its lease expired and writes over its successor: inventory repair before throughput.' },
        { kind: 'comparison', ref: 'acid-vs-cap-consistency', why: 'Consistency in ACID versus in CAP.' },
        { kind: 'lesson', ref: 'distributed-multi-region-trade-offs', why: 'Recovery targets in numbers, one writer at a time, failover and failback.' },
      ],
      practice: ['distributed-systems/consistency-models', 'distributed-systems/consensus-coordination'],
    },
    {
      id: 'kafka-queues',
      title: 'Kafka and message queues',
      summary:
        'Queues and append-only logs, consumer groups and offset commits, and the delivery guarantees that follow from commit order. RabbitMQ is covered by practice questions only.',
      concepts: ['message-queue', 'append-only-log', 'consumer-groups-offsets', 'delivery-guarantees'],
      steps: [
        { kind: 'lesson', ref: 'messaging-and-kafka', why: 'Logs, partitions, offsets, consumer groups and delivery.' },
        { kind: 'comparison', ref: 'log-vs-queue', why: 'Retention, replay and fan-out compared.' },
        { kind: 'comparison', ref: 'delivery-guarantees-compared', why: 'At most once, at least once and effectively once.' },
        { kind: 'visualizer', ref: 'kafka-delivery-semantics', why: 'Lost acknowledgements and commit order.' },
        { kind: 'incident', ref: 'incident-kafka-rebalance-loop', why: 'Lag that grows while consumers sit idle.' },
        { kind: 'lesson', ref: 'messaging-schema-evolution', why: 'Compatible representation versus compatible meaning, and how to plan a replay through a fixed reader.' },
        { kind: 'incident', ref: 'incident-event-schema-semantic-break', why: 'Credits jump fivefold while every schema check is green: a unit change in a field, and a replay decision.' },
      ],
      practice: ['kafka/architecture-replication', 'kafka/consumers', 'kafka/delivery-semantics', 'rabbitmq/reliability'],
    },
    {
      id: 'idempotency-outbox',
      title: 'Idempotency and the outbox',
      summary:
        'Safe retries and redelivery with idempotency keys, atomic publishing with a transactional outbox, and reconciliation as the backstop. A saga lesson closes the stage: compensation, and recovery when a compensation itself fails.',
      concepts: ['idempotency', 'transactional-outbox', 'reconciliation'],
      steps: [
        { kind: 'visualizer', ref: 'transactional-outbox', why: 'Why dual writes fail and what the outbox guarantees.' },
        { kind: 'comparison', ref: 'outbox-vs-dual-write-vs-2pc', why: 'Three ways to publish an event with a database change.' },
        { kind: 'incident', ref: 'incident-kafka-duplicate-processing', why: 'Customers charged twice after a redelivery.' },
        { kind: 'incident', ref: 'incident-outbox-publishing-stall', why: 'Orders accepted but no events published.' },
        { kind: 'design', ref: 'design-idempotency-service', why: 'A shared idempotency design for requests and messages.' },
        { kind: 'project', ref: 'event-pipeline/failures', why: 'After the earlier stages of this project (relay and consumer): Crashes and redelivery with a real broker.' },
        { kind: 'project', ref: 'event-pipeline/poison', why: 'After the earlier stages of this project (consumer): Poison messages and parking.' },
        { kind: 'lesson', ref: 'distributed-sagas-and-workflow-recovery', why: 'Sagas: compensation, failed compensation, durable workflow state and recovery.' },
        { kind: 'design', ref: 'design-multi-region-ferry-platform', why: 'One writer at a time across regions: failover under replication lag, and finding and resolving the sales it loses.' },
      ],
      practice: ['distributed-systems/transactions-messaging'],
    },
    {
      id: 'redis-limits',
      title: 'Redis, caching and rate limiting',
      summary:
        'Rate limiting with Redis scripts, caches and expiry, persistence and high availability. Redis has only one registry concept here, so most of it is covered by practice questions and the rate-limiter project.',
      concepts: ['rate-limiting'],
      steps: [
        { kind: 'design', ref: 'design-rate-limiter', why: 'A distributed rate limiter design.' },
        { kind: 'exercise', ref: 'exercise-py-token-bucket', why: 'A token bucket with an injected clock.' },
        { kind: 'incident', ref: 'incident-redis-cache-stampede', why: 'A cache stampede at the top of every hour.' },
        { kind: 'project', ref: 'rate-limiter/concurrency', why: 'After the earlier stages of this project (bucket): Many instances, one bucket.' },
        { kind: 'project', ref: 'rate-limiter/operate', why: 'After the earlier stages of this project (refill and expiry): Metrics and review with two instances.' },
      ],
      practice: ['redis-caching/caching-patterns', 'redis-caching/locks-limits-idempotency', 'redis-caching/persistence-ha'],
    },
  ],
  advanced: ['time-space-tradeoff', 'deployment-strategies'],
  projects: [
    { ref: 'rate-limiter', why: 'A Redis-backed limiter with atomic scripts, shared by several instances.' },
    { ref: 'event-pipeline', why: 'Outbox, relay, idempotent consumer, poison messages and failure experiments.' },
  ],
  capstone: { project: 'event-pipeline', why: 'It combines reliable publishing, partition-aware consumers, idempotency, redelivery and operations on a real broker.' },
  goalId: 'distributed-systems',
  boundaries: [
    'This is not a certification and does not make you an operator of a distributed system; it teaches the concepts and failure patterns.',
    'Consensus protocols such as Raft and Paxos are covered through practice questions and a guided consensus-cluster practice in the replication lesson, not implementation.',
    'RabbitMQ and Redis are covered mainly by practice questions, so coverage of them is limited.',
  ],
  review: {
    status: 'reviewed',
    method: 'docs',
    on: '2026-12-14',
    by: 'second-model',
    checks: ['claims'],
    fingerprint: '3c6ec8cd21f85ea2',
    limitations:
      "Reviewed earlier (2026-12-12); that review's scope still applies. Part 7A added the multi-region and saga lessons and the ferry multi-region design, with database-backup-recovery in foundations. An independent model checked placement, order, prerequisites and the why texts in two rounds; findings applied. No human review.",
  },
})
