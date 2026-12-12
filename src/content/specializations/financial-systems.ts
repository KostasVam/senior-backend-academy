import { defineSpecialization } from '@/domain/content/specialization'

export default defineSpecialization({
  id: 'financial-systems',
  kind: 'track',
  title: 'Financial systems engineering',
  summary:
    'The engineering behind systems that move and count money: exact monetary arithmetic, transactions and concurrency, idempotent processing, ledger invariants, reconciliation and reliable recovery.',
  audience:
    'Backend engineers who will work on payments, balances, orders or billing code and want to avoid the classic bugs: float rounding, double charges, lost updates and unbalanced books. Assumes SQL and one backend language.',
  foundations: ['sql-dml-basics', 'variables-types-and-scope', 'http-semantics', 'relational-model'],
  objectives: [
    'Represent money in minor units or decimals, choose a rounding mode, and allocate a remainder without losing a cent.',
    'Explain why binary floating point fails for currency and show a failing example.',
    'Protect a balance from lost updates and write skew with transactions, locks or version checks.',
    'Make a retried request or redelivered message take effect effectively once with an idempotency key.',
    'State the invariants of a double-entry ledger, and write a query and tests that check them.',
    'Reconcile an internal ledger against an external statement and classify each difference.',
    'Design recovery for a crash between a payment decision and its confirmation.',
  ],
  stages: [
    {
      id: 'money-precision',
      title: 'Monetary precision',
      summary:
        'Floating point cannot represent most decimal fractions. Money needs minor units or decimals, an explicit scale, an explicit rounding mode, and a rule for where the remainder goes.',
      concepts: ['floating-point', 'decimal-arithmetic', 'rounding-modes', 'money-representation'],
      steps: [
        { kind: 'lesson', ref: 'money-in-software', why: 'Representation error, decimal arithmetic, rounding modes and money types.' },
        { kind: 'visualizer', ref: 'binary-floating-point', why: 'See binary rounding error directly.' },
        { kind: 'comparison', ref: 'float-vs-decimal', why: 'Binary floating point versus decimal for amounts, side by side.' },
        { kind: 'exercise', ref: 'exercise-py-allocate', why: 'Split an amount by ratios without losing or creating a cent.' },
        { kind: 'exercise', ref: 'exercise-py-money-value-object', why: 'An immutable, hashable Money type that refuses mixed currencies.' },
        { kind: 'exercise', ref: 'exercise-py-interest-half-even', why: 'Simple interest rounded half-even in integer arithmetic.' },
        { kind: 'design', ref: 'design-interest-accrual-engine', why: 'Where and when to round in a daily accrual, at scale.' },
      ],
      practice: ['financial/numeric-precision', 'financial/interest-accrual'],
    },
    {
      id: 'transactions',
      title: 'Transactions and concurrent updates',
      summary:
        'A balance read, changed and written back by two requests loses an update. Isolation levels, row locks and optimistic version checks each prevent it at a different cost.',
      concepts: ['transaction-acid', 'isolation-levels', 'lost-update', 'write-skew', 'optimistic-locking', 'row-locking'],
      steps: [
        { kind: 'lesson', ref: 'transactions-and-concurrency-control', why: 'Transactions, isolation levels, snapshots, lost updates and write skew.' },
        { kind: 'visualizer', ref: 'transactions-isolation', why: 'Reproduce a lost update and a write skew in PostgreSQL.' },
        { kind: 'comparison', ref: 'optimistic-vs-pessimistic-locking', why: 'When a version check and when a row lock.' },
        { kind: 'exercise', ref: 'exercise-py-transaction-context', why: 'Commit or roll back reliably around a unit of work.' },
        { kind: 'project', ref: 'rest-api/update-and-retire', why: 'After the earlier stages of this project (create-and-read): Optimistic locking with a version column on updates.' },
      ],
      practice: ['databases/transactions-isolation'],
    },
    {
      id: 'idempotency',
      title: 'Idempotency and delivery',
      summary:
        'Networks and brokers retry, so a payment request can arrive twice. An idempotent consumer or idempotency key makes repeated deliveries take effect once; an outbox keeps the database change and its event together.',
      concepts: ['idempotency', 'delivery-guarantees', 'transactional-outbox'],
      steps: [
        { kind: 'lesson', ref: 'messaging-and-kafka', why: 'Delivery guarantees, idempotent consumers and the outbox.' },
        { kind: 'comparison', ref: 'delivery-guarantees-compared', why: 'At most once, at least once and effectively once.' },
        { kind: 'design', ref: 'design-idempotency-service', why: 'A shared idempotency design for requests and redelivered messages.' },
        { kind: 'incident', ref: 'incident-kafka-duplicate-processing', why: 'A few dozen customers charged twice for one order.' },
        { kind: 'project', ref: 'event-pipeline/outbox', why: 'The outbox inside the business transaction.' },
        { kind: 'project', ref: 'event-pipeline/relay', why: 'Publishing pending outbox events, with retries and parking.' },
        { kind: 'project', ref: 'event-pipeline/consumer', why: 'An idempotent consumer: the same event processed twice has one effect.' },
      ],
      practice: ['kafka/delivery-semantics', 'redis-caching/locks-limits-idempotency'],
    },
    {
      id: 'ledger',
      title: 'Ledger concepts and financial invariants',
      summary:
        'A ledger records entries that sum to zero, never edits history, and derives balances. The invariants are what you check in tests and in production queries. The material is conceptual design plus SQL, not accounting standards.',
      concepts: ['financial-invariants', 'relational-integrity', 'sql-aggregation-null', 'sql-joins-subqueries'],
      steps: [
        { kind: 'design', ref: 'design-double-entry-ledger', why: 'A double-entry ledger service: entries, accounts, balances and invariants.' },
        { kind: 'design', ref: 'design-bank-transfer', why: 'Account-to-account transfers with atomicity and failure handling.' },
        { kind: 'design', ref: 'design-payment-processing', why: 'Payment flow for a marketplace: authorise, capture, refund.' },
        { kind: 'exercise', ref: 'exercise-sql-running-balance', why: 'A running balance per account with window functions.' },
        { kind: 'exercise', ref: 'exercise-py-test-ledger-invariant', why: 'Write the tests that money is neither created nor destroyed by a transfer, including failed ones; planted faults must fail them.' },
      ],
      practice: ['financial/ledger-integrity'],
    },
    {
      id: 'reconciliation',
      title: 'Reconciliation',
      summary:
        'Internal records and external statements disagree: timing, duplicates, missing items and amounts. Reconciliation matches them, classifies each break and keeps the process re-runnable.',
      concepts: ['reconciliation', 'set-operations', 'hash-aggregation'],
      steps: [
        { kind: 'exercise', ref: 'exercise-sql-reconciliation', why: 'Reconcile ledger payments against a bank statement.' },
        { kind: 'design', ref: 'design-financial-reconciliation', why: 'A reconciliation platform: matching rules, breaks and workflow.' },
        { kind: 'project', ref: 'event-pipeline/operate', why: 'After the earlier stages of this project (failures and poison): Outage, backlog and status: seeing what is still unprocessed. It does not reconcile against an external statement.' },
      ],
      practice: ['financial/ledger-integrity'],
    },
    {
      id: 'reliability',
      title: 'Reliability around money',
      summary:
        'A timeout does not say whether a payment happened. Recovery needs retries that are safe, states that can be resumed and holds that expire.',
      concepts: ['timeouts', 'retries-backoff', 'distributed-system-model'],
      steps: [
        { kind: 'lesson', ref: 'distributed-systems-basics', why: 'Partial failure and unknown outcomes.' },
        { kind: 'incident', ref: 'incident-retry-storm-cascade', why: 'Retries turning a short outage into a long one.' },
        { kind: 'design', ref: 'design-fraud-detection', why: 'Real-time decisions on payments: an adjacent design with latency limits.' },
        { kind: 'project', ref: 'ferry-reservation/reserve', why: 'After the earlier stages of this project (model): Hold, confirm and cancel with a simulated payment confirmation.' },
        { kind: 'project', ref: 'ferry-reservation/expire', why: 'Expiring abandoned holds so resources are released.' },
        { kind: 'project', ref: 'ferry-reservation/concurrency', why: 'Races forced and tested on a limited resource, here seats rather than money.' },
        { kind: 'project', ref: 'ferry-reservation/recovery', why: 'Crashes and retries around a confirmation.' },
        { kind: 'project', ref: 'event-pipeline/failures', why: 'Crashes and redelivery in the event pipeline.' },
      ],
      practice: ['distributed-systems/transactions-messaging'],
    },
  ],
  advanced: ['mvcc', 'consistency-models', 'cascading-failure'],
  projects: [
    { ref: 'event-pipeline', why: 'Capstone: outbox, idempotent consumer and redelivery experiments, the delivery mechanics shared with payment processing (outbox, idempotent consumer, redelivery), applied to orders; the project contains no payments or ledger.' },
    { ref: 'ferry-reservation/reserve', why: 'A reservation with a simulated payment confirmation.' },
    { ref: 'ferry-reservation/concurrency', why: 'Race conditions on a scarce resource.' },
  ],
  capstone: {
    project: 'event-pipeline',
    why: 'An order, an outbox, an idempotent consumer and crash-and-redelivery experiments exercise the delivery mechanics shared with payment processing (outbox, idempotent consumer, redelivery), applied to orders; the project contains no payments or ledger.',
  },
  goalId: 'financial-systems',
  boundaries: [
    'The ferry reservation\'s simulated confirmation is not a complete accounting ledger: there is no double-entry posting, settlement or audit trail in it.',
    'This is not accounting, regulatory or compliance training. It does not cover PCI DSS, anti-money-laundering, accounting standards, tax or financial regulation.',
    'The ferry payment gateway is simulated in memory, with no refunds and no reconciliation of a charge without a booking.',
    'The ledger and reconciliation material is conceptual design and SQL practice; it does not cover a real payment network, card scheme or banking protocol.',
    'Completing the track is not a qualification for regulated financial work.',
  ],
  review: {
    status: 'reviewed',
    method: 'reasoning',
    on: '2026-12-12',
    by: 'second-model',
    checks: ['claims', 'references'],
    limitations:
      'Part 7D integration: a second model checked every added step (why, fit, order, prerequisites) and the rewritten summaries, objectives and boundaries against the items; findings applied and re-reviewed, last wording fixes checked by the validator. No human review.',
    fingerprint: 'df68f687a2440ba7',
  },
})
