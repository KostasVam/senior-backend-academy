import { defineDesign } from '@/content/define'

export default defineDesign({
  id: 'design-order-management',
  title: 'Order management system',
  summary:
    'Run the lifecycle of a retail order across payment, inventory and shipping without a distributed transaction, and keep it correct when steps fail, repeat or race.',
  difficulty: 'advanced',
  tags: ['saga', 'outbox', 'state-machine', 'orchestration', 'cqrs', 'idempotency'],
  relatedModules: ['distributed-systems', 'kafka', 'databases', 'architecture-ddd'],
  estimatedMinutes: 75,

  sections: {
    problem: {
      brief:
        'An online retailer sells physical goods from several warehouses. Today one application and one database handle everything; the company is splitting payment, inventory and shipping into separate services, each with its own data.\n\nDesign the order management system: it accepts an order, gets it paid, allocates stock, hands it to fulfilment, and handles cancellation and returns. An order may ship in several parcels, and a customer may try to cancel while the warehouse is already working on it.',
      prompts: [],
      reference:
        'The throughput of this system is modest. The difficulty is correctness over time: one business operation spans three services and an external payment provider, takes anywhere from seconds to weeks, and has no transaction around it. The decisions that matter are who owns the order state, how the steps are coordinated and undone, how state changes and messages stay in agreement, and what happens when two actors race for the same order.',
      rubric: [],
    },
    functional: {
      brief: 'List the functional requirements you would confirm before designing, and say what you are leaving out.',
      prompts: [
        'Which operations change an order, and who may trigger each?',
        'What can happen to part of an order rather than all of it?',
        'What do customers need to see, and how fresh must it be?',
      ],
      reference:
        "- **Place** an order from a priced cart: validate, persist, start payment and stock allocation.\n- **Pay**: authorise when the order is placed, capture when goods ship (the usual model for physical goods).\n- **Allocate stock**: reserve per line, possibly from several warehouses, possibly only in part.\n- **Ship**: one order can produce several shipments; each updates line quantities and triggers a capture.\n- **Cancel**: by the customer or by the system (payment declined, no stock, timeout), for the whole order or the unshipped remainder.\n- **Return and refund**: per line and quantity, after delivery.\n- **Read**: order detail and a customer's order history; support staff see the full transition history.\n- Every transition is recorded with actor, time and reason.\n\nOut of scope unless asked: catalog and pricing, the cart, warehouse picking logic, carrier integration details, tax calculation, fraud scoring.",
      rubric: [
        {
          id: 'lifecycle',
          text: 'Covers the whole lifecycle including cancel and return, not only the happy path',
          weight: 2,
          level: 'must',
        },
        {
          id: 'partial',
          text: 'Identifies partial allocation, split shipments and partial cancellation or return',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'actors',
          text: 'Names who triggers each operation (customer, system, warehouse, support)',
          weight: 1,
          level: 'senior',
        },
        { id: 'scope', text: 'States what is out of scope', weight: 1, level: 'must' },
      ],
    },
    nonFunctional: {
      brief: 'State the non-functional requirements, with numbers where you can, and rank them.',
      prompts: [
        'Which guarantees are absolute, and which can be relaxed?',
        'What latency and availability does order placement need?',
        'How stale may the order history be?',
      ],
      reference:
        '- **No lost orders:** once the customer has an order id, the order survives any single failure.\n- **No double charge and no double shipment**, even when requests and messages are repeated.\n- **Bounded oversell:** stock is not promised twice within a warehouse; if the business accepts a small oversell for speed, that is a stated decision.\n- **Availability:** placing an order about 99.95%. It must stay possible while shipping, notification or the read side are degraded.\n- **Latency:** acknowledgement of placement within about 500 ms at p99; confirmation (paid and allocated) within seconds, shown as a pending state until then.\n- **Freshness:** order history may lag by a few seconds; the page shown right after placing an order may not.\n- **Auditability:** a complete, immutable history of transitions.\n- **Evolvability:** new steps (fraud check, gift wrapping) can be added without rewriting every participant.',
      rubric: [
        {
          id: 'invariants',
          text: 'States the money and stock invariants explicitly (no double charge, no double allocation)',
          weight: 3,
          level: 'must',
        },
        { id: 'durability', text: 'Requires that an acknowledged order is never lost', weight: 2, level: 'must' },
        {
          id: 'degraded',
          text: 'Says which parts may be degraded without blocking order placement',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'freshness',
          text: 'Separates read freshness for the confirmation page from the history list',
          weight: 1,
          level: 'senior',
        },
      ],
    },
    workload: {
      brief:
        'Assume: 1,728,000 orders on an average day, a 10x peak during sales, about 15 status reads for every order placed, and 12 events over the life of an order. Payment, warehouse and carrier callbacks arrive asynchronously and are sometimes repeated or out of order.',
      prompts: [
        'What dominates: throughput, data volume or coordination?',
        'How long does one order stay "in flight", and what does that imply?',
      ],
      reference:
        'Writes are modest (hundreds of orders per second at peak) and reads outnumber them, mostly by order id or by customer. What characterises the workload is **long-lived, multi-step workflows**: an order is in flight for days, during which deployments happen, schemas change and participants fail. Inputs are bursty and unreliable in order: a carrier event can precede the warehouse event it logically follows, and a payment webhook can arrive twice. Load is skewed toward a few products during sales, which stresses inventory rows far more than order rows.',
      rubric: [
        {
          id: 'coordination',
          text: 'Recognises coordination and correctness, not raw throughput, as the hard part',
          weight: 2,
          level: 'must',
        },
        {
          id: 'long-lived',
          text: 'Notes that workflows outlive deployments and must tolerate version changes',
          weight: 2,
          level: 'senior',
        },
        { id: 'unordered', text: 'Expects duplicated and out-of-order callbacks', weight: 2, level: 'senior' },
      ],
    },
    capacity: {
      brief: 'Estimate the load on the order store and the event backbone. Work through the steps below.',
      prompts: ['What do these numbers say about where engineering effort should go?'],
      reference:
        'Two hundred orders per second and a thousand events per second are well within what one relational primary and a small Kafka cluster handle. A few terabytes per year argues for time-based table partitioning and archival, not for sharding on day one. The numbers say: do not spend the design on throughput. Spend it on atomicity between state and events, idempotency, and recovery of stuck workflows.',
      rubric: [
        {
          id: 'method',
          text: 'Derived peak rates from daily volume and a stated peak factor',
          weight: 2,
          level: 'must',
        },
        {
          id: 'conclusion',
          text: 'Concluded that a single primary suffices and that correctness, not scale, drives the design',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    api: {
      brief:
        'Define the external API for placing, reading, cancelling and returning, and the message contracts between the order service and the other services.',
      prompts: [
        'How does a client retry order placement safely?',
        'What does cancellation return when the outcome is not yet known?',
        'What do commands and replies between services carry?',
      ],
      reference:
        '**External**\n\n```\nPOST /orders                       Idempotency-Key: 7f3c...\n  { cartId, lines: [{sku, qty}], shippingAddress, paymentToken }\n  -> 201 { orderId, status: "PENDING" }\n\nGET  /orders/{orderId}\nGET  /customers/{customerId}/orders?cursor=...\n\nPOST /orders/{orderId}/cancellation   { lines?: [...], reason }\n  -> 202 { status: "CANCEL_REQUESTED" }   | 409 if already shipped\n\nPOST /orders/{orderId}/returns        { lines: [{lineId, qty, reason}] }\n```\n\nThe idempotency key is stored with the order under a unique constraint per customer, with a request hash: same key and body returns the original order, same key with a different body is rejected with `422`. Prices are recomputed on the server. Placement answers before payment and stock are settled; the client reads the status or receives a push.\n\nCancellation is a **request**, answered with `202`, because the order service cannot know on its own whether the parcel has left.\n\n**Between services** (messages keyed by `orderId`):\n\n```\nReserveStock      { messageId, orderId, lines }      -> StockReserved | StockPartiallyReserved | StockRejected\nAuthorisePayment  { messageId, orderId, amount }     -> PaymentAuthorised | PaymentDeclined\nCapturePayment    { messageId, orderId, shipmentId, amount }\nReleaseStock, VoidAuthorisation, RefundPayment       (compensations)\n```\n\nEvery message has a stable `messageId` and every reply names the command it answers.',
      rubric: [
        {
          id: 'idempotency-key',
          text: 'Makes order placement idempotent with a client-supplied key enforced by a unique constraint',
          weight: 3,
          level: 'must',
        },
        {
          id: 'async-ack',
          text: 'Acknowledges placement before downstream steps finish and exposes a pending status',
          weight: 2,
          level: 'must',
        },
        {
          id: 'cancel-request',
          text: 'Models cancellation as a request whose outcome may be a refusal',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'message-ids',
          text: 'Gives commands and replies stable identifiers and correlation',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    dataModel: {
      brief:
        'Define the order aggregate, its state machine and the tables that support coordination. Say who is allowed to change the order status.',
      prompts: [
        'Which states exist, and which transitions are legal?',
        'Who owns each transition?',
        'How are partial shipment, partial cancellation and returns represented?',
        'How do concurrent changes to one order stay safe?',
      ],
      reference:
        '**Tables in the order service**\n\n- `orders(id, customer_id, status, version, currency, total_minor, idempotency_key, request_hash, created_at)` with `UNIQUE (customer_id, idempotency_key)`\n- `order_lines(id, order_id, sku, qty_ordered, qty_reserved, qty_shipped, qty_cancelled, qty_returned, unit_price_minor)`\n- `order_transitions(order_id, seq, from_status, to_status, actor, reason, at)`: append-only\n- `saga(order_id, step, awaiting, deadline_at, attempts)`\n- `outbox(id, aggregate_id, type, payload, created_at)` and `inbox(message_id PRIMARY KEY)`\n\n**State machine**\n\n`PENDING` → `CONFIRMED` → `IN_FULFILMENT` → `PARTIALLY_SHIPPED` → `SHIPPED` → `DELIVERED`, with `CANCEL_REQUESTED` → `CANCELLED`, `REJECTED` (declined or no stock), and `RETURN_REQUESTED` → `RETURNED`.\n\n**Ownership:** the order service is the only writer of `orders.status`. Payment, inventory and shipping own their own state (authorisation, reservation, shipment) and report facts; the order service decides what those facts mean for the order. The shipping service alone decides whether a parcel can still be stopped.\n\n**Partial fulfilment** lives on the lines: quantities, not a status per order. The order status is a roll-up of line quantities, and each shipment row drives one capture for the shipped amount.\n\n**Concurrency:** every transition is a conditional update, `UPDATE orders SET status = ?, version = version + 1 WHERE id = ? AND version = ?`, checked against a transition table. A repeated message finds the transition already applied and becomes a no-op; an illegal one is rejected and recorded.\n\nMoney is stored as integer minor units with a currency.',
      rubric: [
        {
          id: 'states',
          text: 'Defines explicit states and legal transitions, including pending and cancel-requested',
          weight: 2,
          level: 'must',
        },
        {
          id: 'single-writer',
          text: 'Makes one service the only writer of order status; others report facts',
          weight: 3,
          level: 'must',
        },
        {
          id: 'line-level',
          text: 'Represents partial shipment, cancellation and return with line-level quantities',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'optimistic',
          text: 'Guards transitions with a version or state condition so races resolve deterministically',
          weight: 2,
          level: 'senior',
        },
        { id: 'history', text: 'Keeps an append-only transition history', weight: 1, level: 'senior' },
      ],
    },
    architecture: {
      brief:
        'Draw the architecture in the editor: the services, who stores what, how steps across services are coordinated, how events leave the order service reliably, and where customers read from.',
      prompts: [
        'Who coordinates the steps: a central component or the participants themselves?',
        'How do you make "state changed" and "message sent" agree?',
        'Where does the order history come from?',
      ],
      reference:
        'The order service contains the state machine and an **orchestrator**: for each order it persists which step it is waiting for and sends the next command when a reply arrives. The sequence is reserve stock, authorise payment, confirm, release to fulfilment, then capture per shipment. Compensations run in reverse: void the authorisation, release the stock.\n\nEvery state change and the messages it causes are written in **one local transaction**: the order rows plus rows in an `outbox` table. A relay (change data capture on the outbox table, or a polling publisher) moves outbox rows to Kafka. Delivery is therefore at-least-once, and every consumer deduplicates on `messageId`.\n\nParticipants consume commands, act in their own database and reply the same way. Only the payment service talks to the payment provider.\n\nA **projector** consumes order events and maintains a denormalised order history per customer, served by a query service. The order detail page shown right after placement reads from the order service itself, so it does not depend on projection lag.\n\nOrchestration was chosen because the flow has branches, timeouts and compensations that are easier to reason about, test and observe in one place. Choreography is a sound alternative for short, stable flows; see the variants.',
      rubric: [
        {
          id: 'coordination-choice',
          text: 'Chooses orchestration or choreography deliberately and gives the reason',
          weight: 3,
          level: 'must',
        },
        {
          id: 'outbox',
          text: 'Writes state and outgoing messages atomically (outbox or equivalent), not as two separate writes',
          weight: 3,
          level: 'must',
        },
        {
          id: 'compensation',
          text: 'Defines a compensation for each step that can be undone',
          weight: 2,
          level: 'must',
        },
        {
          id: 'read-model',
          text: 'Serves history from a read model and handles read-your-writes for a new order',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'step-order',
          text: 'Justifies the order of saga steps (cheap and reversible first, irreversible last)',
          weight: 2,
          level: 'staff',
        },
      ],
    },
    technology: {
      brief:
        'Choose concrete technologies for the order store, the messaging backbone, the outbox relay and the read model. Justify each against an alternative.',
      prompts: [
        'Why this database for orders?',
        'Log-based broker or queue-based broker for the saga, and why?',
        'How does the outbox reach the broker?',
      ],
      reference:
        '- **PostgreSQL** for orders: the aggregate needs multi-row transactions, unique constraints and conditional updates. Volume does not call for anything else.\n- **Kafka** for commands, replies and events: per-key ordering with `orderId` as the key, consumer groups for scaling, and retention that lets a new read model be built by replay. **RabbitMQ** is a reasonable alternative for the command and reply part, with simpler per-message acknowledgement and dead-lettering but no replay.\n- **Outbox relay:** change data capture with Debezium reading the write-ahead log gives low latency and preserves commit order. A **polling publisher** using `SELECT ... FOR UPDATE SKIP LOCKED` is simpler to operate and adequate at this rate; it needs care to keep per-order ordering when several pollers run.\n- **Read model:** a document store or search index keyed by customer when the history joins data from several services. A **read replica** of the orders database is enough while the history needs only order data.\n- **Orchestrator:** a persisted state machine in the order service. A durable workflow engine (Temporal, Camunda) replaces hand-written timers and retries at the cost of a new critical platform.\n\nKafka transactions give exactly-once processing only between Kafka topics. They do not cover a database write or a call to a payment provider, which is why consumers are made idempotent instead.',
      rubric: [
        {
          id: 'db-justified',
          text: 'Justifies a transactional store by the invariants it must enforce',
          weight: 2,
          level: 'must',
        },
        {
          id: 'broker-tradeoff',
          text: 'Compares a log-based and a queue-based broker for this use',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'relay',
          text: 'Explains how the outbox is relayed and the trade-off between CDC and polling',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'eos-limits',
          text: 'Knows that broker-level exactly-once does not extend to external side effects',
          weight: 2,
          level: 'staff',
        },
      ],
    },
    scaling: {
      brief: "Explain how the design scales from today's load to ten times that, and what breaks first.",
      prompts: [
        'What is the first bottleneck during a sale?',
        'When would you partition or shard the order store, and by what?',
      ],
      reference:
        "The order service is stateless and scales out; the orchestrator scales with it because saga state is in the database, and Kafka partitions keyed by `orderId` let several instances process different orders in parallel while each order stays ordered.\n\nThe first bottleneck in a sale is rarely the order store. It is **inventory row contention** on a few hot products, and the **payment provider's rate limit**. Both are outside the order service, which is why placement is acknowledged before they complete.\n\nFor the order store: partition tables by creation month so indexes on recent orders stay in memory and old partitions can be archived. Purge published outbox rows continuously. Sharding by `order_id` becomes relevant only at roughly an order of magnitude more load; it removes cheap queries by customer, which the read model then has to serve.\n\nThe saga timer scan uses an index on `deadline_at` restricted to unfinished sagas.",
      rubric: [
        {
          id: 'bottleneck',
          text: 'Identifies inventory contention or the payment provider as the first bottleneck, not the order database',
          weight: 2,
          level: 'must',
        },
        {
          id: 'partition-key',
          text: 'Uses the order id as the message key to keep per-order ordering while scaling consumers',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'data-growth',
          text: 'Plans for data growth with time partitioning and archival before sharding',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'shard-cost',
          text: 'States what sharding by order id costs (queries by customer) and how the read model covers it',
          weight: 1,
          level: 'staff',
        },
      ],
    },
    consistency: {
      brief:
        'State the consistency model. In particular, explain what the saga does and does not guarantee, and resolve the cancellation race.',
      prompts: [
        'What can another request observe while an order is half-processed?',
        'A customer cancels while the warehouse is packing: who wins, and how is that decided?',
        'A payment succeeds after the order was already cancelled for timeout: what now?',
      ],
      reference:
        "Each step is a local ACID transaction; across services the order is **eventually consistent**. A saga provides atomicity in the end (all steps or their compensations) but **no isolation**: intermediate states are visible. The design makes them explicit instead of hiding them:\n\n- `PENDING` and `CANCEL_REQUESTED` are **semantic locks**: they tell every reader and every handler that an operation is in progress.\n- Steps are classed as *compensatable* (reserve, authorise, release to fulfilment, which shipping can stop until dispatch), *pivot* (dispatch of a shipment with its capture: after it that shipment only goes forward) and *retriable* (capture retries, notify). After the pivot, undoing means new forward steps: a return and a refund.\n\n**Cancellation race.** The order service marks the order `CANCEL_REQUESTED` with a conditional update and asks the shipping service to stop. The shipping service decides atomically in its own database: either the shipment is cancelled or it is already dispatched. The order becomes `CANCELLED` (void authorisation, release stock) or returns to its shipped state and the customer is directed to a return. Neither service guesses the other's state.\n\n**Late success.** If `PaymentAuthorised` arrives for an order already `CANCELLED`, the transition table rejects it and the orchestrator issues a void. Late replies are expected inputs, not errors.\n\nThe order history is eventually consistent with a lag measured in seconds.",
      rubric: [
        {
          id: 'no-isolation',
          text: 'States that sagas lack isolation and names a countermeasure such as semantic locks',
          weight: 3,
          level: 'must',
        },
        {
          id: 'cancel-race',
          text: 'Resolves the cancel-versus-ship race with one authoritative decision point',
          weight: 3,
          level: 'must',
        },
        { id: 'pivot', text: 'Distinguishes compensatable, pivot and retriable steps', weight: 2, level: 'staff' },
        {
          id: 'late-reply',
          text: 'Handles replies that arrive after the saga moved on (void or refund)',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    failure: {
      brief:
        'Walk through the failure modes: of each participant, of the messaging path and of the orchestrator itself.',
      prompts: [
        'The payment call times out: was the customer charged?',
        'The order service crashes halfway through a saga: what resumes it?',
        'A message cannot be processed at all: what happens to the order?',
      ],
      reference:
        '- **Payment timeout:** the outcome is unknown. The payment service retries with the same idempotency key or queries the provider by that key before reporting; the saga never compensates on a guess.\n- **Participant down:** commands wait in the broker; the order stays `PENDING`. A per-step deadline in the saga table turns "no reply" into a decision: retry, then compensate and reject the order.\n- **Orchestrator crash:** saga state is in the database, so another instance continues from the last committed step. Replies redelivered after the crash are deduplicated through the inbox.\n- **Relay down:** outbox rows accumulate; events are late, not lost. Alert on the age of the oldest unpublished row.\n- **Duplicate messages:** absorbed by the inbox and by conditional transitions.\n- **Poison message:** after bounded retries it goes to a dead-letter topic and the order is flagged as stuck. Skipping silently would leave an order in flight forever.\n- **Compensation fails:** transient errors are retried with backoff; a permanent error or a passed deadline parks the step and alerts an operator; the saga stays open with the step recorded as owed. Compensations must be idempotent and must not be able to fail for business reasons.\n- **Stuck orders:** a sweeper finds orders too long in a transient state and raises them to operators, who have tooling to retry or force a compensation.',
      rubric: [
        {
          id: 'unknown-outcome',
          text: 'Treats a payment timeout as an unknown outcome and resolves it by idempotent retry or query',
          weight: 3,
          level: 'must',
        },
        {
          id: 'resume',
          text: 'Persists saga progress so a crash resumes instead of restarting',
          weight: 2,
          level: 'must',
        },
        {
          id: 'deadlines',
          text: 'Uses per-step deadlines so a silent participant leads to a decision',
          weight: 2,
          level: 'senior',
        },
        { id: 'stuck', text: 'Detects and surfaces stuck orders, with operator tooling', weight: 2, level: 'senior' },
        {
          id: 'compensation-retry',
          text: 'Requires compensations to be idempotent and retried until done',
          weight: 1,
          level: 'staff',
        },
      ],
    },
    security: {
      brief: 'Consider how orders, payments and administrative actions can be abused.',
      prompts: [
        "How could one customer read or change another customer's order?",
        'Which data must never enter the order service or its events?',
        'Which internal actions need extra control?',
      ],
      reference:
        "- **Object-level authorisation:** every read and write checks that the order belongs to the caller. Unguessable order ids are not access control.\n- **Server-side prices and totals:** the client sends product and quantity; amounts come from the server.\n- **Card data** never reaches the order service: it holds a provider token, which keeps most of the system out of PCI DSS scope.\n- **Webhooks** from the payment provider and carriers are verified by signature and timestamp, then treated as hints to fetch or as idempotent facts.\n- **Events** carry the minimum personal data; addresses do not belong in a topic with long retention and many readers.\n- **Privileged actions** (manual refund, forced transition, address change after placement) require a role, are audited, and above a threshold need a second approver.\n- **Abuse of placement:** rate limits per account, and idempotency keys scoped to the customer so one client cannot replay another's key.\n- Service-to-service calls are authenticated; topics have per-service access control lists.",
      rubric: [
        {
          id: 'ownership-check',
          text: 'Enforces object-level authorisation on every order access',
          weight: 3,
          level: 'must',
        },
        {
          id: 'pci',
          text: 'Keeps card data out of the order service and events (tokens only)',
          weight: 2,
          level: 'must',
        },
        { id: 'webhooks', text: 'Verifies webhook authenticity and guards against replay', weight: 2, level: 'senior' },
        {
          id: 'privileged',
          text: 'Audits and restricts manual refunds and forced transitions',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    monitoring: {
      brief: 'Say what you would measure and alert on, technically and in business terms.',
      prompts: [
        'How do you notice orders that are stuck?',
        'Which signal tells you events are not flowing?',
        'How do you know money and goods agree?',
      ],
      reference:
        "- **Orders by state and age in state:** the key signal. Alert on orders in `PENDING` or `CANCEL_REQUESTED` beyond a few minutes.\n- **Saga metrics:** step latency, retries, compensation rate, deadline expiries per participant.\n- **Outbox lag:** age of the oldest unpublished row. **Consumer lag** in time, per consumer group, with the saga topics alerted more tightly than the projector.\n- **Dead-letter topic depth**, alerted at one.\n- **Payment:** authorisation success rate, provider latency, unknown outcomes awaiting resolution.\n- **Business checks:** captured amount equals shipped amount per order; authorisations older than their validity; a daily reconciliation against the provider's settlement report.\n- **Placement SLO:** success rate and p99 latency, with a trace id carried through commands and replies so one order can be followed across services.",
      rubric: [
        { id: 'age-in-state', text: 'Monitors the age of orders in transient states', weight: 3, level: 'must' },
        { id: 'pipeline-lag', text: 'Monitors outbox age and consumer lag in time units', weight: 2, level: 'senior' },
        {
          id: 'reconciliation',
          text: 'Reconciles money against goods and against the provider',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'tracing',
          text: 'Propagates a correlation or trace id through asynchronous hops',
          weight: 1,
          level: 'senior',
        },
      ],
    },
    cost: {
      brief: 'Discuss what this design costs to build and run, against a simpler and a more elaborate alternative.',
      prompts: [
        'When is one application with one database the better answer?',
        'What is the ongoing operational cost of the saga approach?',
      ],
      reference:
        'The saga, outbox, inbox and read model are the price of giving payment, inventory and shipping their own data. If one team owns all of it and load is moderate, a **modular monolith** with one database keeps order, reservation and payment record in a single ACID transaction and needs asynchronous handling only toward the payment provider. That is cheaper to build, test and operate, and should be the default until organisational or scaling pressure is real.\n\nOngoing costs of the distributed design: a Kafka cluster and a CDC connector to run, every consumer written to be idempotent, compensations tested as carefully as the forward path, and tooling for stuck orders. A workflow engine moves timer and retry code out of the service but adds a platform that every order depends on.\n\nThe read model is a second store to keep in step; a read replica is cheaper while the history is simple.',
      rubric: [
        {
          id: 'simpler',
          text: 'Names the single-database alternative and when it is sufficient',
          weight: 2,
          level: 'must',
        },
        {
          id: 'ops-cost',
          text: 'Accounts for the operational and testing cost of sagas, outbox and compensations',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'engine-tradeoff',
          text: 'Weighs a workflow engine against a hand-written orchestrator',
          weight: 1,
          level: 'staff',
        },
      ],
    },
  },

  capacity: {
    givens: [
      { label: 'Orders on an average day', value: '1,728,000' },
      { label: 'Peak-to-average ratio during a sale', value: '10' },
      { label: 'Events published per order within its first minute', value: '5' },
      { label: 'Events published per order over its whole life', value: '12' },
      { label: 'Average event size', value: '1 KB (1,000 bytes)' },
      { label: 'Kafka retention and replication', value: '7 days, replication factor 3' },
      { label: 'Stored size per order (header, lines, transition history)', value: '6 KB' },
    ],
    steps: [
      {
        id: 'peak-orders',
        prompt: 'How many orders per second must the order service accept at peak?',
        unit: 'orders/second',
        expected: 200,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked:
          '1,728,000 orders ÷ 86,400 seconds = 20 orders/second on average. 20 × 10 = **200 orders/second** at peak.',
      },
      {
        id: 'peak-events',
        prompt:
          "How many events per second does order placement generate at peak, counting only the events of an order's first minute?",
        unit: 'events/second',
        expected: 1000,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked:
          '200 orders/second × 5 events = **1,000 events/second**. Later events (shipment, delivery, return) are spread over days and add little to the peak.',
      },
      {
        id: 'kafka-storage',
        prompt: 'How much disk do the order events occupy in Kafka at average load, across all replicas?',
        unit: 'GB',
        expected: 435,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked:
          '1,728,000 orders × 12 events = 20,736,000 events/day × 1 KB = 20.736 GB/day. × 7 days = 145.152 GB. × 3 replicas = 435.456 GB ≈ **435 GB**.',
      },
      {
        id: 'order-storage',
        prompt: 'How much does the order store grow in one year at average load, before indexes and replicas?',
        unit: 'TB',
        expected: 3.8,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked:
          '1,728,000 × 365 = 630,720,000 orders/year × 6 KB = 3,784,320,000 KB = 3.78 TB ≈ **3.8 TB**. Large enough to need time partitioning and archival, small enough for one primary.',
      },
    ],
  },

  variants: [
    {
      id: 'orchestrated-saga',
      title: 'Orchestrated saga with transactional outbox',
      graph: {
        nodes: [
          { id: 'client', kind: 'client', label: 'Customers and support tools', pos: [0, 240] },
          { id: 'gw', kind: 'api-gateway', label: 'API gateway', instances: 3, pos: [220, 240] },
          {
            id: 'order-svc',
            kind: 'service',
            label: 'Order service (state machine + orchestrator)',
            instances: 4,
            pos: [440, 120],
          },
          { id: 'query-svc', kind: 'service', label: 'Order query service', instances: 3, pos: [440, 360] },
          { id: 'orders-db', kind: 'sql-db', label: 'Orders DB (orders, saga, outbox, inbox)', pos: [660, 120] },
          { id: 'orders-standby', kind: 'replica', label: 'Synchronous standby', pos: [660, 0] },
          {
            id: 'kafka',
            kind: 'kafka',
            label: 'Kafka (commands, replies, order events)',
            instances: 3,
            pos: [880, 120],
          },
          { id: 'payment-svc', kind: 'service', label: 'Payment service (own DB)', instances: 3, pos: [1100, 0] },
          { id: 'inventory-svc', kind: 'service', label: 'Inventory service (own DB)', instances: 3, pos: [1100, 120] },
          { id: 'shipping-svc', kind: 'service', label: 'Shipping service (own DB)', instances: 3, pos: [1100, 240] },
          { id: 'psp', kind: 'external', label: 'Payment provider', pos: [1320, 0] },
          { id: 'carrier', kind: 'external', label: 'Warehouse and carrier systems', pos: [1320, 240] },
          { id: 'projector', kind: 'worker', label: 'Order history projector', instances: 3, pos: [880, 360] },
          { id: 'history', kind: 'nosql-db', label: 'Order history read model', pos: [660, 360] },
          { id: 'mon', kind: 'monitoring', label: 'Metrics, traces, stuck-order alerts', pos: [440, 480] },
        ],
        edges: [
          { id: 'e1', from: 'client', to: 'gw', kind: 'sync', label: 'HTTPS' },
          { id: 'e2', from: 'gw', to: 'order-svc', kind: 'sync', label: 'place, cancel, return, order by id' },
          { id: 'e3', from: 'gw', to: 'query-svc', kind: 'sync', label: 'order history' },
          { id: 'e4', from: 'order-svc', to: 'orders-db', kind: 'sync', label: 'state + outbox in one transaction' },
          { id: 'e5', from: 'orders-db', to: 'orders-standby', kind: 'replication', label: 'sync' },
          { id: 'e6', from: 'orders-db', to: 'kafka', kind: 'cdc', label: 'outbox relay' },
          { id: 'e7', from: 'kafka', to: 'order-svc', kind: 'consume', label: 'replies' },
          { id: 'e8', from: 'kafka', to: 'payment-svc', kind: 'consume', label: 'commands in, replies out' },
          { id: 'e9', from: 'kafka', to: 'inventory-svc', kind: 'consume', label: 'commands in, replies out' },
          { id: 'e10', from: 'kafka', to: 'shipping-svc', kind: 'consume', label: 'commands in, replies out' },
          { id: 'e11', from: 'payment-svc', to: 'psp', kind: 'sync', label: 'authorise, capture, refund' },
          { id: 'e12', from: 'shipping-svc', to: 'carrier', kind: 'sync' },
          { id: 'e13', from: 'kafka', to: 'projector', kind: 'consume', label: 'order events' },
          { id: 'e14', from: 'projector', to: 'history', kind: 'sync', label: 'upsert by order id and version' },
          { id: 'e15', from: 'query-svc', to: 'history', kind: 'sync' },
          { id: 'e16', from: 'mon', to: 'order-svc', kind: 'observes' },
          { id: 'e17', from: 'mon', to: 'kafka', kind: 'observes' },
        ],
      },
      whenToPrefer:
        'The flow has several participants, branches, timeouts and compensations, and one team is accountable for the order outcome. Having the whole sequence in one place makes it testable and gives one answer to "where is this order stuck?".',
      tradeoffs:
        'The order service knows about every participant and becomes the place where all workflow changes land. Timers, retries and saga persistence are code you own. The read model adds a store and a lag that must be monitored.',
    },
    {
      id: 'choreographed-saga',
      title: "Choreographed saga: services react to each other's events",
      graph: {
        nodes: [
          { id: 'client', kind: 'client', label: 'Customers', pos: [0, 120] },
          { id: 'gw', kind: 'api-gateway', label: 'API gateway', instances: 3, pos: [220, 120] },
          {
            id: 'order-svc',
            kind: 'service',
            label: 'Order service (state machine only)',
            instances: 4,
            pos: [440, 120],
          },
          { id: 'orders-db', kind: 'sql-db', label: 'Orders DB (orders, outbox, inbox)', pos: [660, 120] },
          { id: 'orders-replica', kind: 'replica', label: 'Read replica (order history)', pos: [660, 0] },
          { id: 'kafka', kind: 'kafka', label: 'Kafka (domain events)', instances: 3, pos: [880, 120] },
          { id: 'inventory-svc', kind: 'service', label: 'Inventory service', instances: 3, pos: [1100, 0] },
          { id: 'payment-svc', kind: 'service', label: 'Payment service', instances: 3, pos: [1100, 120] },
          { id: 'shipping-svc', kind: 'service', label: 'Shipping service', instances: 3, pos: [1100, 240] },
          { id: 'psp', kind: 'external', label: 'Payment provider', pos: [1320, 120] },
        ],
        edges: [
          { id: 'e1', from: 'client', to: 'gw', kind: 'sync' },
          { id: 'e2', from: 'gw', to: 'order-svc', kind: 'sync' },
          { id: 'e3', from: 'order-svc', to: 'orders-db', kind: 'sync' },
          { id: 'e4', from: 'orders-db', to: 'orders-replica', kind: 'replication', label: 'async' },
          { id: 'e5', from: 'orders-db', to: 'kafka', kind: 'cdc', label: 'OrderCreated, OrderCancelled' },
          {
            id: 'e6',
            from: 'kafka',
            to: 'inventory-svc',
            kind: 'consume',
            label: 'on OrderCreated: reserve, emit StockReserved',
          },
          {
            id: 'e7',
            from: 'kafka',
            to: 'payment-svc',
            kind: 'consume',
            label: 'on StockReserved: authorise, emit PaymentAuthorised',
          },
          {
            id: 'e8',
            from: 'kafka',
            to: 'shipping-svc',
            kind: 'consume',
            label: 'on PaymentAuthorised: create shipment',
          },
          { id: 'e9', from: 'kafka', to: 'order-svc', kind: 'consume', label: 'all outcomes, to update status' },
          { id: 'e10', from: 'payment-svc', to: 'psp', kind: 'sync' },
        ],
      },
      whenToPrefer:
        'A short, stable flow with few participants, owned by teams that want to add reactions (loyalty points, analytics) without changing a central component. Each service depends only on event contracts.',
      tradeoffs:
        'No single place describes the workflow: the sequence is implied by who subscribes to what. Timeouts have no natural owner, compensations require every service to react to failure events of others, cyclic dependencies appear easily, and answering "why is this order stuck?" needs distributed tracing. Adding a step in the middle changes several services.',
    },
    {
      id: 'workflow-engine',
      title: 'Durable workflow engine drives the saga',
      graph: {
        nodes: [
          { id: 'client', kind: 'client', label: 'Customers', pos: [0, 120] },
          { id: 'gw', kind: 'api-gateway', label: 'API gateway', instances: 3, pos: [220, 120] },
          { id: 'order-svc', kind: 'service', label: 'Order service (state machine)', instances: 4, pos: [440, 120] },
          { id: 'orders-db', kind: 'sql-db', label: 'Orders DB', pos: [440, 0] },
          { id: 'engine', kind: 'service', label: 'Workflow engine cluster', instances: 3, pos: [660, 120] },
          { id: 'engine-db', kind: 'sql-db', label: 'Workflow history store', pos: [660, 0] },
          {
            id: 'wf-workers',
            kind: 'worker',
            label: 'Order workflow and activity workers',
            instances: 4,
            pos: [880, 120],
          },
          { id: 'inventory-svc', kind: 'service', label: 'Inventory service', instances: 3, pos: [1100, 0] },
          { id: 'payment-svc', kind: 'service', label: 'Payment service', instances: 3, pos: [1100, 120] },
          { id: 'shipping-svc', kind: 'service', label: 'Shipping service', instances: 3, pos: [1100, 240] },
          { id: 'psp', kind: 'external', label: 'Payment provider', pos: [1320, 120] },
          {
            id: 'kafka',
            kind: 'kafka',
            label: 'Kafka (order events for other consumers)',
            instances: 3,
            pos: [440, 240],
          },
        ],
        edges: [
          { id: 'e1', from: 'client', to: 'gw', kind: 'sync' },
          { id: 'e2', from: 'gw', to: 'order-svc', kind: 'sync' },
          { id: 'e3', from: 'order-svc', to: 'orders-db', kind: 'sync' },
          { id: 'e4', from: 'order-svc', to: 'engine', kind: 'sync', label: 'start workflow, signal cancel' },
          { id: 'e5', from: 'engine', to: 'engine-db', kind: 'sync', label: 'event history, timers' },
          { id: 'e6', from: 'wf-workers', to: 'engine', kind: 'sync', label: 'poll tasks' },
          { id: 'e7', from: 'wf-workers', to: 'inventory-svc', kind: 'sync', label: 'activity' },
          { id: 'e8', from: 'wf-workers', to: 'payment-svc', kind: 'sync', label: 'activity' },
          { id: 'e9', from: 'wf-workers', to: 'shipping-svc', kind: 'sync', label: 'activity' },
          { id: 'e10', from: 'payment-svc', to: 'psp', kind: 'sync' },
          { id: 'e11', from: 'order-svc', to: 'kafka', kind: 'async-publish', label: 'via outbox' },
        ],
      },
      whenToPrefer:
        'Many long-running workflows with timers, human steps and frequent changes, in an organisation willing to run or buy a workflow platform. The saga reads as ordinary code; retries, timeouts and a per-order execution history come from the engine.',
      tradeoffs:
        'Every order now depends on the engine and its store. Workflow code must be deterministic and versioned with care, because executions that started under old code are replayed against new code. Activities are still at-least-once, so participants must be idempotent exactly as before.',
    },
  ],

  checks: [
    {
      id: 'order-store',
      title: 'A service owns a durable order store',
      check: { t: 'edge', from: { kind: 'service' }, to: { kind: ['sql-db', 'nosql-db'] } },
      severity: 'required',
      rationale:
        'An acknowledged order must survive restarts, and its state machine needs conditional writes. That takes a database behind a service, not a cache or a topic alone.',
    },
    {
      id: 'client-path',
      title: 'Clients can reach a service',
      check: { t: 'path', from: { kind: 'client' }, to: { kind: 'service' } },
      severity: 'required',
      rationale:
        'Placing, cancelling and reading orders all start with a client request; a diagram without that path does not show how an order enters the system.',
    },
    {
      id: 'no-direct-store',
      title: 'Clients do not connect to stores or brokers directly',
      check: {
        t: 'no-edge',
        from: { kind: 'client' },
        to: { kind: ['sql-db', 'nosql-db', 'redis', 'kafka', 'rabbitmq'] },
      },
      severity: 'anti-pattern',
      rationale:
        'Order state changes must pass through the state machine and its authorisation checks. A client writing to a store or topic bypasses both.',
    },
    {
      id: 'no-external-to-db',
      title: 'External systems do not write to a database directly',
      check: { t: 'no-edge', from: { kind: 'external' }, to: { kind: ['sql-db', 'nosql-db'] } },
      severity: 'anti-pattern',
      rationale:
        'Payment and carrier callbacks are unauthenticated, repeated and out of order until a service has verified and deduplicated them.',
    },
    {
      id: 'edge-tier',
      title: 'Services are reached only through a gateway or load balancer',
      check: {
        t: 'all-paths-through',
        from: { kind: 'client' },
        to: { kind: 'service' },
        through: { kind: ['api-gateway', 'load-balancer'] },
      },
      severity: 'recommended',
      rationale: 'Authentication, rate limiting and routing belong in one place in front of the services.',
    },
    {
      id: 'async-backbone',
      title: 'A broker connects the order service to its participants or consumers',
      check: { t: 'edge', from: { kind: ['service', 'worker', 'sql-db'] }, to: { kind: ['kafka', 'rabbitmq'] } },
      severity: 'recommended',
      rationale:
        'Asynchronous messaging lets an order be accepted while a participant is slow or down. A design that coordinates purely through synchronous calls can be sound, for example with a workflow engine, but then needs durable retries elsewhere.',
    },
    {
      id: 'provider-behind-service',
      title: 'The payment provider is called by a backend component',
      check: { t: 'edge', from: { kind: ['service', 'worker'] }, to: { kind: 'external' } },
      severity: 'recommended',
      rationale:
        'Showing the external dependency makes its failure modes part of the design: timeouts, unknown outcomes and rate limits.',
    },
    {
      id: 'store-redundant',
      title: 'The order store is replicated',
      check: { t: 'redundant', sel: { kind: 'sql-db' } },
      severity: 'recommended',
      rationale: 'A single database node makes "no acknowledged order is lost" depend on one disk.',
    },
  ],

  injections: [
    {
      id: 'slow-payment',
      kind: 'slow-downstream',
      narrative:
        "During a sale the payment provider's authorisation latency rises from 300 ms to between 15 and 40 seconds. It does not return errors; calls eventually succeed or time out on your side.",
      ask: 'Trace what happens to new orders, to stock, and to the payment service itself. What do you change, and what does the customer see?',
      reference:
        'Order placement is unaffected at first, because it is acknowledged before payment. The damage is behind it:\n\n- The payment service\'s consumers block on slow calls. Throughput collapses, lag builds on the command topic, and if handling one polled batch outlasts `max.poll.interval.ms` the consumer is evicted from its group and the commands are redelivered.\n- Orders sit in `PENDING` with **stock reserved**, so a slow provider now reduces what other customers can buy.\n- Client-side timeouts produce **unknown outcomes**: some of those authorisations did succeed.\n\nAdaptations:\n\n1. A firm timeout on provider calls, a bounded pool for them (bulkhead) and a circuit breaker, so the service stays responsive and stops piling onto the provider.\n2. Every authorisation carries an **idempotency key** derived from the order, so retries and redeliveries cannot double-charge, and an unknown outcome is resolved by querying with that key.\n3. A saga **deadline** for the payment step. On expiry the payment service resolves the outcome by its key; if still unknown, the orchestrator sends `VoidAuthorisation` with the same key (safe whether or not the authorisation exists), then rejects the order and releases stock. A late `PaymentAuthorised` for a rejected order is also voided.\n4. Tell the customer the truth: "order received, confirming payment". Do not hold the HTTP request open.\n5. If the provider stays slow, shed load at the front: slow admission to checkout or offer another payment route.',
      rubric: [
        {
          id: 'stock-held',
          text: 'Notices that slow payment holds reserved stock and bounds it with a deadline',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'isolation',
          text: 'Isolates the provider with timeout, bulkhead and circuit breaker',
          weight: 2,
          level: 'must',
        },
        {
          id: 'unknown',
          text: 'Treats timeouts as unknown outcomes and resolves them with an idempotency key',
          weight: 3,
          level: 'must',
        },
        {
          id: 'late-success',
          text: 'Handles an authorisation that succeeds after the order was rejected',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'poll-interval',
          text: 'Connects slow handlers to consumer group eviction and redelivery',
          weight: 1,
          level: 'staff',
        },
      ],
      wrongTurns: [
        {
          text: 'Raise the timeout so fewer calls fail',
          why: 'Longer waits hold threads and stock for longer and push more consumers past their poll interval. The number of unknown outcomes barely changes.',
        },
        {
          text: 'Retry timed-out authorisations immediately, without an idempotency key',
          why: "The first attempt may have succeeded. A blind retry creates a second authorisation on the customer's card and adds load to a provider that is already struggling.",
        },
        {
          text: 'Skip authorisation during the incident and capture later',
          why: 'It ships goods against cards that may decline. That is a business decision about fraud and credit risk, not a technical fallback to switch on quietly.',
        },
      ],
      studio: {
        initialState:
          'About 200 orders a second at peak. Stock is reserved first, then the card is authorized; the payment step has a deadline in the saga table.',
        trigger:
          'Authorization latency at the payment provider rises from 300 ms to between 15 and 40 seconds, without errors.',
        symptoms:
          '- Consumer lag on the payment command topic grows, and payment consumers are evicted from their group.\n- Orders in PENDING climb, and so does reserved stock.\n- Customers see "confirming payment" for longer, and payment deadline expiries start.',
        components: [
          'Payment service and its consumers',
          'Payment provider',
          'Order service orchestrator',
          'Inventory service',
          'Saga deadlines',
        ],
        reasoning:
          "Placement still works because it is acknowledged before payment, so the harm is hidden behind it: reserved stock is held by orders that may never be paid, and timeouts create authorizations whose outcome is unknown. The payment step's deadline is what turns waiting into a decision.",
        mitigation:
          'Bound provider calls with a timeout, a small pool and a breaker; on the payment deadline resolve the outcome by its key, and if still unknown send a void with the same key before rejecting the order and releasing its stock; void any authorisation that arrives late for a rejected order; slow admission to checkout if the provider stays slow.',
        correction:
          'A load test that slows the provider at peak and checks reserved stock and unknown outcomes stay bounded, and a dashboard of orders by state and age.',
        tradeoffs:
          'A short payment deadline frees stock sooner but rejects orders whose payment would have succeeded; a long one keeps stock from other customers.',
      },
    },
    {
      id: 'reserve-twice',
      kind: 'processed-not-committed',
      narrative:
        'An inventory service instance consumes `ReserveStock` for an order, decrements available stock in its database and commits. Before it commits the Kafka offset, the instance is killed. After the rebalance another instance receives the same command.',
      ask: 'What does your design do with the second delivery? Show exactly where the duplicate is stopped, and what the order service receives.',
      reference:
        "Kafka offers at-least-once delivery here: a database commit and an offset commit are two separate operations, and no setting makes them atomic. The duplicate must be made harmless in the **inventory database**:\n\n- An **inbox**: `INSERT INTO inbox(message_id)` in the same transaction as the stock decrement. On redelivery the insert violates the primary key, the transaction rolls back, and the handler acknowledges without acting.\n- Or a natural key: a `reservations` table with a unique constraint on `(order_id, line_id)`, written in the same transaction as the decrement.\n\nThe reply must be equally reliable. If `StockReserved` is published directly and the crash happens between the database commit and the publish, the order waits forever. The reply therefore goes through the inventory service's own **outbox**, written in that same transaction. On the duplicate delivery nothing new is written; the original reply is already in the outbox or already sent.\n\nThe order service may still see `StockReserved` twice, and absorbs it with its own inbox and conditional transition.\n\nCommitting the offset *before* processing reverses the failure: a crash then loses the reservation, and only the saga deadline would notice.",
      rubric: [
        {
          id: 'at-least-once',
          text: 'Explains why the database commit and the offset commit cannot be atomic',
          weight: 2,
          level: 'must',
        },
        {
          id: 'dedupe-in-tx',
          text: 'Deduplicates inside the same database transaction as the business change',
          weight: 3,
          level: 'must',
        },
        {
          id: 'reply-outbox',
          text: 'Makes the reply reliable too (outbox in the participant)',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'commit-first',
          text: 'Explains what committing the offset first would lose',
          weight: 1,
          level: 'senior',
        },
      ],
      wrongTurns: [
        {
          text: 'Enable Kafka exactly-once semantics on the consumer',
          why: 'Kafka transactions cover consuming and producing within Kafka. The stock decrement happens in another database, outside that transaction.',
        },
        {
          text: 'Check "is there already a reservation?" with a SELECT before decrementing',
          why: 'Without a unique constraint or lock, two concurrent deliveries during a rebalance both see nothing and both decrement.',
        },
        {
          text: "Keep a set of processed message ids in the instance's memory",
          why: 'The redelivery goes to a different instance, and the memory of the killed one is gone.',
        },
      ],
      studio: {
        initialState:
          'Inventory consumes ReserveStock commands keyed by order id, decrements stock in its own database and replies through its own outbox.',
        trigger:
          'An inventory instance commits the decrement and is killed before it commits the Kafka offset; after the rebalance another instance receives the same command.',
        symptoms:
          '- A rebalance of the inventory consumer group.\n- Without deduplication, available stock drops twice for one order and the order service receives two replies.\n- Later, stock counts disagree with reservations in the daily check.',
        components: [
          'Inventory service',
          'Inventory database (stock, inbox, outbox)',
          'Kafka consumer group',
          'Order service',
        ],
        reasoning:
          'A database commit and an offset commit cannot be made atomic, so redelivery after processing is normal. The duplicate has to be stopped where the effect happens, in the same transaction as the decrement, and the reply has to be as reliable as the effect.',
        mitigation:
          "An inbox row or a unique reservation key written in the decrement's transaction, and the reply written to the participant's own outbox in that same transaction.",
        correction:
          'A test that kills a participant between its commit and its offset commit and checks stock and replies, plus a daily comparison of stock against reservations.',
        tradeoffs:
          'An inbox table works for any message but grows and needs expiry; a natural unique key needs no extra table but exists only when the business has one.',
      },
    },
    {
      id: 'history-lag',
      kind: 'kafka-consumer-lag',
      narrative:
        'On the first evening of a sale the order history projector falls 25 minutes behind. Customers place an order, open "My orders", see nothing, and many place the order again. Support contacts triple.',
      ask: 'Stop the duplicate orders now, then fix the cause. Would the saga itself be affected by this lag?',
      reference:
        '**Immediately:** remove the dependency of the confirmation experience on the projection. The page after checkout reads the order by id from the order service, which is consistent. The history list can merge in the customer\'s recent orders from the order service, or the client can show the order it just placed until the read model catches up. A banner saying "recent orders may take a few minutes to appear" is honest and cheap.\n\n**The saga is not affected** if the projector has its own consumer group, which it should: lag is per group. If projector and saga handlers shared a group or a thread pool, that coupling is the first thing to remove.\n\n**The cause:** find out why the projector is slow before adding instances. Typical reasons are one database write per event, a synchronous enrichment call per event, or a few hot partitions. Fixes: batch upserts, drop per-event lookups by carrying the needed data in the event, and raise consumer count up to the partition count. Beyond that count extra consumers sit idle.\n\n**Prevention:** alert on lag in seconds, not messages; size partitions for the peak with catch-up headroom; make projector writes idempotent (upsert by order id and version) so it can be restarted or parallelised freely.\n\nDuplicate orders already placed are a business clean-up: detect same customer, same cart, short interval, and offer cancellation.',
      rubric: [
        {
          id: 'read-your-writes',
          text: 'Serves the just-placed order from the consistent source instead of the lagging projection',
          weight: 3,
          level: 'must',
        },
        {
          id: 'isolation',
          text: 'Confirms the saga uses separate consumer groups and is not delayed by projector lag',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'root-cause',
          text: 'Diagnoses per-event cost before scaling, and knows consumers beyond the partition count do not help',
          weight: 2,
          level: 'senior',
        },
        { id: 'lag-time', text: 'Alerts on lag measured in time', weight: 1, level: 'senior' },
      ],
      wrongTurns: [
        {
          text: 'Add partitions to the order events topic during the incident',
          why: 'The key-to-partition mapping changes, so events of one order can land on two partitions and be applied out of order. The existing backlog also stays where it is.',
        },
        {
          text: "Reset the projector's offset to latest to catch up",
          why: 'It skips 25 minutes of events. Those orders never appear in the history until a full rebuild.',
        },
        {
          text: 'Make order placement wait until the projection is updated',
          why: 'It turns a read-side delay into a write-side outage and ties placement availability to the projector.',
        },
      ],
      studio: {
        initialState:
          'The order history read model is fed by a projector with its own consumer group; the page after checkout reads the order service.',
        trigger: 'On the first evening of a sale the projector falls 25 minutes behind.',
        symptoms:
          '- Lag of the projector group in minutes, while saga groups are current.\n- Customers see an empty "My orders" and place orders again.\n- Support contacts triple, and duplicate orders from the same cart appear.',
        components: [
          'Order history projector',
          'Order history read model',
          'Order query service',
          'Order service',
          'Customers',
        ],
        reasoning:
          'The saga is unaffected because lag is per consumer group. The damage is a read-your-writes failure on a page that reads the projection, which turns a read delay into duplicate orders.',
        mitigation:
          "Serve recently placed orders from the order service, show a banner on the history page, then find the projector's per-event cost before adding instances.",
        correction:
          'Alerts on projector lag in seconds, batched and idempotent projector writes, and a rule that pages shown right after a write never read a projection.',
        tradeoffs:
          'Merging recent orders from the order service puts more reads on the write side; a client-side "just placed" entry is cheaper but disappears on another device.',
      },
    },
    {
      id: 'new-status',
      kind: 'incompatible-migration',
      narrative:
        'In an earlier release, before the current reference design, the team supported split shipments: the release added the status `PARTIALLY_SHIPPED` and dropped the `orders.shipped_at` column in favour of a `shipments` table. The migration runs first, then a rolling deploy begins. Halfway through, old order service instances fail on the missing column, and the notification consumer crashes repeatedly on events with an unknown status value. Its partitions stop advancing.',
      ask: 'Stabilise the system, then describe how this change should have been rolled out.',
      reference:
        'Two incompatible changes shipped as one: a **destructive schema change** while old code still ran, and a **new enum value** sent to consumers that reject unknown values.\n\n**Stabilise.** Rolling back the application does not help by itself: the column is gone and orders already carry the new status. The realistic path is forward. Finish the rollout of the new version quickly so no old instance remains; if that is unsafe, restore the column (nullable) so old code runs. For the consumer, deploy a version that maps unknown statuses to a safe default or skips them, then let it resume. The events it could not read are still in the topic, so nothing is lost. Do not skip them by moving the offset unless the missed notifications are acceptable.\n\n**How it should have gone: expand, migrate, contract.**\n\n1. *Expand:* add the `shipments` table; keep `shipped_at`. Deploy code that writes both and reads the new one.\n2. *Migrate:* backfill; verify.\n3. *Contract:* drop the column in a later release, when no running version reads it.\n\nFor the event: consumers first. Enum-like fields need a **tolerant reader** with an explicit unknown case, a schema compatibility check in the producer\'s build, and deployment of consumers that understand the new value before any producer emits it. A feature flag separates "code deployed" from "new status in use".\n\nIn-flight sagas matter too: orders started under the old version must still complete under the new one, so handlers accept both shapes for as long as old orders live.',
      rubric: [
        {
          id: 'forward',
          text: 'Recognises that rollback alone cannot fix it once the schema and data have moved, and chooses a forward path',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'expand-contract',
          text: 'Describes expand, migrate, contract for the database change',
          weight: 3,
          level: 'must',
        },
        {
          id: 'tolerant-reader',
          text: 'Requires consumers to tolerate unknown enum values and upgrades consumers before producers',
          weight: 3,
          level: 'must',
        },
        {
          id: 'in-flight',
          text: 'Considers orders and sagas that are in flight across the version change',
          weight: 2,
          level: 'staff',
        },
        { id: 'flag', text: 'Separates deployment from activation with a flag', weight: 1, level: 'senior' },
      ],
      wrongTurns: [
        {
          text: 'Send the unreadable events to a dead-letter topic and move on',
          why: 'Every event with the new status would go there. The notifications are lost unless someone redrives them, and later events for the same orders are processed without the earlier ones.',
        },
        {
          text: 'Roll the application back immediately',
          why: 'Old code fails on the dropped column and cannot interpret orders already in `PARTIALLY_SHIPPED`. The rollback widens the outage.',
        },
        {
          text: 'Run destructive migrations in the same release, since the deploy only takes minutes',
          why: 'During those minutes two versions run against one schema. That window is exactly when this incident happened.',
        },
      ],
      studio: {
        initialState:
          'Orders in flight for days, a rolling deploy of the order service, and consumers that reject unknown status values.',
        trigger:
          'An earlier release, before the current reference design, drops `orders.shipped_at` and adds the status PARTIALLY_SHIPPED; the migration runs before the rolling deploy.',
        symptoms:
          '- Old order service instances fail on the missing column.\n- The notification consumer crashes on the new status and its partitions stop advancing.\n- Orders already carry the new status.',
        components: ['Order service (two versions)', 'Orders database', 'Order events topic', 'Notification consumer'],
        reasoning:
          'Two incompatible changes shipped together: a destructive schema change while old code still ran, and a new value sent to consumers that cannot read it. Data has already moved, so rollback alone cannot restore the old world.',
        mitigation:
          'Finish the rollout or restore the column as nullable; deploy a consumer that tolerates unknown statuses and let it resume from where it stopped.',
        correction:
          'Expand, migrate and contract for the schema; consumers that tolerate unknown values deployed before producers emit them; a flag that separates deployment from use; handlers that accept both shapes while old orders live.',
        tradeoffs:
          'Expand and contract takes two or three releases instead of one, and the code carries both shapes for as long as old orders can still change.',
      },
    },
    {
      id: 'void-rejected',
      kind: 'partial-deployment',
      narrative:
        'A new version of the payment service is rolled out to one of its three instances. It validates `VoidAuthorisation` more strictly and rejects, as a permanent error, any void that does not repeat the authorized amount, which the order service has never sent. Commands are keyed by order id, so every void for an order on a partition owned by a new instance is rejected, every time it is retried. Over an evening customers cancel 1,800 orders; about 600 of them stay in CANCEL_REQUESTED with the authorization still held (their stock was released, since that compensation does not wait for the void), and support hears from customers who see money reserved on a card for an order they cancelled.',
      ask: 'Stabilise the system. What should the saga do with a compensation that fails with a permanent error, what do customers see meanwhile, and how should this rollout have been caught?',
      reference:
        "**Stabilise.** Stop the rollout and roll the payment service back to the old version on all instances. Nothing in the data changed shape, so the rollback is safe. The orchestrator is still retrying the owed voids with the same message ids, and the old instances accept them, so the stuck orders drain without anyone re-sending anything by hand. This works because a rejected command is not recorded as processed; if the participant had stored the rejection under the message id, the parked steps would need an operator redrive after that record is cleared. If the orchestrator had already parked those steps after a retry budget, operators redrive the parked steps from their tooling once the old version is back.\n\n**A permanent error in a compensation is a defect, not an outcome.** The design requires that compensations cannot fail for business reasons, so a compensation rejected as invalid means a contract mismatch or a bug. The saga must neither spin on it nor finish without it:\n\n- Classify errors. Transient errors are retried with backoff; permanent ones stop the retries for that step, park it, and raise an alert whose count shows the scale.\n- The order stays in CANCEL_REQUESTED, with the void recorded as owed, until the void succeeds. Marking it CANCELLED would make the record claim that nothing is owed.\n- Customers are told the truth: the order is cancelled, and the reservation on the card will be released. The authorization's own expiry, typically after several days, is the backstop if every other mechanism fails.\n\n**How it should have been caught:**\n\n- **Contract tests** between the orchestrator's commands and each participant, run in the participant's build. A participant version must accept every command shape that the running orchestrator sends.\n- **A canary that watches compensations**, not only forward steps. Because commands are keyed by order, failures concentrate on the partitions owned by the new instance, so the compensation failure rate per version shows the problem within minutes.\n- **Stricter validation in two steps**: log commands that would fail the new rule, fix the sender, then enforce.",
      rubric: [
        {
          id: 'classify-errors',
          text: 'Distinguishes transient from permanent errors in a compensation and stops retrying a permanent one without dropping the step',
          weight: 3,
          level: 'must',
        },
        {
          id: 'owed-until-done',
          text: 'Keeps the order and saga open while a compensation is owed, and tells customers what will happen to the hold',
          weight: 3,
          level: 'must',
        },
        {
          id: 'safe-rollback',
          text: 'Recognises that rolling back the participant is safe because no data changed shape, and that retries with the same message ids then complete the voids',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'contract-tests',
          text: "Prevents it with contract tests that run in the participant's build against the commands the orchestrator sends",
          weight: 2,
          level: 'senior',
        },
        {
          id: 'canary-compensations',
          text: 'Has the canary watch compensation failures per version, noting that keyed commands concentrate failures on some partitions',
          weight: 2,
          level: 'staff',
        },
      ],
      wrongTurns: [
        {
          text: 'Mark the orders cancelled and let the authorizations expire on their own',
          why: 'Customers see money reserved on their cards for days, support load grows, and the saga record no longer says that anything is owed.',
        },
        {
          text: 'Raise the retry limit for compensations',
          why: 'The error is permanent. More retries add load, hide the scale of the problem and delay the alert.',
        },
        {
          text: 'Re-send the voids with new message ids',
          why: "New ids defeat deduplication in the payment service and do nothing about the rejection, which depends on the command's shape, not its id.",
        },
      ],
      studio: {
        initialState:
          'Three payment service instances on one version; cancellations compensate by voiding the authorization and releasing stock, with commands keyed by order id.',
        trigger: 'One instance gets a version that rejects voids without a repeated amount as a permanent error.',
        symptoms:
          '- Compensation failures rise from zero, all on one instance.\n- Orders in CANCEL_REQUESTED for longer than their deadline: about 600 by the end of the evening.\n- Support contacts about holds on cards for cancelled orders.',
        components: [
          'Payment service (two versions)',
          'Kafka command topic',
          'Order service orchestrator',
          'Saga table',
          'Operator tooling',
        ],
        reasoning:
          "A compensation that is rejected as invalid cannot succeed by retrying; it is a contract mismatch introduced by the rollout. Failures per version and per partition point to the new instance, and the saga's list of owed steps shows exactly which orders are affected.",
        mitigation:
          'Roll the payment service back, let retries with the same message ids complete the voids, and redrive any parked steps from operator tooling.',
        correction:
          "Contract tests in each participant's build, a canary that watches compensation failure rates per version, error classification in the orchestrator, and stricter validation introduced as log-only first.",
        tradeoffs:
          'Parking a step after a permanent error needs a person to redrive it; retrying forever needs no one but hides the problem behind growing lag.',
      },
    },
  ],

  followUps: [
    {
      prompt:
        'The business wants customers to change the delivery address or add an item after the order is placed. What does that do to your design?',
      difficulty: 'advanced',
      keyPoints: [
        'An amendment is a new saga with its own compensations, not an in-place edit of the order',
        'Whether it is possible depends on fulfilment state; the shipping service is again the authority',
        'Adding an item changes the amount: a new or incremental authorisation, and a new stock reservation',
        'A semantic lock (an amendment-pending state) prevents an amendment and a cancellation from interleaving',
      ],
    },
    {
      prompt:
        'You inherit the choreographed version and "stuck order" incidents keep growing. How do you move to orchestration without stopping order intake?',
      difficulty: 'expert',
      keyPoints: [
        'First add visibility: a process monitor that consumes all events and tracks each order against the expected sequence',
        'Introduce the orchestrator for new orders only, behind a flag, while in-flight orders finish under choreography',
        'Participants accept commands and still emit the same events, so both styles coexist during the transition',
        'Move one step at a time, starting with timeouts and compensations, which hurt most without an owner',
        'Retire event subscriptions between participants only when no in-flight order depends on them',
      ],
    },
    {
      prompt:
        'One order is fulfilled from three warehouses and one of them cannot ship its part. Walk through the money and the stock.',
      difficulty: 'expert',
      keyPoints: [
        'Captures follow shipments: only shipped amounts are captured; the authorisation covers the rest until it expires',
        'The unshippable lines are re-sourced from another warehouse, back-ordered or cancelled according to a stated policy',
        'A partial cancellation releases that reservation and reduces or partially voids the authorisation',
        'Authorisations expire, so a long back-order needs re-authorisation, which can be declined',
        'Shipping cost and promotions that depended on the full basket need a defined rule when the basket shrinks',
      ],
    },
    {
      prompt:
        'You decide to replace the hand-written orchestrator with a durable workflow engine while orders are in flight. How do you make the move?',
      difficulty: 'expert',
      keyPoints: [
        'New orders start in the engine behind a flag; orders already in flight finish under the old orchestrator, which can take weeks because of returns',
        'Participants do not change: activities publish the same commands to the same topics with the same idempotency keys and receive replies as signals, so participants stay idempotent exactly as before',
        'Workflow code must be deterministic and versioned, because the engine replays the history of executions that started under older code',
        'The old timer scan and saga table are retired only when no saga remains in them',
        'Compare stuck-order and compensation rates between the two paths during the move, and keep the flag to send new orders back',
      ],
      modelAnswer:
        "I would run both side by side. A flag decides, per new order, whether the engine or the old orchestrator runs its saga, starting with a small share. Orders already in flight stay with the old orchestrator until they finish, which can take weeks because returns keep them open, so its timer scan and saga table stay until they are empty. Participants are unchanged: engine activities send the same commands with the same idempotency keys, so a participant cannot tell which path sent a command. The workflow code is written to be deterministic and every later change uses the engine's versioning, because executions that started under old code are replayed against new code. While the share grows I compare stuck orders, compensation rates and step latency between the two paths, and the flag remains the way back for new orders.",
    },
    {
      prompt:
        "Before launch, the operations lead asks you to walk through the order system's operational readiness. Answer the questions they will ask.",
      difficulty: 'advanced',
      keyPoints: [
        'Healthy means few orders in transient states beyond their deadlines, outbox and consumer lag in seconds, no compensations owed past their deadline, empty dead-letter topics',
        'Safe to degrade: order history, notifications and shipping can lag; never violated: no lost acknowledged order, no double charge or shipment, no saga closed while a compensation is owed',
        'Most important failures: a slow payment provider, a participant crash after processing, a compensation that cannot succeed, an incompatible release with orders in flight',
        'Access: customers reach only their own orders; forced transitions and manual refunds need a role, are audited, and need a second approver above a threshold',
        'Sensitive data: no card data; addresses kept out of long-retention topics; access to order history audited',
        'Recovery: point-in-time recovery of the orders database, then the orchestrator resumes sagas from their recorded state and reconciliation with payment and inventory finds what the restore missed',
        'Rollout: participants canaried with forward steps and compensations both watched; schema and event changes expand and contract; orders in flight considered for every change',
        'Cost is dominated by the engineering and operation of sagas, outbox, compensations and stuck-order tooling, not by infrastructure at 200 orders a second',
      ],
    },
  ],
  references: [
    {
      title: 'Microservices.io: Saga pattern',
      url: 'https://microservices.io/patterns/data/saga.html',
      kind: 'article',
    },
    {
      title: 'Microservices.io: Transactional outbox pattern',
      url: 'https://microservices.io/patterns/data/transactional-outbox.html',
      kind: 'article',
    },
    {
      title: 'Chris Richardson, Microservices Patterns',
      kind: 'book',
      locator: 'Chapter 4, Managing transactions with sagas',
    },
    {
      title: 'Martin Kleppmann, Designing Data-Intensive Applications',
      kind: 'book',
      locator: 'Chapter 11, Stream Processing (change data capture, idempotence)',
    },
    {
      title: 'Debezium documentation: Outbox Event Router',
      url: 'https://debezium.io/documentation/reference/stable/transformations/outbox-event-router.html',
      kind: 'official',
    },
  ],
  studio: {
    statements: [
      {
        id: 'lifecycle',
        kind: 'requirement',
        category: 'behaviour',
        text: 'Place, pay, allocate, ship in several parcels, cancel and return orders, for the whole order or per line.',
      },
      {
        id: 'no-double',
        kind: 'requirement',
        category: 'consistency',
        text: 'No double charge and no double shipment, even when requests and messages are repeated.',
      },
      {
        id: 'durable',
        kind: 'requirement',
        category: 'recovery',
        text: 'An acknowledged order survives any single failure.',
      },
      {
        id: 'placement-available',
        kind: 'requirement',
        category: 'availability',
        text: 'Placing an order is available about 99.95% of the time and keeps working while shipping, notifications or the read side are degraded.',
      },
      {
        id: 'placement-latency',
        kind: 'requirement',
        category: 'latency',
        text: 'Placement is acknowledged within about 500 ms at p99; payment and allocation follow within seconds, shown as pending.',
      },
      {
        id: 'out-of-scope',
        kind: 'exclusion',
        category: 'behaviour',
        text: 'Catalog, pricing, the cart, warehouse picking, carrier integration details, tax and fraud scoring are out of scope.',
      },
      {
        id: 'volume',
        kind: 'assumption',
        category: 'traffic',
        text: '1,728,000 orders on an average day, ten times that rate during sales, and 12 events over the life of an order.',
      },
      {
        id: 'callbacks',
        kind: 'assumption',
        category: 'behaviour',
        text: 'Payment, warehouse and carrier callbacks arrive repeated and out of order.',
      },
      {
        id: 'oversell',
        kind: 'assumption',
        category: 'consistency',
        text: 'Unresolved: the business has not said whether a small oversell during sales is acceptable. Strict reservation per warehouse is assumed; accepting oversell would change the inventory design and what customers are told.',
      },
      {
        id: 'cancel-cutoff',
        kind: 'assumption',
        category: 'behaviour',
        text: 'Unresolved: whether customers may cancel once picking has started. The shipping service decides case by case today; a fixed cut-off would simplify the cancellation race.',
      },
      {
        id: 'separate-teams',
        kind: 'constraint',
        category: 'other',
        text: 'Payment, inventory and shipping are owned by separate teams, each with its own database; there is no transaction across them.',
      },
    ],
    invariants: [
      "Only the order service changes an order's status, and every change is a conditional update checked against the legal transitions: enforced by the service boundary and `WHERE version = ?`.",
      'A saga step and the commands it causes are committed together: enforced by writing them in one transaction with the outbox.',
      'Each participant applies a command at most once: enforced by an inbox row or a natural unique key written in the same transaction as the effect; for calls to the payment provider, by an idempotency key derived from the order and the step.',
      'The amount captured for an order never exceeds the amount shipped: enforced by one capture per shipment, unique on `(order_id, shipment_id)` in the payment service, and checked by reconciliation.',
      'Every order in a transient state has a deadline: enforced by `deadline_at` in the saga table, a timer scan, and an alert on age in state.',
      'A saga is closed only when no compensation is owed: enforced by the orchestrator recording each owed step and closing the saga only when that list is empty.',
    ],
    workflows: [
      {
        title: 'Placing and confirming an order',
        steps: [
          'The client sends the order with an idempotency key; the order service stores the order as PENDING, a saga row and a ReserveStock command in one transaction, and answers 201.',
          'Inventory reserves stock and replies through its outbox; the orchestrator records the reply and sends AuthorisePayment in one transaction.',
          'Payment authorizes with a key derived from the order and replies.',
          'The orchestrator moves the order to CONFIRMED and releases it to fulfilment; captures follow each shipment.',
        ],
      },
      {
        title: 'Cancelling an order that may already be in fulfilment',
        steps: [
          'The order service moves the order to CANCEL_REQUESTED with a conditional update and answers 202.',
          'It asks the shipping service to stop; shipping decides atomically whether the parcel can still be stopped.',
          'If stopped, the orchestrator records the compensations owed, voids the authorization and releases the stock, then moves the order to CANCELLED.',
          'If already dispatched, the order returns to its shipped state and the customer is directed to a return.',
        ],
      },
      {
        title: 'Compensating after a declined payment',
        steps: [
          'On PaymentDeclined the orchestrator tells the customer, and records the saga as compensating with the stock release owed.',
          'It sends ReleaseStock with a stable message id and retries with backoff until inventory confirms.',
          'A permanent error parks the step and alerts; an operator redrives it after the fix.',
          'When nothing is owed, the order becomes REJECTED.',
        ],
      },
      {
        title: 'Resuming after the orchestrator crashes',
        steps: [
          'Another order service instance takes over the reply partitions after the rebalance.',
          'Replies redelivered after the crash are deduplicated through the inbox.',
          'The timer scan finds sagas past their deadline and retries or compensates their current step.',
          'Orders still stuck after their deadline appear on the stuck-orders dashboard for an operator.',
        ],
      },
    ],
    decisions: [
      {
        id: 'coordination-style',
        topic: 'Orchestration, choreography or a workflow engine',
        considerations:
          'The forces are a flow with branches, timeouts and compensations, one team accountable for the order outcome, other teams that want to react to order events, and a team that already runs Kafka.\n\nA sound record weighs:\n\n- an **orchestrator** in the order service with saga state in its database: the flow is visible and testable in one place, while timers and retries are code the team owns;\n- **choreography**: no central component, but the flow is implied by subscriptions, timeouts have no owner and a stuck order needs tracing to explain;\n- a **durable workflow engine**: timers, retries and history come with it, but it is a platform every order depends on, and its workflow code must be deterministic and versioned.\n\n**Reversibility:** moving between them later is possible with both running side by side, and costs weeks because orders stay in flight that long. **Validate** by asking, for one stuck order, how long it takes to say where it is and why. **Reconsider** when the number of workflows, human steps or timers grows enough that the hand-written orchestrator becomes a platform of its own.',
        rubric: [
          {
            id: 'fit-to-flow',
            text: "Ties the choice to this flow's branches, timeouts and ownership rather than to fashion",
            weight: 3,
            level: 'must',
          },
          {
            id: 'owner-of-timeouts',
            text: 'Says who owns timeouts and compensations in the chosen style',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'engine-cost',
            text: 'Counts the platform and determinism costs of a workflow engine',
            weight: 2,
            level: 'staff',
          },
        ],
      },
      {
        id: 'step-order',
        topic: 'The order of saga steps and where the pivot sits',
        considerations:
          "The forces are stock that other customers want, money held on a customer's card, and steps that cannot be undone quietly.\n\nA sound record weighs reserving stock before authorizing (stock held while payment is slow, but no card hold for an item that is out of stock) against authorizing first (no stock held for unpaid orders, but card holds for orders that cannot be fulfilled). In both, the pivot is a shipment's dispatch with its capture: after it that shipment only goes forward, and only returns and refunds undo it.\n\n**Reversibility:** changing the order later changes every participant's expectations and the compensations, so it is costly. **Validate** with the share of orders that need compensation in each order and the customer contacts each creates. **Reconsider** when payment latency or stock contention changes which hold hurts more.",
        rubric: [
          {
            id: 'cheap-first',
            text: 'Places cheap, reversible steps before steps that are hard to undo',
            weight: 3,
            level: 'must',
          },
          {
            id: 'pivot-named',
            text: 'Names the pivot and what undoing means after it',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'hold-cost',
            text: 'Weighs held stock against held money with a measure',
            weight: 2,
            level: 'senior',
          },
        ],
      },
      {
        id: 'failed-compensation',
        topic: 'What happens when a compensation keeps failing',
        considerations:
          "The forces are a customer waiting for money or stock to be released, participants that can be down or wrong, and operators who must not have to read logs to find stuck orders.\n\nA sound record weighs retrying forever (no step is ever dropped, but a permanent error spins silently), a retry budget followed by parking the step with an alert (needs operator tooling and a person), and relying on expiry of holds and authorizations as a backstop (needs no one, but takes days and leaves the record wrong). Most designs combine them: classify errors, retry transient ones, park permanent ones, and keep expiry as the last line.\n\n**Reversibility:** the policy is code in the orchestrator and easy to change; operator tooling is a longer investment. **Validate** by injecting a permanent error into one participant's compensation in a test environment. **Reconsider** when parked steps become frequent enough to show a design problem.",
        rubric: [
          {
            id: 'never-dropped',
            text: 'Never drops an owed compensation and never closes the saga while one is owed',
            weight: 3,
            level: 'must',
          },
          {
            id: 'classify',
            text: 'Separates transient from permanent errors',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'human-path',
            text: 'Gives operators a way to see and redrive parked steps',
            weight: 2,
            level: 'senior',
          },
        ],
      },
      {
        id: 'in-flight-versions',
        topic: 'How sagas in flight survive changes to the code and contracts',
        considerations:
          'The forces are orders that live for days or weeks, deployments every few days, and participants deployed by other teams on their own schedule.\n\nA sound record weighs versioned saga definitions (each saga finishes on the definition it started with, at the cost of keeping old code), handlers that accept every shape still in flight (simpler, but the conditions accumulate), and, with a workflow engine, its versioning mechanism for replayed executions. For contracts with participants, consumers are made tolerant first and producers change after.\n\n**Reversibility:** a release that already broke in-flight sagas cannot be undone by rollback once data moved, so this decision is about prevention. **Validate** with a test that starts sagas on the old version and finishes them on the new one. **Reconsider** when the number of versions kept alive becomes a burden.',
        rubric: [
          {
            id: 'long-lived',
            text: 'Recognises that sagas outlive deployments',
            weight: 3,
            level: 'must',
          },
          {
            id: 'old-and-new',
            text: 'Chooses how old and new shapes coexist and for how long',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'test-across',
            text: 'Tests sagas that span a version change',
            weight: 2,
            level: 'staff',
          },
        ],
      },
    ],
    judgment: [
      {
        id: 'j-no-isolation',
        text: 'The design states that a saga is not isolated and makes intermediate states explicit and safe to observe',
        weight: 3,
        level: 'must',
      },
      {
        id: 'j-durable-state',
        text: 'Every saga step and its messages are persisted together, so any crash resumes instead of forgetting',
        weight: 3,
        level: 'must',
      },
      {
        id: 'j-owed',
        text: 'Compensations are treated as steps that can fail, are retried idempotently, and are never dropped; a saga ends only when nothing is owed',
        weight: 3,
        level: 'must',
      },
      {
        id: 'j-authority',
        text: "Each race has one authority (the order service for status, shipping for dispatch), and nobody guesses another service's state",
        weight: 2,
        level: 'senior',
      },
      {
        id: 'j-operable',
        text: 'Operators can see orders by state and age, and redrive or resolve a stuck step with an audit trail',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'j-simpler',
        text: 'The design says when a modular monolith with one database would be the better answer',
        weight: 2,
        level: 'staff',
      },
    ],
  },
  review: {
    status: 'reviewed',
    method: 'docs',
    on: '2026-12-14',
    by: 'second-model',
    checks: ['claims', 'references', 'rubric'],
    fingerprint: 'bc20248c00f17dc3',
    limitations:
      'Earlier version reviewed by reasoning (2026-12-06). Part 7A added the Studio layer, studio blocks, the void-rejected injection and two follow-ups; an independent model checked them against the existing design, microservices.io (fetched) and knowledge of Kafka and Temporal, then re-checked fixes. Cross-design pass fixes verified. No human review.',
  },
})
