import { defineQuestions } from '@/content/define'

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
])
