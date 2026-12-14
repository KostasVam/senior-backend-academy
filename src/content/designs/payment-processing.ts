import { defineDesign } from '@/content/define'

export default defineDesign({
  id: 'design-payment-processing',
  rev: 2,
  title: 'Payment processing for a marketplace',
  summary:
    'Authorize, capture and refund card payments through external providers without charging twice or losing a charge undetected, including when a provider call times out and the outcome is unknown.',
  difficulty: 'advanced',
  tags: ['payments', 'idempotency', 'state-machine', 'outbox', 'webhooks', 'reconciliation', 'pci'],
  relatedModules: ['financial', 'distributed-systems', 'databases', 'kafka', 'security'],
  estimatedMinutes: 75,

  sections: {
    problem: {
      brief:
        "A marketplace connects buyers with independent sellers. At checkout the platform authorizes the buyer's card, captures the money when the seller ships, and refunds when an order is cancelled or returned. Card processing is done by two external payment providers; the platform never wants to hold card numbers itself.\n\nDesign the payment service that sits between the order system and the providers. It must support authorize, capture, void and refund, tell the rest of the platform what happened, and be able to prove every day that its records agree with what the providers actually moved.",
      prompts: [],
      reference:
        "The happy path is three HTTP calls. The design work is in everything around it: the provider is a remote system you do not control, calls to it can time out after the money has moved, its webhooks arrive late, twice or in the wrong order, and your own process can crash between any two steps. A strong answer organises the design around one question: *for every operation, how do we reach a state where our record and the provider's record agree, with one business effect per operation, whatever fails in between?*",
      rubric: [],
    },
    functional: {
      brief: 'List the functional requirements you would confirm before designing, and say what you are leaving out.',
      prompts: [
        'Which operations exist, and which amounts may each one move?',
        'How does the rest of the platform learn about outcomes?',
        'What is explicitly out of scope?',
      ],
      reference:
        '- **Authorize** an amount on a tokenized payment method for an order. The result can be approved, declined, or "requires action" (for example a 3-D Secure challenge).\n- **Capture** an authorization, fully or partially, possibly in several captures up to the authorized amount. **Void** an authorization that will not be captured.\n- **Refund** a captured payment, fully or partially, possibly several times, never more in total than was captured.\n- Every mutating call is **idempotent** on a caller-supplied key.\n- Receive **provider webhooks** for outcomes that arrive asynchronously: challenge completed, capture settled, refund completed, dispute opened.\n- Publish **payment events** (authorized, captured, refunded, failed) for the order service, the ledger and notifications.\n- **Reconcile** daily against each provider\'s settlement file.\n- Query a payment and its full history.\n\nOut of scope unless asked: seller payouts, fraud scoring, currency conversion, subscriptions, the checkout user interface.',
      rubric: [
        {
          id: 'operations',
          text: 'Lists authorize, capture, void and refund with partial amounts and their limits',
          weight: 2,
          level: 'must',
        },
        { id: 'idempotent', text: 'States that every mutating operation must be idempotent', weight: 3, level: 'must' },
        {
          id: 'async-outcomes',
          text: 'Includes asynchronous outcomes from the provider (webhooks, challenges)',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'reconcile',
          text: 'Treats reconciliation against settlement files as a requirement, not an afterthought',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'scope',
          text: 'Names what is out of scope (payouts, fraud, currency conversion)',
          weight: 1,
          level: 'senior',
        },
      ],
    },
    nonFunctional: {
      brief:
        'State the non-functional requirements. Separate the ones that are absolute from the ones you would trade.',
      prompts: [
        'Which correctness properties are not negotiable?',
        'What latency and availability does checkout need, and which operations can be slower?',
        'What may never be lost?',
      ],
      reference:
        '- **Correctness comes first:** a double charge for one operation is prevented where the provider deduplicates on the operation key, and otherwise detected and corrected within a stated time; a charge that happened at the provider is never left missing from our records; and captured and refunded totals never exceed their limits.\n- **Durability:** an acknowledged payment record is never lost (recovery point objective of zero), which implies synchronous replication of the payment database.\n- **Availability:** the authorize path targets about 99.95%, because it blocks checkout. Captures and refunds may be accepted and completed asynchronously.\n- **Latency:** authorize is dominated by the provider (hundreds of milliseconds). Our own overhead should stay below about 50 ms at p99; the end-to-end budget is about 2 seconds.\n- **Auditability:** every state change is recorded with who, when and why, and never overwritten.\n- **Compliance:** card data stays out of our systems so that the PCI DSS scope is as small as possible.\n- **Money representation:** integer minor units plus an ISO 4217 currency code. No floating point.\n\nThe trade worth saying aloud: when availability and correctness conflict, this service prefers to answer "processing" over guessing.',
      rubric: [
        {
          id: 'no-double',
          text: 'States no lost charge as a hard invariant, and no double charge as prevented where the provider deduplicates on the operation key and otherwise detected and corrected within a stated time',
          weight: 3,
          level: 'must',
        },
        {
          id: 'durability',
          text: 'Requires zero loss of acknowledged payment records and connects it to synchronous replication',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'split-paths',
          text: 'Distinguishes the latency-critical authorize path from operations that can be asynchronous',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'money-type',
          text: 'Specifies integer minor units with a currency, not floating point',
          weight: 2,
          level: 'must',
        },
        {
          id: 'prefer-unknown',
          text: 'Says the service reports an unknown outcome honestly instead of guessing success or failure',
          weight: 2,
          level: 'staff',
        },
      ],
    },
    workload: {
      brief:
        'Assume: 2 million payments per day, a peak of five times the daily average during promotions, about three mutating API calls per payment over its life, about three provider webhooks per payment, and a provider that normally answers in 300 to 800 ms.',
      prompts: [
        'Where does the time go on the request path?',
        'Which resource is exhausted first when the provider slows down?',
        'How do reads compare with writes?',
      ],
      reference:
        'The request rate is modest: roughly a hundred payments per second at peak. This is not a throughput problem for a relational database. The workload is shaped by **slow, unreliable outbound calls**: each authorize holds a thread or connection for as long as the provider takes, so in-flight calls, not requests per second, are what exhaust the service when a provider degrades.\n\nWrites dominate the critical path and every one matters. Reads (status polling, support tooling, reporting) are more numerous but tolerate slight staleness and can use replicas. Webhooks arrive in bursts that the provider controls, including replays of hours of events after an outage on either side.',
      rubric: [
        {
          id: 'not-throughput',
          text: 'Recognises that the request rate is modest and the database is not the bottleneck',
          weight: 2,
          level: 'must',
        },
        {
          id: 'in-flight',
          text: 'Identifies in-flight provider calls as the resource that runs out when the provider is slow',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'webhook-bursts',
          text: "Anticipates webhook bursts and replays outside the service's control",
          weight: 1,
          level: 'senior',
        },
      ],
    },
    capacity: {
      brief: 'Estimate the load. Work through the steps below, then say which numbers changed your design.',
      prompts: [
        'Which number determines how you size timeouts and concurrency limits?',
        'Does any number justify a separate store for idempotency keys?',
      ],
      reference:
        'About 116 payments per second at peak and about 3 TB of payment rows and history per year (a lower bound: operations, webhook payloads and outbox rows add to it) fit comfortably in one well-run relational database with partitioning by time. The number that drives the design is the in-flight call count: about 93 concurrent calls normally (authorize calls at the slow end of the normal range; captures and refunds are queued off the peak path), but more than a thousand if every call runs into a 10-second timeout. Timeouts, per-provider concurrency limits and circuit breakers are sized from that. The idempotency-key volume, under 2 GB per day of retention, is small enough to live in the same database as the payments, which is what allows a key and its payment to be written in one transaction.',
      rubric: [
        {
          id: 'method',
          text: 'Derived peak rate from daily volume and a stated peak factor',
          weight: 2,
          level: 'must',
        },
        {
          id: 'littles-law',
          text: 'Estimated concurrent in-flight calls as arrival rate times call duration',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'conclusion',
          text: 'Concluded that one relational store suffices and that keys belong in the same database as payments',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    api: {
      brief:
        'Define the API the order service calls, the webhook endpoint the providers call, and the idempotency contract.',
      prompts: [
        'What are the endpoints and their main fields?',
        'What exactly happens when the same idempotency key arrives again: same body, different body, or while the first request is still running?',
        'What does the caller receive when the provider call timed out?',
      ],
      reference:
        '```\nPOST /v1/payments                      Idempotency-Key: <caller key>\n  { "orderId": "ord_771", "amount": { "value": 12999, "currency": "EUR" },\n    "paymentMethodToken": "tok_...", "captureMode": "manual" }\n  -> 201 { "paymentId": "pay_8841", "status": "AUTHORIZED" | "DECLINED" | "REQUIRES_ACTION" }\n  -> 202 { "paymentId": "pay_8841", "status": "PROCESSING" }\n\nPOST /v1/payments/{id}/captures        Idempotency-Key   { "amount": { ... } }\nPOST /v1/payments/{id}/refunds         Idempotency-Key   { "amount": { ... }, "reason": "..." }\nPOST /v1/payments/{id}/void            Idempotency-Key\nGET  /v1/payments/{id}\n\nPOST /v1/webhooks/{provider}           signed by the provider; answers 200 once stored\n```\n\n**Idempotency contract**, scoped to the calling merchant or service:\n\n- Same key, same request body: return the stored response of the first request. No second provider call.\n- Same key, different body: `422`, because the caller has a bug.\n- Same key while the first request is still in progress: `409` with a retry hint.\n- Keys are retained for at least 24 hours; the business operation itself (payment, capture, refund) carries a permanent unique reference as well.\n\n**Unknown outcome:** when the provider call times out, the answer is `202 PROCESSING`, not `5xx`. A `5xx` invites the caller to retry with a new key or to tell the buyer to pay again. The final outcome is delivered by event and is visible through `GET`.\n\nA declined card is a successful API call with a business result, not an HTTP error.',
      rubric: [
        { id: 'key-header', text: 'Every mutating endpoint takes an idempotency key', weight: 3, level: 'must' },
        {
          id: 'key-semantics',
          text: 'Defines behaviour for replay, mismatched body and in-progress duplicates',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'processing',
          text: 'Returns an explicit processing status for unknown outcomes instead of an error',
          weight: 3,
          level: 'senior',
        },
        {
          id: 'webhook-endpoint',
          text: 'Includes an authenticated webhook endpoint that acknowledges only after durable storage',
          weight: 2,
          level: 'must',
        },
        {
          id: 'decline',
          text: 'Separates business declines from transport or server errors',
          weight: 1,
          level: 'senior',
        },
      ],
    },
    dataModel: {
      brief: 'Design the tables and the payment state machine. Show which constraints the database enforces for you.',
      prompts: [
        'Which states can a payment be in, and which transitions are legal?',
        'What do you write before calling the provider, and why?',
        'Which uniqueness and check constraints carry the correctness of the design?',
      ],
      reference:
        "**Tables** (one relational database):\n\n- `payments`: id, order id, merchant id, currency, `authorized_minor`, `captured_minor`, `refunded_minor`, status, provider, provider reference, version.\n- `payment_operations`: one row per authorize, capture, void or refund **attempted**: id, payment id, type, amount, status (`PENDING`, `SUCCEEDED`, `FAILED`, `UNKNOWN`), the key sent to the provider, provider reference, timestamps.\n- `payment_events`: append-only history of every transition.\n- `idempotency_keys`: unique on (caller, key); request hash, status, stored response, expiry.\n- `webhook_inbox`: unique on (provider, provider event id); raw payload, received and processed timestamps.\n- `outbox`: events to publish, written in the same transaction as the state change.\n\n**State machine** (payment level): `CREATED → AUTHORIZING → AUTHORIZED | DECLINED | REQUIRES_ACTION`; `AUTHORIZED → CAPTURED` (partially or fully) `| VOIDED | EXPIRED`; refunds are tracked by amount on a captured payment. Uncertainty lives at the **operation** level: an operation whose provider call timed out is `UNKNOWN` until resolved.\n\n**Intent before action:** the operation row is committed as `PENDING`, with the provider idempotency key derived from the operation id, *before* the provider is called. If the process dies during the call, the row is the evidence that something may have happened and tells the recovery worker what to ask the provider about.\n\n**Constraints that carry correctness:**\n\n- Unique (caller, idempotency key) and unique (provider, provider event id).\n- `CHECK (captured_minor <= authorized_minor AND refunded_minor <= captured_minor)`.\n- Transitions are conditional updates, for example `UPDATE payments SET status = 'CAPTURED', captured_minor = captured_minor + :amt WHERE id = :id AND status IN (...) AND captured_minor + :amt <= authorized_minor`; zero rows affected means the transition is not legal now.\n\nAn event-sourced model, in which `payment_events` is the source of truth and `payments` a projection, is an equally sound choice; it makes audit natural and costs more in read models and tooling.",
      rubric: [
        {
          id: 'state-machine',
          text: 'Defines explicit states and legal transitions, enforced by conditional updates',
          weight: 3,
          level: 'must',
        },
        {
          id: 'intent-first',
          text: 'Persists the operation as pending before calling the provider',
          weight: 3,
          level: 'senior',
        },
        {
          id: 'unknown-state',
          text: 'Models an unknown outcome as a first-class state rather than as failure',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'constraints',
          text: 'Uses unique and check constraints for idempotency, webhook deduplication and amount limits',
          weight: 2,
          level: 'must',
        },
        { id: 'history', text: 'Keeps an append-only history of transitions', weight: 1, level: 'senior' },
        {
          id: 'operation-level',
          text: 'Separates the payment aggregate from individual operations so partial captures and refunds have their own identity',
          weight: 2,
          level: 'staff',
        },
      ],
    },
    architecture: {
      brief:
        'Draw the architecture in the editor: the request path to the provider, the path webhooks take, how events leave the service, where card data flows, and what runs in the background.',
      prompts: [
        'Which component talks to the provider, and what does it persist around the call?',
        'How do events reach downstream services without a dual write?',
        'Which background processes exist, and what does each one repair?',
      ],
      reference:
        "The buyer's browser sends the card number **directly to the provider** through hosted fields and receives a token; only the token reaches the platform. The order service calls the **payment service** through the gateway. The payment service checks the idempotency key, commits a pending operation, calls the provider with a key derived from that operation, then commits the result together with an **outbox** row in one transaction.\n\nAn **outbox relay** publishes outbox rows to Kafka, where the order service, the ledger and notifications consume them. Provider **webhooks** enter through the gateway, are verified, stored in the inbox and acknowledged; a worker applies them through the same state machine as API calls.\n\nTwo background processes close the gaps that the request path cannot: a **recovery worker** finds operations that have been pending or unknown for too long and asks the provider what happened, and a **reconciliation worker** compares each settlement file with the database and raises every difference.\n\nThe database is a primary with a synchronous standby. No database transaction is ever held open across a provider call.",
      rubric: [
        {
          id: 'token-flow',
          text: 'Card data goes from the client to the provider; only tokens reach the platform',
          weight: 2,
          level: 'must',
        },
        {
          id: 'persist-around-call',
          text: 'Commits intent before and result after the provider call, in separate transactions',
          weight: 3,
          level: 'must',
        },
        {
          id: 'outbox',
          text: 'Publishes events through an outbox or change data capture, not a dual write',
          weight: 3,
          level: 'senior',
        },
        {
          id: 'inbox',
          text: 'Stores webhooks durably before acknowledging and processes them asynchronously',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'recovery',
          text: 'Has a recovery process for pending or unknown operations and a separate reconciliation process',
          weight: 3,
          level: 'senior',
        },
      ],
    },
    technology: {
      brief:
        'Choose concrete technologies for the store, the event transport and the provider integration, and justify each against an alternative.',
      prompts: [
        'Why this database?',
        'Polling relay or change data capture for the outbox?',
        'How do you isolate one provider from another?',
      ],
      reference:
        "- **PostgreSQL** (or another relational database) for payments: the design leans on multi-row transactions, unique constraints and check constraints, and the volume does not need more. A key-value store with conditional writes can work, but several invariants then move into application code.\n- **Kafka** for events, keyed by payment id so that the events of one payment stay in order for consumers. A queue such as RabbitMQ is sufficient if there are few consumers and no need to replay.\n- **Outbox relay:** a polling publisher is simple and usually adequate up to a few thousand events per second (an order of magnitude, not a benchmark); log-based change data capture has lower latency and no polling load, at the price of running a connector. Both deliver **at least once**, so consumers deduplicate on event id.\n- **Provider adapters** behind one internal interface, each with its own connection pool, timeout, concurrency limit and circuit breaker, so that a slow provider cannot exhaust resources used by the other.\n- **Object storage** for settlement files, kept unmodified for audit.\n- Tokenization by the provider's hosted fields; a network token or an independent vault only if provider portability justifies the extra PCI scope and cost.",
      rubric: [
        {
          id: 'relational',
          text: 'Justifies the relational store by the constraints and transactions the design relies on',
          weight: 2,
          level: 'must',
        },
        {
          id: 'ordering-key',
          text: 'Keys events by payment so per-payment order is preserved',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'relay-choice',
          text: 'Compares polling relay with change data capture and notes both are at-least-once',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'bulkheads',
          text: 'Isolates providers with separate pools, limits and breakers',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    scaling: {
      brief: 'Explain how the design scales and what fails first as volume grows.',
      prompts: [
        'What is the first bottleneck at ten times the volume?',
        'How do you keep tables and indexes manageable over years?',
        'What limits come from the providers rather than from you?',
      ],
      reference:
        'The payment service is stateless and scales horizontally; its real limit is concurrent provider calls, bounded per provider. **Provider rate limits** are an external ceiling: exceed them and you receive throttling errors, so the service needs its own limiter and a queue for work that can wait (captures, refunds).\n\nThe database scales a long way vertically for this workload. Keep it healthy by **partitioning** the history and event tables by creation month, keeping hot indexes small, and moving old partitions to cheaper storage. A unique key on a partitioned table must include the partition column, so tables whose uniqueness must hold across months (idempotency keys, the webhook inbox) stay unpartitioned and are expired by batched deletes. Read traffic (status polling, support tools, reports) goes to replicas. If one primary is truly outgrown, shard by merchant or payment id: a payment and all of its operations, keys and outbox rows must stay on one shard so that the local transaction still covers them.\n\nA second provider adds capacity and resilience for **new** payments. It never helps with an operation already sent to the first one.',
      rubric: [
        {
          id: 'provider-limits',
          text: 'Identifies provider latency and rate limits as the practical ceiling',
          weight: 2,
          level: 'must',
        },
        {
          id: 'partitioning',
          text: 'Partitions by time and expires keys to bound table and index size',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'shard-boundary',
          text: 'If sharding, keeps a payment and its related rows in one shard',
          weight: 2,
          level: 'staff',
        },
        {
          id: 'queue-deferrable',
          text: 'Queues deferrable operations instead of sizing everything for the peak',
          weight: 1,
          level: 'senior',
        },
      ],
    },
    consistency: {
      brief:
        'State the consistency model: what is transactional, what is eventual, and how "exactly once" is achieved across a boundary that offers no transactions.',
      prompts: [
        'What can you do atomically, and what can you not?',
        'After a timeout, how do you decide between retrying, querying and giving up?',
        'How do you handle webhooks that arrive twice or out of order?',
      ],
      reference:
        "There is **no transaction spanning our database and the provider**. Everything follows from that. Inside the database, a state change, its history row, the idempotency record and the outbox row are atomic. Across the boundary, the design builds one *business effect* per operation from at-least-once attempts plus deduplication on both sides, where the provider deduplicates on the key; otherwise reconciliation detects and corrects a duplicate:\n\n- **Towards the provider:** every operation carries a stable provider idempotency key derived from the operation id. Re-sending the *same* operation with the *same* key is safe where the provider supports it. Sending it again with a new key is a second charge.\n- **After a timeout** the outcome is unknown: the request may never have arrived, or may have succeeded. The operation becomes `UNKNOWN`. Resolution order: **query** the provider by key or reference; if it reports a result, record it; if it reports nothing after the provider's stated consistency window, a retry with the same key and identical parameters is safe while the key is within the provider's idempotency retention (Stripe keeps keys for at least 24 hours); after that, resolve only by query or reconciliation, never by re-sending. Some providers replay a stored error for a same-key retry (Stripe does for a 500), so a retry after a provider error may return that error again, and the query decides; if the provider offers neither idempotency nor a reliable query, leave it for **reconciliation** and a human. Never blind-retry a charge.\n- **Webhooks** are deduplicated on the provider event id and applied through the state machine as conditional transitions, so a duplicate changes nothing. Order is not trusted: a webhook that does not apply to the current state is either stale (ignore it) or early (park and retry it), and when in doubt the service fetches the current object from the provider and treats that as the truth.\n- **Towards consumers:** the outbox delivers at least once; consumers deduplicate on event id.\n\nReconciliation is the final consistency mechanism, the one that still works when every other one had a bug.",
      rubric: [
        {
          id: 'no-distributed-tx',
          text: 'States that no transaction spans the database and the provider and designs for it',
          weight: 3,
          level: 'must',
        },
        {
          id: 'stable-key',
          text: 'Uses a stable per-operation key towards the provider so a retry cannot become a second charge',
          weight: 3,
          level: 'must',
        },
        {
          id: 'query-then-reconcile',
          text: 'Resolves unknown outcomes by querying first and reconciling last, never by blind retry',
          weight: 3,
          level: 'senior',
        },
        {
          id: 'webhook-order',
          text: 'Deduplicates webhooks and does not rely on their order',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'effect-not-delivery',
          text: 'Explains one business effect per operation, built from at-least-once delivery plus deduplication',
          weight: 2,
          level: 'staff',
        },
      ],
    },
    failure: {
      brief:
        'Walk through the failure modes: at each point where the process or a dependency can fail, say what state remains and what repairs it.',
      prompts: [
        'The service crashes after the provider accepted a capture but before the result was stored: what now?',
        'The provider is slow rather than down: what happens to checkout?',
        'Kafka is unavailable for ten minutes: what is lost?',
      ],
      reference:
        "- **Crash before the provider call:** a pending operation exists and nothing happened at the provider. The recovery worker queries, finds nothing, and either re-sends with the same key (within the provider's key retention) or marks it failed.\n- **Crash after the provider call, before the commit:** a pending operation exists and the provider has acted. The recovery worker queries and records the result. The caller's retry with the same idempotency key attaches to the same operation.\n- **Provider slow:** timeouts bound each call; a concurrency limit and circuit breaker per provider stop slow calls from occupying every thread. New payments can route to the other provider when the card can be charged there: a card newly entered through that provider's hosted fields, or a provider-neutral network token. A saved card tokenized by A cannot be charged at B. Calls that timed out are `UNKNOWN`, not failed.\n- **Provider down:** fail fast for new authorizations, or route those whose cards can be charged elsewhere; queue captures and refunds, which are not urgent to the minute.\n- **Kafka unavailable:** nothing is lost, because events wait in the outbox. Downstream services are late, and outbox age is the alert.\n- **Webhook endpoint down:** providers retry for hours or days; the recovery worker and reconciliation cover whatever is never redelivered.\n- **Database primary fails:** promote the synchronous standby; in-flight operations appear as pending and are resolved by the recovery worker.\n- **Authorization expires** before capture: the capture fails cleanly, and the order service must be told.",
      rubric: [
        {
          id: 'crash-windows',
          text: 'Analyses crashes on both sides of the provider call and names what repairs each',
          weight: 3,
          level: 'must',
        },
        {
          id: 'slow-provider',
          text: 'Bounds slow providers with timeouts, concurrency limits and breakers',
          weight: 2,
          level: 'must',
        },
        {
          id: 'outbox-buffer',
          text: 'Recognises the outbox as the buffer when the broker is unavailable',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'no-failover-of-operation',
          text: 'Does not move an operation with unknown outcome to another provider',
          weight: 2,
          level: 'staff',
        },
      ],
    },
    security: {
      brief: 'Cover card-data handling and PCI scope, the trust you place in incoming webhooks, and abuse of refunds.',
      prompts: [
        'Where does the card number travel, and what does that do to your PCI scope?',
        'How do you know a webhook is really from the provider?',
        'Which operations need stronger authorization?',
      ],
      reference:
        "- **PCI scope reduction through tokenization:** the card number and security code are entered into the provider's hosted fields or page and go straight to the provider. The platform stores and transmits only tokens. Systems that never see card data need far fewer PCI DSS controls than systems that store, process or transmit it. Scope is a design input: one service that logs a raw card number pulls itself and its neighbours into scope.\n- **Webhooks:** verify the provider's signature over the raw body, reject old timestamps to limit replay, and treat the payload as a hint: for anything that moves money, confirm by fetching the object from the provider.\n- **Provider credentials** live in a secrets manager, are rotated, and are separate per environment and per provider.\n- **Authorization:** callers act only on their own merchant's payments. Refunds are the fraud-prone operation: limit them to the captured amount (a database constraint), add per-user limits, and require a second approval above a threshold.\n- **Idempotency keys are scoped per caller**, so one tenant cannot replay or probe another tenant's responses.\n- **Logs and events** never contain card data or full tokens; the payment history is append-only and access to it is audited.\n- TLS everywhere, encryption at rest, and no direct network path from the internet to the database.",
      rubric: [
        {
          id: 'pci-scope',
          text: 'Keeps card data out of the platform with provider-side tokenization and explains the effect on PCI scope',
          weight: 3,
          level: 'must',
        },
        { id: 'webhook-auth', text: 'Verifies webhook signatures and guards against replay', weight: 2, level: 'must' },
        { id: 'refund-controls', text: 'Adds limits and approvals to refunds', weight: 2, level: 'senior' },
        { id: 'key-scope', text: 'Scopes idempotency keys and payment access per caller', weight: 1, level: 'senior' },
        {
          id: 'verify-by-fetch',
          text: 'Confirms money-moving webhooks by fetching from the provider',
          weight: 1,
          level: 'staff',
        },
      ],
    },
    monitoring: {
      brief: 'Say what you would measure and alert on. Include business signals, not only technical ones.',
      prompts: [
        'Which signal tells you money is stuck?',
        'Which signal tells you a provider is degrading before it fails?',
        'What does reconciliation report?',
      ],
      reference:
        '- **Stuck money:** number and age of operations in `PENDING` or `UNKNOWN`, by provider. An operation unresolved for longer than a few minutes is a page.\n- **Provider health:** latency percentiles, timeout rate, error rate and breaker state per provider and per operation type.\n- **Business rates:** authorization approval rate per provider and card type. A sudden drop is usually an integration or provider problem long before it shows as errors.\n- **Outbox:** age of the oldest unpublished row. **Inbox:** age of the oldest unprocessed webhook, and the rate of webhooks that did not apply to the current state.\n- **Idempotency:** replay rate and mismatched-body rejections, which reveal buggy callers.\n- **Reconciliation:** count and value of unmatched items in each direction (at the provider but not ours; ours but not at the provider; amount mismatches), with an alert when anything stays unmatched past a deadline.\n- Traces that carry the payment id and operation id from the API through the provider call to the published event.',
      rubric: [
        { id: 'stuck', text: 'Monitors the age of pending and unknown operations', weight: 3, level: 'must' },
        {
          id: 'provider-health',
          text: 'Tracks provider latency, timeouts and breaker state per provider',
          weight: 2,
          level: 'must',
        },
        { id: 'approval-rate', text: 'Watches approval rate as a business health signal', weight: 2, level: 'senior' },
        { id: 'lags', text: 'Alerts on outbox and inbox age', weight: 2, level: 'senior' },
        {
          id: 'recon-breaks',
          text: 'Reports reconciliation breaks by direction and value, with a deadline',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    cost: {
      brief:
        'Discuss what this design costs to build and run, and where a simpler or a more elaborate design would be the better choice.',
      prompts: [
        'What would you leave out for a small merchant with one provider?',
        'What does a second provider really cost?',
        'Where is the cost of being wrong highest?',
      ],
      reference:
        "Infrastructure is cheap here: a replicated database, a small broker and a handful of instances. The cost is in **engineering and operations**: the recovery worker, reconciliation, provider adapters and the on-call knowledge to handle breaks.\n\nA small business with one provider can use the provider's hosted checkout, keep a single payments table, process webhooks idempotently and skip the broker. What it should not skip is the idempotency key, the intent record and at least a simple daily reconciliation, because those are what bound the cost of an error.\n\nA second provider buys negotiating power and resilience for new payments, and costs a second integration, a second reconciliation format, routing logic and doubled testing. An independent card vault adds portability and brings card data, and PCI scope, back in-house.\n\nThe expensive failure is not downtime. It is a double charge or a missing one: refunds, support time, chargebacks, and loss of trust. Spend where that risk is.",
      rubric: [
        {
          id: 'simpler',
          text: 'Describes a simpler design for small scale and what it must still keep',
          weight: 2,
          level: 'must',
        },
        {
          id: 'second-provider',
          text: 'Accounts for the full cost of multi-provider support',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'error-cost',
          text: 'Frames cost around the price of incorrect charges, not only infrastructure',
          weight: 2,
          level: 'staff',
        },
      ],
    },
  },

  capacity: {
    givens: [
      { label: 'Payments per day', value: '2,000,000' },
      { label: 'Peak factor over the daily average', value: '5' },
      { label: 'Average provider response time', value: '800 ms (a planning figure at the slow end of the normal 300 to 800 ms)' },
      { label: 'Timeout on a provider call', value: '10 seconds' },
      { label: 'Stored per payment', value: '1 KB payment row plus 6 history rows of 0.5 KB each' },
      {
        label: 'Mutating API calls per payment',
        value: '3, each with an idempotency key record of 300 bytes kept for 24 hours',
      },
    ],
    steps: [
      {
        id: 'peak-rate',
        prompt: 'How many payments per second arrive at peak?',
        unit: 'payments/second',
        expected: 116,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked: '2,000,000 / 86,400 seconds ≈ 23.1 payments/second on average. × 5 ≈ **116 payments/second** at peak.',
      },
      {
        id: 'in-flight-normal',
        prompt:
          'At peak, counting one authorize call per payment and the provider answering in 800 ms (the slow end of its normal 300 to 800 ms range), how many provider calls are in flight at any moment?',
        unit: 'concurrent calls',
        expected: 93,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked:
          'In-flight calls = arrival rate × duration = 116 per second × 0.8 seconds = 92.8 ≈ **93 concurrent calls**.',
      },
      {
        id: 'in-flight-degraded',
        prompt:
          'The provider degrades and every call runs into the 10-second timeout. How many calls are in flight at peak?',
        unit: 'concurrent calls',
        expected: 1160,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked:
          '116 per second × 10 seconds = **1,160 concurrent calls**, more than twelve times the normal figure. A thread pool or connection pool sized for the normal case is exhausted within seconds, which is why each provider needs its own concurrency limit and a circuit breaker.',
      },
      {
        id: 'storage-year',
        prompt: 'How much storage do one year of payments and their history rows need, before indexes and replicas?',
        unit: 'TB',
        expected: 2.92,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked:
          'Per payment: 1 KB + 6 × 0.5 KB = 4 KB. Per year: 2,000,000 × 365 = 730,000,000 payments × 4 KB = 2,920,000,000 KB = **2.92 TB**. Partition by month; one relational database handles this.',
      },
      {
        id: 'idempotency-store',
        prompt: 'How much space do the idempotency key records occupy with 24-hour retention?',
        unit: 'GB',
        expected: 1.8,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked:
          '2,000,000 payments × 3 calls = 6,000,000 keys × 300 bytes = 1,800,000,000 bytes = **1.8 GB**. Small enough to keep in the payment database, so the key and the payment change commit together.',
      },
    ],
  },

  variants: [
    {
      id: 'sync-authorize-outbox',
      title: 'Synchronous authorize with intent records, outbox and recovery worker',
      graph: {
        nodes: [
          { id: 'client', kind: 'client', label: 'Checkout and order service', pos: [0, 240] },
          { id: 'gw', kind: 'api-gateway', label: 'API gateway', instances: 2, pos: [220, 240] },
          { id: 'pay', kind: 'service', label: 'Payment service', instances: 6, pos: [440, 240] },
          { id: 'psp', kind: 'external', label: 'Payment providers (hosted fields, API, webhooks)', pos: [440, 0] },
          {
            id: 'db',
            kind: 'sql-db',
            label: 'Payments DB (payments, operations, keys, inbox, outbox)',
            pos: [660, 240],
          },
          { id: 'standby', kind: 'replica', label: 'Synchronous standby', pos: [880, 240] },
          {
            id: 'recovery',
            kind: 'worker',
            label: 'Recovery worker (pending and unknown operations)',
            instances: 2,
            pos: [660, 0],
          },
          { id: 'relay', kind: 'worker', label: 'Outbox relay', instances: 2, pos: [660, 360] },
          { id: 'events', kind: 'kafka', label: 'Payment events', instances: 3, pos: [880, 360] },
          { id: 'consumers', kind: 'service', label: 'Order service, ledger, notifications', pos: [1100, 360] },
          { id: 'recon', kind: 'worker', label: 'Reconciliation worker', pos: [660, 480] },
          { id: 'files', kind: 'object-storage', label: 'Settlement files', pos: [880, 480] },
          { id: 'mon', kind: 'monitoring', label: 'Metrics and alerts', pos: [440, 480] },
        ],
        edges: [
          { id: 'e1', from: 'client', to: 'gw', kind: 'sync', label: 'token + idempotency key' },
          { id: 'e2', from: 'client', to: 'psp', kind: 'sync', label: 'card number to hosted fields, token back' },
          { id: 'e3', from: 'gw', to: 'pay', kind: 'sync' },
          { id: 'e4', from: 'pay', to: 'db', kind: 'sync', label: 'intent, then result + outbox' },
          { id: 'e5', from: 'pay', to: 'psp', kind: 'sync', label: 'authorize / capture / refund with operation key' },
          { id: 'e6', from: 'psp', to: 'gw', kind: 'sync', label: 'signed webhooks' },
          { id: 'e7', from: 'db', to: 'standby', kind: 'replication', label: 'synchronous' },
          { id: 'e8', from: 'recovery', to: 'db', kind: 'sync', label: 'find stale operations' },
          { id: 'e9', from: 'recovery', to: 'psp', kind: 'sync', label: 'query by key' },
          { id: 'e10', from: 'relay', to: 'db', kind: 'sync', label: 'poll outbox' },
          { id: 'e11', from: 'relay', to: 'events', kind: 'async-publish' },
          { id: 'e12', from: 'events', to: 'consumers', kind: 'consume', label: 'deduplicate on event id' },
          { id: 'e13', from: 'recon', to: 'files', kind: 'sync', label: 'read daily files' },
          { id: 'e14', from: 'recon', to: 'db', kind: 'sync', label: 'match and record breaks' },
          { id: 'e15', from: 'mon', to: 'pay', kind: 'observes' },
          { id: 'e16', from: 'mon', to: 'relay', kind: 'observes' },
          { id: 'e17', from: 'mon', to: 'recon', kind: 'observes' },
        ],
      },
      whenToPrefer:
        'Checkout needs an immediate answer and the provider normally responds within a second. This is the usual starting point: one service, one database, and background workers that repair whatever the request path leaves unfinished.',
      tradeoffs:
        'Request threads are tied to provider latency, so the service depends on strict timeouts, concurrency limits and breakers. The polling relay adds a short delay to events and a steady query load. The recovery worker and the request path can both act on one operation, so every transition has to be a conditional update.',
    },
    {
      id: 'async-command-pipeline',
      title: 'Accept, queue and process asynchronously',
      graph: {
        nodes: [
          { id: 'client', kind: 'client', label: 'Checkout and order service', pos: [0, 240] },
          { id: 'gw', kind: 'api-gateway', label: 'API gateway', instances: 2, pos: [220, 240] },
          {
            id: 'api',
            kind: 'service',
            label: 'Payment API (accepts, answers PROCESSING)',
            instances: 4,
            pos: [440, 240],
          },
          { id: 'db', kind: 'sql-db', label: 'Payments DB with outbox', pos: [660, 240] },
          { id: 'standby', kind: 'replica', label: 'Synchronous standby', pos: [880, 240] },
          { id: 'cdc', kind: 'worker', label: 'Outbox relay', pos: [660, 360] },
          {
            id: 'bus',
            kind: 'kafka',
            label: 'Commands and events, keyed by payment id',
            instances: 3,
            pos: [880, 360],
          },
          { id: 'exec', kind: 'worker', label: 'Provider workers', instances: 8, pos: [880, 120] },
          { id: 'psp', kind: 'external', label: 'Payment providers', pos: [660, 0] },
          { id: 'consumers', kind: 'service', label: 'Order service, ledger', pos: [1100, 360] },
          { id: 'mon', kind: 'monitoring', label: 'Metrics and alerts', pos: [440, 480] },
        ],
        edges: [
          { id: 'e1', from: 'client', to: 'gw', kind: 'sync' },
          { id: 'e2', from: 'client', to: 'psp', kind: 'sync', label: 'tokenize' },
          { id: 'e3', from: 'gw', to: 'api', kind: 'sync' },
          { id: 'e4', from: 'api', to: 'db', kind: 'sync', label: 'operation + outbox command' },
          { id: 'e5', from: 'db', to: 'standby', kind: 'replication', label: 'synchronous' },
          { id: 'e6', from: 'cdc', to: 'db', kind: 'sync' },
          { id: 'e7', from: 'cdc', to: 'bus', kind: 'async-publish' },
          { id: 'e8', from: 'bus', to: 'exec', kind: 'consume', label: 'partitioned by payment id (per-payment order)' },
          { id: 'e9', from: 'exec', to: 'psp', kind: 'sync', label: 'call with operation key' },
          { id: 'e10', from: 'exec', to: 'db', kind: 'sync', label: 'result + outbox event' },
          { id: 'e11', from: 'psp', to: 'gw', kind: 'sync', label: 'webhooks' },
          { id: 'e12', from: 'bus', to: 'consumers', kind: 'consume' },
          { id: 'e13', from: 'mon', to: 'exec', kind: 'observes' },
          { id: 'e14', from: 'mon', to: 'bus', kind: 'observes' },
        ],
      },
      whenToPrefer:
        'Provider latency is highly variable, traffic arrives in sharp spikes that should be absorbed, or most operations are captures, refunds and batch work that nobody waits for. Also a natural fit when the caller is another backend that already works with callbacks.',
      tradeoffs:
        'The caller always sees PROCESSING first and must poll or listen for the result, which makes interactive checkout slower and more complex. Per-payment ordering now depends on partition keys. A retried command is redelivered by the broker, so the workers need exactly the same intent records and provider keys as the synchronous design; the queue removes none of that work.',
    },
    {
      id: 'orchestrator-adapters-cdc',
      title: 'Payment orchestrator with provider adapter services and change data capture',
      graph: {
        nodes: [
          { id: 'client', kind: 'client', label: 'Checkout and order service', pos: [0, 240] },
          { id: 'gw', kind: 'api-gateway', label: 'API gateway', instances: 2, pos: [220, 240] },
          {
            id: 'orch',
            kind: 'service',
            label: 'Payment orchestrator (state machine, routing)',
            instances: 6,
            pos: [440, 240],
          },
          { id: 'adapter-a', kind: 'service', label: 'Adapter: provider A', instances: 3, pos: [660, 0] },
          { id: 'adapter-b', kind: 'service', label: 'Adapter: provider B', instances: 3, pos: [660, 120] },
          { id: 'psp', kind: 'external', label: 'Providers A and B', pos: [880, 0] },
          { id: 'db', kind: 'sql-db', label: 'Payments DB with outbox table', pos: [660, 240] },
          { id: 'standby', kind: 'replica', label: 'Synchronous standby', pos: [880, 240] },
          { id: 'events', kind: 'kafka', label: 'Payment events', instances: 3, pos: [880, 360] },
          { id: 'consumers', kind: 'service', label: 'Order service, ledger', pos: [1100, 360] },
          { id: 'recon', kind: 'worker', label: 'Recovery and reconciliation workers', instances: 2, pos: [660, 480] },
          { id: 'files', kind: 'object-storage', label: 'Settlement files', pos: [880, 480] },
          { id: 'mon', kind: 'monitoring', label: 'Metrics and alerts', pos: [440, 480] },
        ],
        edges: [
          { id: 'e1', from: 'client', to: 'gw', kind: 'sync' },
          { id: 'e2', from: 'client', to: 'psp', kind: 'sync', label: 'tokenize' },
          { id: 'e3', from: 'gw', to: 'orch', kind: 'sync' },
          { id: 'e4', from: 'orch', to: 'db', kind: 'sync' },
          { id: 'e5', from: 'orch', to: 'adapter-a', kind: 'sync' },
          { id: 'e6', from: 'orch', to: 'adapter-b', kind: 'sync' },
          { id: 'e7', from: 'adapter-a', to: 'psp', kind: 'sync' },
          { id: 'e8', from: 'adapter-b', to: 'psp', kind: 'sync' },
          { id: 'e9', from: 'psp', to: 'gw', kind: 'sync', label: 'webhooks' },
          { id: 'e10', from: 'db', to: 'standby', kind: 'replication', label: 'synchronous' },
          { id: 'e11', from: 'db', to: 'events', kind: 'cdc', label: 'outbox table via log-based capture' },
          { id: 'e12', from: 'events', to: 'consumers', kind: 'consume' },
          { id: 'e13', from: 'recon', to: 'db', kind: 'sync' },
          { id: 'e14', from: 'recon', to: 'files', kind: 'sync' },
          { id: 'e15', from: 'recon', to: 'adapter-a', kind: 'sync', label: 'status queries' },
          { id: 'e19', from: 'recon', to: 'adapter-b', kind: 'sync', label: 'status queries' },
          { id: 'e16', from: 'mon', to: 'orch', kind: 'observes' },
          { id: 'e17', from: 'mon', to: 'adapter-a', kind: 'observes' },
          { id: 'e18', from: 'mon', to: 'adapter-b', kind: 'observes' },
        ],
      },
      whenToPrefer:
        'Several providers with different protocols, separate teams owning integrations, or routing rules (cost, approval rate, region) that change often. Each adapter deploys, scales and fails independently, and change data capture removes the polling relay.',
      tradeoffs:
        'One more network hop on the critical path and more services to run. The orchestrator must still own the operation record and its key; an adapter that retries on its own initiative reintroduces double charges. Routing may send a new payment to the healthy provider, but must never re-send an operation with an unknown outcome to a different one. Change data capture adds a connector whose lag and restarts need their own monitoring.',
    },
  ],

  checks: [
    {
      id: 'system-of-record',
      title: 'A durable database is the system of record for payments',
      check: { t: 'count', sel: { kind: ['sql-db', 'nosql-db'] }, min: 1 },
      severity: 'required',
      rationale:
        'Payment state, intent records and idempotency keys must survive restarts. Holding them in memory, a cache or only in a message log leaves no place to enforce uniqueness and legal transitions.',
    },
    {
      id: 'service-owns-store',
      title: 'A service reads and writes the payment store',
      check: { t: 'edge', from: { kind: 'service' }, to: { kind: ['sql-db', 'nosql-db'] } },
      severity: 'required',
      rationale:
        'The component that decides on a payment has to record its intent and the result in the system of record.',
    },
    {
      id: 'provider-integrated',
      title: 'The payment provider is called by a service or a worker',
      check: { t: 'edge', from: { kind: ['service', 'worker'] }, to: { kind: 'external' } },
      severity: 'required',
      rationale:
        'Authorizations, captures and refunds are executed by an external provider. Something inside the platform must own that call, its timeout and its idempotency key.',
    },
    {
      id: 'no-client-store',
      title: 'Clients do not reach the database or the broker directly',
      check: {
        t: 'no-edge',
        from: { kind: 'client' },
        to: { kind: ['sql-db', 'nosql-db', 'replica', 'kafka', 'rabbitmq'] },
      },
      severity: 'anti-pattern',
      rationale:
        'Payment state changes only through the service that enforces idempotency and the state machine. A direct path around it cannot be audited or constrained.',
    },
    {
      id: 'background-repair',
      title: 'A background worker exists for recovery and reconciliation',
      check: { t: 'count', sel: { kind: 'worker' }, min: 1 },
      severity: 'recommended',
      rationale:
        'An operation whose provider call timed out has to be resolved after the request has ended, and settlement files are compared in batch. If you run these as scheduled jobs inside a service, mark this check as handled differently.',
    },
    {
      id: 'events-via-relay',
      title: 'Events reach the broker through an outbox relay or change data capture',
      check: {
        t: 'any',
        of: [
          { t: 'edge', from: { kind: 'worker' }, to: { kind: ['kafka', 'rabbitmq'] }, kinds: ['async-publish'] },
          { t: 'edge', from: { kind: ['sql-db', 'nosql-db'] }, to: { kind: ['kafka', 'rabbitmq'] }, kinds: ['cdc'] },
        ],
      },
      severity: 'recommended',
      rationale:
        'Committing to the database and then publishing from the request handler is a dual write: a crash between the two loses the event. Publishing from committed rows closes that gap. A relay thread inside the service is equivalent; the diagram cannot show it.',
    },
    {
      id: 'store-redundant',
      title: 'The payment database is replicated',
      check: { t: 'redundant', sel: { kind: ['sql-db', 'nosql-db'] } },
      severity: 'recommended',
      rationale: 'A single copy of payment records means a disk failure loses the knowledge of who was charged.',
    },
    {
      id: 'observed',
      title: 'Monitoring is part of the design',
      check: { t: 'count', sel: { kind: 'monitoring' }, min: 1 },
      severity: 'recommended',
      rationale: 'Stuck operations, outbox lag and reconciliation breaks are silent until someone measures them.',
    },
  ],

  injections: [
    {
      id: 'duplicate-webhooks-and-events',
      kind: 'duplicate-financial-events',
      narrative:
        'After a provider incident, the provider replays six hours of webhooks. Your service receives `capture.succeeded` for the same capture two or three times, and for some payments the `refund.succeeded` webhook arrives before the `capture.succeeded` it logically follows. In the same hour the outbox relay restarts and republishes a batch of `PaymentCaptured` events that the ledger had already consumed.',
      ask: 'Follow one duplicated webhook and one republished event through your design. Where exactly is each one absorbed, and what stops a second ledger posting or a second seller notification? What do you do with the refund webhook that arrived early?',
      reference:
        "Three independent defences, one per hop:\n\n1. **Inbox deduplication.** The webhook is inserted into `webhook_inbox` under a unique (provider, provider event id). A replay hits the constraint and is acknowledged with 200 without further work. Acknowledge duplicates: an error response makes the provider retry for longer.\n2. **Conditional transitions.** Even a duplicate with a *different* event id (providers do this) applies as `UPDATE ... WHERE` the operation is still pending. Zero rows affected means it was already applied: no history row, no outbox row.\n3. **Consumer deduplication.** Republished events carry the same event id. The ledger posts with a unique key derived from the payment operation id, so the second posting is rejected as a duplicate and treated as success.\n\n**Out of order:** the service does not rely on arrival order or on provider timestamps alone. The early refund webhook does not apply to the current state, so it is parked and retried with backoff, or, more robustly, the handler fetches the current payment and refund objects from the provider and applies what the provider says is true now. After that the late capture webhook is a no-op.\n\nKafka's idempotent producer and transactions do not help with either hop: they cover only writes within Kafka, not the provider-to-us webhook and not the side effects in the ledger's database.",
      rubric: [
        {
          id: 'inbox-unique',
          text: 'Deduplicates webhooks with a unique constraint on the provider event id, in durable storage',
          weight: 3,
          level: 'must',
        },
        {
          id: 'conditional',
          text: 'Makes state transitions conditional so a repeated message changes nothing',
          weight: 3,
          level: 'must',
        },
        {
          id: 'consumer-dedupe',
          text: 'Requires downstream consumers to deduplicate on a stable event or operation id',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'out-of-order',
          text: 'Handles the early webhook by parking it or by fetching current state from the provider',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'ack-duplicates',
          text: 'Acknowledges duplicates with success so the provider stops retrying',
          weight: 1,
          level: 'staff',
        },
      ],
      wrongTurns: [
        {
          text: 'Remember recently seen event ids in a cache with a one-hour expiry',
          why: 'The replay covers six hours, and a cache can lose entries on restart. Deduplication that protects money needs a durable unique constraint, not a time window.',
        },
        {
          text: 'Order webhooks by the provider timestamp and drop anything older than the last one applied',
          why: 'Timestamps from the provider can tie or be skewed, and a late event may be the only notice of a real capture. Dropping it loses money movement; apply by state, not by clock.',
        },
        {
          text: 'Enable exactly-once semantics in Kafka and consider duplicates solved',
          why: "That protects reads and writes inside Kafka. The duplicate webhook came over HTTP, and the ledger's posting is a side effect in another database.",
        },
      ],
      studio: {
        initialState:
          'Payments flow normally; webhooks are stored in an inbox with a unique provider event id, and the outbox relay publishes payment events that the ledger consumes.',
        trigger:
          'The provider replays six hours of webhooks after its own incident, some refunds arrive before their captures, and the outbox relay restarts and republishes a batch.',
        symptoms:
          '- The webhook rate is several times normal, and most inserts hit the unique constraint.\n- The rate of webhooks that do not apply to the current state rises.\n- The ledger logs duplicate posting keys.',
        components: ['Webhook endpoint and inbox', 'Payment state machine', 'Outbox relay', 'Kafka', 'Ledger consumer'],
        reasoning:
          'The invariant at risk is "one business operation has one effect". Each hop must absorb duplicates on its own: the inbox by event id, the state machine by conditional transitions, the ledger by operation id. A duplicate that changes nothing is the expected outcome, not an error.',
        mitigation:
          'Acknowledge duplicates with 200, park or re-fetch early webhooks, and watch the not-applicable rate until the replay ends.',
        correction:
          'A test that replays a day of recorded webhooks in random order against a copy of the state, and an alert on not-applicable webhooks that stay parked.',
        tradeoffs:
          "Fetching the current object from the provider for every out-of-order webhook is robust and spends the provider's rate limit; parking and retrying is cheaper and slower to converge.",
      },
    },
    {
      id: 'provider-slow',
      kind: 'slow-downstream',
      narrative:
        'Provider A does not go down; it gets slow. Its response time, normally 300 to 800 ms, rises to more than 30 seconds. Your client timeout is 10 seconds, so most authorize and capture calls to A time out. Some of those requests were processed by the provider after you stopped waiting. Buyers are refreshing the checkout page.',
      ask: 'What happens to the payment service in the first minute? What do buyers and the order service see? And what exactly do you do with each operation that timed out?',
      reference:
        '**The first minute:** in-flight calls rise from about 93 towards 1,160 (the worst case, with all traffic on A and every call running into the timeout). Without limits every request thread and outbound connection is held by provider A, and payments through provider B fail too. The design needs a **per-provider concurrency limit** (bulkhead), a **circuit breaker** that fails fast once the timeout rate crosses a threshold, and the rule that **no database connection or transaction is held during the provider call**, so the database pool is not dragged down as well.\n\n**What callers see:** for a timed-out call, `202 PROCESSING` with the payment id. The checkout shows "we are confirming your payment" and must not offer "try again", which would create a second payment. The order service waits for the event.\n\n**Each timed-out operation** is marked `UNKNOWN` and handed to the recovery worker:\n\n1. Query provider A by the operation key or reference, with backoff, because the provider is still slow.\n2. If the provider reports success or decline, record it and publish the event.\n3. If it reports no such operation after its consistency window, re-send with the **same key** while it is within the provider\'s key retention, or mark it failed if the buyer has left.\n4. If an authorization succeeded for an order that was meanwhile abandoned, **void** it so the hold on the buyer\'s card is released.\n\n**Routing:** new payments whose cards can be charged at B (newly entered cards, or network tokens) can go to provider B while the breaker for A is open. An operation already sent to A stays with A.',
      rubric: [
        {
          id: 'bulkhead',
          text: 'Limits concurrency per provider and opens a circuit breaker so one slow provider cannot exhaust the service',
          weight: 3,
          level: 'must',
        },
        {
          id: 'no-tx-across-call',
          text: 'Holds no database transaction or connection across the provider call',
          weight: 2,
          level: 'must',
        },
        {
          id: 'unknown-not-failed',
          text: 'Marks timed-out operations as unknown and reports processing to the caller',
          weight: 3,
          level: 'must',
        },
        {
          id: 'query-first',
          text: 'Resolves each unknown operation by querying, then retrying with the same key only if safe',
          weight: 3,
          level: 'senior',
        },
        {
          id: 'void-orphans',
          text: 'Voids authorizations that succeeded for abandoned orders',
          weight: 1,
          level: 'staff',
        },
        { id: 'route-new-only', text: 'Routes only new payments to the other provider', weight: 2, level: 'senior' },
      ],
      wrongTurns: [
        {
          text: 'Retry the timed-out authorize immediately against provider B',
          why: 'Provider A may have approved it. The buyer then has two holds, or two charges after capture, for one order.',
        },
        {
          text: 'Return an error and let the buyer submit the payment again',
          why: 'A new submission is a new operation with a new key. If the first one succeeded at the provider, the buyer is charged twice and the first charge is unknown to the order.',
        },
        {
          text: 'Raise the timeout to 60 seconds so fewer calls time out',
          why: 'In-flight calls grow in proportion to the timeout. This turns a provider slowdown into exhaustion of your own threads and connections, and the buyer has left long before the answer arrives.',
        },
      ],
      studio: {
        initialState:
          'About 93 provider calls in flight at peak, nearly all to provider A, which handles most payments; each provider has its own connection pool.',
        trigger:
          "Provider A's typical response time rises from 800 ms to more than 30 seconds; with a 10-second client timeout, most calls to A time out.",
        symptoms:
          '- In-flight calls to A climb toward the worst case of 1,160.\n- Request threads are exhausted, and payments through B start failing too.\n- Operations in UNKNOWN accumulate; buyers refresh checkout.',
        components: [
          'Payment service',
          'Provider A adapter and pool',
          'Provider B adapter',
          'Recovery worker',
          'Checkout',
        ],
        reasoning:
          'B failing while only A is slow means shared resources. Timeouts on A are unknown outcomes, not failures: some were processed after the client stopped waiting.',
        mitigation:
          'Open A\'s breaker, route new payments whose cards can be charged at B there, show "confirming your payment" for timed-out ones, and let the recovery worker query A with backoff.',
        correction:
          'Per-provider bulkheads and breakers, a test that slows one provider, and a checkout that never offers "pay again" for a processing payment.',
        tradeoffs:
          'A short timeout creates more unknown outcomes to resolve; a long one ties up more threads and leaves buyers waiting.',
      },
    },
    {
      id: 'primary-lost',
      kind: 'db-primary-failure',
      narrative:
        'At peak the payment database primary fails. Promotion of the standby takes about 30 seconds. At the moment of failure roughly 90 provider calls are in flight: for some the intent row was committed and the provider has since answered, for others the commit of the result was in progress.',
      ask: 'What do callers experience during those 30 seconds? After promotion, which payments are in doubt, and how does the design bring each of them to a correct final state? What would be different with asynchronous replication?',
      reference:
        '**During failover** the service cannot commit intent rows, so it must not call the provider: an operation without a durable intent could charge a buyer and leave no trace. New requests get `503` with `Retry-After`; callers retry with the **same idempotency key**.\n\n**After promotion**, with synchronous replication (commits wait for the standby to flush them, the promoted node is that synchronous standby, and the old primary is fenced) every acknowledged commit is present on the new primary. The in-flight calls fall into three groups:\n\n- Intent committed, provider answered, result not committed: the row is still `PENDING`. The recovery worker queries the provider and records the outcome.\n- Result commit was in progress and its acknowledgement was lost: the row is either updated or still pending. Both are handled, because a conditional update makes a second application a no-op.\n- Intent was never committed: the provider was never called. The caller\'s retry starts the operation normally.\n\nThe outbox relay may republish rows whose "published" marker was lost; consumers deduplicate. The old primary must be **fenced** before promotion so it cannot accept writes if it comes back.\n\n**With asynchronous replication** the last committed transactions may be missing on the new primary. A lost intent row means a charge at the provider that our database has forgotten; a lost result means a captured payment shown as pending. Reconciliation against the settlement file would eventually find both, a day later. That is why the payment store replicates synchronously, and why reconciliation exists anyway.',
      rubric: [
        {
          id: 'no-call-without-intent',
          text: 'Refuses to call the provider while intent cannot be durably recorded',
          weight: 3,
          level: 'must',
        },
        {
          id: 'retry-same-key',
          text: 'Has callers retry with the same idempotency key after the 503',
          weight: 2,
          level: 'must',
        },
        {
          id: 'pending-resolved',
          text: 'Explains how pending operations are resolved after promotion',
          weight: 3,
          level: 'senior',
        },
        {
          id: 'sync-replication',
          text: 'Explains what asynchronous replication would lose and why that is unacceptable here',
          weight: 2,
          level: 'senior',
        },
        { id: 'fencing', text: 'Fences the old primary to prevent split brain', weight: 1, level: 'staff' },
      ],
      wrongTurns: [
        {
          text: 'Keep authorizing during failover and write the records once the database is back',
          why: 'If the instance holding those results in memory dies, buyers are charged with no record at all. The intent row is what makes every other recovery step possible.',
        },
        {
          text: 'Promote the replica with the least lag from an asynchronous set to shorten the outage',
          why: 'Any acknowledged payment missing on that replica becomes a charge the platform does not know about. Thirty seconds of unavailability is cheaper.',
        },
        {
          text: 'Mark every operation that was pending at failover as failed',
          why: 'Some of them succeeded at the provider. Declaring them failed releases the order while the buyer has been charged.',
        },
      ],
      studio: {
        initialState: 'A primary with a synchronous standby; about 90 provider calls in flight at peak.',
        trigger: 'The primary fails; promotion takes about 30 seconds.',
        symptoms:
          '- Commits fail and the service answers 503 with Retry-After.\n- After promotion a batch of operations is PENDING with an older timestamp.\n- The outbox relay republishes a few events.',
        components: [
          'Payments database primary and standby',
          'Payment service',
          'Recovery worker',
          'Outbox relay',
          'Callers',
        ],
        reasoning:
          'With synchronous replication no acknowledged commit is lost, so every in-doubt operation has an intent row. The risk is acting without one, which is why the service stops calling providers while it cannot commit.',
        mitigation:
          'Refuse provider calls while intent cannot be recorded, let callers retry with the same keys, and let the recovery worker resolve pending operations after promotion.',
        correction:
          'A failover drill at peak-like load that checks the count of pending operations returns to zero and reconciliation shows no breaks.',
        tradeoffs:
          'Synchronous replication adds commit latency and makes the standby part of the write path; asynchronous replication would shorten neither the outage nor the risk enough to justify losing acknowledged records.',
      },
    },
    {
      id: 'captured-not-recorded',
      kind: 'processed-not-committed',
      narrative:
        'A payment service instance sends a capture for 129.99 EUR to the provider. The provider captures the money and returns success. Before the instance commits the result, it is killed by the orchestrator during a deploy. Two seconds later the order service, having seen its connection drop, retries the capture.',
      ask: 'Describe the state of the database and of the provider at the moment of the retry. How does the retry end with exactly one capture and a correct record? What must be true about the key sent to the provider?',
      reference:
        "At the moment of the retry the provider has one successful capture; the database has the capture operation as `PENDING` with its provider key, and an idempotency record marked in progress.\n\nThe retry arrives with the **same API idempotency key**, finds the in-progress record and the pending operation, and does not create a new operation. Two sound ways to continue:\n\n- **Resume:** once the in-progress record is older than the request timeout, so the original request has given up, re-send the capture with the **same provider key**. Within the provider's key retention, and with identical parameters, the provider recognises it and returns the original result without capturing again. Then commit the result with the outbox row.\n- **Defer:** answer `409` or `202`, and let the recovery worker, which sweeps operations pending for more than a short threshold, query the provider and record the result.\n\nEither way the result is committed by a conditional update, so if the request path and the recovery worker race, one of them changes nothing. Whichever path records the result also completes the idempotency record so later retries replay it.\n\nThe property that makes this safe: the provider key is **derived from the operation id and stored before the call**. It is stable across process restarts, retries and instances. A key generated in memory per attempt would be lost with the instance, and the retry would be a second capture.\n\nThe same pattern appears twice more in this design: the relay publishes an event and dies before marking it (republish, consumers deduplicate), and the webhook handler processes an event and dies before answering (the provider redelivers, the inbox deduplicates).",
      rubric: [
        {
          id: 'state-described',
          text: 'Correctly describes the state: captured at the provider, pending in the database',
          weight: 2,
          level: 'must',
        },
        {
          id: 'attach-to-operation',
          text: 'The retry attaches to the existing operation through the idempotency key instead of creating a new one',
          weight: 3,
          level: 'must',
        },
        {
          id: 'stable-provider-key',
          text: 'The provider key is derived from the operation, persisted before the call, and reused',
          weight: 3,
          level: 'senior',
        },
        {
          id: 'sweeper',
          text: 'A recovery sweep resolves pending operations even if no retry ever arrives',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'general-pattern',
          text: 'Recognises the same processed-but-not-recorded window in the relay and the webhook handler',
          weight: 2,
          level: 'staff',
        },
      ],
      wrongTurns: [
        {
          text: 'Put the provider call inside the database transaction so both commit or roll back together',
          why: 'A database rollback cannot undo a capture at the provider, and the transaction holds a connection and row locks for the whole call. The window still exists; it has only been hidden.',
        },
        {
          text: 'Generate a fresh provider idempotency key for each attempt',
          why: 'The provider then sees two different operations and captures twice. The key has to identify the business operation, not the HTTP attempt.',
        },
        {
          text: 'On startup, delete or fail operations left pending by the previous instance',
          why: 'A pending row is the only evidence that the provider may have moved money. Removing it converts a recoverable state into a reconciliation break.',
        },
      ],
      studio: {
        initialState:
          'A capture operation is PENDING with its provider key stored; the provider has captured 129.99 EUR.',
        trigger:
          'The instance is killed before committing the result, and the order service retries the capture with the same idempotency key.',
        symptoms:
          "- An idempotency record in progress and a pending operation older than the request timeout.\n- No PaymentCaptured event, although the provider's dashboard shows the capture.",
        components: [
          'Payment service instances',
          'Idempotency records',
          'Payment operations',
          'Provider',
          'Recovery worker',
        ],
        reasoning:
          'Whether the retry is safe depends entirely on the key the provider sees. A key derived from the operation id and stored before the call makes a resend return the original result; a key made per attempt makes it a second capture.',
        mitigation:
          'Resume with the same provider key, or defer to the recovery worker; commit the result by conditional update so a race between them is harmless.',
        correction:
          'Graceful shutdown that drains in-flight provider calls, and a test that kills an instance between the provider call and the commit.',
        tradeoffs:
          'Resuming on the request path answers the caller sooner; deferring to the worker keeps one place that resolves uncertainty.',
      },
    },
    {
      id: 'provider-migration',
      kind: 'incompatible-migration',
      narrative:
        'The marketplace is moving its main traffic from provider A to provider B over three months. Saved cards are tokens issued by A, which B cannot charge. The plan routes new checkouts to B by merchant, in batches. In the second week, a seller in a migrated batch ships an order that was authorized at A two days earlier; the capture is sent to B, which rejects it as unknown. Separately, a refund for a payment that was authorized and captured at A before the switch is sent to B as well.',
      ask: 'What went wrong in the routing? Design the migration: what is routed by what, how saved cards move, how you verify each batch, when you stop, and what a rollback can and cannot undo.',
      reference:
        "**Routing by merchant is right for new payments and wrong for existing ones.** For new payments the routing key is the merchant and the card: a saved card tokenized by A stays on A until it is migrated. An authorization, its captures, voids and refunds belong to the provider that created them, forever. The provider is recorded on the payment and every follow-up operation is sent there, whatever the current routing says. Both failures in the narrative are the same bug.\n\n**Saved cards:** A's tokens are useless at B. The options are a provider-to-provider token migration (usually arranged between the providers under PCI rules, with a mapping file of old to new tokens), network tokens that both can use, or re-collecting the card at the buyer's next checkout. Until a card is migrated, its payments stay on A.\n\n**A safe migration:**\n\n- **Record the provider per payment** and route follow-up operations by that, not by the routing table. Add a check that rejects any capture or refund whose provider differs from the payment's.\n- **Batches of merchants**, starting with low volume, each kept on B for a stated period while comparing approval rate, latency, decline reasons and reconciliation breaks with the same merchants' history on A.\n- **Stop criteria** written down before starting: an approval rate drop beyond a threshold, any reconciliation break not explained within a day, any follow-up operation routed to the wrong provider.\n- **Reconciliation on both sides** for the whole migration, since money moves at both providers at once.\n- A provider adapter per provider, already in the design, is what makes the switch a routing change rather than a rewrite.\n\n**Rollback** routes new payments back to A. It cannot move payments made at B: they are captured, refunded and reconciled at B until they are closed, which can take months because of refunds and disputes. B's integration therefore runs until the last of them is closed.",
      rubric: [
        {
          id: 'owner-provider',
          text: 'Sends every follow-up operation to the provider that holds the payment, whatever the current routing',
          weight: 3,
          level: 'must',
        },
        {
          id: 'tokens',
          text: 'Recognises that saved-card tokens are provider-specific and states how cards move',
          weight: 2,
          level: 'must',
        },
        {
          id: 'batches-stop',
          text: 'Migrates in batches with comparison against history and written stop criteria',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'dual-recon',
          text: 'Reconciles at both providers for the whole migration',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'rollback-limits',
          text: 'States that rollback affects only new payments and that the old provider stays integrated until its payments close',
          weight: 2,
          level: 'staff',
        },
      ],
      wrongTurns: [
        {
          text: 'Switch all traffic to provider B on one night',
          why: 'Every saved card still belongs to A, so returning buyers fail, and any problem with B affects every merchant at once with nothing to compare against.',
        },
        {
          text: "Route captures and refunds by the merchant's current provider",
          why: 'That is the bug in the narrative. The provider that authorized a payment is the only one that can capture or refund it.',
        },
        {
          text: 'Decommission provider A once new traffic is on B',
          why: "Refunds and disputes for A's payments keep arriving for months, and A's settlement files still have to be reconciled.",
        },
      ],
      studio: {
        initialState:
          'All merchants on provider A. Routing is a table from merchant to provider, read for every operation. Saved cards are A tokens.',
        trigger:
          'A batch of merchants is switched to B; follow-up operations for their payments authorized at A are routed to B as well.',
        symptoms:
          "- Captures and refunds rejected by B as unknown references.\n- Orders shipped without a capture; refund requests stuck.\n- B's reconciliation shows refunds with no matching capture.",
        components: [
          'Routing table',
          'Payment service',
          'Provider A and B adapters',
          'Saved-card tokens',
          'Reconciliation for both providers',
        ],
        reasoning:
          "Rejections only for payments created before the switch point at routing by merchant instead of by payment. The invariant is that a payment's operations go to the provider recorded on the payment.",
        mitigation:
          "Route follow-up operations by the payment's provider, re-send the rejected captures and refunds to A with their original operation keys, and pause the next batch.",
        correction:
          "A check that refuses any operation whose provider differs from the payment's, migration stop criteria, and both reconciliations running until A's last payment closes.",
        tradeoffs:
          "Batching by merchant keeps comparisons clean and makes the migration slow; batching by percentage of traffic is faster and mixes both providers within one merchant's reports.",
      },
    },
  ],

  followUps: [
    {
      prompt:
        'One of your providers supports neither idempotency keys nor a reliable "find by reference" query. How do you integrate it safely?',
      difficulty: 'advanced',
      keyPoints: [
        "Send your own unique reference with every operation so it appears in the provider's reports and webhooks",
        'After a timeout, do not retry automatically: wait for the webhook, then the settlement file, and escalate to manual handling if neither resolves it',
        'Prefer flows where a duplicate is cheap to undo: authorize then capture, so a duplicated authorization can be voided before money moves',
        'Tighten monitoring and reconciliation frequency for that provider, and price the operational cost into the decision to use it',
      ],
    },
    {
      prompt:
        "Reconciliation finds a captured payment in the provider's settlement file that your database shows as FAILED. Walk through what you do, technically and operationally.",
      difficulty: 'expert',
      keyPoints: [
        "The provider's settlement record is evidence that money moved; your status is wrong, not theirs",
        'Do not edit the payment row in place: record a correcting transition with the reconciliation run as its cause, and publish the event so the ledger and order service correct themselves',
        'Decide the business outcome: fulfil the order, or refund the buyer through the normal refund operation',
        'Find the cause: which path set FAILED (a timeout mapped to failure, a dropped webhook, a recovery-worker bug) and whether other payments share it',
        'Track the break to closure with an owner and a deadline; unexplained breaks are an incident',
      ],
    },
    {
      prompt: 'How would you run this service in two regions, both accepting payments?',
      difficulty: 'expert',
      keyPoints: [
        'The hard part is idempotency: the same key arriving in both regions must resolve to one operation',
        'Options: a single writable region with fast failover; payments pinned to a home region by merchant or key hash; or a database with synchronous multi-region consensus and its latency cost',
        'Asynchronous cross-region replication of payment state allows two regions to each call the provider for one request',
        'The provider key derived from the operation id remains the last line of defence, which requires the operation id itself to be deterministic from the caller key',
        "Webhooks arrive in one region and must be routed to the payment's home",
      ],
    },
    {
      prompt:
        'A product manager asks whether the new design guarantees that "each payment happens exactly once". What do you answer?',
      difficulty: 'intermediate',
      keyPoints: [
        'No side effect at an external provider happens exactly once by construction: calls can be lost, repeated or time out after the money moved',
        'What the design guarantees is one business effect per operation, built from at-least-once attempts, a stable operation key the provider deduplicates on, and conditional transitions',
        'Where the provider offers no idempotency or query, the guarantee falls back to detection: reconciliation finds the duplicate or the missing charge, and a refund or manual action corrects it',
        'So the honest statement is "never charged twice without detection and correction", with the detection time stated',
      ],
    },
    {
      prompt:
        "Before launch, the operations lead asks you to walk through the payment service's operational readiness. Answer the questions they will ask.",
      difficulty: 'advanced',
      keyPoints: [
        'Healthy means pending and unknown operations resolved within minutes, provider latency and approval rate normal, outbox and inbox ages low, no reconciliation breaks past their deadline',
        'Safe to degrade: captures and refunds can be queued, events can be late, a provider can be bypassed for new payments; never violated: no charge without a record, no double charge left undetected, amount limits',
        'Most important failures: a slow provider, a crash between call and commit, a lost primary, duplicate and out-of-order webhooks, a routing mistake during a migration',
        "Access: services act only on their own merchant's payments; refunds above a threshold need a second approval; provider credentials in a secrets manager",
        'Sensitive data: no card numbers anywhere; tokens and payment history are sensitive and access to them is audited',
        "Recovery: point-in-time recovery of the database; after any restore, reconciliation against the providers' records finds what the restore missed",
        'Rollout: adapters and routing changes canaried by merchant; schema changes expand and contract so old and new instances run together',
        'Cost is dominated by engineering and operations (recovery, reconciliation, provider integrations), not infrastructure',
      ],
    },
  ],
  references: [
    {
      title: 'Stripe API reference: Idempotent requests',
      url: 'https://docs.stripe.com/api/idempotent_requests',
      kind: 'official',
    },
    {
      title: 'Microservices.io: Transactional outbox pattern',
      url: 'https://microservices.io/patterns/data/transactional-outbox.html',
      kind: 'article',
    },
    {
      title: 'Martin Kleppmann, Designing Data-Intensive Applications',
      kind: 'book',
      locator:
        'Chapter 12, "Aiming for Correctness": exactly-once execution, operation identifiers and the end-to-end argument',
    },
    {
      title: 'PCI Security Standards Council, PCI DSS v4.0.1',
      kind: 'spec',
      locator: 'Scope of PCI DSS requirements; Requirement 3 (protect stored account data)',
    },
  ],
  studio: {
    statements: [
      {
        id: 'operations',
        kind: 'requirement',
        category: 'behaviour',
        text: 'Authorize, capture (partially, several times), void and refund (partially, several times) card payments through two external providers.',
      },
      {
        id: 'no-double-no-lost',
        kind: 'requirement',
        category: 'consistency',
        text: "A buyer is never charged twice for one operation without the platform detecting and correcting it, and a charge made at a provider is never left missing from the platform's records.",
      },
      {
        id: 'limits',
        kind: 'requirement',
        category: 'consistency',
        text: 'Captured never exceeds authorized, and refunded never exceeds captured.',
      },
      {
        id: 'no-card-data',
        kind: 'requirement',
        category: 'compliance',
        text: "Card numbers never enter the platform's servers; only provider tokens do. This reduces PCI DSS scope but does not remove it: the checkout page that embeds the provider's fields stays in scope.",
      },
      {
        id: 'durable',
        kind: 'requirement',
        category: 'recovery',
        text: 'An acknowledged payment record is never lost.',
      },
      {
        id: 'checkout-latency',
        kind: 'requirement',
        category: 'latency',
        text: 'The service adds at most about 50 ms at p99 to an authorize, within a 2-second checkout budget.',
      },
      {
        id: 'out-of-scope',
        kind: 'exclusion',
        category: 'behaviour',
        text: 'Seller payouts, fraud scoring, currency conversion and subscriptions are out of scope.',
      },
      {
        id: 'volume',
        kind: 'assumption',
        category: 'traffic',
        text: '2 million payments a day, peaking at five times the average, with providers that normally answer in 300 to 800 ms.',
      },
      {
        id: 'provider-idempotency',
        kind: 'assumption',
        category: 'behaviour',
        text: 'Both providers accept an idempotency key and can be queried by it.',
      },
      {
        id: 'settlement-time',
        kind: 'assumption',
        category: 'other',
        text: "Unresolved: finance has not said how soon a missing or duplicate charge must be found. Daily reconciliation finds it on the first run after the provider's settlement file is available, a delay the provider determines; a tighter deadline changes the design of recovery and monitoring.",
      },
      {
        id: 'existing-db',
        kind: 'constraint',
        category: 'other',
        text: 'The team runs PostgreSQL and Kafka already and has no in-house card vault.',
      },
    ],
    invariants: [
      'Captured never exceeds authorized and refunded never exceeds captured. A check constraint and conditional updates enforce it in the database, not in application code.',
      'No provider is called for an operation that has no durable record. The operation row, with its provider key, is committed before the call.',
      "One business operation has one provider key. The key is derived from the operation id and stored before the call, so every retry and every instance reuses it. A re-send with it is safe only within the provider's key retention; after that, outcomes are resolved by query or reconciliation.",
      'A timed-out operation is never reported as failed on the timeout alone. It becomes UNKNOWN and is resolved by query, retry with the same key, or reconciliation; an operation later marked failed stays under reconciliation, and a late success is voided or refunded.',
      'Every operation on a payment goes to the provider that holds it. The provider is recorded on the payment, and routing applies only to new payments.',
      'Every money movement at a provider is eventually matched with a record. Daily reconciliation against settlement files raises every difference with an owner and a deadline.',
    ],
    workflows: [
      {
        title: 'Authorizing a payment',
        steps: [
          'The order service sends the payment token, amount and an idempotency key.',
          'The service inserts the idempotency record and a PENDING authorize operation with its provider key in one transaction.',
          'It calls the chosen provider with that key, holding no database connection during the call.',
          'On an answer it commits the result, the history row and an outbox event in one conditional transaction; on a timeout it marks the operation UNKNOWN and answers 202 PROCESSING.',
          'The outbox relay publishes the event; consumers deduplicate on the event id.',
        ],
      },
      {
        title: 'Resolving an unknown outcome',
        steps: [
          'The recovery worker selects operations PENDING or UNKNOWN for longer than a threshold.',
          "It queries the payment's provider by the operation's key or reference.",
          'If the provider reports a result, the worker records it by conditional update and publishes the event.',
          "If the provider reports nothing after its consistency window, the worker re-sends with the same key while it is within the provider's key retention, or marks the operation failed if the order is gone.",
          'If the provider cannot answer, the operation is left for reconciliation and a person, with an alert on its age.',
        ],
      },
      {
        title: 'Applying a provider webhook',
        steps: [
          'The endpoint verifies the signature over the raw body and the timestamp.',
          'It inserts the payload into the inbox under the unique provider event id and answers 200, also for duplicates.',
          'A worker applies the webhook through the state machine as a conditional transition.',
          'A webhook that does not apply to the current state is parked and retried, or the worker fetches the current object from the provider.',
        ],
      },
      {
        title: 'Daily reconciliation',
        steps: [
          "The provider's settlement file is stored unmodified in object storage.",
          'Each line is matched to an operation by provider reference and amount.',
          'Differences are classified: at the provider but not ours, ours but not at the provider, amounts that differ.',
          'Each break gets an owner and a deadline; corrections are recorded as new transitions with the reconciliation run as their cause.',
        ],
      },
    ],
    decisions: [
      {
        id: 'unknown-outcomes',
        topic: 'What the service does when a provider call times out',
        considerations:
          "The forces are a provider that may have acted, a buyer waiting at checkout, and a caller who will retry if told the payment failed.\n\nAlternatives a sound record weighs:\n\n- Answer **PROCESSING** and resolve in the background by query, then same-key retry, then reconciliation.\n- **Retry inline** with the same key a bounded number of times before answering, which shortens the unknown period and holds the request longer.\n- **Fail** the payment, which is simple and wrong whenever the provider acted.\n\nThe choice also depends on each provider's idempotency and query support. **Reversibility:** the caller-facing contract (202 PROCESSING) is hard to change once integrated. **Validate** with a test that delays the provider past the timeout and then succeeds. **Reconsider** if a provider offers synchronous guarantees that make unknowns rare.",
        rubric: [
          {
            id: 'not-failure',
            text: 'Treats a timeout as an unknown outcome, never as failure',
            weight: 3,
            level: 'must',
          },
          {
            id: 'resolution-order',
            text: 'States the resolution order and what happens when the provider cannot answer',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'caller-contract',
            text: 'Defines what callers and buyers see so they do not pay again',
            weight: 2,
            level: 'senior',
          },
        ],
      },
      {
        id: 'idempotency-placement',
        topic: 'Where idempotency records live',
        considerations:
          'The forces are a key and its payment that should change together, a modest volume (under 2 GB of keys a day), and other services that also need idempotency.\n\nA sound record weighs a table in the payment database (one transaction covers the key, the operation and the outbox), a shared idempotency service (one implementation for many teams, but a second write that can disagree with the payment), and a gateway-level cache (cheap, but it cannot make the business change atomic with the key).\n\n**Reversibility:** moving keys out of the payment database later is possible but reopens the atomicity question. **Validate** with concurrent requests that share a key. **Reconsider** when many services need the same semantics and their own stores cannot provide them.',
        rubric: [
          {
            id: 'atomic-with-effect',
            text: 'Keeps the key and the business change in one atomic step, or explains how they are reconciled if not',
            weight: 3,
            level: 'must',
          },
          {
            id: 'semantics',
            text: 'Covers replay, mismatched body and in-progress duplicates',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'shared-cost',
            text: 'Weighs a shared service against its extra failure mode',
            weight: 2,
            level: 'senior',
          },
        ],
      },
      {
        id: 'provider-strategy',
        topic: 'One provider or several, and how payments are routed',
        considerations:
          "The forces are resilience for checkout, negotiating power, provider-specific tokens, and the cost of every extra integration and reconciliation format.\n\nA sound record weighs one provider (simplest, a single point of failure for checkout), two providers with failover for new payments only, and routing by cost or approval rate (more benefit, more operational complexity). Whatever is chosen, follow-up operations go to the provider that holds the payment.\n\n**Reversibility:** adding a second provider later is a contained change if adapters exist from the start; removing one takes months while its payments close. **Validate** with a test that opens one provider's breaker at peak. **Reconsider** when one provider's outages or fees cost more than a second integration.",
        rubric: [
          {
            id: 'follow-ups-stay',
            text: 'Keeps follow-up operations with the provider that holds the payment',
            weight: 3,
            level: 'must',
          },
          {
            id: 'full-cost',
            text: 'Counts the full cost of a second provider, including tokens and reconciliation',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'simple-start',
            text: 'Says when one provider is enough',
            weight: 2,
            level: 'staff',
          },
        ],
      },
      {
        id: 'event-publication',
        topic: 'How payment outcomes reach other services',
        considerations:
          'The forces are consumers (ledger, orders, notifications) that must not miss an outcome, a broker that can be unavailable, and a team that already runs Kafka.\n\nA sound record weighs an outbox with a polling relay, an outbox read by change data capture, and synchronous calls to each consumer. Both outbox forms deliver at least once, so consumers deduplicate.\n\n**Reversibility:** switching from polling to change data capture keeps the outbox table and is low risk. **Validate** by stopping the broker for ten minutes and checking no event is lost. **Reconsider** polling when outbox latency or query load becomes noticeable.',
        rubric: [
          {
            id: 'no-dual-write',
            text: 'Avoids a dual write between the database and the broker',
            weight: 3,
            level: 'must',
          },
          {
            id: 'consumers-dedupe',
            text: 'Requires consumers to deduplicate',
            weight: 2,
            level: 'must',
          },
          {
            id: 'relay-trade',
            text: 'Weighs polling against change data capture by their costs',
            weight: 1,
            level: 'senior',
          },
        ],
      },
    ],
    judgment: [
      {
        id: 'j-boundary',
        text: 'The design starts from the fact that no transaction spans the database and the provider, and every operation reaches agreement with the provider by recorded intent, a stable key and recovery',
        weight: 3,
        level: 'must',
      },
      {
        id: 'j-honest-effects',
        text: 'The design never claims an external side effect happens exactly once; it states which duplicates are prevented, which are detected, and how fast',
        weight: 3,
        level: 'must',
      },
      {
        id: 'j-constraints',
        text: 'Amount limits, deduplication and legal transitions are enforced by the database, not only by code',
        weight: 2,
        level: 'must',
      },
      {
        id: 'j-scope',
        text: 'Card data stays out of the platform, and the reduction (not removal) of compliance scope is explained',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'j-recon',
        text: 'Reconciliation is treated as the backstop that still works when other mechanisms had a bug, with owners and deadlines for breaks',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'j-simplest',
        text: 'The design says what a small merchant with one provider could leave out and what it must keep',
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
    fingerprint: 'cac0b09703b9836d',
    limitations:
      'Part 7A enrichment. An independent model read the whole design against primary docs (Stripe idempotency and webhooks, PostgreSQL INSERT and partitioning, Redis WAIT), recomputed the capacity steps and re-checked its fixes. Not verified from a fetched source: Kafka producer defaults, PCI SSC tokenization wording, token migration between providers. Cross-design pass fixes verified. No human review.',
  },
})
