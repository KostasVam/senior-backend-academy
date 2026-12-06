import { defineConcepts } from '@/content/define'

export default defineConcepts('databases', [
  {
    id: 'concept-databases-mvcc-versions',
    subtopic: 'transactions-isolation',
    front: 'Readers do not block writers in both PostgreSQL and Oracle. Where does each keep the old row versions that make this possible?',
    back: 'PostgreSQL keeps old versions in the table itself; an `UPDATE` writes a new row version and `VACUUM` removes dead ones later, so neglect shows up as bloat. Oracle updates in place and rebuilds older versions from undo segments, so a long query can fail with ORA-01555 (snapshot too old) when the undo it needs has been overwritten.',
    tags: ['mvcc', 'postgresql', 'oracle'],
  },
  {
    id: 'concept-databases-index-only-scan',
    subtopic: 'indexing-plans',
    front: 'A PostgreSQL index contains every column a query needs, yet the plan shows an Index Only Scan with a large `Heap Fetches` count. Why?',
    back: 'Indexes do not store row visibility. An index-only scan can skip the heap only for pages marked all-visible in the visibility map, which `VACUUM` maintains. On recently modified pages it must visit the heap to check each row. Fix: keep the table vacuumed; a covering index (`INCLUDE`) only helps once the visibility map is current.',
    tags: ['index-only-scan', 'visibility-map', 'covering-index'],
  },
  {
    id: 'concept-databases-join-algorithms',
    subtopic: 'indexing-plans',
    front: 'When is each join algorithm the right choice: nested loop, hash join, merge join?',
    back: 'Nested loop: few outer rows and an index on the inner join key; also the only option for non-equality conditions. Hash join: large unsorted inputs joined on equality; builds a hash table on the smaller side and needs memory (`work_mem`). Merge join: both inputs already sorted on the join key, for example from indexes. A nested loop on many more outer rows than estimated is the classic slow plan.',
    tags: ['join-algorithms', 'query-planning'],
  },
  {
    id: 'concept-databases-xid-wraparound',
    subtopic: 'internals-operations',
    front: 'What is transaction id wraparound in PostgreSQL, and what prevents it?',
    back: 'Transaction ids are 32 bits and compared circularly, so only about 2 billion ids can be "in the past". `VACUUM` freezes old row versions so they stay visible regardless of id reuse; autovacuum forces this when a table\'s oldest unfrozen id passes `autovacuum_freeze_max_age` (200 million by default). Anything that holds back the cleanup horizon (long transactions, stale replication slots, forgotten prepared transactions) blocks freezing; if it goes on, PostgreSQL stops assigning new transaction ids.',
    tags: ['vacuum', 'wraparound', 'postgresql'],
  },
  {
    id: 'concept-databases-partitioning-vs-sharding',
    subtopic: 'internals-operations',
    front: 'Partitioning versus sharding: what does each one solve?',
    back: 'Partitioning splits one table into pieces inside **one database server**. It helps manageability and pruning: drop a month of data instantly, scan only relevant partitions, keep indexes small. It adds no write capacity. Sharding spreads data over **several servers**, which scales writes and storage, at the cost of cross-shard queries and transactions, rebalancing and a shard key that is hard to change. Partition first; shard only when one primary cannot take the write load or the data.',
    tags: ['partitioning', 'sharding', 'scaling'],
  },
  {
    id: 'concept-databases-pgbouncer-transaction-pooling',
    subtopic: 'internals-operations',
    front: 'What stops working when an application connects through PgBouncer in transaction pooling mode?',
    back: 'A server connection is assigned only for the duration of a transaction, so anything tied to the **session** breaks: session-level `SET`, `LISTEN`, session advisory locks, `WITH HOLD` cursors, temporary tables that outlive the transaction and SQL-level `PREPARE`. Use the transaction-scoped forms instead: `SET LOCAL`, `pg_advisory_xact_lock`, `ON COMMIT DROP`. Protocol-level prepared statements work only from PgBouncer 1.21 with `max_prepared_statements` set above zero (the default was 0 until 1.24 raised it to 200).',
    tags: ['pgbouncer', 'connection-pooling', 'postgresql'],
  },
])
