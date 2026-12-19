/** Concept registry: databases. See src/domain/content/knowledge.ts. */
import { defineKnowledge } from '@/content/define'

export default defineKnowledge([
  {
    id: 'financial-invariants',
    title: 'Financial invariants (double-entry, balances that must sum, conservation)',
    aliases: [
      'double-entry bookkeeping',
      'debits equal credits',
      'conservation of money',
      'derived balance',
      'ledger invariants',
    ],
    domain: 'databases',
    summary:
      'A financial invariant is a property that must hold after every committed change: in a double-entry ledger, total debits equal total credits per transaction and currency; transfers neither create nor destroy money. They are enforced with constraints, atomic transactions and immutable entries, and balances are derived from entries.',
    modules: [
      {
        module: 'financial',
        subtopic: 'ledger-integrity',
      },
      {
        module: 'design-patterns',
        subtopic: 'applied-judgement',
      },
      {
        module: 'system-design',
        subtopic: 'full-designs',
      },
    ],
    objectives: [
      {
        id: 'fi-double-entry',
        level: 1,
        text: 'State the double-entry invariant, that debits equal credits per transaction and currency, and post journal entries for events such as top-up, fee, refund and withdrawal.',
        relevance: 'essential',
      },
      {
        id: 'fi-check',
        level: 2,
        text: 'Write a query or check that finds transactions that violate the invariant, including transactions with legs in several currencies.',
        relevance: 'expected',
      },
      {
        id: 'fi-enforce',
        level: 3,
        text: 'Explain where each invariant is enforced (constraint, atomic transaction, immutability, derived balances) and why an in-place balance column with archived entries is risky.',
        relevance: 'essential',
      },
      {
        id: 'fi-system',
        level: 4,
        text: 'Design invariants across transfers, currency conversion and hot accounts: conservation including in-transit states, per-currency balancing, and position accounts.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['money-representation', 'transaction-acid'],
    resources: [
      {
        kind: 'primer',
        id: 'financial/ledger-integrity',
      },
      {
        kind: 'flashcard',
        id: 'concept-financial-double-entry-invariant',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'financial-ledger-005',
        objective: 'fi-double-entry',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'financial-ledger-006',
        objective: 'fi-check',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'financial-ledger-004',
        objective: 'fi-enforce',
        dimensions: ['recall', 'communication'],
      },
      {
        kind: 'question',
        id: 'patterns-applied-008',
        objective: 'fi-enforce',
        dimensions: ['recall', 'communication'],
      },
      {
        kind: 'question',
        id: 'financial-ledger-007',
        objective: 'fi-system',
        dimensions: ['recall', 'communication'],
      },
      {
        kind: 'design',
        id: 'design-double-entry-ledger',
        objective: 'fi-system',
        dimensions: ['recall', 'communication'],
      },
      {
        kind: 'design',
        id: 'design-bank-transfer',
        objective: 'fi-system',
        dimensions: ['recall', 'communication'],
      },
    ],
    readings: [
      {
        title: 'Martin Fowler: Accounting Transaction',
        url: 'https://martinfowler.com/eaaDev/AccountingTransaction.html',
        kind: 'article',
      },
      {
        title: 'Designing Data-Intensive Applications (Martin Kleppmann)',
        kind: 'book',
        locator: 'Chapter 11, Stream Processing: State, Streams, and Immutability (first edition)',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: balancing per currency and position accounts against an accounting source; the DDIA locator (book not checked).',
      fingerprint: '6f3e2ad594e77175',
    },
  },
  {
    id: 'relational-integrity',
    title: 'Relational integrity: keys and constraints',
    aliases: ['primary key', 'foreign key', 'unique constraint', 'CHECK constraint', 'referential integrity'],
    domain: 'databases',
    summary:
      'Keys and constraints let the database enforce invariants itself: PRIMARY KEY and UNIQUE (backed by a unique index), FOREIGN KEY (referential integrity), NOT NULL and CHECK. Enforcement holds under concurrency, unlike an application-level check-then-insert.',
    modules: [
      {
        module: 'databases',
        subtopic: 'sql-modeling',
      },
      {
        module: 'databases',
        subtopic: 'transactions-isolation',
      },
      {
        module: 'system-design',
        subtopic: 'data-api-modeling',
      },
    ],
    objectives: [
      {
        id: 'integrity-constraint-kinds',
        level: 1,
        text: 'State what PRIMARY KEY, UNIQUE, FOREIGN KEY, NOT NULL and CHECK each guarantee.',
        relevance: 'essential',
      },
      {
        id: 'integrity-uniqueness-mechanism',
        level: 2,
        text: 'Explain that uniqueness is enforced through a unique index and what that implies, for example that a unique key on a partitioned table must include the partition key.',
        relevance: 'expected',
      },
      {
        id: 'integrity-enforce-invariants',
        level: 2,
        text: 'Use constraints and unique (including partial) indexes to enforce a business rule under concurrent requests instead of an application check.',
        relevance: 'essential',
      },
      {
        id: 'integrity-fk-cost',
        level: 3,
        text: 'Explain the locking and indexing cost of foreign keys, such as parent row locks from child inserts and the need for an index on the referencing column.',
        relevance: 'specialist',
      },
    ],
    related: ['transaction-acid', 'write-skew', 'lost-update'],
    resources: [
      {
        kind: 'primer',
        id: 'databases/sql-modeling',
      },
    ],
    assessments: [
      {
        kind: 'design',
        id: 'design-financial-reconciliation',
        objective: 'integrity-enforce-invariants',
        dimensions: ['application', 'transfer', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'databases-sql-009',
        objective: 'integrity-constraint-kinds',
        dimensions: ['recognition'],
      },
      {
        kind: 'question',
        id: 'databases-ops-004',
        objective: 'integrity-uniqueness-mechanism',
        dimensions: ['mechanism', 'recognition'],
      },
      {
        kind: 'question',
        id: 'sysdesign-modeling-006',
        objective: 'integrity-enforce-invariants',
        dimensions: ['troubleshooting', 'application'],
      },
      {
        kind: 'question',
        id: 'databases-tx-007',
        objective: 'integrity-fk-cost',
        dimensions: ['recognition', 'mechanism'],
      },
    ],
    readings: [
      {
        title: 'PostgreSQL documentation: Constraints, Foreign Keys',
        url: 'https://www.postgresql.org/docs/current/ddl-constraints.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL documentation: Table Partitioning, Limitations',
        url: 'https://www.postgresql.org/docs/current/ddl-partitioning.html',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '853f652db254d840',
      limitations:
        "Reviewed earlier (2026-12-07); that review's scope still applies. Part 7A added design assessment links only; an independent model checked that each linked design's scored criteria assess the objective. No human review.",
    },
  },
  {
    id: 'transaction-acid',
    title: 'Transactions and ACID',
    aliases: ['commit', 'rollback', 'atomicity', 'durability', 'WAL', 'write-ahead log'],
    domain: 'databases',
    summary:
      'A transaction groups statements so that they take effect together or not at all. ACID: atomicity (all or nothing), consistency (constraints hold), isolation (concurrent transactions do not interfere) and durability (committed data survives a crash, usually through a write-ahead log flushed at commit).',
    modules: [
      {
        module: 'databases',
        subtopic: 'transactions-isolation',
      },
      {
        module: 'databases',
        subtopic: 'internals-operations',
      },
      {
        module: 'spring-hibernate',
        subtopic: 'transactions',
      },
    ],
    objectives: [
      {
        id: 'acid-definitions',
        level: 1,
        text: 'Define atomicity, consistency, isolation and durability and give a failure each one protects against.',
        relevance: 'essential',
      },
      {
        id: 'acid-transaction-scope-code',
        level: 2,
        text: 'Implement a transaction scope that commits on success and rolls back and rethrows on error.',
        relevance: 'essential',
      },
      {
        id: 'acid-commit-path',
        level: 2,
        text: 'Trace what happens from UPDATE to acknowledged COMMIT: WAL write and flush, optional synchronous standby, then the reply to the client.',
        relevance: 'expected',
      },
      {
        id: 'acid-engine-differences',
        level: 4,
        text: 'Compare engine behaviours that affect atomicity before a migration, such as statement-level rollback, aborted-transaction state and error handling.',
        relevance: 'specialist',
      },
    ],
    prerequisites: ['relational-integrity'],
    related: ['isolation-levels', 'spring-transaction-boundaries', 'relational-integrity'],
    resources: [
      {
        kind: 'primer',
        id: 'databases/transactions-isolation',
      },
      {
        kind: 'primer',
        id: 'databases/internals-operations',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'databases-tx-009',
        objective: 'acid-definitions',
        dimensions: ['recognition'],
      },
      {
        kind: 'exercise',
        id: 'exercise-py-transaction-context',
        objective: 'acid-transaction-scope-code',
        dimensions: ['application'],
      },
      {
        kind: 'question',
        id: 'databases-ops-003',
        objective: 'acid-commit-path',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'databases-tx-008',
        objective: 'acid-engine-differences',
        dimensions: ['recall', 'communication', 'mechanism'],
      },
    ],
    readings: [
      {
        title: 'PostgreSQL documentation: Write-Ahead Logging (WAL)',
        url: 'https://www.postgresql.org/docs/current/wal-intro.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL documentation: Asynchronous Commit',
        url: 'https://www.postgresql.org/docs/current/wal-async-commit.html',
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
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: synchronous standbys and statement-level rollback differences between engines.',
      fingerprint: '4381da5b712b19c9',
    },
  },
  {
    id: 'isolation-levels',
    title: 'Isolation levels and read anomalies',
    aliases: [
      'READ COMMITTED',
      'REPEATABLE READ',
      'SERIALIZABLE',
      'dirty read',
      'non-repeatable read',
      'phantom read',
      'snapshot isolation',
    ],
    domain: 'databases',
    summary:
      'Isolation levels define which anomalies a transaction may observe: dirty, non-repeatable and phantom reads, plus lost update and write skew. The SQL names map to different mechanisms per product: PostgreSQL has three distinct levels (SSI at SERIALIZABLE), while Oracle SERIALIZABLE is snapshot isolation.',
    modules: [
      {
        module: 'databases',
        subtopic: 'transactions-isolation',
      },
      {
        module: 'spring-hibernate',
        subtopic: 'transactions',
      },
    ],
    objectives: [
      {
        id: 'isolation-anomalies',
        level: 1,
        text: 'Define dirty, non-repeatable and phantom reads and say what a plain read sees at READ COMMITTED in PostgreSQL and Oracle.',
        relevance: 'essential',
      },
      {
        id: 'isolation-level-behaviour',
        level: 2,
        text: 'Predict what each isolation level guarantees in PostgreSQL and Oracle, including which levels allow which anomalies.',
        relevance: 'expected',
      },
      {
        id: 'isolation-choose-and-retry',
        level: 3,
        text: 'Choose an isolation level for a rule and handle serialization and lock failures by classifying error codes and retrying the whole transaction.',
        relevance: 'expected',
      },
      {
        id: 'isolation-engine-differences',
        level: 4,
        text: 'Compare how PostgreSQL and Oracle implement isolation and statement restarts, and what changes when moving a service between them.',
        relevance: 'specialist',
      },
    ],
    prerequisites: ['transaction-acid'],
    related: ['mvcc', 'lost-update', 'write-skew'],
    resources: [
      {
        kind: 'primer',
        id: 'databases/transactions-isolation',
      },
      {
        kind: 'flashcard',
        id: 'concept-databases-mvcc-versions',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'databases-tx-004',
        objective: 'isolation-anomalies',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'databases-tx-002',
        objective: 'isolation-level-behaviour',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'spring-transactions-009',
        objective: 'isolation-choose-and-retry',
        dimensions: ['recognition', 'mechanism', 'application'],
      },
      {
        kind: 'question',
        id: 'databases-tx-006',
        objective: 'isolation-choose-and-retry',
        dimensions: ['recognition'],
      },
      {
        kind: 'question',
        id: 'databases-tx-008',
        objective: 'isolation-engine-differences',
        dimensions: ['recall', 'communication', 'mechanism'],
      },
    ],
    readings: [
      {
        title: 'PostgreSQL documentation: Transaction Isolation',
        url: 'https://www.postgresql.org/docs/current/transaction-iso.html',
        kind: 'official',
      },
      {
        title: 'A Critique of ANSI SQL Isolation Levels (Berenson et al., 1995)',
        kind: 'paper',
        locator: 'Section 4, Snapshot Isolation',
      },
    ],
    versions: [
      {
        tech: 'PostgreSQL',
        range: '9.1+',
        note: 'Three distinct levels; SERIALIZABLE uses SSI since 9.1.',
      },
      {
        tech: 'Oracle Database',
        range: '12c and later',
        note: 'READ COMMITTED and SERIALIZABLE (snapshot isolation), plus read-only transactions.',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: that Oracle SERIALIZABLE is snapshot isolation and permits write skew; the Berenson et al. section.',
      fingerprint: '7d1d52f20515a6a0',
    },
  },
  {
    id: 'mvcc',
    title: 'Multi-version concurrency control (snapshots)',
    aliases: ['snapshot', 'row versions', 'dead tuples', 'VACUUM', 'undo', 'read consistency'],
    domain: 'databases',
    summary:
      'MVCC keeps several versions of a row so readers see a consistent snapshot without blocking writers. PostgreSQL stores old versions in the heap and reclaims them with VACUUM; Oracle rebuilds old data from undo. Long transactions hold back cleanup, and in Oracle can cause a snapshot too old error (PostgreSQL removed its snapshot-too-old feature in version 17).',
    modules: [
      {
        module: 'databases',
        subtopic: 'transactions-isolation',
      },
      {
        module: 'databases',
        subtopic: 'internals-operations',
      },
      {
        module: 'databases',
        subtopic: 'indexing-plans',
      },
    ],
    objectives: [
      {
        id: 'mvcc-readers-writers',
        level: 1,
        text: 'State that under MVCC readers do not block writers and writers do not block readers, and what a plain SELECT returns while another session has an uncommitted update.',
        relevance: 'essential',
      },
      {
        id: 'mvcc-version-storage',
        level: 2,
        text: 'Explain where PostgreSQL (heap tuples, VACUUM) and Oracle (undo segments) keep old row versions and how a snapshot decides visibility.',
        relevance: 'expected',
      },
      {
        id: 'mvcc-cleanup-consequences',
        level: 3,
        text: 'Diagnose bloat, stuck visibility maps and snapshot-too-old errors (Oracle, or PostgreSQL before 17) caused by long-running transactions or an old cleanup horizon.',
        relevance: 'expected',
      },
      {
        id: 'mvcc-hot-updates',
        level: 4,
        text: 'Reason about heap-only tuple updates, fillfactor and page pruning and how index choices affect update cost.',
        relevance: 'specialist',
      },
    ],
    prerequisites: ['isolation-levels'],
    related: ['isolation-levels', 'write-skew', 'transaction-acid'],
    resources: [
      {
        kind: 'primer',
        id: 'databases/transactions-isolation',
      },
      {
        kind: 'primer',
        id: 'databases/internals-operations',
      },
      {
        kind: 'flashcard',
        id: 'concept-databases-mvcc-versions',
      },
      {
        kind: 'flashcard',
        id: 'concept-databases-xid-wraparound',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'databases-ops-009',
        objective: 'mvcc-version-storage',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'databases-tx-004',
        objective: 'mvcc-readers-writers',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'databases-ops-001',
        objective: 'mvcc-cleanup-consequences',
        dimensions: ['recognition', 'troubleshooting', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'databases-ops-007',
        objective: 'mvcc-cleanup-consequences',
        dimensions: ['recognition', 'troubleshooting', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'databases-plans-012',
        objective: 'mvcc-cleanup-consequences',
        dimensions: ['recognition', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'databases-ops-008',
        objective: 'mvcc-hot-updates',
        dimensions: ['recognition', 'mechanism'],
      },
    ],
    readings: [
      {
        title: 'PostgreSQL documentation: Concurrency Control, Introduction',
        url: 'https://www.postgresql.org/docs/current/mvcc-intro.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL documentation: Routine Vacuuming',
        url: 'https://www.postgresql.org/docs/current/routine-vacuuming.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL documentation: Heap-Only Tuples (HOT)',
        url: 'https://www.postgresql.org/docs/current/storage-hot.html',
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
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: "stuck visibility maps" as wording; the PostgreSQL 17 removal of old_snapshot_threshold was taken from release-note search results.',
      fingerprint: '2a1aa64f561017c1',
    },
  },
  {
    id: 'row-locking',
    title: 'Row locks, lock waits and deadlocks (pessimistic locking)',
    aliases: ['SELECT FOR UPDATE', 'SKIP LOCKED', 'NOWAIT', 'lock timeout', 'deadlock', 'pessimistic lock'],
    domain: 'databases',
    summary:
      'Row locks are taken by UPDATE, DELETE and SELECT FOR UPDATE, held until the transaction ends, and make conflicting writers wait. Opposite lock orders produce deadlocks, which the database breaks by aborting one transaction. NOWAIT, SKIP LOCKED and lock timeouts bound the waiting.',
    modules: [
      {
        module: 'databases',
        subtopic: 'transactions-isolation',
      },
      {
        module: 'spring-hibernate',
        subtopic: 'jpa-persistence',
      },
    ],
    objectives: [
      {
        id: 'rowlock-basics',
        level: 1,
        text: 'State when a row lock is taken and released, and what a second writer on the same row does.',
        relevance: 'essential',
      },
      {
        id: 'rowlock-choose-mechanism',
        level: 2,
        text: 'Choose FOR UPDATE, NOWAIT, SKIP LOCKED, advisory locks or a conditional update for a concurrency problem and interpret lock-timeout and NOWAIT errors.',
        relevance: 'expected',
      },
      {
        id: 'rowlock-deadlock-diagnosis',
        level: 3,
        text: 'Prevent and diagnose deadlocks with consistent lock ordering, short transactions and retries, including locks implied by foreign keys.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['transaction-acid'],
    related: ['lost-update', 'isolation-levels', 'relational-integrity'],
    alternatives: ['optimistic-locking'],
    resources: [
      {
        kind: 'primer',
        id: 'databases/transactions-isolation',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'databases-tx-010',
        objective: 'rowlock-basics',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'databases-tx-003',
        objective: 'rowlock-choose-mechanism',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'databases-tx-005',
        objective: 'rowlock-choose-mechanism',
        dimensions: ['mechanism', 'application'],
      },
      {
        kind: 'question',
        id: 'databases-tx-006',
        objective: 'rowlock-choose-mechanism',
        dimensions: ['recognition'],
      },
      {
        kind: 'incident',
        id: 'incident-postgres-deadlocks',
        objective: 'rowlock-deadlock-diagnosis',
        dimensions: ['recognition', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'databases-tx-007',
        objective: 'rowlock-deadlock-diagnosis',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'design',
        id: 'design-bank-transfer',
        objective: 'rowlock-deadlock-diagnosis',
        dimensions: ['recall', 'communication'],
      },
    ],
    readings: [
      {
        title: 'PostgreSQL documentation: Explicit Locking',
        url: 'https://www.postgresql.org/docs/current/explicit-locking.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL documentation: SELECT, The Locking Clause',
        url: 'https://www.postgresql.org/docs/current/sql-select.html',
        kind: 'official',
      },
    ],
    versions: [
      {
        tech: 'PostgreSQL',
        range: '9.5+',
        note: 'SKIP LOCKED was added in 9.5.',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: lock_timeout behaviour.',
      fingerprint: '6dc1481720da14b5',
    },
  },
  {
    id: 'lost-update',
    title: 'Lost updates in read-modify-write',
    aliases: ['read-modify-write', 'conditional update', 'atomic increment', 'overwritten update'],
    domain: 'databases',
    summary:
      'A lost update happens when two transactions read the same value, compute a new one in the application and write back, so one write silently overwrites the other. Remedies are atomic or conditional UPDATE, SELECT FOR UPDATE, a version check, or an isolation level that aborts the loser.',
    modules: [
      {
        module: 'databases',
        subtopic: 'transactions-isolation',
      },
      {
        module: 'spring-hibernate',
        subtopic: 'jpa-persistence',
      },
    ],
    objectives: [
      {
        id: 'lostupdate-definition',
        level: 1,
        text: 'Define a lost update and show the read-modify-write interleaving that causes it.',
        relevance: 'essential',
      },
      {
        id: 'lostupdate-prevent-sql',
        level: 2,
        text: 'Prevent lost updates with a guarded single-statement UPDATE and explain how READ COMMITTED re-checks the WHERE clause after a wait.',
        relevance: 'essential',
      },
      {
        id: 'lostupdate-choose-technique',
        level: 3,
        text: 'Choose among conditional update, row locks, versions and higher isolation for a lost-update risk, including edit-form conversations that span requests.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['isolation-levels'],
    related: ['row-locking', 'shared-mutable-state', 'write-skew'],
    resources: [
      {
        kind: 'primer',
        id: 'databases/transactions-isolation',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'databases-tx-011',
        objective: 'lostupdate-definition',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'databases-tx-005',
        objective: 'lostupdate-prevent-sql',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'databases-tx-003',
        objective: 'lostupdate-prevent-sql',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'spring-transactions-009',
        objective: 'lostupdate-choose-technique',
        dimensions: ['mechanism', 'application', 'recognition'],
      },
      {
        kind: 'question',
        id: 'spring-jpa-004',
        objective: 'lostupdate-choose-technique',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'design',
        id: 'design-bank-transfer',
        objective: 'lostupdate-choose-technique',
        dimensions: ['recall', 'communication'],
      },
    ],
    readings: [
      {
        title: 'Designing Data-Intensive Applications (Kleppmann)',
        kind: 'book',
        locator: 'Chapter 7, Preventing Lost Updates',
      },
      {
        title: 'PostgreSQL documentation: Transaction Isolation, Read Committed Isolation Level',
        url: 'https://www.postgresql.org/docs/current/transaction-iso.html',
        kind: 'official',
      },
    ],
    versions: [
      {
        tech: 'PostgreSQL',
        range: 'all supported versions',
        note: 'Behaviour at READ COMMITTED; REPEATABLE READ and SERIALIZABLE raise a serialization failure instead.',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: the DDIA locator (book not checked).',
      fingerprint: '98fa0736e2787d49',
    },
  },
  {
    id: 'write-skew',
    title: 'Write skew',
    aliases: ['snapshot isolation anomaly', 'phantom write', 'double booking'],
    domain: 'databases',
    summary:
      'Write skew: two transactions read overlapping data, each decides from its snapshot that a rule holds and writes a different row, so the rule is broken after both commit. Snapshot isolation (PostgreSQL REPEATABLE READ, Oracle SERIALIZABLE) permits it; SERIALIZABLE in PostgreSQL, locks or constraints prevent it.',
    modules: [
      {
        module: 'databases',
        subtopic: 'transactions-isolation',
      },
      {
        module: 'architecture-ddd',
        subtopic: 'tactical-ddd',
      },
    ],
    objectives: [
      {
        id: 'writeskew-recognise',
        level: 1,
        text: 'Define write skew and tell it from a lost update by the rows each transaction writes.',
        relevance: 'expected',
      },
      {
        id: 'writeskew-trace',
        level: 2,
        text: 'Trace an interleaving at REPEATABLE READ and predict that both transactions commit and break the invariant.',
        relevance: 'expected',
      },
      {
        id: 'writeskew-prevent',
        level: 3,
        text: 'Choose a defence (SERIALIZABLE with retry, locking the read set, constraints, or a design that collides on one row) for a rule spanning several rows.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['mvcc', 'lost-update'],
    related: ['isolation-levels', 'lost-update', 'optimistic-locking'],
    resources: [
      {
        kind: 'primer',
        id: 'databases/transactions-isolation',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'databases-tx-012',
        objective: 'writeskew-recognise',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'databases-tx-001',
        objective: 'writeskew-trace',
        dimensions: ['recognition', 'mechanism', 'application'],
      },
      {
        kind: 'question',
        id: 'arch-tactical-007',
        objective: 'writeskew-prevent',
        dimensions: ['recognition', 'application'],
      },
    ],
    readings: [
      {
        title: 'PostgreSQL documentation: Transaction Isolation',
        url: 'https://www.postgresql.org/docs/current/transaction-iso.html',
        kind: 'official',
      },
      {
        title: 'Designing Data-Intensive Applications (Kleppmann)',
        kind: 'book',
        locator: 'Chapter 7, Write Skew and Phantoms',
      },
    ],
    versions: [
      {
        tech: 'PostgreSQL',
        range: '9.1+',
        note: 'REPEATABLE READ is snapshot isolation; SERIALIZABLE uses Serializable Snapshot Isolation since 9.1.',
      },
      {
        tech: 'Oracle Database',
        range: '12c and later',
        note: 'SERIALIZABLE is snapshot isolation and permits write skew.',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: the DDIA locator; Oracle SERIALIZABLE permitting write skew.',
      fingerprint: '724b55468d2b2fa9',
    },
  },
  {
    id: 'optimistic-locking',
    title: 'Optimistic locking with version checks',
    aliases: ['@Version', 'version column', 'compare-and-set', 'ETag', 'If-Match', 'optimistic concurrency'],
    domain: 'databases',
    summary:
      'Optimistic locking takes no lock while reading: each row carries a version, and the write is UPDATE ... WHERE version = :seen. Zero rows updated signals a conflict, and the caller retries or rejects. It suits low contention and long conversations; HTTP ETag with If-Match applies the same idea.',
    modules: [
      {
        module: 'spring-hibernate',
        subtopic: 'jpa-persistence',
      },
      {
        module: 'networking-api',
        subtopic: 'http-semantics',
      },
      {
        module: 'architecture-ddd',
        subtopic: 'tactical-ddd',
      },
      {
        module: 'testing',
        subtopic: 'integration-contracts',
      },
    ],
    objectives: [
      {
        id: 'optimistic-definition',
        level: 1,
        text: 'Describe a version check on write and what a failed check means.',
        relevance: 'essential',
      },
      {
        id: 'optimistic-implement-retry',
        level: 2,
        text: 'Implement optimistic locking (JPA @Version, ETag with If-Match) and retry a conflict in a fresh transaction.',
        relevance: 'expected',
      },
      {
        id: 'optimistic-choose-scope',
        level: 3,
        text: 'Choose between optimistic and pessimistic locking and set aggregate or row boundaries so that the version check covers the invariant.',
        relevance: 'advanced',
      },
      {
        id: 'optimistic-prove-by-test',
        level: 4,
        text: 'Design a test that proves a version-protected rule holds under real concurrency on the production database.',
        relevance: 'specialist',
      },
    ],
    prerequisites: ['lost-update'],
    related: ['row-locking', 'write-skew', 'spring-transaction-boundaries'],
    alternatives: ['row-locking'],
    resources: [
      {
        kind: 'primer',
        id: 'spring-hibernate/jpa-persistence',
      },
      {
        kind: 'primer',
        id: 'networking-api/http-semantics',
      },
      {
        kind: 'flashcard',
        id: 'concept-networking-etag-conditional',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'databases-tx-013',
        objective: 'optimistic-definition',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'databases-tx-003',
        objective: 'optimistic-implement-retry',
        dimensions: ['recognition'],
      },
      {
        kind: 'question',
        id: 'spring-jpa-011',
        objective: 'optimistic-implement-retry',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'networking-http-005',
        objective: 'optimistic-implement-retry',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'spring-jpa-004',
        objective: 'optimistic-choose-scope',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'arch-tactical-007',
        objective: 'optimistic-choose-scope',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'design',
        id: 'design-bank-transfer',
        objective: 'optimistic-choose-scope',
        dimensions: ['recall', 'communication'],
      },
      {
        kind: 'question',
        id: 'testing-integration-008',
        objective: 'optimistic-prove-by-test',
        dimensions: ['recall', 'communication', 'application'],
      },
    ],
    readings: [
      {
        title: 'Hibernate ORM 6.6 User Guide: Locking (optimistic and pessimistic)',
        url: 'https://docs.hibernate.org/orm/6.6/userguide/html_single/Hibernate_User_Guide.html#locking',
        kind: 'official',
      },
      {
        title: 'RFC 9110: HTTP Semantics, If-Match',
        url: 'https://www.rfc-editor.org/rfc/rfc9110',
        kind: 'spec',
        locator: 'Section 13.1.1',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: the exact Hibernate version-check UPDATE (only the table of contents was read).',
      fingerprint: '83a679127214297a',
    },
  },
  {
    id: 'relational-model',
    title: 'Relational model: tables, rows, columns and keys',
    aliases: ['relation', 'tuple', 'attribute', 'table', 'schema', 'candidate key'],
    domain: 'databases',
    summary:
      'The relational model stores data as relations: tables of rows (tuples) whose columns (attributes) have fixed names and types, and keys identify rows and link tables. SQL follows it with differences: a table is a bag unless a key forbids duplicates, rows have no inherent order, and NULL marks a missing value.',
    modules: [
      {
        module: 'databases',
        subtopic: 'sql-modeling',
      },
    ],
    objectives: [
      {
        id: 'rm-structure',
        level: 1,
        text: 'Describe a table as rows with fixed, typed columns, and state that a SQL table is an unordered bag that keeps duplicate rows unless a key forbids them.',
        relevance: 'essential',
      },
      {
        id: 'rm-keys',
        level: 2,
        text: 'Explain what a primary key, a unique constraint and a foreign key each guarantee about rows, and which of them identifies a row and which links two tables.',
        relevance: 'essential',
      },
    ],
    prerequisites: [],
    related: ['relational-integrity', 'relational-algebra', 'transaction-acid'],
    resources: [],
    assessments: [
      {
        kind: 'question',
        id: 'databases-sql-013',
        objective: 'rm-structure',
        dimensions: ['recognition'],
      },
      {
        kind: 'question',
        id: 'databases-sql-011',
        objective: 'rm-structure',
        dimensions: ['mechanism', 'application'],
      },
      {
        kind: 'question',
        id: 'databases-sql-009',
        objective: 'rm-keys',
        dimensions: ['recognition'],
      },
    ],
    readings: [
      {
        title: 'PostgreSQL 16 documentation: Table Basics',
        url: 'https://www.postgresql.org/docs/16/ddl-basics.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL 16 documentation: Sorting Rows',
        url: 'https://www.postgresql.org/docs/16/queries-order.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL 16 documentation: Inserting Data',
        url: 'https://www.postgresql.org/docs/16/dml-insert.html',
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
        'Checked on PostgreSQL 16 Table Basics, Sorting Rows and Modifying Tables (no unique row ids, unspecified order, typed columns, ADD COLUMN gives NULL); SQLite run. Not checked: Codd and Date definitions of candidate key, surrogate versus natural key advice (judgement), text rejected by a numeric column (PostgreSQL not run).',
      fingerprint: '74e456390aec6abe',
    },
  },
  {
    id: 'relational-algebra',
    title: 'Relational algebra: selection, projection, set operations and joins',
    aliases: ['relational algebra', 'sigma pi', 'set difference', 'cartesian product', 'natural join'],
    domain: 'databases',
    summary:
      'Relational algebra is the small set of operators on relations behind SQL: selection (rows), projection (columns), union, difference, intersection, Cartesian product, join and rename. Its relations are sets, while SQL tables are bags, so SQL needs DISTINCT or UNION to match.',
    modules: [
      {
        module: 'databases',
        subtopic: 'sql-modeling',
      },
    ],
    objectives: [
      {
        id: 'ra-operators',
        level: 1,
        text: 'Name the operators selection, projection, union, difference, intersection, Cartesian product and join, and say which SQL clause or operator expresses each.',
        relevance: 'expected',
      },
      {
        id: 'ra-translate',
        level: 2,
        text: 'Translate between a relational algebra expression and a SQL query that returns the same relation, including a join with a selection and a projection.',
        relevance: 'expected',
      },
      {
        id: 'ra-bag',
        level: 2,
        text: 'Explain how SQL bag semantics differ from the set semantics of the algebra, using DISTINCT, UNION versus UNION ALL and a join on a repeated key.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['relational-model'],
    related: ['sql-joins-subqueries'],
    resources: [],
    assessments: [
      {
        kind: 'question',
        id: 'databases-sql-010',
        objective: 'ra-operators',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'databases-sql-014',
        objective: 'ra-translate',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'databases-sql-011',
        objective: 'ra-bag',
        dimensions: ['mechanism', 'application'],
      },
    ],
    readings: [
      {
        title: 'PostgreSQL 16 documentation: Combining Queries (UNION, INTERSECT, EXCEPT)',
        url: 'https://www.postgresql.org/docs/16/queries-union.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL 16 documentation: Table Expressions (joined tables)',
        url: 'https://www.postgresql.org/docs/16/queries-table-expressions.html',
        kind: 'official',
      },
      {
        title: 'Wikipedia: Relational algebra',
        url: 'https://en.wikipedia.org/wiki/Relational_algebra',
        kind: 'article',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'SQL mapping of the operators checked on PostgreSQL 16 UNION and joined-table pages and by running the queries in SQLite 3.39. Algebra notation and the definition of join as product plus selection rest on Wikipedia and common usage, not a textbook; intersection and difference semantics with NULLs not checked.',
      fingerprint: '24c6dfd99d3a773b',
    },
  },
  {
    id: 'sql-dml-basics',
    title: 'SQL queries and data changes: SELECT, INSERT, UPDATE, DELETE',
    aliases: ['SELECT WHERE ORDER BY', 'DML', 'INSERT', 'UPDATE', 'DELETE', 'clause evaluation order', 'affected rows'],
    domain: 'databases',
    summary:
      'SELECT reads rows that satisfy a WHERE condition, in an order only ORDER BY guarantees, and its clauses are evaluated in a fixed logical order that differs from the written order. INSERT, UPDATE and DELETE change rows, and an UPDATE or DELETE without WHERE applies to every row.',
    modules: [
      {
        module: 'databases',
        subtopic: 'sql-modeling',
      },
    ],
    objectives: [
      {
        id: 'sdb-select',
        level: 1,
        text: 'Write a SELECT with WHERE, ORDER BY and LIMIT, combine conditions with AND, OR and NOT, and state the logical order in which the clauses are evaluated.',
        relevance: 'essential',
      },
      {
        id: 'sdb-modify',
        level: 2,
        text: 'Write INSERT, UPDATE and DELETE statements with a WHERE clause, predict the rows each affects including defaults and multi-row inserts, and avoid changing all rows by accident.',
        relevance: 'essential',
      },
    ],
    prerequisites: ['relational-model'],
    related: ['transaction-acid', 'relational-integrity'],
    resources: [],
    assessments: [
      {
        kind: 'question',
        id: 'databases-sql-007',
        objective: 'sdb-select',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'databases-sql-012',
        objective: 'sdb-select',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'databases-sql-015',
        objective: 'sdb-modify',
        dimensions: ['mechanism', 'application'],
      },
      {
        kind: 'exercise',
        id: 'exercise-sql-dedupe',
        objective: 'sdb-modify',
        dimensions: ['application'],
      },
    ],
    readings: [
      {
        title: 'PostgreSQL 16 documentation: Inserting Data',
        url: 'https://www.postgresql.org/docs/16/dml-insert.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL 16 documentation: Updating Data',
        url: 'https://www.postgresql.org/docs/16/dml-update.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL 16 documentation: Deleting Data',
        url: 'https://www.postgresql.org/docs/16/dml-delete.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL 16 documentation: Sorting Rows',
        url: 'https://www.postgresql.org/docs/16/queries-order.html',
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
        'PostgreSQL 16 Updating and Deleting Data pages fetched (no WHERE changes all rows); Sorting Rows page for unspecified order. Counts and defaults run in SQLite. Not checked: the INSERT page, the logical clause order (taken from the reviewed item databases-sql-007), PostgreSQL command tags.',
      fingerprint: 'c8deebe24e7d8170',
    },
  },
  {
    id: 'sql-joins-subqueries',
    title: 'Joins and subqueries',
    aliases: [
      'inner join',
      'left join',
      'cross join',
      'self join',
      'anti-join',
      'EXISTS',
      'IN subquery',
      'correlated subquery',
      'join fan-out',
    ],
    domain: 'databases',
    summary:
      'A join combines rows of two tables that satisfy a condition: inner keeps matching pairs, outer joins also keep unmatched rows with NULLs, cross returns every pair. A subquery nests a query in another and can be correlated with the outer row. Repeated keys multiply join rows, and NOT IN misbehaves with NULLs.',
    modules: [
      {
        module: 'databases',
        subtopic: 'sql-modeling',
      },
    ],
    objectives: [
      {
        id: 'sjq-join-types',
        level: 1,
        text: 'Choose between inner, left, full and cross joins for a requirement, and predict how many rows each returns when keys repeat.',
        relevance: 'essential',
      },
      {
        id: 'sjq-outer-filter',
        level: 2,
        text: 'Explain why a condition in ON differs from one in WHERE for an outer join, and find a join that multiplies rows and inflates a COUNT or SUM.',
        relevance: 'essential',
      },
      {
        id: 'sjq-subqueries',
        level: 2,
        text: 'Use scalar, IN and EXISTS subqueries, including correlated ones, and explain why NOT IN over a NULL returns no rows while NOT EXISTS does not.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['relational-algebra', 'sql-dml-basics'],
    related: ['sql-aggregation-null', 'query-execution-plans'],
    resources: [],
    assessments: [
      {
        kind: 'question',
        id: 'databases-sql-016',
        objective: 'sjq-join-types',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'databases-sql-004',
        objective: 'sjq-outer-filter',
        dimensions: ['mechanism', 'application'],
      },
      {
        kind: 'question',
        id: 'databases-sql-011',
        objective: 'sjq-join-types',
        dimensions: ['mechanism', 'application'],
      },
      {
        kind: 'exercise',
        id: 'exercise-sql-revenue-per-customer',
        objective: 'sjq-outer-filter',
        dimensions: ['application'],
      },
      {
        kind: 'question',
        id: 'databases-sql-002',
        objective: 'sjq-subqueries',
        dimensions: ['troubleshooting'],
      },
      {
        kind: 'exercise',
        id: 'exercise-sql-never-paid',
        objective: 'sjq-subqueries',
        dimensions: ['application'],
      },
      {
        kind: 'exercise',
        id: 'exercise-sql-not-in-null',
        objective: 'sjq-subqueries',
        dimensions: ['application', 'troubleshooting'],
      },
    ],
    readings: [
      {
        title: 'PostgreSQL 16 documentation: Joined Tables',
        url: 'https://www.postgresql.org/docs/16/queries-table-expressions.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL 16 documentation: Subquery Expressions',
        url: 'https://www.postgresql.org/docs/16/functions-subquery.html',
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
        'Join row counts and ON versus WHERE re-run in SQLite 3.39. PostgreSQL 16 Subquery Expressions page fetched (NOT IN yields null when the list holds null; EXISTS may refer to the outer query). Joined Tables page not re-read; full and right join behaviour in PostgreSQL not run.',
      fingerprint: '7cd162c44934de13',
    },
  },
  {
    id: 'sql-aggregation-null',
    title: 'Aggregation, GROUP BY and NULL semantics',
    aliases: [
      'GROUP BY',
      'HAVING',
      'COUNT(*) versus COUNT(column)',
      'three-valued logic',
      'IS NULL',
      'COALESCE',
      'NOT IN with NULL',
    ],
    domain: 'databases',
    summary:
      'Aggregates collapse groups of rows into one value: COUNT(*) counts rows, COUNT(column) and most other aggregates skip NULLs, and WHERE filters rows before grouping while HAVING filters groups after. NULL means unknown, so comparisons with it yield unknown and a WHERE keeps only true.',
    modules: [
      {
        module: 'databases',
        subtopic: 'sql-modeling',
      },
    ],
    objectives: [
      {
        id: 'san-aggregates',
        level: 1,
        text: 'Group rows with GROUP BY and apply COUNT, SUM and AVG, stating the difference between COUNT(*), COUNT(column) and COUNT(DISTINCT column) and between WHERE and HAVING.',
        relevance: 'essential',
      },
      {
        id: 'san-null',
        level: 2,
        text: 'Predict the result of comparisons, aggregates and NOT IN when NULL is present, and write the correct test with IS NULL, IS DISTINCT FROM or COALESCE.',
        relevance: 'essential',
      },
    ],
    prerequisites: ['sql-dml-basics'],
    related: ['sql-joins-subqueries'],
    resources: [],
    assessments: [
      {
        kind: 'question',
        id: 'databases-sql-017',
        objective: 'san-aggregates',
        dimensions: ['mechanism', 'application'],
      },
      {
        kind: 'exercise',
        id: 'exercise-sql-status-pivot',
        objective: 'san-aggregates',
        dimensions: ['application'],
      },
      {
        kind: 'question',
        id: 'databases-sql-002',
        objective: 'san-null',
        dimensions: ['troubleshooting'],
      },
      {
        kind: 'question',
        id: 'databases-sql-006',
        objective: 'san-null',
        dimensions: ['mechanism', 'application'],
      },
      {
        kind: 'exercise',
        id: 'exercise-sql-not-in-null',
        objective: 'san-null',
        dimensions: ['application', 'troubleshooting'],
      },
    ],
    readings: [
      {
        title: 'PostgreSQL 16 documentation: Aggregate Functions',
        url: 'https://www.postgresql.org/docs/16/functions-aggregate.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL 16 documentation: Comparison Functions and Operators (NULL, IS DISTINCT FROM)',
        url: 'https://www.postgresql.org/docs/16/functions-comparison.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL 16 documentation: Grouping and HAVING',
        url: 'https://www.postgresql.org/docs/16/queries-table-expressions.html',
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
        'Aggregate results with NULLs and HAVING re-run in SQLite 3.39; rules (COUNT star, skip NULL, SUM of nothing) from the PostgreSQL 16 aggregate page as quoted by the author, and the subquery page re-fetched for NOT IN. IS DISTINCT FROM and Oracle empty-string claims rest on existing reviewed items. PostgreSQL not run.',
      fingerprint: '5823f974605bb64c',
    },
  },
  {
    id: 'normalization',
    title: 'Normalization and denormalization',
    aliases: [
      'normal forms',
      '1NF 2NF 3NF',
      'functional dependency',
      'update anomaly',
      'insert anomaly',
      'delete anomaly',
      'denormalization',
    ],
    domain: 'databases',
    summary:
      'Normalization organizes tables so that each fact is stored once, guided by functional dependencies between columns. It prevents update, insertion and deletion anomalies. Denormalization copies facts back on purpose for read performance and then must keep the copies consistent.',
    modules: [
      {
        module: 'databases',
        subtopic: 'sql-modeling',
      },
    ],
    objectives: [
      {
        id: 'nrm-anomalies',
        level: 1,
        text: 'Explain update, insertion and deletion anomalies in a table that mixes facts, identify the partial or transitive dependency that causes them, and split the table.',
        relevance: 'essential',
      },
      {
        id: 'nrm-denorm',
        level: 3,
        text: 'Decide when to denormalize or store semi-structured data, such as EAV versus JSONB, and name who keeps the redundant copies consistent.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['relational-model', 'relational-integrity'],
    related: ['sql-joins-subqueries'],
    resources: [
      {
        kind: 'primer',
        id: 'databases/sql-modeling',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'databases-sql-018',
        objective: 'nrm-anomalies',
        dimensions: ['mechanism', 'application'],
      },
      {
        kind: 'question',
        id: 'databases-sql-008',
        objective: 'nrm-denorm',
        dimensions: ['application', 'communication'],
      },
    ],
    readings: [
      {
        title: 'Microsoft Learn: Database normalization description',
        url: 'https://learn.microsoft.com/en-us/office/troubleshoot/access/database-normalization-description',
        kind: 'article',
      },
      {
        title: 'An Introduction to Database Systems (C. J. Date)',
        kind: 'book',
        locator: 'Chapters on functional dependencies and further normalization',
      },
    ],
    review: {
      status: 'draft',
      method: 'reasoning',
      on: '2026-12-07',
      by: 'second-model',
      limitations:
        'Stays draft. Microsoft Learn page fetched: it supports redundancy, the insertion problem and third normal form but is informal about first and second normal form. The formal partial-dependency definition of 2NF, BCNF and the Date chapter were not checked against an authoritative source.',
    },
  },
  {
    id: 'database-indexes',
    title: 'Database indexes: what they are, types and design',
    aliases: ['B-tree index', 'composite index', 'partial index', 'covering index', 'selectivity', 'index write cost'],
    domain: 'databases',
    summary:
      'An index is a separate sorted structure, usually a B-tree, that lets the database find rows by value without scanning the table, at the cost of space and work on every write. The planner decides per query whether to use it, and column order, selectivity and expressions on the column decide whether it helps.',
    modules: [
      {
        module: 'databases',
        subtopic: 'indexing-plans',
      },
    ],
    objectives: [
      {
        id: 'idx-what',
        level: 1,
        text: 'Explain what an index is and how it speeds a lookup, and state its costs on INSERT, UPDATE and DELETE and that the planner chooses whether to use it.',
        relevance: 'essential',
      },
      {
        id: 'idx-types',
        level: 2,
        text: 'Choose an index type for an access pattern: B-tree, hash, partial, covering or one of the specialised types such as GIN and BRIN.',
        relevance: 'expected',
      },
      {
        id: 'idx-design',
        level: 2,
        text: 'Design a composite or partial index with equality columns before range columns, and explain why a function on the column or a low-selectivity predicate defeats it.',
        relevance: 'essential',
      },
    ],
    prerequisites: ['relational-model'],
    related: ['query-execution-plans'],
    resources: [
      {
        kind: 'primer',
        id: 'databases/indexing-plans',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'databases-plans-013',
        objective: 'idx-what',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'databases-plans-004',
        objective: 'idx-types',
        dimensions: ['recognition'],
      },
      {
        kind: 'question',
        id: 'databases-plans-002',
        objective: 'idx-design',
        dimensions: ['mechanism', 'application'],
      },
      {
        kind: 'question',
        id: 'databases-plans-008',
        objective: 'idx-design',
        dimensions: ['application'],
      },
    ],
    readings: [
      {
        title: 'PostgreSQL 16 documentation: Indexes, Introduction',
        url: 'https://www.postgresql.org/docs/16/indexes-intro.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL 16 documentation: Using EXPLAIN',
        url: 'https://www.postgresql.org/docs/16/using-explain.html',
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
        'PostgreSQL 16 Indexes Introduction, Index Types and Multicolumn Indexes pages fetched: overhead on writes, planner choice, hash equality only, anchored LIKE needs operator class, BRIN and GIN purpose, column-order rule. SQLite plans run. Not checked: BRIN being tiny, covering and partial index pages, PostgreSQL itself.',
      fingerprint: '8a330aec00a48457',
    },
  },
  {
    id: 'query-execution-plans',
    title: 'Query execution: logical clause order, EXPLAIN and join algorithms',
    aliases: [
      'EXPLAIN ANALYZE',
      'query plan',
      'sequential scan',
      'index scan',
      'nested loop',
      'hash join',
      'merge join',
      'planner statistics',
    ],
    domain: 'databases',
    summary:
      'A query is parsed, planned and executed: the planner picks scan and join methods as a tree of plan nodes from table statistics, and EXPLAIN shows that tree with estimates. EXPLAIN ANALYZE runs the query and adds actual rows and time, so the gap between estimate and actual points to the cause.',
    modules: [
      {
        module: 'databases',
        subtopic: 'indexing-plans',
      },
    ],
    objectives: [
      {
        id: 'qe-order',
        level: 1,
        text: 'State the logical order in which the clauses of a SELECT are evaluated and use it to explain why an alias or window result cannot be used in WHERE.',
        relevance: 'essential',
      },
      {
        id: 'qe-explain',
        level: 2,
        text: 'Read an EXPLAIN (ANALYZE) plan: find the scan and join nodes, compare estimated with actual rows, and name likely causes such as stale statistics, a type mismatch or a missing index.',
        relevance: 'essential',
      },
      {
        id: 'qe-joins',
        level: 3,
        text: 'Explain when the planner chooses a nested loop, hash join or merge join, and what makes each one the right or wrong choice.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['database-indexes', 'sql-joins-subqueries'],
    related: [],
    resources: [
      {
        kind: 'primer',
        id: 'databases/indexing-plans',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'databases-sql-007',
        objective: 'qe-order',
        dimensions: ['mechanism'],
      },
      {
        kind: 'question',
        id: 'databases-plans-001',
        objective: 'qe-explain',
        dimensions: ['application', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'databases-plans-009',
        objective: 'qe-explain',
        dimensions: ['troubleshooting'],
      },
      {
        kind: 'question',
        id: 'databases-plans-010',
        objective: 'qe-explain',
        dimensions: ['troubleshooting', 'transfer'],
      },
      {
        kind: 'question',
        id: 'databases-plans-003',
        objective: 'qe-joins',
        dimensions: ['mechanism'],
      },
    ],
    readings: [
      {
        title: 'PostgreSQL 16 documentation: Using EXPLAIN',
        url: 'https://www.postgresql.org/docs/16/using-explain.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL 16 documentation: Indexes, Introduction',
        url: 'https://www.postgresql.org/docs/16/indexes-intro.html',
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
        'PostgreSQL 16 Using EXPLAIN fetched (estimated versus actual rows, EXPLAIN ANALYZE runs the query and BEGIN/ROLLBACK). Join algorithm descriptions, cast causing a scan and clause order come from reviewed primer and items, not re-fetched. Planner cost model, statistics targets and PostgreSQL plans were not run.',
      fingerprint: 'dfb5aef50d31edc8',
    },
  },
  {
    id: 'online-schema-migration',
    title: 'Online schema migration (expand and contract, lock queues, backfills)',
    aliases: [
      'zero-downtime migration',
      'expand and contract',
      'parallel change',
      'lock queue',
      'lock_timeout',
      'backfill',
      'NOT VALID constraint',
      'CREATE INDEX CONCURRENTLY',
    ],
    domain: 'databases',
    summary:
      'Changing the schema of a database that serves traffic, without an outage. Every step must work with the application versions running at that moment, take its locks only briefly, and fail fast instead of queueing. Breaking changes become expand, migrate and contract steps; large data movements become throttled batches.',
    modules: [
      { module: 'databases', subtopic: 'migrations' },
      { module: 'databases', subtopic: 'internals-operations' },
    ],
    objectives: [
      {
        id: 'osm-compat',
        level: 2,
        text: 'Explain why a schema change must work with the old and new application versions during a rolling deployment, and split a breaking change into expand, migrate and contract steps.',
        relevance: 'essential',
      },
      {
        id: 'osm-locks',
        level: 3,
        text: 'Predict which table lock a DDL statement needs, explain how a DDL statement waiting for its lock blocks later queries, and protect each step with lock_timeout and retry.',
        relevance: 'essential',
      },
      {
        id: 'osm-steps',
        level: 3,
        text: 'Choose non-blocking forms for common changes: concurrent index builds, constraints added NOT VALID and validated later, and backfills in small, resumable, throttled batches.',
        relevance: 'expected',
      },
      {
        id: 'osm-tooling',
        level: 2,
        text: 'Run a migration tool safely: never edit applied scripts, keep non-transactional steps separate, and keep long data movements out of application startup.',
        relevance: 'expected',
      },
      {
        id: 'osm-diagnose',
        level: 3,
        text: 'Diagnose a stalled migration from pg_stat_activity, pg_locks and pg_blocking_pids, restore service, and remove the cause.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['transaction-acid', 'row-locking'],
    related: ['mvcc', 'database-indexes', 'relational-integrity'],
    resources: [{ kind: 'primer', id: 'databases/migrations' }],
    assessments: [
      { kind: 'question', id: 'databases-migrations-001', objective: 'osm-compat', dimensions: ['application'] },
      { kind: 'question', id: 'databases-migrations-004', objective: 'osm-compat', dimensions: ['application'] },
      { kind: 'question', id: 'databases-migrations-040', objective: 'osm-locks', dimensions: ['application'] },
      { kind: 'question', id: 'databases-migrations-009', objective: 'osm-locks', dimensions: ['mechanism', 'transfer', 'communication'] },
      { kind: 'question', id: 'databases-migrations-003', objective: 'osm-steps', dimensions: ['recall', 'application', 'communication'] },
      { kind: 'question', id: 'databases-migrations-005', objective: 'osm-steps', dimensions: ['application'] },
      { kind: 'question', id: 'databases-migrations-002', objective: 'osm-tooling', dimensions: ['application'] },
      { kind: 'question', id: 'databases-migrations-006', objective: 'osm-tooling', dimensions: ['recognition'] },
      { kind: 'question', id: 'databases-migrations-007', objective: 'osm-tooling', dimensions: ['application'] },
      { kind: 'question', id: 'databases-migrations-008', objective: 'osm-diagnose', dimensions: ['troubleshooting', 'communication'] },
      { kind: 'incident', id: 'incident-migration-lock-queue', objective: 'osm-diagnose', dimensions: ['recognition', 'troubleshooting'] },
    ],
    readings: [
      { title: 'PostgreSQL 17 documentation: Explicit Locking, Table-Level Locks', url: 'https://www.postgresql.org/docs/17/explicit-locking.html', kind: 'official' },
      { title: 'PostgreSQL 17 documentation: ALTER TABLE', url: 'https://www.postgresql.org/docs/17/sql-altertable.html', kind: 'official' },
      { title: 'Martin Fowler: ParallelChange', url: 'https://martinfowler.com/bliki/ParallelChange.html', kind: 'article' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '81d668af595fa605',
      limitations:
        "Reviewed earlier (2026-12-11); that review's scope still applies. P7B.6 added links to the new Incident Lab scenarios only. An independent model re-checked each addition for accuracy, fit and order. No human review.",
    },
  },
  {
    id: 'database-backup-recovery',
    title: 'Database backup and point-in-time recovery',
    aliases: [
      'backup and restore',
      'PITR',
      'point-in-time recovery',
      'pg_basebackup',
      'pg_dump',
      'WAL archiving',
      'restore_command',
      'recovery_target_time',
      'RPO and RTO',
      'restore drill',
    ],
    domain: 'databases',
    summary:
      'A backup is a copy from which a database can be rebuilt as it was at an earlier moment. Logical dumps copy definitions and rows; physical base backups plus archived WAL can be replayed to any chosen point. Replication is not a backup: it copies a mistaken DELETE too. A backup counts only once a restore has been run and checked.',
    modules: [
      { module: 'databases', subtopic: 'internals-operations' },
      { module: 'sre', subtopic: 'incident-recovery' },
    ],
    objectives: [
      {
        id: 'dbr-kinds',
        level: 2,
        text: 'Contrast logical backups (pg_dump) with physical base backups (pg_basebackup) plus WAL, and explain why replicas and failover do not protect against a mistaken change.',
        relevance: 'essential',
      },
      {
        id: 'dbr-pitr',
        level: 3,
        text: 'Restore to a point in time: base backup, archived WAL, restore_command, a recovery target (time or LSN), recovery.signal, and the new timeline that recovery creates.',
        relevance: 'expected',
      },
      {
        id: 'dbr-rpo-rto',
        level: 3,
        text: 'Compute the recovery point and recovery time a backup design gives (archive delay, base backup age, WAL volume and replay rate) and set WAL retention for the restore window needed.',
        relevance: 'expected',
      },
      {
        id: 'dbr-verify',
        level: 3,
        text: 'Verify a restore beyond "the server starts": business invariants, counts against known totals, referential checks, and recovery into a separate environment that cannot write to production.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['transaction-acid', 'replication'],
    related: ['financial-invariants', 'online-schema-migration'],
    resources: [
      { kind: 'primer', id: 'sre/incident-recovery' },
      { kind: 'flashcard', id: 'concept-sre-restore-testing' },
    ],
    assessments: [
      { kind: 'question', id: 'databases-ops-016', objective: 'dbr-kinds', dimensions: ['mechanism', 'application'] },
      { kind: 'question', id: 'databases-ops-013', objective: 'dbr-verify', dimensions: ['application', 'troubleshooting', 'communication'] },
      { kind: 'question', id: 'databases-ops-014', objective: 'dbr-pitr', dimensions: ['recognition', 'mechanism'] },
      { kind: 'question', id: 'sre-incidents-002', objective: 'dbr-rpo-rto', dimensions: ['recognition'] },
      { kind: 'question', id: 'sre-incidents-007', objective: 'dbr-rpo-rto', dimensions: ['application'] },
    ],
    readings: [
      { title: 'PostgreSQL 17 documentation: Continuous Archiving and Point-in-Time Recovery (PITR)', url: 'https://www.postgresql.org/docs/17/continuous-archiving.html', kind: 'official' },
      { title: 'PostgreSQL 17 documentation: Recovery Target settings', url: 'https://www.postgresql.org/docs/17/runtime-config-wal.html#RUNTIME-CONFIG-WAL-RECOVERY-TARGET', kind: 'official' },
      { title: 'PostgreSQL 17 documentation: pg_basebackup', url: 'https://www.postgresql.org/docs/17/app-pgbasebackup.html', kind: 'official' },
      { title: 'PostgreSQL 17 documentation: SQL Dump (pg_dump)', url: 'https://www.postgresql.org/docs/17/backup-dump.html', kind: 'official' },
    ],
    versions: [
      { tech: 'PostgreSQL', range: '12+', note: 'recovery.signal and recovery settings in postgresql.conf replaced recovery.conf in 12. The restore in docs/verification/part7b/backup-pitr.md ran on 17.2.' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked by an independent model against the PostgreSQL 17 docs, curl, dig and OpenSSL docs, RFC 8446, the HikariCP README, the Avro spec, Confluent compatibility docs and Kafka 4.2 docs; exhibits matched to the recorded local runs and arithmetic recomputed. Findings applied, re-reviewed. No human review. Part 9A replaced a wrong dbr-kinds mapping with draft item databases-ops-016; not re-reviewed.',
      fingerprint: 'a4b1b39bad37b18b',
    },
  },
  {
    id: 'storage-selection',
    title: 'Choosing storage for a system',
    aliases: [
      'storage selection',
      'database selection',
      'polyglot persistence',
      'SQL versus NoSQL',
      'system of record',
    ],
    domain: 'databases',
    summary: 'Storage is chosen from access patterns, volumes, consistency needs and operating cost, not by fashion. One store is the system of record for each piece of data; every additional store, such as a search index, cache or analytical copy, must serve an access pattern the record cannot, and is derived from it and rebuildable.',
    modules: [
      {
        module: 'system-design',
        subtopic: 'data-api-modeling',
      },
    ],
    objectives: [
      {
        id: 'ss-fit',
        level: 2,
        text: 'Match a store family (relational, key-value, document, wide-column, search index, time-series, object storage, log) to an access pattern, and say where each fits poorly.',
        relevance: 'essential',
      },
      {
        id: 'ss-choose',
        level: 3,
        text: 'Choose storage for a system from its access patterns, volumes, consistency needs and operating constraints, and justify every additional store by a need the existing ones cannot meet.',
        relevance: 'expected',
      },
      {
        id: 'ss-derived',
        level: 3,
        text: 'Keep derived stores consistent with one system of record: feed them without dual writes, order writes across stores without a shared transaction, and rebuild them from the record.',
        relevance: 'expected',
      },
    ],
    prerequisites: [
      'relational-model',
      'database-indexes',
    ],
    related: [
      'transactional-outbox',
      'replication',
      'hash-partitioning',
    ],
    resources: [
      {
        kind: 'primer',
        id: 'system-design/data-api-modeling',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'sysdesign-modeling-012',
        objective: 'ss-derived',
        dimensions: [
          'recognition',
          'application',
        ],
      },
      {
        kind: 'question',
        id: 'sysdesign-modeling-014',
        objective: 'ss-fit',
        dimensions: [
          'recognition',
          'application',
        ],
      },
      {
        kind: 'question',
        id: 'sysdesign-modeling-003',
        objective: 'ss-choose',
        dimensions: [
          'application',
          'communication',
        ],
      },
      {
        kind: 'question',
        id: 'sysdesign-modeling-013',
        objective: 'ss-choose',
        dimensions: [
          'transfer',
          'application',
        ],
      },
    ],
    readings: [
      {
        title: 'Martin Kleppmann, Designing Data-Intensive Applications (1st edition)',
        kind: 'book',
        locator: 'Chapters 2, 3 and 11, and the Part III introduction',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '24dff2c586bcfe98',
      limitations:
        "Part 7A. An independent model checked the objectives, levels and assessment mappings against the linked items (014 for ss-fit, 003 and 013 for ss-choose, 012 for ss-derived) and the DDIA reading from model knowledge. Findings applied and re-checked. No human review.",
    },
  },
])
