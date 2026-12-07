import { definePrimers } from '@/content/define'

export default definePrimers('databases', [
  {
    subtopic: 'transactions-isolation',
    summary:
      'A transaction groups statements so that they succeed or fail together, and its **isolation level** decides which effects of other running transactions it may see. Isolation is a trade: the stricter the level, the fewer anomalies and the more blocking, aborts and retries. Most production bugs in this area are not about `COMMIT` and `ROLLBACK`; they are about two correct-looking transactions that interleave.\n\nPostgreSQL and Oracle both use **multi-version concurrency control (MVCC)**: readers see a snapshot and do not block writers. Both default to `READ COMMITTED`, where every statement sees a fresh snapshot. That default prevents dirty reads and nothing else.',
    keyPoints: [
      'The anomalies by name: **dirty read**, **non-repeatable read**, **phantom**, **lost update** and **write skew**. For each, be able to sketch two transactions that produce it.',
      'Under `READ COMMITTED` a read-then-write sequence (`SELECT balance`, compute in the application, `UPDATE`) loses updates. The fixes are an atomic `UPDATE ... SET x = x - 1 WHERE x >= 1`, `SELECT ... FOR UPDATE`, or optimistic locking with a version column.',
      'PostgreSQL `REPEATABLE READ` is snapshot isolation: one snapshot for the whole transaction, and a concurrent update of the same row fails with a serialization error. It still allows **write skew**, where two transactions read overlapping data and write different rows.',
      'PostgreSQL `SERIALIZABLE` (serializable snapshot isolation) detects dangerous patterns and aborts one transaction with SQLSTATE `40001`. The application must retry the **whole** transaction. Oracle\'s `SERIALIZABLE` is snapshot isolation and does not prevent write skew.',
      'Writers still block writers on the same row. Locks are held to the end of the transaction, so a long transaction is a long lock. A **deadlock** is two transactions waiting for each other; the database aborts one, and consistent lock ordering prevents it.',
      'A constraint is stronger than a check in code: a unique index or an exclusion constraint holds under every isolation level, while "select, then insert if absent" does not.',
    ],
    pitfalls: [
      'Believing that `@Transactional` makes a read-modify-write safe. It gives atomicity, and the default isolation level still lets the update be lost.',
      'Raising the isolation level without adding a retry. Stricter levels turn silent anomalies into errors, which is the point, but only if something handles the error.',
      'Holding a transaction open across a remote call or user think time. It pins a connection, holds locks, and in PostgreSQL keeps old row versions from being vacuumed.',
      'Assuming the names mean the same everywhere. `REPEATABLE READ` in PostgreSQL, MySQL InnoDB and the SQL standard are three different behaviours.',
    ],
    interviewAngle:
      'Interviewers give a concrete race: two withdrawals from one account, two doctors going off call, the last seat on a flight. A strong answer names the anomaly, says which isolation levels allow it in the database at hand, and offers at least two fixes with their costs: a locking read, an atomic conditional update, an optimistic version check, a constraint, or `SERIALIZABLE` with retries. Staff-level answers also cover what the fix does to throughput and how a retry interacts with side effects outside the database.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    subtopic: 'indexing-plans',
    summary:
      'An index is a separate, sorted structure that lets the database find rows without reading the whole table, and it costs space and write time on every `INSERT`, `UPDATE` and `DELETE`. The planner decides per query whether an index helps, using statistics about the data, so the same query can use different plans as data changes.\n\nThe skill being tested is reading a plan: finding where the time goes, noticing when estimates are wrong, and choosing an index that matches the query\'s predicates and ordering.',
    keyPoints: [
      'A **B-tree** index supports equality, range, `ORDER BY` and anchored prefix patterns such as `LIKE \'abc%\'` (in a non-C locale this needs a special operator class). A **hash** index supports equality only. In PostgreSQL there are also GIN (arrays, JSONB, full text), GiST and BRIN (very large tables whose values follow the physical row order).',
      'A **composite** index on `(a, b, c)` works best for predicates on the leading columns. Equality on leading columns plus a condition on the next column narrows the scanned part of the index; conditions after a range are only checked inside the index, though newer releases can sometimes skip scan. Put equality columns first, then the range or sort column. Column order is the main design decision.',
      'A **partial** index covers only rows matching a predicate (`WHERE status = \'pending\'`), which keeps it small. A **covering** index contains every column the query needs (PostgreSQL `INCLUDE`), enabling an index-only scan. The scan still consults the visibility map, so it pays off mainly on tables whose pages are mostly all-visible.',
      '**Selectivity** is the fraction of rows a predicate matches. Low selectivity (a boolean, or a status held by most rows) usually makes a sequential scan cheaper than an index. A function on the column (`WHERE lower(email) = ...`) defeats a plain index unless an expression index exists.',
      '`EXPLAIN` shows the plan with estimates; `EXPLAIN ANALYZE` executes the query (roll back data-modifying statements) and adds actual rows, timing and loops (per-execution averages), and `BUFFERS` shows I/O. A large gap between estimated and actual rows points to stale statistics (`ANALYZE`) or correlated columns (`CREATE STATISTICS`).',
      '**Join algorithms**: nested loop (good for few outer rows with an index on the inner side), hash join (builds a hash table from one input, good for large unsorted inputs), and merge join (both inputs sorted, efficient for large sorted or indexed inputs). Hash and merge joins need an equality join condition.',
    ],
    pitfalls: [
      'Adding an index per slow query without checking write cost and redundancy. A `(a)` index is redundant when `(a, b)` exists, and each extra index slows every write.',
      'Wrapping an indexed column in a function or a cast (`WHERE created_at::date = ...`), which makes a plain index on the column unusable. Compare the bare column with a range instead, or create an expression index. In PostgreSQL an untyped literal is converted to the column type, so `numeric_col = \'123\'` does not cast the column.',
      'Reading only `EXPLAIN` estimates and trusting them. Without `ANALYZE` you cannot see that the planner expected 10 rows and got 2 million.',
      'Using `OFFSET` for deep pagination, which still computes and discards all earlier rows; keyset pagination on an indexed column avoids it.',
    ],
    interviewAngle:
      'Interviewers hand you a query and a plan and ask why it is slow and what to change. A strong answer finds the node with the largest actual time, compares estimated and actual rows, and proposes an index with a justified column order, then names its cost on writes. Senior answers also consider alternatives to a new index: rewriting the query, fresh statistics, or reducing the data scanned.',
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['explanation', 'claims', 'versions'],
      limitations: 'Checked against the current PostgreSQL documentation. The advice on when to add an index and the senior-level answer are judgement, read for balance, not verified. Skip scan is mentioned without a release number.',
      fingerprint: 'a20aed71cf040a84',
    },
  },
  {
    subtopic: 'sql-modeling',
    summary:
      'Relational design starts from the facts the business needs to store and keeps each fact in one place, so updates cannot make the data contradict itself. **Normalization** is the discipline for this; **denormalization** is a deliberate, measured step back from it when reads demand it.\n\nThe second part is fluent SQL: window functions and common table expressions (CTEs) solve ranking, running totals, deduplication and hierarchies that are awkward with joins and subqueries alone.',
    keyPoints: [
      'Normal forms, informally: **1NF** no repeating groups and a key per row; **2NF** no non-key column depends on only part of a composite key; **3NF** no non-key column depends on another non-key column. Mnemonic: each attribute depends on "the key, the whole key, and nothing but the key". The formal definitions use candidate keys and functional dependencies.',
      'Normalize for correctness in transactional data; denormalize for a measured read problem, and then own the consistency (a trigger, a materialized view, or application logic that updates both copies). Reporting stores and caches are usually denormalized by design.',
      'Constraints belong in the schema: `PRIMARY KEY`, `FOREIGN KEY`, `UNIQUE`, `CHECK` and `NOT NULL` protect data from every code path. `NULL` means unknown and uses three-valued logic: `x = NULL` yields null, never true (use `IS NULL`), and `NOT IN` with a `NULL` in the list returns no rows.',
      'A **window function** computes over a set of related rows without collapsing them: `ROW_NUMBER()`, `RANK()`, `LAG()`, `SUM(...) OVER (PARTITION BY ... ORDER BY ...)`. `ROW_NUMBER() = 1` per partition is the standard "latest row per group" query.',
      'The default window frame with `ORDER BY` is `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`, which runs to the last peer of the current row, so tied rows share a running total; specify `ROWS` when you want row-by-row behaviour. `RANK` leaves gaps after ties and `DENSE_RANK` does not.',
      'A **CTE** (`WITH`) names a subquery for readability and supports recursion (`WITH RECURSIVE`) for trees and graphs. In PostgreSQL 12 and later a non-recursive, side-effect-free CTE referenced once is inlined by default, and `MATERIALIZED` forces it to be computed separately (`NOT MATERIALIZED` forces inlining).',
    ],
    pitfalls: [
      'Denormalizing early "for performance" with no measurement, then living with update anomalies and out-of-sync copies.',
      'Enforcing uniqueness or referential integrity only in application code. Concurrent requests will violate it, and so will the next service that writes to the table.',
      'Using `NOT IN` against a subquery that can return `NULL`, or `COUNT(col)` expecting it to count rows, when it skips `NULL`s.',
      'Using `GROUP BY` plus a self-join where a window function expresses the same intent in one scan.',
    ],
    interviewAngle:
      'Interviewers ask you to model a domain such as orders, accounts or bookings, and then write a query for top N per group or a running balance. A strong answer chooses keys and constraints deliberately, explains the normal form it reaches and where it departs on purpose, and writes the window query correctly including ties and frames. Senior answers address how the model will evolve and how history and soft deletes interact with uniqueness.',
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['explanation', 'claims', 'versions'],
      limitations: 'Normal forms are stated informally and were checked only against a Microsoft article, not the original papers. Advice on when to denormalize is judgement, read for balance, not verified.',
      fingerprint: '21ab16375e08884c',
    },
  },
  {
    subtopic: 'internals-operations',
    summary:
      'Operating a relational database means understanding how it makes changes durable, how it cleans up after concurrency, and how it scales and recovers. In PostgreSQL the central mechanisms are the **write-ahead log (WAL)**, MVCC row versions that **VACUUM** must reclaim, and streaming replication built on the WAL.\n\nPerformance incidents are usually operational: bloat, long transactions, exhausted connections, or a replica that falls behind. The task is to diagnose from symptoms to mechanism.',
    keyPoints: [
      'The **WAL** records each change before the data page is written. Commit is durable once its WAL record is flushed, so data files can be written lazily; after a crash, recovery replays the WAL from the redo point of the latest checkpoint. `synchronous_commit = off` trades a short window of lost commits (a few times `wal_writer_delay`) for latency, without risking corruption.',
      'MVCC keeps old row versions in the table (PostgreSQL), so `UPDATE` and `DELETE` leave **dead tuples**. **VACUUM** marks the space reusable, and **autovacuum** runs it automatically by thresholds; it also updates the visibility map and freezes old transaction ids to prevent wraparound.',
      'A long-running transaction, an idle-in-transaction session or a stale replication slot holds back the cleanup horizon, so dead tuples accumulate and tables and indexes bloat; a slot also makes the primary retain WAL. Monitor `pg_stat_activity`, `pg_stat_user_tables` and `pg_replication_slots`, and consider `idle_in_transaction_session_timeout`.',
      '**Streaming replication** ships WAL to replicas, which can serve read-only queries (hot standby). It is asynchronous by default, so a replica can lag and a reader may not see a recent write; synchronous replication makes commits wait for a standby, at the price of write latency and availability.',
      '**Partitioning** splits one table into parts within one database (by range, list or hash), enabling pruning and cheap dropping of old data. **Sharding** splits data across separate servers, which brings cross-shard queries, transactions and rebalancing; it is a last resort after vertical scaling, replicas and partitioning.',
      '**Connection pooling**: PostgreSQL starts one backend process per connection, so thousands of direct connections degrade performance. Use a pooler such as PgBouncer or a bounded application pool. In PgBouncer transaction pooling, `SET`, `LISTEN`, SQL-level `PREPARE` and session advisory locks do not work, and protocol-level prepared statements need `max_prepared_statements`.',
    ],
    pitfalls: [
      'Raising `max_connections` to absorb a connection storm, which adds memory pressure and context switching, instead of pooling and bounding concurrency.',
      'Reading from a replica immediately after a write and showing users stale data, without a read-your-writes strategy.',
      'Ignoring an idle-in-transaction session. It blocks vacuum and can hold locks for hours, and the symptom appears as slowly growing table size.',
      'Treating sharding as the first answer to slow queries, when an index, a plan fix or a replica would have solved it.',
    ],
    interviewAngle:
      'Interviewers describe a symptom, such as a table growing without bound, replica lag, or timeouts under load, and ask you to find the cause. A strong answer follows the mechanism: which view or metric to check, what holds back vacuum or replay, and what the remedy costs. Staff-level answers weigh scaling options in order of cost and reversibility, and cover backup, point-in-time recovery and failover.',
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['explanation', 'claims', 'versions'],
      limitations: 'Checked against PostgreSQL documentation and the PgBouncer features page. The order of scaling options, sharding advice, backup, point-in-time recovery and failover are judgement or not covered, and were not verified.',
      fingerprint: '8a2d16e00bed6fd7',
    },
  },
  {
    subtopic: 'migrations',
    summary:
      'A schema migration changes a database that is serving traffic, usually while old and new versions of the application run side by side during a rolling deploy. The central rule is that every migration must be compatible with the application version before it and the one after it.\n\nFlyway applies versioned SQL scripts in order and records them in a history table. The engineering is in splitting a risky change into safe, reversible steps and in understanding the locks each step takes.',
    keyPoints: [
      '**Flyway** runs versioned migrations (`V1__create.sql`) once, in version order, tracks them in `flyway_schema_history`, and verifies checksums. Editing an applied migration fails validation; fix forward with a new version. Repeatable migrations (`R__`) rerun when their checksum changes.',
      'The **expand and contract** pattern: expand by adding the new column or table in a backward-compatible way, deploy code that writes both and reads the new one, backfill, then contract by removing the old structure in a later release.',
      'A **rename** is rarely safe as one step during a rolling deploy: add the new column, dual-write, backfill in batches, switch reads, and drop the old column later. Dropping or renaming in the same release as the code change breaks the instances still running the old code.',
      'Adding a column with a non-volatile default (a constant, for example) is cheap in PostgreSQL 11 and later, since it does not rewrite the table. Changing a column type, or adding a volatile default such as `clock_timestamp()`, normally rewrites the table and its indexes while holding an `ACCESS EXCLUSIVE` lock.',
      'Even a quick DDL statement must wait for a lock queue: lock requests are granted in arrival order, so while the DDL waits behind a long transaction, **later queries on the table queue behind it**. Set `lock_timeout`, and keep migrations short and in a small transaction.',
      'Create indexes with `CREATE INDEX CONCURRENTLY` in PostgreSQL to avoid blocking writes; it cannot run inside a transaction block (with Flyway, run it in a migration with `executeInTransaction=false`), and a failed run leaves an invalid index to drop. Add constraints as `NOT VALID` and then `VALIDATE CONSTRAINT`, which scans the table under a weaker lock instead of holding `ACCESS EXCLUSIVE`.',
      'Backfills run in bounded batches with pauses, outside the schema migration if large, so they do not hold locks, flood replication or fill the WAL.',
    ],
    pitfalls: [
      'Combining a destructive schema change and the code that depends on it in one deploy. A rollback of the application then fails because the old code expects the removed column.',
      'Running a blocking `CREATE INDEX` or a table-rewriting `ALTER` in business hours on a large table, which stalls all writes.',
      'Editing a migration after it has run in any environment, which breaks checksum validation and causes environments to diverge.',
      'Writing a backfill as one huge `UPDATE`, which holds locks, bloats the table and produces large replication lag.',
    ],
    interviewAngle:
      'Interviewers ask how you would rename a column, split a table, or add a constraint to a large live table with zero downtime. A strong answer lays out the sequence of deploys, shows why each step is safe for both application versions, and mentions locks, timeouts and batching. Staff-level answers cover rollback strategy, verification before the contract step, and ownership of schema changes across teams.',
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['explanation', 'claims', 'versions'],
      limitations: 'PostgreSQL and Flyway behaviour checked against their documentation; lock queue ordering against the PostgreSQL lmgr README. Expand-and-contract and backfill advice is engineering judgement, read for balance, not verified.',
      fingerprint: '128b2f26d754b238',
    },
  },
])
