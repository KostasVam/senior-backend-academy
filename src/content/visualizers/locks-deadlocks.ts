import { defineVisualizer } from '@/domain/content/visualizer'

export default defineVisualizer({
  id: 'locks-deadlocks',
  title: 'Row locks and deadlocks in PostgreSQL: waits, cycles and the victim',
  area: 'backend',
  summary:
    'Lock rows FOR UPDATE and FOR SHARE from two or three transactions, watch the waits-for graph grow, and see when a wait becomes a deadlock, who is aborted and how a fixed lock order prevents it.',
  objectives: [
    { concept: 'row-locking', objective: 'rowlock-basics' },
    { concept: 'row-locking', objective: 'rowlock-deadlock-diagnosis' },
    { concept: 'deadlock', objective: 'dl-conditions' },
    { concept: 'deadlock', objective: 'dl-diagnose' },
  ],
  level: 3,
  minutes: 12,
  prerequisites: ['transaction-acid'],
  learn: [
    'Which row locks conflict: share locks with each other do not, an update lock conflicts with every other lock on the row.',
    'That a lock wait is not an error, and a deadlock is a cycle in the waits-for graph.',
    'That PostgreSQL finds a deadlock only after deadlock_timeout, aborts one transaction in the cycle and lets the others continue.',
    'How locking rows in one global order, or taking the update lock up front, prevents the cycle.',
  ],
  assumptions: [
    'PostgreSQL semantics, with the default deadlock_timeout of one second.',
    'Every lock is taken by a statement on one existing row, found by its key.',
    'A transaction aborted by the deadlock check is retried by the application; the retry is not shown.',
  ],
  simplifications: [
    'Two row-lock modes only: FOR SHARE, and FOR UPDATE, which stands in for any UPDATE (PostgreSQL’s UPDATE takes FOR NO KEY UPDATE or FOR UPDATE depending on the columns it changes). FOR NO KEY UPDATE, FOR KEY SHARE and table locks are left out.',
    'The expiry of deadlock_timeout is an explicit step, not a clock.',
    'Waiters are granted in arrival order; PostgreSQL’s lock queue has further rules this ignores.',
    'The victim is the transaction in the cycle that has waited longest, because its timer expires first and it runs the check. This matched every experiment, but PostgreSQL does not promise it: with other timings a different member of the cycle can be aborted.',
  ],
  versions: 'Behaviour observed on PostgreSQL 17.2 with default settings.',
  scenarios: ['opposite-order', 'same-order', 'three-way', 'share-upgrade'],
  predictions: [
    {
      id: 'cycle-forms',
      scenario: 'opposite-order',
      beforeStep: 5,
      prompt: 'T1 holds a and waits for b; T2 holds b. T2 now asks for a. What happens immediately?',
      options: [
        { id: 'waits', text: 'T2 waits too; no error is reported yet.' },
        { id: 'error-now', text: 'T2 fails at once with "deadlock detected".' },
        { id: 'granted', text: 'T2 gets a, because T1 is only waiting.' },
      ],
      answer: 'waits',
      explanation:
        'A lock request that conflicts simply waits. PostgreSQL does not look for cycles on every wait; it checks only after a transaction has waited for deadlock_timeout, so there is no immediate error. T2 is not granted row a either: T1 is waiting but still holds row a until it ends.',
    },
    {
      id: 'who-aborts',
      scenario: 'opposite-order',
      beforeStep: 6,
      prompt: 'Both transactions are now waiting for each other. After deadlock_timeout, what happens?',
      options: [
        { id: 't1', text: 'T1, which started waiting first, is aborted; T2 continues.' },
        { id: 't2', text: 'T2, which closed the cycle, is aborted; T1 continues.' },
        { id: 'both', text: 'Both are aborted.' },
        { id: 'none', text: 'Nothing: they wait until a statement timeout.' },
      ],
      answer: 't1',
      explanation:
        'The transaction whose timer expires first runs the deadlock check, finds the cycle and aborts itself. One victim is enough to break the cycle. In the experiments this was always the longest waiter, but PostgreSQL does not guarantee which member is chosen. The last request to close the cycle is not automatically the victim (it is not checked when it arrives), one victim is enough so not both abort, and the wait does not go on: the check runs after deadlock_timeout (1 s default), normally well before a statement_timeout, which is off by default.',
    },
    {
      id: 'same-order-deadlock',
      scenario: 'same-order',
      beforeStep: 4,
      prompt: 'Both transactions lock a before b. T2 is waiting for a. T1 now locks b. Is there a deadlock?',
      options: [
        { id: 'yes', text: 'Yes.' },
        { id: 'no', text: 'No: T2 waits but holds nothing T1 needs.' },
      ],
      answer: 'no',
      explanation:
        'With one global lock order, a transaction only ever waits for a lock that comes after every lock it holds, so the waits cannot form a loop. T2 does wait, but a wait is not a deadlock: T2 holds nothing T1 needs, so T1 can finish and release a.',
    },
    {
      id: 'after-three-way',
      scenario: 'three-way',
      beforeStep: 9,
      prompt: 'T1 → T2 → T3 → T1 is a cycle. After deadlock_timeout T1 is aborted. What happens to T2?',
      options: [
        { id: 'proceeds', text: 'It gets c and proceeds at once.' },
        { id: 'still-waiting', text: 'It keeps waiting: it waits for T3, which is still running.' },
      ],
      answer: 'still-waiting',
      explanation:
        'Aborting T1 releases a, so T3 can proceed. T2 waits for c, held by T3; it gets it only when T3 ends, not when T1 aborts, because c was never T1’s. The cycle is broken, so the remaining waits end as the holders finish.',
    },
    {
      id: 'upgrade-conflict',
      scenario: 'share-upgrade',
      beforeStep: 4,
      prompt: 'T1 and T2 both hold a FOR SHARE. T1 now updates a. What happens?',
      options: [
        { id: 'upgrades', text: 'T1 upgrades its own lock at once.' },
        { id: 'waits', text: 'T1 waits for T2’s share lock.' },
      ],
      answer: 'waits',
      explanation:
        'An update lock conflicts with every other lock on the row, including another transaction’s share lock, so T1 cannot simply upgrade while T2 still holds its share lock. If T2 then also updates, both wait for each other.',
    },
  ],
  checks: ['databases-tx-010', 'databases-tx-006', 'concurrency-locks-001'],
  apply: [
    {
      kind: 'incident',
      id: 'incident-postgres-deadlocks',
      why: 'Use the waits-for graph you built to read the deadlock reports. For one report, work out which transaction holds which row and which row it waits for, and compare the wait times in the log with deadlock_timeout.',
    },
    {
      kind: 'design',
      id: 'design-bank-transfer',
      why: 'A transfer touches two account rows, the opposite-order scenario in practice. Read the ordering rule the design states for A-to-B and B-to-A transfers and why it prevents the cycle, and note that it still keeps a retry for deadlocks the database reports.',
    },
    {
      kind: 'design',
      id: 'design-double-entry-ledger',
      why: 'A posting updates several balance rows in one transaction. Check how the design orders those updates and compare it with the global lock order that prevented the cycle in the simulation; it also shows how a very hot balance row becomes a queue of waiting transactions.',
    },
  ],
  references: [
    {
      title: 'PostgreSQL 17 documentation: 13.3 Explicit Locking (row-level locks, deadlocks)',
      url: 'https://www.postgresql.org/docs/17/explicit-locking.html',
      kind: 'official',
    },
    {
      title: 'PostgreSQL 17 documentation: 19.12 Lock Management (deadlock_timeout)',
      url: 'https://www.postgresql.org/docs/17/runtime-config-locks.html',
      kind: 'official',
    },
  ],
  review: {
    status: 'reviewed',
    on: '2026-12-08',
    by: 'second-model',
    checks: ['claims', 'references', 'explanation'],
    fingerprint: 'd6e1b3155dc76ce0',
    limitations:
      '2026-12-08: explanations revised in a feedback audit, checked by a separate model review (claims, references, explanation); no human review. Earlier 2026-12-07 source checks stand. The sandbox deadlock check was fixed and a unit test added. Sources beyond those cited were not re-opened.',
  },
})
