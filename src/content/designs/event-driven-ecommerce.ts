import { defineDesign } from '@/content/define'

export default defineDesign({
  id: 'design-event-driven-ecommerce',
  title: 'Event-driven e-commerce backend',
  summary:
    'Integrate catalog, cart, order, payment, inventory and notification services through events, and decide which interactions must stay synchronous, how events are shaped and evolved, and how consumers stay correct under redelivery.',
  difficulty: 'advanced',
  tags: ['event-driven', 'kafka', 'schema-evolution', 'idempotent-consumer', 'inbox', 'dead-letter', 'replay'],
  relatedModules: ['kafka', 'distributed-systems', 'architecture-ddd', 'rabbitmq'],
  estimatedMinutes: 75,

  sections: {
    problem: {
      brief:
        'An online shop has been split into six services, each owned by a different team and each with its own database: catalog, cart, order, payment, inventory and notification. Today they call each other over HTTP in long chains, so a slow notification service can fail a checkout, and every new feature needs coordinated releases.\n\nRedesign how these services integrate, using events where they fit. You are designing the integration, not the inside of each service: who tells whom what, in which form, with which guarantees.',
      prompts: [],
      reference:
        '"Use events" is not the answer; it is where the questions start. Which interactions still need a synchronous answer? What does an event contain, and who is allowed to depend on it? What order do consumers see, and what happens when they see something twice, something they cannot parse, or nothing for ten minutes? A strong design is explicit about each of these and treats event contracts with the same care as public APIs, because that is what they are.',
      rubric: [],
    },
    functional: {
      brief: 'List what the integration must make possible, in terms of business flows, and what you leave out.',
      prompts: [
        'Which business flows cross service boundaries?',
        'Which services need data owned by another service, and how fresh must it be?',
        'What should a new consumer be able to do without changes to existing services?',
      ],
      reference:
        '- **Browse and cart:** the cart shows product names and current prices, which the catalog owns.\n- **Checkout:** create an order, authorise payment, reserve stock, confirm or reject.\n- **After the order:** decrement stock, send confirmation, update search and "my orders" views, clear the cart.\n- **Changes at the source propagate:** a price or stock change reaches every service that keeps a copy.\n- **New consumers** (analytics, loyalty, fraud scoring) can subscribe to existing events without the producing team changing anything.\n- **Read models can be rebuilt** from the event history after a bug or for a new use.\n- Failed messages are visible, attributable to an owner and can be reprocessed.\n\nOut of scope unless asked: the internals of each service, the storefront UI, warehouse and carrier integration, recommendation and search ranking.',
      rubric: [
        {
          id: 'flows',
          text: 'Identifies the cross-service flows, in particular checkout and its consequences',
          weight: 2,
          level: 'must',
        },
        {
          id: 'data-needs',
          text: "Identifies which services need another service's data and how fresh",
          weight: 2,
          level: 'must',
        },
        {
          id: 'extensibility',
          text: 'Requires that new consumers can be added without producer changes',
          weight: 1,
          level: 'senior',
        },
        {
          id: 'rebuild',
          text: 'Lists rebuilding a read model and reprocessing failures as requirements',
          weight: 1,
          level: 'senior',
        },
      ],
    },
    nonFunctional: {
      brief:
        'State the non-functional requirements of the integration layer: delivery, ordering, latency, availability and evolvability.',
      prompts: [
        'What delivery guarantee do you promise consumers, and what do you require of them in return?',
        'What ordering do consumers get?',
        'Which service outages must checkout survive?',
      ],
      reference:
        '- **Delivery: at-least-once.** No event that describes a committed change is lost; duplicates are possible and consumers must be idempotent. Exactly-once effects are a property of consumer design, not of the broker.\n- **Ordering:** per aggregate (one order, one product), not global and not across aggregates.\n- **Failure isolation:** checkout succeeds while notification, search or analytics are down, and keeps accepting orders while inventory is briefly unavailable.\n- **Propagation delay:** typically under a second, with seconds acceptable; minutes is an incident for stock, tolerable for search.\n- **Evolvability:** a producer can deploy a compatible schema change without coordinating with consumers; incompatible changes are prevented mechanically.\n- **Durability and replay:** events are retained long enough to rebuild read models and to recover any consumer from an outage.\n- **Traceability:** one checkout can be followed across every service it touched.',
      rubric: [
        {
          id: 'at-least-once',
          text: 'States at-least-once delivery and the resulting obligation on consumers',
          weight: 3,
          level: 'must',
        },
        { id: 'ordering-scope', text: 'Scopes ordering to the aggregate', weight: 2, level: 'must' },
        { id: 'isolation', text: 'States which outages checkout must survive', weight: 2, level: 'senior' },
        {
          id: 'compatibility',
          text: 'Makes independent, compatible schema evolution a requirement',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    workload: {
      brief:
        'Assume: at peak 6,000 business events per second across all topics, of which 1,200 are order events; average load is a quarter of peak. Product and price changes are rare but arrive in bulk during a nightly import. Checkout volume is concentrated in evening hours and campaigns.',
      prompts: [
        'Which event streams are high-volume, and which are low-volume but bursty?',
        'Which consumers are fast and which are inherently slow?',
      ],
      reference:
        'Event volume is moderate for a log-based broker; no single topic is demanding. The variety is in the consumers: a projector that batches writes handles tens of thousands of events per second, while a consumer that commits a database transaction per event handles a few hundred per partition, and one that calls an external provider handles fewer. Catalog changes are bursty (a nightly import publishes millions of events in minutes) and every service with a local copy must absorb that. Lag, not broker throughput, is what limits the system, so partition counts are sized from the slowest consumer.',
      rubric: [
        {
          id: 'consumer-bound',
          text: 'Recognises consumer processing rate, not broker throughput, as the limiting factor',
          weight: 2,
          level: 'must',
        },
        { id: 'bursts', text: 'Anticipates bulk bursts such as catalog imports', weight: 1, level: 'senior' },
        {
          id: 'heterogeneous',
          text: 'Distinguishes fast batching consumers from slow transactional or external-call consumers',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    capacity: {
      brief:
        'Estimate broker storage, the partition count the slowest consumer needs, and how long catching up and replaying take. Work through the steps below.',
      prompts: ['Which of these numbers constrains the design most?'],
      reference:
        'About three terabytes of broker storage is unremarkable. The numbers that shape the design are operational: a partition count chosen from the slowest consumer with room to catch up (12, not the bare minimum of 3), and the fact that a naive 90-day replay takes more than a day. That last number means replay must be planned: retain compact, purpose-built history, write in batches, replay partitions in parallel, or start from a snapshot.',
      rubric: [
        {
          id: 'partitions',
          text: 'Derived the partition count from consumer throughput and added catch-up headroom',
          weight: 2,
          level: 'must',
        },
        {
          id: 'replay-cost',
          text: 'Computed replay duration and drew a conclusion about how rebuilds must be done',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    api: {
      brief:
        'Define the contracts: which calls stay synchronous, and what an event looks like on the wire. Give the envelope and one or two concrete events.',
      prompts: [
        'Which interactions remain request and response, and why each?',
        'What metadata does every event carry?',
        'For one event, would you send a notification or the full state? Why?',
      ],
      reference:
        '**Synchronous, deliberately few**\n\n- Client-facing reads and commands through the gateway.\n- `order → payment: authorise`. The buyer is waiting and must learn at once that a card was declined. The call has a tight timeout; on timeout the order stays pending.\n\nRule of thumb: a call stays synchronous when the caller cannot proceed without the answer *and* a person is waiting for it. Everything that is a consequence of something that already happened is an event.\n\n**Envelope**\n\n```json\n{\n  "eventId": "0f8e...",\n  "type": "OrderPlaced",\n  "aggregateId": "order-8841",\n  "aggregateVersion": 1,\n  "occurredAt": "2026-03-02T19:04:11Z",\n  "traceId": "...",\n  "payload": { "customerId": "c-17", "lines": [{"sku": "A1", "qty": 2, "unitPriceMinor": 1999}],\n               "currency": "EUR", "totalMinor": 3998 }\n}\n```\n\n`eventId` is the deduplication key; `aggregateVersion` lets a consumer detect gaps and stale updates.\n\n**Two styles, chosen per stream**\n\n- **Event-carried state transfer:** `ProductChanged` carries the whole current product. Consumers keep a local copy and never call the catalog at request time.\n- **Notification with the needed facts:** `OrderPlaced` carries what downstream services need to act (lines, totals), not the whole order with addresses.\n\nA bare notification (`{orderId}`) forces every consumer to call back, which recreates the synchronous coupling and reads state newer than the event.',
      rubric: [
        {
          id: 'sync-rule',
          text: 'Keeps specific interactions synchronous and gives a rule for the choice',
          weight: 3,
          level: 'must',
        },
        {
          id: 'envelope',
          text: 'Defines an envelope with a unique event id and an aggregate id',
          weight: 2,
          level: 'must',
        },
        {
          id: 'style-choice',
          text: 'Chooses between notification and state transfer per stream, with the trade-off',
          weight: 3,
          level: 'senior',
        },
        {
          id: 'version',
          text: 'Carries a per-aggregate version or sequence for gap and staleness detection',
          weight: 1,
          level: 'staff',
        },
      ],
    },
    dataModel: {
      brief: 'Define the topics, their keys, and the tables a service needs in order to publish and consume reliably.',
      prompts: [
        'How many topics, and what is the key of each?',
        'What does a consumer store to make processing idempotent?',
        "What does a service that keeps a local copy of another service's data store?",
      ],
      reference:
        '**Topics: one per aggregate type**, carrying all event types of that aggregate, keyed by aggregate id:\n\n- `orders.events` (key `orderId`): `OrderPlaced`, `OrderConfirmed`, `OrderRejected`, `OrderCancelled`\n- `inventory.events` (key `sku`), `payments.events` (key `orderId`)\n- `catalog.products` (key `productId`): **log-compacted**, the latest state per product is retained indefinitely\n\nOne topic per event type would lose the relative order of `OrderPlaced` and `OrderCancelled` for the same order.\n\n**Producer side:** `outbox(id, aggregate_id, type, payload, created_at)`, written in the same transaction as the business change.\n\n**Consumer side:**\n\n- `inbox(consumer, event_id, PRIMARY KEY (consumer, event_id))`, inserted in the same transaction as the effect; a duplicate violates the key and is skipped. Old rows are purged after the redelivery horizon.\n- Or a **version check** for state-like data: `UPDATE product_copy SET ..., version = :v WHERE product_id = :id AND version < :v`. Duplicates and stale events change nothing.\n\n**Local copies:** the cart keeps `product_copy(product_id, name, price_minor, version)`. It is a cache with a defined owner elsewhere; it holds only the fields the cart needs.\n\n**Dead-letter topic** per consumer group, carrying the original record plus error, attempt count and source offset.',
      rubric: [
        {
          id: 'topic-per-aggregate',
          text: 'Groups event types of one aggregate in one topic keyed by aggregate id, and says why',
          weight: 3,
          level: 'must',
        },
        { id: 'outbox', text: 'Publishes through an outbox or equivalent atomic mechanism', weight: 2, level: 'must' },
        {
          id: 'inbox',
          text: "Deduplicates in the consumer's own transaction (inbox or version check)",
          weight: 3,
          level: 'must',
        },
        { id: 'compaction', text: 'Uses a compacted topic for state-like streams', weight: 1, level: 'senior' },
        { id: 'minimal-copy', text: 'Keeps local copies minimal and marks their owner', weight: 1, level: 'senior' },
      ],
    },
    architecture: {
      brief:
        'Draw the architecture in the editor: the services and their stores, the broker, which arrows are synchronous calls and which are events, where schemas are governed, and where failed messages go.',
      prompts: [
        'Trace a checkout: which hops are synchronous?',
        'How does a committed change become an event without being lost?',
        'What happens to an event a consumer cannot process?',
      ],
      reference:
        "Clients reach catalog, cart and order through the gateway. Checkout makes **one** internal synchronous call, order to payment for authorisation. The order service commits the order and an outbox row together; a relay publishes `OrderPlaced`. Inventory consumes it, reserves stock with a conditional update, and publishes `StockReserved` or `StockRejected` through its own outbox; the order service consumes that and confirms or rejects (voiding the authorisation). Notification, the search and order-view projector, and any future consumer subscribe with their own consumer groups and affect nobody else.\n\nThe cart never calls the catalog at request time. It consumes `catalog.products` and serves from its local copy, so browsing a cart works while the catalog is down. Prices are re-validated at checkout.\n\nAll producers and consumers serialise with schemas held in a **schema registry**, which rejects incompatible changes.\n\nA consumer that fails on an event retries with backoff; a non-retryable failure goes to that consumer's **dead-letter topic** with an alert and an owner.\n\nStock reservation is asynchronous here, so an order can be accepted and then rejected a second later. If the business cannot accept that, reserve synchronously at checkout and pay for it with tighter coupling between order and inventory.",
      rubric: [
        {
          id: 'few-sync',
          text: 'Limits synchronous hops in checkout and justifies each one that remains',
          weight: 3,
          level: 'must',
        },
        {
          id: 'groups',
          text: 'Gives each consuming service its own consumer group so consumers are isolated',
          weight: 2,
          level: 'must',
        },
        {
          id: 'local-copy',
          text: 'Replaces request-time calls for reference data with a locally maintained copy',
          weight: 2,
          level: 'senior',
        },
        { id: 'dlq', text: 'Shows where unprocessable events go and who owns them', weight: 2, level: 'senior' },
        {
          id: 'stock-tradeoff',
          text: 'States the consequence of asynchronous stock reservation and the alternative',
          weight: 2,
          level: 'staff',
        },
      ],
    },
    technology: {
      brief:
        'Choose the broker, serialisation format, schema governance and outbox relay. Justify each against an alternative.',
      prompts: [
        'Log or queue, and what does the choice enable or cost?',
        'Which compatibility mode do you enforce, and what does it imply for deployment order?',
        'What does the broker\'s "exactly-once" cover here?',
      ],
      reference:
        "- **Kafka** as the backbone: an ordered, retained log per partition, independent consumer groups, replay, and compaction. **RabbitMQ** is the alternative when routing flexibility and per-message acknowledgement matter more than history; see the variants.\n- **Avro or Protobuf with a schema registry.** Compatibility is checked when a schema is registered, and again in the producer's build pipeline so a breaking change fails before deployment.\n  - `BACKWARD`: consumers on the new schema can read data written with the previous one. Upgrade **consumers first**.\n  - `FORWARD`: consumers on the previous schema can read new data. Upgrade **producers first**.\n  - `FULL` allows either order. The `_TRANSITIVE` variants check against all earlier versions, which is what replaying old history requires.\n  - A subject naming strategy based on topic and record name lets one topic carry several event types.\n- **Producer settings:** `acks=all` with idempotence (the defaults since Kafka 3.0), topic replication factor 3 and `min.insync.replicas=2`.\n- **Outbox relay:** change data capture (Debezium) or a polling publisher.\n- **Kafka transactions** make consume, process and produce atomic only when all of it is in Kafka. A consumer that writes to its database or calls a provider is outside that guarantee, hence inbox tables and idempotency keys.",
      rubric: [
        {
          id: 'broker-choice',
          text: 'Justifies the broker by replay, ordering and consumer independence, and names the alternative',
          weight: 2,
          level: 'must',
        },
        {
          id: 'compat-mode',
          text: 'Picks a compatibility mode and derives the deployment order from it',
          weight: 3,
          level: 'senior',
        },
        {
          id: 'ci-check',
          text: 'Checks compatibility before deployment, not only at runtime',
          weight: 1,
          level: 'senior',
        },
        {
          id: 'eos-scope',
          text: 'States correctly what Kafka transactions do and do not cover',
          weight: 2,
          level: 'staff',
        },
        {
          id: 'durability',
          text: 'Configures producers and topics so acknowledged events survive a broker loss',
          weight: 2,
          level: 'must',
        },
      ],
    },
    scaling: {
      brief: 'Explain how producers, the broker and consumers scale, and what limits each.',
      prompts: [
        'What sets the partition count of a topic?',
        'What happens to ordering if you add partitions later?',
        'How do you speed up a consumer that is slower than its input?',
      ],
      reference:
        "Producers and the broker have headroom at this volume. **Consumers are the constraint.** Within a consumer group a partition is processed by one member at a time, so the partition count is the ceiling on parallelism for that topic. Choose it from the slowest consumer's rate at peak, with room to catch up after an outage.\n\n**Adding partitions later** changes which partition a key maps to. Events for one order can then sit on two partitions and be processed out of order. For keyed topics, over-provision at creation, or migrate to a new topic with a controlled cut-over.\n\n**Speeding up a consumer**, cheapest first:\n\n1. Remove per-event remote calls; carry the data in the event or keep a local copy.\n2. Batch: one database transaction per poll, not per event.\n3. Process different keys of one partition concurrently while keeping each key sequential.\n4. More instances, up to the partition count.\n\n**Hot keys:** a best-selling product makes one partition of `inventory.events` hot. More partitions do not help; a faster handler or per-key batching does.\n\n**Bulk bursts:** the nightly catalog import should be throttled at the producer so it does not create lag for every consumer at once.",
      rubric: [
        {
          id: 'partition-ceiling',
          text: 'Explains that partitions cap consumer parallelism and sizes them from the slowest consumer',
          weight: 2,
          level: 'must',
        },
        {
          id: 'repartition',
          text: 'Knows that adding partitions breaks per-key ordering across the change',
          weight: 3,
          level: 'senior',
        },
        { id: 'consumer-speed', text: 'Improves per-event cost before adding instances', weight: 2, level: 'senior' },
        {
          id: 'hot-key',
          text: 'Recognises hot keys as a limit that partitioning does not solve',
          weight: 1,
          level: 'staff',
        },
      ],
    },
    consistency: {
      brief:
        "State what consistency each party can rely on: ordering, delivery, and the agreement between a service's database and what it published.",
      prompts: [
        'Can a consumer assume `StockReserved` arrives before `PaymentCaptured`?',
        'How do a database commit and an event publication stay in agreement?',
        'What does a user see when they read their own write through a read model?',
      ],
      reference:
        '- **Between services: eventual consistency**, normally well under a second.\n- **Database and events agree** because of the outbox: the event exists if and only if the transaction committed. Publishing directly after commit loses events on a crash; publishing before commit announces things that did not happen.\n- **Ordering is per key within one topic.** Events of different aggregates, or from different topics, can arrive in any order. A consumer that joins streams must tolerate either order: buffer, or model its state so that each event can be applied whenever it comes.\n- **Idempotent, order-tolerant consumers.** The inbox removes duplicates. The aggregate version rejects stale updates and reveals gaps.\n- **Retries can reorder.** A blocking retry keeps order and stalls the partition. A retry topic keeps the partition moving and lets later events of the same key overtake the failed one. Choose per consumer: a projector applying versioned state can take the reordering; a consumer applying deltas cannot.\n- **Reading your own writes:** a read model lags. The page after checkout reads from the order service; lists tolerate the delay.\n- **Stock:** the conditional update in the inventory database is the arbiter. Everything upstream of it (storefront availability, cart) is advisory.',
      rubric: [
        {
          id: 'dual-write',
          text: 'Explains the dual-write problem and how the outbox removes it',
          weight: 3,
          level: 'must',
        },
        { id: 'cross-order', text: 'Does not assume ordering across aggregates or topics', weight: 2, level: 'must' },
        {
          id: 'retry-order',
          text: 'Weighs blocking retries against retry topics in terms of ordering',
          weight: 2,
          level: 'staff',
        },
        {
          id: 'authority',
          text: 'Names the authoritative check for stock and treats replicated views as advisory',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    failure: {
      brief: 'Walk through failures of consumers, of the broker and of individual messages.',
      prompts: [
        'A consumer crashes after its side effect but before committing its offset: what happens?',
        'One message can never be processed: what happens to the messages behind it?',
        'A consumer had a bug for two days: how do you repair its data?',
      ],
      reference:
        '- **Crash after effect, before offset commit:** the events are redelivered; the inbox or version check makes the repeat harmless.\n- **Consumer down for an hour:** events wait in the log; on return it catches up. Retention must exceed the longest outage you intend to survive.\n- **Transient failure** (database timeout, provider 503): retry with backoff. Blocking retries are bounded so one bad dependency does not exceed the poll interval and trigger rebalances.\n- **Poison message** (cannot deserialise, violates an invariant): never retried forever. It goes to the dead-letter topic with context, and an alert fires. Because skipping breaks the sequence for that aggregate, the consumer either tolerates a gap by design or parks later events of the same key until the dead letter is resolved.\n- **Dead letters are work items:** each has an owning team, a dashboard, and a redrive tool that republishes to the consumer after a fix.\n- **Broker node loss:** with replication factor 3 and `min.insync.replicas=2`, producing and consuming continue.\n- **Relay down:** outbox rows accumulate and are published in order when it returns.\n- **Buggy consumer:** fix it, then rebuild. Create the read model anew under a new name, replay from the earliest offset with a new consumer group, compare, and switch readers over. Side effects such as emails are disabled during replay.\n- **Payment timeout on the synchronous hop:** the order stays pending; the outcome is resolved with the provider by idempotency key.',
      rubric: [
        {
          id: 'redelivery',
          text: 'Handles redelivery after a crash through idempotent processing',
          weight: 2,
          level: 'must',
        },
        {
          id: 'poison',
          text: 'Separates transient from non-retryable failures and bounds retries',
          weight: 2,
          level: 'must',
        },
        {
          id: 'dlq-order',
          text: 'Addresses what a dead-lettered event does to later events of the same aggregate',
          weight: 2,
          level: 'staff',
        },
        { id: 'dlq-ops', text: 'Gives dead letters an owner, an alert and a redrive path', weight: 2, level: 'senior' },
        {
          id: 'rebuild',
          text: 'Describes a rebuild by replay into a new model, with side effects suppressed',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    security: {
      brief: 'Consider what an event backbone changes for data protection and access control.',
      prompts: [
        'Who may publish to and read from each topic?',
        'What personal data ends up in events, and for how long?',
        'How do you honour an erasure request when events are retained?',
      ],
      reference:
        "- **Topic-level access control:** only the owning service may write to its topic; reads are granted per consumer. Without this, any service can forge `PaymentCaptured`.\n- **Authentication and encryption** between clients and brokers (mutual TLS or SASL), and between services.\n- **Data minimisation in events:** an event is copied to every consumer, its logs and its dead-letter topic, and kept for the retention period. Carry identifiers, not addresses or contact details, unless the consumer truly needs them. Never card data.\n- **Erasure:** an append-only log cannot delete one customer's records selectively. Options are to keep personal data out of long-lived topics, to bound retention for topics that contain it, to use compaction with tombstones for state topics, or to encrypt personal fields with a per-customer key and delete the key.\n- **Dead-letter topics and replay tooling** hold production data and can re-trigger effects; restrict and audit both.\n- **Schema registry** write access is a production control: a schema change can break every consumer.\n- **Inbound webhooks** from the payment provider are verified by a service before anything is published.",
      rubric: [
        { id: 'acl', text: 'Restricts who can produce to and consume from each topic', weight: 2, level: 'must' },
        {
          id: 'minimise',
          text: 'Minimises personal data in events and explains why events spread it widely',
          weight: 2,
          level: 'must',
        },
        { id: 'erasure', text: 'Has a credible answer for erasure with retained events', weight: 2, level: 'senior' },
        {
          id: 'tooling',
          text: 'Treats replay, redrive and schema registration as privileged operations',
          weight: 1,
          level: 'staff',
        },
      ],
    },
    monitoring: {
      brief:
        'Say what you would measure to know that events are flowing, being processed, and being processed correctly.',
      prompts: [
        'How do you express lag so that it means something to the business?',
        'How do you follow one checkout through asynchronous hops?',
        'How would you notice a consumer that is running but silently wrong?',
      ],
      reference:
        '- **Consumer lag in time** per group and partition: how old is the oldest unprocessed event. Alert thresholds differ by consumer: seconds for inventory, minutes for search.\n- **Outbox age:** oldest unpublished row per service.\n- **End-to-end latency:** `occurredAt` to processed, per consumer.\n- **Dead-letter rate and depth** per consumer, alerting at the first message.\n- **Rebalance frequency** and processing time per poll against the poll interval.\n- **Duplicates absorbed** by the inbox: a sudden rise points at commit problems or rebalances.\n- **Schema registry:** rejected registrations; deserialisation failures per topic.\n- **Tracing:** the trace context travels in event headers, so a checkout is one trace across synchronous and asynchronous hops.\n- **Silent divergence:** periodic reconciliation between source and copy (counts and version sums per key range), and business invariants such as "every confirmed order has a reservation".\n- **Broker health:** under-replicated partitions, in-sync replica shrinks, disk usage against retention.',
      rubric: [
        { id: 'lag-time', text: 'Measures lag in time with thresholds per consumer', weight: 2, level: 'must' },
        { id: 'dlq-alert', text: 'Alerts on dead letters', weight: 2, level: 'must' },
        { id: 'trace', text: 'Propagates trace context through event headers', weight: 1, level: 'senior' },
        {
          id: 'divergence',
          text: 'Detects silent divergence by reconciling copies with their source',
          weight: 2,
          level: 'staff',
        },
      ],
    },
    cost: {
      brief: 'Discuss what event-driven integration costs, and when you would use less of it.',
      prompts: [
        'What new work does every team take on?',
        'For which part of this system would you argue against events?',
      ],
      reference:
        'Events remove runtime coupling and add other costs. Every consumer must be idempotent and order-aware. Every team operates an outbox, dead letters and lag alerts. Event schemas become public contracts that are expensive to change. Debugging a flow means reading a trace, not a stack. Eventual consistency reaches the user interface and has to be designed for.\n\nThe platform itself costs too: a replicated Kafka cluster, a schema registry, CDC connectors, and the storage for retention. A managed service converts much of that into a bill.\n\nWhere to use less: order, payment and inventory change together in every checkout. If one team owns them, keeping them in **one deployable with one database** gives a local transaction where this design needs a saga, and events are published only for consumers outside that core. For a small shop that is usually the better trade. Splitting is justified when teams need independent releases or the parts scale very differently.\n\nRetaining everything forever for replay is rarely needed; compacted state topics plus bounded history cover most rebuilds at a fraction of the storage.',
      rubric: [
        {
          id: 'team-cost',
          text: 'Names the recurring per-team costs: idempotency, dead letters, schema contracts, debugging',
          weight: 2,
          level: 'must',
        },
        {
          id: 'less-events',
          text: 'Identifies a part of the system where a shared transaction is the better trade',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'platform-cost',
          text: 'Accounts for the platform: cluster, registry, connectors, retention',
          weight: 1,
          level: 'senior',
        },
      ],
    },
  },

  capacity: {
    givens: [
      { label: 'Peak event rate, all topics', value: '6,000 events/second' },
      { label: 'Average event rate', value: 'one quarter of peak' },
      { label: 'Average event size', value: '1.2 KB (1,200 bytes)' },
      { label: 'Retention and replication', value: '7 days, replication factor 3' },
      { label: 'Order events at peak / on average', value: '1,200 / 300 events/second' },
      { label: 'Slowest consumer of order events', value: '400 events/second per partition' },
      { label: 'Partitions chosen for the order events topic', value: '12' },
      { label: 'Replay throughput of a batching projector', value: '20,000 events/second' },
    ],
    steps: [
      {
        id: 'broker-storage',
        prompt: 'How much disk do seven days of events occupy across all replicas?',
        unit: 'TB',
        expected: 3.27,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked:
          'Average rate: 6,000 ÷ 4 = 1,500 events/second × 86,400 = 129,600,000 events/day × 1.2 KB = 155.52 GB/day. × 7 days = 1,088.64 GB. × 3 replicas = 3,265.92 GB ≈ **3.27 TB**.',
      },
      {
        id: 'min-partitions',
        prompt:
          'What is the minimum number of partitions the order events topic needs for the slowest consumer to keep up at peak, with no headroom?',
        unit: 'partitions',
        expected: 3,
        fullWithinPct: 0,
        partialWithinFactor: 2,
        worked:
          '1,200 events/second ÷ 400 events/second per partition = **3 partitions**. With exactly 3, the consumer never catches up after any interruption, which is why more are provisioned.',
      },
      {
        id: 'catch-up',
        prompt:
          'With 12 partitions and 12 consumer instances, the slowest consumer is down for 30 minutes at peak. How long does it take to clear the backlog once it is back, with peak traffic continuing?',
        unit: 'minutes',
        expected: 10,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked:
          'Backlog: 1,200 events/second × 1,800 seconds = 2,160,000 events. Capacity: 12 × 400 = 4,800 events/second, of which 1,200 is used by new traffic, leaving 3,600 for the backlog. 2,160,000 ÷ 3,600 = 600 seconds = **10 minutes**.',
      },
      {
        id: 'replay',
        prompt:
          'A new order view must be built by replaying 90 days of order events. The log keeps only 7 days, so the older events are read from an archive of the topic in object storage (for example written by a sink connector or by tiered storage), at the same rate. How long does the replay take with one batching projector?',
        unit: 'hours',
        expected: 32.4,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked:
          '90 days × 86,400 seconds × 300 events/second = 2,332,800,000 events. ÷ 20,000 events/second = 116,640 seconds ÷ 3,600 = **32.4 hours**. Long enough that a rebuild needs parallel replay across partitions, a snapshot to start from, or less history.',
      },
    ],
  },

  variants: [
    {
      id: 'log-outbox-registry',
      title: 'Kafka log with outbox, schema registry and local copies',
      graph: {
        nodes: [
          { id: 'client', kind: 'client', label: 'Shoppers', pos: [0, 240] },
          { id: 'gw', kind: 'api-gateway', label: 'API gateway', instances: 3, pos: [220, 240] },
          { id: 'catalog-svc', kind: 'service', label: 'Catalog service', instances: 3, pos: [440, 0] },
          { id: 'catalog-db', kind: 'nosql-db', label: 'Catalog DB', pos: [660, 0] },
          {
            id: 'cart-svc',
            kind: 'service',
            label: 'Cart service (local product copy)',
            instances: 3,
            pos: [440, 120],
          },
          { id: 'cart-store', kind: 'redis', label: 'Cart store', instances: 3, pos: [660, 120] },
          { id: 'order-svc', kind: 'service', label: 'Order service', instances: 4, pos: [440, 240] },
          { id: 'orders-db', kind: 'sql-db', label: 'Orders DB (orders, outbox, inbox)', pos: [660, 240] },
          { id: 'payment-svc', kind: 'service', label: 'Payment service', instances: 3, pos: [440, 360] },
          { id: 'psp', kind: 'external', label: 'Payment provider', pos: [660, 360] },
          { id: 'kafka', kind: 'kafka', label: 'Kafka (one topic per aggregate type)', instances: 3, pos: [880, 240] },
          { id: 'registry', kind: 'service', label: 'Schema registry', instances: 2, pos: [880, 120] },
          { id: 'inventory-svc', kind: 'service', label: 'Inventory service', instances: 4, pos: [1100, 120] },
          { id: 'inventory-db', kind: 'sql-db', label: 'Inventory DB (stock, inbox, outbox)', pos: [1320, 120] },
          { id: 'notifier', kind: 'worker', label: 'Notification consumer', instances: 2, pos: [1100, 240] },
          { id: 'mail', kind: 'external', label: 'Email and SMS provider', pos: [1320, 240] },
          { id: 'projector', kind: 'worker', label: 'Search and order-view projector', instances: 3, pos: [1100, 360] },
          { id: 'read-model', kind: 'nosql-db', label: 'Read models (search index, order views)', pos: [1320, 360] },
          { id: 'query-svc', kind: 'service', label: 'Storefront query service', instances: 3, pos: [1320, 480] },
          { id: 'mon', kind: 'monitoring', label: 'Lag, dead letters, traces', pos: [880, 480] },
        ],
        edges: [
          { id: 'e1', from: 'client', to: 'gw', kind: 'sync', label: 'HTTPS' },
          { id: 'e2', from: 'gw', to: 'catalog-svc', kind: 'sync' },
          { id: 'e3', from: 'gw', to: 'cart-svc', kind: 'sync' },
          { id: 'e4', from: 'gw', to: 'order-svc', kind: 'sync', label: 'checkout' },
          { id: 'e5', from: 'gw', to: 'query-svc', kind: 'sync', label: 'search, my orders' },
          { id: 'e6', from: 'catalog-svc', to: 'catalog-db', kind: 'sync' },
          { id: 'e7', from: 'cart-svc', to: 'cart-store', kind: 'cache' },
          { id: 'e8', from: 'order-svc', to: 'orders-db', kind: 'sync', label: 'order + outbox, one transaction' },
          {
            id: 'e9',
            from: 'order-svc',
            to: 'payment-svc',
            kind: 'sync',
            label: 'authorise (only internal sync call)',
          },
          { id: 'e10', from: 'payment-svc', to: 'psp', kind: 'sync' },
          { id: 'e11', from: 'orders-db', to: 'kafka', kind: 'cdc', label: 'outbox relay: orders.events' },
          {
            id: 'e12',
            from: 'catalog-svc',
            to: 'kafka',
            kind: 'async-publish',
            label: 'catalog.products (compacted), via outbox',
          },
          { id: 'e13', from: 'kafka', to: 'cart-svc', kind: 'consume', label: 'product and price state' },
          { id: 'e14', from: 'kafka', to: 'order-svc', kind: 'consume', label: 'stock and payment events' },
          {
            id: 'e15',
            from: 'kafka',
            to: 'payment-svc',
            kind: 'consume',
            label: 'order events in, payment events out',
          },
          {
            id: 'e16',
            from: 'kafka',
            to: 'inventory-svc',
            kind: 'consume',
            label: 'order events in, stock events out',
          },
          { id: 'e17', from: 'inventory-svc', to: 'inventory-db', kind: 'sync', label: 'reserve + inbox + outbox' },
          { id: 'e18', from: 'kafka', to: 'notifier', kind: 'consume' },
          { id: 'e19', from: 'notifier', to: 'mail', kind: 'sync' },
          { id: 'e20', from: 'kafka', to: 'projector', kind: 'consume' },
          { id: 'e21', from: 'projector', to: 'read-model', kind: 'sync', label: 'versioned upserts' },
          { id: 'e22', from: 'query-svc', to: 'read-model', kind: 'sync' },
          { id: 'e23', from: 'registry', to: 'kafka', kind: 'sync', label: 'schemas for every topic' },
          { id: 'e24', from: 'mon', to: 'kafka', kind: 'observes' },
          { id: 'e25', from: 'mon', to: 'order-svc', kind: 'observes' },
        ],
      },
      whenToPrefer:
        'Several teams with independent release cycles, consumers that will be added over time, and a need to rebuild read models or onboard new consumers from history. Ordering per aggregate and replay are first-class requirements.',
      tradeoffs:
        'A substantial platform to run: brokers, registry, connectors. Partition counts must be chosen early. Per-message handling is coarser than in a queue: one bad message blocks its partition unless the consumer deals with it. Every consumer carries inbox logic.',
    },
    {
      id: 'queue-routing',
      title: 'RabbitMQ with topic exchange and a queue per consumer',
      graph: {
        nodes: [
          { id: 'client', kind: 'client', label: 'Shoppers', pos: [0, 240] },
          { id: 'gw', kind: 'api-gateway', label: 'API gateway', instances: 3, pos: [220, 240] },
          { id: 'catalog-svc', kind: 'service', label: 'Catalog service', instances: 3, pos: [440, 0] },
          { id: 'catalog-db', kind: 'nosql-db', label: 'Catalog DB', pos: [660, 0] },
          { id: 'cart-svc', kind: 'service', label: 'Cart service', instances: 3, pos: [440, 120] },
          { id: 'order-svc', kind: 'service', label: 'Order service', instances: 4, pos: [440, 240] },
          { id: 'orders-db', kind: 'sql-db', label: 'Orders DB (orders, outbox, inbox)', pos: [660, 240] },
          { id: 'payment-svc', kind: 'service', label: 'Payment service', instances: 3, pos: [440, 360] },
          { id: 'psp', kind: 'external', label: 'Payment provider', pos: [660, 360] },
          {
            id: 'rabbit',
            kind: 'rabbitmq',
            label: 'RabbitMQ (topic exchange, quorum queue per consumer, dead-letter exchange)',
            instances: 3,
            pos: [880, 240],
          },
          { id: 'inventory-svc', kind: 'service', label: 'Inventory service', instances: 4, pos: [1100, 120] },
          { id: 'inventory-db', kind: 'sql-db', label: 'Inventory DB', pos: [1320, 120] },
          { id: 'notifier', kind: 'worker', label: 'Notification consumer', instances: 2, pos: [1100, 240] },
          { id: 'mail', kind: 'external', label: 'Email and SMS provider', pos: [1320, 240] },
          { id: 'projector', kind: 'worker', label: 'Order-view projector', instances: 2, pos: [1100, 360] },
          { id: 'read-model', kind: 'nosql-db', label: 'Order views', pos: [1320, 360] },
        ],
        edges: [
          { id: 'e1', from: 'client', to: 'gw', kind: 'sync' },
          { id: 'e2', from: 'gw', to: 'catalog-svc', kind: 'sync' },
          { id: 'e3', from: 'gw', to: 'cart-svc', kind: 'sync' },
          { id: 'e4', from: 'gw', to: 'order-svc', kind: 'sync' },
          { id: 'e5', from: 'catalog-svc', to: 'catalog-db', kind: 'sync' },
          { id: 'e6', from: 'cart-svc', to: 'catalog-svc', kind: 'sync', label: 'product and price lookups (cached)' },
          { id: 'e7', from: 'order-svc', to: 'orders-db', kind: 'sync' },
          { id: 'e8', from: 'order-svc', to: 'payment-svc', kind: 'sync', label: 'authorise' },
          { id: 'e9', from: 'payment-svc', to: 'psp', kind: 'sync' },
          { id: 'e10', from: 'order-svc', to: 'rabbit', kind: 'async-publish', label: 'outbox publisher, confirms on' },
          { id: 'e11', from: 'rabbit', to: 'inventory-svc', kind: 'consume', label: 'order.* queue' },
          { id: 'e12', from: 'inventory-svc', to: 'inventory-db', kind: 'sync' },
          { id: 'e13', from: 'rabbit', to: 'notifier', kind: 'consume' },
          { id: 'e14', from: 'notifier', to: 'mail', kind: 'sync' },
          { id: 'e15', from: 'rabbit', to: 'projector', kind: 'consume' },
          { id: 'e16', from: 'projector', to: 'read-model', kind: 'sync' },
          { id: 'e17', from: 'projector', to: 'order-svc', kind: 'sync', label: 'backfill API for rebuilds' },
        ],
      },
      whenToPrefer:
        'Moderate volume, a team that already runs RabbitMQ, and consumers that mostly want "do this once per message": flexible routing by key pattern, acknowledgement and redelivery per message, and dead-lettering built into the broker. Slow or failing messages do not block the ones behind them.',
      tradeoffs:
        'Classic and quorum queues delete a message once it is acknowledged, so there is no history to replay: a new or repaired read model needs a backfill API on the producer, and a new consumer sees only events from the moment its queue is bound. Ordering holds only with a single active consumer per queue, which caps throughput; competing consumers reorder. Local copies of catalog data are harder to bootstrap, so the cart falls back to cached synchronous lookups.',
    },
    {
      id: 'transactional-core',
      title: 'One transactional core, events only at its edge',
      graph: {
        nodes: [
          { id: 'client', kind: 'client', label: 'Shoppers', pos: [0, 120] },
          { id: 'gw', kind: 'api-gateway', label: 'API gateway', instances: 3, pos: [220, 120] },
          { id: 'storefront-svc', kind: 'service', label: 'Catalog and cart service', instances: 3, pos: [440, 0] },
          { id: 'catalog-db', kind: 'nosql-db', label: 'Catalog and cart store', pos: [660, 0] },
          {
            id: 'core',
            kind: 'service',
            label: 'Commerce core (order, payment, inventory modules)',
            instances: 4,
            pos: [440, 120],
          },
          { id: 'core-db', kind: 'sql-db', label: 'Core DB (schema per module, outbox)', pos: [660, 120] },
          { id: 'core-replica', kind: 'replica', label: 'Standby', pos: [660, 240] },
          { id: 'psp', kind: 'external', label: 'Payment provider', pos: [440, 240] },
          { id: 'kafka', kind: 'kafka', label: 'Kafka (published events only)', instances: 3, pos: [880, 120] },
          { id: 'notifier', kind: 'worker', label: 'Notification consumer', instances: 2, pos: [1100, 0] },
          { id: 'mail', kind: 'external', label: 'Email and SMS provider', pos: [1320, 0] },
          { id: 'projector', kind: 'worker', label: 'Search and analytics projector', instances: 2, pos: [1100, 120] },
          { id: 'read-model', kind: 'nosql-db', label: 'Read models', pos: [1320, 120] },
        ],
        edges: [
          { id: 'e1', from: 'client', to: 'gw', kind: 'sync' },
          { id: 'e2', from: 'gw', to: 'storefront-svc', kind: 'sync' },
          { id: 'e3', from: 'gw', to: 'core', kind: 'sync', label: 'checkout' },
          { id: 'e4', from: 'storefront-svc', to: 'catalog-db', kind: 'sync' },
          {
            id: 'e5',
            from: 'core',
            to: 'core-db',
            kind: 'sync',
            label: 'order + reservation + payment record, one transaction',
          },
          { id: 'e6', from: 'core-db', to: 'core-replica', kind: 'replication' },
          { id: 'e7', from: 'core', to: 'psp', kind: 'sync', label: 'authorise' },
          { id: 'e8', from: 'core-db', to: 'kafka', kind: 'cdc', label: 'outbox relay' },
          { id: 'e9', from: 'storefront-svc', to: 'kafka', kind: 'async-publish', label: 'product changes' },
          { id: 'e10', from: 'kafka', to: 'core', kind: 'consume', label: 'product and price state' },
          { id: 'e11', from: 'kafka', to: 'notifier', kind: 'consume' },
          { id: 'e12', from: 'notifier', to: 'mail', kind: 'sync' },
          { id: 'e13', from: 'kafka', to: 'projector', kind: 'consume' },
          { id: 'e14', from: 'projector', to: 'read-model', kind: 'sync' },
        ],
      },
      whenToPrefer:
        'One team, or a few that release together, owns order, payment and inventory, and the business wants checkout to be all-or-nothing with no "accepted, then rejected" orders. Events are used where they pay off most: to keep notification, search and analytics from ever affecting checkout.',
      tradeoffs:
        'The core is one deployable and one database: its modules scale and release together, and module boundaries hold only through discipline (separate schemas, no cross-module joins). The call to the payment provider still cannot be part of the database transaction. If teams or load later diverge, extracting a module means introducing the saga this variant avoided.',
    },
  ],

  checks: [
    {
      id: 'broker-connected',
      title: 'Services publish to or consume from a broker',
      check: {
        t: 'edge',
        from: { kind: ['service', 'worker', 'sql-db', 'nosql-db'] },
        to: { kind: ['kafka', 'rabbitmq'] },
      },
      severity: 'required',
      rationale:
        'The exercise is integration through events. Without a broker between services, a slow consumer of a fact is still on the path of the producer.',
    },
    {
      id: 'client-path',
      title: 'Clients can reach a service',
      check: { t: 'path', from: { kind: 'client' }, to: { kind: 'service' } },
      severity: 'required',
      rationale:
        'Browsing, cart and checkout remain synchronous, client-facing requests. The diagram should show where they enter.',
    },
    {
      id: 'no-direct-access',
      title: 'Clients do not connect to the broker or to stores directly',
      check: {
        t: 'no-edge',
        from: { kind: 'client' },
        to: { kind: ['kafka', 'rabbitmq', 'sql-db', 'nosql-db', 'redis'] },
      },
      severity: 'anti-pattern',
      rationale:
        'Events are facts stated by the owning service after validation. A client that publishes or writes directly can state anything.',
    },
    {
      id: 'no-external-publish',
      title: 'Third parties do not publish into the internal broker',
      check: { t: 'no-edge', from: { kind: 'external' }, to: { kind: ['kafka', 'rabbitmq'] } },
      severity: 'anti-pattern',
      rationale:
        'Provider callbacks must be authenticated, deduplicated and translated by a service before they become internal events.',
    },
    {
      id: 'own-data',
      title: 'More than one data store exists',
      check: { t: 'count', sel: { kind: ['sql-db', 'nosql-db', 'redis'] }, min: 2 },
      severity: 'recommended',
      rationale:
        'If every service shares one database, they are coupled through its schema and events add cost without independence. A deliberately shared transactional core is a valid exception.',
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
      rationale:
        'Authentication and rate limiting in one place, and no accidental public exposure of internal services.',
    },
    {
      id: 'broker-redundant',
      title: 'The broker is clustered',
      check: { t: 'redundant', sel: { kind: ['kafka', 'rabbitmq'] } },
      severity: 'recommended',
      rationale:
        'Every integration now depends on the broker. Replication across nodes is what lets an acknowledged event survive a node loss.',
    },
    {
      id: 'observed',
      title: 'Monitoring is part of the design',
      check: { t: 'count', sel: { kind: 'monitoring' }, min: 1 },
      severity: 'recommended',
      rationale:
        'Asynchronous failures are silent by default: nothing returns an error to a user when a consumer lags or dead-letters. Lag and dead-letter alerts are the only signal.',
    },
  ],

  injections: [
    {
      id: 'inventory-lag',
      kind: 'kafka-consumer-lag',
      narrative:
        "During a campaign the inventory service's consumer group falls 12 minutes behind on order events, and the gap is growing. Lag is spread evenly over all 12 partitions. Consumer CPU is low. Processing time per event rose from 2 ms to 45 ms after last week's release. The storefront shows products as available that are sold out; orders for them are accepted and rejected minutes later.",
      ask: 'What do the symptoms tell you about the cause? What do you do in the next ten minutes, what afterwards, and how do you keep lag from becoming oversell?',
      reference:
        '**Reading the symptoms.** Even lag rules out a hot key. Low CPU with high time per event means the consumer is waiting: a synchronous call or an unbatched database round trip was added per event. At 45 ms an instance handles about 22 events per second per partition, so 12 partitions give roughly 270 events per second against 1,200 arriving. No amount of waiting fixes that.\n\n**Now.** Roll back the release that added the per-event cost. Adding instances does nothing: 12 partitions are already served by 12 consumers, and the thirteenth sits idle.\n\n**Then.** Remove the remote call from the handler by carrying the needed data in the event or reading a local copy. Batch the database work per poll. If more is needed, process distinct keys of a partition concurrently while keeping each key in order.\n\n**Containment.** Lag must not turn into negative stock. The reservation is a conditional update in the inventory database, so late processing produces late rejections, not oversell. To reduce the rejections while lagging: have the storefront treat low stock conservatively, and if retracted orders are unacceptable for the campaign, switch checkout to a synchronous reservation for affected products.\n\n**Afterwards.** Alert on lag in seconds with a threshold of well under a minute for this consumer, and add a load test that fails the build when processing time per event regresses.',
      rubric: [
        {
          id: 'diagnosis',
          text: 'Infers a per-event blocking cost from even lag, low CPU and higher processing time',
          weight: 3,
          level: 'must',
        },
        {
          id: 'no-scale',
          text: 'Knows that consumers beyond the partition count do not add throughput',
          weight: 2,
          level: 'must',
        },
        {
          id: 'fix-handler',
          text: 'Fixes the handler (remove remote call, batch) before changing topology',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'authority',
          text: 'Shows why lag causes late rejections but not oversell, given an authoritative reservation',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'regression-guard',
          text: 'Adds a time-based lag alert and a guard against per-event cost regressions',
          weight: 1,
          level: 'staff',
        },
      ],
      wrongTurns: [
        {
          text: 'Increase the partition count of the order events topic to 48',
          why: 'Existing keys map to new partitions, so events of one order can be processed out of order, and the existing backlog stays on the old partitions. It also does not address the 45 ms per event.',
        },
        {
          text: 'Skip the backlog by resetting the group to the latest offset',
          why: 'Twelve minutes of orders would never be reserved against stock. The stock figures are then wrong permanently, not temporarily.',
        },
        {
          text: 'Raise `max.poll.records` so each poll fetches more',
          why: 'The handler is the bottleneck, not fetching. Larger batches at 45 ms each push the poll loop toward `max.poll.interval.ms` and cause rebalances on top of the lag.',
        },
      ],
      studio: {
        initialState:
          "The inventory consumer group reads `orders.events`, which has 12 partitions served by 12 instances. Before last week's release a handler took about 2 ms per event.",
        trigger:
          "A campaign raises order traffic, and processing time per event has risen from 2 ms to 45 ms since last week's release.",
        symptoms:
          'Lag is 12 minutes and growing, spread evenly across all 12 partitions. Consumer CPU is low. The storefront shows sold-out products as available, and orders for them are accepted and then rejected minutes later.',
        components: [
          'Inventory consumer group',
          'orders.events (12 partitions)',
          'Inventory DB',
          'Storefront availability',
          'Order service',
        ],
        reasoning:
          'Even lag across partitions rules out a hot key. Low CPU with a higher time per event means the handler waits on something per event, such as a remote call or an unbatched database round trip. At 45 ms an instance handles about 22 events per second, so 12 partitions give roughly 270 events per second against 1,200 arriving, and waiting will not clear the backlog. Instances beyond the partition count add nothing. Because the reservation is a conditional update in the inventory database, lag causes late rejections, not oversell.',
        mitigation:
          'Roll back the release that added the per-event cost. Do not add instances, increase partitions or reset offsets. While lag remains, make the storefront treat low stock conservatively, or reserve synchronously for affected products if retracted orders are unacceptable.',
        correction:
          'Remove the remote call from the handler by carrying the data in the event or reading a local copy, and batch database work per poll. If more is needed, process distinct keys of a partition concurrently while keeping each key sequential. Alert on lag in seconds with a threshold well under a minute for this consumer, and add a load test that fails the build when processing time per event regresses.',
        tradeoffs:
          'Carrying data in events or keeping local copies increases event size and adds a copy to keep in step. Batching raises the cost of a failed batch and must stay within the poll interval. Per-key concurrency adds complexity in order handling. A synchronous reservation avoids retracted orders but couples order and inventory. A conservative storefront loses some sales that would have succeeded.',
      },
    },
    {
      id: 'email-twice',
      kind: 'processed-not-committed',
      narrative:
        'The notification consumer polls 200 `OrderConfirmed` events. For each it calls the email provider, which accepts the message. After 140 of them the pod is killed for exceeding its memory limit. No offset from this batch was committed. Another instance takes over the partition.',
      ask: 'What do customers receive? Design the consumer so that this failure is harmless, and explain why the technique you would use for a database write is not enough here.',
      reference:
        'The new instance receives all 200 events again, and 140 customers get a second confirmation. Committing offsets more often shrinks the window; it never closes it.\n\nFor a **database effect** the fix is an inbox row in the same transaction as the effect. An **email is not in any transaction**: there is always a moment after the provider accepted and before anything was recorded. So the consumer has to choose its failure mode, and can narrow the gap:\n\n1. **Provider-side idempotency.** If the provider accepts an idempotency key, send the `eventId` (plus template). A repeat is then dropped by the provider. This is the only way to get an effectively-once email.\n2. **Record intent around the call.** Insert `(event_id, SENDING)` before calling and update to `SENT` after. On redelivery, `SENT` is skipped. `SENDING` is the ambiguous case: for an order confirmation, send again (a duplicate is better than none); for a one-time code or a "you were charged" text message, do not resend automatically.\n3. **Commit per record or small batch** for this consumer, since each record is slow anyway.\n\nThe same reasoning applies to any consumer that calls outside: a payment capture triggered by an event must carry an idempotency key derived from the event, because the provider is the only party that can deduplicate it.\n\nKafka\'s exactly-once processing does not help: it makes offsets and Kafka writes atomic, and an HTTP call is neither.',
      rubric: [
        {
          id: 'outcome',
          text: 'States that the whole uncommitted batch is redelivered and the completed part is duplicated',
          weight: 2,
          level: 'must',
        },
        {
          id: 'not-transactional',
          text: 'Explains why an external call cannot be made atomic with the offset or an inbox row',
          weight: 3,
          level: 'must',
        },
        {
          id: 'idempotency-key',
          text: 'Uses a provider idempotency key derived from the event where available',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'choose-mode',
          text: 'Chooses at-least-once or at-most-once per message type for the ambiguous case',
          weight: 2,
          level: 'staff',
        },
        {
          id: 'eos',
          text: 'Does not claim that broker transactions cover the external side effect',
          weight: 1,
          level: 'senior',
        },
      ],
      wrongTurns: [
        {
          text: 'Commit the offset before calling the provider',
          why: 'That is at-most-once: the same crash now loses 60 confirmations silently, with nothing to trigger a retry.',
        },
        {
          text: 'Enable exactly-once semantics in the consumer configuration',
          why: "Transactions cover Kafka reads and writes. The provider's API is outside them, so the email is still sent twice.",
        },
        {
          text: 'Remember sent event ids in an in-memory set',
          why: 'The memory died with the pod, and the redelivery went to another instance.',
        },
      ],
      studio: {
        initialState:
          'The notification consumer sends an email for each `OrderConfirmed` event by calling the email provider, and commits offsets after the batch.',
        trigger:
          'The pod is killed for exceeding its memory limit after 140 of a batch of 200 events have been sent, before any offset of the batch is committed. Another instance takes over the partition.',
        symptoms:
          'The provider has accepted 140 messages. The new instance has no record of them and starts from the last committed offset.',
        components: ['Notification consumer', 'orders.events', 'Email provider', 'Consumer offsets'],
        reasoning:
          "The whole uncommitted batch is redelivered and the 140 completed events are repeated, so customers receive a second confirmation. An inbox row works for a database effect because it commits with the effect. An email is outside any transaction, so there is always a moment after the provider accepted and before anything was recorded. Kafka's exactly-once processing covers offsets and Kafka writes, not an HTTP call.",
        mitigation:
          'There is nothing to undo for the emails already sent. Let the new instance finish the batch, and if the duplicates matter, tell customers or accept them for confirmations. Raise the memory limit or fix the leak that caused the kill.',
        correction:
          "Send the event id (with the template) as the provider's idempotency key where the provider supports one. Otherwise record `(event_id, SENDING)` before the call and `SENT` after, and on redelivery skip `SENT`. For the ambiguous `SENDING` state resend for an order confirmation, and do not resend automatically for one-time codes or charge notices. Commit per record or small batch for this consumer.",
        tradeoffs:
          'Resending on ambiguity favours a duplicate over a missing message; not resending favours the opposite, and the right choice depends on the message type. Provider idempotency depends on provider support and its retention window. Recording intent adds a write per email. Frequent commits shrink the window but never close it.',
      },
    },
    {
      id: 'breaking-schema',
      kind: 'incompatible-migration',
      narrative:
        'The order team replaces the numeric field `totalAmount` with an object `total { amountMinor, currency }` in `OrderPlaced` and removes the old field. To get the release out, they set the compatibility mode of that subject to `NONE`. Within minutes the notification consumer fails on every new event and stops advancing. The analytics consumer keeps running and records a revenue of zero for every new order.',
      ask: 'Contain the incident. Which of the two consumers worries you more? Then describe how such a change is made safely and what would have stopped this one.',
      reference:
        "**Which is worse.** The notification consumer failed loudly and lost nothing: the events are in the log and it resumes once it can read them. The analytics consumer is the dangerous one: it is **silently wrong**, and its output looks healthy. Stop it or flag its data from the incident start, and plan a replay of that window.\n\n**Containment.** New-format events are already in the topic and will stay, so rolling the producer back does not restore the consumers by itself; they must be able to read both shapes, or skip the bad range and reprocess it later. Options in order of preference: ship a consumer fix that reads both shapes; or roll the producer back to stop the bleeding, dead-letter the unreadable range for the notification consumer and redrive after the fix. Restore the compatibility mode at once.\n\n**The safe way: expand and contract, for events.**\n\n1. Add `total` as an optional field with a default and keep `totalAmount`. This is compatible; the producer fills both.\n2. Consumers migrate to `total` at their own pace. Track who still reads the old field.\n3. Removing `totalAmount` is a breaking change. Either keep it indefinitely, or introduce a new event version on a new topic or type and run both until the old one has no consumers.\n\n**What would have stopped it.** Compatibility enforced in the registry and in the producer's pipeline, with changes to compatibility settings restricted and reviewed. Consumer-driven contract tests, so the producer's build fails when it drops a field a consumer uses. Consumers that validate required fields and fail, not default to zero.",
      rubric: [
        {
          id: 'silent-worse',
          text: 'Identifies the silently wrong consumer as the greater risk and plans to repair its data',
          weight: 3,
          level: 'senior',
        },
        {
          id: 'log-persists',
          text: 'Recognises that events already written remain and consumers must cope with them',
          weight: 2,
          level: 'must',
        },
        {
          id: 'expand-contract',
          text: 'Describes additive change, consumer migration, and removal only through a new version',
          weight: 3,
          level: 'must',
        },
        {
          id: 'enforcement',
          text: 'Enforces compatibility mechanically and restricts overriding it',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'fail-loud',
          text: 'Makes consumers fail on missing required data instead of defaulting',
          weight: 1,
          level: 'staff',
        },
      ],
      wrongTurns: [
        {
          text: 'Roll back the producer and consider it resolved',
          why: 'The incompatible events are still in the topic. The notification consumer is still stuck on the first of them, and analytics has already stored zeros.',
        },
        {
          text: "Move the notification consumer's offset past the bad events",
          why: 'Those customers never get a confirmation. Dead-lettering keeps the events for a redrive; skipping discards them.',
        },
        {
          text: 'Ask all consumer teams to deploy at the same moment as the producer next time',
          why: 'Coordinated releases are the coupling the design set out to remove, and replays of old events would still break the new consumers.',
        },
      ],
      studio: {
        initialState:
          '`OrderPlaced` is published with a schema held in the schema registry, which normally rejects incompatible changes. The notification and analytics consumers read it in their own consumer groups.',
        trigger:
          "The order team replaces `totalAmount` with an object `total { amountMinor, currency }`, removes the old field, and sets the subject's compatibility mode to `NONE` to release.",
        symptoms:
          'Within minutes the notification consumer fails on every new event and stops advancing. The analytics consumer keeps running and records a revenue of zero for every new order.',
        components: [
          'Order service',
          'Schema registry',
          'OrderPlaced events',
          'Notification consumer',
          'Analytics consumer',
        ],
        reasoning:
          'The notification consumer failed loudly and lost nothing, since the events remain in the log. The analytics consumer is silently wrong and its output looks healthy, so it is the greater risk. The incompatible events are already in the topic, so rolling back the producer does not restore the consumers by itself.',
        mitigation:
          'Restore the compatibility mode at once. Prefer a consumer fix that reads both shapes. Otherwise roll the producer back to stop new bad events, dead-letter the unreadable range for the notification consumer and redrive it after the fix. Stop analytics or flag its data from the start of the incident and plan a replay of that window.',
        correction:
          "Change events by expand and contract: add `total` as an optional field with a default while keeping `totalAmount`, let consumers migrate, track who still reads the old field, and remove it only through a new event version on a new topic or type once the old one has no consumers. Enforce compatibility in the registry and in the producer's pipeline, restrict and review changes to compatibility settings, use consumer-driven contract tests, and make consumers fail on missing required fields instead of defaulting.",
        tradeoffs:
          'Expand and contract keeps both fields for a period and demands tracking of consumers. A new version on a new topic splits the ordering of one aggregate across topics during the overlap. Stricter compatibility slows producers down. Consumers that fail on missing data stop more often, which is visible but safer than silently wrong output. Dead-lettering preserves events at the cost of a redrive step.',
      },
    },
    {
      id: 'zone-cut',
      kind: 'network-partition',
      narrative:
        "The platform runs in three zones. Zone C loses connectivity to zones A and B but still receives traffic from the load balancer. Zone C holds one of the three Kafka brokers, a third of every service's instances, and the primary of the inventory database. The orders database primary is in zone A. Topics have replication factor 3 and `min.insync.replicas=2`; producers use `acks=all`.",
      ask: 'Describe what each side can and cannot do: checkout, publishing, consuming, stock reservation. Can an acknowledged event be lost? What happens when the partition heals?',
      reference:
        '**Kafka.** The broker in C cannot reach the controller quorum and is fenced; leadership of its partitions moves to in-sync replicas in A and B. Clients in A and B continue. A producer in C can reach only the isolated broker, whose writes cannot be replicated, so with `acks=all` they are never acknowledged and time out. **No acknowledged event is lost.** With `acks=1` the isolated broker would have acknowledged writes that are discarded when it rejoins.\n\n**Consumers in C** lose the group coordinator and are removed from their groups; members in A and B take over their partitions. Work the C instances finished but could not commit is redelivered elsewhere, which the inbox absorbs.\n\n**Checkout in C** cannot reach the orders database and fails. Those instances should fail their readiness checks so the load balancer stops sending them traffic. Browsing and carts in C can still be served from local copies: stale but available, which is the pay-off of state transfer.\n\n**Inventory** is the dangerous part. The primary is on the minority side. Failover tooling in A and B will promote a replica; the old primary in C must be unable to commit, through fencing or because synchronous replication blocks it. Otherwise both sides reserve stock, and the two histories cannot be merged. Until promotion completes, orders placed in A and B wait as pending.\n\n**Healing.** The broker in C rejoins as a follower and catches up. Consumers rejoin and groups rebalance. Outbox rows written during the cut are published in commit order, so per-aggregate order is preserved. Expect a burst of lag and of deduplicated redeliveries.',
      rubric: [
        {
          id: 'both-sides',
          text: 'Describes majority and minority behaviour for producers, consumers and checkout',
          weight: 2,
          level: 'must',
        },
        {
          id: 'no-loss',
          text: 'Explains why acks=all with min.insync.replicas=2 loses no acknowledged event, and what acks=1 would lose',
          weight: 3,
          level: 'senior',
        },
        {
          id: 'redelivery',
          text: 'Expects redelivery after consumers are reassigned and relies on idempotent processing',
          weight: 2,
          level: 'must',
        },
        {
          id: 'db-split',
          text: 'Identifies the isolated database primary as the split-brain risk and requires fencing',
          weight: 3,
          level: 'staff',
        },
        {
          id: 'readiness',
          text: 'Takes instances that cannot reach their dependencies out of rotation',
          weight: 1,
          level: 'senior',
        },
      ],
      wrongTurns: [
        {
          text: 'Switch producers to `acks=1` so zone C can keep publishing',
          why: 'The isolated broker would acknowledge events that no other replica has. They are truncated when it rejoins: confirmed to the producer, never seen by any consumer.',
        },
        {
          text: 'Enable unclean leader election to restore availability faster',
          why: 'It allows an out-of-sync replica to become leader, which discards acknowledged events. Leadership already moves safely here because in-sync replicas exist in A and B.',
        },
        {
          text: 'Let zone C keep reserving stock against its local inventory primary until the network returns',
          why: 'Zones A and B promote their own primary. Two primaries accept conflicting reservations, and reconciling them afterwards means cancelling confirmed orders.',
        },
      ],
      studio: {
        initialState:
          "The platform runs in three zones. Zone C holds one of three Kafka brokers, a third of every service's instances and the primary of the inventory database; the orders database primary is in zone A. Topics have replication factor 3, `min.insync.replicas=2` and producers use `acks=all`.",
        trigger: 'Zone C loses connectivity to zones A and B but continues to receive traffic from the load balancer.',
        symptoms:
          'Instances in zone C cannot reach the orders database or most brokers, and still accept requests. Zones A and B cannot reach the inventory primary.',
        components: [
          'Kafka brokers',
          'Consumer groups',
          'Checkout in zone C',
          'Inventory DB primary',
          'Orders DB primary',
          'Load balancer',
          'Outbox relay',
        ],
        reasoning:
          'The broker in C is cut off from the controller quorum and fenced, and leadership of its partitions moves to in-sync replicas in A and B. With `acks=all` and `min.insync.replicas=2` a write the isolated broker cannot replicate is never acknowledged, so no acknowledged event is lost; with `acks=1` it would acknowledge writes that are discarded on rejoin. Consumers in C are removed from their groups and their partitions move, so uncommitted work is redelivered and absorbed by the inbox. The inventory primary on the minority side is the split-brain risk: if A and B promote a replica while C can still commit, two histories of stock exist.',
        mitigation:
          'Fail readiness checks in zone C so the load balancer stops sending it traffic. Ensure the old inventory primary cannot commit, through fencing or synchronous replication, before a replica is promoted in A and B. Orders placed in A and B wait as pending until promotion completes. Do not switch to `acks=1` or enable unclean leader election.',
        correction:
          'Make fencing of a database primary part of the failover mechanism and test it. Make readiness depend on the dependencies an instance needs. Keep browsing and carts available from local copies. Rehearse the partition so that lag and redelivery after healing are expected and monitored.',
        tradeoffs:
          'Fencing and synchronous replication trade availability and write latency for the guarantee of a single history of stock. Pending orders trade immediate confirmation for correctness during failover. `acks=all` with `min.insync.replicas=2` stops producers on the minority side but protects acknowledged events. Serving stale local copies in C keeps browsing available at the cost of freshness.',
      },
    },
  ],

  followUps: [
    {
      prompt:
        "A team building a loyalty service needs the customer's tier at the time of each order, which is not in `OrderPlaced`. Add it to the event, or have them look it up?",
      difficulty: 'advanced',
      keyPoints: [
        'Ask who owns the data: the tier belongs to the customer domain, not to the order',
        'Adding it as an optional field is schema-compatible but makes the order service a carrier of data it does not own, and every such request grows the event',
        'A lookup at processing time reads the tier as of now, not as of the order, and couples the consumer to another service at runtime',
        'A local copy of customer tiers built from the customer service\'s events, joined by the consumer, keeps ownership clean; versioning or timestamps give "as of" semantics',
        'If the tier affected the order (a discount), then it is order data and belongs in the event',
      ],
    },
    {
      prompt:
        'A customer invokes their right to erasure. Order events containing their data are retained for two years and have been copied into several read models. What do you do?',
      difficulty: 'advanced',
      keyPoints: [
        'Prevention first: events should carry a customer id, not name, address or email',
        'For data already in events: per-customer encryption keys make deletion a key deletion (crypto-shredding)',
        'Compacted state topics can be cleared with a tombstone per key; ordinary topics only by retention expiry',
        'Erasure is itself an event that every consumer with a copy must handle, including dead-letter topics, backups and search indexes',
        'Legal retention duties (invoices, tax) can override erasure for some records; that is a legal decision to document, not an engineering one',
      ],
    },
    {
      prompt:
        'How would you find out that a read model or a local copy has silently diverged from its source, and how would you repair it without downtime?',
      difficulty: 'expert',
      keyPoints: [
        'Detect: periodic reconciliation by key range comparing counts and a checksum or sum of versions between source and copy',
        'Detect earlier: consumers check aggregate versions and report gaps instead of ignoring them',
        'Repair narrowly when possible: the source republishes current state for the affected keys',
        'Repair broadly by rebuilding into a new copy from a snapshot or compacted topic, then replaying the tail, and switching readers when it has caught up',
        'During replay, suppress external side effects and make sure the consumer can read every historical schema version',
      ],
    },
  ],
  references: [
    {
      title: 'Martin Fowler: What do you mean by "Event-Driven"?',
      url: 'https://martinfowler.com/articles/201701-event-driven.html',
      kind: 'article',
    },
    {
      title: 'Microservices.io: Transactional outbox pattern',
      url: 'https://microservices.io/patterns/data/transactional-outbox.html',
      kind: 'article',
    },
    {
      title: 'Apache Kafka documentation',
      url: 'https://kafka.apache.org/documentation/',
      kind: 'official',
      locator: 'Design: message delivery semantics, replication, log compaction',
    },
    {
      title: 'Confluent documentation: Schema evolution and compatibility',
      url: 'https://docs.confluent.io/platform/current/schema-registry/fundamentals/schema-evolution.html',
      kind: 'official',
    },
    {
      title: 'Enterprise Integration Patterns: Dead Letter Channel',
      url: 'https://www.enterpriseintegrationpatterns.com/patterns/messaging/DeadLetterChannel.html',
      kind: 'article',
    },
    {
      title: 'Martin Kleppmann, Designing Data-Intensive Applications',
      kind: 'book',
      locator: 'Chapter 11, Stream Processing',
    },
  ],
  studio: {
    statements: [
      {
        id: 'six-services',
        kind: 'constraint',
        category: 'other',
        text: 'The shop is split into six services, each owned by a different team and each with its own database: catalog, cart, order, payment, inventory and notification.',
      },
      {
        id: 'redesign-integration',
        kind: 'requirement',
        category: 'behaviour',
        text: 'Redesign how the services integrate, using events where they fit. Today they call each other over HTTP in long chains, so a slow notification service can fail a checkout and every new feature needs coordinated releases.',
      },
      {
        id: 'integration-scope',
        kind: 'exclusion',
        category: 'other',
        text: 'The task is the integration between the services (who tells whom what, in which form, with which guarantees), not the inside of each service.',
      },
      {
        id: 'peak-load',
        kind: 'assumption',
        category: 'traffic',
        text: 'At peak there are 6,000 business events per second across all topics, of which 1,200 are order events; average load is a quarter of peak.',
      },
      {
        id: 'catalog-bursts',
        kind: 'assumption',
        category: 'traffic',
        text: 'Product and price changes are rare but arrive in bulk during a nightly import; checkout volume is concentrated in evening hours and campaigns.',
      },
      {
        id: 'retention-slow-consumer',
        kind: 'assumption',
        category: 'data-volume',
        text: 'Events average 1.2 KB, are retained for 7 days with replication factor 3, and the slowest consumer of order events handles 400 events per second per partition.',
      },
    ],
    invariants: [
      'An event describing a business change exists if and only if the transaction that made the change committed. The producing service enforces this by writing an outbox row in the same database transaction as the change; a relay publishes from the outbox.',
      'Applying the same event to a consumer any number of times has the same effect as applying it once. Each consumer enforces this in its own database transaction, through an inbox row keyed by consumer and event id or through an aggregate version check, never through in-memory state.',
      'Events of one aggregate are published in commit order and a consumer never lets a stale update (an older aggregate version) overwrite newer state. A consumer that retries through a retry topic accepts reordering within a key and must be written to tolerate it. Nothing is assumed about the order of events of different aggregates or topics.',
      'Stock is never reserved below zero, in any state including consumer lag and failover: the conditional update in the inventory database is the single arbiter, and storefront availability and cart contents are advisory.',
      'An order is never confirmed without a successful stock reservation recorded for it, and an authorisation is voided when an order is rejected.',
      'No event that cannot be processed is silently discarded: it is retained in the dead-letter topic with its error context, owned by a team and reprocessable.',
    ],
    workflows: [
      {
        title: 'Checkout and stock reservation',
        steps: [
          'The shopper submits checkout through the gateway to the order service, which records the order as pending and makes the single internal synchronous call to the payment service to authorise the payment, with a tight timeout.',
          'If the authorisation is declined the buyer is told at once; if it times out the order stays pending and the outcome is resolved with the provider by idempotency key.',
          'On success the order service commits the order state and an outbox row in one transaction in the orders database.',
          'The outbox relay publishes OrderPlaced to orders.events, keyed by order id.',
          'The inventory service consumes OrderPlaced, and in one transaction inserts its inbox row, applies a conditional stock update and writes a StockReserved or StockRejected outbox row.',
          'The order service consumes that event, deduplicates it, and confirms the order, or rejects it so that the authorisation is voided, publishing the outcome through its own outbox.',
          'Notification, the projector and any future consumer read the same events in their own consumer groups and do not affect the checkout.',
        ],
      },
      {
        title: 'Consuming an event safely under redelivery and failure',
        steps: [
          'A consumer polls a batch of events from its partitions and, for each, starts a database transaction.',
          'It inserts (consumer, event id) into its inbox; if the key already exists the event is a duplicate and is skipped.',
          'It applies the effect and commits the transaction, then commits its offset; a crash between the two causes redelivery, which the inbox absorbs.',
          'A transient failure is retried with a bounded backoff so the poll interval is not exceeded.',
          "A non-retryable failure goes to the consumer's dead-letter topic with the record, error, attempt count and source offset, and an alert fires.",
          'Later events of the same key are either tolerated by design or parked until the dead letter is resolved; the owner fixes the cause and redrives the dead letters.',
        ],
      },
      {
        title: 'Propagating a price change to the cart',
        steps: [
          'The catalog service commits a product change and an outbox row in one transaction.',
          'The relay publishes the full current product state to the compacted topic catalog.products, keyed by product id.',
          'The cart service consumes it and updates its local product copy with a version check, so duplicates and stale events change nothing.',
          'Browsing a cart is served from the local copy and works while the catalog is down.',
          'Prices are re-validated at checkout.',
        ],
      },
    ],
    decisions: [
      {
        id: 'publication-mechanism',
        topic: 'How a committed change becomes a published event',
        considerations:
          "The forces are atomicity between the database and the broker, operational cost and latency. Publishing directly after commit loses events on a crash, and publishing before commit announces changes that never happened. An outbox written in the same transaction removes the dual write; the relay can be change data capture or a polling publisher, which differ in latency, load on the database and the connector to operate. A broker transaction cannot cover a write to the service's own database, so it does not replace the outbox. A different mechanism with the same atomic guarantee is acceptable if the reasoning shows how a crash at each point is handled.",
        rubric: [
          {
            id: 'pub-dual-write',
            text: 'Names the failure of each ordering of commit and publish and how the chosen mechanism avoids it',
            weight: 3,
            level: 'must',
          },
          {
            id: 'pub-relay',
            text: 'If a relay is used, compares the options on latency, database load and operational cost',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'pub-ordering',
            text: 'Says what ordering and duplicate behaviour the relay gives consumers',
            weight: 2,
            level: 'staff',
          },
        ],
      },
      {
        id: 'checkout-coordination',
        topic: 'Asynchronous reservation across services, or one transactional core',
        considerations:
          'Order, payment and inventory change together in every checkout. Reserving stock asynchronously through events keeps services independent and isolates failures, at the price of orders that are accepted and then rejected, and of compensation (voiding the authorisation). Reserving synchronously, or keeping the three in one deployable with one database, gives an all-or-nothing checkout and a local transaction, at the price of coupling, shared scaling and release. Which service decides, who compensates, and what the user sees while the outcome is pending are part of the record. Either choice is sound when it is tied to team structure, scale and what the business tolerates.',
        rubric: [
          {
            id: 'coord-tradeoff',
            text: 'States the consequence of the chosen coordination for the user and for coupling, and the alternative',
            weight: 3,
            level: 'must',
          },
          {
            id: 'coord-compensation',
            text: 'Identifies the compensating action and who performs it if reservation fails after authorisation',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'coord-fit',
            text: 'Ties the choice to team ownership, release independence and scale rather than to a pattern name',
            weight: 2,
            level: 'staff',
          },
        ],
      },
      {
        id: 'partition-key-ordering',
        topic: 'Topic layout, partition key and partition count',
        considerations:
          'Ordering holds only per key within one topic, so the key must be the aggregate id and events of one aggregate belong in one topic. Alternatives are one topic per event type, which loses relative order, or a different key, which loses per-aggregate order. The partition count caps consumer parallelism, and changing it later remaps keys, so it is sized from the slowest consumer with headroom to catch up. Hot keys limit what partitioning can do. A different layout is acceptable if it keeps the ordering each consumer needs and the reasoning is shown.',
        rubric: [
          {
            id: 'key-aggregate',
            text: 'Chooses a key that preserves the ordering consumers rely on and says what is not ordered',
            weight: 3,
            level: 'must',
          },
          {
            id: 'key-capacity',
            text: 'Derives the partition count from consumer throughput with headroom and notes that changing it later affects ordering',
            weight: 2,
            level: 'senior',
          },
          { id: 'key-hot', text: 'Considers hot keys or uneven load', weight: 1, level: 'staff' },
        ],
      },
      {
        id: 'idempotency-strategy',
        topic: 'Delivery semantics and how each consumer achieves idempotency',
        considerations:
          'At-least-once delivery with idempotent consumers is the usual baseline, because losing a committed change is worse than seeing it twice. For database effects an inbox row or a version check in the same transaction as the effect removes duplicates. For effects outside any transaction, such as email or a payment provider call, an idempotency key derived from the event is the only full answer, and otherwise the consumer must choose per message type between a possible duplicate and a possible loss. At-most-once suits effects where a duplicate is harmful and a loss is tolerable. Retry design (blocking or through a retry topic) interacts with ordering. Another strategy is acceptable if it states the failure window it leaves open.',
        rubric: [
          {
            id: 'idem-mechanism',
            text: 'Matches the deduplication mechanism to the kind of effect (database, version, external call)',
            weight: 3,
            level: 'must',
          },
          {
            id: 'idem-window',
            text: 'States the failure window the chosen mechanism leaves open and the fallback behaviour',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'idem-retry',
            text: 'Relates retry strategy to ordering for the consumer in question',
            weight: 2,
            level: 'staff',
          },
        ],
      },
    ],
    judgment: [
      {
        id: 'j-coupling-justified',
        text: 'Every synchronous call and every event in the design is justified by who needs an answer and who merely reacts, not by the presence of a broker',
        weight: 3,
        level: 'must',
      },
      {
        id: 'j-atomic-boundaries',
        text: 'Shows exactly where each local transaction ends and what could be lost or duplicated at every boundary between a database, the broker and an external provider',
        weight: 3,
        level: 'must',
      },
      {
        id: 'j-consumer-correctness',
        text: 'Each consumer remains correct under duplicates, reordering across aggregates and replay, and the design says how',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'j-user-visible',
        text: 'Anticipates what the user sees during eventual consistency or a late rejection, and decides how the design handles it',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'j-operability',
        text: 'Failure handling has an owner, a signal and a recovery path, and costs of operating the design are weighed against a simpler one that meets the requirements',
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
    checks: ['claims', 'references'],
    fingerprint: 'f4798d3633d35785',
    limitations:
      "Reviewed earlier (2026-12-08); that review's scope still applies. Part 7A added to the replay scenario that events older than the 7-day retention are read from a topic archive in object storage (sink connector or tiered storage); an independent model checked the change. No human review.",
  },
})
