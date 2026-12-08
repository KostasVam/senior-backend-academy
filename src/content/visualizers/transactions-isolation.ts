import { defineVisualizer } from '@/domain/content/visualizer'

export default defineVisualizer({
  id: 'transactions-isolation',
  title: 'Transactions and isolation in PostgreSQL: snapshots, lost updates and write skew',
  area: 'backend',
  summary:
    'Run two transactions side by side at read committed, repeatable read and serializable. Watch what each one reads, when an UPDATE waits, when it re-reads and when it fails, and why one anomaly survives repeatable read.',
  objectives: [
    { concept: 'isolation-levels', objective: 'isolation-anomalies' },
    { concept: 'isolation-levels', objective: 'isolation-level-behaviour' },
    { concept: 'isolation-levels', objective: 'isolation-choose-and-retry' },
    { concept: 'lost-update', objective: 'lostupdate-definition' },
    { concept: 'lost-update', objective: 'lostupdate-prevent-sql' },
    { concept: 'write-skew', objective: 'writeskew-trace' },
    { concept: 'mvcc', objective: 'mvcc-readers-writers' },
  ],
  level: 3,
  minutes: 15,
  prerequisites: ['transaction-acid'],
  learn: [
    'When a statement takes its snapshot at each isolation level, and why repeatable read takes it at the first statement rather than at BEGIN.',
    'Why read-compute-write in the application loses an update at read committed, and why doing the arithmetic in the UPDATE does not.',
    'What a waiting UPDATE does when the holder commits: re-read the row (read committed) or fail with a serialization error (repeatable read and serializable).',
    'Why write skew commits at repeatable read, and how serializable turns it into an error the application must retry.',
  ],
  assumptions: [
    'PostgreSQL semantics. Other databases can use the same level names for different mechanisms.',
    'Each UPDATE changes one row found by its primary key, and the row exists.',
    'A failed transaction is retried by the application from the start; the retry itself is not shown.',
  ],
  simplifications: [
    'Two transactions only, and single-row reads and writes: no predicate (range) reads, no inserts, no SELECT FOR UPDATE.',
    'The serializable check is reduced to its core case: two concurrent transactions that each read a row the other wrote, where one of them must fail. PostgreSQL tracks more dependencies, can fail at a different statement, and can report false positives.',
    'Read-only transaction optimisations and the deferrable mode are not modelled.',
    'A failed statement immediately discards the transaction’s changes and releases its locks, as observed on PostgreSQL 17.2; the transaction stays aborted until the client ends it with ROLLBACK.',
  ],
  versions: 'Behaviour observed on PostgreSQL 17.2 with default settings; other versions were not tested.',
  scenarios: [
    'lost-update-rc',
    'lost-update-rr',
    'increment-rc',
    'increment-rr',
    'reread-rc',
    'reread-rr',
    'write-skew-rr',
    'write-skew-serializable',
  ],
  predictions: [
    {
      id: 'lost-update-rc',
      scenario: 'lost-update-rc',
      beforeStep: 6,
      prompt:
        'Read committed. T1 read x = 100, wrote 110 and committed. T2 also read 100 earlier and now writes back 100 − 10 = 90. What happens?',
      options: [
        { id: 'overwrite', text: 'The write succeeds: x becomes 90 and T1’s change is lost.' },
        { id: 'error', text: 'T2 fails with a serialization error.' },
        { id: 'other', text: 'T2 re-reads 110 and writes 100.' },
      ],
      answer: 'overwrite',
      explanation:
        'The database only sees `UPDATE … SET x = 90`. At read committed nothing checks that the value T2 computed from is stale, so the last writer wins. There is no serialization error at this level, and T2 does not re-read: a waiting UPDATE re-reads the row only to re-evaluate its own expression (as in the increment scenario), and here the application already fixed the value 90.',
    },
    {
      id: 'lost-update-rr',
      scenario: 'lost-update-rr',
      beforeStep: 6,
      prompt: 'The same interleaving at repeatable read. T2 now writes back 90. What happens?',
      options: [
        { id: 'overwrite', text: 'The write succeeds: x becomes 90.' },
        { id: 'error', text: 'T2 fails: x was changed by a transaction that committed after T2’s snapshot.' },
        { id: 'other', text: 'T2 waits for T1.' },
      ],
      answer: 'error',
      explanation:
        'At repeatable read PostgreSQL refuses to update a row whose latest version is newer than the transaction’s snapshot: `could not serialize access due to concurrent update`. The application retries and reads 110. T2 does not wait, because T1 has already committed and holds no lock. It cannot simply overwrite, as it did at read committed: its snapshot is older than the latest row version, so it gets the error.',
    },
    {
      id: 'increment-rc',
      scenario: 'increment-rc',
      beforeStep: 4,
      prompt:
        'Read committed. T1 ran `x = x + 10` and holds the row; T2 ran `x = x + 5` and is waiting. T1 now commits. What does T2’s UPDATE do?',
      options: [
        { id: 'reread', text: 'It re-reads the committed row (110) and writes 115.' },
        { id: 'overwrite', text: 'It applies +5 to the 100 it started from and writes 105.' },
        { id: 'fail', text: 'It fails with a serialization error.' },
      ],
      answer: 'reread',
      explanation:
        'A read committed UPDATE that waited for a row re-evaluates against the newly committed version, so both increments count. Writing 105 from the old 100 would lose T1’s change, and read committed does not raise a serialization error here: that failure belongs to the higher levels.',
    },
    {
      id: 'increment-rr',
      scenario: 'increment-rr',
      beforeStep: 4,
      prompt: 'The same two increments at repeatable read. T1 commits while T2 waits. What does T2’s UPDATE do?',
      options: [
        { id: 'reread', text: 'It re-reads the committed row and writes 115.' },
        { id: 'overwrite', text: 'It writes 105 from its snapshot.' },
        { id: 'fail', text: 'It fails with a serialization error.' },
      ],
      answer: 'fail',
      explanation:
        'At repeatable read the transaction may not see a version newer than its snapshot, and overwriting it from the snapshot would lose T1’s change, so the UPDATE fails and the transaction must be retried. Re-reading and writing 115 is the read committed behaviour; repeatable read never lets a transaction act on a version newer than its snapshot.',
    },
    {
      id: 'reread-rc',
      scenario: 'reread-rc',
      beforeStep: 5,
      prompt: 'Read committed. T1 read x = 100; T2 then added 50 and committed. T1 reads x again. What does it see?',
      options: [
        { id: 'old', text: '100' },
        { id: 'new', text: '150' },
      ],
      answer: 'new',
      explanation:
        'Each read committed statement takes a fresh snapshot, so it sees everything committed before it started. Seeing 100 again would need a snapshot held for the whole transaction, which only repeatable read and serializable do.',
    },
    {
      id: 'reread-rr',
      scenario: 'reread-rr',
      beforeStep: 5,
      prompt: 'The same at repeatable read. What does T1’s second read return?',
      options: [
        { id: 'old', text: '100' },
        { id: 'new', text: '150' },
      ],
      answer: 'old',
      explanation:
        'The snapshot taken by T1’s first statement is used for the whole transaction, so T2’s committed change stays invisible to it. Seeing 150 would be the read committed behaviour, where each statement takes a new snapshot.',
    },
    {
      id: 'skew-rr',
      scenario: 'write-skew-rr',
      beforeStep: 9,
      prompt:
        'Repeatable read. Alice’s transaction saw Bob on call and went off call; it has committed. Bob’s transaction saw Alice on call and set bob = 0. Will Bob’s COMMIT succeed?',
      options: [
        { id: 'commits', text: 'Yes: the two transactions wrote different rows.' },
        { id: 'fails', text: 'No: PostgreSQL detects that the rule is broken.' },
      ],
      answer: 'commits',
      explanation:
        'Repeatable read only stops two writers of the same row. Each transaction checked a rule against rows the other changed, which it cannot detect: write skew. The database does not know the rule (at least one on call) unless a constraint or lock expresses it, and different rows mean no write conflict, so nothing fails.',
    },
    {
      id: 'skew-serializable',
      scenario: 'write-skew-serializable',
      beforeStep: 9,
      prompt: 'The same at serializable. T1 has committed. Will T2’s COMMIT succeed?',
      options: [
        { id: 'commits', text: 'Yes: different rows, no conflict.' },
        { id: 'fails', text: 'No: it fails with a serialization error.' },
      ],
      answer: 'fails',
      explanation:
        'Serializable tracks what each transaction read. T1 read bob, which T2 wrote, and T2 read alice, which T1 wrote; no serial order explains both, so one of them must fail (here the second to commit). Different rows are not enough to be safe here: serializable looks at reads as well as writes. The application must retry the failed transaction.',
    },
  ],
  checks: ['databases-tx-005', 'databases-tx-011', 'databases-tx-001'],
  apply: [
    {
      kind: 'design',
      id: 'design-bank-transfer',
      why: 'Overdraft protection is the lost-update case. Compare the design’s conditional UPDATE, row lock and optimistic version check with the read-compute-write you ran, and ask why each is safe at READ COMMITTED while a plain read then write in the application is not.',
    },
    {
      kind: 'design',
      id: 'design-ticket-booking',
      why: 'Selling a seat is two sessions racing for one row. The design says its conditional update is safe at read committed because the row is re-checked after the lock wait, and that reading availability and writing in separate statements is not. Trace both against the re-read scenario.',
    },
    {
      kind: 'exercise',
      id: 'exercise-sql-upsert-counters',
      why: 'Adding to a counter inside the statement (views = page_views.views + EXCLUDED.views) is the in-database arithmetic that did not lose an update in the simulation. Compare it with select-then-write; the exercise also shows why a batch with repeated keys is aggregated first.',
    },
  ],
  references: [
    {
      title: 'PostgreSQL 17 documentation: 13.2 Transaction Isolation',
      url: 'https://www.postgresql.org/docs/17/transaction-iso.html',
      kind: 'official',
    },
    {
      title: 'PostgreSQL 17 documentation: 13.5 Serialization Failure Handling',
      url: 'https://www.postgresql.org/docs/17/mvcc-serialization-failure-handling.html',
      kind: 'official',
    },
    {
      title: 'Ports and Grittner: Serializable Snapshot Isolation in PostgreSQL (VLDB 2012)',
      url: 'https://vldb.org/pvldb/vol5/p1850_danrkports_vldb2012.pdf',
      kind: 'paper',
    },
  ],
  review: {
    status: 'reviewed',
    on: '2026-12-08',
    by: 'second-model',
    checks: ['claims', 'references', 'explanation'],
    fingerprint: '0c048f4f315ce657',
    limitations:
      '2026-12-08: explanations revised in a feedback audit, checked by a separate model review (claims, references, explanation); no human review. Earlier 2026-12-07 source checks stand. Sources beyond those cited were not re-opened.',
  },
})
