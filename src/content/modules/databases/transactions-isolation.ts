import { code, defineQuestions } from '@/content/define'

export default defineQuestions('databases', 'transactions-isolation', [
  {
    id: 'databases-tx-001',
    tags: ['write-skew', 'repeatable-read', 'snapshot-isolation', 'serializable', 'postgresql'],
    difficulty: 'advanced',
    format: 'sql-analysis',
    interaction: 'single',
    title: 'Two sessions that each check a rule before updating',
    prompt:
      'PostgreSQL 16. The table `approver(id, team_id, active)` holds two rows for team 7, both with `active = true`. The application rule is that **every team keeps at least one active approver**; the code counts the active approvers and deactivates one only if the count is greater than 1.\n\nTwo sessions run the interleaving below, both at `REPEATABLE READ`. What is the result after step 8?',
    exhibits: [
      {
        id: 'timeline',
        kind: 'table',
        title: 'Interleaving',
        columns: ['Step', 'Session A', 'Session B'],
        rows: [
          [1, 'BEGIN ISOLATION LEVEL REPEATABLE READ;', ''],
          [2, '', 'BEGIN ISOLATION LEVEL REPEATABLE READ;'],
          [3, 'SELECT count(*) FROM approver WHERE team_id = 7 AND active;  -- returns 2', ''],
          [4, '', 'SELECT count(*) FROM approver WHERE team_id = 7 AND active;  -- returns 2'],
          [5, 'UPDATE approver SET active = false WHERE id = 1;', ''],
          [6, '', 'UPDATE approver SET active = false WHERE id = 2;'],
          [7, 'COMMIT;', ''],
          [8, '', 'COMMIT;'],
        ],
        caption: 'Rows before step 1: (1, 7, true) and (2, 7, true).',
      },
    ],
    options: [
      {
        id: 'both-commit',
        text: 'Both transactions commit, and team 7 is left with no active approver.',
        rationale:
          'Correct. Each session decides on a snapshot in which two approvers are active, and the two updates touch different rows, so there is no write-write conflict for snapshot isolation to detect. This is write skew.',
      },
      {
        id: 'update-error',
        text: 'Session B\'s `UPDATE` fails with `could not serialize access due to concurrent update`.',
        rationale:
          'That error is raised at `REPEATABLE READ` when a transaction tries to update a row that another transaction changed and committed after the snapshot was taken. Here session B updates row 2, which session A never touched.',
      },
      {
        id: 'commit-error',
        text: 'Session B\'s `COMMIT` fails with a serialization failure, because it read rows that session A modified.',
        rationale:
          'Tracking of read/write dependencies between transactions happens only at `SERIALIZABLE` (Serializable Snapshot Isolation). `REPEATABLE READ` in PostgreSQL does not record what a transaction has read.',
      },
      {
        id: 'blocks-recheck',
        text: 'Session B\'s `UPDATE` blocks until session A commits; B then continues on a refreshed snapshot that shows one active approver.',
        rationale:
          'Row locks conflict only on the same row, so nothing blocks. And a `REPEATABLE READ` transaction keeps the snapshot taken at its first statement; it is never refreshed.',
      },
      {
        id: 'deadlock',
        text: 'PostgreSQL detects a deadlock and aborts one of the two sessions.',
        rationale:
          'A deadlock needs a cycle of sessions waiting for each other\'s locks. Neither session waits for anything here: each locks one distinct row.',
      },
    ],
    answer: 'both-commit',
    explanation:
      'This is **write skew**: two transactions read an overlapping set of rows, each makes a decision that is valid on its own snapshot, and each writes a **different** row. Afterwards the combined result breaks a rule that every serial order would have preserved (run one after the other, the second would count 1 and refuse).\n\nPostgreSQL\'s `REPEATABLE READ` is snapshot isolation. It prevents dirty reads, non-repeatable reads and phantoms, and it aborts a transaction that tries to update a row changed by a concurrent committed transaction. It does **not** notice that the premise of a decision (the count) was invalidated by a write to another row.\n\nWays to make the rule hold:\n\n- Run both at `SERIALIZABLE`. PostgreSQL tracks read/write dependencies and aborts one transaction with SQLSTATE `40001`; the application must retry it.\n- Lock what the decision depends on: `SELECT ... FROM approver WHERE team_id = 7 AND active FOR UPDATE` makes the second session wait for the first (and then fail with a serialization error at `REPEATABLE READ`, or re-read at `READ COMMITTED`).\n- Materialise the conflict: lock or update one row that represents the invariant, for example the `team` row, before checking.\n\nOracle behaves the same way one level up: its `SERIALIZABLE` level is snapshot isolation, so this interleaving commits on Oracle even at `SERIALIZABLE`.',
    productionImplications:
      'Write skew is behind double bookings, overdrafts across linked accounts, exceeded quotas and "last admin removed" incidents. It never shows up in single-threaded tests and is rare enough in production to be dismissed as a data glitch. Any invariant that spans several rows and is checked in application code needs one of: `SERIALIZABLE` with a retry loop on `40001`, explicit locking of the rows read, or a constraint the database can enforce (exclusion constraints, a counter row with a `CHECK`). If you adopt `SERIALIZABLE`, monitor the serialization failure rate and keep transactions short, because long ones are aborted more often.',
    misconceptions: [
      {
        claim: 'REPEATABLE READ in PostgreSQL means transactions behave as if they ran one at a time.',
        correction:
          'It gives each transaction a stable snapshot and detects conflicting writes to the same row. Decisions based on rows that another transaction changes are not detected; that needs `SERIALIZABLE`.',
      },
      {
        claim: 'If two transactions do not update the same row, they cannot interfere.',
        correction:
          'They can when each one\'s write depends on what it read. The conflict is between one transaction\'s read set and the other\'s write set.',
      },
    ],
    modelAnswer:
      'Both commit and the team ends up with zero active approvers. That is write skew. Repeatable read in PostgreSQL is snapshot isolation: each session counts two approvers on its own snapshot, and the updates hit different rows, so there is no write conflict to detect and nothing blocks. To fix it I would either run these transactions at serializable and retry on serialization failure, or lock the rows the decision depends on, for example select the team\'s active approvers for update, or lock the team row itself so the check and the update are serialized. I would also point out that Oracle\'s serializable level is snapshot isolation too, so it has the same anomaly.',
    followUps: [
      {
        prompt: 'You switch both transactions to SERIALIZABLE in PostgreSQL. What changes for the application code?',
        difficulty: 'advanced',
        keyPoints: [
          'One of the two transactions fails with SQLSTATE 40001, possibly only at COMMIT',
          'The whole transaction must be retried from the start, including its reads, not just the failed statement',
          'False positives are possible, so the retry loop must be general and bounded',
          'All transactions that touch the invariant must run at SERIALIZABLE for the guarantee to hold',
        ],
      },
      {
        prompt: 'Why does `SELECT ... FOR UPDATE` on the approver rows not help if the rule were "at most three approvers per team" and sessions insert new rows?',
        difficulty: 'expert',
        keyPoints: [
          'FOR UPDATE locks only rows that exist; it cannot lock the absence of a row',
          'Two sessions can both count 2 and both insert, a phantom-based write skew',
          'Fixes: lock a parent row (the team) first, use SERIALIZABLE, or enforce the limit with a constraint or counter row',
        ],
      },
    ],
    prerequisites: ['Isolation levels', 'MVCC snapshots', 'Row-level locks'],
    versions: [
      { tech: 'PostgreSQL', range: '9.1+', note: 'REPEATABLE READ is snapshot isolation; SERIALIZABLE uses Serializable Snapshot Isolation since 9.1.' },
      { tech: 'Oracle Database', range: '12c and later', note: 'SERIALIZABLE is snapshot isolation and permits write skew.' },
    ],
    references: [
      { title: 'PostgreSQL documentation: Transaction Isolation', url: 'https://www.postgresql.org/docs/current/transaction-iso.html', kind: 'official' },
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 7, Write Skew and Phantoms' },
      { title: 'Oracle Database Concepts: Data Concurrency and Consistency', url: 'https://docs.oracle.com/en/database/oracle/oracle-database/19/cncpt/data-concurrency-and-consistency.html', kind: 'official' },
    ],
    hints: ['Do the two UPDATE statements touch the same row?', 'What does snapshot isolation compare when it looks for conflicts: reads or writes?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'databases-tx-002',
    tags: ['isolation-levels', 'read-committed', 'repeatable-read', 'serializable', 'oracle', 'postgresql'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'What the isolation levels really do in PostgreSQL and Oracle',
    prompt:
      'The SQL standard defines four isolation levels by the anomalies each must prevent, and products map those names onto their own mechanisms. Which of the following statements are **correct** for PostgreSQL 16 and Oracle Database 19c? Select all that apply.',
    options: [
      {
        id: 'pg-read-uncommitted',
        text: 'A PostgreSQL transaction that asks for `READ UNCOMMITTED` gets `READ COMMITTED` behaviour and cannot see another transaction\'s uncommitted rows.',
        rationale:
          'Correct. PostgreSQL accepts all four level names but implements three distinct levels. Its MVCC design has no way to expose uncommitted row versions to other transactions.',
      },
      {
        id: 'pg-rr-phantoms',
        text: 'PostgreSQL\'s `REPEATABLE READ` does not produce phantom reads, although the SQL standard permits them at that level.',
        rationale:
          'Correct. The transaction reads from one snapshot taken at its first statement, so a repeated range query returns the same rows. The standard states minimum guarantees; a product may be stricter.',
      },
      {
        id: 'pg-rr-serializable',
        text: 'PostgreSQL\'s `REPEATABLE READ` rules out every serialization anomaly, so `SERIALIZABLE` differs only in how long locks are held.',
        rationale:
          'Wrong. `REPEATABLE READ` is snapshot isolation and still allows write skew. `SERIALIZABLE` adds dependency tracking that aborts transactions whose combined effect matches no serial order.',
      },
      {
        id: 'pg-ssi-locking',
        text: 'PostgreSQL implements `SERIALIZABLE` with strict two-phase locking, so readers and writers of the same rows block each other until commit.',
        rationale:
          'Wrong. PostgreSQL uses Serializable Snapshot Isolation: reads still do not block writes. It records predicate locks that never block, and it resolves dangerous patterns by aborting a transaction with a serialization failure.',
      },
      {
        id: 'oracle-levels',
        text: 'Oracle has no `REPEATABLE READ` level; its `SERIALIZABLE` level is snapshot isolation and can still commit a write skew.',
        rationale:
          'Correct. Oracle offers `READ COMMITTED` (the default), `SERIALIZABLE` and a read-only mode. Its `SERIALIZABLE` gives a transaction-level snapshot and fails with ORA-08177 on conflicting row updates, but it does not detect read/write dependencies.',
      },
      {
        id: 'pg-rc-snapshot',
        text: 'At `READ COMMITTED` in PostgreSQL, every statement of a transaction reads from the snapshot taken when the transaction began.',
        rationale:
          'Wrong. At `READ COMMITTED` each statement takes a new snapshot, so two identical queries in one transaction can return different results. A transaction-wide snapshot is what `REPEATABLE READ` provides.',
      },
    ],
    answer: ['pg-read-uncommitted', 'pg-rr-phantoms', 'oracle-levels'],
    explanation:
      'The standard\'s table says which anomalies a level **must not** allow; it does not say how, and it allows a product to be stricter.\n\n**PostgreSQL** has three real levels:\n\n- `READ COMMITTED` (default, also used for `READ UNCOMMITTED`): a new snapshot per statement. No dirty reads; non-repeatable reads and phantoms are possible between statements.\n- `REPEATABLE READ`: one snapshot per transaction (snapshot isolation). No dirty reads, non-repeatable reads or phantoms. An update of a row changed by a concurrent committed transaction fails with `could not serialize access due to concurrent update`. Write skew is still possible.\n- `SERIALIZABLE`: snapshot isolation plus Serializable Snapshot Isolation. Nothing extra blocks; a transaction that would complete a non-serializable pattern is aborted with SQLSTATE `40001`.\n\n**Oracle** has `READ COMMITTED` (statement-level read consistency from undo) and `SERIALIZABLE` (transaction-level snapshot, which is snapshot isolation and not true serializability), plus read-only transactions. Readers never block writers in either database.\n\nSo the same level name gives different guarantees: `SERIALIZABLE` prevents write skew on PostgreSQL but not on Oracle, and `REPEATABLE READ` does not exist on Oracle at all.',
    productionImplications:
      'Code ported between databases keeps its `@Transactional(isolation = ...)` annotations but not its guarantees. A check-then-write that was safe under PostgreSQL `SERIALIZABLE` can corrupt data under Oracle `SERIALIZABLE`; a Spring service asking for `REPEATABLE_READ` is rejected on Oracle, whose JDBC driver supports only `READ COMMITTED` and `SERIALIZABLE`. Decide per use case which anomaly must be prevented, then verify what the target database does at the level you set. Any level above `READ COMMITTED` introduces serialization errors (`40001` in PostgreSQL, ORA-08177 in Oracle), so it must come with a retry policy for the whole transaction.',
    misconceptions: [
      {
        claim: 'An isolation level name means the same thing in every database.',
        correction:
          'The standard sets a floor per level. PostgreSQL REPEATABLE READ is stricter than required, Oracle SERIALIZABLE is weaker than true serializability, and MySQL InnoDB differs again.',
      },
      {
        claim: 'Higher isolation in PostgreSQL works by taking more locks, so it mainly costs waiting time.',
        correction:
          'REPEATABLE READ and SERIALIZABLE mostly cost aborted transactions, not blocking. The application pays in retries.',
      },
      {
        claim: 'READ COMMITTED gives a transaction a consistent view of the database.',
        correction:
          'It gives each statement a consistent view. A report made of several queries can combine data from different moments.',
      },
    ],
    modelAnswer:
      'PostgreSQL really has three levels. Read uncommitted is treated as read committed, where every statement gets a fresh snapshot. Repeatable read is snapshot isolation: one snapshot for the whole transaction, so no non-repeatable reads and no phantoms, which is stricter than the standard asks, but write skew is still possible. Serializable adds serializable snapshot isolation, which does not block but aborts transactions with a serialization failure, so I need retries. Oracle only has read committed and serializable, and its serializable is snapshot isolation, so it does not prevent write skew. In both databases readers do not block writers. The practical point is that I pick the level by the anomaly I must prevent on that specific database, not by its name.',
    followUps: [
      {
        prompt: 'A report runs three queries in one READ COMMITTED transaction and the totals do not add up. Why, and what are the options?',
        difficulty: 'intermediate',
        keyPoints: [
          'Each statement sees a different snapshot, so commits between the statements are visible to later ones',
          'Run the report at REPEATABLE READ (PostgreSQL) or in a READ ONLY / SERIALIZABLE transaction (Oracle) for one snapshot',
          'Or compute everything in a single statement',
          'A long snapshot holds back VACUUM in PostgreSQL and needs undo retention in Oracle (ORA-01555 risk)',
        ],
      },
      {
        prompt: 'How do PostgreSQL and Oracle differ in where old row versions live, and what operational problem does each design create?',
        difficulty: 'advanced',
        keyPoints: [
          'PostgreSQL keeps old versions in the table itself; dead tuples must be removed by VACUUM, otherwise tables and indexes bloat',
          'Oracle updates in place and reconstructs older versions from undo segments',
          'Oracle long queries can fail with ORA-01555 snapshot too old when undo has been overwritten',
          'PostgreSQL long transactions prevent cleanup and can push the system toward transaction id wraparound',
        ],
      },
    ],
    prerequisites: ['Dirty, non-repeatable and phantom reads', 'MVCC basics'],
    versions: [
      { tech: 'PostgreSQL', range: '9.1+', note: 'Three distinct levels; SERIALIZABLE uses SSI since 9.1.' },
      { tech: 'Oracle Database', range: '12c and later', note: 'READ COMMITTED and SERIALIZABLE (snapshot isolation), plus read-only transactions.' },
    ],
    references: [
      { title: 'PostgreSQL documentation: Transaction Isolation', url: 'https://www.postgresql.org/docs/current/transaction-iso.html', kind: 'official' },
      { title: 'Oracle Database Concepts: Data Concurrency and Consistency', url: 'https://docs.oracle.com/en/database/oracle/oracle-database/19/cncpt/data-concurrency-and-consistency.html', kind: 'official' },
      { title: 'A Critique of ANSI SQL Isolation Levels (Berenson et al., 1995)', kind: 'paper', locator: 'Section 4, Snapshot Isolation' },
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'databases-tx-003',
    tags: ['select-for-update', 'skip-locked', 'deadlock', 'optimistic-locking', 'advisory-lock', 'lost-update'],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Choosing a locking mechanism for five concurrency problems',
    prompt:
      'All five situations run on PostgreSQL 16 at the default `READ COMMITTED` level. Match each with the mechanism that fits it **best**. Each mechanism is used at most once, and two are not used.',
    left: [
      {
        id: 'counter',
        text: 'Inside one short transaction, a handler reads `stock.quantity`, computes the new value in application code and writes it back. Under load some decrements disappear. Contention on popular items is high and the team does not want a retry loop.',
      },
      {
        id: 'queue',
        text: 'Ten workers poll a `job` table for the oldest pending job. Each must claim a different job, and no worker should wait behind a job that another worker is processing.',
      },
      {
        id: 'transfer',
        text: 'Transfers from account A to B and from B to A run concurrently. Each updates both account rows, and occasionally one of them fails with `deadlock detected`.',
      },
      {
        id: 'form',
        text: 'A back-office user opens a customer record, edits it for several minutes and saves. If a colleague saved the same record in the meantime, the second save must be rejected. No transaction may stay open while the user is thinking.',
      },
      {
        id: 'singleton',
        text: 'Every application instance starts the nightly reconciliation at 02:00. Only one instance may run it, and there is no natural table row that represents the job.',
      },
    ],
    right: [
      { id: 'for-update', text: '`SELECT ... FOR UPDATE` on the row before reading its value' },
      { id: 'skip-locked', text: '`SELECT ... FOR UPDATE SKIP LOCKED` with `LIMIT`' },
      { id: 'lock-order', text: 'Take the row locks in one agreed order, for example ascending id' },
      { id: 'version', text: 'A version column compared in the `WHERE` clause of the `UPDATE`' },
      { id: 'advisory', text: '`pg_try_advisory_lock` on an agreed key' },
      { id: 'for-share', text: '`SELECT ... FOR SHARE` on the row before reading its value' },
      { id: 'read-uncommitted', text: 'Run the transaction at `READ UNCOMMITTED`' },
    ],
    pairs: {
      counter: 'for-update',
      queue: 'skip-locked',
      transfer: 'lock-order',
      form: 'version',
      singleton: 'advisory',
    },
    explanation:
      '- **Lost update on a counter.** Two transactions read the same value and both write back "value minus one". `SELECT ... FOR UPDATE` takes the row lock before the read, so the second transaction waits and then reads the committed value. (An atomic `UPDATE stock SET quantity = quantity - 1` avoids the read altogether when the computation fits in SQL.)\n- **Job queue.** `FOR UPDATE SKIP LOCKED` returns the first rows that are not locked by someone else instead of waiting, so workers never queue behind each other and never pick the same job.\n- **Deadlock.** One transfer locks A then B, the other B then A. If every transaction locks rows in the same order, for example `SELECT ... WHERE id IN (a, b) ORDER BY id FOR UPDATE`, a cycle cannot form.\n- **Long edit.** A database lock cannot be held across user think time. Optimistic locking detects the conflict at write time: `UPDATE ... SET ..., version = version + 1 WHERE id = ? AND version = ?` updates zero rows if someone else got there first.\n- **Singleton job.** Advisory locks are application-defined locks on a number, not on a row. `pg_try_advisory_lock` returns false immediately for all but one session.\n\nThe unused items are traps. `FOR SHARE` lets both transactions read and then both try to upgrade to a write lock, which ends in a deadlock. `READ UNCOMMITTED` is the same as `READ COMMITTED` in PostgreSQL and fixes none of these.',
    productionImplications:
      'Pessimistic locks are simple and correct but hold a connection while they wait, so set `lock_timeout` and keep the locked section short; never call a remote service while holding a row lock. `SKIP LOCKED` queues work well up to moderate throughput, but a claimed job is only protected while its transaction is open, so long jobs need a status column or a lease instead. Optimistic locking pushes the conflict to the caller, which needs a defined behaviour (reload and merge, or HTTP 409/412). Session-level advisory locks are tied to the database session, which breaks behind PgBouncer in transaction pooling mode; use `pg_try_advisory_xact_lock` there.',
    misconceptions: [
      {
        claim: 'A shared lock (FOR SHARE) is the lighter, safer choice for read-modify-write.',
        correction:
          'Two sessions can both hold the shared lock and then each wait for the other to release it before updating. That is a deadlock by construction; take the exclusive row lock up front.',
      },
      {
        claim: 'PostgreSQL prevents deadlocks.',
        correction:
          'It detects them after `deadlock_timeout` (1 second by default) and aborts one participant. Prevention is the application\'s job: consistent lock order and short transactions.',
      },
      {
        claim: 'SKIP LOCKED gives a consistent view of the queue.',
        correction:
          'It deliberately returns an inconsistent view by leaving out locked rows. That is right for claiming work and wrong for reporting or for anything that must see every row.',
      },
    ],
    modelAnswer:
      'I match by what has to be protected and for how long. A read-modify-write in one short transaction is a lost update, so I lock the row with select for update before reading, or better, do the arithmetic in a single update statement. Workers claiming jobs use for update skip locked so they never wait on each other. The transfer deadlock comes from locking two rows in opposite orders, so I lock them in a fixed order such as ascending id. An edit that spans minutes cannot hold a database lock, so that is optimistic locking with a version column and a rejected save on mismatch. And the singleton job is an advisory lock with the try variant. I would avoid for share for read-modify-write because two sharers deadlock when they both try to write.',
    followUps: [
      {
        prompt: 'In the stock example, when is an optimistic version check a better choice than SELECT ... FOR UPDATE?',
        difficulty: 'intermediate',
        keyPoints: [
          'When conflicts are rare, optimistic locking avoids holding locks and connections',
          'When the read and the write happen in different transactions or requests',
          'Under high contention it degrades into repeated retries, where pessimistic locking queues instead',
          'It needs a retry or a user-facing conflict path either way',
        ],
      },
      {
        prompt: 'A worker claims a job with FOR UPDATE SKIP LOCKED and then processes it for ten minutes inside the same transaction. What problems does that cause, and what is the alternative?',
        difficulty: 'advanced',
        keyPoints: [
          'A ten-minute transaction holds back VACUUM and keeps a pooled connection busy',
          'If the worker dies, the lock is released and the job is retried, which is good, but only if processing is idempotent',
          'Alternative: claim in a short transaction by setting status and a lease expiry, commit, process, then mark done',
          'Leases need a reaper for expired claims and fencing against a slow worker that finishes after its lease expired',
        ],
      },
    ],
    prerequisites: ['Row-level locks', 'READ COMMITTED semantics', 'Lost update'],
    versions: [{ tech: 'PostgreSQL', range: '9.5+', note: 'SKIP LOCKED was added in 9.5.' }],
    references: [
      { title: 'PostgreSQL documentation: Explicit Locking', url: 'https://www.postgresql.org/docs/current/explicit-locking.html', kind: 'official' },
      { title: 'PostgreSQL documentation: SELECT, The Locking Clause', url: 'https://www.postgresql.org/docs/current/sql-select.html', kind: 'official' },
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 7, Preventing Lost Updates' },
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'databases-tx-004',
    tags: ['mvcc', 'read-committed', 'readers-writers', 'oracle', 'postgresql'],
    difficulty: 'foundational',
    format: 'true-false',
    interaction: 'boolean',
    title: 'Reading a row that another session is updating',
    prompt:
      'Statement: in both PostgreSQL 16 and Oracle Database 19c, at the default `READ COMMITTED` level, a plain `SELECT` (without `FOR UPDATE` or `FOR SHARE`) of a row that another session has updated but **not yet committed** waits until that session commits or rolls back.',
    answer: false,
    explanation:
      'The statement is false. Both databases use multiversion concurrency control (MVCC), and in both **readers do not wait for writers and writers do not wait for readers**. Only writers of the same row wait for each other.\n\nWhat the reader gets instead is the last committed version of the row:\n\n- **PostgreSQL** keeps the old row version in the table. The new version written by the uncommitted transaction is invisible to the reader\'s snapshot, so the reader returns the old one.\n- **Oracle** updates the block in place and keeps the before-image in undo. The reader notices that the block holds changes newer than its read point and rebuilds a read-consistent copy of the block from undo.\n\nThe belief usually comes from databases that implement `READ COMMITTED` with shared read locks, such as SQL Server in its traditional locking mode, where a reader does block behind an uncommitted update.\n\nA plain `SELECT` can still wait in PostgreSQL, but for a **table-level** lock, not a row lock: an `ACCESS EXCLUSIVE` lock held or requested by `ALTER TABLE`, `DROP`, `TRUNCATE`, `VACUUM FULL` or `LOCK TABLE` blocks every reader of that table.',
    productionImplications:
      'Because readers never block on row locks, long reports can run beside OLTP traffic without lock waits. The cost moves elsewhere: in PostgreSQL old versions stay in the table until VACUUM may remove them, so long readers cause bloat; in Oracle the reader needs enough undo, otherwise it fails with ORA-01555. When a `SELECT` does hang in PostgreSQL, look for a DDL statement or an explicit `LOCK TABLE` in `pg_stat_activity` and `pg_locks`, not for a concurrent `UPDATE`.',
    misconceptions: [
      {
        claim: 'At READ COMMITTED a reader has to wait for uncommitted changes so that it does not read dirty data.',
        correction:
          'MVCC avoids dirty reads without waiting: the reader is given the last committed version of the row, from the table in PostgreSQL or rebuilt from undo in Oracle.',
      },
      {
        claim: 'A plain SELECT in PostgreSQL can never be blocked.',
        correction:
          'It is never blocked by row locks, but it does wait for an `ACCESS EXCLUSIVE` table lock, including one that is only queued, for example by an `ALTER TABLE` waiting behind a long transaction.',
      },
    ],
    modelAnswer:
      'False. Both PostgreSQL and Oracle are multiversion databases, so a reader never waits for a writer. The reader simply sees the last committed version of the row. PostgreSQL finds it because the old row version is still in the table and the new one is not visible to the reader\'s snapshot; Oracle rebuilds the old version of the block from undo. Only two writers of the same row wait for each other. In PostgreSQL a plain select can wait, but only for a table-level access exclusive lock from DDL or LOCK TABLE, not because of a row update.',
    followUps: [
      {
        prompt: 'In PostgreSQL, which operations can make a plain `SELECT` wait, and why can a fast `ALTER TABLE` cause many readers to wait?',
        difficulty: 'intermediate',
        keyPoints: [
          'ACCESS EXCLUSIVE locks from ALTER TABLE, DROP, TRUNCATE, VACUUM FULL, REINDEX without CONCURRENTLY and LOCK TABLE conflict with the ACCESS SHARE lock of a SELECT',
          'Lock requests queue: once the ALTER waits behind a long transaction, new SELECTs queue behind the ALTER',
          'lock_timeout on DDL statements limits that window',
        ],
      },
      {
        prompt: 'A report in Oracle and one in PostgreSQL both run for three hours beside heavy updates. What can go wrong in each database?',
        difficulty: 'advanced',
        keyPoints: [
          'Oracle: the undo needed to rebuild old block versions can be overwritten, and the query fails with ORA-01555 snapshot too old',
          'PostgreSQL: the report\'s snapshot holds back the xmin horizon, so VACUUM cannot remove dead row versions in any table and bloat grows',
          'Mitigations: undo retention sized for the longest query in Oracle; in PostgreSQL run the report on a replica or split it, and monitor the oldest snapshot age',
        ],
      },
    ],
    prerequisites: ['MVCC basics', 'Row-level locks'],
    versions: [
      { tech: 'PostgreSQL', range: 'all supported versions' },
      { tech: 'Oracle Database', range: '19c and later' },
    ],
    references: [
      { title: 'PostgreSQL documentation: Concurrency Control, Introduction', url: 'https://www.postgresql.org/docs/current/mvcc-intro.html', kind: 'official' },
      { title: 'Oracle Database 19c Concepts: Data Concurrency and Consistency', url: 'https://docs.oracle.com/en/database/oracle/oracle-database/19/cncpt/data-concurrency-and-consistency.html', kind: 'official' },
    ],
    estimatedSeconds: 45,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'databases-tx-005',
    tags: ['read-committed', 'lost-update', 'conditional-update', 'row-locks', 'postgresql', 'oracle'],
    difficulty: 'intermediate',
    format: 'sql-analysis',
    interaction: 'single',
    title: 'Two withdrawals that race on one balance',
    prompt:
      'PostgreSQL 16 at the default `READ COMMITTED` level. Row 1 of `account` has `balance = 150`. Two sessions each try to withdraw 100 with the same single statement, interleaved as shown.\n\nWhat does session B\'s `UPDATE` do, and what is the balance after step 6?',
    exhibits: [
      {
        id: 'timeline',
        kind: 'table',
        title: 'Interleaving',
        columns: ['Step', 'Session A', 'Session B'],
        rows: [
          [1, 'BEGIN;', ''],
          [2, 'UPDATE account SET balance = balance - 100 WHERE id = 1 AND balance >= 100;  -- UPDATE 1', ''],
          [3, '', 'BEGIN;'],
          [4, '', 'UPDATE account SET balance = balance - 100 WHERE id = 1 AND balance >= 100;'],
          [5, 'COMMIT;', ''],
          [6, '', 'COMMIT;'],
        ],
      },
    ],
    options: [
      {
        id: 'recheck',
        text: 'It waits until A commits, re-evaluates its `WHERE` clause on the row version A committed, finds no match and reports `UPDATE 0`. The balance is 50.',
        rationale:
          'Correct. At `READ COMMITTED`, an `UPDATE` that finds its target row locked waits for the other transaction. If that one commits, PostgreSQL re-checks the `WHERE` condition against the new row version (balance 50), which no longer satisfies `balance >= 100`.',
      },
      {
        id: 'negative',
        text: 'It waits until A commits, then subtracts 100 from the committed value of 50 and reports `UPDATE 1`. The balance is -50.',
        rationale:
          'The `SET` expression is indeed applied to the newest committed version, but only after the `WHERE` condition has been checked again on that version. The condition fails, so nothing is written.',
      },
      {
        id: 'lost-update',
        text: 'It waits until A commits, then writes 150 - 100 computed from its own snapshot and reports `UPDATE 1`. The balance is 50 and one withdrawal is lost.',
        rationale:
          'An `UPDATE` never writes values computed from an outdated row version. After waiting it works on the newest version. A lost update needs a separate `SELECT` followed by an `UPDATE` that writes a value computed in the application.',
      },
      {
        id: 'serialization-error',
        text: 'It waits until A commits and then fails with `could not serialize access due to concurrent update`. The balance is 50.',
        rationale:
          'That error is what `REPEATABLE READ` and `SERIALIZABLE` raise in this situation, because their transaction snapshot must not move. At `READ COMMITTED` the statement continues on the new row version.',
      },
      {
        id: 'no-wait',
        text: 'It does not wait at step 4: it reads balance 150 from its snapshot, passes the check, and blocks only at its `COMMIT`.',
        rationale:
          'Row locks are taken by the `UPDATE` itself, not at commit. Session B needs the lock that A holds on row 1, so it blocks at step 4.',
      },
    ],
    answer: 'recheck',
    explanation:
      'The PostgreSQL documentation describes this case for `READ COMMITTED`: an `UPDATE` first finds its target rows using the statement\'s snapshot. If a target row is being changed by a concurrent transaction, the updater **waits**. If that transaction rolls back, the updater goes on with the original row. If it commits, the updater takes the **newly committed version**, evaluates the `WHERE` clause again on it, and applies the `SET` expressions to it if it still matches.\n\nHere session B finds row 1 (balance 150 in its snapshot), but A holds the row lock. When A commits with balance 50, B re-checks `balance >= 100` on the new version, it is false, and B updates nothing: `UPDATE 0`. The final balance is 50, with exactly one withdrawal applied.\n\nThis is why a **single conditional `UPDATE`** is a safe way to apply a guarded change even at `READ COMMITTED`, and why the application should check the affected-row count to know whether the withdrawal happened.\n\nTwo limits of the mechanism:\n\n- The re-check applies only to rows the statement already found. Rows that start to match because of the concurrent change are not picked up, because the search is not repeated.\n- At `REPEATABLE READ` or `SERIALIZABLE` the same interleaving makes B fail with a serialization error, and the application must retry.\n\nOracle reaches the same outcome by a different route: when the blocked update finds that a column used in its `WHERE` clause has changed, it rolls back the statement\'s work and restarts the statement with a new read-consistent point.',
    productionImplications:
      'Put the guard into the `UPDATE` (`WHERE balance >= :amount`, `WHERE stock >= :qty`, `WHERE status = \'PENDING\'`) and treat an affected-row count of 0 as "rule not satisfied". That is cheaper and safer than reading the value first and deciding in Java or Python, which allows lost updates unless the read takes a row lock. Under contention the second session waits for the first to commit, so keep these transactions short. If you raise the isolation level for other reasons, add a retry for SQLSTATE `40001`, because the same statement then fails instead of re-checking.',
    misconceptions: [
      {
        claim: 'At READ COMMITTED, concurrent UPDATE statements can lose updates.',
        correction:
          'Two `UPDATE ... SET x = x - 1` statements on the same row cannot lose a change: the second waits and works on the committed result. Lost updates come from read-then-write in separate statements.',
      },
      {
        claim: 'After waiting, PostgreSQL re-runs the whole UPDATE statement with a fresh snapshot.',
        correction:
          'It re-evaluates the condition only for the rows it had already found, on their new versions. It does not search the table again for rows that now match.',
      },
    ],
    modelAnswer:
      'Session B blocks at its update because A holds the row lock. When A commits, PostgreSQL at read committed takes the newly committed row version, balance fifty, re-evaluates the where clause on it, and since fifty is not at least a hundred, B updates zero rows. So the balance is fifty and only one withdrawal happened. That is why I put the guard into the update itself and check the affected-row count. At repeatable read the same interleaving would give B a serialization error instead, and Oracle gets the same result as PostgreSQL by restarting the statement.',
    followUps: [
      {
        prompt: 'The code is rewritten as `SELECT balance FROM account WHERE id = 1`, a check in Java, then `UPDATE account SET balance = ? WHERE id = 1`. What can happen now, and what are two ways to make it safe?',
        difficulty: 'intermediate',
        keyPoints: [
          'Both sessions read 150, both pass the check, both write 50: one withdrawal is lost, or with a computed value the balance can go wrong',
          'Lock the row while reading: SELECT ... FOR UPDATE',
          'Or use optimistic locking with a version column and check the affected-row count',
          'Or go back to the single conditional UPDATE',
        ],
      },
      {
        prompt: 'Give an example where the per-row re-check at READ COMMITTED produces a result that no serial order of the two transactions could produce.',
        difficulty: 'advanced',
        keyPoints: [
          'A statement whose WHERE clause selects rows by a value that a concurrent transaction changes, for example DELETE WHERE status = \'X\' while another transaction moves rows into or out of status X',
          'Rows the concurrent transaction moved into the set are not found, because the search used the old snapshot',
          'Rows it moved out are re-checked and skipped',
          'The documentation warns that READ COMMITTED is unsuitable for commands with complex search conditions; use a higher isolation level or explicit locks',
        ],
      },
    ],
    prerequisites: ['READ COMMITTED semantics', 'Row-level locks'],
    versions: [
      { tech: 'PostgreSQL', range: 'all supported versions', note: 'Behaviour at READ COMMITTED; REPEATABLE READ and SERIALIZABLE raise a serialization failure instead.' },
      { tech: 'Oracle Database', range: '19c and later', note: 'Same outcome through statement restart.' },
    ],
    references: [
      { title: 'PostgreSQL documentation: Transaction Isolation, Read Committed Isolation Level', url: 'https://www.postgresql.org/docs/current/transaction-iso.html', kind: 'official' },
      { title: 'Expert Oracle Database Architecture (Kyte, Kuhn)', kind: 'book', locator: 'Chapter 7, Concurrency and Multiversioning: Write Consistency' },
    ],
    hints: ['Does session B wait at step 4?', 'After A commits, which version of the row does B look at, and what happens to its `WHERE` clause?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'databases-tx-006',
    tags: ['error-handling', 'serialization-failure', 'lock-timeout', 'snapshot-too-old', 'oracle', 'postgresql'],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Six transaction errors and what each one means',
    prompt:
      'A service runs on PostgreSQL 16 in one region and on Oracle Database 19c in another, and the on-call engineer sees the errors below. Match each error with its cause. Two causes are not used.',
    left: [
      { id: 'pg-40001', text: 'PostgreSQL: `could not serialize access due to read/write dependencies among transactions` (SQLSTATE `40001`)' },
      { id: 'pg-25p02', text: 'PostgreSQL: `current transaction is aborted, commands ignored until end of transaction block` (SQLSTATE `25P02`)' },
      { id: 'pg-55p03', text: 'PostgreSQL: `canceling statement due to lock timeout` (SQLSTATE `55P03`)' },
      { id: 'ora-08177', text: 'Oracle: `ORA-08177: can\'t serialize access for this transaction`' },
      { id: 'ora-01555', text: 'Oracle: `ORA-01555: snapshot too old`' },
      { id: 'ora-00054', text: 'Oracle: `ORA-00054: resource busy and acquire with NOWAIT specified or timeout expired`' },
    ],
    right: [
      { id: 'ssi', text: 'A `SERIALIZABLE` transaction was aborted because its reads and another transaction\'s writes formed a dependency pattern that no serial order explains.' },
      { id: 'earlier-error', text: 'A previous statement in the same transaction failed, and the code kept sending statements without rolling back the transaction or to a savepoint.' },
      { id: 'lock-wait', text: 'A statement waited for a lock longer than the configured maximum and was cancelled; the session holding the lock carries on.' },
      { id: 'row-changed', text: 'A `SERIALIZABLE` transaction tried to modify a row that another transaction changed and committed after this transaction began.' },
      { id: 'undo', text: 'A long-running query needed old data to rebuild its read-consistent view, and that undo had already been overwritten.' },
      { id: 'nowait', text: 'A statement asked for a lock without waiting, or with a short wait, for example DDL on a table with uncommitted DML or `SELECT ... FOR UPDATE NOWAIT`, and the resource was in use.' },
      { id: 'deadlock', text: 'Two sessions each waited for a lock held by the other, and the database broke the cycle by failing one of them.' },
      { id: 'statement-timeout', text: 'A statement ran longer than the configured statement time limit and was cancelled, whether or not it was waiting for a lock.' },
    ],
    pairs: {
      'pg-40001': 'ssi',
      'pg-25p02': 'earlier-error',
      'pg-55p03': 'lock-wait',
      'ora-08177': 'row-changed',
      'ora-01555': 'undo',
      'ora-00054': 'nowait',
    },
    explanation:
      '- **`40001` with "read/write dependencies"** is PostgreSQL\'s Serializable Snapshot Isolation at work: no row conflict occurred, but the reads and writes of concurrent `SERIALIZABLE` transactions formed a dangerous cycle. The whole transaction must be retried. (`40001` with the text "due to concurrent update" is the row-conflict variant, also raised at `REPEATABLE READ`.)\n- **`25P02`** is not a cause in itself. In PostgreSQL any error aborts the whole transaction, and every following statement is rejected until `ROLLBACK`. The real error is the one before it in the log. Oracle behaves differently: a failed statement is rolled back on its own and the transaction remains usable.\n- **`55P03` with "lock timeout"** comes from `lock_timeout`. The cancelled statement was waiting, not working; the culprit is the session holding the lock. The same SQLSTATE is raised by `NOWAIT`.\n- **ORA-08177** is Oracle `SERIALIZABLE` (snapshot isolation) detecting that a row it wants to change was changed by another transaction that committed after its snapshot was taken.\n- **ORA-01555** means the undo needed to rebuild old block versions for a long query was reused. Longer undo retention, a larger undo tablespace or a shorter query helps.\n- **ORA-00054** is raised immediately when a lock cannot be acquired with `NOWAIT`, which is the default behaviour of DDL; `DDL_LOCK_TIMEOUT` turns it into a bounded wait that ends with the same error.\n\nThe unused causes belong to deadlocks (PostgreSQL `40P01`, Oracle ORA-00060) and to `statement_timeout` (`57014`, `canceling statement due to statement timeout`).',
    productionImplications:
      'Classify errors by SQLSTATE or ORA code in the data-access layer instead of by message text, and decide per class: retry the whole transaction (`40001`, `40P01`, ORA-08177, ORA-00060), back off and retry later (`55P03`, ORA-00054), or fail and alert (`25P02` hides the original error; ORA-01555 needs undo sizing or a shorter query). Log the first error of a transaction; with PostgreSQL, alerting on `25P02` alone sends people looking in the wrong place. Retrying a single statement after `40001` is not enough; the transaction\'s reads must be repeated too.',
    misconceptions: [
      {
        claim: 'After a failed statement, a PostgreSQL transaction can continue as in Oracle.',
        correction:
          'PostgreSQL aborts the whole transaction on any error. Use a savepoint before a statement that may fail, or a construct such as `INSERT ... ON CONFLICT`, if the transaction must continue.',
      },
      {
        claim: 'A lock timeout error means the cancelled statement was slow.',
        correction:
          'It was waiting for another session. Find the lock holder, for example with `pg_blocking_pids()` in PostgreSQL or `V$SESSION.BLOCKING_SESSION` in Oracle.',
      },
    ],
    modelAnswer:
      'Forty-oh-oh-one with read/write dependencies is PostgreSQL serializable aborting a transaction because of a dependency cycle, so I retry the whole transaction. Twenty-five-P-oh-two means an earlier statement already failed and the transaction is aborted; the real error is the one before it. Fifty-five-P-oh-three with lock timeout means the statement waited too long for a lock and someone else holds it. ORA-08177 is Oracle serializable hitting a row that another transaction changed and committed after its snapshot. ORA-01555 is undo that was overwritten before a long query finished. ORA-00054 is a lock that could not be acquired without waiting, typically DDL on a busy table.',
    followUps: [
      {
        prompt: 'Which of these errors should a generic retry wrapper retry automatically, and what must that wrapper retry exactly?',
        difficulty: 'intermediate',
        keyPoints: [
          'Serialization failures and deadlocks (40001, 40P01, ORA-08177, ORA-00060) are safe to retry by design',
          'Retry the whole transaction from its first read, not the failed statement',
          'Bound the attempts and add jittered backoff',
          'Lock timeouts may be retried with backoff; 25P02 and ORA-01555 need the underlying cause fixed',
        ],
      },
      {
        prompt: 'Why does Oracle report a deadlock as an error on one statement while PostgreSQL aborts a whole transaction, and how does that change application code?',
        difficulty: 'advanced',
        keyPoints: [
          'Oracle rolls back only the statement that detected the deadlock (statement-level rollback); the transaction still holds its other locks',
          'The Oracle application must roll back or retry explicitly, otherwise the other session may keep waiting',
          'PostgreSQL aborts the victim transaction entirely, releasing all its locks',
          'In both cases the right response is usually to roll back and retry the whole unit of work',
        ],
      },
    ],
    prerequisites: ['Isolation levels', 'Row-level locks', 'MVCC basics'],
    versions: [
      { tech: 'PostgreSQL', range: '9.1+', note: 'SSI-based SERIALIZABLE since 9.1; lock_timeout since 9.3.' },
      { tech: 'Oracle Database', range: '19c and later' },
    ],
    references: [
      { title: 'PostgreSQL documentation: PostgreSQL Error Codes', url: 'https://www.postgresql.org/docs/current/errcodes-appendix.html', kind: 'official' },
      { title: 'PostgreSQL documentation: Transaction Isolation', url: 'https://www.postgresql.org/docs/current/transaction-iso.html', kind: 'official' },
      { title: 'Oracle Database 19c Concepts: Data Concurrency and Consistency', url: 'https://docs.oracle.com/en/database/oracle/oracle-database/19/cncpt/data-concurrency-and-consistency.html', kind: 'official' },
      { title: 'Oracle Database 19c Concepts: Transactions, Statement-Level Atomicity', url: 'https://docs.oracle.com/en/database/oracle/oracle-database/19/cncpt/transactions.html', kind: 'official' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'databases-tx-007',
    tags: ['foreign-keys', 'row-locks', 'table-locks', 'deadlock', 'oracle', 'postgresql'],
    difficulty: 'expert',
    format: 'sql-analysis',
    interaction: 'multi',
    title: 'What an uncommitted child insert blocks on the parent table',
    prompt:
      'The same schema exists on PostgreSQL 16 and on Oracle Database 19c: `orders(id PRIMARY KEY, status, external_ref UNIQUE)` and `order_line(id PRIMARY KEY, order_id REFERENCES orders(id), qty)`. There is **no index** on `order_line.order_id`, and no foreign key references `orders.external_ref`.\n\nSession A inserts an `order_line` row for order 10 and leaves its transaction open. Which statements about other sessions are correct? Select all that apply.',
    options: [
      {
        id: 'pg-status',
        text: 'PostgreSQL: `UPDATE orders SET status = \'PAID\' WHERE id = 10` completes without waiting for A, because it changes no key column.',
        rationale:
          'Correct. The foreign key check of A\'s insert locks order 10 in `FOR KEY SHARE` mode. An `UPDATE` that changes no key column takes `FOR NO KEY UPDATE`, which does not conflict with `FOR KEY SHARE`.',
      },
      {
        id: 'pg-external-ref',
        text: 'PostgreSQL: `UPDATE orders SET external_ref = \'X-1\' WHERE id = 10` completes without waiting, because no foreign key references `external_ref`.',
        rationale:
          'Wrong. PostgreSQL treats every column with a unique index that a foreign key **could** use as a key column. Changing `external_ref` takes `FOR UPDATE`, which conflicts with A\'s `FOR KEY SHARE`, so the update waits.',
      },
      {
        id: 'pg-delete',
        text: 'PostgreSQL: `DELETE FROM orders WHERE id = 10` waits until A commits or rolls back, because a delete takes the strongest row lock.',
        rationale:
          'Correct. A `DELETE` takes the `FOR UPDATE` row lock, which conflicts with `FOR KEY SHARE`. After A commits, the delete fails with a foreign key violation (or cascades, if so declared).',
      },
      {
        id: 'pg-auto-index',
        text: 'PostgreSQL: declaring the foreign key created an index on `order_line.order_id`, so the missing index applies only to Oracle.',
        rationale:
          'Wrong. PostgreSQL indexes the referenced side (a primary key or unique constraint is required) but never creates an index on the referencing columns. Without one, every parent delete or key update scans `order_line`.',
      },
      {
        id: 'ora-delete',
        text: 'Oracle: `DELETE FROM orders WHERE id = 10` waits for A, because the unindexed foreign key makes it take a table lock on `order_line`.',
        rationale:
          'Correct. A\'s uncommitted insert prevents that table lock. Oracle takes a full table lock on the child table when a parent key is deleted or updated and the foreign key column is not indexed. That lock conflicts with the row-exclusive table lock that A\'s insert holds on `order_line`.',
      },
      {
        id: 'ora-row-share',
        text: 'Oracle: A\'s insert placed a shared lock on the `orders` row for order 10, so no session can update any column of that row until A ends.',
        rationale:
          'Wrong. Oracle has no shared row locks: it locks only rows it modifies, always exclusively, and DML on the child table takes no table lock on the parent. An update of `status` on order 10 proceeds.',
      },
    ],
    answer: ['pg-status', 'pg-delete', 'ora-delete'],
    explanation:
      '**PostgreSQL.** The foreign key is enforced by system triggers. Inserting a child row runs the equivalent of `SELECT 1 FROM orders WHERE id = 10 FOR KEY SHARE`, so the parent row cannot be deleted or have its key changed until the inserting transaction ends. Four row lock modes interact here:\n\n- `FOR KEY SHARE` (the child insert) conflicts only with `FOR UPDATE`.\n- `FOR NO KEY UPDATE` is taken by an `UPDATE` that changes no key column, so it proceeds.\n- `FOR UPDATE` is taken by `DELETE` and by an `UPDATE` that changes a key column, so these wait.\n\nThe subtle part is the definition of a key column. The documentation says it is any column with a unique index that can be used by a foreign key, whether or not a foreign key exists. So an update of `external_ref` waits even though nothing references it.\n\n**Oracle.** Oracle never locks a row it only reads, and DML on a child table takes no lock on the parent table. The risk is on the other side: when a parent key is deleted or updated and the foreign key column of the child is **not indexed**, Oracle takes a full table lock on the child for the duration of that statement. A pending insert in `order_line` holds a lock that conflicts with it, so the delete waits, and once it holds that lock, other sessions\' DML on `order_line` is blocked until the statement ends. This is a classic source of blocking chains and deadlocks.\n\nIndexing foreign key columns removes the Oracle table lock and the PostgreSQL child-table scan on parent delete.',
    productionImplications:
      'Index foreign key columns on any table whose parent rows are deleted or have their keys updated; in Oracle this avoids table-level locks and deadlocks, in PostgreSQL it avoids a sequential scan of the child per deleted parent row. In PostgreSQL, unique columns on a hot parent row (an external reference, a slug) make otherwise harmless updates conflict with child inserts; parents such as `account` or `orders` that receive many child inserts and frequent updates can show unexpected lock waits. Long transactions that insert children extend these waits, so keep them short and set `lock_timeout`.',
    misconceptions: [
      {
        claim: 'Inserting a child row locks the parent row against all changes until commit.',
        correction:
          'In PostgreSQL it only blocks deletes and key changes (`FOR KEY SHARE`). In Oracle the parent row is not locked at all.',
      },
      {
        claim: 'In PostgreSQL only columns that a foreign key actually references count as key columns.',
        correction:
          'Any column with a unique index usable by a foreign key counts, so updates of such columns take the stronger `FOR UPDATE` lock.',
      },
      {
        claim: 'Databases index foreign key columns automatically.',
        correction:
          'Neither PostgreSQL nor Oracle does. Both require an index on the referenced side, not on the referencing side.',
      },
    ],
    modelAnswer:
      'In PostgreSQL the child insert takes a for key share lock on the parent row. An update that does not touch key columns takes for no key update, which is compatible, so the status update goes through. A delete takes for update, which conflicts, so it waits. The trap is that key columns include any column with a usable unique index, so updating external ref also waits, even though no foreign key references it. And PostgreSQL does not index the referencing column for me. In Oracle the parent row is not locked at all, but because the foreign key column is unindexed, deleting the parent needs a table lock on the child, which conflicts with A\'s pending insert, so the delete waits, and once it has the lock it blocks other DML on the child until the statement finishes. The fix in both is to index the foreign key column.',
    followUps: [
      {
        prompt: 'On Oracle, two sessions delete different parent rows while other sessions insert child rows, and you see ORA-00060 deadlocks. Explain how an unindexed foreign key produces them and how you prove it.',
        difficulty: 'expert',
        keyPoints: [
          'Each parent delete needs a share-type table lock on the child, which conflicts with any uncommitted child DML',
          'A session that holds uncommitted child DML and then deletes a parent waits for the other, which does the same: a cycle',
          'The deadlock trace file shows TM enqueue waits on the child table rather than TX row waits',
          'Index the foreign key column; then the deletes take only row locks',
        ],
      },
      {
        prompt: 'PostgreSQL shows `MultiXact` growth and members-space warnings on a busy parent table. How is that related to foreign keys?',
        difficulty: 'expert',
        keyPoints: [
          'When several transactions hold row locks on the same row (for example FOR KEY SHARE from many concurrent child inserts), PostgreSQL records them in a MultiXact',
          'Heavy child-insert traffic on a few hot parent rows creates many MultiXacts',
          'MultiXact ids also need freezing by VACUUM and have their own wraparound limits',
          'Mitigations: keep transactions short, make sure vacuum keeps up, reconsider foreign keys to very hot parent rows',
        ],
      },
    ],
    prerequisites: ['Row-level locks', 'Foreign key constraints', 'Deadlocks'],
    versions: [
      { tech: 'PostgreSQL', range: '9.3+', note: 'FOR KEY SHARE and FOR NO KEY UPDATE were introduced in 9.3.' },
      { tech: 'Oracle Database', range: '19c and later' },
    ],
    references: [
      { title: 'PostgreSQL documentation: Explicit Locking, Row-Level Locks', url: 'https://www.postgresql.org/docs/current/explicit-locking.html', kind: 'official' },
      { title: 'PostgreSQL documentation: Constraints, Foreign Keys', url: 'https://www.postgresql.org/docs/current/ddl-constraints.html', kind: 'official' },
      { title: 'Oracle Database 19c Concepts: Data Concurrency and Consistency, Locks and Foreign Keys', url: 'https://docs.oracle.com/en/database/oracle/oracle-database/19/cncpt/data-concurrency-and-consistency.html', kind: 'official' },
    ],
    hints: ['Which row lock does a PostgreSQL foreign key check take on the parent row, and what conflicts with it?', 'What makes Oracle lock a whole child table?'],
    estimatedSeconds: 180,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', fingerprint: '37c3079cac01b456', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against PostgreSQL current documentation, section 13.3.2 Row-Level Locks, and Oracle Database 19c Concepts (locks and unindexed foreign keys).' },
  },
  {
    id: 'databases-tx-008',
    tags: ['oracle', 'postgresql', 'migration', 'statement-atomicity', 'isolation-levels', 'error-handling'],
    difficulty: 'expert',
    format: 'case-study',
    interaction: 'open',
    title: 'Moving a transactional service from Oracle to PostgreSQL',
    prompt:
      'A Java service built on Oracle Database 19c is moving to PostgreSQL 16. It uses JDBC with Spring `@Transactional`, a few stored procedures being rewritten in PL/pgSQL, Flyway migrations, and several `SELECT ... FOR UPDATE WAIT 5` queries. Some batch jobs catch `DuplicateKeyException` and carry on. The integration test suite passes against PostgreSQL.\n\nWhich transaction and concurrency behaviours would you review before the cut-over? For each, explain why it can break in production although the tests pass, and how you would de-risk it.',
    rubric: [
      { id: 'statement-atomicity', text: 'Explains that Oracle rolls back only a failed statement while PostgreSQL aborts the whole transaction (SQLSTATE 25P02 for later statements), so catch-and-continue code breaks; proposes savepoints or INSERT ... ON CONFLICT', weight: 3, level: 'must' },
      { id: 'isolation-mapping', text: 'Maps isolation levels by behaviour, not name: Oracle SERIALIZABLE is snapshot isolation, close to PostgreSQL REPEATABLE READ; PostgreSQL SERIALIZABLE adds SSI and needs retries on 40001', weight: 2, level: 'must' },
      { id: 'lock-wait', text: 'Notes that FOR UPDATE WAIT n has no PostgreSQL equivalent and replaces it with SET LOCAL lock_timeout (or NOWAIT), mapping the error to SQLSTATE 55P03', weight: 2, level: 'must' },
      { id: 'ddl', text: 'Contrasts implicit commits around Oracle DDL with transactional DDL in PostgreSQL, and its effect on migration scripts and on statements that cannot run in a transaction', weight: 2, level: 'must' },
      { id: 'error-codes', text: 'Updates retry and error classification from ORA codes to SQLSTATEs (40001, 40P01, 55P03, 23505) rather than relying on driver message text', weight: 2, level: 'senior' },
      { id: 'empty-string', text: 'Flags that Oracle treats an empty string as NULL while PostgreSQL does not, affecting NOT NULL constraints, uniqueness and comparisons', weight: 2, level: 'senior' },
      { id: 'mvcc-ops', text: 'Explains the different cost of long transactions: undo and ORA-01555 in Oracle, versus bloat and a held-back xmin horizon in PostgreSQL; adds idle_in_transaction_session_timeout and monitoring', weight: 2, level: 'senior' },
      { id: 'autonomous', text: 'Identifies PL/SQL features without a direct PL/pgSQL equivalent, such as autonomous transactions for audit logging, and the consequences of the workarounds', weight: 1, level: 'senior' },
      { id: 'tests', text: 'Explains why the tests pass (single-threaded, no mid-transaction failures, no contention) and adds concurrency tests, fault injection and a production-like load replay', weight: 2, level: 'staff' },
      { id: 'rollout', text: 'Plans the cut-over with observability on error classes, lock waits and serialization failures, and a defined rollback path', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Assumes isolation level names mean the same thing in both databases',
      'Believes a failed statement leaves a PostgreSQL transaction usable',
      'Treats a passing integration test suite as proof of identical concurrency behaviour',
      'Translates FOR UPDATE WAIT 5 into a plain FOR UPDATE without a timeout',
    ],
    explanation:
      'A port like this usually fails on behaviours that the tests never exercise: errors in the middle of a transaction, contention, and timing.\n\n**Statement-level atomicity.** In Oracle a failing statement is rolled back on its own and the transaction continues. In PostgreSQL any error puts the transaction into an aborted state, and every later statement fails with `current transaction is aborted` (`25P02`) until rollback. A batch job that catches a duplicate key and continues works on Oracle and fails on PostgreSQL at the first duplicate. Fixes: `INSERT ... ON CONFLICT DO NOTHING` where a unique constraint defines the duplicate, or a savepoint around the risky statement (the pgJDBC `autosave` option automates this, at a cost).\n\n**Isolation levels.** Oracle\'s default is `READ COMMITTED`; its `SERIALIZABLE` reads a snapshot from the start of the transaction and fails with ORA-08177 when a row it tries to change was changed by a transaction that committed after it began. Oracle does not take read locks, so data that a serializable transaction only read can still be changed by another one, which makes it snapshot isolation with write skew possible rather than the full ANSI definition. The closest PostgreSQL level is `REPEATABLE READ`. PostgreSQL `SERIALIZABLE` is stronger: it can also abort transactions that never touched the same row, so the retry loop must cover `40001` from any statement, including `COMMIT`.\n\n**Lock waits.** `FOR UPDATE WAIT 5` does not exist in PostgreSQL. Use `SET LOCAL lock_timeout = \'5s\'` inside the transaction before the locking query, or `NOWAIT`, and map `55P03` to the same handling as ORA-30006 or ORA-00054 before. `SKIP LOCKED` exists in both.\n\n**DDL.** Oracle commits before and after each DDL statement, so a failed migration is partially applied. PostgreSQL runs DDL inside the transaction, so a Flyway migration rolls back as a whole, but statements such as `CREATE INDEX CONCURRENTLY` cannot run in a transaction block, so Flyway needs `executeInTransaction=false` for that migration (and `flyway.postgresql.transactional.lock=false` where its transactional lock interferes). DDL also holds its locks until commit.\n\n**Empty strings.** Oracle stores `\'\'` as `NULL`. On PostgreSQL the same code stores an empty string, which passes `NOT NULL`, counts in unique constraints and is not found by `IS NULL`.\n\n**Long transactions.** In Oracle a long query risks ORA-01555 (snapshot too old) when the undo it needs has been overwritten. In PostgreSQL a long or idle-in-transaction session keeps VACUUM from removing row versions that its snapshot could still need, so dead tuples and bloat grow. Set `idle_in_transaction_session_timeout` and monitor the oldest transaction.\n\n**PL/SQL specifics.** Autonomous transactions, commonly used to write audit rows that survive a rollback, have no direct PL/pgSQL equivalent; workarounds use a separate connection (for example `dblink`) or move the audit write into the application.\n\n**De-risking.** Concurrency tests that run conflicting transactions in parallel threads, tests that inject failures in the middle of transactions, a review of every catch block inside a transaction, and dashboards for SQLSTATE classes and lock waits during the cut-over.',
    productionImplications:
      'Budget the migration review around error paths and contention, not syntax: the syntax errors are found by the tests, the semantic differences are not. Grep for exception handlers inside transactional methods, for `WAIT n` and `NOWAIT`, for isolation level settings and for code that compares strings to empty values. Plan for a period of double observability where error rates per SQLSTATE, lock wait time, serialization failures and long-transaction age are watched against the Oracle baseline. Retry logic must be updated before the cut-over, because ORA codes never appear on PostgreSQL and a retry wrapper keyed on them silently stops working.',
    misconceptions: [
      {
        claim: 'Oracle SERIALIZABLE and PostgreSQL SERIALIZABLE give the same guarantees.',
        correction:
          'Oracle SERIALIZABLE is snapshot isolation and permits write skew; PostgreSQL SERIALIZABLE is true serializability with extra aborts. Oracle\'s behaviour corresponds to PostgreSQL REPEATABLE READ.',
      },
      {
        claim: 'If the integration tests pass on the new database, the transactional behaviour is equivalent.',
        correction:
          'Typical integration tests run one transaction at a time and rarely fail in the middle of one. Statement atomicity, lock waits and serialization failures appear only under concurrency and errors.',
      },
    ],
    modelAnswer:
      'I would focus on behaviour the tests do not exercise. First, statement atomicity: Oracle rolls back only a failed statement, while PostgreSQL aborts the whole transaction, so the batch jobs that catch duplicate keys and continue will fail at the first duplicate. I would rewrite them with insert on conflict, or use savepoints where that does not fit.\n\nSecond, isolation: Oracle serializable is snapshot isolation, which corresponds to repeatable read in PostgreSQL. If we use PostgreSQL serializable we get stronger guarantees and more serialization failures, so the retry logic has to handle forty-oh-oh-one, including at commit.\n\nThird, locking: for update wait five does not exist, so I would set a local lock timeout of five seconds before the query and map fifty-five-P-oh-three to the old handling. All retry and error classification moves from ORA codes to SQLSTATEs.\n\nFourth, DDL: PostgreSQL runs DDL in the transaction, so Flyway migrations roll back as a whole, but concurrent index builds need their own migration configured to run outside a transaction.\n\nFifth, data semantics: Oracle turns empty strings into null, PostgreSQL does not, which affects not null and unique constraints. And long transactions behave differently: undo errors in Oracle, bloat in PostgreSQL, so I would set an idle in transaction timeout.\n\nTo de-risk it I would review every catch block inside a transaction, add concurrency and fault-injection tests, replay production-like load, and watch error classes and lock waits closely during the cut-over with a rollback plan.',
    followUps: [
      {
        prompt: 'A batch job inserts 10,000 rows in one transaction and, on Oracle, skips the occasional duplicate by catching the exception. On PostgreSQL it fails at the first duplicate. Give two fixes and the cost of each.',
        difficulty: 'expert',
        keyPoints: [
          'After the error the PostgreSQL transaction is aborted; later statements fail with 25P02',
          'INSERT ... ON CONFLICT DO NOTHING needs a unique constraint or index that defines the duplicate; skipped rows show in the affected-row count',
          'A savepoint per insert (or pgJDBC autosave) keeps the transaction usable, but adds a round trip or server work per statement',
          'Many subtransactions in one transaction can hurt performance, because the per-backend cache of subtransaction ids is small (64)',
        ],
        modelAnswer:
          'In PostgreSQL the duplicate key error aborts the whole transaction, so everything after it fails with current transaction is aborted. The cleanest fix is insert on conflict do nothing on the unique key: the duplicate is skipped inside the statement, nothing errors, and I can compare the affected-row count to count the skips. If the duplicate condition is not a unique constraint, or I need per-row error handling, I can set a savepoint before each insert and roll back to it on error, or let the driver do that with autosave. That costs extra work per statement, and thousands of subtransactions in one transaction can degrade performance because each backend caches only sixty-four subtransaction ids. For a batch I would prefer on conflict, and commit in chunks anyway.',
      },
      {
        prompt: 'Audit rows are written by a PL/SQL procedure with `PRAGMA AUTONOMOUS_TRANSACTION`, so they survive when the business transaction rolls back. What are your options on PostgreSQL and their trade-offs?',
        difficulty: 'expert',
        keyPoints: [
          'PL/pgSQL has no autonomous transactions; a function runs inside the caller\'s transaction',
          'A second connection, from the application or through dblink, commits independently but costs a connection and a round trip and is not atomic with anything',
          'Writing the audit event from the application in its own transaction, or to a log or message stream, makes the separation explicit',
          'Decide whether audit rows for rolled-back work are really required; often an outbox committed with the business data is the better model',
        ],
        modelAnswer:
          'PostgreSQL functions run inside the caller\'s transaction, so there is no autonomous transaction. To keep audit rows across a rollback I need a second, independent transaction: either the application writes the audit row on a separate connection, or a function uses dblink to connect back to the database. Both cost a connection and a round trip per audit write, and dblink hides that cost inside the database. I would first ask what the audit must capture. If it must record attempts that rolled back, I would write it from the application in its own transaction or send it to a log stream. If it only needs committed changes, I would write it in the same transaction, or through an outbox, which is simpler and atomic with the business data.',
      },
    ],
    prerequisites: ['Isolation levels in PostgreSQL and Oracle', 'Transactional DDL', 'Error handling in transactions'],
    versions: [
      { tech: 'PostgreSQL', range: '16 to 18' },
      { tech: 'Oracle Database', range: '19c and later' },
    ],
    references: [
      { title: 'Oracle Database 19c Concepts: Transactions', url: 'https://docs.oracle.com/en/database/oracle/oracle-database/19/cncpt/transactions.html', kind: 'official', locator: 'Statement-level atomicity; implicit commit around DDL; autonomous transactions' },
      { title: 'Oracle Database 19c Concepts: Data Concurrency and Consistency', url: 'https://docs.oracle.com/en/database/oracle/oracle-database/19/cncpt/data-concurrency-and-consistency.html', kind: 'official', locator: 'Serializable isolation level and ORA-08177; read consistency and snapshot too old' },
      { title: 'Oracle Database 19c Development Guide: Serializable Transactions and Referential Integrity', url: 'https://docs.oracle.com/en/database/oracle/oracle-database/19/adfns/sql-processing-for-application-developers.html', kind: 'official', locator: 'Section 8.6.3' },
      { title: 'Oracle Database 19c SQL Language Reference: Nulls', url: 'https://docs.oracle.com/en/database/oracle/oracle-database/19/sqlrf/Nulls.html', kind: 'official', locator: 'Empty string treated as null' },
      { title: 'PostgreSQL documentation: Transaction Isolation', url: 'https://www.postgresql.org/docs/current/transaction-iso.html', kind: 'official', locator: 'Section 13.2.2 Repeatable Read and 13.2.3 Serializable' },
      { title: 'PostgreSQL documentation: PostgreSQL Error Codes', url: 'https://www.postgresql.org/docs/current/errcodes-appendix.html', kind: 'official', locator: 'Codes 25P02, 40001, 40P01, 55P03, 23505' },
      { title: 'pgJDBC documentation: Connection parameters (autosave)', url: 'https://jdbc.postgresql.org/documentation/use/', kind: 'official', locator: 'autosave parameter' },
    ],
    estimatedSeconds: 900,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['explanation', 'rubric', 'references', 'claims', 'versions'],
      limitations: 'The subtransaction cache size (64) was read from the PostgreSQL source, not the user documentation. The claim that PL/pgSQL has no autonomous transactions rests on the documentation not describing any. Nothing was run.',
      fingerprint: '310086b33c8a146e',
    },
  },
  {
    id: 'databases-tx-009',
    tags: ['acid', 'atomicity', 'consistency', 'isolation', 'durability', 'transactions'],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Four failures and the transaction property that guards each',
    prompt:
      'A relational database runs a money transfer as one transaction. Match each failure with the ACID property whose job it is to prevent it. Each property is used at most once, and two of the options are not ACID properties.',
    left: [
      {
        id: 'crash-midway',
        text: 'The transfer has debited account A when the server process crashes, before account B is credited. After restart, A has lost money and B has gained none.',
      },
      {
        id: 'bad-state',
        text: 'A transaction tries to commit a debit that would take a balance below zero, although the table declares a rule that balances must not be negative.',
      },
      {
        id: 'half-visible',
        text: 'While a transfer is running, a concurrent report adds up all balances and counts the debit of A but not yet the credit of B.',
      },
      {
        id: 'lost-after-ack',
        text: 'The client receives the confirmation of `COMMIT`. A power failure follows a second later, and after the restart the transfer is gone.',
      },
    ],
    right: [
      { id: 'atomicity', text: '**Atomicity**: all statements of the transaction take effect, or none of them do.' },
      {
        id: 'consistency',
        text: '**Consistency**: a transaction takes the database from one state that satisfies the declared rules to another.',
      },
      {
        id: 'isolation',
        text: "**Isolation**: concurrent transactions do not see each other's unfinished work, to the degree the isolation level promises.",
      },
      { id: 'durability', text: '**Durability**: once the commit is acknowledged, the changes survive a crash.' },
      {
        id: 'replica-consistency',
        text: '**Replica agreement**: every replica returns the latest committed write at the same moment.',
      },
      {
        id: 'idempotence',
        text: '**Idempotence**: running the same operation twice has the same effect as running it once.',
      },
    ],
    pairs: {
      'crash-midway': 'atomicity',
      'bad-state': 'consistency',
      'half-visible': 'isolation',
      'lost-after-ack': 'durability',
    },
    explanation:
      'ACID names four guarantees, and each one answers a different failure:\n\n- **Atomicity** answers a failure in the middle of the work: a crash or an error rolls back everything the transaction did, so the transfer is never half applied.\n- **Consistency** answers a change that would break the rules the database knows about, such as `CHECK`, `NOT NULL`, `UNIQUE` and foreign key constraints. The statement that would break the rule fails with an error (for a deferred constraint, the `COMMIT` fails), so the invalid state is never stored. The database can only enforce the rules that were declared; rules that live only in application code are the application\'s job.\n- **Isolation** answers interference between concurrent transactions. The report must not see the debit without the credit. How much interference remains depends on the isolation level, which is why isolation is a spectrum and not a switch.\n- **Durability** answers a loss after the commit was acknowledged. With synchronous commit, PostgreSQL waits until the transaction\'s WAL records are flushed to permanent storage before it reports success, so a transaction reported as committed is preserved even if the server crashes right after.\n\nThe two unused options are real ideas from other topics. Agreement between replicas is a distributed-systems property and is not the "C" of ACID. Idempotence is a property of operations that makes retries safe.',
    productionImplications:
      'Knowing which property protects against which failure tells you where a bug sits. Half-applied changes after a crash point at missing transaction boundaries, because work that must be atomic ran in separate transactions. A report that does not add up points at the isolation level. Lost acknowledged writes point at settings that trade durability for speed, such as asynchronous commit or disabled fsync. Invalid data points at rules that were never declared as constraints.',
    misconceptions: [
      {
        claim: 'The C in ACID means that all replicas of the data agree with each other.',
        correction:
          'In ACID, consistency means that a transaction moves the database between states that satisfy its declared rules. Agreement between replicas is a separate topic.',
      },
      {
        claim: 'A transaction in any SQL database is fully isolated from other transactions.',
        correction:
          "Isolation depends on the level. At lower levels a transaction can still see other transactions' committed changes between its statements, and some anomalies remain even at higher levels.",
      },
      {
        claim: 'Atomicity means that concurrent transactions run one after another.',
        correction:
          'Atomicity is about one transaction being all or nothing. Whether transactions behave as if they ran one after another is the question of isolation.',
      },
    ],
    modelAnswer:
      "Atomicity means a transaction applies completely or not at all, so a crash between the debit and the credit rolls the debit back. Consistency means a commit only moves the database to a state that satisfies the declared constraints, so a debit that breaks a check is rejected. Isolation means concurrent transactions do not see each other's half-finished work, to the extent of the chosen isolation level, so a report does not see the debit without the credit. Durability means that once commit is acknowledged the data survives a crash, because the commit is in the log on disk. I would add that consistency only covers rules the database knows about.",
    followUps: [
      {
        prompt:
          'Which of the four properties can you weaken with a configuration setting, and what does each setting cost you?',
        difficulty: 'intermediate',
        keyPoints: [
          'Isolation: a lower isolation level allows more anomalies in exchange for less waiting or fewer aborts',
          'Durability: asynchronous commit acknowledges before the log is flushed, so a crash can lose recent commits but does not corrupt the data',
          'Atomicity and consistency are not normally traded away',
        ],
      },
      {
        prompt:
          'A rule says that an order total must equal the sum of its lines. Does the consistency property enforce it?',
        difficulty: 'advanced',
        keyPoints: [
          'Only if the rule is expressed in a form the database enforces, such as a constraint or trigger; a rule that spans rows is hard to declare',
          'Otherwise the transaction code must keep it true, and concurrency can still break it',
          'So consistency is a joint responsibility of the schema and the application',
        ],
      },
    ],
    prerequisites: ['What a transaction is', 'COMMIT and ROLLBACK'],
    versions: [],
    references: [
      {
        title: 'PostgreSQL 16 documentation: Tutorial, Transactions (atomicity, all-or-nothing)',
        url: 'https://www.postgresql.org/docs/16/tutorial-transactions.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL 16 documentation: Transaction Isolation',
        url: 'https://www.postgresql.org/docs/16/transaction-iso.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL 16 documentation: Constraints',
        url: 'https://www.postgresql.org/docs/16/ddl-constraints.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL 16 documentation: Asynchronous Commit',
        url: 'https://www.postgresql.org/docs/16/wal-async-commit.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: '4a4c3cfd7dcbb524',
      limitations:
        'Checked against the PostgreSQL 16 pages on transactions, transaction isolation and asynchronous commit. Consistency and isolation follow the standard definitions. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'databases-tx-010',
    tags: ['row-locks', 'update', 'lock-wait', 'read-committed', 'postgresql'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'A second UPDATE on a row that is already being changed',
    prompt:
      'PostgreSQL 16 at the default `READ COMMITTED` level, with default settings. The table `seat(id, status, note)` has a row with `id = 12`. Session A and session B run the statements below in the order shown. Session B is not in an explicit transaction. When does the `UPDATE` of session B at step 3 return?',
    exhibits: [
      {
        id: 'timeline',
        kind: 'table',
        title: 'Interleaving',
        columns: ['Step', 'Session A', 'Session B'],
        rows: [
          [1, 'BEGIN;', ''],
          [2, "UPDATE seat SET status = 'held' WHERE id = 12;", ''],
          [3, '', "UPDATE seat SET note = 'window' WHERE id = 12;"],
          [4, '(A does other work for ten seconds)', ''],
          [5, 'COMMIT;', ''],
        ],
      },
    ],
    options: [
      {
        id: 'different-columns',
        text: 'Immediately at step 3, because the two statements change different columns, so they do not conflict.',
        rationale:
          "Wrong. Row locks are taken per row, not per column. A has locked row 12 for its update, and B's `UPDATE` of the same row must wait, whichever columns each statement changes.",
      },
      {
        id: 'immediate-error',
        text: 'Immediately at step 3, with an error saying that the row is locked.',
        rationale:
          'Wrong. A plain `UPDATE` waits for the lock. An error instead of a wait has to be asked for, for example with `SELECT ... FOR UPDATE NOWAIT`, and a plain `UPDATE` otherwise waits.',
      },
      {
        id: 'statement-end',
        text: "Shortly after step 2, because A's row lock ends when A's `UPDATE` statement finishes.",
        rationale:
          "Wrong. A row lock is not tied to the statement. It stays until the transaction ends, so A's ten seconds of other work keep B waiting.",
      },
      {
        id: 'after-commit',
        text: 'At step 5, once A has ended its transaction by committing.',
        rationale:
          "Correct. A's `UPDATE` took the row lock, and the lock is released only at the end of A's transaction. B's `UPDATE` waits until then, and then runs against the committed version of the row.",
      },
      {
        id: 'zero-rows',
        text: 'Immediately at step 3, reporting `UPDATE 0` because the row is locked and was skipped.',
        rationale:
          'Wrong. Skipping locked rows is what `SELECT ... FOR UPDATE SKIP LOCKED` does on request. A plain `UPDATE` never skips a row it has found; it waits for it.',
      },
    ],
    answer: 'after-commit',
    explanation:
      "An `UPDATE` (like a `DELETE` or `SELECT ... FOR UPDATE`) takes a **row-level lock** on every row it changes. The lock is **released at transaction end** (commit or rollback), or when a savepoint is rolled back, not at the end of the statement.\n\nRow-level locks do not affect data querying; they block only **writers and lockers of the same row**. So a plain `SELECT` of row 12 would return the old committed version at any step, but B's `UPDATE` finds the row locked and **waits** for A's transaction to complete. The wait has no time limit unless `lock_timeout` is set. After A commits, B's statement continues, re-checks its `WHERE` clause against the updated row and applies its change. If A had rolled back, B would proceed on the original row.\n\nThe lock is per row: a statement of B that touched row 13 would not wait.",
    productionImplications:
      'A transaction that updates a row and then does slow work, such as a remote call or a long loop, keeps that row locked for the whole time, and every other writer of the row queues behind it. Keep write transactions short, do slow work before `BEGIN` or after `COMMIT`, and set `lock_timeout` for statements that must not wait indefinitely.',
    misconceptions: [
      {
        claim: 'Two updates of different columns of the same row can run at the same time.',
        correction:
          'The lock covers the row. The second writer waits until the first transaction ends, even if the changed columns differ.',
      },
      {
        claim: 'A row lock is released when the UPDATE statement finishes.',
        correction:
          'It is held until the end of the transaction, so a long transaction keeps its rows locked long after the statement returned.',
      },
    ],
    modelAnswer:
      "The update at step 3 returns at step 5, after A commits. A's update locked row 12, and PostgreSQL releases row locks only when the transaction ends, not when the statement ends. B's update is a second writer of the same row, so it waits; it does not fail and it does not skip the row. The columns do not matter because the lock is per row. Once A has committed, B continues on the updated row. A plain select by anyone would not have waited, since readers use the old committed version.",
    followUps: [
      {
        prompt:
          'How would you make session B give up after two seconds instead of waiting, and what does B see when that happens?',
        difficulty: 'intermediate',
        keyPoints: [
          'Set lock_timeout for the session or transaction, or use NOWAIT on a SELECT ... FOR UPDATE',
          'The statement fails with an error saying a lock could not be obtained or that it timed out',
          'The application then retries later or reports that the row is busy',
        ],
      },
    ],
    prerequisites: ['UPDATE and COMMIT', 'Transactions'],
    versions: [{ tech: 'PostgreSQL', range: 'all supported versions' }],
    references: [
      {
        title: 'PostgreSQL 16 documentation: Explicit Locking, Row-Level Locks',
        url: 'https://www.postgresql.org/docs/16/explicit-locking.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL 16 documentation: Transaction Isolation, Read Committed Isolation Level (waiting and WHERE re-check)',
        url: 'https://www.postgresql.org/docs/16/transaction-iso.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL 16 documentation: SELECT, The Locking Clause (NOWAIT, SKIP LOCKED)',
        url: 'https://www.postgresql.org/docs/16/sql-select.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL 16 documentation: Client Connection Defaults (lock_timeout)',
        url: 'https://www.postgresql.org/docs/16/runtime-config-client.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 75,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: 'e836c99e9cb5ac49',
      limitations:
        'Checked against the PostgreSQL 16 pages on explicit locking, transaction isolation, SELECT and client configuration. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'databases-tx-011',
    tags: ['lost-update', 'read-modify-write', 'read-committed', 'postgresql'],
    difficulty: 'intermediate',
    format: 'concurrency-issue',
    interaction: 'single',
    title: 'Which schedule makes one of two sales disappear',
    prompt:
      'PostgreSQL 16 at `READ COMMITTED`. The row `stock(item_id = 1, qty = 10)` is changed by two sessions, A and B. Each session sells **one unit** and commits, so the correct final value is `qty = 8`. When a session says it reads, it runs `SELECT qty FROM stock WHERE item_id = 1` and keeps the value in the application. When it writes a number, it runs `UPDATE stock SET qty = <number> WHERE item_id = 1` and commits. Which schedule is a **lost update**?',
    options: [
      {
        id: 'serial',
        text: 'A reads 10, A writes 9 and commits. Then B reads 9, B writes 8 and commits.',
        rationale:
          "Not a lost update. B starts its read after A has committed, so it sees A's sale. The final value is 8, as it would be if the sessions had run one after the other.",
      },
      {
        id: 'overlap',
        text: 'A reads 10, B reads 10, A writes 9 and commits, B writes 9 and commits.',
        rationale:
          "Correct. Both sessions read the same old value and write a result computed from it. B's write replaces A's without ever seeing it, so one sale is gone and the final value is 9, not 8.",
      },
      {
        id: 'atomic',
        text: "A and B both run `UPDATE stock SET qty = qty - 1 WHERE item_id = 1` and commit; B's statement starts while A is still open.",
        rationale:
          "Not a lost update. The new value is computed inside the statement from the current row, and B waits for A's row lock, then applies its change to A's committed result. The final value is 8.",
      },
      {
        id: 'rollback',
        text: 'A reads 10, B reads 10, A writes 9 and commits, B writes 9 and then rolls back.',
        rationale:
          "Not a lost update. B's write never committed, so B's sale did not happen. The final value is 9, which is correct for the one sale that did.",
      },
      {
        id: 'two-rows',
        text: 'A reads rows 1 and 2 (a second row, `item_id = 2`, exists), B reads rows 1 and 2, A writes row 1 and commits, B writes row 2 and commits.',
        rationale:
          "Not a lost update, because neither session overwrites the other's row. Reading overlapping data and writing different rows is the setting where write skew can occur, when a rule spanning the rows is broken by the combination. That is a different anomaly from a lost update on one value.",
      },
    ],
    answer: 'overlap',
    explanation:
      "A **lost update** happens when two transactions read the same value, each computes a new value in the application and writes it back, and the second write overwrites the first without having seen it. The two steps (read, then write a value derived from what was read) are called read-modify-write, and the interleaving that loses data is: read, read, write, write.\n\nIn the correct schedule B read `10` before A's write became visible, so its `9` replaces A's `9`. Two sales produced one decrement.\n\nThe other schedules differ in the point that matters. In the serial schedule, B reads after A committed. In the atomic update, the arithmetic happens inside the statement, so no stale value is carried through the application. In the rollback schedule, nothing of B survives. The last schedule writes two different rows, so no write replaces another.\n\nNote that all the writes in the correct schedule are legal and nothing fails: a lost update is silent, which is why it is found by reasoning about interleavings rather than by error logs.\n\nThe definition of a lost update is the standard textbook one. What the PostgreSQL documentation specifies is the behaviour that makes the schedule possible: at `READ COMMITTED` a statement sees the data committed before it began, and an `UPDATE` waits only for a concurrent transaction that is still in progress, so B's `UPDATE` after A's commit runs without waiting and replaces the value.",
    productionImplications:
      'Lost updates show up as counters and balances that drift under load and stay correct in single-user tests. Search the code for a read followed by a write of a computed value, for example `get`, change a field, `save`. The usual fixes are a single `UPDATE ... SET qty = qty - 1`, a row lock taken before the read, a version check on write, or an isolation level that aborts the second transaction.',
    misconceptions: [
      {
        claim: 'If two transactions both commit without an error, none of their writes can have been lost.',
        correction:
          'A lost update raises no error. Both transactions succeed, and one result silently replaces the other.',
      },
      {
        claim: 'Wrapping the read and the write in one transaction prevents a lost update.',
        correction:
          'At READ COMMITTED the second transaction can still write a value computed from a stale read. The transaction groups the statements; it does not stop another transaction from changing the row between them.',
      },
      {
        claim: 'Two sessions that write different rows can lose an update.',
        correction:
          'A lost update needs both writes on the same data. Writes to different rows after overlapping reads are write skew.',
      },
    ],
    modelAnswer:
      'A lost update is when two transactions read the same value, each computes a new value in the application, and both write it back, so the later write overwrites the earlier one without ever seeing it. Here that is: A reads ten, B reads ten, A writes nine and commits, B writes nine and commits. Two units were sold and the stock shows nine. Nothing fails, which is what makes it dangerous. A schedule where B reads after A commits is fine, an in-statement decrement is fine, and a rollback of B is fine.',
    followUps: [
      {
        prompt:
          'Name three ways to prevent the lost update in the schedule above, and say how each one changes what session B does.',
        difficulty: 'intermediate',
        keyPoints: [
          'A single UPDATE that computes the new value in SQL: B waits for A and then applies the decrement to the new value',
          'SELECT ... FOR UPDATE before the read: B waits at the read and then reads 9',
          'A version check on write: B writes zero rows and must retry or report a conflict',
          'REPEATABLE READ or SERIALIZABLE in PostgreSQL: B fails with a serialization error and must retry the whole transaction',
        ],
      },
    ],
    prerequisites: ['Transactions', 'READ COMMITTED'],
    versions: [
      { tech: 'PostgreSQL', range: 'all supported versions', note: 'The schedule is shown at READ COMMITTED.' },
    ],
    references: [
      {
        title: 'PostgreSQL 16 documentation: Transaction Isolation, Read Committed Isolation Level',
        url: 'https://www.postgresql.org/docs/16/transaction-iso.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 100,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: 'b47e5a805f9b5448',
      limitations:
        'READ COMMITTED behaviour checked against the PostgreSQL 16 transaction isolation page. The definition of a lost update is the standard one, not taken from a cited source. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'databases-tx-012',
    tags: ['write-skew', 'lost-update', 'snapshot-isolation', 'anomalies'],
    difficulty: 'intermediate',
    format: 'concurrency-issue',
    interaction: 'multi',
    title: 'Telling write skew from a lost update',
    prompt:
      'Two transactions, A and B, run concurrently, for example in PostgreSQL at `READ COMMITTED`, where nothing stops the schedules below. Each reads some rows, decides, and writes. Unless a description says otherwise, both transactions commit. Select **all** the descriptions that are **write skew**.',
    options: [
      {
        id: 'two-doctors',
        text: 'A and B both read rows `dr_1` and `dr_2` to check that someone stays on call. A then sets `dr_1` to off duty and B sets `dr_2` to off duty. Both commit, and nobody is on call.',
        rationale:
          'Correct. Each transaction wrote a different row after reading the same two rows, and each write was valid for the snapshot it saw. Together they break a rule that spans both rows.',
      },
      {
        id: 'same-counter',
        text: 'A and B both read `counter` = 10. A writes `counter` = 11 and B writes `counter` = 11. Both commit.',
        rationale:
          'Wrong. Both transactions write the same row, and B overwrites A without seeing its result. That is a lost update.',
      },
      {
        id: 'room-bookings',
        text: 'A and B both count the bookings of room 3 (two, and the limit is three). A inserts one new booking row and B inserts another one. Both commit, and the room has four bookings.',
        rationale:
          'Correct. The transactions insert different new rows after reading the same set, so neither write replaces the other, and the limit that spans the set is exceeded. This is write skew with inserts.',
      },
      {
        id: 'atomic-increment',
        text: 'A and B both run `UPDATE counter SET n = n + 1` on one row. B waits for A to commit and then adds 1 to the new value.',
        rationale:
          'Wrong. Neither anomaly occurs: the second statement waits for the first and builds on its result, so both increments count.',
      },
      {
        id: 'dirty',
        text: 'A updates a row but does not commit. B reads the new value, and A then rolls back.',
        rationale:
          'Wrong. This is a dirty read, caused by reading uncommitted data. It does not involve two writers acting on stale reads, and PostgreSQL does not allow it at any isolation level.',
      },
      {
        id: 'stale-form',
        text: 'A and B both load the same customer record. A saves an edited phone number and B then saves an edited address, which also writes back the old phone number it loaded.',
        rationale:
          "Wrong. Both transactions write the same row, and B's save replaces A's phone number with the old one. That is a lost update, even though the intended edits touch different fields.",
      },
    ],
    answer: ['two-doctors', 'room-bookings'],
    explanation:
      'The two anomalies look alike, because in both of them the transactions read before they write and both commit. The difference is in **which rows each transaction writes**:\n\n- **Lost update:** both write the **same** row. The later write replaces the earlier one, using a value computed from stale data.\n- **Write skew:** each writes a **different** row (or inserts a different new row) after reading **overlapping** data. Each write is fine against the snapshot that transaction saw, but the combination breaks a rule that covers several rows.\n\nThis matters for the defence. A lost update is caught when a database detects a second write to a row that changed after the snapshot, or when a version check fails, because both writes collide on one row. Write skew has no collision, so row-level conflict detection does not see it. It takes a serializable level, locks on the rows that were read (which do not help when the writes are inserts of new rows, because there is nothing yet to lock), or a constraint or design that makes the writes collide on a single row, for example locking a shared parent row.\n\nThe definitions of lost update and write skew are the standard ones from the literature. The PostgreSQL documentation specifies the related behaviour: `REPEATABLE READ` is implemented as snapshot isolation, where the second writer of a changed row fails with a serialization error, and the Serializable section shows an insert-based example in which both transactions may commit at `REPEATABLE READ` but one is rolled back at `SERIALIZABLE`.',
    productionImplications:
      'Rules such as "at least one on call", "no more than three bookings" or "the total stays under a limit" are rules over a set of rows, and they are the typical victims. Do not trust a check-then-write on those rules at snapshot isolation. Express the rule as a constraint where possible, serialize the writers by locking one shared row, or use a serializable isolation level and retry transactions that fail.',
    misconceptions: [
      {
        claim:
          'If every row is written by only one of the transactions, concurrent transactions cannot corrupt the data.',
        correction:
          'Write skew is exactly that case: the rows differ, but the rule spans them. Each transaction was right about its own snapshot and wrong about the combination.',
      },
      {
        claim: 'A version column on each row protects against write skew.',
        correction:
          'A version check detects two writers of the same row. In write skew, the writers touch different rows, so each version check passes.',
      },
    ],
    modelAnswer:
      'In both cases two transactions read, decide and write, and both commit. In a lost update they write the same row, so the second overwrites the first with a value computed from stale data. In write skew they write different rows, or insert different new rows, after reading overlapping data, and each write is valid on its own snapshot, but together they break a rule that spans the rows, like two doctors both going off call. The same-row case is caught by locks or version checks; write skew needs serializable isolation, locking what was read, or a constraint.',
    followUps: [
      {
        prompt:
          'Why does a version column on each row not stop the two-doctors schedule, and what could you add so that it does?',
        difficulty: 'advanced',
        keyPoints: [
          'Each doctor row is written by one transaction only, so every version check succeeds',
          'Make both transactions write or lock one shared row, such as a team row with a version, so they collide',
          'Or use serializable isolation with retries, or lock the rows that were read with SELECT ... FOR UPDATE (this works for two doctors, but not when the writes are inserts of new rows)',
        ],
      },
    ],
    prerequisites: ['Snapshot isolation', 'Lost update'],
    versions: [
      {
        tech: 'PostgreSQL',
        range: 'all supported versions',
        note: 'At REPEATABLE READ both transactions of such a schedule may commit; SERIALIZABLE aborts one of them.',
      },
    ],
    references: [
      {
        title: 'PostgreSQL 16 documentation: Transaction Isolation, Serializable Isolation Level',
        url: 'https://www.postgresql.org/docs/16/transaction-iso.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 140,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: '0e91287a1f683a4d',
      limitations:
        'Checked against the PostgreSQL 16 transaction isolation page, which supports the insert-based example. The definition of write skew and the on-call example are standard, not taken from a cited source. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'databases-tx-013',
    tags: ['optimistic-locking', 'version-column', 'compare-and-set', 'conflict-detection', 'sql'],
    difficulty: 'intermediate',
    format: 'complete-code',
    interaction: 'fill-blanks',
    title: 'A version check on the write and what a miss means',
    prompt:
      'A back-office screen loads a `document` row, including its `version`, lets a person edit it for several minutes and then saves. No transaction stays open while the person edits. Complete the save statement so that it **detects** a change made by someone else since the row was loaded, and say what the result means.',
    template: {
      language: 'sql',
      code: code`
        -- :seen_version is the version that was loaded together with the row

        UPDATE document
           SET body    = :body,
               version = {{bump}}
         WHERE id = :id
           AND {{guard}};

        -- If the statement reports 0 updated rows: {{meaning}}
      `,
    },
    blanks: [
      {
        id: 'bump',
        options: [
          {
            id: 'plus-one',
            text: '`version + 1`',
            rationale:
              'Correct. Every successful save changes the version, so a later writer that loaded the old value fails its guard.',
          },
          {
            id: 'unchanged',
            text: '`version`',
            rationale:
              'The version stays the same, so a second writer that loaded the same version would pass its guard too, and the check would never detect anything.',
          },
          {
            id: 'null',
            text: '`NULL`',
            rationale:
              'After the first save the version is null, and `version = :seen_version` is never true for a null, so every later save reports a conflict.',
          },
        ],
        answer: 'plus-one',
      },
      {
        id: 'guard',
        options: [
          {
            id: 'equals-seen',
            text: '`version = :seen_version`',
            rationale:
              'Correct. The row matches only if nobody changed it since it was loaded. If someone did, the condition is false and no row is updated.',
          },
          {
            id: 'at-least-seen',
            text: '`version >= :seen_version`',
            rationale:
              'Versions only grow, so this is true for any row that was changed after loading. The statement would overwrite the other change instead of detecting it.',
          },
          {
            id: 'param-not-null',
            text: '`:seen_version IS NOT NULL`',
            rationale:
              'This tests the parameter, which is always present, not the row. It is true whatever happened to the row.',
          },
        ],
        answer: 'equals-seen',
      },
      {
        id: 'meaning',
        options: [
          {
            id: 'conflict',
            text: 'the row changed or was deleted after it was loaded, so the save is rejected and the caller reloads and decides',
            rationale:
              'Correct. A failed version check is the conflict signal. Nothing was written, and the caller must reload the row and either ask the person to merge or retry.',
          },
          {
            id: 'queued',
            text: 'the update is queued and applies after the other writer commits',
            rationale:
              'No. The version check is part of the `WHERE` clause. A row that does not match is not updated at all and is not queued.',
          },
          {
            id: 'rolled-back',
            text: 'the database has rolled the transaction back by itself',
            rationale:
              'No. The statement succeeded and simply matched no row. The database raises no error, so the application has to look at the update count.',
          },
        ],
        answer: 'conflict',
      },
    ],
    explanation:
      '**Optimistic locking** takes no lock while the person is editing. The row carries a version, the version loaded with the row is sent back with the save, and the write is conditional: `UPDATE ... SET version = version + 1 WHERE id = :id AND version = :seen_version`.\n\nIf nobody else saved in between, the guard matches, one row is updated and the version moves on. If someone else saved first, their save already raised the version, the guard is false, and **zero rows are updated**. That is the conflict signal. It is not an error from the database, so the application must check the update count and treat 0 as "someone else changed this" (or deleted it), then reload the row and either retry or show the person both versions.\n\nThe pattern fits long conversations and low contention, because nothing is locked or held while the person thinks. The cost is that conflicts show up at save time.\n\nThe version-column pattern is a design pattern, not a PostgreSQL feature. The documentation specifies the behaviour it relies on: if another transaction is updating the row, a second `UPDATE` waits for it to finish and then re-evaluates its `WHERE` clause against the new version of the row.',
    productionImplications:
      "Always inspect the number of updated rows; code that ignores it silently drops the user's edit. Return a clear conflict response and give the user a way to merge or retry. Increment the version in every code path that writes the row, including batch jobs and manual fixes, or those writes escape the check. Under high contention on one row, many saves fail and a row lock may be the better tool.",
    misconceptions: [
      {
        claim: 'An optimistic version check makes the second writer wait until the first has finished.',
        correction:
          'It holds no lock during the person\'s edit, and a stale save is not queued to be applied later. The conditional update matches no row, and the second writer gets a conflict to handle. A short row-lock wait can occur only if another save of the same row is in progress at that moment.',
      },
      {
        claim: 'A zero update count means a database error that the driver would have thrown.',
        correction:
          'A statement that matches no rows is a successful statement. Only the application can recognise the conflict, by checking the count.',
      },
    ],
    modelAnswer:
      'With optimistic locking each row has a version. On save I run an update that sets the version to version plus one and has the version I originally read in the where clause. If no one else saved, one row is updated. If someone did, their save changed the version, my where clause matches nothing, and the update count is zero. Zero means a conflict: someone changed or deleted the row after I loaded it, so my save was not applied. I then reload and either retry or ask the user to merge. I have to check the count, because the database raises no error.',
    followUps: [
      {
        prompt: 'When is optimistic locking a poor choice compared with locking the row up front?',
        difficulty: 'advanced',
        keyPoints: [
          'When many writers hit the same row, most saves fail and are retried, which wastes work',
          'When a conflict is expensive to redo or cannot be shown to a person, a row lock taken before the read avoids it',
          'It fits long edit conversations and low contention, because nothing is held while the person thinks',
        ],
      },
    ],
    prerequisites: ['UPDATE and WHERE', 'Lost update'],
    versions: [],
    references: [
      {
        title: 'PostgreSQL 16 documentation: Transaction Isolation, Read Committed Isolation Level',
        url: 'https://www.postgresql.org/docs/16/transaction-iso.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 100,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: '979f6811f141b894',
      limitations:
        'The wait and re-check behaviour was checked against the PostgreSQL 16 pages on transaction isolation and explicit locking. The version column is a design pattern without a cited source. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
])
