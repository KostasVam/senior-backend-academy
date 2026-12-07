import { definePrimers } from '@/content/define'

export default definePrimers('rabbitmq', [
  {
    subtopic: 'routing-topology',
    summary:
      'In AMQP 0-9-1 a producer never writes to a queue. It publishes to an **exchange** with a **routing key**, and **bindings** between the exchange and queues decide where a copy of the message goes. Consumers read from queues. The topology (exchanges, queues, bindings) is what makes RabbitMQ a router rather than just a queue.\n\nMost design mistakes here come from not knowing what happens to a message that matches no binding, and from forgetting that one queue delivers each message to only one consumer.',
    keyPoints: [
      'The four exchange types: `direct` (routing key equals binding key), `topic` (dot-separated words, `*` matches exactly one word and `#` matches zero or more), `fanout` (ignores the key, copies to every bound queue) and `headers` (matches on message headers with `x-match` of `all` or `any`).',
      'The **default exchange** is a nameless `direct` exchange where every queue is bound under its own name. This is why publishing with the queue name as routing key appears to "write to the queue".',
      'A message that matches no binding is silently dropped. Two defences: publish with the `mandatory` flag so the broker returns it (`basic.return`), or configure an **alternate exchange** on the exchange.',
      'One message goes to one consumer of a queue. Publish/subscribe means one queue per subscriber, bound to the same exchange; consumers of the same queue compete instead.',
      'Exchanges can be bound to other exchanges, so routing can be layered, for example a topic exchange that feeds a fanout exchange.',
      'Declaring is idempotent only when the arguments match. Redeclaring an existing queue with different durability or arguments fails with `PRECONDITION_FAILED`, so topology changes need a migration plan and not just an edited declaration.',
      'Queue types matter for topology as well: classic queues, quorum queues (replicated, Raft-based) and streams (an append-only log). In RabbitMQ 4.x classic mirrored queues are removed.',
    ],
    pitfalls: [
      'Using a `topic` or `direct` exchange and assuming publishing succeeds only if somebody listens. With no matching binding the message disappears without an error, and the bug shows up as missing data.',
      'Having several services consume from one queue and expecting each to see every message. They split the messages instead, and each service silently sees a fraction.',
      'Building a topic key scheme with no convention, for example mixed word order, so that later bindings cannot select by the dimension they need. Key design is an API.',
      'Treating auto-delete or exclusive queues as durable subscriptions. They disappear with the connection or the last consumer, and messages published meanwhile are lost.',
    ],
    interviewAngle:
      'Interviewers describe a flow such as order events going to billing, shipping and an audit log, and ask for the topology. A strong answer names the exchange type and why, draws one queue per consuming service, shows the binding keys, and says what happens to unroutable messages and to a slow or absent consumer. Staff-level answers also cover who owns and versions the topology and what a redeclaration with changed arguments does in production.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'versions'], limitations: 'Claims read against RabbitMQ 4.4 documentation. Interview angle and pitfalls were read for balance, not verified.', fingerprint: '38c404645d16ef35' },
  },
  {
    subtopic: 'reliability',
    summary:
      'Reliability in RabbitMQ is a chain of separate settings, and a message is lost at the weakest link: the publisher to the broker, the broker to disk and replicas, and the broker to the consumer. Each link has its own mechanism (**publisher confirms**, durable queues with persistent messages, quorum replication, consumer **acknowledgments**), and none of them is on by default in the way people assume.\n\nWhat the chain gives you is **at-least-once** delivery. Duplicates and redelivery are the price, so consumers must tolerate them.',
    keyPoints: [
      'Consumer acks: with manual acknowledgment a message stays unacknowledged until `basic.ack`. If the channel closes first, it is requeued and redelivered with the `redelivered` flag set. Auto-ack removes the message on delivery and can lose it.',
      '**Publisher confirms** tell the producer that the broker has taken responsibility: for a durable queue, after the message is persisted, and for a quorum queue, after a majority has written it. Confirms are asynchronous and batchable; AMQP transactions are far slower.',
      'Surviving a restart needs both a durable queue and a persistent message (`delivery_mode` 2). Either alone is not enough. Persistent messages are not synced one by one: confirms are what tell you they are safe.',
      '**Prefetch** (`basic.qos`) caps the unacknowledged messages per consumer or channel. Without a limit one consumer can hoard a backlog while others idle. A low value spreads work more evenly but lowers throughput, because the broker waits for acknowledgments before sending more.',
      'A **dead-letter exchange** receives messages that are rejected or nacked without requeue, that expire (per-message TTL or a queue-level message TTL), or that overflow a length limit. Quorum queues also dead-letter after `x-delivery-limit` redeliveries.',
      'Retry design: immediate requeue creates a hot loop on a poison message. Common alternatives are a delay queue (TTL, then dead-letter back to the work exchange), a bounded retry count in a header, and a parking queue. From RabbitMQ 4.3, quorum queues can also delay redelivery of returned messages natively.',
      '**Quorum queues** replicate with Raft, need a majority, tolerate the loss of a minority of nodes, and are the default recommendation for durable queues. They always persist, so they are not for transient high-churn data.',
    ],
    pitfalls: [
      'Turning on durable queues and persistent messages and calling it reliable, without publisher confirms. A crash between publish and write loses the message and the producer never learns of it.',
      'Requeueing on every exception. A message that can never succeed loops forever, burns CPU and blocks the messages behind it.',
      'Acking before the work is done (or auto-ack) to get throughput. A consumer crash then loses the message with no trace.',
      'Relying on per-message TTL in a classic queue to expire messages promptly. Expiry is checked at the head of the queue, so an expired message behind a live one can sit there.',
      'Assuming a confirm means the consumer processed it. It only means the broker accepted responsibility.',
    ],
    interviewAngle:
      'The usual prompt is "how do you make sure no message is lost, and what do you do when processing keeps failing". A strong answer walks the three links in order, names the mechanism for each, and then states plainly that the result is at-least-once and that consumers must be idempotent. It designs the retry path with a limit, a delay and a dead-letter destination, and says what a quorum queue costs in latency and disk compared with a classic queue.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'versions'], limitations: 'Claims read against RabbitMQ 4.4 documentation. Retry design and interview advice is judgement, read for balance, not verified.', fingerprint: 'e185c097c0fdfe88' },
  },
  {
    subtopic: 'messaging-models',
    summary:
      'Message brokers and event streaming platforms solve overlapping but different problems. A broker such as RabbitMQ routes messages to queues and removes them once consumers acknowledge them. A log such as Kafka keeps ordered, retained records that consumers read by offset and can read again.\n\nThe interview question is almost never "which is better" but what the workload needs: task distribution and flexible routing, or an ordered, replayable history shared by many independent readers.',
    keyPoints: [
      '**Competing consumers**: several consumers on one queue share the work. Throughput scales with consumers, but ordering is no longer guaranteed, because messages are processed concurrently and a requeued message returns out of order.',
      'Delivery guarantees: at-most-once (ack first, may lose), at-least-once (ack after work, may duplicate) and the claim of exactly-once, which in practice means at-least-once delivery plus idempotent processing or deduplication.',
      'RabbitMQ is a smart broker with simple consumers: the broker tracks per-message state, routes by exchange and binding, and supports per-message TTL, priorities and dead-lettering. Once acknowledged, a message is gone.',
      'Kafka is a retained log: consumers track offsets, many consumer groups read the same data independently, history can be replayed, and ordering is guaranteed within a partition. Parallelism is capped by the partition count.',
      'RabbitMQ streams (an append-only log type, in RabbitMQ since 3.9) give it non-destructive reads and replay, so the line is blurrier than it was, but the ecosystem for stream processing and connectors differs widely.',
      'Choose a broker for work queues, request-style flows and rich routing with moderate volume. Choose a log for event sourcing, analytics feeds, replay after a bug and very high throughput with many readers.',
      'Backpressure differs: a queue grows when consumers are slow (watch depth and age), while a log lets a slow consumer lag without affecting others until retention drops its data.',
    ],
    pitfalls: [
      'Picking Kafka or RabbitMQ by popularity and then fighting it, for example building delay queues and per-message priorities on a log, or replay and long retention on a classic queue.',
      'Promising exactly-once because the broker or client has a setting of that name. The guarantee covers a defined scope (for instance Kafka read-process-write within Kafka), and a side effect such as an email or payment is outside it.',
      'Adding consumers to a queue to fix throughput and discovering that strict ordering was a requirement. Ordering needs a single consumer per ordered key, or partitioning by key.',
      'Ignoring queue growth. An unbounded backlog hides a consumer problem until memory or disk alerts fire.',
    ],
    interviewAngle:
      'Interviewers ask when you would use RabbitMQ rather than Kafka, and probe the answer with requirements: ordering, replay, fan-out to new consumers later, message size, latency, routing. A strong answer states the retention and consumption model of each, gives a decision tied to the workload, and is explicit about delivery semantics: at-least-once plus idempotent consumers, with the side effect named. Staff-level answers also mention operational cost and team familiarity as real inputs.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'versions'], limitations: 'Factual claims read against RabbitMQ and Kafka documentation. The broker-versus-log decision advice is judgement, read for balance, not verified.', fingerprint: '127f20997503efe7' },
  },
])
