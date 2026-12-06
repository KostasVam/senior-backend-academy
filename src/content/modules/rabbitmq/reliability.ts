import { code, defineQuestions } from '@/content/define'

export default defineQuestions('rabbitmq', 'reliability', [
  {
    id: 'rabbitmq-reliability-001',
    tags: ['consumer-acknowledgements', 'prefetch', 'unacked-messages', 'nack', 'dead-letter-exchange'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'single',
    title: 'A consumer that stays connected and receives nothing',
    prompt:
      'A rendering worker consumes the queue `invoice.render` with the code below. It runs well for a while after each restart and then stops receiving messages, although it stays connected and logs no errors other than occasional "render failed" warnings. The management UI shows the state in the table.\n\nWhat is the defect, and what is the right correction?',
    exhibits: [
      {
        id: 'consumer-code',
        kind: 'code',
        language: 'java',
        title: 'Consumer (RabbitMQ Java client)',
        code: code`
          channel.basicQos(20);
          channel.basicConsume("invoice.render", false, (consumerTag, delivery) -> {
              long tag = delivery.getEnvelope().getDeliveryTag();
              try {
                  renderer.render(delivery.getBody());
                  channel.basicAck(tag, false);
              } catch (RenderException e) {
                  log.warn("render failed, skipping message", e);
              }
          }, consumerTag -> { });
        `,
      },
      {
        id: 'queue-state',
        kind: 'table',
        title: 'Queue invoice.render, 20 minutes after the last restart',
        columns: ['Metric', 'Value'],
        rows: [
          ['Ready', 14200],
          ['Unacked', 20],
          ['Consumers', 1],
          ['Deliver rate', '0 /s'],
          ['Ack rate', '0 /s'],
          ['Publish rate', '35 /s'],
        ],
      },
    ],
    options: [
      {
        id: 'never-settled',
        text: 'Failed deliveries are never acknowledged or rejected, so each keeps a prefetch slot. Reject them with `requeue=false` in the catch block.',
        rationale:
          'Correct. With manual acknowledgements the broker sends at most 20 unsettled deliveries to this consumer. Every failure leaves one unsettled for ever; after the twentieth the window is full and delivery stops. "Unacked 20" with zero deliver and ack rates is that state. Rejecting without requeue settles the delivery; with a dead-letter exchange on the queue the message is kept for inspection.',
      },
      {
        id: 'prefetch-too-low',
        text: 'A prefetch of 20 is too small for this backlog, so the consumer is throttled. Raise it to several hundred.',
        rationale:
          'A larger window only delays the stall until that many failures have accumulated. A low prefetch limits concurrency; it cannot bring the delivery rate to zero while acknowledgements flow.',
      },
      {
        id: 'auto-ack',
        text: 'Manual acknowledgement is the problem. Consume with `autoAck=true` so that deliveries can never block the channel.',
        rationale:
          'Automatic acknowledgement removes the stall by removing the safety: a message counts as delivered when it is written to the socket, so a crash or a failed render loses it, and the prefetch limit no longer applies, so the backlog floods the worker.',
      },
      {
        id: 'channel-closed',
        text: 'The `RenderException` closes the channel, so the consumer is no longer registered. Recreate the channel and consumer after each failure.',
        rationale:
          'The exception is caught inside the callback, so the channel stays open; the table still shows one consumer. Had the channel closed, its unacknowledged deliveries would have been requeued and "Unacked" would be 0.',
      },
      {
        id: 'flow-control',
        text: 'With 14,200 ready messages the queue is in flow control and has suspended deliveries. Add consumers to drain it.',
        rationale:
          'Flow control throttles publishers, not deliveries, and publishing continues at 35 per second. A second consumer with the same code would work until it too had 20 failed deliveries.',
      },
    ],
    answer: 'never-settled',
    explanation:
      'In manual acknowledgement mode every delivery stays **unacknowledged** on the broker until the consumer settles it with `basic.ack`, `basic.nack` or `basic.reject`, or until its channel closes. `basic.qos(20)` tells the broker not to have more than 20 such deliveries outstanding for this consumer.\n\nThe happy path acknowledges. The catch block only logs. A failed message is therefore never settled: it is not redelivered, not dropped and not dead-lettered. It simply occupies one of the 20 slots. Each failure shrinks the effective window by one, the worker gets gradually slower, and after 20 failures the broker has no slot left and sends nothing. A restart closes the channel, the 20 messages return to the queue, and the cycle starts again, which is why the worker "runs well for a while".\n\nThe log message says "skipping", and that is the intent to implement explicitly: `channel.basicReject(tag, false)` (or `basicNack` with `requeue=false`). With a dead-letter exchange configured on the queue, the rejected message is routed there for inspection instead of being discarded. Requeueing instead (`requeue=true`) would hand the same failing message straight back and create a hot redelivery loop.',
    productionImplications:
      'Every code path in a consumer must end in exactly one settlement, including exceptions you did not anticipate; a `finally`-style guard or the framework\'s error handler is safer than per-exception catch blocks. Alert on "unacked equals prefetch while ack rate is zero" and on consumer utilisation. On quorum queues, and on all queue types before RabbitMQ 4.3, the delivery acknowledgement timeout (30 minutes by default) eventually returns such deliveries to the queue and cancels the consumer or closes its channel, which hides the bug behind periodic hiccups. For poison messages prefer rejection to a dead-letter exchange, or the quorum queue delivery limit, over requeueing.',
    misconceptions: [
      {
        claim: 'If a consumer does not acknowledge a message, the broker redelivers it after a short while.',
        correction: 'An unacknowledged delivery stays assigned to that consumer until it is settled or the channel closes. Redelivery is triggered by a requeue or a closed channel, not by the passing of a few seconds; the only timer is the delivery acknowledgement timeout (30 minutes by default) where it applies.',
      },
      {
        claim: 'Prefetch only affects throughput.',
        correction: 'It is also the number of deliveries a consumer may hold unsettled. Leaked deliveries count against it until nothing more can be sent.',
      },
      {
        claim: 'Rejecting with `requeue=true` is the safe default for failures.',
        correction: 'For a message that fails deterministically it produces an endless immediate redelivery loop. Use a dead-letter exchange or a delivery limit.',
      },
    ],
    modelAnswer:
      'Unacked is exactly the prefetch, twenty, and the deliver and ack rates are zero, so the consumer\'s window is full of deliveries it never settled. The code only acks on success; in the catch block it logs and does nothing, so each failed message stays unacknowledged and holds a prefetch slot. After twenty failures the broker cannot send anything more. A restart requeues them, which is why it works for a while again. The fix is to settle every delivery: in the catch block reject with requeue false, and configure a dead-letter exchange on the queue so the failed messages are kept for inspection. I would not requeue them, because a message that fails deterministically would just loop.',
    followUps: [
      {
        prompt: 'How would you choose the prefetch value for this worker, and what goes wrong at the extremes?',
        difficulty: 'intermediate',
        keyPoints: [
          'Prefetch bounds in-flight work per consumer; start near the concurrency the worker can really process',
          'Too high: one consumer hoards messages that idle consumers could take, memory grows, and many messages are redelivered when it dies',
          'Too low (1) with fast handlers: throughput is limited by the round trip per acknowledgement',
          'For long, uneven jobs a small prefetch gives fairer distribution across workers',
        ],
      },
      {
        prompt: 'The team changes the catch block to `basicNack(tag, false, true)`. Describe what happens with a message that always fails, on a quorum queue.',
        difficulty: 'advanced',
        keyPoints: [
          'The message is requeued and redelivered immediately, to this or another consumer, in a tight loop',
          'It consumes CPU and delays healthy messages',
          'Quorum queues have a delivery limit (20 by default since RabbitMQ 4.0), after which the message is dropped or dead-lettered',
          'From RabbitMQ 4.3, returns made with basic.nack and requeue do not count toward that limit while basic.reject does, so the choice of method decides whether the loop ever ends',
        ],
      },
    ],
    prerequisites: ['Queues and consumers', 'Manual acknowledgements'],
    versions: [
      { tech: 'RabbitMQ', range: '3.x and 4.x', note: 'Per-consumer prefetch and manual acknowledgement semantics.' },
      { tech: 'RabbitMQ', range: '4.3+', note: 'Delivery acknowledgement timeouts apply to quorum queues only.' },
    ],
    references: [
      { title: 'RabbitMQ documentation: Consumer Acknowledgements and Publisher Confirms', url: 'https://www.rabbitmq.com/docs/confirms', kind: 'official' },
      { title: 'RabbitMQ documentation: Consumer Prefetch', url: 'https://www.rabbitmq.com/docs/consumer-prefetch', kind: 'official' },
      { title: 'RabbitMQ documentation: Consumers (delivery acknowledgement timeout)', url: 'https://www.rabbitmq.com/docs/consumers', kind: 'official' },
    ],
    hints: ['Compare the "Unacked" figure with a number in the code.', 'Follow a message through the catch block: who tells the broker what happened to it?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-06' },
  },
  {
    id: 'rabbitmq-reliability-002',
    tags: ['dead-letter-exchange', 'message-ttl', 'delayed-retry', 'x-death', 'poison-message'],
    difficulty: 'advanced',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'One trip through a TTL-based retry loop',
    prompt:
      'A team implements delayed retries with two queues:\n\n- `work.q` is bound to exchange `work.x` and has `x-dead-letter-exchange=retry.x`.\n- `retry.q` is bound to exchange `retry.x`, has **no consumers**, `x-message-ttl=30000` and `x-dead-letter-exchange=work.x`.\n\nAll bindings use the routing key `render`. A message arrives whose handler fails. Put the events of its first retry cycle in order.',
    items: [
      { id: 'publish', text: 'The publisher sends the message to `work.x`, which routes it to `work.q`.' },
      { id: 'reject', text: 'A consumer receives it from `work.q`, the handler fails, and the consumer rejects it with `requeue=false`.' },
      { id: 'dead-letter-out', text: '`work.q` dead-letters the message to `retry.x` with reason `rejected` recorded in its `x-death` header.' },
      { id: 'wait', text: 'The message waits in `retry.q`, where nothing consumes it.' },
      { id: 'expire', text: 'Thirty seconds after it entered `retry.q`, the message expires at the head of that queue.' },
      { id: 'dead-letter-back', text: '`retry.q` dead-letters the message to `work.x` with reason `expired`, and it joins the back of `work.q`.' },
      { id: 'redeliver', text: 'A consumer receives it again and reads the `x-death` count to decide between another attempt and a parking queue.' },
    ],
    order: ['publish', 'reject', 'dead-letter-out', 'wait', 'expire', 'dead-letter-back', 'redeliver'],
    explanation:
      'Dead-lettering is republishing. When a message is rejected without requeue, expires, or overflows a queue, the queue publishes it to its dead-letter exchange, by default with the original routing key. That makes a delay loop possible with nothing but queue arguments:\n\n1. The message is routed to the work queue.\n2. The handler fails and the consumer **rejects without requeue**. Requeueing would redeliver it at once.\n3. `work.q` republishes it to `retry.x` and records the event in `x-death` (queue, reason `rejected`, count).\n4. It lands in `retry.q`. With no consumers it can only wait.\n5. The queue TTL of 30 seconds passes.\n6. `retry.q` republishes it to `work.x` with reason `expired`. It is a new arrival in `work.q`, behind everything published in the meantime.\n7. The consumer sees it again. Its `redelivered` flag is **false**, because this is a fresh publish, so the retry count must come from `x-death`.\n\nNothing in the topology ends the loop. The consumer has to stop after a number of attempts, typically by publishing the message to a parking queue and acknowledging it.\n\n**The head-of-queue caveat.** Messages expire only when they reach the head of a queue. With one TTL for the whole queue that is always in order. With per-message TTLs of different lengths in one wait queue (the usual attempt at exponential backoff), a 5-second message behind a 5-minute message waits five minutes. Use one wait queue per delay.',
    productionImplications:
      'This pattern trades order for progress: the retried message returns behind newer ones, so do not use it where messages of one entity must be applied in sequence. Dead-lettering is at-most-once by default, so a message can be lost if the target queue is unavailable at that moment; quorum queues offer an at-least-once dead-letter strategy. Monitor the depth of each wait queue and of the parking queue. Newer brokers reduce the need for the pattern: quorum queues enforce a delivery limit (20 by default since 4.0) and, from RabbitMQ 4.3, have a built-in delayed retry with back-off for returned messages.',
    misconceptions: [
      {
        claim: 'The `redelivered` flag tells the consumer that this is a retry.',
        correction: 'It is set only for messages requeued to the same queue. A message that came back through dead-letter exchanges is a new publish; use the `x-death` header.',
      },
      {
        claim: 'Per-message TTL in one wait queue gives exponential backoff.',
        correction: 'Expiry happens only at the head of the queue, so a short TTL behind a long one waits for the long one. Use a separate queue per delay.',
      },
      {
        claim: 'The broker stops the loop after a few rounds.',
        correction: 'It drops a message in a dead-letter cycle only if no rejection occurred in the whole cycle. Here each round contains a rejection, so the application must count attempts.',
      },
    ],
    modelAnswer:
      'The message is routed to the work queue, the handler fails and the consumer rejects it without requeue. The work queue dead-letters it to the retry exchange and stamps x-death with reason rejected. It sits in the retry queue, which has no consumers, until the thirty second queue TTL expires, and then the retry queue dead-letters it back to the work exchange with reason expired, so it arrives at the back of the work queue as a new message. The consumer gets it again and has to read the x-death count to decide whether to try again or park it, because the redelivered flag is not set and nothing in the broker ends the loop. Two caveats I would mention: the message loses its place in the order, and TTL only fires at the head of the queue, so different delays need different wait queues.',
    followUps: [
      {
        prompt: 'The team wants delays of 5 seconds, 1 minute and 10 minutes for successive attempts. How do you build that, and why not with per-message TTL in `retry.q`?',
        difficulty: 'advanced',
        keyPoints: [
          'Expiry is evaluated at the head of the queue, so mixed TTLs block each other',
          'One wait queue per delay tier, each with its own queue TTL and the work exchange as dead-letter target',
          'The consumer picks the tier from the attempt count and publishes there (with confirms) before acknowledging the original',
          'Alternatives: quorum queue delayed retry (4.3+) or the delayed message exchange plugin',
        ],
      },
      {
        prompt: 'Where in this loop can a message be lost or duplicated, and how would you close those gaps?',
        difficulty: 'expert',
        keyPoints: [
          'Default dead-lettering does not use confirms internally: if the target queue is unavailable the message can be lost',
          'Quorum queues support at-least-once dead-lettering (with overflow reject-publish) at the cost of possible duplicates',
          'A consumer that publishes to a parking queue and then acks can crash in between, which duplicates the parked message',
          'All queues in the loop must be durable and replicated as the work queue is; consumers must be idempotent',
        ],
      },
    ],
    prerequisites: ['Consumer acknowledgements', 'Exchanges and bindings', 'Dead-letter exchanges'],
    versions: [
      { tech: 'RabbitMQ', range: '3.x and 4.x', note: 'Dead-letter exchanges and queue TTL; quorum queues support message TTL from 3.10.' },
      { tech: 'RabbitMQ', range: '4.0+', note: 'Quorum queues have a default delivery limit of 20.' },
      { tech: 'RabbitMQ', range: '4.3+', note: 'Quorum queues add built-in delayed retry for returned messages.' },
    ],
    references: [
      { title: 'RabbitMQ documentation: Dead Letter Exchanges', url: 'https://www.rabbitmq.com/docs/dlx', kind: 'official' },
      { title: 'RabbitMQ documentation: Time-To-Live and Expiration', url: 'https://www.rabbitmq.com/docs/ttl', kind: 'official' },
      { title: 'RabbitMQ documentation: Quorum Queues (poison message handling, delayed retry)', url: 'https://www.rabbitmq.com/docs/quorum-queues', kind: 'official' },
    ],
    hints: ['A rejected message is republished by the queue it was in.', 'What must be true of a message before a queue TTL can remove it?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-06' },
  },
  {
    id: 'rabbitmq-reliability-003',
    tags: ['publisher-confirms', 'durability', 'quorum-queues', 'consumer-acknowledgements', 'at-least-once', 'transactional-outbox'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'No lost orders between two services',
    prompt:
      'An order service publishes an `order.accepted` message to a three-node RabbitMQ 4.x cluster for every order it accepts; a fulfilment service consumes them. The requirement:\n\n*Once the order API has answered 201 to the customer, the message must not be lost, even if one broker node dies permanently. Fulfilment must act on every order; duplicates are tolerable as long as they are detected.*\n\nWalk through what must be configured and coded on each hop, from the order service to the fulfilment service. Then say where a message could still be lost or duplicated.',
    rubric: [
      { id: 'confirms', text: 'Publisher uses confirms and treats a message as sent only after the broker has confirmed it; handles nacks and timeouts by publishing again', weight: 3, level: 'must' },
      { id: 'durable-persistent', text: 'Durable exchange and queue with persistent messages, or a quorum queue (which is always durable and persists its messages)', weight: 2, level: 'must' },
      { id: 'replicated', text: 'Uses a replicated queue type: a quorum queue with three members, where a confirm means a majority has the message; notes that classic mirrored queues no longer exist in 4.x', weight: 3, level: 'must' },
      { id: 'manual-ack', text: 'Consumer uses manual acknowledgements and acknowledges only after the work is complete; unacknowledged messages are redelivered when the consumer or connection fails', weight: 3, level: 'must' },
      { id: 'unroutable', text: 'Covers unroutable messages with the mandatory flag or an alternate exchange, since a confirm alone does not prove the message reached a queue', weight: 2, level: 'senior' },
      { id: 'duplicates', text: 'Identifies both sources of duplicates (republish after a lost confirm, redelivery after a lost ack) and makes the consumer idempotent on a stable message or order id', weight: 2, level: 'senior' },
      { id: 'poison', text: 'Bounds redelivery: rejects to a dead-letter exchange or relies on the quorum queue delivery limit, and monitors the dead-letter queue', weight: 2, level: 'senior' },
      { id: 'confirms-vs-tx', text: 'Prefers confirms to AMQP transactions and can say why (transactions are synchronous and far slower; they do not give atomicity with the database)', weight: 1, level: 'senior' },
      { id: 'dual-write', text: 'Addresses the gap between committing the order in the database and publishing: a transactional outbox, or a justified ordering of the two steps', weight: 3, level: 'staff' },
      { id: 'residual', text: 'Names residual risks: loss of a majority makes the queue unavailable rather than lossy, queue length limits or TTLs that discard, default at-most-once dead-lettering', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Considers durable queues and persistent messages sufficient without publisher confirms',
      'Uses automatic acknowledgements on the consumer',
      'Claims exactly-once delivery between the two services',
      'Publishes before or after the database commit without discussing what happens when the second step fails',
      'Recommends mirrored classic queues on a 4.x cluster',
    ],
    explanation:
      'Follow the message and ask at each hop: who is responsible for it now, and how does the previous owner know?\n\n**Order service to broker.** Publishing is asynchronous; a successful `basicPublish` call proves nothing. With **publisher confirms** the broker acknowledges each message once it has taken responsibility. For a quorum queue that is when a majority of its members have written it. The publisher keeps every unconfirmed message and republishes on a nack, a timeout or a lost connection. Because a confirm does not prove routing, add the **mandatory flag** or an **alternate exchange**.\n\n**In the broker.** The exchange must be durable. The queue should be a **quorum queue** with members on all three nodes: it is replicated with Raft, always durable, and survives the permanent loss of one node with every confirmed message intact. A durable classic queue with persistent messages survives a restart of its node but lives on one node only. Classic mirrored queues were removed in RabbitMQ 4.0.\n\n**Broker to fulfilment.** The consumer uses **manual acknowledgements** and acknowledges after its work is committed. If it crashes first, the delivery is returned to the queue and redelivered. A bounded prefetch limits how much is in flight.\n\n**Where duplicates come from.** A confirm lost on the way back makes the publisher send the message again. An acknowledgement lost on the way to the broker makes the broker deliver it again. Both are unavoidable in an at-least-once design, so fulfilment deduplicates on the order id, atomically with its own state change.\n\n**Where loss can still happen.** Before the publish: if the service commits the order and crashes before the message is confirmed, the 201 may have been sent and no message exists. A **transactional outbox** closes that gap by writing the message in the same database transaction as the order and publishing from the table. After the queue: a poison message requeued for ever blocks or, once a delivery limit is reached, is dropped unless a dead-letter exchange is set; queue length limits and TTLs discard by design; default dead-lettering is at-most-once.',
    productionImplications:
      'Reliability here is a chain, and the usual gap is not a broker setting but the dual write between the database and the broker, followed by unhandled returns and nacks in the publisher. Use asynchronous confirms with a bounded set of outstanding messages; waiting for each confirm synchronously is simple but slow. Size the cluster so a majority survives your failure model: three nodes tolerate one, and a quorum queue without a majority stops accepting and delivering instead of risking loss. Monitor unconfirmed messages per publisher, unacknowledged messages per consumer, dead-letter queue depth and quorum queue member health, and test the whole path by killing a node and a consumer mid-flow.',
    misconceptions: [
      {
        claim: 'Durable queue plus persistent message means the message is safe once published.',
        correction: 'Without a confirm the publisher cannot know that the broker received it, let alone wrote it to disk. Durability describes what the broker does after it has the message.',
      },
      {
        claim: 'A quorum queue removes the need for publisher confirms.',
        correction: 'Replication protects confirmed messages. An unconfirmed message can be lost in flight whatever the queue type.',
      },
      {
        claim: 'Manual acknowledgement gives exactly-once processing.',
        correction: 'It gives at-least-once: if the acknowledgement is lost, the message is delivered again. Deduplication is the consumer\'s job.',
      },
    ],
    modelAnswer:
      'I go hop by hop. On the publishing side I use publisher confirms and only consider a message sent when the broker confirms it; anything nacked or unconfirmed after a timeout I publish again. A confirm does not prove the message reached a queue, so I also set the mandatory flag or an alternate exchange. In the broker I want a durable exchange and a quorum queue with three members. That is Raft replicated, a confirm means a majority has the message, and it survives the permanent loss of one node. Mirrored classic queues are gone in version four. On the consuming side, manual acknowledgements, sent after the fulfilment work is committed, with a sensible prefetch.\n\nThat is at-least-once, so duplicates appear in two places: I republish when a confirm is lost, and the broker redelivers when an ack is lost. Fulfilment therefore deduplicates on the order id in the same transaction as its own change.\n\nThe remaining holes: the dual write in the order service, where the order commits and the process dies before the publish is confirmed, which I close with a transactional outbox; poison messages, which I bound with a dead-letter exchange and the delivery limit; and configuration that discards on purpose, such as length limits or TTLs. If two nodes are lost, the queue stops rather than losing data, which is the trade I want here.',
    followUps: [
      {
        prompt: 'Publisher confirms and AMQP transactions both tell the publisher that a message is safe. What is the difference, and which would you use?',
        difficulty: 'advanced',
        keyPoints: [
          'A transaction (tx.select, tx.commit) blocks on every commit and is much slower; the RabbitMQ documentation cites a factor of about 250',
          'Confirms are asynchronous and can acknowledge many messages at once, so the publisher can pipeline',
          'AMQP transactions are not atomic with a database and their atomicity across several queues is limited',
          'Confirms need the publisher to track outstanding messages and handle nacks, returns and reconnects',
        ],
        modelAnswer:
          'Both end with the broker telling me the message is safe, but a transaction does it synchronously: I select transaction mode, publish, commit and wait, for every message or batch, and the RabbitMQ documentation puts the throughput cost at a factor of about two hundred and fifty. Confirms were added to avoid that. The channel is put in confirm mode, I keep publishing, and acknowledgements come back asynchronously, possibly covering several messages at once. The price is bookkeeping: I track unconfirmed messages by sequence number and republish on a nack or a broken connection. I would use confirms. An AMQP transaction would not give me what I really want anyway, which is atomicity with my database; for that I need an outbox.',
      },
      {
        prompt: 'One of the three nodes has been down for an hour when a second one fails. What do publishers and consumers of the quorum queue experience, and what happens when the nodes return?',
        difficulty: 'expert',
        keyPoints: [
          'With two of three members the queue works normally; confirms need the two remaining members',
          'With one of three there is no majority: no leader can commit, publishes are not confirmed and deliveries stop',
          'Publishers see confirms time out and must keep or buffer messages (the outbox absorbs this); nothing confirmed is lost',
          'When a second member returns, a leader is elected and members catch up from the log or a snapshot',
          'Forcing the queue to continue with a minority, or deleting members hastily, risks losing confirmed data',
        ],
        modelAnswer:
          'With one node down the queue is fine: two of three members are a majority, so publishes are confirmed and consumers are served. When the second node fails, the single remaining member cannot form a majority. Raft will not commit anything, so publishes to that queue are not confirmed and consumers receive nothing. From the publisher\'s side that looks like confirms timing out, which is exactly the case my outbox or publisher buffer exists for; messages wait there. Nothing that was already confirmed is lost, because it is on the surviving member and on the disks of the others. When a second member comes back, a leader is elected, the returning member catches up from the leader\'s log or a snapshot, and traffic resumes. What I would not do under pressure is force the minority to carry on or delete and recreate members, because that is how confirmed messages get lost.',
      },
    ],
    prerequisites: ['Exchanges and queues', 'At-least-once delivery', 'Majority quorums'],
    versions: [
      { tech: 'RabbitMQ', range: '3.8+', note: 'Quorum queues.' },
      { tech: 'RabbitMQ', range: '4.0+', note: 'Classic mirrored queues were removed; quorum queues and streams are the replicated types. Quorum queue delivery limit defaults to 20.' },
    ],
    references: [
      { title: 'RabbitMQ documentation: Reliability Guide', url: 'https://www.rabbitmq.com/docs/reliability', kind: 'official' },
      { title: 'RabbitMQ documentation: Consumer Acknowledgements and Publisher Confirms', url: 'https://www.rabbitmq.com/docs/confirms', kind: 'official' },
      { title: 'RabbitMQ documentation: Quorum Queues', url: 'https://www.rabbitmq.com/docs/quorum-queues', kind: 'official' },
    ],
    estimatedSeconds: 540,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-06' },
  },
])
