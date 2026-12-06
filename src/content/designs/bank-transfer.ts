import { defineDesign } from '@/content/define'

export default defineDesign({
  id: 'design-bank-transfer',
  title: 'Account-to-account bank transfers',
  summary:
    'Move money between accounts inside one bank and out to other banks through a clearing network, without overdrafts under concurrency and without money being created, lost or left in doubt.',
  difficulty: 'advanced',
  tags: ['transfers', 'saga', 'holds', 'idempotency', 'locking', 'overdraft', 'clearing', 'state-machine'],
  relatedModules: ['financial', 'databases', 'distributed-systems', 'concurrency', 'kafka'],
  estimatedMinutes: 75,

  sections: {
    problem: {
      brief:
        'A retail bank lets customers send money from their account to another account. The destination is either at the same bank or at another bank. Transfers to other banks go through a clearing network that accepts a payment instruction and reports acceptance, rejection or a later return asynchronously, anywhere from seconds to the next business day.\n\nDesign the transfer service. Cover a transfer between two accounts in the same database, a transfer between accounts stored in different shards or services, and a transfer to an external bank. A customer must never be able to spend the same money twice, and no failure may leave money debited from one side and credited to nobody.',
      prompts: [],
      reference:
        'This is three problems that look like one. Inside a single database a transfer is one local transaction, and the only real difficulty is concurrency: two debits racing on one balance, and two transfers locking the same pair of accounts in opposite order. Across shards or services there is no shared transaction, so the transfer becomes a sequence of local steps with a hold and with compensation. Towards another bank the second step is outside your control and slow, so "pending" is a normal, long-lived state. A strong answer keeps these apart, uses the simplest mechanism that is correct for each, and uses the same idempotency and state-machine discipline for all three.',
      rubric: [],
    },
    functional: {
      brief: 'List the functional requirements, including the states a customer can see.',
      prompts: ['What can a customer do, and what do they see while a transfer is in progress?', 'What happens to the money between initiation and settlement of an external transfer?', 'What is out of scope?'],
      reference:
        '- **Initiate a transfer** from an own account to an internal account or an external account (identified by its international account number), with amount, currency and a payment reference.\n- **Internal transfers** complete immediately: after the response, the sender is debited and the receiver credited.\n- **External transfers** reserve the amount at once (a **hold**), are submitted to the clearing network, and end as **settled**, **rejected** (hold released) or, after settlement, **returned** (money credited back by a new booking).\n- **No overdraft** beyond the agreed limit: a transfer is accepted only if `balance - holds + overdraft limit >= amount`.\n- **Idempotent initiation:** a repeated request does not create a second transfer.\n- **Visibility:** transfer status and history; account balance and available balance.\n- **Events** for notifications, statements and fraud monitoring.\n- **Reconciliation** of the settlement account against the clearing network\'s reports.\n\nOut of scope unless asked: incoming transfers from other banks (worth one sentence: they are credits triggered by network messages and need the same deduplication), sanctions and fraud screening logic, currency conversion, standing orders, fees.',
      rubric: [
        { id: 'three-cases', text: 'Distinguishes internal and external transfers and their different completion behaviour', weight: 2, level: 'must' },
        { id: 'hold', text: 'Reserves funds with a hold for transfers that do not complete immediately', weight: 3, level: 'must' },
        { id: 'available', text: 'Defines available balance as balance minus holds plus limit', weight: 2, level: 'must' },
        { id: 'states', text: 'Lists customer-visible states including rejection and return', weight: 2, level: 'senior' },
        { id: 'idempotent', text: 'Requires idempotent initiation', weight: 2, level: 'must' },
      ],
    },
    nonFunctional: {
      brief: 'State the non-functional requirements, separating invariants from service levels.',
      prompts: ['Which statements about money must always be true?', 'How consistent must the debit decision be?', 'What availability and latency do customers expect for each kind of transfer?'],
      reference:
        '**Invariants:**\n\n- **Conservation:** every transfer debits exactly once and credits exactly once, or does neither. The sum of all bookings of a transfer, including the transit or settlement account, is zero.\n- **No double spend:** concurrent debits on one account are serialized; available balance never drops below the limit.\n- **No silent limbo:** money that is neither with the sender nor with the receiver is on a named account or hold, visible and monitored, with a bounded time to resolution.\n- **Auditability:** every booking and status change is recorded and never overwritten.\n\n**Service levels:**\n\n- The debit decision is **strongly consistent**: made on the primary, inside a transaction.\n- **Durability:** no acknowledged transfer is lost (recovery point objective zero).\n- **Latency:** internal transfers under about 300 ms at p99; external initiation equally fast, since it only places a hold and records the instruction.\n- **Availability:** around 99.95% for initiation. The clearing network\'s availability must not limit the bank\'s ability to accept instructions.\n- External delivery is **at least once with deduplication** by a unique end-to-end identifier.',
      rubric: [
        { id: 'conservation', text: 'States conservation of money as an invariant, including the transit state', weight: 3, level: 'must' },
        { id: 'strong-debit', text: 'Requires the debit decision to be strongly consistent and serialized per account', weight: 3, level: 'must' },
        { id: 'limbo-visible', text: 'Requires in-between money to sit on a visible hold or account with bounded resolution time', weight: 2, level: 'senior' },
        { id: 'decoupled-availability', text: 'Decouples initiation availability and latency from the clearing network', weight: 2, level: 'senior' },
      ],
    },
    workload: {
      brief:
        'Assume: 20 million accounts, 5 million transfers per day of which 80% are internal, a peak of eight times the daily average on salary days, and external confirmations that take four hours on average. Consider also the case where accounts are spread across 16 shards by hash of the account id.',
      prompts: ['How contended are individual accounts?', 'If accounts are hashed over 16 shards, how common are cross-shard transfers?', 'How many transfers are in a pending state at a typical moment?'],
      reference:
        'Most accounts see a few transfers a day, so contention on a single account is normally low, with two exceptions: corporate accounts that pay salaries or collect payments, and internal accounts such as the settlement account, which appears in every external transfer.\n\nWith accounts hashed uniformly over 16 shards, a transfer has both accounts on the same shard only one time in sixteen. Cross-shard is therefore the normal case, not the exception, and the multi-step path must be the well-trodden one.\n\nExternal transfers spend hours pending. At any moment more than a hundred thousand holds are outstanding, so pending is a state to index, monitor and sweep, not a brief transition.',
      rubric: [
        { id: 'low-contention', text: 'Notes that per-account contention is low except for corporate and internal accounts', weight: 1, level: 'senior' },
        { id: 'cross-shard-common', text: 'Recognises that with hash sharding nearly all transfers cross shards', weight: 3, level: 'senior' },
        { id: 'pending-population', text: 'Treats pending external transfers as a large standing population', weight: 2, level: 'senior' },
      ],
    },
    capacity: {
      brief: 'Estimate the load and the share of transfers that need each mechanism. Work through the steps below.',
      prompts: ['Does the peak rate by itself require sharding?', 'What do the cross-shard share and the pending population tell you about where to invest?'],
      reference:
        'About 463 transfers per second at peak is within reach of one well-provisioned relational primary, so throughput alone does not force sharding; keeping all accounts in one database keeps every internal transfer a single local transaction. If sharding is imposed by data size or organisation, about 94% of internal transfers cross shards with 16 hash shards, roughly 347 per second at peak, so the saga path carries most of the load and its latency and failure handling matter more than the single-shard fast path. About 167,000 external transfers are pending at any moment, which sizes the hold table, its indexes and the sweepers.',
      rubric: [
        { id: 'method', text: 'Derived the peak rate and compared it with what one primary can do', weight: 2, level: 'must' },
        { id: 'cross-shard-share', text: 'Computed the cross-shard share and drew the conclusion that it is the main path', weight: 2, level: 'senior' },
        { id: 'pending-count', text: 'Estimated outstanding holds from arrival rate and duration', weight: 2, level: 'senior' },
        { id: 'avoid-premature-sharding', text: 'Argues against sharding while one primary suffices', weight: 2, level: 'staff' },
      ],
    },
    api: {
      brief: 'Define the customer-facing API and the contract with the clearing side. Say what each response means for the money.',
      prompts: ['What does the initiation request contain, and who generates the idempotency key?', 'Which responses can an internal and an external transfer return?', 'What identifies an instruction towards the clearing network?'],
      reference:
        '```\nPOST /v1/transfers                          Idempotency-Key: <generated once per user action>\n{ "fromAccount": "acc_1001",\n  "to": { "type": "internal", "account": "acc_2002" }\n      | { "type": "external", "accountNumber": "...", "bankCode": "...", "name": "..." },\n  "amount": { "value": 25000, "currency": "EUR" },\n  "reference": "Rent March" }\n\n-> 201 { "transferId": "trf_91", "status": "SETTLED" }      internal, done\n-> 202 { "transferId": "trf_92", "status": "PENDING" }      external, funds held\n-> 422 { "code": "INSUFFICIENT_FUNDS" | "ACCOUNT_CLOSED" | "LIMIT_EXCEEDED" }\n-> 409 same key, different request\n\nGET /v1/transfers/{id}\nGET /v1/accounts/{id}   -> { "balance": ..., "held": ..., "available": ... }\n```\n\nThe **idempotency key** is created by the client when the customer confirms, and reused for every retry of that confirmation. It is scoped to the customer. A replay returns the original transfer, whatever state it has reached.\n\n**Towards the clearing network** each instruction carries a unique **end-to-end identifier** derived from the transfer id. It is the same on every resubmission, appears in every status message and report, and is what both sides deduplicate on.\n\n**From the clearing side** status arrives as messages: `ACCEPTED`, `REJECTED(reason)`, later possibly `RETURNED(reason)`, each with its own message id and the end-to-end identifier.\n\nA business rejection is a definite answer and is safe to show. A timeout is not an answer: the client retries with the same key.',
      rubric: [
        { id: 'client-key', text: 'The idempotency key is created once per user action and reused across retries', weight: 3, level: 'must' },
        { id: 'status-codes', text: 'Distinguishes completed, accepted-and-pending and rejected responses', weight: 2, level: 'must' },
        { id: 'end-to-end-id', text: 'Uses a stable end-to-end identifier towards the clearing network', weight: 3, level: 'senior' },
        { id: 'available-exposed', text: 'Exposes held and available amounts, not only the balance', weight: 1, level: 'senior' },
      ],
    },
    dataModel: {
      brief: 'Design the tables and the transfer state machine, and choose how an overdraft is prevented when two debits race.',
      prompts: [
        'Compare row locks, optimistic versions and a conditional update for the debit. Which do you use where?',
        'How do you avoid deadlocks between A to B and B to A?',
        'How is a hold represented, and what turns it into a debit or releases it?',
        'Which states exist for each kind of transfer?',
      ],
      reference:
        '**Tables**\n\n- `accounts`: id, `balance_minor`, `held_minor`, `overdraft_limit_minor`, currency, status, version.\n- `transfers`: id, unique (customer, idempotency key), from, to, amount, currency, kind, status, end-to-end id, timestamps.\n- `holds`: id, account, **unique transfer id**, amount, status (`ACTIVE`, `CAPTURED`, `RELEASED`).\n- `bookings`: append-only debit and credit lines, unique (transfer id, leg).\n- `outbox` and `inbox` (unique network message id).\n\n**Preventing overdraft under concurrency**\n\n- **Pessimistic row lock:** `SELECT ... FOR UPDATE` on the account, check, update. Simple and correct; the lock lasts for the transaction.\n- **Optimistic version:** read, then `UPDATE ... WHERE version = :seen`; retry on conflict. No waiting, but wasted work when an account is busy.\n- **Conditional update:** `UPDATE accounts SET balance_minor = balance_minor - :amt WHERE id = :id AND balance_minor - held_minor + overdraft_limit_minor >= :amt`, and check that one row changed. Check and change are one atomic statement, so there is no gap between reading and writing.\n\nA sound default is the conditional update: under `READ COMMITTED` the database re-evaluates the condition against the latest committed row after waiting for a concurrent writer. What is never correct is reading the balance in the application and writing back a computed value without a lock or version check.\n\n**Deadlocks:** a transfer touches two account rows. Always touch them in ascending account-id order, whichever is debited, so A to B and B to A cannot wait on each other. Keep a retry for the deadlocks the database still reports.\n\n**Holds:** placing a hold increases `held_minor` under the same available-balance condition and inserts a hold row. Capturing it decreases `held_minor` and `balance_minor` together and writes the bookings. Releasing it only decreases `held_minor`. Each is a conditional transition on the hold\'s status, so it can happen only once.\n\n**States**\n\n- Same database: `CREATED → SETTLED | REJECTED`, in one transaction.\n- Across shards or services: `CREATED → HELD → CREDITED → SETTLED`, or `HELD → RELEASED` if the credit is definitively impossible.\n- External: `CREATED → HELD → SUBMITTED → SETTLED | REJECTED`; after `SETTLED` possibly `RETURNED`, booked as a new credit.',
      rubric: [
        { id: 'atomic-check', text: 'Makes the funds check and the debit atomic (lock, version or conditional update) and rejects read-then-write', weight: 3, level: 'must' },
        { id: 'compare', text: 'Compares at least two of the three techniques with their behaviour under contention', weight: 2, level: 'senior' },
        { id: 'lock-order', text: 'Orders access to the two accounts consistently to prevent deadlocks', weight: 3, level: 'must' },
        { id: 'hold-model', text: 'Models holds explicitly with single-use capture and release', weight: 2, level: 'must' },
        { id: 'state-machines', text: 'Gives a state machine per transfer kind with guarded transitions', weight: 2, level: 'senior' },
        { id: 'isolation-detail', text: 'Explains how the chosen statement behaves under the database isolation level in use', weight: 2, level: 'staff' },
        { id: 'bookings', text: 'Keeps append-only bookings with a uniqueness rule per transfer leg', weight: 1, level: 'senior' },
      ],
    },
    architecture: {
      brief:
        'Draw the architecture in the editor: the path of an internal transfer, the path of an external transfer out to the clearing network and the confirmation back, and the background processes.',
      prompts: ['Where is the debit decision made?', 'What sits between accepting an external transfer and submitting it?', 'How do confirmations get back to the right transfer?'],
      reference:
        'The banking app calls the **transfer service** through the API gateway. For an **internal transfer** with both accounts in one database, the service runs a single transaction: idempotency key, conditional debit, credit, bookings, transfer row, outbox event.\n\nFor an **external transfer**, the same transaction places a hold and writes an outbox instruction instead of a credit; the customer gets `202`. A relay publishes the instruction; a **clearing gateway** consumes it and submits it to the network with the end-to-end identifier. Status messages from the network return through the gateway, are stored in an inbox, and are applied by the transfer service: accepted captures the hold and books the debit against the settlement account; rejected releases the hold.\n\nBackground workers: a **sweeper** that follows up instructions with no answer after the expected time by querying their status, and a **reconciliation** job that compares the settlement account with the network\'s reports. The database has a synchronous standby.\n\nWhen accounts live in different shards or services, the internal transfer follows the external pattern with a short-lived hold: hold at the source, credit the destination idempotently, capture the hold.',
      rubric: [
        { id: 'local-tx', text: 'Uses one local transaction when both accounts are in the same database', weight: 3, level: 'must' },
        { id: 'hold-plus-outbox', text: 'Commits the hold and the outgoing instruction atomically through an outbox', weight: 3, level: 'must' },
        { id: 'async-clearing', text: 'Submits to the clearing network asynchronously, off the customer request', weight: 2, level: 'senior' },
        { id: 'confirmation-path', text: 'Shows the confirmation path with durable, deduplicated intake', weight: 2, level: 'senior' },
        { id: 'followup', text: 'Includes a sweeper for unanswered instructions and reconciliation of the settlement account', weight: 2, level: 'senior' },
      ],
    },
    technology: {
      brief: 'Choose technologies and justify them. Say why you do or do not use a distributed transaction protocol.',
      prompts: ['Why this database, and at which isolation level?', 'Saga, two-phase commit, or a database that distributes transactions for you?', 'What carries instructions to the clearing gateway?'],
      reference:
        '- **A relational database** with synchronous replication for accounts, holds and transfers. The correctness of the fast path is one ACID transaction; `READ COMMITTED` with conditional updates, or `SERIALIZABLE` with retries.\n- **Across shards or services: a saga** with a hold. Each step is a local transaction and each is idempotent. Intermediate states are visible, which is acceptable here because a hold is exactly the visible representation of money in flight.\n- **Two-phase commit** gives atomic commit across shards of the same database technology and hides intermediate states, but participants hold locks while in doubt, a coordinator failure blocks them, and availability is the product of all participants. Reasonable between two shards under one team for short transactions; unsuitable across services, and impossible with an external bank.\n- **Distributed SQL** moves that protocol into the database: one logical transaction across ranges, at the price of latency and retries.\n- **Kafka** (or a durable queue) between the outbox and the clearing gateway, keyed by transfer id. Delivery is at least once.\n- A **workflow engine** can host the saga state machine and its timers; it replaces hand-written retry and timeout code, not the need for idempotent steps.',
      rubric: [
        { id: 'acid-core', text: 'Relies on a relational database transaction for the single-database case', weight: 2, level: 'must' },
        { id: 'saga-why', text: 'Chooses a saga across boundaries and explains why its visible intermediate state is acceptable', weight: 3, level: 'senior' },
        { id: 'two-pc-tradeoff', text: 'States when two-phase commit is viable and what it costs', weight: 2, level: 'staff' },
        { id: 'durable-queue', text: 'Uses a durable log or queue with at-least-once delivery towards clearing', weight: 1, level: 'must' },
      ],
    },
    scaling: {
      brief: 'Explain how the design scales, and how the choice of shard key changes which transfers are simple.',
      prompts: ['When do you shard, and by what?', 'Which accounts become hot, and what do you do about them?', 'What must scale with the number of pending transfers?'],
      reference:
        'The transfer service is stateless. The database is the constraint, and at this volume one primary with replicas for reads lasts a long time. Sharding should be delayed because it converts most internal transfers from one transaction into a saga.\n\nWhen sharding is necessary, shard by **customer** rather than by account, so that transfers between a customer\'s own accounts (a large share in practice) stay local. Transfers between customers still cross shards.\n\n**Hot accounts:** the settlement account takes part in every external transfer. It has no overdraft check to make, so do not serialize on its balance: book lines against it and aggregate, or settle against it in periodic net bookings. A corporate account paying salaries is a constrained hot account: process its batch as one debit with many credits, or queue its transfers through a single writer.\n\n**Pending population:** holds, the sweeper and the inbox scale with outstanding transfers. Index holds by status and age, partition transfers by time, and keep sweeps incremental.\n\nThe clearing gateway scales to the network\'s rate limits and cut-off times, with a bounded number of concurrent submissions.',
      rubric: [
        { id: 'delay-sharding', text: 'Delays sharding and explains the price it puts on internal transfers', weight: 2, level: 'senior' },
        { id: 'shard-key', text: 'Chooses a shard key that keeps common transfers local', weight: 2, level: 'staff' },
        { id: 'hot-accounts', text: 'Handles the settlement account and corporate payers without serializing everything on one row', weight: 2, level: 'senior' },
        { id: 'pending-scale', text: 'Scales indexes and sweeps with the pending population', weight: 1, level: 'senior' },
      ],
    },
    consistency: {
      brief: 'State the consistency model for each kind of transfer, the order of saga steps, and what compensation means.',
      prompts: [
        'In the saga, which step comes first, the debit side or the credit side, and why?',
        'Which steps can be compensated and which must be retried until they succeed?',
        'What makes each step safe to repeat?',
      ],
      reference:
        '**Same database:** atomic and isolated. Either both bookings exist or neither does.\n\n**Saga across shards or services:**\n\n1. **Hold at the source first.** After this local commit the money cannot be spent elsewhere.\n2. **Credit the destination**, idempotently on the transfer id.\n3. **Capture the hold** at the source.\n\nThe order matters. Reserving first means that a failure at any later point leaves money *in transit* (held, visible, recoverable), never duplicated. Crediting first would let the receiver spend money the sender might turn out not to have.\n\n**Compensate or retry?** A hold can be released, so step 1 is compensable. A credit is not safely compensable: the receiver may already have spent it. So once the credit has succeeded, the saga only moves forward, and step 3 is retried until it succeeds. The credit itself is retried on technical failure and abandoned (hold released) only on a definitive business rejection such as a closed account.\n\n**Every step is idempotent**: unique hold per transfer, unique booking per transfer leg, status transitions guarded by the current status. The orchestrator can therefore retry blindly after any timeout.\n\n**External:** identical shape, with the clearing network as the remote step. Its answer is asynchronous, a missing answer is not a rejection, and after settlement the only way back is a *return*, which is a new booking.\n\nBalances shown to customers from replicas may lag; the debit decision never uses them.',
      rubric: [
        { id: 'hold-first', text: 'Reserves at the source before crediting and explains why the opposite order is unsafe', weight: 3, level: 'must' },
        { id: 'forward-only', text: 'Treats the credit as a point of no return: retry forward, do not compensate a credit', weight: 3, level: 'senior' },
        { id: 'idempotent-steps', text: 'Makes every step idempotent with unique keys and guarded transitions', weight: 3, level: 'must' },
        { id: 'timeout-not-rejection', text: 'States that a timeout from the remote step is not a rejection', weight: 2, level: 'senior' },
        { id: 'return-is-new', text: 'Models a return after settlement as a new booking, not an undo', weight: 1, level: 'staff' },
      ],
    },
    failure: {
      brief: 'Walk through failures at each step of each kind of transfer, and say where the money is in each case.',
      prompts: ['The service crashes between the hold and the credit: where is the money, and who finishes the job?', 'The clearing network does not answer for a day: what happens to the hold?', 'The database primary fails mid-transfer: what can the customer observe?'],
      reference:
        '- **Crash inside the single-database transaction:** rolled back; nothing happened. The client retries with its key.\n- **Crash after the hold, before the credit:** the money is held at the source. The outbox row committed with the hold drives the next step; a sweeper picks up transfers stuck in `HELD`.\n- **Credit succeeded, capture failed:** the receiver has the money, the sender still shows a hold. Retry the capture until it succeeds; the hold guarantees the funds are there.\n- **Destination definitively rejects:** release the hold; the transfer is `REJECTED`.\n- **Clearing gateway or network down:** instructions wait in the queue; holds stay. Customers see `PENDING`.\n- **No answer from the network:** after the expected window, query the status by end-to-end identifier. Resubmit only with the same identifier. Do not release the hold on a timer while the instruction may still be executed.\n- **Database primary fails:** promote the synchronous standby; uncommitted transfers vanish entirely, committed ones are intact, and a client that did not get its response retries with the same key.\n- **Duplicate or conflicting network messages:** deduplicated by message id; transitions guarded by status.\n- **Reconciliation break** on the settlement account: investigated from the bookings and the network report, corrected by new bookings.',
      rubric: [
        { id: 'where-is-money', text: 'Says for each failure where the money is and what moves it on', weight: 3, level: 'must' },
        { id: 'retry-capture', text: 'Retries the capture after a successful credit rather than undoing the credit', weight: 2, level: 'senior' },
        { id: 'no-timer-release', text: 'Does not release a hold merely because the network has not answered', weight: 3, level: 'senior' },
        { id: 'sweeper', text: 'Has a sweeper for transfers stuck in intermediate states', weight: 2, level: 'must' },
        { id: 'failover', text: 'Describes what failover preserves and how the client resolves uncertainty', weight: 2, level: 'senior' },
      ],
    },
    security: {
      brief: 'Consider authorization, fraud-related controls and the integrity of the clearing connection.',
      prompts: ['How do you ensure a customer can only debit their own accounts?', 'Which controls limit the damage of a taken-over session?', 'How is the link to the clearing network protected?'],
      reference:
        '- **Authorization on the source account:** the service verifies that the authenticated customer may debit `fromAccount`; the account id in the request is never trusted by itself.\n- **Strong customer authentication** for the confirmation, bound to amount and payee, so an intercepted approval cannot be reused for another transfer.\n- **Limits:** per transfer, per day, per new payee; velocity checks; a hook for fraud and sanctions screening before the hold is captured, with a `HELD_FOR_REVIEW` state.\n- **Idempotency keys scoped to the customer**, so a key cannot be used to read another customer\'s transfer.\n- **Clearing connection:** mutual TLS or the network\'s signing scheme, message signatures verified on intake, credentials and signing keys in a hardware-backed store, and a narrow service that alone can talk to the network.\n- **Insider risk:** manual bookings and hold releases require dual control and leave an audit trail; the application role cannot update or delete bookings.\n- **Privacy:** payee names and references are personal data; restrict access and keep them out of logs.',
      rubric: [
        { id: 'ownership', text: 'Checks that the caller is entitled to debit the source account', weight: 3, level: 'must' },
        { id: 'limits', text: 'Applies limits and a screening step before money leaves', weight: 2, level: 'senior' },
        { id: 'network-integrity', text: 'Authenticates and verifies messages to and from the clearing network', weight: 2, level: 'senior' },
        { id: 'dual-control', text: 'Puts manual interventions under dual control and audit', weight: 1, level: 'senior' },
      ],
    },
    monitoring: {
      brief: 'Say what you would measure and alert on, including where money is stuck.',
      prompts: ['How do you know that money is in limbo for too long?', 'Which signals indicate concurrency trouble?', 'Which daily check proves the external side is right?'],
      reference:
        '- **Stuck transfers:** count and age per intermediate state (`HELD`, `CREDITED`, `SUBMITTED`), with alerts on age beyond each state\'s expected maximum.\n- **Holds:** total value and count of active holds, and holds older than the clearing deadline.\n- **Transit and settlement accounts:** a transit account should return to zero; the settlement account must match the network\'s position.\n- **Concurrency:** deadlocks, lock wait time, serialization or version-conflict retries, insufficient-funds rejections.\n- **Idempotency:** replay rate and key-mismatch rejections.\n- **Clearing pipeline:** outbox age, queue lag, submission latency and error rate, share of instructions needing a status query, time to confirmation.\n- **Reconciliation:** unmatched items by direction and value after each report from the network.\n- **Conservation check:** for every completed transfer, bookings sum to zero.\n- Customer-facing: initiation latency and error rate by transfer kind.',
      rubric: [
        { id: 'age-by-state', text: 'Alerts on the age of transfers in intermediate states', weight: 3, level: 'must' },
        { id: 'transit-zero', text: 'Monitors transit and settlement accounts against their expected values', weight: 2, level: 'senior' },
        { id: 'concurrency-signals', text: 'Tracks deadlocks, lock waits and conflict retries', weight: 1, level: 'senior' },
        { id: 'recon', text: 'Reconciles with the clearing network and tracks unmatched items', weight: 2, level: 'senior' },
      ],
    },
    cost: {
      brief: 'Discuss the cost of the design and of its alternatives, including the cost of sharding too early.',
      prompts: ['What does each additional boundary between two accounts cost?', 'What would you build first?', 'When is a distributed database worth its price?'],
      reference:
        'Each boundary between the two accounts of a transfer replaces one transaction with a multi-step process: more states, a sweeper, more monitoring, slower completion, and intermediate states customers can see. That is an engineering and support cost paid on every transfer that crosses the boundary, so boundaries should be few and placed where transfers rarely cross.\n\nBuild first: one database, the single-transaction internal transfer, holds, the outbox, and the external flow. The external flow already contains the saga machinery, and it can later be reused for cross-shard transfers.\n\nA distributed SQL database costs more per transaction and in operations, and is worth it when the alternative is hand-written sagas for the majority of internal transfers, or when regional placement of data is a requirement.\n\nSynchronous replication costs a few milliseconds per commit. The costs to compare it with are a transfer the customer saw succeed and that then disappeared, or an instruction sent to the network that the bank no longer remembers.',
      rubric: [
        { id: 'boundary-cost', text: 'Explains the recurring cost of every boundary between two accounts', weight: 2, level: 'senior' },
        { id: 'build-order', text: 'Proposes a build order starting from one database', weight: 2, level: 'must' },
        { id: 'distributed-db', text: 'Weighs a distributed database against hand-written sagas', weight: 1, level: 'staff' },
      ],
    },
  },

  capacity: {
    givens: [
      { label: 'Transfers per day', value: '5,000,000 (80% internal, 20% external)' },
      { label: 'Peak factor over the daily average', value: '8 (salary days)' },
      { label: 'Shards, if sharded', value: '16, accounts assigned by uniform hash of the account id' },
      { label: 'Average time from external submission to confirmation', value: '4 hours' },
    ],
    steps: [
      {
        id: 'peak-rate',
        prompt: 'How many transfers per second arrive at peak?',
        unit: 'transfers/second',
        expected: 463,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked: '5,000,000 / 86,400 ≈ 57.9 transfers/second on average. × 8 ≈ **463 transfers/second** at peak. One relational primary can handle this, so throughput does not by itself require sharding.',
      },
      {
        id: 'cross-shard-share',
        prompt: 'With 16 shards and accounts placed by uniform hash, what percentage of internal transfers have their two accounts on different shards?',
        unit: '%',
        expected: 93.75,
        fullWithinPct: 3,
        partialWithinFactor: 1.2,
        worked: 'The second account lands on the same shard as the first with probability 1/16. Different shards: 1 − 1/16 = 15/16 = **93.75%**. Cross-shard is the normal case.',
      },
      {
        id: 'cross-shard-rate',
        prompt: 'At peak, how many cross-shard internal transfers per second must the multi-step path handle?',
        unit: 'transfers/second',
        expected: 347,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked: 'Internal at peak: 463 × 0.8 = 370.4 per second. Cross-shard: 370.4 × 0.9375 = 347.25 ≈ **347 transfers/second**, each needing three local transactions instead of one.',
      },
      {
        id: 'pending-holds',
        prompt: 'On an average day, how many external transfers are pending (hold active, waiting for confirmation) at any moment?',
        unit: 'transfers',
        expected: 166667,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked: 'External transfers: 5,000,000 × 0.2 = 1,000,000 per day. Each is pending for 4 of 24 hours on average: 1,000,000 × 4 / 24 ≈ **166,667 pending transfers**. Pending is a standing population that needs indexes, sweeps and monitoring.',
      },
    ],
  },

  variants: [
    {
      id: 'single-db-with-clearing-outbox',
      title: 'One accounts database; external transfers through hold, outbox and clearing gateway',
      graph: {
        nodes: [
          { id: 'app', kind: 'client', label: 'Banking app', pos: [0, 120] },
          { id: 'gw', kind: 'api-gateway', label: 'API gateway', instances: 2, pos: [220, 120] },
          { id: 'transfer', kind: 'service', label: 'Transfer service', instances: 6, pos: [440, 120] },
          { id: 'db', kind: 'sql-db', label: 'Accounts DB (accounts, holds, transfers, bookings, outbox, inbox)', pos: [660, 120] },
          { id: 'standby', kind: 'replica', label: 'Synchronous standby', pos: [880, 0] },
          { id: 'relay', kind: 'worker', label: 'Outbox relay', instances: 2, pos: [660, 240] },
          { id: 'bus', kind: 'kafka', label: 'Instructions, status messages and transfer events', instances: 3, pos: [880, 240] },
          { id: 'clearing-gw', kind: 'service', label: 'Clearing gateway', instances: 2, pos: [1100, 240] },
          { id: 'network', kind: 'external', label: 'Clearing network', pos: [1320, 240] },
          { id: 'sweeper', kind: 'worker', label: 'Sweeper and reconciliation', pos: [660, 360] },
          { id: 'reports', kind: 'object-storage', label: 'Clearing reports', pos: [880, 360] },
          { id: 'mon', kind: 'monitoring', label: 'Metrics and alerts', pos: [440, 360] },
        ],
        edges: [
          { id: 'e1', from: 'app', to: 'gw', kind: 'sync', label: 'transfer + idempotency key' },
          { id: 'e2', from: 'gw', to: 'transfer', kind: 'sync' },
          { id: 'e3', from: 'transfer', to: 'db', kind: 'sync', label: 'one transaction: debit+credit, or hold+outbox' },
          { id: 'e4', from: 'db', to: 'standby', kind: 'replication', label: 'synchronous' },
          { id: 'e5', from: 'relay', to: 'db', kind: 'sync', label: 'read outbox' },
          { id: 'e6', from: 'relay', to: 'bus', kind: 'async-publish' },
          { id: 'e7', from: 'bus', to: 'clearing-gw', kind: 'consume', label: 'instructions' },
          { id: 'e8', from: 'clearing-gw', to: 'network', kind: 'sync', label: 'submit with end-to-end id; receive status' },
          { id: 'e9', from: 'clearing-gw', to: 'bus', kind: 'async-publish', label: 'status messages' },
          { id: 'e10', from: 'bus', to: 'transfer', kind: 'consume', label: 'capture or release hold' },
          { id: 'e11', from: 'sweeper', to: 'db', kind: 'sync', label: 'find stuck transfers' },
          { id: 'e12', from: 'sweeper', to: 'reports', kind: 'sync' },
          { id: 'e13', from: 'sweeper', to: 'clearing-gw', kind: 'sync', label: 'status queries' },
          { id: 'e14', from: 'mon', to: 'transfer', kind: 'observes' },
          { id: 'e15', from: 'mon', to: 'bus', kind: 'observes' },
          { id: 'e16', from: 'mon', to: 'clearing-gw', kind: 'observes' },
        ],
      },
      whenToPrefer:
        'All accounts fit in one database, which at this volume they do. Every internal transfer is one local transaction, and only the unavoidable boundary, the other bank, is handled with holds and asynchronous steps.',
      tradeoffs:
        'One primary bounds write capacity and is a single failure domain with a short outage on failover. Hot accounts contend on row locks. If the data must later be split, most internal transfers change from one transaction to several.',
    },
    {
      id: 'sharded-saga',
      title: 'Accounts sharded by customer; cross-shard transfers as a saga with holds',
      graph: {
        nodes: [
          { id: 'app', kind: 'client', label: 'Banking app', pos: [0, 120] },
          { id: 'gw', kind: 'api-gateway', label: 'API gateway', instances: 2, pos: [220, 120] },
          { id: 'transfer', kind: 'service', label: 'Transfer service and shard router', instances: 8, pos: [440, 120] },
          { id: 'shard-a', kind: 'shard', label: 'Shard A (accounts, holds, outbox)', pos: [660, 0] },
          { id: 'shard-b', kind: 'shard', label: 'Shard B (accounts, holds, outbox)', pos: [660, 240] },
          { id: 'standby-a', kind: 'replica', label: 'Shard A standby', pos: [880, 0] },
          { id: 'standby-b', kind: 'replica', label: 'Shard B standby', pos: [880, 240] },
          { id: 'bus', kind: 'kafka', label: 'Saga steps and events, keyed by transfer id', instances: 3, pos: [880, 120] },
          { id: 'saga', kind: 'worker', label: 'Saga orchestrator workers', instances: 4, pos: [1100, 120] },
          { id: 'clearing-gw', kind: 'service', label: 'Clearing gateway', instances: 2, pos: [1100, 360] },
          { id: 'network', kind: 'external', label: 'Clearing network', pos: [1320, 360] },
          { id: 'mon', kind: 'monitoring', label: 'Metrics and alerts', pos: [440, 360] },
        ],
        edges: [
          { id: 'e1', from: 'app', to: 'gw', kind: 'sync' },
          { id: 'e2', from: 'gw', to: 'transfer', kind: 'sync' },
          { id: 'e3', from: 'transfer', to: 'shard-a', kind: 'sync', label: 'same-shard transfer, or hold at source' },
          { id: 'e4', from: 'transfer', to: 'shard-b', kind: 'sync', label: 'idempotent credit' },
          { id: 'e5', from: 'shard-a', to: 'standby-a', kind: 'replication', label: 'synchronous' },
          { id: 'e6', from: 'shard-b', to: 'standby-b', kind: 'replication', label: 'synchronous' },
          { id: 'e7', from: 'shard-a', to: 'bus', kind: 'cdc', label: 'outbox' },
          { id: 'e8', from: 'shard-b', to: 'bus', kind: 'cdc', label: 'outbox' },
          { id: 'e9', from: 'bus', to: 'saga', kind: 'consume' },
          { id: 'e10', from: 'saga', to: 'transfer', kind: 'sync', label: 'next step: credit, capture or release' },
          { id: 'e11', from: 'bus', to: 'clearing-gw', kind: 'consume' },
          { id: 'e12', from: 'clearing-gw', to: 'network', kind: 'sync' },
          { id: 'e13', from: 'mon', to: 'saga', kind: 'observes' },
          { id: 'e14', from: 'mon', to: 'transfer', kind: 'observes' },
        ],
      },
      whenToPrefer:
        'Data size, write volume or regional rules exceed one primary, or accounts are owned by separate services. Sharding by customer keeps transfers between a customer\'s own accounts in one transaction.',
      tradeoffs:
        'Most transfers between customers become three local transactions with visible intermediate states, a sweeper and more monitoring. Completion takes longer and is no longer atomic from the observer\'s point of view: the sender sees a hold before the receiver sees the credit. Rebalancing shards while sagas are in flight needs care.',
    },
    {
      id: 'distributed-sql',
      title: 'Distributed SQL database with cross-range transactions',
      graph: {
        nodes: [
          { id: 'app', kind: 'client', label: 'Banking app', pos: [0, 120] },
          { id: 'gw', kind: 'api-gateway', label: 'API gateway', instances: 2, pos: [220, 120] },
          { id: 'transfer', kind: 'service', label: 'Transfer service', instances: 6, pos: [440, 120] },
          { id: 'dsql', kind: 'sql-db', label: 'Distributed SQL cluster (consensus-replicated ranges)', instances: 9, pos: [660, 120] },
          { id: 'bus', kind: 'kafka', label: 'Instructions and events', instances: 3, pos: [880, 120] },
          { id: 'clearing-gw', kind: 'service', label: 'Clearing gateway', instances: 2, pos: [1100, 120] },
          { id: 'network', kind: 'external', label: 'Clearing network', pos: [1320, 120] },
          { id: 'sweeper', kind: 'worker', label: 'Sweeper and reconciliation', pos: [660, 240] },
          { id: 'mon', kind: 'monitoring', label: 'Metrics and alerts', pos: [440, 240] },
        ],
        edges: [
          { id: 'e1', from: 'app', to: 'gw', kind: 'sync' },
          { id: 'e2', from: 'gw', to: 'transfer', kind: 'sync' },
          { id: 'e3', from: 'transfer', to: 'dsql', kind: 'sync', label: 'one serializable transaction, any two accounts' },
          { id: 'e4', from: 'dsql', to: 'bus', kind: 'cdc', label: 'change feed of outbox' },
          { id: 'e5', from: 'bus', to: 'clearing-gw', kind: 'consume' },
          { id: 'e6', from: 'clearing-gw', to: 'network', kind: 'sync' },
          { id: 'e7', from: 'clearing-gw', to: 'bus', kind: 'async-publish', label: 'status messages' },
          { id: 'e8', from: 'bus', to: 'transfer', kind: 'consume' },
          { id: 'e9', from: 'sweeper', to: 'dsql', kind: 'sync' },
          { id: 'e10', from: 'mon', to: 'transfer', kind: 'observes' },
          { id: 'e11', from: 'mon', to: 'dsql', kind: 'observes' },
        ],
      },
      whenToPrefer:
        'The data no longer fits one primary, or must survive the loss of a zone or region without manual failover, and the team wants every internal transfer to remain a single transaction instead of maintaining sagas.',
      tradeoffs:
        'Transactions that span ranges run a commit protocol inside the database: higher and more variable latency, and transaction retries under contention that the application must handle. Hot accounts are still hot. Operating such a database requires its own expertise, and cost per transaction is higher. External transfers still need holds and asynchronous steps, because the other bank is not part of any transaction.',
    },
  ],

  checks: [
    {
      id: 'system-of-record',
      title: 'A transactional database holds accounts and transfers',
      check: { t: 'count', sel: { kind: ['sql-db', 'shard', 'nosql-db'] }, min: 1 },
      severity: 'required',
      rationale: 'The debit decision needs an atomic check-and-update on durable state. If you chose a non-relational store, be ready to show its conditional write or transaction for debit plus credit.',
    },
    {
      id: 'service-store',
      title: 'The transfer service reads and writes the account store',
      check: { t: 'edge', from: { kind: 'service' }, to: { kind: ['sql-db', 'shard', 'nosql-db'] } },
      severity: 'required',
      rationale: 'One component must own the debit decision and commit it together with the transfer record.',
    },
    {
      id: 'clearing-connected',
      title: 'The clearing network is connected to the design',
      check: { t: 'path', from: { kind: 'service' }, to: { kind: 'external' } },
      severity: 'required',
      rationale: 'External transfers leave through a clearing network and their confirmations come back from it. The diagram must show how an instruction gets there, directly or through queues and workers.',
    },
    {
      id: 'no-client-store',
      title: 'The client does not reach the database directly',
      check: { t: 'no-edge', from: { kind: 'client' }, to: { kind: ['sql-db', 'shard', 'nosql-db', 'replica'] } },
      severity: 'anti-pattern',
      rationale: 'Authorization, limits, idempotency and the balance check live in the transfer service. A path around it moves money without them.',
    },
    {
      id: 'durable-handoff',
      title: 'A durable log or queue sits between accepting a transfer and submitting it',
      check: { t: 'count', sel: { kind: ['kafka', 'rabbitmq'] }, min: 1 },
      severity: 'recommended',
      rationale: 'The clearing network is slow and sometimes unavailable. A durable handoff lets the bank accept transfers regardless, and retry submission without the customer waiting. An outbox table polled by the gateway does the same job; the diagram cannot show it.',
    },
    {
      id: 'background-worker',
      title: 'A background worker follows up stuck transfers and reconciles',
      check: { t: 'count', sel: { kind: 'worker' }, min: 1 },
      severity: 'recommended',
      rationale: 'Transfers that stop in an intermediate state, and instructions that never get an answer, are resolved by a process that looks for them, not by the original request.',
    },
    {
      id: 'store-redundant',
      title: 'The account store is replicated',
      check: { t: 'redundant', sel: { kind: ['sql-db', 'shard', 'nosql-db'] } },
      severity: 'recommended',
      rationale: 'Losing the only copy of account balances, or acknowledged transfers on failover, is not recoverable from logs.',
    },
    {
      id: 'observed',
      title: 'Monitoring is part of the design',
      check: { t: 'count', sel: { kind: 'monitoring' }, min: 1 },
      severity: 'recommended',
      rationale: 'The age of pending transfers and holds is the main signal that money is stuck, and nothing reports it unless it is measured.',
    },
  ],

  injections: [
    {
      id: 'duplicate-requests-and-confirmations',
      kind: 'duplicate-financial-events',
      narrative:
        'A customer on a weak mobile connection confirms a 250 EUR transfer; the app times out and retries twice. Separately, the clearing network delivers the `ACCEPTED` message for one transfer twice, and for another transfer that is already settled it later delivers a `REJECTED` message.',
      ask: 'How many transfers does the customer end up with, and why? What happens when each clearing message is applied? What do you do with a rejection that arrives for a settled transfer?',
      reference:
        '**The customer has one transfer.** The app generated the idempotency key when the customer confirmed and sent the same key on each retry. The unique constraint on (customer, key) lets one insert succeed; the others find the existing transfer and return it. If the first attempt is still in its transaction, the retry waits on the unique index and then returns the committed transfer. A key generated per HTTP attempt would have produced three transfers.\n\n**Duplicate `ACCEPTED`:** the message id is unique in the inbox, so an exact redelivery is dropped. If the network re-sends with a new message id, the transition is still guarded: `UPDATE transfers SET status = \'SETTLED\' WHERE id = :id AND status = \'SUBMITTED\'` changes zero rows the second time, the hold was already captured (capture is a guarded transition on the hold), and the bookings are unique per transfer leg. Nothing is booked twice.\n\n**`REJECTED` after `SETTLED`:** the state machine has no such transition, so it is not applied automatically and never by "last message wins". Two legitimate possibilities exist: the network\'s rules define a **return** of a settled payment, which is a new credit booking with its own identifier; or the message is erroneous or belongs to a resubmission. The message is recorded, an alert is raised, and the case is resolved against the network\'s report by operations or by an explicit return handler.',
      rubric: [
        { id: 'client-key', text: 'Explains that one key per user action, with a unique constraint, yields one transfer', weight: 3, level: 'must' },
        { id: 'inbox', text: 'Deduplicates network messages by message id in durable storage', weight: 2, level: 'must' },
        { id: 'guarded', text: 'Guards status transitions and hold capture so a second application is a no-op', weight: 3, level: 'must' },
        { id: 'conflict', text: 'Does not auto-apply a conflicting message to a terminal state; routes it to a return flow or investigation', weight: 3, level: 'senior' },
        { id: 'return-booking', text: 'Books a return as a new credit, leaving the original bookings intact', weight: 2, level: 'staff' },
      ],
      wrongTurns: [
        { text: 'Reject transfers with the same payee and amount within a few minutes as duplicates', why: 'Customers do make two identical payments on purpose. A heuristic both blocks legitimate transfers and misses duplicates that arrive later.' },
        { text: 'Let the latest status message overwrite the transfer status', why: 'A stale or erroneous rejection would release or re-credit money that has already left the bank through the settlement account.' },
        { text: 'Deduplicate confirmations in an in-memory set in the consumer', why: 'It is empty after a restart or a rebalance, which is exactly when redeliveries happen.' },
      ],
    },
    {
      id: 'partition-clearing-and-standby',
      kind: 'network-partition',
      narrative:
        'A network partition cuts the zone that hosts the transfer service and the database primary off from the zone that hosts the clearing gateway, the message brokers and the synchronous standby. Customers can still reach the transfer service. Several instructions were submitted to the network just before the partition, and their acknowledgements never arrived.',
      ask: 'What can the bank still do on the primary\'s side, and what should it refuse? Where is the money of the affected external transfers? After the partition heals, how are the unacknowledged submissions resolved? What must the standby\'s side not do?',
      reference:
        '**Commits on the primary\'s side** depend on the replication policy, and this must be a deliberate choice. With strict synchronous replication the primary cannot confirm commits without the standby, so transfers fail: unavailable, and correct. Degrading automatically to asynchronous commits keeps the service up, but everything accepted in that mode is lost if the standby is promoted. A quorum of three copies across three zones avoids the dilemma: the side with two copies continues.\n\n**The standby\'s side must not promote without fencing.** If the standby becomes primary while the old primary still accepts debits, both sides decide on the same balances independently, and a customer can spend the same money on each side. Promotion requires a majority or proof that the old primary is stopped.\n\n**Money of pending external transfers** is on holds, which is the safe place: not spendable by the customer, not lost. Instructions accepted during the partition (if commits are possible) accumulate in the outbox.\n\n**After healing:** the relay drains the outbox. For submissions without acknowledgement the gateway does not assume failure: it queries the network by end-to-end identifier or resubmits with the *same* identifier, which the network deduplicates. Holds are kept until a definite answer arrives.\n\nCustomers see `PENDING` for longer; the age-of-pending alert tells operations how long.',
      rubric: [
        { id: 'replication-choice', text: 'States what the primary may commit without its standby and chooses deliberately between availability and durability', weight: 3, level: 'senior' },
        { id: 'no-split-brain', text: 'Prevents two primaries: promotion only with quorum or fencing', weight: 3, level: 'must' },
        { id: 'holds-safe', text: 'Identifies holds as the safe resting place for in-flight money', weight: 2, level: 'must' },
        { id: 'same-identifier', text: 'Resolves unacknowledged submissions by status query or resubmission with the same identifier', weight: 3, level: 'senior' },
        { id: 'no-timer-release', text: 'Keeps holds until a definite answer', weight: 2, level: 'senior' },
        { id: 'quorum', text: 'Proposes a three-copy quorum to stay available through a single-zone partition', weight: 1, level: 'staff' },
      ],
      wrongTurns: [
        { text: 'Release holds automatically if no acknowledgement arrives within a few minutes', why: 'Some of those instructions reached the network and will be executed. The customer gets the money back and the bank pays it out as well.' },
        { text: 'Promote the standby at once so the other zone can serve customers too', why: 'Without fencing there are two primaries. Each allows debits against the same balance, and the two histories cannot be merged without someone losing money.' },
        { text: 'Resubmit unacknowledged instructions as new instructions after the partition', why: 'A new identifier makes the network treat it as a second payment. The identifier must be the one stored with the transfer.' },
      ],
    },
    {
      id: 'primary-crash-on-salary-day',
      kind: 'db-primary-failure',
      narrative:
        'On a salary day, at about 460 transfers per second, the database primary crashes. The synchronous standby is promoted after 40 seconds. Hundreds of transfers were in flight: some had not committed, some had committed but the response never reached the app, and some external transfers had committed their hold moments before.',
      ask: 'Sort the in-flight transfers into groups and say what each customer sees and what the system does. What happens to the outbox? What would have been different if the promoted replica had been asynchronous?',
      reference:
        '**Not committed:** the transaction is gone as a whole. Neither debit nor credit nor hold exists. The app received an error or a timeout and retries with the same idempotency key, which now creates the transfer.\n\n**Committed, response lost:** because replication is synchronous, the commit is on the new primary. The app\'s retry with the same key finds the transfer and returns it. The customer sees one transfer. Without the key they would see two.\n\n**Hold committed just before the crash:** the outbox row was committed in the same transaction, so it is on the new primary too. The relay resumes from the outbox and publishes the instruction. It may publish a row twice if its own progress marker was not saved; the gateway and the network deduplicate on the end-to-end identifier.\n\n**During the 40 seconds:** initiation fails fast with a retryable error. On recovery, clients retry with backoff and jitter so that the new primary is not hit by every waiting app at once; connection pools discard connections to the old primary. The old primary is fenced before promotion.\n\n**With an asynchronous replica** the last moments of commits can be missing. A customer was told "sent" and the transfer no longer exists; worse, an instruction already published to the clearing network refers to a hold and a transfer the database has forgotten, so the bank pays out money it has not debited. Reconciliation of the settlement account would find it, after the fact. That is the reason for synchronous replication here.',
      rubric: [
        { id: 'groups', text: 'Separates uncommitted, committed-but-unacknowledged and committed-with-outbox cases', weight: 3, level: 'must' },
        { id: 'key-resolves', text: 'Uses the idempotency key to resolve the lost-response case to exactly one transfer', weight: 3, level: 'must' },
        { id: 'outbox-survives', text: 'Explains that the outbox row shares the fate of the hold and that republishing is harmless', weight: 2, level: 'senior' },
        { id: 'async-loss', text: 'Describes the concrete loss with asynchronous replication, including the forgotten instruction', weight: 3, level: 'senior' },
        { id: 'recovery-load', text: 'Manages reconnects and retries so the new primary is not overloaded', weight: 1, level: 'staff' },
      ],
      wrongTurns: [
        { text: 'Have the app retry failed transfers automatically with a fresh request', why: 'For transfers that had committed, a fresh request without the original key is a second transfer.' },
        { text: 'Approve debits during the failover from a read replica\'s balance and apply them afterwards', why: 'A replica balance is not a reservation. Concurrent approvals overdraw the account, and nothing durable records what was promised.' },
        { text: 'Publish the clearing instruction directly from the request, before the commit, to save time', why: 'If the commit is lost, the instruction is already on its way with no hold behind it.' },
      ],
    },
    {
      id: 'clearing-slow',
      kind: 'slow-downstream',
      narrative:
        'The clearing network is degraded. Submissions that normally take 200 ms take 20 seconds, many time out, and confirmations that normally arrive within hours are delayed until the next day. It is two hours before the daily cut-off for same-day settlement.',
      ask: 'What do customers experience when initiating transfers now? What builds up, where, and what limits it? How do you treat submissions that timed out, and what happens to holds that stay open overnight?',
      reference:
        '**Initiation is unaffected**, because it never calls the network: it commits a hold and an outbox row and returns `202`. This is the main payoff of the asynchronous handoff. Internal transfers do not notice at all, provided the clearing gateway has its own worker pool and connections (a bulkhead).\n\n**What builds up:** the instruction queue and the number and age of active holds. The gateway submits with a **bounded** number of concurrent calls and a timeout, and a circuit breaker stops it from hammering a struggling network. Queue lag and oldest-pending age are the alerts.\n\n**Timed-out submissions** have an unknown outcome. The gateway records them as "submitted, unacknowledged" and resolves them by status query, or resubmits with the same end-to-end identifier. It never issues a new identifier for the same transfer.\n\n**Holds overnight:** they stay. Hold expiry for a submitted transfer must be longer than the network\'s worst-case answer time, or disabled, with resolution driven by status queries and the network\'s reports instead. Customers see `PENDING` with an honest message.\n\n**Cut-off:** instructions that will miss same-day settlement get the next value date. Prioritise the queue by cut-off, and tell customers at initiation when settlement is expected to slip.\n\nNo database transaction or row lock is held while waiting for the network.',
      rubric: [
        { id: 'initiation-isolated', text: 'Shows that initiation stays fast because submission is asynchronous', weight: 3, level: 'must' },
        { id: 'bounded-submission', text: 'Bounds gateway concurrency with timeouts and a breaker, and isolates it from internal transfers', weight: 2, level: 'senior' },
        { id: 'unknown-outcome', text: 'Treats timed-out submissions as unknown and resolves them with the same identifier', weight: 3, level: 'must' },
        { id: 'hold-lifetime', text: 'Keeps holds beyond the worst-case answer time instead of expiring them on a short timer', weight: 2, level: 'senior' },
        { id: 'cutoff', text: 'Handles the cut-off: value dating, prioritisation and customer communication', weight: 2, level: 'staff' },
      ],
      wrongTurns: [
        { text: 'Submit to the network inside the customer request so the customer gets a definite answer', why: 'Every initiation would now take 20 seconds or time out, holding threads and possibly database resources, and a timeout would leave the customer with no answer and the bank with an unknown instruction.' },
        { text: 'Add more gateway workers to push the backlog through faster', why: 'The network is the bottleneck. More concurrent submissions deepen its overload and produce more timeouts with unknown outcomes.' },
        { text: 'Cancel transfers pending for more than an hour and return the money', why: 'An instruction already accepted by the network cannot be withdrawn by releasing a local hold. The transfer may still settle, with the funds no longer reserved.' },
      ],
    },
  ],

  followUps: [
    {
      prompt: 'Transfers A to B and B to A run at the same moment and the database reports a deadlock. Explain how it arose and how you prevent it.',
      difficulty: 'intermediate',
      keyPoints: [
        'Each transaction locked its debit account first and then waited for the other account, which the other transaction holds',
        'Access the two rows in a fixed global order (ascending account id) regardless of transfer direction',
        'The database detects remaining deadlocks and aborts one transaction; the service retries it, which is safe because nothing was committed',
        'Short transactions with no remote calls inside keep lock times, and so the chance of conflict, small',
      ],
    },
    {
      prompt: 'An engineer proposes crediting the receiver first and debiting the sender second "because credits never fail". What is wrong with that, and why is compensating a credit dangerous?',
      difficulty: 'advanced',
      keyPoints: [
        'If the debit then fails for insufficient funds, the receiver holds money that never existed at the sender',
        'Compensating means taking the credit back, but the receiver may have spent or withdrawn it, so the compensation can fail or overdraw them',
        'Reserving first makes every later failure leave money in a held, recoverable state',
        'Order saga steps so that compensable steps come first and steps that cannot be undone come after the point of no return',
      ],
    },
    {
      prompt: 'When would you accept two-phase commit between the two shards of a transfer instead of a saga?',
      difficulty: 'expert',
      keyPoints: [
        'Both participants are the same database technology under one team, and transactions are short with no user or remote waits',
        'It hides intermediate states: no hold visible to the sender, no partial completion to explain',
        'A participant that has prepared holds its locks until the coordinator decides; a coordinator failure leaves it blocked, so the coordinator log must be durable and highly available',
        'Availability is the product of all participants and the coordinator; a saga degrades to "pending" instead of failing',
        'It cannot extend to the external bank, so the hold-based flow is needed anyway',
      ],
    },
  ],
  references: [
    { title: 'Hector Garcia-Molina and Kenneth Salem, "Sagas"', kind: 'paper', locator: 'Proceedings of the 1987 ACM SIGMOD International Conference on Management of Data' },
    { title: 'Microservices.io: Saga pattern', url: 'https://microservices.io/patterns/data/saga.html', kind: 'article' },
    { title: 'Microservices.io: Transactional outbox pattern', url: 'https://microservices.io/patterns/data/transactional-outbox.html', kind: 'article' },
    { title: 'PostgreSQL documentation: Transaction Isolation', url: 'https://www.postgresql.org/docs/current/transaction-iso.html', kind: 'official' },
    { title: 'Martin Kleppmann, Designing Data-Intensive Applications', kind: 'book', locator: 'Chapter 7 (preventing lost updates) and Chapter 9 (atomic commit and two-phase commit)' },
  ],
  review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
})
