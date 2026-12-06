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
      { id: 'partial', text: 'The coordinator sends COMMIT to `ledger-db` and crashes before sending it to `limits-db`.' },
      { id: 'in-doubt', text: '`ledger-db` commits and releases its locks, while `limits-db` remains prepared, holding its locks and unable to decide.' },
      { id: 'recover', text: 'The coordinator restarts, reads the decision from its log and sends COMMIT to `limits-db`, which commits.' },
    ],
    order: ['prepare', 'vote', 'decide', 'partial', 'in-doubt', 'recover'],
    explanation:
      'Two-phase commit has two points of no return, and the order of the steps follows from them.\n\n1. **PREPARE.** The coordinator asks whether each participant can commit.\n2. **Vote.** A participant that votes YES gives up its right to abort. It must first make the transaction\'s changes and its prepared state durable, because it has to be able to commit even after a crash. It keeps every lock.\n3. **Decide.** The coordinator writes the decision to stable storage **before** telling anyone. This write is the commit point of the whole transaction.\n4. **Partial delivery.** The crash happens after one COMMIT has been sent.\n5. **In doubt.** `limits-db` has voted YES and heard nothing. It cannot abort: the decision may have been COMMIT, and here `ledger-db` has already committed. It cannot commit: the decision may have been ABORT. It can only wait, with its locks held, so every transaction that needs those rows waits or times out as well.\n6. **Recovery.** The decision survives in the coordinator\'s log and is delivered.\n\nThis is the **blocking** property of two-phase commit: between a participant\'s YES vote and the arrival of the decision, a coordinator failure leaves the participant stuck for as long as the coordinator is down. A participant-side timeout cannot resolve it safely. Asking other participants helps only when one of them already knows the outcome.\n\nHad the coordinator crashed *before* step 3, there would be no decision in its log. On recovery it would abort, but the prepared participants would have been blocked in the same way until then.',
    productionImplications:
      'In-doubt transactions are an operational problem, not a theoretical one. They hold row locks, and in PostgreSQL a prepared transaction also holds back vacuum and consumes a slot of `max_prepared_transactions` until someone resolves it. The coordinator\'s log is a single point of failure: lose it and the outcome of in-doubt transactions is unknown, and an operator who resolves them by hand (a heuristic commit or rollback) can break atomicity. This is why XA across heterogeneous systems is avoided in high-availability designs, why distributed databases replicate the coordinator\'s and participants\' state with consensus, and why cross-service workflows use sagas with an outbox instead.',
    misconceptions: [
      {
        claim: 'A prepared participant can abort safely if it does not hear from the coordinator within a timeout.',
        correction: 'After voting YES it has promised to commit if told to. Another participant may already have committed, so a unilateral abort can break atomicity.',
      },
      {
        claim: 'Two-phase commit only costs latency; it does not affect availability.',
        correction: 'Every participant and the coordinator must be reachable to complete, and a coordinator failure leaves locks held on all prepared participants.',
      },
      {
        claim: 'The transaction is committed when all participants have voted YES.',
        correction: 'It is committed when the coordinator has durably recorded the commit decision. Until then recovery leads to an abort.',
      },
    ],
    modelAnswer:
      'The coordinator sends prepare. Each participant makes its changes and its prepared state durable, keeps its locks and votes yes; from that point it cannot abort on its own. The coordinator then forces the commit decision to its log, which is the real commit point, and only afterwards sends commit. Here it reaches the ledger database and crashes. The ledger commits. The limits database is in doubt: it voted yes, so it can neither abort nor commit until it learns the decision, and it holds its locks the whole time. When the coordinator restarts it reads the decision from its log and finishes. That blocking window, and the dependence on the coordinator\'s log, is why I avoid XA across services and use a saga with an outbox, or a database that replicates the coordinator with consensus.',
    followUps: [
      {
        prompt: 'While the coordinator is down, `limits-db` contacts `ledger-db` directly. When does that resolve the doubt, and when does it not?',
        difficulty: 'advanced',
        keyPoints: [
          'If any participant has already committed or aborted, the outcome is known and the others can follow it',
          'A participant that has not yet voted can still abort, and then all can abort',
          'If every reachable participant is prepared and in doubt, none of them knows the decision and all stay blocked',
          'This cooperative termination reduces blocking but cannot eliminate it',
        ],
      },
      {
        prompt: 'Distributed SQL databases still run two-phase commit across shards. How do they avoid the blocking coordinator?',
        difficulty: 'expert',
        keyPoints: [
          'Each participant is a consensus group (Paxos or Raft), so its prepared state survives node failures',
          'The coordinator\'s decision is also stored in a replicated group, so a coordinator crash becomes a leader election',
          'Any node can then learn the decision from the replicated transaction record and resolve in-doubt participants',
          'Locks are still held between prepare and commit, and each phase costs consensus round trips, so latency rises',
        ],
      },
    ],
    prerequisites: ['Local ACID transactions', 'Write-ahead logging', 'Locks'],
    versions: [],
    references: [
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 9, Atomic Commit and Two-Phase Commit' },
      { title: 'PostgreSQL documentation: PREPARE TRANSACTION', url: 'https://www.postgresql.org/docs/current/sql-prepare-transaction.html', kind: 'official' },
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
      { id: 'local-tx', text: 'The order service opens a database transaction and inserts the order row together with an `outbox` row that holds the event and a unique event id.' },
      { id: 'commit', text: 'The order service commits the transaction.' },
      { id: 'relay-read', text: 'The relay finds the new outbox row, by polling the table or by reading the database change log.' },
      { id: 'publish', text: 'The relay publishes the event to the broker.' },
      { id: 'consume', text: 'The billing service receives the event and, in one transaction of its own database, inserts the event id into its `inbox` table and creates the invoice.' },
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
        correction: 'It guarantees that every committed event is published at least once. A relay crash after publishing causes a repeat, so consumers must deduplicate.',
      },
      {
        claim: 'The consumer should acknowledge as soon as it receives a message, to avoid redelivery.',
        correction: 'Acknowledging before the effect is committed turns a crash into a lost message. Acknowledge after the commit and make the effect idempotent.',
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
        prompt: 'Events for the same order must be processed in order. Where can ordering be lost in this pipeline, and how do you keep it?',
        difficulty: 'advanced',
        keyPoints: [
          'Several relay instances or parallel publishing can reorder; publish per aggregate sequentially',
          'Use the aggregate id as the partition or routing key so one consumer sees one order\'s events in sequence',
          'Retries and dead-letter handling on the consumer can let a later event overtake an earlier one',
          'A version number in the event lets the consumer detect gaps and stale events',
        ],
      },
    ],
    prerequisites: ['Local database transactions', 'Message brokers and acknowledgements'],
    versions: [],
    references: [
      { title: 'Microservices.io: Pattern: Transactional outbox', url: 'https://microservices.io/patterns/data/transactional-outbox.html', kind: 'article' },
      { title: 'Microservices.io: Pattern: Idempotent Consumer', url: 'https://microservices.io/patterns/communication-style/idempotent-consumer.html', kind: 'article' },
      {
        title: 'Debezium documentation: Outbox Event Router',
        url: 'https://debezium.io/documentation/reference/stable/transformations/outbox-event-router.html',
        kind: 'official',
      },
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 11, Keeping Systems in Sync; Idempotence' },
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
        text: 'Run the handler in one database transaction that first inserts the event id, returning early if the id is already present, and then credits the ledger.',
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
        text: 'Acknowledge the message before calling the handler, so that a crash can no longer cause a redelivery.',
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
        correction: 'Only if the check and the effect are atomic. A separate read followed by a write is a race, and separate commits leave a crash window.',
      },
      {
        claim: 'Exactly-once semantics in the broker removes the need for idempotent consumers.',
        correction:
          'Broker transactions cover reads and writes within the broker. A side effect in a database or an external API is outside that transaction and must be idempotent on its own.',
      },
      {
        claim: 'A Redis `SET NX` on the message id is an equivalent deduplication mechanism.',
        correction: 'It deduplicates, but separately from the effect: a crash between claim and effect loses the message, and an expired or evicted key lets a late duplicate through.',
      },
    ],
    modelAnswer:
      'There are two bugs. The credit and the processed marker are committed separately, so a crash between them leaves a credit without a marker and the redelivery credits again. And the exists check followed by the write is check-then-act, so two instances can both pass the check. I fix both by doing everything in one database transaction: insert the event id under the primary key first, and if it was already there, stop; otherwise apply the credit and commit. A crash rolls both back, and a concurrent duplicate blocks on the key and then sees it. Then I acknowledge. That is exactly-once in the only sense that exists: at-least-once delivery with an idempotent effect. Producer idempotence or broker transactions do not help here, because the side effect lives in my database.',
    followUps: [
      {
        prompt: 'The effect is not a local database write but a call to an external payout API. How does the design change?',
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
      { title: 'Microservices.io: Pattern: Idempotent Consumer', url: 'https://microservices.io/patterns/communication-style/idempotent-consumer.html', kind: 'article' },
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 11, Fault Tolerance: Idempotence; Chapter 12, Exactly-once execution of an operation' },
      {
        title: 'AWS Builders\' Library: Making retries safe with idempotent APIs',
        url: 'https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/',
        kind: 'article',
      },
    ],
    hints: ['What state is left behind if the process dies between the two commits?', 'What can two instances both observe before either has written anything?'],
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
      { id: 'saga-model', text: 'Models the flow as a saga: a sequence of local transactions with explicit persisted states and a defined end state for every path', weight: 3, level: 'must' },
      { id: 'compensations', text: 'Defines a compensating action per step (release the hold, void or refund the charge) and explains that compensation is a new business action, not a rollback', weight: 3, level: 'must' },
      { id: 'no-dual-write', text: 'Makes each state change and its outgoing message atomic with an outbox, and accepts at-least-once delivery', weight: 3, level: 'must' },
      { id: 'idempotent', text: 'Makes every step and every compensation idempotent, including an idempotency key towards the card processor', weight: 3, level: 'must' },
      { id: 'style', text: 'Compares orchestration with choreography and justifies a choice for this flow', weight: 2, level: 'senior' },
      { id: 'unknown-outcome', text: 'Handles unknown outcomes: a timed-out charge is neither success nor failure and is resolved by query or by retry with the same key', weight: 2, level: 'senior' },
      { id: 'isolation', text: 'Recognises that a saga has no isolation and applies countermeasures: pending states, expiring holds, conditional updates', weight: 2, level: 'senior' },
      { id: 'step-order', text: 'Orders steps to make compensation cheap: reversible steps first, authorise before capture, the point of no return as late as possible, only retryable steps after it', weight: 2, level: 'staff' },
      { id: 'stuck', text: 'Covers failure of compensations and stuck sagas: retries until success, timeouts, alerting, a manual resolution path', weight: 2, level: 'staff' },
      { id: 'operate', text: 'Plans operability: visible saga state, compensation-rate metrics, reconciliation against the processor\'s records', weight: 2, level: 'staff' },
      { id: 'claim', text: 'States the guarantee precisely: atomic in the eventual sense (all steps done or all compensated), not isolated, and intermediate states are visible', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Proposes two-phase commit including the external card processor',
      'Retries the charge without an idempotency key',
      'Describes compensation as rolling back the other service\'s database',
      'Says exactly-once delivery from the broker solves the problem',
      'Treats a timeout from the payment call as a failed payment',
      'Has no answer for a compensation that fails',
    ],
    explanation:
      'The current design fails because one request performs three independent commits and has no memory. If the process dies after the charge, nothing knows that a booking is half done.\n\n**Model it as a saga.** A saga is a sequence of local transactions. Each service commits its own step; if a later step fails, earlier steps are undone by *compensating* transactions. The saga\'s state is persisted, so a crash resumes instead of forgetting.\n\nA sound sequence, ordered so that undoing is cheap:\n\n1. Booking creates the booking as `PENDING`.\n2. Inventory holds the seat with an expiry. Compensation: release the hold.\n3. Payments **authorises** the card (reserves funds). Compensation: void the authorisation.\n4. Booking marks the booking `CONFIRMED`. This is the point of no return.\n5. Payments **captures** the authorised amount, and Inventory turns the hold into a sale. These steps cannot be compensated cheaply, so they come after the point of no return and are retried until they succeed.\n\n**Orchestration or choreography.** In choreography each service reacts to the others\' events; there is no central definition of the flow. It suits two or three independent reactions. Here there are compensations, timeouts and money, so an orchestrator in Booking that holds a state machine per booking is easier to reason about, test and observe. The cost is that the orchestrator knows about every participant.\n\n**Reliability rules.**\n- *No dual writes.* Each state transition and its outgoing command or event are written in one local transaction (outbox) and delivered at least once.\n- *Idempotent steps.* Every command carries the saga id and step. Participants deduplicate, and Payments passes an idempotency key to the processor.\n- *Unknown outcomes.* A timeout from the processor means "unknown". Resolve it by querying, or by retrying with the same key, before choosing between continuing and compensating.\n- *Compensations must succeed eventually.* Retry them with backoff; after a limit, alert and route to a manual queue.\n\n**What "consistent" means.** A saga gives atomicity in the eventual sense: every booking ends either confirmed with one charge, or cancelled with no charge and no hold. It gives **no isolation**: others can see a pending booking or a held seat. Countermeasures are semantic locks (the `PENDING` state, the expiring hold) and conditional updates inside each service.',
    productionImplications:
      'A saga exchanges a visible failure (an error to the user) for an invisible one (a workflow stuck halfway), so it has to be observable: a table or workflow engine showing each saga\'s state and age, alerts on sagas older than their deadline, and a count of compensations by cause. Reconcile against the processor\'s settlement files daily, because they are the independent record of what was really charged. Decide timeouts deliberately: the seat hold must outlive the payment step, or a slow payment confirms a booking whose seat has been released. And rehearse the manual path, since some compensations (a refund refused by the processor) end with a person.',
    misconceptions: [
      {
        claim: 'A compensating transaction restores the previous state, like a rollback.',
        correction:
          'It is a new forward action that semantically undoes an earlier one: a refund is not the absence of a charge. The customer may see both, fees may apply, and some actions (an email sent) cannot be undone at all.',
      },
      {
        claim: 'A saga provides the same guarantees as a distributed transaction, only asynchronously.',
        correction: 'It provides eventual atomicity without isolation. Intermediate states are visible to other requests and have to be designed for.',
      },
      {
        claim: 'Choreography is more decoupled and therefore the better default.',
        correction:
          'It removes the central coordinator but spreads the workflow over every participant. With compensations and timeouts the flow becomes hard to see, change and debug.',
      },
    ],
    modelAnswer:
      'The root problem is three commits in one request with no record of progress, so a failure in the middle is forgotten. I would make it a saga with persisted state, orchestrated by the Booking service, because with money, compensations and timeouts I want one place that defines the flow and shows where each booking is.\n\nThe steps are ordered so that undoing is cheap. Create the booking as pending. Hold the seat with an expiry; the compensation is releasing it. Authorise the card without capturing; the compensation is voiding it. Then confirm the booking, which is the point of no return, and after that capture the payment and convert the hold, which are only ever retried, never compensated.\n\nFor reliability, every state change and the command it triggers are written in one local transaction through an outbox, so there are no dual writes. Delivery is at least once, so every step is idempotent, keyed by saga id and step, and Payments passes an idempotency key to the processor. A timeout from the processor is an unknown outcome: I query or retry with the same key before deciding. Compensations are retried until they succeed, and after a limit they go to a manual queue with an alert.\n\nWhat I promise is eventual atomicity: every booking ends confirmed and charged once, or cancelled with nothing held and nothing charged. I do not promise isolation. People can see a pending booking or a held seat, and I handle that with the pending state, expiring holds and conditional updates. And I reconcile daily against the processor\'s records.',
    followUps: [
      {
        prompt: 'The authorisation request to the card processor times out. How does the orchestrator decide what to do next?',
        difficulty: 'advanced',
        keyPoints: [
          'A timeout is an unknown outcome: the processor may or may not have authorised',
          'Retry with the same idempotency key, which returns the original result if the first request arrived',
          'Or query the processor by the key or reference before deciding',
          'Only after a definite answer continue or compensate; if still unknown at the saga deadline, void by key (itself idempotent) and cancel',
          'Persist the "authorisation pending" state so a restart continues the same resolution',
        ],
        modelAnswer:
          'I treat the timeout as unknown, not as a failure. The orchestrator stays in an authorisation-pending state, which is persisted, and retries the request with the same idempotency key. If the first request did reach the processor, the retry returns the original result instead of authorising again. If the processor offers a lookup by reference I can use that as well. Once I have a definite yes or no I continue or compensate. If I still have no answer when the saga deadline arrives, I send a void with the same reference, which is safe whether or not the authorisation exists, and cancel the booking. What I never do is assume it failed and release the seat while a charge may be sitting on the customer\'s card.',
      },
      {
        prompt: 'The refund compensation fails because the processor is unavailable for an hour. What happens to that saga?',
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
        prompt: 'Two customers try to book the last seat at the same moment. A saga has no isolation. What prevents a double booking, and what can still go wrong with the hold?',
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
    prerequisites: ['Local ACID transactions', 'Transactional outbox', 'Idempotency keys', 'Two-phase commit and why it is avoided across services'],
    versions: [],
    references: [
      { title: 'Sagas (Garcia-Molina, Salem)', kind: 'paper', locator: 'Proceedings of ACM SIGMOD 1987' },
      { title: 'Microservices.io: Pattern: Saga', url: 'https://microservices.io/patterns/data/saga.html', kind: 'article' },
      { title: 'Microservices Patterns (Richardson)', kind: 'book', locator: 'Chapter 4, Managing transactions with sagas' },
      {
        title: 'AWS Builders\' Library: Making retries safe with idempotent APIs',
        url: 'https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/',
        kind: 'article',
      },
    ],
    estimatedSeconds: 900,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
])
