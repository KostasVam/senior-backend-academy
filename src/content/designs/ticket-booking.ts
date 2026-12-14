import { defineDesign } from '@/content/define'

export default defineDesign({
  id: 'design-ticket-booking',
  title: 'Ticket booking for high-demand events',
  summary:
    'Sell numbered seats for events where demand exceeds supply tenfold within minutes, without ever selling a seat twice and without letting the crowd take the system down.',
  difficulty: 'advanced',
  tags: ['booking', 'double-booking', 'seat-hold', 'waiting-room', 'admission-control', 'conditional-update'],
  relatedModules: ['databases', 'redis-caching', 'distributed-systems', 'sre'],
  estimatedMinutes: 75,

  sections: {
    problem: {
      brief:
        'A ticketing platform sells numbered seats for concerts and sports events. Most events sell slowly. A few times a month a popular event goes on sale at an announced time, and several hundred thousand people arrive within minutes to compete for tens of thousands of seats.\n\nDesign the booking system: browsing availability, choosing seats, holding them for a limited time while the buyer pays, and issuing tickets. The same seat must never be sold to two buyers, and the platform must stay usable during the on-sale.',
      prompts: [],
      reference:
        'Two problems are stacked here and they have different solutions. The first is a **correctness** problem with a small data set: one seat, one owner, under heavy contention. The second is a **crowd** problem: far more people than the transactional core can or should serve at once. A good answer keeps them apart: an authoritative, strictly consistent core that decides seat ownership, and an admission layer in front that decides who may talk to the core and when.',
      rubric: [],
    },
    functional: {
      brief: 'List the functional requirements you would confirm, and what you leave out.',
      prompts: [
        'What are the steps from arriving at the site to holding a ticket?',
        'What happens to seats a buyer selected but did not pay for?',
        'What limits apply per buyer?',
      ],
      reference:
        '- Browse events and see a seat map with availability, which may be slightly stale.\n- **Select seats** (specific seats, or "best available" in a price category) and obtain a **hold** for a fixed time, for example 8 minutes.\n- **Pay** within the hold; on success the seats are sold and tickets are issued.\n- Holds that are abandoned or expire return the seats to sale automatically.\n- A **waiting room** for high-demand on-sales: buyers queue, see their progress and are admitted at a controlled rate.\n- Limits: a maximum number of tickets per account and per event; one active hold per account and event.\n- Order history, ticket delivery (barcode, wallet pass), and cancellation or refund by the organiser.\n\nOut of scope unless asked: event creation and pricing tools, seat-map authoring, resale marketplace, access control at the venue.',
      rubric: [
        {
          id: 'hold',
          text: 'Includes a time-limited hold between seat selection and payment, with automatic release',
          weight: 3,
          level: 'must',
        },
        {
          id: 'waiting-room',
          text: 'Identifies queuing and controlled admission as a functional feature, visible to buyers',
          weight: 2,
          level: 'must',
        },
        { id: 'limits', text: 'States per-buyer limits', weight: 1, level: 'senior' },
        { id: 'scope', text: 'States what is out of scope', weight: 1, level: 'must' },
      ],
    },
    nonFunctional: {
      brief: 'State the non-functional requirements, separating absolute guarantees from targets.',
      prompts: [
        'Which property may never be violated, whatever fails?',
        'What may be stale or approximate?',
        'What does "fair" mean here, and can you measure it?',
      ],
      reference:
        '- **No double sale. Absolute.** It must hold through retries, crashes, cache loss and database failover.\n- **Holds are honoured:** a buyer who holds seats and pays in time gets exactly those seats.\n- **Availability under spike:** the core stays within its capacity during an on-sale; excess demand waits in a queue and is not dropped with errors.\n- **Latency:** creating a hold under about 300 ms at p99 for an admitted user; waiting-room responses are cheap enough to serve from the edge.\n- **Staleness allowed:** the seat map may be seconds old. Availability shown is advisory; only the hold is a promise.\n- **Fairness:** admission order is explainable (arrival order, or a random draw among those present at the start), one place per person, and speed of connection or scripting gives no decisive advantage.\n- **Durability:** a confirmed sale is never lost.\n- **Elasticity:** the peak lasts minutes and is announced in advance.',
      rubric: [
        {
          id: 'invariant',
          text: 'States no-double-sale as an invariant that survives every failure, not a best effort',
          weight: 3,
          level: 'must',
        },
        {
          id: 'advisory',
          text: 'Allows the seat map to be stale and makes only the hold authoritative',
          weight: 2,
          level: 'must',
        },
        {
          id: 'fairness',
          text: 'Defines fairness concretely (ordering rule, one place per person)',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'protect-core',
          text: 'Requires that excess demand queues instead of overloading the core',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    workload: {
      brief:
        'Assume one popular on-sale: 600,000 people arrive within the first minutes for a venue of 60,000 seats. An admitted buyer makes about 15 requests while choosing and paying, half of admitted buyers complete a purchase, and a purchase averages 2.4 seats.',
      prompts: [
        'Which requests are reads, which are contended writes, and in what proportion?',
        'How is demand distributed across seats and across time?',
      ],
      reference:
        'Demand is a step function: near zero, then hundreds of thousands of sessions at the announced second, then gone within the hour. Most of those sessions will never buy, because supply runs out. Inside the core, reads of the seat map dominate; writes are few but **heavily contended**, since everybody wants the same front rows. The data set per event is tiny: tens of thousands of seat rows. So the write path needs strict correctness at a modest rate, the read path needs cheap, slightly stale answers, and the crowd outside needs something that costs almost nothing per waiting user.',
      rubric: [
        {
          id: 'spike-shape',
          text: 'Describes the on-sale as an announced, short, extreme spike',
          weight: 2,
          level: 'must',
        },
        {
          id: 'contention',
          text: 'Recognises few but highly contended writes on a small data set',
          weight: 2,
          level: 'must',
        },
        {
          id: 'most-fail',
          text: 'Notes that most arriving users cannot be served at all, which shapes the admission design',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    capacity: {
      brief:
        'Estimate the load outside and inside the admission boundary, and how long the sale lasts. Work through the steps below.',
      prompts: ['What do the numbers say about where the capacity problem really is?'],
      reference:
        'Outside the boundary, naive status polling alone is 60,000 requests per second, twenty times the load of the whole booking core. Inside, 3,000 requests per second and roughly 100 payments per second are ordinary. The event sells out in about four minutes, by which time only one in twelve of the people waiting has been admitted.\n\nConclusions: the waiting room must be nearly free per user (edge-served, no per-poll database work); the core does not need to scale with the crowd, because the admission rate caps it; the admission rate is set by the tightest downstream, typically the payment provider; and fairness is not a detail when more than 90% of the queue leaves empty-handed.',
      rubric: [
        {
          id: 'two-loads',
          text: 'Separates load outside the admission boundary from load inside it',
          weight: 2,
          level: 'must',
        },
        {
          id: 'admission-bound',
          text: 'Concludes that the admission rate, not the crowd size, sizes the core',
          weight: 3,
          level: 'senior',
        },
        { id: 'tightest', text: 'Identifies the downstream that sets the admission rate', weight: 1, level: 'staff' },
      ],
    },
    api: {
      brief:
        'Define the API for queueing, holding seats and paying. Show how each call is made safe to retry and how the hold deadline is communicated.',
      prompts: [
        'What does the client hold while waiting, and what does it present once admitted?',
        'What does a hold request return on success and on conflict?',
        'How does the client learn the outcome of a slow payment?',
      ],
      reference:
        '**Waiting room**\n\n```\nPOST /events/{eventId}/queue           -> 200 { queueToken, position }\nGET  /events/{eventId}/queue/status    -> 200 { nowServing, pollAfterSeconds }   (public, edge-cached)\nPOST /events/{eventId}/admission       { queueToken } -> 200 { admissionToken, expiresAt } | 409 not yet admitted\n```\n\nBoth tokens are signed, bound to the account and the event, and short-lived; an admission token lives at least as long as the hold plus its payment extension. The gateway verifies the admission token locally on every booking call.\n\n**Booking** (admission token required)\n\n```\nGET  /events/{eventId}/availability?section=B     -> counts and seat states, seconds old\n\nPOST /events/{eventId}/holds        Idempotency-Key: ...\n  { seats: ["B-12-7", "B-12-8"] }  or  { category: "A", quantity: 2 }\n  -> 201 { holdId, seats, expiresAt }\n  -> 409 { unavailable: ["B-12-8"] }           all or nothing\n\nDELETE /holds/{holdId}\n\nPOST /holds/{holdId}/payment        Idempotency-Key: ...\n  { paymentToken } -> 202 { orderId, status: "PAYING" }\nGET  /orders/{orderId}              -> PAYING | CONFIRMED | FAILED\n```\n\n`expiresAt` comes from the server so the client shows a countdown but never decides expiry. Payment is acknowledged with `202` and polled, so a slow provider does not hold a request open.\n\nA duplicate still in progress gets `409` with `Retry-After` and no body; seat conflicts carry `unavailable`.',
      rubric: [
        {
          id: 'tokens',
          text: 'Uses signed queue and admission tokens verified without a central lookup',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'all-or-nothing',
          text: 'Makes a multi-seat hold all-or-nothing and reports which seats conflicted',
          weight: 2,
          level: 'must',
        },
        { id: 'idempotent', text: 'Makes hold and payment requests idempotent', weight: 2, level: 'must' },
        {
          id: 'server-expiry',
          text: 'Returns the server-side expiry time; the client does not decide expiry',
          weight: 1,
          level: 'senior',
        },
        {
          id: 'async-payment',
          text: 'Decouples the payment outcome from the HTTP request',
          weight: 1,
          level: 'senior',
        },
      ],
    },
    dataModel: {
      brief:
        'Design the data model for seats, holds and orders, and write down the exact mechanism that prevents two buyers from getting the same seat.',
      prompts: [
        'Which statement or constraint is the final arbiter of seat ownership?',
        'How does a hold expire, and what if the component that expires holds is not running?',
        'What happens when payment completes around the moment the hold expires?',
      ],
      reference:
        "- `seats(event_id, seat_id, section, category, status, hold_id, hold_expires_at)`, primary key `(event_id, seat_id)`\n- `holds(id, event_id, account_id, status, expires_at, idempotency_key, UNIQUE (account_id, idempotency_key))`\n- `orders(id, hold_id UNIQUE, account_id, amount_minor, status, payment_ref)`\n- `tickets(id, order_id, event_id, seat_id, UNIQUE (event_id, seat_id))`\n\n**Acquiring a hold** is one conditional update in one transaction:\n\n```sql\nUPDATE seats\n   SET status = 'HELD', hold_id = :hold, hold_expires_at = now() + interval '8 minutes'\n WHERE event_id = :event AND seat_id = ANY(:seats)\n   AND (status = 'AVAILABLE' OR (status = 'HELD' AND hold_expires_at < now()));\n-- commit only if the row count equals the number of seats requested\n```\n\nIf two transactions target the same seat, the second waits for the row lock, re-checks the condition against the committed row and matches nothing. No application-level lock is involved.\n\n**Expiry is lazy.** The predicate itself treats an expired hold as available, so correctness does not depend on a sweeper. A sweeper only tidies rows and refreshes the availability cache. All comparisons use the database clock.\n\n**Selling** converts the hold: `UPDATE seats SET status = 'SOLD' WHERE hold_id = :hold AND status = 'HELD'` must affect every seat of the hold, and a `tickets` row is inserted per seat in the same transaction. The **unique constraint on `tickets(event_id, seat_id)`** is the last line of defence: it holds even if the hold logic has a bug.\n\n**Payment versus expiry.** When payment starts, the hold moves to `PAYING` and its expiry is extended once by a bounded amount that exceeds the payment timeout; the extension also moves `seats.hold_expires_at`, while the seat rows stay `HELD`. Payment is authorised, then the seats are sold in the database, then the payment is captured. If the conversion finds the seats gone, the authorisation is voided and no money moves.",
      rubric: [
        {
          id: 'arbiter',
          text: 'Names a database constraint or conditional write as the final arbiter of ownership',
          weight: 3,
          level: 'must',
        },
        {
          id: 'atomic-multi',
          text: 'Acquires several seats atomically and verifies the affected row count',
          weight: 2,
          level: 'must',
        },
        {
          id: 'lazy-expiry',
          text: 'Makes expiry part of the acquisition condition so it does not depend on a background job',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'pay-race',
          text: 'Resolves the payment-versus-expiry race (bounded extension, authorise then sell then capture, void on loss)',
          weight: 3,
          level: 'senior',
        },
        { id: 'db-clock', text: 'Uses one clock, the database, for expiry decisions', weight: 1, level: 'staff' },
      ],
    },
    architecture: {
      brief:
        'Draw the architecture in the editor: what absorbs the crowd, what decides seat ownership, where availability is read from, how payment is reached, and what happens after a sale.',
      prompts: [
        'Where exactly is the boundary between "anyone" and "admitted"?',
        'Which component is the source of truth for a seat, and which are optimisations?',
        'What is deliberately kept off the purchase path?',
      ],
      reference:
        "Static pages, the waiting-room page and the queue status document are served by a **CDN**. A small **waiting room service** assigns queue positions and, at a controlled rate, exchanges queue tokens for admission tokens. The **API gateway** rejects booking calls without a valid admission token, so the core sees only admitted traffic.\n\nThe **booking service** is stateless. Every hold and sale is a conditional write to the **booking database**, which is the single source of truth for seat ownership and is replicated synchronously. An **availability cache** (per-section snapshots in Redis) answers seat-map reads; it may be wrong for a moment, and a hold attempt on a stale seat simply fails.\n\nThe booking service calls a **payment service**, which alone talks to the provider. After the sale commits, an outbox event flows through a broker to workers that issue tickets and send confirmations. Nothing a buyer waits for depends on those workers.\n\nThe admission rate is not a constant: a controller lowers it when the core's hold latency, database load or payment latency degrades.\n\nKeeping holds in the database costs write load there but leaves one arbiter. Keeping them in Redis is a legitimate optimisation as long as the database still enforces uniqueness at sale; see the variants.",
      rubric: [
        {
          id: 'boundary',
          text: 'Places an enforced admission boundary in front of the booking core',
          weight: 3,
          level: 'must',
        },
        {
          id: 'truth',
          text: 'Makes one durable store the source of truth and labels caches and locks as optimisations',
          weight: 3,
          level: 'must',
        },
        {
          id: 'edge',
          text: 'Serves waiting and static traffic from the edge, away from the core',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'off-path',
          text: 'Moves ticket issuing and notifications off the purchase path',
          weight: 1,
          level: 'senior',
        },
        {
          id: 'feedback',
          text: 'Drives the admission rate from the health of the core and its downstreams',
          weight: 2,
          level: 'staff',
        },
      ],
    },
    technology: {
      brief:
        'Choose concrete technologies for the source of truth, the waiting room, the availability cache and post-sale processing. Justify each against an alternative.',
      prompts: [
        'Why this store for seat ownership, and what would a non-relational alternative need to provide?',
        'Would you use a distributed lock for seats? Why or why not?',
        'Build or buy the waiting room?',
      ],
      reference:
        '- **PostgreSQL** for seats, holds, orders and tickets: row-level locking, conditional updates, unique constraints and synchronous replication. One event is tens of thousands of rows. A key-value store with **conditional writes and multi-item transactions** (DynamoDB condition expressions and `TransactWriteItems`) is a sound alternative; what matters is an atomic compare-and-set on durable, strongly consistent storage.\n- **Not a distributed lock as the safeguard.** A Redis lock with a TTL can expire while its holder is paused or slow, and asynchronous replication can lose it on failover. A lock may reduce contention in front of the database, but the database condition decides.\n- **Redis** for the waiting-room counters and availability snapshots: fast, and losing it loses no sale.\n- **CDN** for static content and the cacheable queue status, with a time to live of a second or two.\n- **Kafka or RabbitMQ** for post-sale work. Volume is low; either fits. Events leave the database through an outbox so a committed sale always produces its ticket.\n- **Waiting room:** commercial edge products exist and are a reasonable purchase. Building it is justified when admission must react to internal signals or apply custom fairness rules.\n- **Payment:** a provider with authorise and capture as separate steps and idempotency keys.',
      rubric: [
        {
          id: 'store',
          text: 'Justifies the store by atomic conditional writes on durable, strongly consistent storage',
          weight: 3,
          level: 'must',
        },
        {
          id: 'lock-limits',
          text: 'Explains why a TTL-based distributed lock cannot be the correctness mechanism',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'cache-role',
          text: 'Assigns Redis a role whose loss does not lose or duplicate a sale',
          weight: 2,
          level: 'senior',
        },
        { id: 'build-buy', text: 'Weighs building against buying the waiting room', weight: 1, level: 'staff' },
      ],
    },
    scaling: {
      brief: 'Explain how the design handles the on-sale peak and how it scales across many events.',
      prompts: [
        'Which tier scales with the crowd, and which does not need to?',
        'How do you keep seat-map reads away from the seat table?',
        'How do you reduce contention on the most wanted seats?',
      ],
      reference:
        'Only the **edge and waiting room** scale with the crowd, and they do almost nothing per user: the status document is cached, and a queue position lives in the client\'s signed token. The **core** is sized for the admission rate and is scaled up before the announced time; reactive autoscaling is too slow for a step spike.\n\n**Reads:** availability is served from per-section snapshots refreshed every second or so, not from a query per viewer.\n\n**Contention:** when everyone clicks the same seats, most hold attempts fail and retry. "Best available" allocation on the server (`SELECT ... FOR UPDATE SKIP LOCKED` over available seats in a category) hands different seats to concurrent buyers and removes most conflicts. Keep hold transactions short: no network call inside them.\n\n**Many events:** no transaction spans two events, so the database partitions or shards cleanly by `event_id`. A single very large event still fits on one node.\n\n**Connections:** the booking service uses a bounded pool; the admission rate, not the pool, is what protects the database.',
      rubric: [
        {
          id: 'what-scales',
          text: 'Distinguishes the tier that scales with the crowd from the core that is capped by admission',
          weight: 2,
          level: 'must',
        },
        {
          id: 'pre-scale',
          text: 'Scales ahead of the announced time instead of relying on reactive autoscaling',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'read-cache',
          text: 'Serves availability from snapshots, not per-request queries',
          weight: 2,
          level: 'must',
        },
        {
          id: 'contention',
          text: 'Reduces seat contention (server-side allocation, skip locked) and keeps transactions short',
          weight: 2,
          level: 'senior',
        },
        { id: 'shard-event', text: 'Uses the event as the natural shard key', weight: 1, level: 'senior' },
      ],
    },
    consistency: {
      brief:
        'State the consistency choices for each kind of data, and what you give up when the source of truth is unavailable.',
      prompts: [
        'Where do you need strong consistency, and where is eventual enough?',
        'During a database failover, do you keep selling?',
        'What replication mode does the booking database need, and why?',
      ],
      reference:
        '- **Seat ownership: strongly consistent, and consistency wins over availability.** If the database cannot confirm a write, the hold or sale fails. Selling from a cache during an outage would trade a short pause for double sales.\n- **Replication: synchronous** for the booking database. With asynchronous replication, a failover can lose the last committed sales, and those seats become sellable again. The cost is commit latency and a dependency on a standby; a quorum of two standbys avoids stalling when one is down.\n- **Isolation:** the conditional update is safe under read committed, because the row is re-checked after the lock wait. Reading availability and then writing in separate statements would not be.\n- **Availability view: eventually consistent**, seconds behind. A stale "available" costs a failed hold, never a double sale.\n- **Queue position: approximately consistent.** Small reordering among people who arrived in the same instant is acceptable; duplicated positions or lost places are not.\n- **Payment and seats** are not in one transaction. The order row records intent before the provider is called, so every outcome can be completed or voided afterwards.',
      rubric: [
        {
          id: 'cp',
          text: 'Chooses consistency over availability for seat ownership and says what users see meanwhile',
          weight: 3,
          level: 'must',
        },
        {
          id: 'sync-repl',
          text: 'Requires synchronous replication for sales and explains what asynchronous failover could lose',
          weight: 3,
          level: 'senior',
        },
        { id: 'stale-ok', text: 'Shows that stale availability only causes failed holds', weight: 2, level: 'must' },
        {
          id: 'intent',
          text: 'Records payment intent before calling the provider so outcomes can be reconciled',
          weight: 2,
          level: 'staff',
        },
      ],
    },
    failure: {
      brief: 'Walk through what fails and what the buyer experiences in each case.',
      prompts: [
        'The service crashes after payment is authorised but before the sale is recorded: what happens?',
        'The hold sweeper stops: what happens?',
        'A buyer double-clicks "pay" or the app retries: what happens?',
      ],
      reference:
        '- **Crash between authorisation and sale:** the order is in `PAYING` with a provider reference or idempotency key. A recovery job queries the provider and either completes the sale (if the seats are still under that hold) or voids the authorisation.\n- **Sweeper down:** nothing incorrect; expired holds are still treated as available by the hold condition. The seat map shows them as held for longer than necessary.\n- **Retries and double clicks:** idempotency keys on hold and payment return the first result. The provider call carries a key derived from the order, so it cannot charge twice.\n- **Waiting room down:** nobody new is admitted. Admitted users continue, because the gateway verifies tokens without calling the waiting room.\n- **Cache down:** availability falls back to rate-limited database reads or a stale snapshot.\n- **Payment provider slow or down:** holds in `PAYING` are extended once; admission slows; unknown outcomes are resolved by query, not by guess.\n- **Database unavailable:** holds and sales fail fast with a retryable error; admission pauses. After recovery, active holds are extended by the outage duration.\n- **Deadlock** between two multi-seat holds: the database aborts one; the service retries it once, or locks seats in a fixed order.',
      rubric: [
        {
          id: 'pay-crash',
          text: 'Recovers from a crash between payment and sale without losing money or a seat',
          weight: 3,
          level: 'must',
        },
        { id: 'sweeper', text: 'Shows that correctness does not depend on the expiry job', weight: 2, level: 'senior' },
        {
          id: 'tokens-offline',
          text: 'Keeps admitted users working when the waiting room is down',
          weight: 1,
          level: 'senior',
        },
        {
          id: 'extend-holds',
          text: 'Compensates buyers for outage time by extending holds',
          weight: 1,
          level: 'staff',
        },
        { id: 'retries', text: 'Makes user and client retries harmless', weight: 2, level: 'must' },
      ],
    },
    security: {
      brief: 'Consider abuse. High-demand tickets attract automated buyers and people who try to skip the line.',
      prompts: [
        'How could someone bypass the queue?',
        'How could someone deny seats to others without buying?',
        'How do you limit automated bulk buying?',
      ],
      reference:
        "- **Queue bypass:** booking endpoints accept only a signed, unexpired admission token bound to the account and event. Tokens are not transferable: the gateway checks the binding, and one account has one live admission.\n- **Token forgery and replay:** signatures with rotated keys, short lifetimes, and a queue position that cannot be chosen by the client.\n- **Hold hoarding:** holds cost nothing, so bots can hold everything and buy nothing. Limit holds per account and per event, require a verified account and a challenge before the first hold, and shorten the hold for accounts that repeatedly let holds expire.\n- **Bulk buying:** ticket limits per account, payment instrument and delivery identity; velocity checks; risk scoring before admission, not only at payment.\n- **Fairness manipulation:** many browser tabs or accounts to collect queue places. One place per verified account; a random draw among everyone present at the opening removes the reward for arriving a millisecond earlier.\n- **Card data** goes directly to the provider's hosted fields; the platform handles tokens.\n- **Tickets:** barcodes are signed and, for mobile delivery, rotating, so a screenshot cannot be resold.\n- Object-level authorisation on holds and orders.",
      rubric: [
        {
          id: 'bypass',
          text: 'Prevents queue bypass with a verified, bound admission token at the gateway',
          weight: 3,
          level: 'must',
        },
        { id: 'hoarding', text: 'Addresses denial of inventory through unpaid holds', weight: 2, level: 'senior' },
        {
          id: 'bots',
          text: 'Limits bulk and automated buying with per-identity limits and risk checks before admission',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'fair-draw',
          text: 'Considers how queue ordering rules can be gamed and proposes a mitigation',
          weight: 1,
          level: 'staff',
        },
      ],
    },
    monitoring: {
      brief: 'Say what you would watch on a dashboard during an on-sale, and what should page someone.',
      prompts: [
        'Which signals drive the admission rate?',
        'How would you detect a double sale, or a bug that nearly caused one?',
        'Which business signals tell you the sale is healthy?',
      ],
      reference:
        '- **Queue:** people waiting, admission rate, estimated wait, admitted sessions currently active.\n- **Core health (inputs to admission control):** hold latency, hold conflict rate, database commit latency and connection pool saturation, payment latency and success rate.\n- **Inventory funnel:** seats available, held, paying, sold over time. A sale where "held" stays high and "sold" stays flat means holds are being hoarded or payment is failing.\n- **Invariant alarms:** any unique-constraint violation on `tickets` (the last line of defence fired, so something upstream is wrong); sales converted from an expired hold; orders in `PAYING` beyond the deadline; authorisations voided because seats were lost.\n- **Replication:** standbys in sync; alert when fewer standbys are in sync than the quorum needs; any switch to asynchronous commit by HA tooling is a page.\n- **Edge:** cache hit ratio of the status document; origin requests per second.\n- **Synthetic buyer** walking the whole flow continuously.\n- After the sale: reconcile tickets issued against payments captured.',
      rubric: [
        {
          id: 'admission-inputs',
          text: 'Monitors the signals that should throttle admission',
          weight: 2,
          level: 'must',
        },
        {
          id: 'invariant',
          text: 'Alerts on invariant violations and near misses, not only on errors',
          weight: 3,
          level: 'senior',
        },
        {
          id: 'funnel',
          text: 'Tracks the inventory funnel to spot hoarding or payment failure',
          weight: 2,
          level: 'senior',
        },
        { id: 'replication', text: 'Alerts when synchronous replication is lost', weight: 1, level: 'staff' },
      ],
    },
    cost: {
      brief:
        'Discuss the cost profile of a system whose peak lasts minutes, and what you would simplify for a smaller platform.',
      prompts: [
        'How do you avoid paying for peak capacity all month?',
        'What does synchronous replication cost you?',
        'What would you drop for events that never sell out?',
      ],
      reference:
        'Admission control is also a cost decision: because the core never sees more than the admission rate, it is sized for a few thousand requests per second and scaled up on a schedule for announced on-sales. The crowd is absorbed where capacity is cheapest and elastic, at the edge.\n\nSynchronous replication adds a network round trip to every commit and needs at least two standbys to stay available; for this data that is the right price.\n\nA purchased waiting room trades a per-event fee for not building and rehearsing one. Rehearsal is a real cost either way: an on-sale path that is exercised only on the day will fail on the day, so load tests with the queue in place belong in the budget.\n\nFor a platform whose events never sell out in minutes, drop the waiting room and keep a plain rate limit; keep holds and the constraint. The correctness core is cheap. It is the crowd handling that is optional.',
      rubric: [
        {
          id: 'bounded-core',
          text: 'Explains how admission control bounds the size and cost of the core',
          weight: 2,
          level: 'must',
        },
        {
          id: 'simpler',
          text: 'Says what to drop for low-demand platforms while keeping the correctness core',
          weight: 2,
          level: 'must',
        },
        { id: 'rehearsal', text: 'Budgets for rehearsing the on-sale path', weight: 1, level: 'staff' },
        {
          id: 'sync-cost',
          text: 'States the latency and availability cost of synchronous replication',
          weight: 1,
          level: 'senior',
        },
      ],
    },
  },

  capacity: {
    givens: [
      { label: 'People in the waiting room at the start', value: '600,000' },
      { label: 'Seats on sale', value: '60,000' },
      { label: 'Waiting-room status poll interval', value: 'every 10 seconds per waiting user' },
      { label: 'Admission rate', value: '200 users/second' },
      { label: 'Requests per admitted user to the booking core', value: '15' },
      { label: 'Admitted users who complete a purchase', value: '50%' },
      { label: 'Seats per purchase', value: '2.4 on average' },
    ],
    steps: [
      {
        id: 'poll-load',
        prompt: 'How many status requests per second do the waiting users generate if every poll reaches your servers?',
        unit: 'requests/second',
        expected: 60000,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked:
          '600,000 users ÷ 10 seconds = **60,000 requests/second**, for people who are only waiting. This is why the status must be a cacheable document served by the edge.',
      },
      {
        id: 'core-load',
        prompt: 'How many requests per second reach the booking core in steady state?',
        unit: 'requests/second',
        expected: 3000,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked:
          '200 users admitted per second × 15 requests each = **3,000 requests/second**, independent of how many people are waiting.',
      },
      {
        id: 'sell-out',
        prompt: 'How long until the event is sold out?',
        unit: 'seconds',
        expected: 250,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked:
          '200 users/second × 50% = 100 purchases/second × 2.4 seats = 240 seats/second. 60,000 seats ÷ 240 = **250 seconds**, a little over four minutes. It also means about 100 payment authorisations per second.',
      },
      {
        id: 'admitted-share',
        prompt: 'What percentage of the people waiting have been admitted by the time the event sells out?',
        unit: '%',
        expected: 8.3,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked:
          '200 users/second × 250 seconds = 50,000 admitted. 50,000 ÷ 600,000 = **8.3%**. More than nine in ten never reach the seat map, so the admission order must be defensible.',
      },
    ],
  },

  variants: [
    {
      id: 'db-holds-waiting-room',
      title: 'Database as arbiter for holds and sales, waiting room in front',
      graph: {
        nodes: [
          { id: 'client', kind: 'client', label: 'Buyers (web and mobile)', pos: [0, 240] },
          { id: 'cdn', kind: 'cdn', label: 'CDN (static pages, queue status)', pos: [220, 240] },
          {
            id: 'gw',
            kind: 'api-gateway',
            label: 'API gateway (verifies admission token)',
            instances: 6,
            pos: [440, 240],
          },
          { id: 'wr-svc', kind: 'service', label: 'Waiting room service', instances: 4, pos: [660, 120] },
          {
            id: 'redis',
            kind: 'redis',
            label: 'Redis (queue counters, availability snapshots)',
            instances: 3,
            pos: [880, 120],
          },
          { id: 'booking-svc', kind: 'service', label: 'Booking service', instances: 12, pos: [660, 240] },
          { id: 'booking-db', kind: 'sql-db', label: 'Booking DB (seats, holds, orders, tickets)', pos: [880, 240] },
          { id: 'booking-standby', kind: 'replica', label: 'Synchronous standbys', pos: [1100, 240] },
          { id: 'sweeper', kind: 'worker', label: 'Hold sweeper and payment recovery', pos: [1100, 120] },
          { id: 'payment-svc', kind: 'service', label: 'Payment service', instances: 4, pos: [660, 360] },
          { id: 'psp', kind: 'external', label: 'Payment provider', pos: [880, 360] },
          { id: 'broker', kind: 'kafka', label: 'Kafka (sale confirmed)', instances: 3, pos: [1100, 360] },
          {
            id: 'ticket-worker',
            kind: 'worker',
            label: 'Ticket issuing and notifications',
            instances: 3,
            pos: [1320, 360],
          },
          { id: 'mon', kind: 'monitoring', label: 'On-sale dashboard and alerts', pos: [440, 480] },
        ],
        edges: [
          { id: 'e1', from: 'client', to: 'cdn', kind: 'sync', label: 'HTTPS' },
          { id: 'e2', from: 'cdn', to: 'gw', kind: 'sync', label: 'dynamic requests' },
          { id: 'e3', from: 'gw', to: 'wr-svc', kind: 'sync', label: 'join queue, exchange token' },
          { id: 'e4', from: 'wr-svc', to: 'redis', kind: 'cache', label: 'position counter, now serving' },
          { id: 'e5', from: 'gw', to: 'booking-svc', kind: 'sync', label: 'admitted requests only' },
          { id: 'e6', from: 'booking-svc', to: 'booking-db', kind: 'sync', label: 'conditional updates' },
          { id: 'e7', from: 'booking-db', to: 'booking-standby', kind: 'replication', label: 'synchronous' },
          { id: 'e8', from: 'booking-svc', to: 'redis', kind: 'cache', label: 'availability (advisory)' },
          { id: 'e9', from: 'booking-svc', to: 'payment-svc', kind: 'sync' },
          { id: 'e10', from: 'payment-svc', to: 'psp', kind: 'sync', label: 'authorise, capture, void' },
          {
            id: 'e11',
            from: 'sweeper',
            to: 'booking-db',
            kind: 'sync',
            label: 'tidy expired holds, recover PAYING orders',
          },
          { id: 'e12', from: 'booking-db', to: 'broker', kind: 'cdc', label: 'outbox' },
          { id: 'e13', from: 'broker', to: 'ticket-worker', kind: 'consume' },
          { id: 'e14', from: 'mon', to: 'booking-svc', kind: 'observes' },
          { id: 'e15', from: 'mon', to: 'booking-db', kind: 'observes' },
          { id: 'e16', from: 'mon', to: 'wr-svc', kind: 'observes' },
        ],
      },
      whenToPrefer:
        'The default when correctness must be easy to argue: one store decides holds and sales with the same mechanism, and everything else can be lost without losing or duplicating a seat. The admission rate keeps the write load on that store small.',
      tradeoffs:
        'Every hold is a synchronous, replicated database write, so hold latency includes a commit on a standby. Hot seats cause lock waits and failed updates. The design depends on admission control being enforced; without it the database is the first thing to fall over.',
    },
    {
      id: 'redis-holds',
      title: 'Holds in Redis, sales in the database',
      graph: {
        nodes: [
          { id: 'client', kind: 'client', label: 'Buyers', pos: [0, 120] },
          { id: 'lb', kind: 'load-balancer', label: 'Load balancer', pos: [220, 120] },
          {
            id: 'gw',
            kind: 'api-gateway',
            label: 'API gateway (admission, rate limits)',
            instances: 6,
            pos: [440, 120],
          },
          { id: 'booking-svc', kind: 'service', label: 'Booking service', instances: 12, pos: [660, 120] },
          {
            id: 'redis',
            kind: 'redis',
            label: 'Redis (seat holds with TTL, availability)',
            instances: 3,
            pos: [880, 0],
          },
          { id: 'booking-db', kind: 'sql-db', label: 'Booking DB (orders, tickets with unique seat)', pos: [880, 120] },
          { id: 'booking-standby', kind: 'replica', label: 'Synchronous standby', pos: [1100, 120] },
          { id: 'payment-svc', kind: 'service', label: 'Payment service', instances: 4, pos: [880, 240] },
          { id: 'psp', kind: 'external', label: 'Payment provider', pos: [1100, 240] },
        ],
        edges: [
          { id: 'e1', from: 'client', to: 'lb', kind: 'sync' },
          { id: 'e2', from: 'lb', to: 'gw', kind: 'sync' },
          { id: 'e3', from: 'gw', to: 'booking-svc', kind: 'sync' },
          {
            id: 'e4',
            from: 'booking-svc',
            to: 'redis',
            kind: 'cache',
            label: 'SET NX with expiry per seat, in one script',
          },
          { id: 'e5', from: 'booking-svc', to: 'booking-db', kind: 'sync', label: 'insert tickets at sale' },
          { id: 'e6', from: 'booking-db', to: 'booking-standby', kind: 'replication', label: 'synchronous' },
          { id: 'e7', from: 'booking-svc', to: 'payment-svc', kind: 'sync' },
          { id: 'e8', from: 'payment-svc', to: 'psp', kind: 'sync' },
        ],
      },
      whenToPrefer:
        'Hold traffic is far higher than sale traffic, for example when admission is loose or seat selection is very interactive, and the database should see only real purchases. Expiry comes for free from key TTLs.',
      tradeoffs:
        'A hold is now a strong hint, not a promise: a Redis failover can lose recent holds, and two buyers can then reach payment for one seat. The unique constraint at sale still prevents a double sale, but one buyer is refused after paying attention and possibly after an authorisation that must be voided. Two stores must be kept in agreement, and a multi-seat hold needs a script to stay all-or-nothing.',
    },
    {
      id: 'serialised-allocator',
      title: 'Requests serialised per event through a log',
      graph: {
        nodes: [
          { id: 'client', kind: 'client', label: 'Buyers', pos: [0, 120] },
          { id: 'cdn', kind: 'cdn', label: 'CDN and waiting room', pos: [220, 120] },
          { id: 'gw', kind: 'api-gateway', label: 'API gateway', instances: 6, pos: [440, 120] },
          {
            id: 'booking-api',
            kind: 'service',
            label: 'Booking API (enqueue, report status)',
            instances: 8,
            pos: [660, 120],
          },
          {
            id: 'log',
            kind: 'kafka',
            label: 'Kafka (hold and sale requests, keyed by event)',
            instances: 3,
            pos: [880, 120],
          },
          {
            id: 'allocator',
            kind: 'worker',
            label: 'Seat allocator (one consumer per partition)',
            instances: 3,
            pos: [1100, 120],
          },
          { id: 'booking-db', kind: 'sql-db', label: 'Booking DB (seats, orders, tickets)', pos: [1320, 120] },
          { id: 'booking-standby', kind: 'replica', label: 'Synchronous standby', pos: [1320, 0] },
          { id: 'status', kind: 'redis', label: 'Redis (request results for polling)', instances: 3, pos: [880, 0] },
          { id: 'payment-svc', kind: 'service', label: 'Payment service', instances: 4, pos: [660, 240] },
          { id: 'psp', kind: 'external', label: 'Payment provider', pos: [880, 240] },
        ],
        edges: [
          { id: 'e1', from: 'client', to: 'cdn', kind: 'sync' },
          { id: 'e2', from: 'cdn', to: 'gw', kind: 'sync' },
          { id: 'e3', from: 'gw', to: 'booking-api', kind: 'sync' },
          { id: 'e4', from: 'booking-api', to: 'log', kind: 'async-publish', label: 'request with id' },
          { id: 'e5', from: 'log', to: 'allocator', kind: 'consume', label: 'in order, per event' },
          { id: 'e6', from: 'allocator', to: 'booking-db', kind: 'sync', label: 'persist decisions' },
          { id: 'e7', from: 'booking-db', to: 'booking-standby', kind: 'replication', label: 'synchronous' },
          { id: 'e8', from: 'allocator', to: 'status', kind: 'cache', label: 'publish result' },
          { id: 'e9', from: 'booking-api', to: 'status', kind: 'cache', label: 'read result' },
          { id: 'e10', from: 'booking-api', to: 'payment-svc', kind: 'sync' },
          { id: 'e11', from: 'payment-svc', to: 'psp', kind: 'sync' },
        ],
      },
      whenToPrefer:
        'Allocation logic is complex (best available, keeping groups together, avoiding orphaned single seats) and benefits from one writer per event that sees a consistent picture and processes requests strictly in arrival order. Contention disappears, because nothing runs concurrently for one event.',
      tradeoffs:
        'Every hold becomes asynchronous: the client submits and then polls or receives a push. Throughput per event is bounded by one consumer, and lag on that partition is user-visible waiting. The allocator must rebuild its state after a restart and must be idempotent on request id, because the log redelivers. The database constraint stays as the backstop.',
    },
  ],

  checks: [
    {
      id: 'durable-truth',
      title: 'A backend component writes seat ownership to a durable database',
      check: { t: 'edge', from: { kind: ['service', 'worker'] }, to: { kind: ['sql-db', 'nosql-db'] } },
      severity: 'required',
      rationale:
        'Seat ownership needs an atomic conditional write on durable storage. A cache or a lock with a time to live can lose state on failover and cannot be the only record of who owns a seat.',
    },
    {
      id: 'edge-boundary',
      title: 'Clients reach services only through an edge tier',
      check: {
        t: 'all-paths-through',
        from: { kind: 'client' },
        to: { kind: 'service' },
        through: { kind: ['api-gateway', 'load-balancer', 'cdn'] },
      },
      severity: 'required',
      rationale:
        'Admission control must be enforceable. A path from clients to a service that bypasses the edge cannot be queued or throttled during an on-sale.',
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
      rationale: 'Holds, limits and admission are enforced by services. Direct access to a store bypasses all three.',
    },
    {
      id: 'provider-behind-service',
      title: 'The payment provider is called by a backend component',
      check: { t: 'edge', from: { kind: ['service', 'worker'] }, to: { kind: 'external' } },
      severity: 'recommended',
      rationale:
        'The race between payment and hold expiry can only be reasoned about when the payment call is part of the design.',
    },
    {
      id: 'store-redundant',
      title: 'The booking database is replicated',
      check: { t: 'redundant', sel: { kind: ['sql-db', 'nosql-db'] } },
      severity: 'recommended',
      rationale:
        'A confirmed sale must survive the loss of a node. How it is replicated (synchronously) matters as much, but a diagram cannot show that.',
    },
    {
      id: 'edge-cache',
      title: 'A CDN serves static and waiting traffic',
      check: { t: 'count', sel: { kind: 'cdn' }, min: 1 },
      severity: 'recommended',
      rationale: 'Hundreds of thousands of waiting users should cost the origin almost nothing.',
    },
    {
      id: 'post-sale-async',
      title: 'Post-sale work is decoupled through a broker',
      check: { t: 'count', sel: { kind: ['kafka', 'rabbitmq'] }, min: 1 },
      severity: 'recommended',
      rationale:
        'Ticket generation and notifications should not lengthen or endanger the purchase path. A small platform may do this with a job table instead.',
    },
    {
      id: 'observed',
      title: 'Monitoring is part of the design',
      check: { t: 'count', sel: { kind: 'monitoring' }, min: 1 },
      severity: 'recommended',
      rationale:
        'The admission rate is driven by health signals from the core, and invariant alarms are the only way to notice a near miss.',
    },
  ],

  injections: [
    {
      id: 'ten-x-crowd',
      kind: 'traffic-10x',
      narrative:
        'A second on-sale is announced by the artist on social media an hour before it opens. Six million sessions arrive instead of 600,000. Early analysis suggests a large share are automated.',
      ask: 'Which parts of your design see ten times the load and which do not? What do you change for this sale, and what would you refuse to change?',
      reference:
        'With admission control in place the **booking core sees no change**: it still receives the admission rate, about 3,000 requests per second, and the event still sells out in roughly 250 seconds. That is the point of the design.\n\nWhat grows tenfold is everything outside the boundary:\n\n- **Joining the queue:** one cheap operation per session (increment a counter, sign a token). It must not touch the booking database. Scale the waiting room service and place it behind the edge.\n- **Status polling:** unchanged at the origin if the status is one cached document; 600,000 requests per second if each poll were dynamic. The server can also lengthen `pollAfterSeconds` for positions far from the front.\n- **Odds:** 50,000 admitted out of 6,000,000 is under 1%. Tell people honestly, and broadcast "sold out" through the status document so the queue drains at once instead of polling for an hour.\n\n**Bots:** require a verified account and a challenge before a queue place is issued, allow one place per account, and randomise positions among everyone present at the opening.\n\n**Refuse** to raise the admission rate because the queue is long. The rate is set by the database and the payment provider, and they did not get bigger.',
      rubric: [
        {
          id: 'core-unchanged',
          text: 'Explains that the core load is set by admission and does not grow with the crowd',
          weight: 3,
          level: 'must',
        },
        {
          id: 'cheap-queue',
          text: 'Keeps joining and polling cheap and away from the booking database',
          weight: 2,
          level: 'must',
        },
        { id: 'bots', text: 'Filters automated sessions before issuing queue places', weight: 2, level: 'senior' },
        {
          id: 'drain',
          text: 'Communicates realistic odds and drains the queue when sold out',
          weight: 1,
          level: 'senior',
        },
        {
          id: 'hold-rate',
          text: 'Refuses to raise the admission rate beyond what downstreams support',
          weight: 2,
          level: 'staff',
        },
      ],
      wrongTurns: [
        {
          text: 'Autoscale the booking service and database to match the crowd',
          why: 'The crowd cannot be served anyway: there are 60,000 seats. A larger core sells out no more fairly, and a database does not scale out in the minutes available.',
        },
        {
          text: 'Increase the admission rate tenfold to shorten the wait',
          why: 'It sends ten times the payment volume to a provider sized for a tenth of it and pushes the database into lock contention. The sale ends in errors instead of in a queue.',
        },
        {
          text: 'Block the automated traffic at payment time',
          why: 'By then the bots have taken queue places and held the seats. Filtering has to happen before admission.',
        },
      ],
      studio: {
        initialState:
          'A popular on-sale is configured as in the base design: a waiting room in front, an API gateway that verifies admission tokens, a booking core fed at the admission rate (about 3,000 requests per second), and a queue status document served from the edge.',
        trigger:
          'The artist announces a second on-sale on social media an hour before it opens. Six million sessions arrive instead of 600,000, and early analysis suggests a large share are automated.',
        symptoms:
          "- The waiting room service receives ten times as many join requests as planned.\n- Status polling volume is ten times higher at the edge.\n- The booking core's hold latency and conflict rate are the figures to compare with the planned sale.\n- Fewer than 1% of the queue can be admitted, and a share of the queue places appear to be held by scripts.",
        components: [
          'Waiting room service',
          'CDN (queue status)',
          'API gateway',
          'Booking service',
          'Booking DB',
          'Payment provider',
        ],
        reasoning:
          'The booking core is bounded by the admission rate, not by the number of people waiting, so it sees the same load and the event still sells out in roughly 250 seconds. What grows tenfold is the cheap work outside the boundary: joining the queue (one counter increment and one signed token, with no booking database access) and polling a cached status document. Odds fall to under 1% (50,000 admitted out of 6,000,000), which makes fair ordering and bot filtering more important. The admission rate is set by the database and the payment provider, which did not get bigger, so queue length is not a reason to raise it.',
        mitigation:
          'Scale the waiting room service ahead of the opening and keep it behind the edge. Lengthen `pollAfterSeconds` for positions far from the front. Require a verified account and a challenge before a queue place is issued, allow one place per account, and tell people the realistic odds.',
        correction:
          'Randomise positions among everyone present at the opening so scripts gain nothing from speed. Broadcast "sold out" through the status document so the queue drains at once. Keep joining and polling off the booking database permanently, and set the admission rate from the core and payment capacity.',
        tradeoffs:
          'Filtering before admission adds friction for genuine buyers and some may be wrongly challenged. A random draw is fairer against scripts but can feel arbitrary to people who arrived early. A lower, stable admission rate keeps the core healthy and makes the wait longer than the crowd would like.',
      },
    },
    {
      id: 'redis-lost',
      kind: 'redis-unavailable',
      narrative:
        'Ninety seconds into the on-sale the Redis primary fails. A replica is promoted, and for the next two minutes Redis is intermittently unreachable. For this exercise assume the variant in which seat holds are Redis keys with a time to live. If your design keeps holds elsewhere, also answer for whatever you did put in Redis.',
      ask: 'Can a seat now be sold twice? What do buyers who were holding seats experience? What should the system do while Redis is unreachable, and what would you redesign?',
      reference:
        '**With holds in Redis.** Redis replication is asynchronous, so the promoted replica may lack the most recent holds. Those seats look free; a second buyer holds them; both proceed to payment. Whether this becomes a double sale depends on one thing: the **unique constraint on tickets in the database**. With it, the first sale commits and the second fails, and that buyer\'s authorisation is voided. Without it, the seat is sold twice. `WAIT` narrows the window but does not make Redis a consistent store.\n\nWhile Redis is unreachable, no hold can be created or checked. The right behaviour is to **fail closed for new holds** and pause admission: unlike a rate limiter, failing open here means selling without holds. Purchases already in payment can finish, because the database decides them.\n\n**With holds in the database** (the primary variant), Redis carries only queue counters and availability snapshots:\n\n- Availability falls back to a stale snapshot or rate-limited database reads.\n- Queue positions live in signed tokens held by clients, so nobody loses a place. The service must restore two counters: "next position" must restart above anything already issued (checkpoint plus a safety margin), and "now serving" restarts from its last checkpoint. Both are checkpointed to durable storage every few seconds.\n\n**Redesign:** if holds stay in Redis, state plainly that a hold is a hint, keep the database constraint, and build the apology path (void, notify, offer alternatives). Otherwise move holds to the database, which admission control makes affordable.',
      rubric: [
        {
          id: 'lost-holds',
          text: 'Explains how asynchronous failover loses recent holds and lets two buyers hold one seat',
          weight: 3,
          level: 'must',
        },
        {
          id: 'db-backstop',
          text: 'Shows that only the database constraint prevents the double sale',
          weight: 3,
          level: 'must',
        },
        {
          id: 'fail-closed',
          text: 'Fails closed for new holds and pauses admission while the hold store is unreachable',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'queue-recovery',
          text: 'Recovers queue state without duplicating or losing positions',
          weight: 2,
          level: 'staff',
        },
        {
          id: 'loser-path',
          text: 'Designs what happens to the buyer who loses the race after paying',
          weight: 1,
          level: 'senior',
        },
      ],
      wrongTurns: [
        {
          text: 'Use a Redlock-style lock across several Redis nodes to make holds safe',
          why: 'It still relies on timing assumptions: a paused or slow holder can outlive its lock without knowing. It reduces the probability; it does not provide the invariant. The database constraint does.',
        },
        {
          text: 'Let the booking service keep holds in local memory until Redis returns',
          why: 'Each instance would hold seats the others cannot see, so the same seat is offered by every instance.',
        },
        {
          text: 'Enable Redis persistence and consider the problem solved',
          why: 'Persistence protects against restart of one node. The loss here comes from asynchronous replication at failover, which persistence does not change.',
        },
      ],
      studio: {
        initialState:
          'Ninety seconds into the on-sale, seat holds (in the variant assumed here) are Redis keys with a time to live, and Redis has replicas. Sales and tickets are written to the booking database. If holds are in the database, Redis carries only queue counters and availability snapshots.',
        trigger:
          'The Redis primary fails. A replica is promoted, and for the next two minutes Redis is intermittently unreachable.',
        symptoms:
          '- Hold requests time out or error while Redis is unreachable.\n- Some seats that buyers were holding appear free again after promotion.\n- Availability snapshots are missing or stale, and queue counters may have rolled back.',
        components: [
          'Redis (holds, counters, snapshots)',
          'Booking service',
          'Booking DB (tickets unique seat)',
          'Payment service',
          'Waiting room service',
          'API gateway',
        ],
        reasoning:
          'Redis replication is asynchronous, so the promoted replica may lack the latest holds; those seats look free, a second buyer holds them and both go to payment. Whether this becomes a double sale depends on the unique constraint on tickets: the first sale commits, the second fails and its authorisation is voided. Without the constraint the seat is sold twice. While Redis is unreachable no hold can be created or checked, so failing open would mean selling without holds. When holds are in the database, only availability and queue state are affected: positions live in signed client tokens, and the counters must be restored above anything already issued.',
        mitigation:
          'Fail closed for new holds and pause admission. Let purchases already in payment finish, because the database decides them. Serve availability from a stale snapshot or rate-limited database reads. Restore "next position" from its checkpoint plus a safety margin, and "now serving" from its last checkpoint.',
        correction:
          'If holds stay in Redis, state plainly that a hold is a hint, keep the database constraint, and build the apology path (void, notify, offer alternatives). Otherwise move holds to the database, which admission control makes affordable. Checkpoint queue counters to durable storage every few seconds.',
        tradeoffs:
          'Holds in Redis keep hold traffic off the database and expire for free, but a buyer can be refused after paying attention and an authorisation. Holds in the database cost write load and one more synchronous commit per hold, in return for a single arbiter. Pausing admission slows the sale but avoids selling without holds.',
      },
    },
    {
      id: 'db-failover',
      kind: 'db-primary-failure',
      narrative:
        'Two minutes into the on-sale the booking database primary loses its host. An automatic failover promotes a standby after 40 seconds. Roughly 15,000 seats were held and about 400 payments were in flight at the moment of failure.',
      ask: 'What can go wrong with seat ownership across the failover? What happens to the holds and the payments in flight? What must be true of the database setup, and what should the rest of the system do during those 40 seconds?',
      reference:
        '**Seat ownership.** If replication to the promoted standby was asynchronous, the last commits before the crash may be missing: seats sold a moment ago are held or available again, and the system will sell them a second time while every query behaves correctly. For this database, replication must be **synchronous** (in PostgreSQL, `synchronous_standby_names` with a quorum such as `ANY 1 (s1, s2)`), so an acknowledged commit exists on a standby. The old primary must be **fenced** before promotion so that it cannot accept writes if it comes back.\n\n**During the 40 seconds.** Hold and sale requests fail fast with a retryable error; connection timeouts are short so threads do not pile up. The admission controller sees the errors and **stops admitting**; the waiting room is the buffer it was built to be. Clients retry with the same idempotency keys.\n\n**Holds.** Their clocks kept running while nobody could pay. After failover, extend every active hold by the outage duration in one statement.\n\n**Payments in flight.** Each order was committed in `PAYING` *before* the provider was called, so after failover a recovery job lists those orders, queries the provider by idempotency key, and either completes the sale or voids the authorisation. With asynchronous replication even the intent rows could be lost, leaving authorisations that only a later reconciliation with the provider would find.\n\n**Recovery.** Reconnect with jitter and ramp admission up gradually.',
      rubric: [
        {
          id: 'sync',
          text: 'Identifies asynchronous replication as a path to double sales and requires synchronous replication',
          weight: 3,
          level: 'must',
        },
        { id: 'fencing', text: 'Fences the old primary to avoid two writable primaries', weight: 2, level: 'senior' },
        { id: 'pause', text: 'Pauses admission and fails fast during the failover', weight: 2, level: 'must' },
        {
          id: 'in-flight',
          text: 'Recovers in-flight payments from recorded intent and provider state',
          weight: 3,
          level: 'senior',
        },
        { id: 'extend', text: 'Extends holds by the outage duration', weight: 1, level: 'staff' },
      ],
      wrongTurns: [
        {
          text: 'Keep selling from the availability cache until the database is back',
          why: 'The cache is advisory and seconds old. Sales accepted from it have no arbiter, which is exactly how seats get sold twice.',
        },
        {
          text: 'Release all holds after the failover to get back to a clean state',
          why: 'It takes seats away from buyers who did nothing wrong, in the middle of paying, and hands the inventory to whoever retries fastest.',
        },
        {
          text: 'Have clients retry immediately and indefinitely until it works',
          why: 'Hundreds of thousands of synchronised retries hit the new primary the moment it opens. Retries need backoff with jitter, and admission needs a ramp.',
        },
      ],
      studio: {
        initialState:
          'The booking database has a primary and standbys. About 15,000 seats are held and about 400 payments are in flight. The waiting room admits at a controlled rate.',
        trigger:
          'Two minutes into the on-sale the booking database primary loses its host. An automatic failover promotes a standby after 40 seconds.',
        symptoms:
          '- Hold and sale requests fail or time out for about 40 seconds.\n- Hold clocks keep running while nobody can pay.\n- Around 400 payments have an unknown state at the provider.\n- Error rates rise at the gateway, and database connections drop.',
        components: [
          'Booking DB (primary)',
          'Synchronous standbys',
          'Booking service',
          'Waiting room service',
          'Hold sweeper and payment recovery',
          'Payment provider',
        ],
        reasoning:
          'If replication to the promoted standby had been asynchronous, the last commits could be missing, so seats sold a moment ago would be held or available again and sold a second time while every query behaves correctly. Synchronous replication means an acknowledged commit exists on a standby (in PostgreSQL, `synchronous_standby_names` with a quorum such as `ANY 1 (s1, s2)`). The old primary must be fenced so it cannot accept writes if it returns. Payments in flight are recoverable because intent was recorded first: recovery queries the provider by idempotency key and either completes the sale or voids the authorisation.',
        mitigation:
          'Fail hold and sale requests fast with a retryable error and short connection timeouts. Let the admission controller stop admitting, so the waiting room is the buffer. Clients retry with the same idempotency keys. After promotion, extend every active hold by the outage duration in one statement.',
        correction:
          'Run the database with synchronous, preferably quorum, replication, fence the old primary before promotion, and promote the standby with the most advanced WAL position (with a quorum, not every standby necessarily holds the latest acknowledged commit). List the `PAYING` orders and resolve each with the provider. Reconnect with jitter and ramp admission up gradually.',
        tradeoffs:
          'Synchronous replication adds a round trip to every commit and a dependency on a standby, and two standbys avoid stalling when one is down. Extending holds by the outage duration is fair to buyers but delays the release of seats that will not be paid for. Failing fast and pausing admission sells nothing for 40 seconds, in exchange for no double sales.',
      },
    },
    {
      id: 'slow-provider',
      kind: 'slow-downstream',
      narrative:
        'Three minutes into the on-sale the payment provider slows down: typical authorisation time goes from 2 seconds to 30 seconds, and about one call in ten times out at 60 seconds with no answer.',
      ask: 'What happens to holds, to seats and to the booking service? How do you treat a payment that timed out? What should admission do?',
      reference:
        '**Load.** At 100 payments per second, in-flight calls grow from about 200 to about 3,000. Blocking threads or a small connection pool are exhausted, and unrelated requests in the same service stall. The payment call needs its own bounded pool and timeout, and the buyer-facing request must not wait for it: answer `202`, let the client poll the order.\n\n**Holds.** Moving the hold to `PAYING` with a single bounded extension keeps the seats while the call is outstanding. The extension has to exceed the provider timeout; it must not be renewable, or a stuck payment holds seats forever.\n\n**Timeouts are unknown outcomes.** The order stays `PAYING`. Resolve it by querying the provider with the idempotency key or by its webhook. Only then sell or release. If the authorisation succeeded after the deadline and the seats went to someone else, void it; because capture happens after the sale, no money has moved.\n\n**Admission.** Lower the admission rate to what the provider is actually completing. Otherwise the whole inventory drifts into `PAYING`, the seat map shows nothing, and buyers who could pay elsewhere are locked out. Slower selling is the correct outcome.\n\n**Options:** route new payments to a second provider if one is integrated; never re-route a payment that is already in flight.\n\nOn the client: disable repeat submission and reuse the same idempotency key on any retry.',
      rubric: [
        {
          id: 'bulkhead',
          text: 'Isolates the payment call (bounded pool, timeout) and decouples it from the user request',
          weight: 2,
          level: 'must',
        },
        {
          id: 'unknown',
          text: 'Treats a timeout as unknown and resolves it by idempotent query or webhook before touching the seats',
          weight: 3,
          level: 'must',
        },
        {
          id: 'bounded-extension',
          text: 'Extends the hold once, by a bounded amount tied to the payment timeout',
          weight: 2,
          level: 'senior',
        },
        { id: 'backpressure', text: "Reduces admission to the provider's completion rate", weight: 2, level: 'staff' },
        { id: 'void', text: 'Voids late authorisations when the seats are gone', weight: 1, level: 'senior' },
      ],
      wrongTurns: [
        {
          text: 'Release the seats as soon as the payment call times out',
          why: 'The authorisation may have succeeded. The buyer is then charged or blocked for seats that were given to someone else.',
        },
        {
          text: 'Retry the timed-out payment with a new request',
          why: 'Without the same idempotency key the provider sees a second payment, and the first may also complete.',
        },
        {
          text: 'Keep extending holds for as long as the provider is slow',
          why: 'Unbounded extensions let stuck payments freeze the inventory. The event appears sold out while nothing is being sold.',
        },
      ],
      studio: {
        initialState:
          'About 100 payments per second are ordinary. The booking service calls a payment service that alone talks to the provider. Authorisation normally takes about 2 seconds.',
        trigger:
          'Three minutes into the on-sale the payment provider slows down: typical authorisation time goes from 2 seconds to 30 seconds, and about one call in ten times out at 60 seconds with no answer.',
        symptoms:
          '- The number of outstanding provider calls climbs steadily.\n- Request latency rises and unrelated requests in the same service stall.\n- More seats stay held while few sales complete, so the seat map shows few available seats.\n- A tenth of payments have no answer.',
        components: [
          'Payment service',
          'Payment provider',
          'Booking service',
          'Booking DB (holds, orders)',
          'Waiting room service',
          'Hold sweeper and payment recovery',
        ],
        reasoning:
          "By Little's law, in-flight calls equal arrival rate times latency, so 100 per second at 2 seconds is about 200 and at 30 seconds about 3,000. A timeout is an unknown outcome, because the authorisation may have succeeded. The order therefore stays `PAYING` and is resolved by querying the provider with the idempotency key or by its webhook, and only then is the sale made or the seat released. Capture happens after the sale, so a late authorisation for seats that went elsewhere is voided without money moving. Admitting at the old rate would push the whole inventory into `PAYING`.",
        mitigation:
          'Give the payment call its own bounded pool and timeout and answer buyers with 202 so they poll the order. Extend the hold once by a bounded amount that exceeds the provider timeout. Lower the admission rate to what the provider is completing. Route new payments to a second provider only if one is integrated, and never re-route a payment already in flight.',
        correction:
          'Keep the payment call isolated behind a bulkhead with a timeout in every release. Make the single bounded extension non-renewable. Drive admission from provider latency and success rate. Disable repeat submission on the client and reuse the same idempotency key on any retry.',
        tradeoffs:
          'Lowering admission slows the sale, which is the correct outcome when the provider is the tightest downstream. A bounded extension keeps seats for buyers who are paying but gives up some inventory for a while. A second provider adds reconciliation work and failure modes of its own.',
      },
    },
  ],

  followUps: [
    {
      prompt:
        'The standing area has 20,000 identical places and no seat numbers. How does the mechanism change, and what new bottleneck appears?',
      difficulty: 'advanced',
      keyPoints: [
        'Ownership becomes a counter: a conditional decrement such as "set available = available - n where available >= n"',
        'Every buyer now updates the same row, so one hot row serialises all holds',
        'Split the inventory into several buckets and pick one per request, falling back to others when a bucket is empty',
        'Holds are rows that return quantity to the counter on expiry, so here a sweeper or lazy accounting is part of correctness of availability, though still not of overselling',
        'The invariant to test: sold plus held plus available equals capacity',
      ],
    },
    {
      prompt:
        'Product wants "best available": the buyer asks for four seats together in a category and the system chooses. How do you allocate under contention without leaving unsellable single seats?',
      difficulty: 'advanced',
      keyPoints: [
        'Allocation moves to the server, which removes most conflicts caused by everyone clicking the same seats',
        'Select candidate blocks with row locks that skip locked rows, so concurrent requests get different blocks',
        'Score blocks to avoid leaving single orphaned seats; accept that a perfect packing is not required',
        'A single writer per event or section makes the allocation logic simpler at the cost of asynchronous responses',
        'The conditional update and the ticket constraint remain the arbiter whatever the allocator proposes',
      ],
    },
    {
      prompt:
        'The on-sale path runs for a few minutes a month. How do you gain confidence that it works before the day?',
      difficulty: 'expert',
      keyPoints: [
        'Load-test the complete path with the waiting room in place, at the real arrival shape (a step), not a ramp',
        'Test the invariants, not only latency: after the test, sold plus held plus available equals capacity and no seat has two tickets',
        'Inject the failures from this exercise during the test: database failover, cache loss, slow payment stub',
        'Use the waiting room on ordinary sales at a high admission rate so the code path is exercised continuously',
        'Agree operational controls beforehand: who may change the admission rate, pause the sale, or cancel it',
      ],
    },
    {
      prompt:
        'A ferry operator asks you to adapt this design to its sailings: passengers, vehicles that take lane metres on the car deck, cabins, sailings cancelled for weather, and ports where connectivity is poor. What carries over, and what changes?',
      difficulty: 'advanced',
      keyPoints: [
        'Holds with expiry, conditional updates and a database constraint as the final arbiter carry over unchanged',
        'Capacity has several dimensions: a car booking takes lane metres and its passengers take seats, so one hold reserves all of them in one transaction for one sailing',
        "Contention is far lower than an on-sale except on a few holiday sailings, so a waiting room is usually unnecessary, although those sailings' rows are still hot",
        'A cancelled sailing or a smaller replacement vessel is a bulk operation: a saga that rebooks or refunds each booking, with per-booking steps and notifications, and a rule for who keeps a place when capacity shrinks',
        'Boarding at a port with poor connectivity validates tickets against a manifest synced in advance, and resolves conflicts such as one ticket scanned twice when the port reconnects',
      ],
    },
    {
      prompt:
        "The Academy's ferry reservation project builds the core of such a system. What does it guarantee, and what would a production system at this design's scale add?",
      difficulty: 'intermediate',
      keyPoints: [
        'The project tests the capacity invariant under forced interleavings and a run of many concurrent requests in one PostgreSQL database: atomic capacity changes, holds that expire as data, and confirmations and cancellations that are idempotent',
        'It is one application and one database with a simulated payment gateway; it has no waiting room, no cache, no replication or failover, and does not test a slow or failing payment provider',
        "At this design's scale you add admission control for peaks, cached availability that is never the arbiter, a replicated database with tested failover, and reconciliation of charges left without a booking",
        'The invariant and the tests that force races carry over: whatever is added in front must never become a second place that decides capacity',
      ],
    },
  ],
  references: [
    {
      title: 'PostgreSQL documentation: Transaction Isolation (Read Committed)',
      url: 'https://www.postgresql.org/docs/current/transaction-iso.html',
      kind: 'official',
    },
    {
      title: 'PostgreSQL documentation: Log-Shipping Standby Servers (synchronous replication)',
      url: 'https://www.postgresql.org/docs/current/warm-standby.html',
      kind: 'official',
    },
    {
      title: 'PostgreSQL documentation: SELECT, the locking clause (SKIP LOCKED)',
      url: 'https://www.postgresql.org/docs/current/sql-select.html',
      kind: 'official',
    },
    {
      title: 'Redis documentation: SET (NX and expiry options)',
      url: 'https://redis.io/docs/latest/commands/set/',
      kind: 'official',
    },
    {
      title: 'Martin Kleppmann: How to do distributed locking',
      url: 'https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html',
      kind: 'article',
    },
    {
      title: 'Martin Kleppmann, Designing Data-Intensive Applications',
      kind: 'book',
      locator: 'Chapter 7, Transactions (preventing lost updates, write skew)',
    },
  ],
  studio: {
    statements: [
      {
        id: 'no-double-sale',
        kind: 'requirement',
        category: 'consistency',
        text: 'The same seat must never be sold to two buyers.',
      },
      {
        id: 'timed-hold',
        kind: 'requirement',
        category: 'behaviour',
        text: 'Buyers choose seats and hold them for a limited time while they pay; tickets are issued after payment.',
      },
      {
        id: 'usable-on-sale',
        kind: 'requirement',
        category: 'availability',
        text: 'The platform must stay usable during the on-sale.',
      },
      {
        id: 'crowd-size',
        kind: 'assumption',
        category: 'traffic',
        text: 'A popular event goes on sale at an announced time; 600,000 people arrive within the first minutes for a venue of 60,000 seats.',
      },
      {
        id: 'buyer-behaviour',
        kind: 'assumption',
        category: 'traffic',
        text: 'An admitted buyer makes about 15 requests while choosing and paying, half of admitted buyers complete a purchase, and a purchase averages 2.4 seats.',
      },
      {
        id: 'poll-interval',
        kind: 'assumption',
        category: 'traffic',
        text: 'Each waiting user polls the waiting-room status every 10 seconds.',
      },
      {
        id: 'admission-rate',
        kind: 'constraint',
        category: 'traffic',
        text: 'Users are admitted from the waiting room at 200 users per second.',
      },
    ],
    invariants: [
      'No seat is ever sold to two buyers. The unique constraint on `tickets(event_id, seat_id)` in the booking database enforces this even if the hold logic has a bug.',
      'A seat in a hold is acquired only by a conditional write in the booking database that matches an `AVAILABLE` seat or one whose hold has expired, judged by the database clock, and the transaction commits only if the affected row count equals the number of seats requested (all or nothing).',
      'Sold plus held plus available equals capacity for every event, and no seat has more than one ticket.',
      'Correctness never depends on the hold sweeper or on any cache: an expired hold is treated as available by the acquisition condition itself, and a stale availability view can only cause a failed hold.',
      'A sale is acknowledged only after it has been committed to the booking database and replicated synchronously to a standby, so an acknowledged sale survives failover.',
      'Money moves only for seats that were sold: authorise, then sell in the database, then capture. If the conversion finds the seats gone, the authorisation is voided. An order records its intent (`PAYING`) before the provider is called, so every unknown outcome can be completed or voided afterwards.',
    ],
    workflows: [
      {
        title: 'Joining the queue and getting admitted',
        steps: [
          'The buyer loads static pages and the waiting-room page from the CDN, then joins the queue; the waiting room service assigns a position and returns a signed queue token bound to the account and event.',
          'The client polls a public status document, served from the edge, that says which position is now being served and when to poll again.',
          "The waiting room service exchanges queue tokens for admission tokens at the controlled admission rate, which is lowered when the core's hold latency, database load or payment latency degrades.",
          'The client presents its queue token to the admission endpoint; if it is not yet admitted it receives a 409 and keeps polling, otherwise it receives a signed, short-lived admission token.',
          'The API gateway verifies the admission token locally on every booking call, so the booking core sees only admitted traffic.',
        ],
      },
      {
        title: 'Holding seats, paying and selling',
        steps: [
          'The admitted buyer reads the seat map from per-section availability snapshots in Redis, which may be seconds old.',
          'The buyer sends a hold request with an idempotency key; the booking service runs one conditional update over the requested seats in one transaction, with no network call inside it.',
          'If the affected row count equals the number of seats requested, the transaction commits and the response carries the hold and its server-side `expiresAt`; otherwise it rolls back and the response is a 409 listing the unavailable seats.',
          'The buyer submits payment with an idempotency key; the order is committed in `PAYING` before the provider is called, the hold moves to `PAYING` and its expiry is extended once by a bounded amount that exceeds the payment timeout (which also extends `seats.hold_expires_at`, while the seat rows stay `HELD`), and the request returns 202.',
          'The payment service authorises the payment with the provider, then the booking service converts the hold to `SOLD` and inserts one `tickets` row per seat in one transaction; the update must affect every seat of the hold.',
          'The payment is then captured and the order becomes `CONFIRMED`; if the conversion found the seats gone, the authorisation is voided instead and the order becomes `FAILED`.',
          'An outbox event leaves the database through Kafka to workers that issue tickets and send confirmations; the buyer polls the order for its status.',
        ],
      },
      {
        title: 'Hold expiry and recovery of unfinished payments',
        steps: [
          'A buyer abandons a hold, or the hold passes its `hold_expires_at`; nothing has to run for the seats to become sellable again.',
          'The next hold request that targets those seats matches them in the conditional update because an expired hold counts as available, using the database clock.',
          'The sweeper periodically tidies expired rows and refreshes the availability snapshots, so the seat map stops showing the seats as held.',
          'The sweeper also lists orders in `PAYING` beyond their deadline, for example after a crash between authorisation and sale.',
          "For each, payment recovery queries the provider using the order's idempotency key.",
          'If the seats are still under that hold, recovery completes the sale; otherwise it voids the authorisation. Unknown outcomes are resolved by query, never by guess.',
        ],
      },
    ],
    decisions: [
      {
        id: 'hold-enforcement',
        topic: 'How seat holds are enforced and what arbitrates ownership',
        considerations:
          'The forces are correctness under heavy contention on a small data set, hold traffic that is higher than sale traffic, and the cost of a wrong answer (a buyer who has paid and is refused).\n\nAlternatives a sound record weighs:\n\n- **Conditional update in a transactional database.** One arbiter, strongly consistent, expiry can be part of the predicate. It costs write load and lock waits on hot seats, and hold latency includes a replicated commit.\n- **Holds as keys with a time to live in a cache.** Cheap, and expiry is free. A hold becomes a hint, because asynchronous replication can lose recent holds on failover, so a second store must still enforce uniqueness at sale and the loser needs an apology path.\n- **A distributed lock in front of the database.** May reduce contention, but a lock that expires while its holder is paused cannot be the correctness mechanism.\n- **Serialising requests per event through a log.** Removes concurrent conflicts and suits complex allocation, at the price of asynchronous responses and per-event throughput bounded by one consumer.\n\nA design that keeps holds elsewhere is acceptable if it states plainly what a hold promises and keeps a durable, atomic uniqueness check at sale. A different choice with sound reasoning is acceptable; what a record must show is which component decides, and what happens when the others are wrong.',
        rubric: [
          {
            id: 'names-arbiter',
            text: 'Names the single component that finally decides seat ownership and the mechanism it uses',
            weight: 3,
            level: 'must',
          },
          {
            id: 'hold-promise',
            text: 'States what a hold promises under the chosen design, including what happens when the hold store loses state',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'alternatives-compared',
            text: 'Compares at least one alternative against the forces (contention, hold volume, failure behaviour) rather than against preference',
            weight: 2,
            level: 'senior',
          },
        ],
      },
      {
        id: 'admission-control',
        topic: 'Whether and how to put a waiting room in front of the booking core',
        considerations:
          'The forces are a crowd far larger than supply (600,000 people for 60,000 seats), a core that does not need to scale with the crowd, a downstream (typically the payment provider) that sets a sensible rate, and fairness when most of the queue leaves empty-handed.\n\nA sound record weighs:\n\n- **Enforced admission with a queue.** Bounds the core and its cost and gives an explainable order. It adds a component to build or buy and rehearse, and its ordering rule can be gamed.\n- **Plain rate limiting.** Simple and enough when events do not sell out in minutes, but it rejects people with errors rather than queuing them and gives no fairness story.\n- **Scaling the core to the crowd.** Rarely sensible: most users cannot be served, and a database does not scale out in the minutes available.\n- **Ordering rule:** arrival order versus a random draw among those present at the start, and how bots are filtered before places are issued.\n\nThe admission rate should come from the tightest downstream, not from the length of the queue. A platform with low demand may reasonably choose the simpler option; the record should say what demand makes it insufficient.',
        rubric: [
          {
            id: 'rate-source',
            text: 'Derives the admission rate from the capacity of the core and its slowest downstream, not from queue length',
            weight: 3,
            level: 'senior',
          },
          {
            id: 'fairness-rule',
            text: 'States an explicit ordering and one-place-per-person rule and how it is measured or defended',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'fit-to-demand',
            text: 'Justifies the level of admission control against the expected demand, and says when a simpler option would do',
            weight: 2,
            level: 'must',
          },
        ],
      },
      {
        id: 'hold-expiry',
        topic: 'How holds expire and how payment races expiry',
        considerations:
          'The forces are abandoned holds that must free seats, a background job that may not be running, a payment that can complete around the moment the hold ends, and clocks that disagree.\n\nA sound record weighs:\n\n- **Expiry in the acquisition condition (lazy).** Correctness does not depend on a job; the seat map may show stale holds until tidied.\n- **A sweeper or key time to live only.** Simple, but expiry then depends on a component that can stop, unless the acquisition condition also checks it.\n- **Payment versus expiry.** Options include a bounded one-time extension that exceeds the payment timeout, with the order of operations (authorise, sell, capture) chosen so that losing the race voids rather than refunds. A renewable extension lets a stuck payment freeze inventory.\n- **Clock source:** one authoritative clock (the database) versus application clocks.\n\nOther mechanisms can be sound if they keep expiry decisions on one clock and make the payment race resolvable without money moving for seats the buyer did not get.',
        rubric: [
          {
            id: 'expiry-independent',
            text: 'Shows that correctness holds when the expiry job is not running',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'race-resolved',
            text: 'Resolves the payment-versus-expiry race, including what the buyer and the provider see when the buyer loses',
            weight: 3,
            level: 'senior',
          },
          {
            id: 'single-clock',
            text: 'Uses one clock for expiry decisions, or explains how disagreement is tolerated',
            weight: 1,
            level: 'staff',
          },
        ],
      },
      {
        id: 'locking-and-allocation',
        topic: 'How concurrent hold attempts and multi-seat requests are handled',
        considerations:
          'The forces are many buyers clicking the same front-row seats, multi-seat requests that must be all or nothing, and the risk of deadlock between two requests that take seats in different orders.\n\nA sound record weighs:\n\n- **A single conditional update with a row-count check.** The second transaction waits for the row lock, re-checks the condition against the committed row and matches nothing. It is safe under read committed because of that re-check; reading availability and then writing in separate statements would not be.\n- **Explicit pessimistic locking** (`SELECT ... FOR UPDATE`) or optimistic version checks. Both can work; the record should say how retries and contention behave.\n- **Server-side "best available" allocation with `SKIP LOCKED`.** Hands different seats to concurrent buyers and removes most conflicts, at the price of allocation logic that must still sit behind the conditional update.\n- **Deadlocks:** lock seats in a fixed order, or retry the aborted transaction once.\n\nShort transactions with no network call inside them matter more than which lock style is chosen. Another approach is acceptable if its all-or-nothing behaviour and failure handling are argued.',
        rubric: [
          {
            id: 'all-or-nothing-check',
            text: 'Makes multi-seat acquisition atomic and explains how a partial result is detected',
            weight: 2,
            level: 'must',
          },
          {
            id: 'contention-plan',
            text: 'Explains what happens to the losers on hot seats and how contention or deadlock is reduced',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'isolation-reasoned',
            text: 'Reasons about the isolation level or locking style actually relied on rather than assuming it',
            weight: 2,
            level: 'senior',
          },
        ],
      },
    ],
    judgment: [
      {
        id: 'j-one-arbiter',
        text: 'The design names one place where seat ownership is finally decided and treats every cache, lock and queue as an optimisation whose loss cannot sell a seat twice',
        weight: 3,
        level: 'must',
      },
      {
        id: 'j-crowd-vs-core',
        text: 'The design separates serving the crowd from deciding ownership, and sizes the core by what it admits rather than by the number of people waiting, or explains why the simpler approach is sufficient for the demand',
        weight: 3,
        level: 'senior',
      },
      {
        id: 'j-failure-honest',
        text: 'For each failure of the hold store (if separate), database or payment provider, the design says what the buyer sees and which invariant still holds, and fails closed for ownership rather than selling without an arbiter',
        weight: 3,
        level: 'senior',
      },
      {
        id: 'j-unknown-outcomes',
        text: "Payment outcomes that are unknown are resolved from recorded intent and the provider's answer, with retries made harmless, before seats are sold or released",
        weight: 2,
        level: 'senior',
      },
      {
        id: 'j-measure-invariants',
        text: 'The design says how a double sale, a near miss or hoarded inventory would be noticed, using the invariants rather than only error rates',
        weight: 2,
        level: 'staff',
      },
      {
        id: 'j-fairness',
        text: 'Fairness is stated as a rule that can be checked (ordering, one place per person, abuse limits), and the cost of the design to buyers who lose is acknowledged',
        weight: 1,
        level: 'staff',
      },
    ],
  },
  review: {
    status: 'reviewed',
    method: 'docs',
    on: '2026-12-14',
    by: 'second-model',
    checks: ['claims', 'references'],
    fingerprint: 'f158deddf7d5e518',
    limitations:
      'Reviewed earlier (2026-12-08); that scope still applies. Part 7A added two ferry follow-ups; an independent model checked every claim about the ferry-reservation project against its definition in this repository. Cross-design pass fixes verified. No human review.',
  },
})
