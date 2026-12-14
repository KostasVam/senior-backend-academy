import { code, defineQuestions } from '@/content/define'

export default defineQuestions('distributed-systems', 'transactions-messaging', [
  {
    id: 'distsys-txmsg-001',
    tags: ['two-phase-commit', 'atomic-commit', 'coordinator-failure', 'in-doubt', 'blocking'],
    difficulty: 'advanced',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'Two-phase commit with a coordinator crash in the second phase',
    prompt:
      'A transfer updates two databases, `ledger-db` and `limits-db`, under a transaction manager that uses two-phase commit. In this run both participants vote yes, the coordinator crashes partway through the second phase, and later recovers.\n\nPut the events in order.',
    items: [
      { id: 'prepare', text: 'The coordinator sends PREPARE to both participants.' },
      { id: 'vote', text: 'Each participant durably records that it is prepared, keeps its locks and votes YES.' },
      { id: 'decide', text: 'The coordinator forces the decision COMMIT to its own log.' },
      {
        id: 'partial',
        text: 'The coordinator sends COMMIT to `ledger-db` and crashes before sending it to `limits-db`.',
      },
      {
        id: 'in-doubt',
        text: '`ledger-db` commits and releases its locks, while `limits-db` remains prepared, holding its locks and unable to decide.',
      },
      {
        id: 'recover',
        text: 'The coordinator restarts, reads the decision from its log and sends COMMIT to `limits-db`, which commits.',
      },
    ],
    order: ['prepare', 'vote', 'decide', 'partial', 'in-doubt', 'recover'],
    explanation:
      "Two-phase commit has two points of no return, and the order of the steps follows from them.\n\n1. **PREPARE.** The coordinator asks whether each participant can commit.\n2. **Vote.** A participant that votes YES gives up its right to abort. It must first make the transaction's changes and its prepared state durable, because it has to be able to commit even after a crash. It keeps every lock.\n3. **Decide.** The coordinator writes the decision to stable storage **before** telling anyone. This write is the commit point of the whole transaction.\n4. **Partial delivery.** The crash happens after one COMMIT has been sent.\n5. **In doubt.** `limits-db` has voted YES and heard nothing. It cannot abort: the decision may have been COMMIT, and here `ledger-db` has already committed. It cannot commit: the decision may have been ABORT. It can only wait, with its locks held, so every transaction that needs those rows waits or times out as well.\n6. **Recovery.** The decision survives in the coordinator's log and is delivered.\n\nThis is the **blocking** property of two-phase commit: between a participant's YES vote and the arrival of the decision, a coordinator failure leaves the participant stuck for as long as the coordinator is down. A participant-side timeout cannot resolve it safely. Asking other participants helps only when one of them already knows the outcome.\n\nHad the coordinator crashed *before* step 3, there would be no decision in its log. On recovery it would abort, but the prepared participants would have been blocked in the same way until then.",
    productionImplications:
      "In-doubt transactions are an operational problem, not a theoretical one. They hold row locks, and in PostgreSQL a prepared transaction also holds back vacuum and consumes a slot of `max_prepared_transactions` until someone resolves it. The coordinator's log is a single point of failure: lose it and the outcome of in-doubt transactions is unknown, and an operator who resolves them by hand (a heuristic commit or rollback) can break atomicity. This is why XA across heterogeneous systems is avoided in high-availability designs, why distributed databases replicate the coordinator's and participants' state with consensus, and why cross-service workflows use sagas with an outbox instead.",
    misconceptions: [
      {
        claim: 'A prepared participant can abort safely if it does not hear from the coordinator within a timeout.',
        correction:
          'After voting YES it has promised to commit if told to. Another participant may already have committed, so a unilateral abort can break atomicity.',
      },
      {
        claim: 'Two-phase commit only costs latency; it does not affect availability.',
        correction:
          'Every participant and the coordinator must be reachable to complete, and a coordinator failure leaves locks held on all prepared participants.',
      },
      {
        claim: 'The transaction is committed when all participants have voted YES.',
        correction:
          'It is committed when the coordinator has durably recorded the commit decision. Until then recovery leads to an abort.',
      },
    ],
    modelAnswer:
      "The coordinator sends prepare. Each participant makes its changes and its prepared state durable, keeps its locks and votes yes; from that point it cannot abort on its own. The coordinator then forces the commit decision to its log, which is the real commit point, and only afterwards sends commit. Here it reaches the ledger database and crashes. The ledger commits. The limits database is in doubt: it voted yes, so it can neither abort nor commit until it learns the decision, and it holds its locks the whole time. When the coordinator restarts it reads the decision from its log and finishes. That blocking window, and the dependence on the coordinator's log, is why I avoid XA across services and use a saga with an outbox, or a database that replicates the coordinator with consensus.",
    followUps: [
      {
        prompt:
          'While the coordinator is down, `limits-db` contacts `ledger-db` directly. When does that resolve the doubt, and when does it not?',
        difficulty: 'advanced',
        keyPoints: [
          'If any participant has already committed or aborted, the outcome is known and the others can follow it',
          'A participant that has not yet voted can still abort, and then all can abort',
          'If every reachable participant is prepared and in doubt, none of them knows the decision and all stay blocked',
          'This cooperative termination reduces blocking but cannot eliminate it',
        ],
      },
      {
        prompt:
          'Distributed SQL databases still run two-phase commit across shards. How do they avoid the blocking coordinator?',
        difficulty: 'expert',
        keyPoints: [
          'Each participant is a consensus group (Paxos or Raft), so its prepared state survives node failures',
          "The coordinator's decision is also stored in a replicated group, so a coordinator crash becomes a leader election",
          'Any node can then learn the decision from the replicated transaction record and resolve in-doubt participants',
          'Locks are still held between prepare and commit, and each phase costs consensus round trips, so latency rises',
        ],
      },
    ],
    prerequisites: ['Local ACID transactions', 'Write-ahead logging', 'Locks'],
    versions: [],
    references: [
      {
        title: 'Designing Data-Intensive Applications (Kleppmann)',
        kind: 'book',
        locator: 'Chapter 9, Atomic Commit and Two-Phase Commit',
      },
      {
        title: 'PostgreSQL documentation: PREPARE TRANSACTION',
        url: 'https://www.postgresql.org/docs/current/sql-prepare-transaction.html',
        kind: 'official',
      },
      {
        title: 'Consensus on Transaction Commit (Gray, Lamport)',
        kind: 'paper',
        locator: 'ACM Transactions on Database Systems 31(1), 2006',
      },
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'distsys-txmsg-002',
    tags: ['transactional-outbox', 'dual-write', 'inbox', 'at-least-once', 'idempotency'],
    difficulty: 'intermediate',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'One order through a transactional outbox and an inbox',
    prompt:
      'An order service must store each new order in its own PostgreSQL database and publish an `OrderPlaced` event to a message broker, and must never do one without the other. It uses a transactional outbox with a relay process. The billing service, which consumes the event, uses an inbox table.\n\nPut the steps for one order in the order in which they happen.',
    items: [
      {
        id: 'local-tx',
        text: 'The order service opens a database transaction and inserts the order row together with an `outbox` row that holds the event and a unique event id.',
      },
      { id: 'commit', text: 'The order service commits the transaction.' },
      {
        id: 'relay-read',
        text: 'The relay finds the new outbox row, by polling the table or by reading the database change log.',
      },
      { id: 'publish', text: 'The relay publishes the event to the broker.' },
      {
        id: 'consume',
        text: 'The billing service receives the event and, in one transaction of its own database, inserts the event id into its `inbox` table and creates the invoice.',
      },
      { id: 'ack', text: 'The billing service acknowledges the message to the broker.' },
    ],
    order: ['local-tx', 'commit', 'relay-read', 'publish', 'consume', 'ack'],
    explanation:
      'The problem being solved is the **dual write**: a database and a broker cannot be updated atomically by writing to each in turn. Whichever comes second can fail, leaving an order without an event or an event without an order.\n\nThe outbox replaces the second write with a row in the same database.\n\n1. **One local transaction** holds both the business change and the intent to publish.\n2. **Commit** makes both durable or neither. From here on the event *will* be published, eventually.\n3. **The relay reads only committed rows.** It never sees an order that later rolls back.\n4. **Publish.** After the broker confirms, the relay marks the row as sent or deletes it. If the relay crashes between publishing and marking, it publishes again after restart. The outbox therefore gives **at-least-once** publication.\n5. **The consumer makes its effect idempotent.** The event id is inserted into the inbox under a unique constraint in the same transaction as the invoice. A second delivery fails the insert and is skipped.\n6. **Acknowledge last.** If billing crashes after committing and before acknowledging, the broker redelivers and the inbox absorbs the duplicate. Acknowledging first would lose the event on a crash.\n\nEach step gives at-least-once behaviour and the inbox removes the duplicates. Together they produce the effect exactly once, without any distributed transaction.',
    productionImplications:
      'The outbox moves the hard part to the relay, which needs care. A polling relay must preserve order per aggregate, cope with rows committed out of sequence order, and avoid rereading a growing table; change data capture from the write-ahead log (for example Debezium) preserves commit order and avoids polling but adds infrastructure. Monitor outbox lag (the age of the oldest unsent row), because a stuck relay is silent: orders are accepted and nothing downstream happens. Purge sent rows and old inbox entries on a schedule, with inbox retention longer than the longest possible redelivery delay. Use the aggregate id as the message key so that events for one order stay in order.',
    misconceptions: [
      {
        claim: 'Publishing to the broker inside the database transaction makes the two atomic.',
        correction:
          'The broker does not take part in the database transaction. If the commit fails after the send, the event is already out; if the send is moved after the commit, a crash in between loses it.',
      },
      {
        claim: 'The outbox delivers each event exactly once.',
        correction:
          'It guarantees that every committed event is published at least once. A relay crash after publishing causes a repeat, so consumers must deduplicate.',
      },
      {
        claim: 'The consumer should acknowledge as soon as it receives a message, to avoid redelivery.',
        correction:
          'Acknowledging before the effect is committed turns a crash into a lost message. Acknowledge after the commit and make the effect idempotent.',
      },
    ],
    modelAnswer:
      'The order service writes the order row and an outbox row with the event and an event id in one local transaction, and commits. That replaces the dual write: both exist or neither does. A relay then picks up committed outbox rows, by polling or through change data capture, and publishes them to the broker, marking them as sent after the broker confirms. If it crashes in between it publishes again, so this is at-least-once. On the consuming side billing handles the event in one transaction that inserts the event id into an inbox table with a unique constraint and creates the invoice, and it acknowledges only after that commit. A redelivery hits the unique constraint and is skipped. So I get exactly-once effects from at-least-once delivery plus idempotent processing.',
    followUps: [
      {
        prompt: 'Compare a polling relay with change data capture from the write-ahead log.',
        difficulty: 'advanced',
        keyPoints: [
          'Polling is simple and needs no extra infrastructure, but adds latency and load, and ordering by an id or timestamp can skip rows from transactions that commit late',
          'Log-based capture sees changes in commit order with low latency and no polling queries',
          'It adds a connector to operate, and on PostgreSQL a replication slot that retains WAL if the connector stops',
          'Both deliver at least once',
        ],
      },
      {
        prompt:
          'Events for the same order must be processed in order. Where can ordering be lost in this pipeline, and how do you keep it?',
        difficulty: 'advanced',
        keyPoints: [
          'Several relay instances or parallel publishing can reorder; publish per aggregate sequentially',
          "Use the aggregate id as the partition or routing key so one consumer sees one order's events in sequence",
          'Retries and dead-letter handling on the consumer can let a later event overtake an earlier one',
          'A version number in the event lets the consumer detect gaps and stale events',
        ],
      },
    ],
    prerequisites: ['Local database transactions', 'Message brokers and acknowledgements'],
    versions: [],
    references: [
      {
        title: 'Microservices.io: Pattern: Transactional outbox',
        url: 'https://microservices.io/patterns/data/transactional-outbox.html',
        kind: 'article',
      },
      {
        title: 'Microservices.io: Pattern: Idempotent Consumer',
        url: 'https://microservices.io/patterns/communication-style/idempotent-consumer.html',
        kind: 'article',
      },
      {
        title: 'Debezium documentation: Outbox Event Router',
        url: 'https://debezium.io/documentation/reference/stable/transformations/outbox-event-router.html',
        kind: 'official',
      },
      {
        title: 'Designing Data-Intensive Applications (Kleppmann)',
        kind: 'book',
        locator: 'Chapter 11, Keeping Systems in Sync; Idempotence',
      },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'distsys-txmsg-003',
    tags: ['idempotent-consumer', 'deduplication', 'exactly-once', 'at-least-once', 'race-condition'],
    difficulty: 'advanced',
    format: 'identify-bug',
    interaction: 'single',
    title: 'A deduplicating consumer that still credits merchants twice',
    prompt:
      'The broker delivers `PaymentCaptured` events at least once. The handler below is meant to ignore duplicates, and `processed_events.event_id` is a primary key. Reconciliation still finds merchants credited twice for one `eventId`: usually after a consumer instance was killed mid-handler, and sometimes when a rebalance let two instances receive the same message at nearly the same moment.\n\nWhich change fixes both cases?',
    exhibits: [
      {
        id: 'handler',
        kind: 'code',
        language: 'java',
        title: 'Consumer',
        code: code`
          @Component
          public class PaymentCapturedHandler {

              // The message is acknowledged to the broker after this method returns.
              public void handle(PaymentCaptured event) {
                  if (processedEvents.existsById(event.eventId())) {
                      return;                                                   // duplicate
                  }
                  merchantLedger.credit(event.merchantId(), event.amount());    // commits
                  processedEvents.save(new ProcessedEvent(event.eventId()));    // commits
              }
          }
        `,
      },
    ],
    options: [
      {
        id: 'same-tx',
        text: 'Run the handler in one database transaction that inserts the event id first, returns if it exists, then credits the ledger.',
        rationale:
          'Correct. The marker and the credit now commit or roll back together, which covers the crash. The primary key arbitrates between concurrent deliveries: the second insert waits for the first transaction and then finds the id present.',
      },
      {
        id: 'swap-order',
        text: 'Save the `ProcessedEvent` row first and credit the ledger afterwards, keeping the two commits separate.',
        rationale:
          'A crash between the two commits now leaves the event marked as processed and the merchant never credited. Duplicates have been exchanged for lost credits.',
      },
      {
        id: 'producer-idempotence',
        text: 'Enable the idempotent producer and transactions in the service that publishes `PaymentCaptured`.',
        rationale:
          'That prevents duplicates written to the topic by producer retries. It does not stop the broker redelivering a message to a consumer that failed to acknowledge it, and it does not make the two database commits atomic.',
      },
      {
        id: 'redis-claim',
        text: 'Before crediting, claim the event id in Redis with `SET <eventId> 1 NX EX 86400` and skip the event if the claim fails.',
        rationale:
          'The claim settles the concurrent case but is not atomic with the credit. A crash after the claim and before the credit makes the redelivery skip the event, so the credit is lost.',
      },
      {
        id: 'ack-first',
        text: 'Acknowledge the message before calling the handler, so that a crash during the handler can no longer cause a redelivery.',
        rationale: 'This is at-most-once delivery. A crash during the handler loses the credit permanently.',
      },
    ],
    answer: 'same-tx',
    explanation:
      'The handler has two separate defects.\n\n**The effect and the deduplication record are not atomic.** `credit` commits, then `save` commits. If the process dies between them, the merchant has been credited and no marker exists. The broker redelivers, the check finds nothing, and the credit is applied again.\n\n**The check is check-then-act.** Two instances handling the same message can both run `existsById` before either has saved, and both go on to credit. The primary key makes the second `save` fail, but by then both credits are committed.\n\nBoth are fixed by one rule: **record the event id and apply the effect in the same transaction, and let a unique constraint decide who goes first.**\n\n- Insert the event id first. In PostgreSQL, `INSERT ... ON CONFLICT DO NOTHING` and a check of the affected row count avoids aborting the transaction on a duplicate.\n- If the row was inserted, apply the credit and commit. If not, return.\n- A crash rolls back the marker with the credit, so the redelivery starts clean.\n- A concurrent duplicate blocks on the uncommitted key, then sees it once the first transaction commits, or proceeds if the first rolled back.\n\nThis is what "exactly-once processing" means in practice: **at-least-once delivery plus an idempotent effect**. No broker setting can provide it for a side effect in another system, because the broker cannot commit your database transaction.',
    productionImplications:
      'Duplicates from this bug are rare and correlate with deployments, rebalances and crashes, so they appear as a handful of reconciliation breaks per month rather than a visible incident. Review every consumer with a side effect for the same two questions: is the deduplication record written in the same transaction as the effect, and is uniqueness enforced by the database rather than by a prior read? When the effect is a call to an external system instead of a local write, the same idea becomes an idempotency key passed to that system. Keep processed-event rows for longer than the broker can redeliver, and purge them on a schedule.',
    misconceptions: [
      {
        claim: 'Checking whether the event was already processed makes the handler idempotent.',
        correction:
          'Only if the check and the effect are atomic. A separate read followed by a write is a race, and separate commits leave a crash window.',
      },
      {
        claim: 'Exactly-once semantics in the broker removes the need for idempotent consumers.',
        correction:
          'Broker transactions cover reads and writes within the broker. A side effect in a database or an external API is outside that transaction and must be idempotent on its own.',
      },
      {
        claim: 'A Redis `SET NX` on the message id is an equivalent deduplication mechanism.',
        correction:
          'It deduplicates, but separately from the effect: a crash between claim and effect loses the message, and an expired or evicted key lets a late duplicate through.',
      },
    ],
    modelAnswer:
      'There are two bugs. The credit and the processed marker are committed separately, so a crash between them leaves a credit without a marker and the redelivery credits again. And the exists check followed by the write is check-then-act, so two instances can both pass the check. I fix both by doing everything in one database transaction: insert the event id under the primary key first, and if it was already there, stop; otherwise apply the credit and commit. A crash rolls both back, and a concurrent duplicate blocks on the key and then sees it. Then I acknowledge. That is exactly-once in the only sense that exists: at-least-once delivery with an idempotent effect. Producer idempotence or broker transactions do not help here, because the side effect lives in my database.',
    followUps: [
      {
        prompt:
          'The effect is not a local database write but a call to an external payout API. How does the design change?',
        difficulty: 'advanced',
        keyPoints: [
          'A local transaction cannot include the remote call, so atomicity with the marker is impossible',
          'Pass a stable idempotency key derived from the event id so that the remote system deduplicates',
          'Record intent locally, call, then record the result; on redelivery repeat the call with the same key',
          'If the API offers no idempotency, query its state before retrying and accept a residual risk, or reconcile afterwards',
        ],
      },
      {
        prompt: 'Could you make the credit itself idempotent without a processed-events table?',
        difficulty: 'expert',
        keyPoints: [
          'Store ledger entries as rows keyed by the source event id with a unique constraint, and derive the balance from them',
          'The business record then doubles as the deduplication record and cannot diverge from it',
          'A conditional update on a per-merchant sequence or version also works when events are strictly ordered',
          'A plain "balance = balance + amount" is not idempotent and always needs external deduplication',
        ],
      },
    ],
    prerequisites: ['At-least-once delivery', 'Database transactions and unique constraints'],
    versions: [],
    references: [
      {
        title: 'Microservices.io: Pattern: Idempotent Consumer',
        url: 'https://microservices.io/patterns/communication-style/idempotent-consumer.html',
        kind: 'article',
      },
      {
        title: 'Designing Data-Intensive Applications (Kleppmann)',
        kind: 'book',
        locator: 'Chapter 11, Fault Tolerance: Idempotence; Chapter 12, Exactly-once execution of an operation',
      },
      {
        title: "AWS Builders' Library: Making retries safe with idempotent APIs",
        url: 'https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/',
        kind: 'article',
      },
    ],
    hints: [
      'What state is left behind if the process dies between the two commits?',
      'What can two instances both observe before either has written anything?',
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'distsys-txmsg-004',
    tags: ['saga', 'orchestration', 'choreography', 'compensation', 'outbox', 'idempotency'],
    difficulty: 'expert',
    format: 'case-study',
    interaction: 'open',
    title: 'Customers charged without a booking: redesigning a cross-service workflow',
    prompt:
      'Farefield, a travel platform, has three services, each with its own database: **Booking**, **Inventory** (seat holds) and **Payments** (which calls an external card processor). Placing a booking must hold a seat, charge the card and confirm the booking.\n\nToday Booking calls the other two over synchronous HTTP within one request. When something fails midway, customers are occasionally charged without getting a booking, and seats are sometimes left held for nobody. Distributed (XA) transactions are not available.\n\nDesign the workflow so that the system always reaches a consistent outcome. Say what "consistent" can and cannot mean here.',
    rubric: [
      {
        id: 'saga-model',
        text: 'Models the flow as a saga: a sequence of local transactions with explicit persisted states and a defined end state for every path',
        weight: 3,
        level: 'must',
      },
      {
        id: 'compensations',
        text: 'Defines a compensating action per step (release the hold, void or refund the charge) and explains that compensation is a new business action, not a rollback',
        weight: 3,
        level: 'must',
      },
      {
        id: 'no-dual-write',
        text: 'Makes each state change and its outgoing message atomic with an outbox, and accepts at-least-once delivery',
        weight: 3,
        level: 'must',
      },
      {
        id: 'idempotent',
        text: 'Makes every step and every compensation idempotent, including an idempotency key towards the card processor',
        weight: 3,
        level: 'must',
      },
      {
        id: 'style',
        text: 'Compares orchestration with choreography and justifies a choice for this flow',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'unknown-outcome',
        text: 'Handles unknown outcomes: a timed-out charge is neither success nor failure and is resolved by query or by retry with the same key',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'isolation',
        text: 'Recognises that a saga has no isolation and applies countermeasures: pending states, expiring holds, conditional updates',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'step-order',
        text: 'Orders steps to make compensation cheap: reversible steps first, authorise before capture, the point of no return as late as possible, only retryable steps after it',
        weight: 2,
        level: 'staff',
      },
      {
        id: 'stuck',
        text: 'Covers failure of compensations and stuck sagas: retries until success, timeouts, alerting, a manual resolution path',
        weight: 2,
        level: 'staff',
      },
      {
        id: 'operate',
        text: "Plans operability: visible saga state, compensation-rate metrics, reconciliation against the processor's records",
        weight: 2,
        level: 'staff',
      },
      {
        id: 'claim',
        text: 'States the guarantee precisely: atomic in the eventual sense (all steps done or all compensated), not isolated, and intermediate states are visible',
        weight: 2,
        level: 'staff',
      },
    ],
    redFlags: [
      'Proposes two-phase commit including the external card processor',
      'Retries the charge without an idempotency key',
      "Describes compensation as rolling back the other service's database",
      'Says exactly-once delivery from the broker solves the problem',
      'Treats a timeout from the payment call as a failed payment',
      'Has no answer for a compensation that fails',
    ],
    explanation:
      'The current design fails because one request performs three independent commits and has no memory. If the process dies after the charge, nothing knows that a booking is half done.\n\n**Model it as a saga.** A saga is a sequence of local transactions. Each service commits its own step; if a later step fails, earlier steps are undone by *compensating* transactions. The saga\'s state is persisted, so a crash resumes instead of forgetting.\n\nA sound sequence, ordered so that undoing is cheap:\n\n1. Booking creates the booking as `PENDING`.\n2. Inventory holds the seat with an expiry. Compensation: release the hold.\n3. Payments **authorises** the card (reserves funds). Compensation: void the authorisation.\n4. Booking marks the booking `CONFIRMED`. This is the point of no return.\n5. Payments **captures** the authorised amount, and Inventory turns the hold into a sale. These steps cannot be compensated cheaply, so they come after the point of no return and are retried until they succeed.\n\n**Orchestration or choreography.** In choreography each service reacts to the others\' events; there is no central definition of the flow. It suits two or three independent reactions. Here there are compensations, timeouts and money, so an orchestrator in Booking that holds a state machine per booking is easier to reason about, test and observe. The cost is that the orchestrator knows about every participant.\n\n**Reliability rules.**\n- *No dual writes.* Each state transition and its outgoing command or event are written in one local transaction (outbox) and delivered at least once.\n- *Idempotent steps.* Every command carries the saga id and step. Participants deduplicate, and Payments passes an idempotency key to the processor.\n- *Unknown outcomes.* A timeout from the processor means "unknown". Resolve it by querying, or by retrying with the same key, before choosing between continuing and compensating.\n- *Compensations must succeed eventually.* Retry them with backoff; after a limit, alert and route to a manual queue.\n\n**What "consistent" means.** A saga gives atomicity in the eventual sense: every booking ends either confirmed with one charge, or cancelled with no charge and no hold. It gives **no isolation**: others can see a pending booking or a held seat. Countermeasures are semantic locks (the `PENDING` state, the expiring hold) and conditional updates inside each service.',
    productionImplications:
      "A saga exchanges a visible failure (an error to the user) for an invisible one (a workflow stuck halfway), so it has to be observable: a table or workflow engine showing each saga's state and age, alerts on sagas older than their deadline, and a count of compensations by cause. Reconcile against the processor's settlement files daily, because they are the independent record of what was really charged. Decide timeouts deliberately: the seat hold must outlive the payment step, or a slow payment confirms a booking whose seat has been released. And rehearse the manual path, since some compensations (a refund refused by the processor) end with a person.",
    misconceptions: [
      {
        claim: 'A compensating transaction restores the previous state, like a rollback.',
        correction:
          'It is a new forward action that semantically undoes an earlier one: a refund is not the absence of a charge. The customer may see both, fees may apply, and some actions (an email sent) cannot be undone at all.',
      },
      {
        claim: 'A saga provides the same guarantees as a distributed transaction, only asynchronously.',
        correction:
          'It provides eventual atomicity without isolation. Intermediate states are visible to other requests and have to be designed for.',
      },
      {
        claim: 'Choreography is more decoupled and therefore the better default.',
        correction:
          'It removes the central coordinator but spreads the workflow over every participant. With compensations and timeouts the flow becomes hard to see, change and debug.',
      },
    ],
    modelAnswer:
      "The root problem is three commits in one request with no record of progress, so a failure in the middle is forgotten. I would make it a saga with persisted state, orchestrated by the Booking service, because with money, compensations and timeouts I want one place that defines the flow and shows where each booking is.\n\nThe steps are ordered so that undoing is cheap. Create the booking as pending. Hold the seat with an expiry; the compensation is releasing it. Authorise the card without capturing; the compensation is voiding it. Then confirm the booking, which is the point of no return, and after that capture the payment and convert the hold, which are only ever retried, never compensated.\n\nFor reliability, every state change and the command it triggers are written in one local transaction through an outbox, so there are no dual writes. Delivery is at least once, so every step is idempotent, keyed by saga id and step, and Payments passes an idempotency key to the processor. A timeout from the processor is an unknown outcome: I query or retry with the same key before deciding. Compensations are retried until they succeed, and after a limit they go to a manual queue with an alert.\n\nWhat I promise is eventual atomicity: every booking ends confirmed and charged once, or cancelled with nothing held and nothing charged. I do not promise isolation. People can see a pending booking or a held seat, and I handle that with the pending state, expiring holds and conditional updates. And I reconcile daily against the processor's records.",
    followUps: [
      {
        prompt:
          'The authorisation request to the card processor times out. How does the orchestrator decide what to do next?',
        difficulty: 'advanced',
        keyPoints: [
          'A timeout is an unknown outcome: the processor may or may not have authorised',
          'Retry with the same idempotency key, which returns the original result if the first request arrived',
          'Or query the processor by the key or reference before deciding',
          'Only after a definite answer continue or compensate; if still unknown at the saga deadline, void by key (itself idempotent) and cancel',
          'Persist the "authorisation pending" state so a restart continues the same resolution',
        ],
        modelAnswer:
          "I treat the timeout as unknown, not as a failure. The orchestrator stays in an authorisation-pending state, which is persisted, and retries the request with the same idempotency key. If the first request did reach the processor, the retry returns the original result instead of authorising again. If the processor offers a lookup by reference I can use that as well. Once I have a definite yes or no I continue or compensate. If I still have no answer when the saga deadline arrives, I send a void with the same reference, which is safe whether or not the authorisation exists, and cancel the booking. What I never do is assume it failed and release the seat while a charge may be sitting on the customer's card.",
      },
      {
        prompt:
          'The refund compensation fails because the processor is unavailable for an hour. What happens to that saga?',
        difficulty: 'advanced',
        keyPoints: [
          'Compensations cannot be allowed to fail permanently; they are retried with backoff until they succeed',
          'They must be idempotent so that repeated attempts cannot refund twice',
          'The saga remains in a visible "compensating" state, and the customer is told the truth: refund in progress',
          'After a retry limit or age threshold, alert and hand over to a manual queue with the full context',
          'Reconciliation with the processor confirms the refund eventually happened',
        ],
        modelAnswer:
          'The saga stays in a compensating state and keeps retrying the refund with backoff, using the same idempotency key so that the retries can never refund twice. A compensation is not allowed to give up, because giving up means a customer charged for nothing. Meanwhile the booking shows as cancelled with a refund in progress, which is honest. If the saga is still compensating after a threshold, say a few hours, it raises an alert and lands in a manual queue with everything an operator needs: booking, charge reference, attempts so far. And the daily reconciliation against the processor is the backstop that proves the refund really went through.',
      },
      {
        prompt:
          'Two customers try to book the last seat at the same moment. A saga has no isolation. What prevents a double booking, and what can still go wrong with the hold?',
        difficulty: 'expert',
        keyPoints: [
          'The hold is a local ACID transaction in Inventory: a conditional update from FREE to HELD, or a unique constraint, lets exactly one saga win',
          'The losing saga fails at its first reversible step and has nothing to compensate except its own pending booking',
          'The hold is a semantic lock with an expiry so that an abandoned saga does not block the seat for ever',
          'Risk: the hold expires while payment is slow, another customer takes the seat, and the first saga then confirms',
          'Mitigation: the confirmation step is conditional on the hold still being owned by this saga (a hold id or version acts as a fencing token), or the hold is extended before the point of no return',
        ],
        modelAnswer:
          'Isolation comes from the Inventory service, not from the saga. Holding a seat is a local transaction with a conditional update from free to held, so exactly one of the two sagas succeeds, and the other fails at its first step with nothing to undo beyond marking its booking as rejected. The hold is a semantic lock, and it needs an expiry so that a dead saga cannot block the seat for ever. That expiry is where the subtle problem is: if payment is slow, the hold can lapse, a second customer can take the seat, and then the first saga confirms. So before the point of no return the saga has to check, with a conditional update on the hold id or version, that the hold still belongs to it, and extend it so that it outlives the capture; that is the same idea as a fencing token. If that check fails, the money has only been authorised, so the saga voids the authorisation and cancels. I would also size the hold to outlast the payment timeout, so that this path is rare.',
      },
    ],
    prerequisites: [
      'Local ACID transactions',
      'Transactional outbox',
      'Idempotency keys',
      'Two-phase commit and why it is avoided across services',
    ],
    versions: [],
    references: [
      { title: 'Sagas (Garcia-Molina, Salem)', kind: 'paper', locator: 'Proceedings of ACM SIGMOD 1987' },
      {
        title: 'Microservices.io: Pattern: Saga',
        url: 'https://microservices.io/patterns/data/saga.html',
        kind: 'article',
      },
      {
        title: 'Microservices Patterns (Richardson)',
        kind: 'book',
        locator: 'Chapter 4, Managing transactions with sagas',
      },
      {
        title: "AWS Builders' Library: Making retries safe with idempotent APIs",
        url: 'https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/',
        kind: 'article',
      },
    ],
    estimatedSeconds: 900,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'distsys-txmsg-005',
    tags: ['transactional-outbox', 'relay', 'kafka', 'ordering', 'at-least-once'],
    difficulty: 'advanced',
    format: 'complete-code',
    interaction: 'fill-blanks',
    title: 'Completing a polling relay for a transactional outbox',
    prompt:
      'An order service writes events to an `outbox` table in the same PostgreSQL transaction as its business changes. The relay below publishes them to Kafka. Exactly one relay instance runs at a time. Requirements: every committed event is published at least once, none is skipped, and events of the same order reach consumers in the order they were written.\n\nComplete the code.',
    template: {
      language: 'java',
      code: code`
        @Scheduled(fixedDelay = 200)
        @Transactional
        public void publishPending() throws Exception {
            List<OutboxRow> batch = jdbc.query("""
                SELECT id, aggregate_id, payload
                FROM outbox
                WHERE {{filter}}
                ORDER BY id
                LIMIT 500
                """, OutboxRow.MAPPER);

            for (OutboxRow row : batch) {
                producer.send(new ProducerRecord<>("order-events", {{key}}, row.payload())){{wait}};
            }

            jdbc.update("UPDATE outbox SET published_at = now() WHERE id = ANY(?)", idsOf(batch));
        }
      `,
    },
    blanks: [
      {
        id: 'filter',
        options: [
          {
            id: 'unpublished',
            text: '`published_at IS NULL`',
            rationale:
              'Correct. The relay selects by state, not by position, so a row from a transaction that committed late is still found on a later poll.',
          },
          {
            id: 'after-last-id',
            text: '`id > :lastPublishedId`',
            rationale:
              'Sequence values are assigned at insert, not at commit. A transaction that took id 41 and commits after id 42 has been published is skipped for ever.',
          },
          {
            id: 'after-last-poll',
            text: '`created_at > :lastPollStartedAt`',
            rationale:
              '`created_at` is set when the row is inserted. A transaction that inserted before the last poll but committed after it is invisible to that poll and excluded from every later one.',
          },
        ],
        answer: 'unpublished',
      },
      {
        id: 'key',
        options: [
          {
            id: 'aggregate',
            text: '`row.aggregateId()`',
            rationale:
              'Correct. All events of one order go to the same partition, and Kafka preserves order within a partition.',
          },
          {
            id: 'event-id',
            text: '`row.id()`',
            rationale:
              'Each event has a different key, so events of one order are spread over partitions and consumed in parallel, in any order.',
          },
          {
            id: 'null-key',
            text: '`null`',
            rationale:
              'Without a key the producer chooses partitions itself, batch by batch, so events of one order can land on different partitions.',
          },
        ],
        answer: 'aggregate',
      },
      {
        id: 'wait',
        options: [
          {
            id: 'get',
            text: '`.get()`',
            rationale:
              "Correct. Waiting for the broker's acknowledgement makes a failed send throw, which rolls the transaction back, so the rows stay unpublished and are retried.",
          },
          {
            id: 'fire-forget',
            text: 'nothing (fire and forget)',
            rationale:
              'The rows are marked as published when the transaction commits, whether or not the sends later succeed. A failed send loses the event.',
          },
          {
            id: 'tiny-timeout',
            text: '`.get(1, TimeUnit.MILLISECONDS)`',
            rationale:
              'An acknowledgement rarely arrives within a millisecond, so this throws `TimeoutException` on most batches. The transaction rolls back after sends that may well succeed, and every poll republishes the same events.',
          },
        ],
        answer: 'get',
      },
    ],
    explanation:
      "Each blank protects one of the three requirements.\n\n**No event skipped: select by state.** A relay that remembers a position (the last id or the last poll time) assumes rows become visible in that order. They do not. Ids and `created_at` are fixed at insert, but rows become visible at commit, and transactions commit in a different order from the one in which they inserted. A short transaction can commit id 42 while a longer one holding id 41 is still open; the relay publishes 42, records it as the high-water mark, and never looks back at 41. Selecting `published_at IS NULL` finds every committed, unpublished row, whenever it became visible. A partial index on unpublished rows keeps that query cheap.\n\n**Per-order ordering: key by aggregate.** Kafka orders records only within a partition, and the default partitioner sends equal keys to the same partition. Keying by the order id therefore keeps one order's events in sequence; keying by the event id or by nothing spreads them out.\n\n**At least once: wait for the acknowledgement before marking.** The update that marks rows as published commits with the transaction. It must only commit if the sends succeeded, so the relay waits for each send's result. If the relay crashes after sending and before committing, the rows are sent again on the next run. That duplicate is the \"at least once\", and consumers deduplicate by event id.\n\nOne refinement for throughput: calling `.get()` inside the loop waits for each record in turn. Sending the whole batch first, collecting the futures, and then waiting for all of them keeps the same guarantee with far fewer round trips; with the idempotent producer, which is the default in current clients, the producer's own retries do not reorder or duplicate records within a partition.",
    productionImplications:
      'The relay is where outbox designs fail quietly. Alert on the age of the oldest unpublished row, not on relay errors alone, because a relay that stops polling logs nothing. Make sure only one instance is active, or the second instance will publish the same rows and can reorder events of one order; if you need parallelism, partition the outbox by aggregate and give each relay its own share. Purge published rows on a schedule, and keep the polling query on a partial index such as `WHERE published_at IS NULL`, or it slows down as the table grows. Change data capture from the WAL is the alternative when polling latency or load becomes a problem.',
    misconceptions: [
      {
        claim: 'Polling by increasing id is safe because ids come from a sequence.',
        correction:
          'Sequence order is insert order, not commit order. Rows from transactions that commit late appear behind the high-water mark and are skipped.',
      },
      {
        claim: 'Kafka keeps all messages from one producer in order.',
        correction: 'It keeps order per partition. Related events need the same key to share a partition.',
      },
      {
        claim: 'Marking rows as published after calling `send` is enough.',
        correction:
          '`send` is asynchronous. Unless the relay waits for the acknowledgement, the rows can be marked while the send is still pending or has failed.',
      },
    ],
    modelAnswer:
      'The filter has to be published_at IS NULL, because ids and created_at are assigned at insert time while rows become visible at commit time; a high-water mark skips rows from transactions that commit late. The key is the aggregate id, since Kafka only orders within a partition and equal keys share one. And I wait for the send result before the update commits, so a failed send rolls back and the rows are retried; a crash after sending just republishes, which consumers deduplicate. For throughput I would send the batch, collect the futures and wait on them all instead of blocking per record.',
    followUps: [
      {
        prompt:
          'Throughput requires more than one relay instance. How do you scale out without breaking per-order ordering or publishing rows twice concurrently?',
        difficulty: 'advanced',
        keyPoints: [
          'Partition the work by aggregate: each instance owns a set of hash buckets of aggregate_id',
          'Assign buckets through leader election or a lease per bucket, with fencing if a paused instance might resume',
          '`FOR UPDATE SKIP LOCKED` alone spreads rows of one order across instances and can reorder them',
          'Alternatively switch to log-based change data capture, which reads in commit order',
        ],
      },
      {
        prompt: 'The outbox table has grown to 200 million rows and the poll takes seconds. What do you change?',
        difficulty: 'advanced',
        keyPoints: [
          'Add a partial index on unpublished rows so the poll touches only pending ones',
          'Delete or archive published rows regularly, in small batches to avoid long locks and bloat',
          'Consider partitioning the outbox table by time and dropping old partitions',
          'Watch autovacuum on the table, since it has a high rate of inserts, updates and deletes',
        ],
      },
    ],
    prerequisites: ['Transactional outbox', 'Kafka partitions and keys', 'Transaction visibility'],
    versions: [
      {
        tech: 'Kafka clients',
        range: '3.0+ (including 4.x)',
        note: '`enable.idempotence` defaults to true, so producer-internal retries do not duplicate or reorder within a partition.',
      },
    ],
    references: [
      {
        title: 'Microservices.io: Pattern: Transactional outbox',
        url: 'https://microservices.io/patterns/data/transactional-outbox.html',
        kind: 'article',
      },
      {
        title: 'Apache Kafka 4.0 Javadoc: KafkaProducer',
        url: 'https://kafka.apache.org/40/javadoc/org/apache/kafka/clients/producer/KafkaProducer.html',
        kind: 'official',
      },
      {
        title: 'KIP-679: Producer will enable the strongest delivery guarantee by default',
        url: 'https://cwiki.apache.org/confluence/display/KAFKA/KIP-679%3A+Producer+will+enable+the+strongest+delivery+guarantee+by+default',
        kind: 'spec',
      },
    ],
    hints: ['When does a row get its id, and when does it become visible to the relay?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'distsys-txmsg-006',
    tags: ['transactional-outbox', 'idempotent-consumer', 'idempotency-key', 'compensation', 'saga'],
    difficulty: 'foundational',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Matching four workflow failures to the mechanism that prevents them',
    prompt:
      'Each failure on the left happened in a system of services that communicate through a message broker and HTTP. Match it with the mechanism that prevents it. One mechanism is not used.',
    left: [
      {
        id: 'lost-event',
        text: 'The order service commits a new order, then crashes before sending `OrderPlaced` to the broker. Billing never hears about the order.',
      },
      {
        id: 'double-credit',
        text: "The broker redelivers a `RefundIssued` message after a consumer restart, and the customer's account is credited twice.",
      },
      {
        id: 'client-retry',
        text: "A mobile app's `POST /payments` times out, the app retries, and the customer is charged twice although the first request had succeeded.",
      },
      {
        id: 'half-done',
        text: 'A trip booking reserved a hotel and then failed to book the flight. The hotel reservation stays in place although the trip was never booked.',
      },
    ],
    right: [
      { id: 'outbox', text: 'Transactional outbox' },
      { id: 'inbox', text: 'Idempotent consumer with a processed-message table (inbox)' },
      { id: 'idem-key', text: 'Idempotency key sent by the client and stored by the server' },
      { id: 'compensation', text: 'Compensating transaction in a saga' },
      { id: 'backoff', text: 'Exponential backoff with jitter on retries' },
    ],
    pairs: {
      'lost-event': 'outbox',
      'double-credit': 'inbox',
      'client-retry': 'idem-key',
      'half-done': 'compensation',
    },
    explanation:
      '- **Lost event: transactional outbox.** The failure is a dual write: database and broker updated separately. The outbox writes the event into the same database transaction as the order, and a relay publishes it afterwards, so a committed order always produces its event.\n- **Duplicate processing of a redelivered message: idempotent consumer.** Brokers deliver at least once. The consumer records each message id in the same transaction as its effect, under a unique constraint, and skips ids it has seen.\n- **Client retry after a timeout: idempotency key.** A timeout does not tell the client whether the request succeeded. The client sends a unique key per intent; the server stores the key with the result and answers a repeat with the stored result instead of charging again.\n- **Half-finished multi-service workflow: compensation.** Each step committed locally, so there is nothing to roll back. A saga runs a compensating action for every completed step (cancel the hotel reservation) when a later step fails.\n\n**Backoff with jitter** controls *when* retries happen so that they do not overwhelm a recovering service. It does nothing to stop a retry from being applied twice, which is the danger in the client-retry case.',
    productionImplications:
      'These four mechanisms are usually needed together, because they cover different hops: producer to broker (outbox), broker to consumer (inbox), client to API (idempotency key), and across services (saga). A design review can walk each hop and ask what happens on a crash between two steps and on a retry. Each mechanism adds state to keep and purge (outbox rows, inbox ids, stored keys and responses) with retention longer than the longest possible retry or redelivery delay.',
    misconceptions: [
      {
        claim: 'Retries with backoff make it safe to retry any request.',
        correction:
          'Backoff spaces retries out. Whether a retry is safe depends on the operation being idempotent, for example through an idempotency key.',
      },
      {
        claim: 'A broker with exactly-once settings removes the need for idempotent consumers.',
        correction:
          "Side effects outside the broker, such as a database credit, are not covered by the broker's guarantees and must be deduplicated by the consumer.",
      },
    ],
    modelAnswer:
      'The lost event is a dual-write problem, so a transactional outbox: write the event in the same transaction as the order and relay it afterwards. The double credit comes from at-least-once redelivery, so the consumer must be idempotent, recording the message id in the same transaction as the credit. The double charge after a client timeout needs an idempotency key, so the server can recognise the retry and return the original result. The dangling hotel reservation needs a saga compensation, since each step already committed. Backoff with jitter is useful for retries but prevents none of these.',
    followUps: [
      {
        prompt: 'How long must the server keep idempotency keys, and what happens if it forgets one too early?',
        difficulty: 'intermediate',
        keyPoints: [
          'At least as long as any client may retry the same intent, including offline mobile clients that retry later',
          'A forgotten key makes a late retry look new, and the operation runs again',
          'Publish the retention period in the API contract and reject keys that are too old if you can detect them',
          'Store keys with the response and an expiry, and purge them on a schedule',
        ],
      },
      {
        prompt: 'The compensating action fails too: the hotel API refuses the cancellation. What now?',
        difficulty: 'advanced',
        keyPoints: [
          'Compensations must be retried until they succeed, with backoff and an idempotency key of their own',
          'Keep the saga in a visible "compensating" state rather than reporting success or failure',
          'After a limit, alert and hand over to a manual process with full context',
          'Some actions cannot be undone; the design should order steps so those come last',
        ],
      },
    ],
    prerequisites: ['At-least-once delivery', 'Local transactions'],
    versions: [],
    references: [
      {
        title: 'Microservices.io: Pattern: Transactional outbox',
        url: 'https://microservices.io/patterns/data/transactional-outbox.html',
        kind: 'article',
      },
      {
        title: 'Microservices.io: Pattern: Idempotent Consumer',
        url: 'https://microservices.io/patterns/communication-style/idempotent-consumer.html',
        kind: 'article',
      },
      {
        title: 'Microservices.io: Pattern: Saga',
        url: 'https://microservices.io/patterns/data/saga.html',
        kind: 'article',
      },
      {
        title: "AWS Builders' Library: Making retries safe with idempotent APIs",
        url: 'https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/',
        kind: 'article',
      },
    ],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'distsys-txmsg-007',
    tags: ['deduplication', 'idempotent-consumer', 'message-identity', 'transactional-outbox'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: "Which identifiers can serve as a consumer's deduplication key",
    prompt:
      'An inventory service publishes `StockAdjusted { sku, delta }` events through a transactional outbox and a relay. The relay can publish the same outbox row more than once after a crash. Identical adjustments (the same SKU and the same delta) legitimately occur many times a day. A consumer must apply each adjustment exactly once by recording a deduplication key in the same transaction as its effect.\n\nSelect every value that works as that key.',
    options: [
      {
        id: 'event-uuid',
        text: 'A UUID generated when the outbox row is inserted and carried in a message header.',
        rationale:
          'Correct. It is created once per business event, inside the producing transaction, and every republication carries the same value.',
      },
      {
        id: 'aggregate-version',
        text: 'The pair (SKU, stock version), with the version incremented in the transaction that writes the event.',
        rationale:
          'Correct. Each adjustment of a SKU gets a new version, and a republished copy of the same event carries the same pair.',
      },
      {
        id: 'outbox-pk',
        text: "The producing service's name plus the outbox row's primary key.",
        rationale:
          'Correct. The primary key identifies the event row, so all copies published from it share it. The service name keeps keys from different producers apart.',
      },
      {
        id: 'offset',
        text: 'The topic, partition and offset of the record as received, which the broker assigns uniquely to each record.',
        rationale:
          'They identify a broker record, not an event. When the relay republishes the same row, the copy is a new record with a new offset, so the duplicate gets through.',
      },
      {
        id: 'payload-hash',
        text: 'A SHA-256 hash of the serialised payload, which is identical for every copy of the event.',
        rationale:
          'Two legitimate adjustments with the same SKU and delta have the same payload, so the second real adjustment would be discarded as a duplicate.',
      },
      {
        id: 'send-time',
        text: 'The SKU combined with the millisecond timestamp that the relay sets when it publishes the message.',
        rationale: 'A republished copy is sent at a different time, so it gets a different key and is applied again.',
      },
    ],
    answer: ['event-uuid', 'aggregate-version', 'outbox-pk'],
    explanation:
      'A deduplication key must identify the **business event**, not a particular delivery of it. It has to satisfy two conditions:\n\n1. **Stable across copies.** Every redelivery and every republication of the same event carries the same key. That means the key must be fixed when the event is created, inside the producing transaction, and stored with it.\n2. **Unique across events.** Two different events never share a key, even if their content is identical.\n\nApplying the test:\n\n- A **UUID written into the outbox row** is fixed at creation and unique. This is the standard choice.\n- **(SKU, version)** is fixed in the same transaction and unique per adjustment. It also lets the consumer detect gaps and reordering, since versions are consecutive.\n- **Service plus outbox primary key** is fixed at creation and unique for the producer; the service name prevents collisions between producers using the same id range.\n- **Topic-partition-offset** is assigned by the broker each time a record is appended. A republished copy is a new record with a new offset, so it fails condition 1. It is fine for deduplicating redeliveries of the *same* record, and useless for producer-side duplicates.\n- **A hash of the payload** fails condition 2 here, because identical adjustments are legitimate. Content-based deduplication only works when the payload itself contains a unique id.\n- **The publish timestamp** changes with each publication, failing condition 1.',
    productionImplications:
      'Put the event id into the event when it is created and propagate it unchanged through relays, retries, dead-letter queues and replays. Tooling that "re-sends" events by building new ones from the database without the original id breaks deduplication downstream. Size the consumer\'s deduplication table by retention: keep keys longer than the longest possible delay between copies, including replays from backups or from the beginning of a topic, or use a version-based key that never expires because it is compared rather than looked up.',
    misconceptions: [
      {
        claim: 'The broker offset uniquely identifies a message, so it is a good deduplication key.',
        correction:
          'It identifies a record in the log. A producer-side duplicate is a second record with its own offset.',
      },
      {
        claim: 'Identical messages are duplicates.',
        correction:
          'Two distinct events can have identical content. Deduplication needs an identity assigned when the event is created.',
      },
    ],
    modelAnswer:
      'The key has to be fixed when the event is created and travel with every copy, and it has to differ between distinct events. A UUID stored in the outbox row works, so does the SKU plus a version bumped in the same transaction, and so does the outbox primary key qualified by the service name. The offset fails because a republished copy is a new record with a new offset, the publish timestamp changes on every publication, and a payload hash would throw away genuine repeated adjustments with the same SKU and delta.',
    followUps: [
      {
        prompt: 'With the (SKU, version) key, the consumer receives version 12 before version 11. What should it do?',
        difficulty: 'intermediate',
        keyPoints: [
          'Versions reveal the gap: 11 is missing',
          'If adjustments commute (pure deltas), it can apply 12 and later 11, deduplicating both',
          'If the consumer keeps derived state that depends on order, it should hold 12 or reject it until 11 arrives',
          'Find out why order was lost: different partition keys, parallel relays or retries via a dead-letter queue',
        ],
      },
      {
        prompt:
          'A team wants to replay all events from the start of a topic into a new consumer. What does that require of deduplication?',
        difficulty: 'advanced',
        keyPoints: [
          'The new consumer starts with an empty deduplication store, so duplicates within the history must still be caught by their keys',
          'Keys must be stored for the whole replay, or a version-based comparison used instead of a time-limited table',
          'Existing consumers must not receive the replay, or they must recognise every key, including ones older than their retention',
          'Effects with external side effects (emails, payments) must be suppressed during a replay',
        ],
      },
    ],
    prerequisites: ['Idempotent consumer', 'Transactional outbox'],
    versions: [],
    references: [
      {
        title: 'Microservices.io: Pattern: Idempotent Consumer',
        url: 'https://microservices.io/patterns/communication-style/idempotent-consumer.html',
        kind: 'article',
      },
      {
        title: 'Designing Data-Intensive Applications (Kleppmann)',
        kind: 'book',
        locator: 'Chapter 12, Exactly-once execution of an operation; Uniquely identifying requests',
      },
    ],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'reasoning',
      on: '2026-12-07',
      fingerprint: '261ec0ce8f824297',
      limitations:
        'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against microservices.io Idempotent Consumer pattern and a derivation from the stated duplicate-delivery premise.',
    },
  },
  {
    id: 'distsys-txmsg-008',
    tags: ['idempotency-key', 'http-api', 'payments', 'retries'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'An idempotency key reused with a different request body',
    prompt:
      'A payments API accepts an `Idempotency-Key` header on `POST /payments` and stores each key with a fingerprint of the request and the response. A client sends a payment of 100.00 EUR with key `k-7f3a`, which succeeds with `201 Created`. Ten minutes later the same client sends `POST /payments` with the same key `k-7f3a` but an amount of 250.00 EUR.\n\nWhat should the server do?',
    options: [
      {
        id: 'reject',
        text: 'Reject the request with a client error saying the key was already used for a different request, and create no payment.',
        rationale:
          'Correct. The key names one intent. A different body under the same key is a client bug, and the only safe response is to refuse and say why. The IETF draft recommends 422.',
      },
      {
        id: 'replay',
        text: 'Return the stored `201 Created` response of the 100.00 EUR payment, because the key has already been processed.',
        rationale:
          'The client would believe that its 250.00 EUR payment succeeded. Replaying a stored response is right only for a true retry of the same request.',
      },
      {
        id: 'new-payment',
        text: 'Create a new 250.00 EUR payment, because a different body shows that this is a different payment.',
        rationale:
          'Then the key no longer protects anything: a client that reuses keys by mistake gets duplicate or unexpected charges, and the server silently changes what the key means.',
      },
      {
        id: 'update',
        text: 'Change the existing payment to 250.00 EUR and return its updated representation.',
        rationale:
          'A `POST` with an idempotency key creates at most one resource; it is not an update. Silently changing an executed payment amount is worse than either alternative.',
      },
      {
        id: 'conflict-retry',
        text: 'Return `409 Conflict` and ask the client to retry later, when the first request has finished.',
        rationale:
          'That response is for a repeat that arrives while the original request is still being processed. Here the original finished ten minutes ago, and retrying later will never succeed.',
      },
    ],
    answer: 'reject',
    explanation:
      'An idempotency key identifies **one client intent**. The server\'s contract is: the first request with a key is executed; any later request with the same key and the same content gets the same result without executing again.\n\nA request with the same key and **different content** is neither a retry nor a legitimate new request. It is a client bug, usually a key generated once and reused, or a key derived from something that is not unique per intent. Every way of "handling" it silently is harmful:\n\n- Replaying the old response tells the client that the 250.00 EUR payment exists.\n- Executing it as new defeats the purpose of the key.\n- Updating the payment changes money movement without a request to do so.\n\nSo the server refuses, creates nothing and explains. That is why the server stores a **fingerprint of the request** (a hash of the method, path and body) with the key: to tell a true retry from a misuse. The IETF HTTP API working group\'s draft for the `Idempotency-Key` header recommends `422` for a reused key with a different payload, `409` for a repeat that arrives while the first request is still in progress, and `400` when a required key is missing.',
    productionImplications:
      'Log and count key-misuse rejections; a spike usually means a client release that generates keys wrongly, such as one key per session instead of per payment. Document which fields form the fingerprint, since some (timestamps, tracing headers) legitimately vary between retries and must be excluded. Store the key, fingerprint and response atomically with the payment itself, or in a store with the same durability, so that a crash cannot leave a payment without its key record.',
    misconceptions: [
      {
        claim: 'An idempotency key means "return the stored response for this key", whatever the request.',
        correction:
          'Only for a repeat of the same request. A different request under the same key must be rejected, which requires storing a fingerprint.',
      },
      {
        claim: '`409 Conflict` is the right answer for any reuse of a key.',
        correction:
          'In the IETF draft, 409 signals that the original request is still being processed. A reuse with a different payload gets 422.',
      },
    ],
    modelAnswer:
      'It should reject the request with a client error, 422 in the IETF draft, saying the key was already used for a different request, and create nothing. The key stands for one intent, so the same key with a different amount is a client bug, not a retry. Replaying the stored 201 would make the client believe the 250 euro payment happened, and executing or updating defeats the key. That is why the server stores a request fingerprint with each key, to distinguish a real retry from misuse, and I would alert on these rejections because they usually mean a client is generating keys wrongly.',
    followUps: [
      {
        prompt:
          'The retry arrives while the first request is still running, for example waiting on the card processor. How should the server behave, and how do you implement that safely?',
        difficulty: 'intermediate',
        keyPoints: [
          'Answer 409 (or ask the client to retry later) without starting a second execution',
          'Insert the key with an "in progress" state under a unique constraint before doing the work, so the second request fails the insert',
          'Record the final response with the key when the work completes',
          'Handle crashes that leave a key in progress: expire or resolve it by checking the downstream state',
        ],
      },
      {
        prompt: 'Which request fields should the fingerprint include, and which not?',
        difficulty: 'advanced',
        keyPoints: [
          'Include everything that defines the intent: method, path, amount, currency, payee, other body fields',
          'Exclude fields that vary legitimately between retries: tracing headers, request timestamps, client-generated nonces for other purposes',
          'Normalise the body (field order, whitespace) before hashing JSON',
          'Document the rule so that client developers know what a retry must keep identical',
        ],
      },
    ],
    prerequisites: ['Idempotency', 'HTTP methods and status codes'],
    versions: [],
    references: [
      {
        title: 'IETF draft: The Idempotency-Key HTTP Header Field',
        url: 'https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/',
        kind: 'spec',
      },
      {
        title: "AWS Builders' Library: Making retries safe with idempotent APIs",
        url: 'https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/',
        kind: 'article',
      },
    ],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'distsys-txmsg-009',
    tags: ['saga', 'compensation', 'orchestration', 'recovery', 'idempotency'],
    difficulty: 'advanced',
    format: 'single-choice',
    interaction: 'single',
    title: 'A ferry booking saga whose compensation cannot complete',
    prompt:
      "Aegean Link, a ferry operator, books a car and a cabin with an orchestrated saga. The orchestrator persists the saga's state before each step and runs: (1) hold deck space for the car (Sailings service), (2) hold a cabin (Cabins service), (3) authorize the card (Payments service), (4) confirm the booking. Holds placed by the saga expire after 24 hours, because travel agents may hold space for a day.\n\nStep 3 is declined. The orchestrator starts compensating in reverse order. Releasing the cabin succeeds. Releasing the deck space fails: the Sailings service is down for maintenance for about 20 minutes, and every call times out.\n\nWhat should the orchestrator do?",
    options: [
      {
        id: 'persist-and-retry',
        text: 'Keep the saga compensating with the release recorded as owed, retry it with the same request id until it succeeds, and alert a person after a deadline.',
        rationale:
          "Correct. A compensation is a step like any other: it is retried idempotently until it succeeds, and the saga's persisted state says what is still owed. The deadline turns a compensation that can never succeed into a visible task for a person instead of a silent leak.",
      },
      {
        id: 'mark-failed',
        text: 'Mark the saga failed, tell the customer the booking did not go through, and rely on the expiry of the deck hold to free the space.',
        rationale:
          'Telling the customer is right, but abandoning the compensation is not. An expiring hold is a useful backstop, yet the saga now claims to be finished while capacity is still held, and nothing records that a release is owed if the hold has no expiry or a long one.',
      },
      {
        id: 'new-request-id',
        text: 'Retry the deck release with a new request id each time, so that the Sailings service does not treat the retries as duplicates and ignore them.',
        rationale:
          'The opposite of what is needed. The same request id lets Sailings recognise a retry of a release it may already have applied while the call timed out. A new id per attempt makes each retry a new operation. A deduplicating service does not ignore a repeat; it returns the outcome of the first attempt.',
      },
      {
        id: 'direct-db',
        text: 'Delete the hold row directly in the Sailings database, since the service is down but its database is still reachable.',
        rationale:
          'It bypasses the service that owns the data and its rules (capacity counters, events to other consumers). The Sailings service may also be mid-migration during the maintenance.',
      },
      {
        id: 'two-phase',
        text: 'Abort and redesign the flow with two-phase commit across the three services, so that a decline rolls back all holds at once.',
        rationale:
          'Two-phase commit across services that each own their database, one of which calls an external card processor, is rarely available and blocks participants while the coordinator is unavailable. It does not answer what to do now.',
      },
    ],
    answer: 'persist-and-retry',
    explanation:
      "A saga has no rollback. Each completed step is undone by a **compensating action**, which is a new business operation that can itself fail. The orchestrator therefore treats compensations exactly like forward steps: it persists which ones are still owed, retries each with the same request id so the receiving service can deduplicate, and keeps going until they succeed. A compensation that keeps failing past a deadline is not dropped; it becomes a task for a person, with the saga's recorded state as the context. An expiring hold is a good second line of defence, because it bounds how long an abandoned hold can block capacity, but it does not replace the saga knowing what it owes. Releases that do not depend on each other can also run in parallel rather than one after another.",
    productionImplications:
      'Stuck sagas are found by measuring, not by customers: count sagas by state and age, alert on any in a compensating state for longer than its deadline, and give operators a screen that shows what was done, what is owed, and a way to retry or resolve a step by hand. Reconcile held capacity against active sagas daily.',
    misconceptions: [
      {
        claim: "A compensation is a rollback of the other service's transaction.",
        correction:
          'The other service committed long ago. A compensation is a new, visible business action (release, void, refund) that can fail and must be retried.',
      },
      {
        claim: 'If a compensation fails, the saga has failed and nothing more can be done automatically.',
        correction:
          'Most compensation failures are transient. Retrying idempotently until success handles them; only a compensation that cannot succeed needs a person.',
      },
    ],
    modelAnswer:
      "The orchestrator keeps the saga in a compensating state and records that the deck release is still owed. It retries the release with exponential backoff and the same request id, so that Sailings can recognise a release it may already have applied during a timeout. The customer is told the booking failed because the card was declined. If the release has not succeeded by a deadline, for example an hour, an alert creates a task for an operator with the saga's history. The deck hold's own expiry is a backstop, and a daily reconciliation of held capacity against active sagas catches anything both mechanisms missed.",
    followUps: [
      {
        prompt: 'Step 3 did not return a decline: the call to Payments timed out. What changes?',
        difficulty: 'advanced',
        keyPoints: [
          'The outcome is unknown: the card may have been authorized',
          'The orchestrator first resolves the outcome by querying Payments with the same request id, or retrying with it',
          'Only a known decline leads to compensation; a known authorization continues the saga; if the outcome is still unknown at the step deadline, the orchestrator voids with the same id, then compensates',
          'If the authorization is found after compensating the holds, it must be voided',
        ],
      },
    ],
    prerequisites: ['Local transactions and the transactional outbox', 'Idempotent operations'],
    versions: [],
    references: [
      {
        title: 'Microservices.io: Pattern: Saga',
        url: 'https://microservices.io/patterns/data/saga.html',
        kind: 'article',
      },
      {
        title: 'Hector Garcia-Molina and Kenneth Salem, Sagas (ACM SIGMOD 1987)',
        url: 'https://dl.acm.org/doi/10.1145/38713.38742',
        kind: 'paper',
      },
    ],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: '9315c985e736e5a4',
      limitations:
        'Part 7A. An independent model checked the key, distractors and rationales against microservices.io (fetched) and knowledge of saga recovery, then re-checked the fixes. No human review.',
    },
  },
  {
    id: 'distsys-txmsg-010',
    tags: ['saga', 'orchestration', 'choreography', 'compensation', 'multi-tenant', 'onboarding'],
    difficulty: 'expert',
    format: 'case-study',
    interaction: 'open',
    title: 'Onboarding a tenant across four systems without leaving half a customer',
    prompt:
      "Harbourline, a logistics SaaS for small freight forwarders, onboards a new customer company in four steps, each in a different system:\n\n1. create the tenant's schema and seed data in the application database;\n2. create an organisation in the identity provider and invite the customer's administrator by e-mail;\n3. create a subscription with an external billing provider;\n4. enable the tenant in the routing configuration so that its subdomain works.\n\nToday a single request handler calls the four in sequence. Support regularly finds half-created customers: an organisation in the identity provider with no subscription, or a subscription with no schema. Last month an administrator accepted the invitation and logged in to a tenant whose billing step had failed.\n\nDesign the onboarding as a saga. Cover the states, the compensations and which steps cannot be compensated, what happens when a compensation fails, orchestration or choreography and why, and how operators see and resolve a stuck onboarding.",
    rubric: [
      {
        id: 'states',
        text: 'Models the onboarding as persisted states with a defined end state for every path, including failure after partial completion',
        weight: 3,
        level: 'must',
      },
      {
        id: 'compensations',
        text: 'Gives a compensation per step and recognises that some effects cannot be undone cleanly (an invitation already accepted, an e-mail already sent)',
        weight: 3,
        level: 'must',
      },
      {
        id: 'order-pivot',
        text: 'Orders steps so that hard-to-undo ones come late: for example create billing before inviting the administrator, and send the invitation only after the point of no return',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'idempotent',
        text: 'Makes each step and compensation idempotent with a key derived from the onboarding id, and retries them until they succeed',
        weight: 2,
        level: 'must',
      },
      {
        id: 'failed-compensation',
        text: 'Handles a compensation that cannot succeed with a deadline, an alert and a manual resolution path',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'style',
        text: 'Chooses orchestration or choreography with reasons tied to this flow (visibility, few participants, one owner)',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'operate',
        text: 'Lets operators see onboardings by state and age, retry or resolve a step, and reconciles the four systems periodically',
        weight: 2,
        level: 'staff',
      },
    ],
    redFlags: [
      'Wraps the four calls in one database transaction and assumes a rollback undoes them',
      'Retries a step with a new key on every attempt',
      'Deletes the identity organisation without considering an administrator who has already logged in',
    ],
    explanation:
      "The handler fails because it has no memory: when it crashes or a call fails, nothing records which steps completed, so nothing can finish or undo them. A saga gives the onboarding a persisted state machine. An orchestrator fits here: one team owns onboarding, there are few participants, and operators need one place to see each customer's progress. Ordering matters as much as compensation. Creating the schema and the subscription first, and inviting the administrator last, means that every step before the invitation can be compensated quietly, and the invitation becomes the point after which the saga only moves forward.",
    productionImplications:
      'Onboarding is rare enough that a stuck saga can go unnoticed for days, while the customer waits. A dashboard of onboardings by state and age, an alert on any stuck past a deadline, and a weekly reconciliation that lists organisations, subscriptions and schemas that do not belong to a completed onboarding are what keep it honest.',
    misconceptions: [
      {
        claim: 'Every step of a saga can be compensated.',
        correction:
          'Some effects are visible to people and cannot be withdrawn, such as an e-mail or an accepted invitation. Put them after the point of no return, so that only forward recovery is needed for them.',
      },
    ],
    modelAnswer:
      "I would run onboarding as an orchestrated saga owned by the onboarding service, which records each onboarding's state in its own database and sends commands through an outbox. The order is: create the schema, create the subscription, create the identity organisation without inviting anyone, enable routing, and only then invite the administrator. Each command carries a key derived from the onboarding id, so retries are recognised. Until the invitation, every step has a quiet compensation: drop the schema, cancel the subscription, delete the organisation, disable routing. Compensations run in reverse and are retried until they succeed; one that fails past a deadline, for example a billing provider refusing to cancel, raises a task for an operator with the recorded history. The invitation is the pivot: after it, failures are retried forward, never compensated. Operators see onboardings by state and age, can retry or mark a step resolved, and a weekly reconciliation lists anything in the four systems that no completed onboarding accounts for. Choreography would spread this logic over four systems that are not ours to change, and would leave no single place that knows where a customer stands.",
    followUps: [
      {
        prompt:
          'The billing provider occasionally takes hours to confirm a subscription. How does that change the saga?',
        difficulty: 'advanced',
        keyPoints: [
          'The step becomes asynchronous: the saga waits in a state until a webhook or a poll confirms',
          'A timeout on that state leads either to a reminder and continued waiting or to compensation, chosen deliberately',
          'The customer sees "being set up" rather than an error',
        ],
        modelAnswer:
          "The subscription step becomes a waiting state: the saga records that the subscription was requested and moves on only when the provider's webhook, or a periodic status query, confirms it. A timer on that state decides what happens if no confirmation arrives: keep waiting with an alert, or compensate the earlier steps. The customer sees that the account is being set up, not a failure.",
      },
    ],
    prerequisites: ['Transactional outbox', 'Idempotency keys'],
    versions: [],
    references: [
      {
        title: 'Microservices.io: Pattern: Saga',
        url: 'https://microservices.io/patterns/data/saga.html',
        kind: 'article',
      },
      {
        title: 'Chris Richardson, Microservices Patterns (Manning, 2018)',
        kind: 'book',
        locator: 'Chapter 4, Managing transactions with sagas: compensatable, pivot and retriable transactions',
      },
    ],
    estimatedSeconds: 900,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      fingerprint: 'e02c0d0560662b33',
      limitations:
        "Part 7A. An independent model checked the rubric against the model answer and the claims against microservices.io (fetched) and Richardson's Microservices Patterns ch. 4 (knowledge), then re-checked the fixes. No human review.",
    },
  },
])
