import { defineSpecialization } from '@/domain/content/specialization'

export default defineSpecialization({
  id: 'database-engineering',
  kind: 'track',
  title: 'Database engineering',
  summary:
    'Relational databases for backend engineers: modelling and normalization, SQL, indexes and query plans, transactions, MVCC and locking, durability and replication, and the performance limits of connection pools and partitions.',
  audience:
    'Backend engineers who use PostgreSQL or a similar database and want to model data well, read query plans and reason about concurrent writes. Assumes basic SQL.',
  foundations: ['big-o-notation'],
  objectives: [
    'Model entities with keys and constraints, and normalize a schema while knowing when to denormalize.',
    'Write joins and aggregations, use window functions in exercises, and avoid NULL traps.',
    'Choose indexes and read an EXPLAIN plan to explain why a query is slow.',
    'Predict which read anomalies each isolation level allows, and explain snapshots and MVCC.',
    'Prevent lost updates and deadlocks with optimistic versions or row locks.',
    'Explain durability, replication lag and partitioning trade-offs.',
    'Reason about connection pools and idempotent writes under load and failure.',
  ],
  stages: [
    {
      id: 'modeling',
      title: 'Relational modeling and normalization',
      summary:
        'Tables, keys and constraints that enforce invariants, normalization to remove update anomalies, financial invariants as an example of rules the schema should guard, and changing a live schema without blocking traffic.',
      concepts: ['relational-model', 'relational-algebra', 'relational-integrity', 'normalization', 'financial-invariants'],
      steps: [
        { kind: 'lesson', ref: 'data-relational-model-and-sql', why: 'Tables, algebra and keys.' },
        { kind: 'lesson', ref: 'data-normalization-indexes-and-plans', why: 'Normal forms, denormalization and index design.' },
        { kind: 'exercise', ref: 'exercise-sql-schema-constraints', why: 'Write DDL whose constraints refuse every invalid row, including a slot taken twice, graded by which inserts and one delete the database accepts.' },
        { kind: 'project', ref: 'rest-api/schema', why: 'Design a schema with constraints and migrations.' },
        { kind: 'lesson', ref: 'databases-online-schema-migration', why: 'Changing a live schema: lock queues, expand and contract, and backfills that do not block writers.' },
        { kind: 'design', ref: 'design-double-entry-ledger', why: 'A schema where invariants must always hold.' },
      ],
      practice: ['databases/sql-modeling', 'databases/migrations'],
    },
    {
      id: 'sql',
      title: 'SQL',
      summary:
        'Queries and data changes, joins and subqueries, aggregation and NULL semantics, and three-valued logic.',
      concepts: ['sql-dml-basics', 'sql-joins-subqueries', 'sql-aggregation-null', 'boolean-logic'],
      steps: [
        { kind: 'exercise', ref: 'exercise-sql-never-paid', why: 'An anti-join for customers with no payment.' },
        { kind: 'exercise', ref: 'exercise-sql-revenue-per-customer', why: 'A left join that keeps customers with no revenue.' },
        { kind: 'exercise', ref: 'exercise-sql-not-in-null', why: 'How one NULL silently empties a result.' },
        { kind: 'exercise', ref: 'exercise-sql-latest-order', why: 'The latest row per group.' },
        { kind: 'exercise', ref: 'exercise-sql-running-balance', why: 'A running total per account.' },
        { kind: 'exercise', ref: 'exercise-sql-upsert-counters', why: 'Merge a batch into a totals table.' },
      ],
      practice: [],
    },
    {
      id: 'indexes-and-plans',
      title: 'Indexes and query planning',
      summary:
        'B-trees and index choice, logical clause order, join algorithms and reading EXPLAIN, with pagination as a practical planning problem.',
      concepts: ['database-indexes', 'query-execution-plans', 'balanced-search-trees'],
      steps: [
        { kind: 'lesson', ref: 'data-normalization-indexes-and-plans', why: 'Index design and reading a plan.' },
        { kind: 'comparison', ref: 'btree-vs-hash-index', why: 'Which predicates each index type serves.' },
        { kind: 'visualizer', ref: 'search-trees', why: 'Why a B-tree stays shallow.' },
        { kind: 'exercise', ref: 'exercise-sql-keyset-page', why: 'Keyset pagination instead of OFFSET.' },
        { kind: 'exercise', ref: 'exercise-sql-index-workload', why: 'At most two indexes for a three-query workload, graded by the plan nodes, filtered rows and buffers PostgreSQL reports.' },
        { kind: 'project', ref: 'rest-api/list', why: 'After the earlier stages of this project (create-and-read): Paginated lists with a stable order, one query per page and the N+1 trap.' },
        { kind: 'incident', ref: 'incident-hibernate-n-plus-one', why: 'Latency that grows because of query count, not plan quality.' },
      ],
      practice: ['databases/indexing-plans'],
    },
    {
      id: 'transactions-mvcc',
      title: 'Transactions, isolation and MVCC',
      summary:
        'ACID, isolation levels and the anomalies they allow, snapshots in MVCC, lost updates and write skew. MVCC has no dedicated visualizer; the transactions visualizer shows snapshots.',
      concepts: ['transaction-acid', 'isolation-levels', 'mvcc', 'lost-update', 'write-skew'],
      steps: [
        { kind: 'lesson', ref: 'transactions-and-concurrency-control', why: 'Transactions, isolation, snapshots, lost updates and write skew.' },
        { kind: 'visualizer', ref: 'transactions-isolation', why: 'Snapshots, lost updates and write skew in PostgreSQL.' },
        { kind: 'comparison', ref: 'isolation-levels-compared', why: 'Read committed, snapshot and serializable side by side.' },
        { kind: 'exercise', ref: 'exercise-sql-double-booking', why: 'Find overlapping bookings with a self-join: the violations a write-skew race would leave behind.' },
      ],
      practice: ['databases/transactions-isolation'],
    },
    {
      id: 'locking',
      title: 'Locking and concurrent writes',
      summary:
        'Row locks and deadlocks, optimistic version checks, and choosing between them for contended rows such as seat or stock inventory.',
      concepts: ['row-locking', 'optimistic-locking', 'deadlock'],
      steps: [
        { kind: 'comparison', ref: 'optimistic-vs-pessimistic-locking', why: 'When to wait on a lock and when to retry on a conflict.' },
        { kind: 'visualizer', ref: 'locks-deadlocks', why: 'Lock waits, cycles and the victim in PostgreSQL.' },
        { kind: 'incident', ref: 'incident-postgres-deadlocks', why: 'Bursts of failed reservations caused by lock order.' },
        { kind: 'incident', ref: 'incident-migration-lock-queue', why: 'A migration waiting for its table lock behind a long transaction stops checkout: the lock queue from the modeling stage, in production.' },
        { kind: 'project', ref: 'rest-api/update-and-retire', why: 'After the earlier stages of this project (create-and-read): Optimistic locking on updates.' },
        { kind: 'project', ref: 'ferry-reservation/reserve', why: 'After the earlier stages of this project (model): Hold, confirm and cancel with consistent inventory.' },
        { kind: 'project', ref: 'ferry-reservation/concurrency', why: 'After the earlier stages of this project (expire): Races forced and then tested.' },
      ],
      practice: [],
    },
    {
      id: 'durability-replication',
      title: 'Durability, replication and partitioning',
      summary:
        'Fsync and the page cache, leaders and followers with replication lag, consistency models, failover and promotion of a replica, and hash partitioning. Replication specifics of any one database engine are not covered; the material is conceptual.',
      concepts: ['storage-and-durability', 'replication', 'consistency-models', 'hash-partitioning'],
      steps: [
        { kind: 'lesson', ref: 'hardware-memory-hierarchy-and-storage', why: 'What a durable commit requires of storage.' },
        { kind: 'lesson', ref: 'distributed-replication-consistency-and-coordination', why: 'Leaders, followers, lag and consistency models.' },
        { kind: 'lesson', ref: 'databases-failover-and-promotion', why: 'Promoting a replica: which commits can be lost, and how fencing stops two primaries.' },
        { kind: 'lesson', ref: 'databases-backup-and-pitr', why: 'Base backups, WAL archiving and point-in-time recovery, and why a replica is not a backup.' },
        { kind: 'incident', ref: 'incident-stale-reads-after-failover', why: 'Tickets reopen after a failover: acknowledged commits lost with the old primary, and recovering them without destroying the only copy.' },
        { kind: 'comparison', ref: 'replication-vs-partitioning', why: 'Copies for availability versus shards for scale.' },
        { kind: 'comparison', ref: 'acid-vs-cap-consistency', why: 'The two meanings of consistency.' },
        { kind: 'lesson', ref: 'distributed-multi-region-trade-offs', why: 'Recovery targets in numbers, one writer at a time, failover and failback.' },
      ],
      practice: ['databases/internals-operations'],
    },
    {
      id: 'performance',
      title: 'Performance, pools and reliable writes',
      summary:
        'Connection pool limits, latency and throughput, and writes that remain correct when retried: idempotency and the outbox.',
      concepts: ['db-connection-pool', 'latency-throughput', 'idempotency', 'transactional-outbox'],
      steps: [
        { kind: 'incident', ref: 'incident-hikari-pool-exhaustion', why: 'Timeouts while the database looks idle.' },
        { kind: 'visualizer', ref: 'transactional-outbox', why: 'Why a dual write fails and the outbox fixes it.' },
        { kind: 'project', ref: 'event-pipeline/outbox', why: 'The outbox row written in the business transaction.' },
        { kind: 'lesson', ref: 'system-design-storage-selection', why: 'When a second store is justified, and how derived stores stay consistent with the system of record.' },
        { kind: 'project', ref: 'ferry-reservation/recovery', why: 'Crashes and retries without double booking.' },
      ],
      practice: ['databases/internals-operations'],
    },
  ],
  advanced: ['hot-partitions', 'reconciliation', 'coordination-basics'],
  projects: [
    { ref: 'rest-api/schema', why: 'Schema and migrations.' },
    { ref: 'rest-api/update-and-retire', why: 'Optimistic locking and soft retirement.' },
    { ref: 'event-pipeline/outbox', why: 'Outbox in the business transaction.' },
    { ref: 'ferry-reservation/concurrency', why: 'Races on inventory, forced and tested.' },
    { ref: 'ferry-reservation/recovery', why: 'Idempotent recovery after a crash.' },
  ],
  capstone: { project: 'ferry-reservation', why: 'Inventory races, state machines, expiry and recovery exercise constraints, isolation, locking and idempotent writes in one database.' },
  goalId: 'database-engineering',
  boundaries: [
    'This track is for application developers who use a database. It is not database administration, internals development or a certification.',
    'Examples centre on PostgreSQL; MVCC, replication and operations are covered conceptually, with limited depth and no dedicated MVCC visualizer.',
    'The projects used here are Java and Spring services, so the examples are not database-agnostic application code.',
    'Backup is covered by one lesson (base backups, WAL archiving, point-in-time recovery). NoSQL and other store families are compared only for fit in one storage-selection lesson; their operation, server tuning and warehouse design are not covered.',
  ],
  review: {
    status: 'reviewed',
    method: 'docs',
    on: '2026-12-14',
    by: 'second-model',
    checks: ['claims'],
    fingerprint: 'f5f207e147750038',
    limitations:
      "Reviewed earlier (2026-12-12); that review's scope still applies. Part 7A added the multi-region and storage-selection lessons. An independent model checked placement, order, prerequisites and the why texts in two rounds; findings applied. No human review.",
  },
})
