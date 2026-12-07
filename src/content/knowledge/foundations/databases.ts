/**
 * Foundations checklist: databases.
 *
 * The audit records what the content offered before Part 4 (2026-12-07). It was produced by a
 * model reading the content index and the items, and spot-checked by the maintainer; coverage
 * levels are editorial judgements. `concepts` lists the registry entries that now model a topic.
 */
import { defineFoundations } from '@/content/define'

export default defineFoundations('databases', [
  {
    id: 'relational-model',
    title: 'Relational model',
    audit: {
      coverage: 'advanced-only',
      found: [
        { kind: 'question', id: 'databases-sql-008' },
        { kind: 'primer', id: 'databases/sql-modeling' },
      ],
      note: 'Relations, tuples, keys and set semantics are assumed; the primer gives a paragraph on relational design and only the advanced EAV/JSONB case uses it.',
    },
    concepts: ['relational-model'],
  },
  {
    id: 'tables-rows-and-columns',
    title: 'Tables, rows and columns',
    audit: {
      coverage: 'none',
      found: [],
      note: 'Data types, column definitions and what a row is are never assessed or explained; SQL exercises use tables but do not teach them.',
    },
    concepts: ['relational-model'],
  },
  {
    id: 'primary-keys',
    title: 'Primary keys',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'databases-ops-004' },
        { kind: 'primer', id: 'databases/sql-modeling' },
        { kind: 'exercise', id: 'exercise-sql-dedupe' },
      ],
      note: 'Primary keys appear on partitioned tables and in a dedupe exercise; key choice (natural versus surrogate), uniqueness and NOT NULL guarantees are not assessed.',
    },
    concepts: ['relational-integrity'],
  },
  {
    id: 'foreign-keys',
    title: 'Foreign keys',
    audit: {
      coverage: 'advanced-only',
      found: [
        { kind: 'question', id: 'databases-tx-007' },
        { kind: 'question', id: 'arch-boundaries-007' },
        { kind: 'primer', id: 'databases/sql-modeling' },
      ],
      note: 'Foreign keys are assumed background (locking by an uncommitted child insert, dropping FKs when splitting a database); referential actions and the basic idea have no direct item.',
    },
    concepts: ['relational-integrity'],
  },
  {
    id: 'constraints',
    title: 'Constraints',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'databases-sql-006' },
        { kind: 'question', id: 'databases-ops-004' },
        { kind: 'question', id: 'databases-migrations-040' },
        { kind: 'primer', id: 'databases/sql-modeling' },
      ],
      note: 'The primer lists PK, FK, UNIQUE, CHECK and NOT NULL, and a few items touch unique/CHECK; no item assesses what each constraint enforces or deferrable checks.',
    },
    concepts: ['relational-integrity'],
  },
  {
    id: 'relational-algebra',
    title: 'Relational algebra',
    audit: {
      coverage: 'none',
      found: [],
      note: 'Selection, projection, union, difference and join as algebra operators are absent.',
    },
    concepts: ['relational-algebra'],
  },
  {
    id: 'select-insert-update-delete',
    title: 'SELECT, INSERT, UPDATE and DELETE',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'databases-sql-007' },
        { kind: 'question', id: 'databases-tx-005' },
        { kind: 'question', id: 'databases-sql-001' },
        { kind: 'primer', id: 'databases/sql-modeling' },
        { kind: 'exercise', id: 'exercise-sql-never-paid' },
        { kind: 'exercise', id: 'exercise-sql-dedupe' },
        { kind: 'exercise', id: 'exercise-sql-upsert-counters' },
        { kind: 'exercise', id: 'exercise-sql-latest-order' },
      ],
      note: 'SELECT clause order and several query exercises are covered, plus conditional UPDATE, DELETE and upsert exercises; basic INSERT/UPDATE/DELETE syntax and WHERE semantics are not assessed in questions.',
    },
    concepts: ['sql-dml-basics'],
  },
  {
    id: 'joins',
    title: 'Joins',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'databases-sql-004' },
        { kind: 'question', id: 'databases-plans-003' },
        { kind: 'question', id: 'databases-plans-009' },
        { kind: 'primer', id: 'databases/sql-modeling' },
        { kind: 'primer', id: 'databases/indexing-plans' },
        { kind: 'flashcard', id: 'concept-databases-join-algorithms' },
        { kind: 'exercise', id: 'exercise-sql-never-paid' },
        { kind: 'exercise', id: 'exercise-sql-revenue-per-customer' },
        { kind: 'exercise', id: 'exercise-sql-double-booking' },
      ],
      note: 'LEFT join with filters/NULLs and join algorithms are covered; inner versus cross join, self joins and join cardinality have no direct question.',
    },
    concepts: ['sql-joins-subqueries'],
  },
  {
    id: 'aggregation',
    title: 'Aggregation',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'databases-sql-004' },
        { kind: 'question', id: 'databases-sql-005' },
        { kind: 'question', id: 'databases-sql-001' },
        { kind: 'primer', id: 'databases/sql-modeling' },
        { kind: 'exercise', id: 'exercise-sql-revenue-per-customer' },
        { kind: 'exercise', id: 'exercise-sql-month-over-month' },
        { kind: 'exercise', id: 'exercise-sql-status-pivot' },
      ],
      note: 'COUNT with outer joins, GROUP BY exercises and window aggregates are covered; HAVING, COUNT(*) versus COUNT(col) and DISTINCT are not directly assessed.',
    },
    concepts: ['sql-aggregation-null'],
  },
  {
    id: 'null-semantics',
    title: 'NULL semantics',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'databases-sql-002' },
        { kind: 'question', id: 'databases-sql-004' },
        { kind: 'question', id: 'databases-sql-006' },
        { kind: 'primer', id: 'databases/sql-modeling' },
        { kind: 'exercise', id: 'exercise-sql-not-in-null' },
      ],
      note: 'Three-valued logic, NOT IN with NULL, NULLs in outer joins and Oracle empty-string behaviour are covered; NULL in aggregates and unique constraints are less direct.',
    },
    concepts: ['sql-aggregation-null'],
  },
  {
    id: 'subqueries',
    title: 'Subqueries',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'databases-sql-002' },
        { kind: 'question', id: 'databases-sql-003' },
        { kind: 'primer', id: 'databases/sql-modeling' },
        { kind: 'exercise', id: 'exercise-sql-never-paid' },
        { kind: 'exercise', id: 'exercise-sql-latest-order' },
      ],
      note: 'NOT IN subquery pitfalls and CTE use are assessed; correlated subqueries, EXISTS versus IN and scalar subqueries lack a dedicated item.',
    },
    concepts: ['sql-joins-subqueries'],
  },
  {
    id: 'normalization',
    title: 'Normalization',
    audit: {
      coverage: 'advanced-only',
      found: [
        { kind: 'question', id: 'databases-sql-008' },
        { kind: 'primer', id: 'databases/sql-modeling' },
      ],
      note: 'Only an advanced EAV versus JSONB denormalization case; normal forms, update anomalies and functional dependencies are never directly assessed.',
    },
    concepts: ['normalization'],
  },
  {
    id: 'indexes',
    title: 'Indexes',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'databases-plans-001' },
        { kind: 'question', id: 'databases-plans-002' },
        { kind: 'question', id: 'databases-plans-004' },
        { kind: 'question', id: 'databases-plans-008' },
        { kind: 'question', id: 'algorithms-structures-006' },
        { kind: 'question', id: 'algorithms-complexity-007' },
        { kind: 'primer', id: 'databases/indexing-plans' },
        { kind: 'flashcard', id: 'concept-databases-index-only-scan' },
        { kind: 'exercise', id: 'exercise-sql-keyset-page' },
      ],
      note: 'Index use, composite order, expression and partial indexes, and index types are well covered; the primer explains write cost and selectivity, but basic what-is-an-index is mostly assumed.',
    },
    concepts: ['database-indexes'],
  },
  {
    id: 'transactions',
    title: 'Transactions',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'databases-tx-004' },
        { kind: 'question', id: 'databases-tx-005' },
        { kind: 'question', id: 'databases-tx-002' },
        { kind: 'question', id: 'databases-tx-003' },
        { kind: 'question', id: 'databases-tx-006' },
        { kind: 'primer', id: 'databases/transactions-isolation' },
        { kind: 'flashcard', id: 'concept-spring-flush-vs-commit' },
        { kind: 'incident', id: 'incident-postgres-deadlocks' },
      ],
      note: 'Commit/rollback behaviour, locking and error handling are covered; BEGIN/COMMIT/ROLLBACK and savepoints as basics are mostly assumed.',
    },
    concepts: ['transaction-acid'],
  },
  {
    id: 'acid',
    title: 'ACID',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'databases-tx-002' },
        { kind: 'question', id: 'databases-ops-003' },
        { kind: 'question', id: 'databases-tx-008' },
        { kind: 'primer', id: 'databases/transactions-isolation' },
      ],
      note: 'Isolation, durability via WAL and statement atomicity are assessed separately; no item states or tests the four ACID properties together, and consistency in ACID is absent.',
    },
    concepts: ['transaction-acid'],
  },
  {
    id: 'isolation-fundamentals',
    title: 'Isolation fundamentals',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'databases-tx-002' },
        { kind: 'question', id: 'databases-tx-004' },
        { kind: 'question', id: 'databases-tx-005' },
        { kind: 'question', id: 'databases-tx-003' },
        { kind: 'question', id: 'databases-tx-006' },
        { kind: 'question', id: 'databases-tx-001' },
        { kind: 'primer', id: 'databases/transactions-isolation' },
        { kind: 'flashcard', id: 'concept-databases-mvcc-versions' },
        { kind: 'incident', id: 'incident-postgres-deadlocks' },
      ],
      note: 'Isolation levels, MVCC readers/writers, lost update and write skew are covered with a primer and flashcard; anomaly definitions on a textbook level (dirty/phantom) are inside items rather than separate.',
    },
    concepts: ['isolation-levels', 'mvcc', 'lost-update', 'write-skew', 'row-locking', 'optimistic-locking'],
  },
  {
    id: 'query-execution',
    title: 'Query execution',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'databases-sql-007' },
        { kind: 'question', id: 'databases-plans-001' },
        { kind: 'question', id: 'databases-plans-009' },
        { kind: 'question', id: 'databases-plans-002' },
        { kind: 'question', id: 'databases-plans-010' },
        { kind: 'primer', id: 'databases/indexing-plans' },
        { kind: 'flashcard', id: 'concept-databases-join-algorithms' },
      ],
      note: 'Logical clause order, reading EXPLAIN ANALYZE, scan types, statistics and join algorithms are covered; sort/aggregate operators and the parse-plan-execute pipeline are only implicit.',
    },
    concepts: ['query-execution-plans'],
  },
  {
    id: 'data-integrity',
    title: 'Data integrity',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'databases-sql-006' },
        { kind: 'question', id: 'databases-ops-004' },
        { kind: 'question', id: 'databases-tx-005' },
        { kind: 'question', id: 'databases-tx-007' },
        { kind: 'primer', id: 'databases/sql-modeling' },
        { kind: 'exercise', id: 'exercise-sql-dedupe' },
        { kind: 'design', id: 'design-double-entry-ledger' },
      ],
      note: 'Constraints, conditional updates and invariants in ledgers appear piecemeal; there is no item on choosing constraints versus application checks or on referential integrity as such.',
    },
    concepts: ['relational-integrity', 'financial-invariants'],
  },
])
