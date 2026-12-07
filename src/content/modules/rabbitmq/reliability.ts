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
  {
    id: 'rabbitmq-reliability-004',
    tags: ['publisher-confirms', 'durability', 'quorum-queues', 'at-least-once'],
    difficulty: 'foundational',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'What a publisher confirm does and does not tell you',
    prompt:
      'A publisher puts its channel in confirm mode (`confirm.select`) and publishes persistent messages to a RabbitMQ 4.x broker. Which statements about the acknowledgements it receives are true? Select all that apply.',
    options: [
      {
        id: 'disk',
        text: 'For a persistent message in a durable classic queue, `basic.ack` is sent only after the message has been persisted to disk.',
        rationale: 'True. For persistent messages routed to durable queues the documentation defines acceptance as persisting to disk; the broker may batch the fsync, which delays the ack, but it does not ack earlier.',
      },
      {
        id: 'quorum-majority',
        text: 'For a quorum queue, `basic.ack` means that a majority of the queue\'s replicas have accepted the message.',
        rationale: 'True. A quorum queue confirms once a quorum of its members has accepted the message and reported it to the leader.',
      },
      {
        id: 'consumer-received',
        text: '`basic.ack` tells the publisher that a consumer has received the message, which is why confirms give an end-to-end delivery guarantee.',
        rationale: 'False. Publisher confirms are about the broker taking responsibility. Consumer delivery and acknowledgement are a separate, later exchange the publisher never sees.',
      },
      {
        id: 'strict-order',
        text: 'Because a channel is an ordered stream, the publisher may rely on confirms arriving in exactly the order in which it published the messages.',
        rationale: 'False. Confirms usually arrive in publish order, but they are asynchronous and the documentation advises applications not to depend on their order.',
      },
      {
        id: 'multiple',
        text: 'A single `basic.ack` with `multiple` set can confirm every outstanding message up to a sequence number.',
        rationale: 'True. The broker may confirm a range in one frame, so the publisher must clear all entries up to that sequence number, not just one.',
      },
      {
        id: 'nack-unroutable',
        text: 'A message that matches no binding is reported to the publisher with `basic.nack`.',
        rationale: 'False. An unroutable message is confirmed positively as soon as the exchange has determined that no queue matches. `basic.nack` signals an internal error in a queue process, or a queue refusing the message, such as `reject-publish` overflow.',
      },
    ],
    answer: ['disk', 'quorum-majority', 'multiple'],
    explanation:
      'A publisher confirm is the broker saying "I have taken responsibility for this message". What that means depends on where the message went:\n\n- **Routed to durable queues, persistent message:** accepted once persisted to disk. Fsyncs are batched, so confirm latency can be a few hundred milliseconds under light load.\n- **Routed to a quorum queue:** accepted once a majority of the members have the message.\n- **Unroutable:** confirmed as soon as the exchange finds no destination. A mandatory message is first returned with `basic.return`.\n\nConfirms are asynchronous. Each carries a sequence number and possibly the `multiple` flag, which covers every outstanding message up to and including that number. They usually arrive in order, but code should not depend on it.\n\nA confirm says nothing about consumers. A consumer receiving and acknowledging the message happens later, on another channel, and is invisible to the publisher.\n\n`basic.nack` means the broker could not take responsibility, for example because of an internal error in the queue process or a queue that rejects publishes when full. The publisher should publish again. If the connection fails before a confirm arrives, the outcome is unknown, and republishing may create a duplicate.',
    productionImplications:
      'Publishers must keep every unconfirmed message until it is confirmed, handle `multiple`, republish on nack or connection loss, and bound the number of outstanding messages so that a slow broker applies back-pressure instead of exhausting memory. Because republishing after an unknown outcome creates duplicates, consumers must deduplicate. Confirms do not prove routing: pair them with `mandatory` and a return handler, or an alternate exchange. Monitor confirm latency; a sudden rise usually means disk or replication pressure on the broker.',
    misconceptions: [
      {
        claim: 'A publisher confirm means the message was delivered.',
        correction: 'It means the broker accepted responsibility for it. Delivery to a consumer is a separate step the publisher does not observe.',
      },
      {
        claim: 'Each published message gets its own confirm.',
        correction: 'The broker may confirm many messages with one `basic.ack` carrying the `multiple` flag.',
      },
    ],
    modelAnswer:
      'A confirm means the broker has taken responsibility for the message. For a persistent message to a durable classic queue that is after it is on disk; for a quorum queue it is when a majority of replicas have it. The broker can confirm a range at once with the multiple flag, so I clear everything up to that sequence number. Two things it does not mean: it is not a delivery receipt from a consumer, and an unroutable message is acked too, not nacked. And I should not depend on confirms arriving in publish order.',
    followUps: [
      {
        prompt: 'The connection drops while 300 messages are unconfirmed. What does the publisher know about them, and what should it do?',
        difficulty: 'intermediate',
        keyPoints: [
          'Their outcome is unknown: some may be enqueued, some not',
          'The publisher republishes all of them on a new channel after reconnecting',
          'Sequence numbers restart on the new channel, so tracking must be rebuilt',
          'Consumers will see some duplicates and must be idempotent',
        ],
      },
    ],
    prerequisites: ['Publishing to exchanges', 'Durable queues and persistent messages'],
    versions: [{ tech: 'RabbitMQ', range: '3.x and 4.x', note: 'Publisher confirm semantics per queue type as described in the documentation.' }],
    references: [
      { title: 'RabbitMQ documentation: Consumer Acknowledgements and Publisher Confirms', url: 'https://www.rabbitmq.com/docs/confirms', kind: 'official' },
      { title: 'RabbitMQ tutorial 7: Publisher Confirms', url: 'https://www.rabbitmq.com/tutorials/tutorial-seven-java', kind: 'official' },
    ],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', fingerprint: 'caa5ed076650c868', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against RabbitMQ documentation: consumer acknowledgements and publisher confirms.' },
  },
  {
    id: 'rabbitmq-reliability-005',
    tags: ['publisher-confirms', 'multiple-flag', 'duplicates', 'outstanding-confirms'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'An order publisher whose map of pending confirms keeps growing',
    prompt:
      'An order publisher tracks unconfirmed messages in a map keyed by publish sequence number. A scheduled job (not shown) republishes every entry that has stayed in the map for more than 30 seconds.\n\nIn production the map grows steadily during busy periods, and the fulfilment service receives duplicates of orders that the broker had in fact confirmed. There are no nacks in the logs.\n\nSelect the **one line** that causes this.',
    snippet: {
      language: 'java',
      code: code`
        ConcurrentNavigableMap<Long, Order> outstanding = new ConcurrentSkipListMap<>();
        channel.confirmSelect();
        channel.addConfirmListener(
            (seqNo, multiple) -> {                            // ack
                outstanding.remove(seqNo);
            },
            (seqNo, multiple) -> {                            // nack
                if (multiple) {
                    ConcurrentNavigableMap<Long, Order> nacked = outstanding.headMap(seqNo, true);
                    retryQueue.addAll(nacked.values());
                    nacked.clear();
                } else {
                    retryQueue.add(outstanding.remove(seqNo));
                }
            });

        for (Order order : batch) {
            outstanding.put(channel.getNextPublishSeqNo(), order);
            channel.basicPublish("orders.x", "order.created", true,
                    MessageProperties.PERSISTENT_BASIC, serialize(order));
        }
      `,
    },
    answer: [5],
    lineNotes: {
      '9': 'The nack path handles a range correctly: `headMap(seqNo, true)` is a view of every entry up to and including `seqNo`, and clearing the view removes them from the map.',
      '18': 'Taking the sequence number before `basicPublish` is the documented pattern. The number returned is the one this publish will carry.',
      '19': 'Publishing with `mandatory=true` is good practice. Returns would need a return listener, but they do not explain confirmed messages being republished.',
    },
    explanation:
      'Line 5 ignores the `multiple` flag. When the broker confirms with `multiple=true` and sequence number 120, it confirms **every** outstanding message up to and including 120. The listener removes only entry 120; entries 101 to 119 stay in the map although the broker has them.\n\nThe broker uses `multiple` whenever it can batch, which happens most under load. So during busy periods many confirmed messages stay behind, the map grows, and the 30-second sweeper republishes them. Fulfilment receives a second copy of orders that were never at risk.\n\nThe fix mirrors the nack branch:\n\n```java\nif (multiple) {\n    outstanding.headMap(seqNo, true).clear();\n} else {\n    outstanding.remove(seqNo);\n}\n```\n\nThe rest of the publisher is sound: the sequence number is read before the publish, the map is concurrent because the listener runs on a different thread, and the nack branch handles ranges.',
    productionImplications:
      'This bug is invisible in tests that publish slowly, because the broker then tends to confirm one message at a time. It shows up as memory growth in the publisher and as duplicate processing downstream, which teams often blame on the consumer. Prefer a maintained abstraction (for example the confirm callbacks of a framework) over hand-written bookkeeping, test it with bursts, and export the number of outstanding confirms as a metric: it should stay near the in-flight window, not grow.',
    misconceptions: [
      {
        claim: 'The broker sends one confirm per message.',
        correction: 'It may confirm many messages with one ack carrying `multiple=true`; the publisher must treat it as a range.',
      },
      {
        claim: 'Duplicates downstream always mean the consumer redelivered or failed to acknowledge.',
        correction: 'Publishers that republish messages they wrongly believe unconfirmed are an equally common source.',
      },
    ],
    modelAnswer:
      'The ack callback ignores the multiple flag. When the broker confirms sequence number 120 with multiple set, everything up to 120 is confirmed, but line 5 only removes 120. The rest stays in the map, the map grows under load because that is when the broker batches confirms, and the sweeper republishes orders that were already safe, which is where the duplicates come from. The fix is to clear the head map up to and including the sequence number when multiple is true, exactly as the nack branch already does.',
    followUps: [
      {
        prompt: 'Even with the fix, the sweeper can still republish a message that the broker had accepted. When, and what does that imply for the consumer?',
        difficulty: 'advanced',
        keyPoints: [
          'If the confirm is delayed past 30 seconds, or lost because the connection drops, the outcome is unknown',
          'Republishing in that case is correct for at-least-once delivery but creates a duplicate',
          'The consumer must deduplicate on a stable business id, such as the order id, carried in the message',
          'The sweeper timeout should be well above normal confirm latency to keep duplicates rare',
        ],
      },
    ],
    prerequisites: ['Publisher confirms', 'Concurrent maps in Java'],
    versions: [{ tech: 'RabbitMQ Java client', range: '5.x', note: 'ConfirmListener callbacks receive the sequence number and the multiple flag.' }],
    references: [
      { title: 'RabbitMQ tutorial 7: Publisher Confirms (handling confirms asynchronously)', url: 'https://www.rabbitmq.com/tutorials/tutorial-seven-java', kind: 'official' },
      { title: 'RabbitMQ documentation: Consumer Acknowledgements and Publisher Confirms', url: 'https://www.rabbitmq.com/docs/confirms', kind: 'official' },
    ],
    hints: ['Compare how the two callbacks use their second parameter.'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'rabbitmq-reliability-006',
    tags: ['consumer-acknowledgements', 'multiple-flag', 'message-loss', 'concurrency'],
    difficulty: 'advanced',
    format: 'identify-bug',
    interaction: 'single',
    title: 'Payouts that vanish after a worker pod is killed',
    prompt:
      'A payout worker consumes the quorum queue `payouts` and processes messages on a pool of 16 threads. To reduce acknowledgement traffic, a single scheduler thread acknowledges in batches, as shown. All channel calls for acknowledgements are made from that one thread.\n\nAfter a worker pod was killed by the out-of-memory killer, reconciliation found 11 payouts that were never executed. The broker shows no redeliveries for them, the queue is empty and no error was logged for those messages.\n\nWhat explains the loss?',
    exhibits: [
      {
        id: 'worker-code',
        kind: 'code',
        language: 'java',
        title: 'Payout worker (RabbitMQ Java client)',
        code: code`
          channel.basicQos(50);
          AtomicLong highestDone = new AtomicLong();
          long[] lastAcked = {0};

          ackScheduler.scheduleWithFixedDelay(() -> {
              long tag = highestDone.get();
              if (tag > lastAcked[0]) {
                  try {
                      channel.basicAck(tag, true);
                      lastAcked[0] = tag;
                  } catch (IOException e) {
                      log.error("ack failed", e);
                  }
              }
          }, 100, 100, TimeUnit.MILLISECONDS);

          channel.basicConsume("payouts", false, (consumerTag, delivery) -> {
              long tag = delivery.getEnvelope().getDeliveryTag();
              workers.submit(() -> {
                  payoutService.execute(parse(delivery.getBody()));
                  highestDone.accumulateAndGet(tag, Math::max);
              });
          }, consumerTag -> { });
        `,
      },
    ],
    options: [
      {
        id: 'multiple-covers-in-flight',
        text: 'Acknowledging the highest finished tag with `multiple=true` also acknowledges lower tags that other threads were still processing.',
        rationale:
          'Correct. Threads finish out of order. When tag 40 finishes, the batch ack for 40 also settles tags 29 to 39 even if several are still running. When the pod died, those were already acknowledged, so the broker had no reason to redeliver them.',
      },
      {
        id: 'prefetch-buffer',
        text: 'The prefetch of 50 exceeds the 16 threads, so up to 34 messages wait in the client buffer, and buffered messages are lost when the process dies.',
        rationale:
          'Messages in the client buffer are unacknowledged deliveries. When the connection closes, the broker returns every unacknowledged delivery to the queue. A large prefetch causes uneven distribution, not loss.',
      },
      {
        id: 'acker-lag',
        text: 'The single scheduler thread falls behind under load, so acknowledgements are delayed and the broker drops messages that are not acknowledged in time.',
        rationale:
          'A slow acknowledgement does not drop a message. Unacknowledged deliveries stay with the consumer until settled or until the channel closes, after which they are requeued.',
      },
      {
        id: 'not-replicated',
        text: 'The payouts were lost on the broker side, because the process that died held the only copy of the queue state.',
        rationale:
          'The pod that died is a consumer. The queue is a quorum queue on the broker cluster, replicated independently of any client.',
      },
      {
        id: 'channel-thread-safety',
        text: 'Calling `basicAck` from a thread other than the consumer thread is not allowed, so some acknowledgements were applied to the wrong messages.',
        rationale:
          'The prompt states that all acknowledgement calls are made from one thread. Delivery tags identify deliveries on the channel; acknowledging from a single dedicated thread does not misattribute them.',
      },
    ],
    answer: 'multiple-covers-in-flight',
    explanation:
      '`basic.ack` with `multiple=true` acknowledges **all outstanding deliveries on the channel up to and including** the given delivery tag. That is safe only when every lower tag is really finished, which is the case for a consumer that processes messages one at a time in delivery order.\n\nThis worker runs 16 threads, so completion order differs from delivery order. Suppose tags 29 to 40 are in flight and tag 40 finishes first. `highestDone` becomes 40, and the next batch ack settles 29 to 40. If the pod is killed now, the broker sees no unacknowledged deliveries for tags 29 to 39 and has nothing to requeue. Those payouts are lost without an error anywhere.\n\nThe same flaw has a second effect: a payout whose `execute` throws never updates `highestDone`, but a later tag will cover it, so failures are also acknowledged silently.\n\nFixes, in order of simplicity:\n\n- Acknowledge each delivery individually with `multiple=false` once its work is done (and reject failures explicitly).\n- If batching is needed, track completed tags and acknowledge with `multiple=true` only up to the highest tag below which **every** delivery has completed (a contiguous watermark).',
    productionImplications:
      'Batch acknowledgement is a micro-optimisation that rarely matters: per-message acks are cheap compared with a payout call. Where it does matter, a contiguous watermark is the only safe form with parallel processing. Losses like this surface only in reconciliation, so financial consumers should have one. Also note that a prefetch larger than the thread pool is not a loss risk, but it holds messages back from other workers and should roughly match the concurrency.',
    misconceptions: [
      {
        claim: 'Messages prefetched but not yet processed are lost when a consumer crashes.',
        correction: 'They are unacknowledged deliveries, and the broker requeues them when the channel or connection closes.',
      },
      {
        claim: '`multiple=true` acknowledges a batch of messages that this thread processed.',
        correction: 'It acknowledges every outstanding delivery on the channel up to the tag, whoever is processing them.',
      },
    ],
    modelAnswer:
      'The batch ack uses multiple true with the highest finished delivery tag, and multiple means everything up to and including that tag on the channel. With sixteen threads, tags finish out of order, so acking 40 also acks 29 to 39 even if some are still being processed. When the pod was killed, those deliveries were already settled, so the broker did not requeue them, and nothing logged an error. A failed payout is also swallowed, because a later tag covers it. I would ack each message individually after it succeeds and reject failures to a dead-letter queue, or, if batching really matters, ack only up to a contiguous watermark of completed tags.',
    followUps: [
      {
        prompt: 'How would you implement a contiguous watermark for batch acknowledgements, and what does it cost?',
        difficulty: 'advanced',
        keyPoints: [
          'Record completed tags in a sorted set; the watermark is the highest tag such that every tag up to it is completed',
          'Ack with multiple=true up to the watermark, then discard those entries',
          'One slow message holds back acknowledgement of everything after it, which can fill the prefetch window',
          'Failed messages must be rejected individually, or they block the watermark for ever',
        ],
      },
    ],
    prerequisites: ['Consumer acknowledgements and delivery tags', 'Thread pools'],
    versions: [{ tech: 'RabbitMQ', range: '3.x and 4.x', note: 'Semantics of basic.ack with multiple are unchanged.' }],
    references: [
      { title: 'RabbitMQ documentation: Consumer Acknowledgements and Publisher Confirms (acknowledging multiple deliveries)', url: 'https://www.rabbitmq.com/docs/confirms', kind: 'official' },
      { title: 'RabbitMQ documentation: Java Client API Guide', url: 'https://www.rabbitmq.com/client-libraries/java-api-guide', kind: 'official' },
    ],
    hints: ['Which deliveries does one `basicAck(tag, true)` settle?', 'Do the 16 threads finish in the order the messages were delivered?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'rabbitmq-reliability-007',
    tags: ['retry-strategies', 'backpressure', 'circuit-breaker', 'dead-letter-exchange', 'quorum-queues', 'resource-alarms'],
    difficulty: 'expert',
    format: 'case-study',
    interaction: 'open',
    title: 'A consumer whose downstream partner is down for two hours',
    prompt:
      'A notification service consumes about 50,000 messages an hour from a quorum queue on a RabbitMQ 4.x cluster and calls a partner\'s HTTP API for each one. Today the consumer retries each failure three times in-process with a short sleep, then rejects the message without requeue to a dead-letter queue.\n\nYesterday the partner API was down for two hours. Within minutes, almost every message was in the dead-letter queue, and the team spent the evening replaying them by hand. Some recipients received a notification twice.\n\nDesign the failure handling you would put in place instead. Cover transient versus permanent failures, a long outage, duplicates, and the effect on the broker.',
    rubric: [
      { id: 'classify', text: 'Separates permanent failures (bad payload, 4xx that will never succeed) from transient ones (timeouts, 5xx, 429), and dead-letters only the permanent ones immediately', weight: 3, level: 'must' },
      { id: 'backoff', text: 'Uses delayed retries with increasing delays outside the consumer thread (wait queues per delay tier, or the broker\'s delayed retry features) and a bounded number of attempts', weight: 2, level: 'must' },
      { id: 'outage-mode', text: 'Recognises that during an outage retrying each message is pointless: a circuit breaker stops consuming (pause or cancel the consumer) and probes the partner, so messages wait in the queue instead of burning attempts', weight: 3, level: 'must' },
      { id: 'idempotency', text: 'Explains the duplicates (a call that succeeded but timed out, a crash before ack, manual replay) and proposes an idempotency key sent to the partner or a sent-log checked before calling', weight: 3, level: 'must' },
      { id: 'capacity', text: 'Sizes the backlog (about 100,000 messages for two hours) and checks disk, memory and queue limits so that the backlog does not trigger resource alarms that block publishers of unrelated flows', weight: 2, level: 'senior' },
      { id: 'delivery-limit', text: 'Knows that quorum queues enforce a delivery limit (20 by default since 4.0) and sets it, and a dead-letter target, deliberately', weight: 2, level: 'senior' },
      { id: 'ordering-ttl', text: 'Considers whether notifications go stale: a message TTL or a business deadline after which sending is wrong, and whether order matters per recipient', weight: 1, level: 'senior' },
      { id: 'recovery', text: 'Plans the recovery: ramp up gradually after the breaker closes, respect partner rate limits, avoid a thundering herd of retries', weight: 2, level: 'staff' },
      { id: 'observability', text: 'Defines signals and runbooks: breaker state, queue depth and age of oldest message, retry counts per tier, dead-letter rate, and a replay tool that is idempotent', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Requeues failed messages immediately with requeue=true as the retry mechanism',
      'Keeps retrying every message during a known outage until each one is dead-lettered',
      'Claims duplicates can be avoided by acknowledging before calling the partner',
      'Ignores the backlog\'s effect on broker disk and memory',
      'Treats all HTTP errors the same way',
    ],
    explanation:
      'The current design treats a **systemic** failure as many **individual** failures. Three in-process retries take seconds, so during a two-hour outage every message exhausts its attempts and is dead-lettered. The dead-letter queue becomes a second backlog that needs manual work.\n\n**Classify failures.** A payload the partner rejects with 400 will never succeed: dead-letter it at once with the reason. Timeouts, 5xx and 429 are transient: retry later.\n\n**Retry with delay, outside the consumer.** Sleeping in the handler blocks a prefetch slot and the thread. Republish the message to a wait queue for the right delay tier (one queue per delay, because TTL expiry happens at the head of a queue), or use the broker\'s delayed retry feature where available (quorum queues, from RabbitMQ 4.3), and acknowledge the original after the republish is confirmed. Count attempts in a header and stop after a bound.\n\n**Detect the outage and stop consuming.** When the error rate crosses a threshold, open a circuit breaker: cancel the consumer (or stop requesting deliveries), so messages stay in the queue in order, untouched. A probe calls the partner periodically; when it succeeds, the breaker half-opens, the consumer resumes at a low rate and ramps up. Attempts are spent only when there is a chance of success.\n\n**Bound the broker impact.** Two hours at 50,000 an hour is about 100,000 messages. Check that queue limits will not drop them (`x-max-length` with the default overflow drops from the head) and that disk headroom stays well above the free disk limit, because a disk or memory alarm blocks **all** publishers on the cluster, not only this flow. Quorum queues also have a delivery limit (20 by default since 4.0), after which returned messages are dropped or dead-lettered; set it and the dead-letter target deliberately.\n\n**Make it idempotent.** Duplicates are inherent: a call that succeeded but timed out is retried, a crash after the call and before the ack causes redelivery, and replays repeat work. Send a stable idempotency key (the message or notification id) to the partner if it supports one, otherwise record "sent" in a store keyed by that id and check it before calling. The replay tool must use the same path.\n\n**Consider staleness.** A "your code is 4821" message is useless after its expiry. A per-message TTL or a deadline field lets the consumer drop or divert messages that are too old to send.',
    productionImplications:
      'Most retry designs are tested against a single bad message and fail against an outage. Test both: inject a poison message and take the dependency down for an hour in staging. Expose the breaker state and the age of the oldest message as primary signals; queue depth alone does not distinguish a healthy backlog from a stuck one. Keep dead-letter queues for messages that need a human, and make replay a supported, idempotent tool rather than a shovel run by hand.',
    misconceptions: [
      {
        claim: 'More retries make a consumer more reliable during an outage.',
        correction: 'During a systemic failure retries only consume attempts and add load. Pausing consumption keeps messages safe in the queue at no cost.',
      },
      {
        claim: 'Dead-letter queues are the place for messages that failed for any reason.',
        correction: 'They should hold messages that need intervention. Messages that failed because a dependency was down belong back in the main flow once it recovers.',
      },
      {
        claim: 'A large backlog only affects the queue that has it.',
        correction: 'Disk and memory alarms are node-wide and block publishers on every connection, so one backlog can stall unrelated flows.',
      },
    ],
    modelAnswer:
      'The problem is that an outage is treated as fifty thousand separate failures. I would split it into three paths. Permanent failures, like a 400 for a bad payload, go to the dead-letter queue straight away with the reason. Transient failures for individual messages get delayed retries outside the consumer thread: republish to a wait queue for the delay tier, or use the broker\'s delayed retry, acknowledge the original once that is confirmed, count attempts in a header and give up after a bound.\n\nThe outage itself is handled by a circuit breaker. When the error rate crosses a threshold, the consumer stops taking messages, so they wait in the queue in order without spending attempts. A probe checks the partner, and when it recovers we resume slowly and ramp up within their rate limit.\n\nFor the broker, two hours is about a hundred thousand messages. I check that no length limit drops them and that disk headroom is ample, because a disk alarm would block every publisher on the cluster. I also set the quorum queue delivery limit and dead-letter target on purpose.\n\nDuplicates are unavoidable: a timed-out call that actually succeeded, a crash before the ack, a replay. So I send the notification id as an idempotency key, or keep a sent-log checked before each call. And if a notification is useless after some time, it carries a deadline and we drop it rather than send it late.',
    followUps: [
      {
        prompt: 'How exactly would you pause consumption in the circuit breaker, and what happens to messages already delivered to the consumer?',
        difficulty: 'advanced',
        keyPoints: [
          'Cancel the consumer with basic.cancel (or stop the listener container); resume by consuming again',
          'Deliveries already in the prefetch window remain unacknowledged; reject them with requeue so they return to the queue (before RabbitMQ 4.3 a return still counts toward the delivery limit), or let them finish',
          'Requeued messages return toward the head of the queue (a quorum queue with a delivery limit puts them at the front), while republished ones go to the back',
          'Closing the channel also requeues everything unacknowledged, at the cost of reconnect churn',
        ],
        modelAnswer:
          'I would cancel the consumer, which in Spring terms means stopping the listener container, and start consuming again when the breaker half-opens. Messages already prefetched are unacknowledged deliveries; I reject them with requeue so they go back near the head of the queue instead of being dead-lettered, or let the in-flight call finish if it is nearly done. Closing the channel would have the same effect on unacknowledged messages, but it causes reconnect churn and loses the consumer\'s state, so a cancel is cleaner. Because nothing is republished or dead-lettered, the order in the queue is kept for when we resume.',
      },
      {
        prompt: 'The partner offers no idempotency key. A call times out after 10 seconds. How do you decide whether to retry, and what residual risk remains?',
        difficulty: 'expert',
        keyPoints: [
          'A timeout is an unknown outcome: the partner may or may not have sent the notification',
          'If the partner has a status or lookup endpoint, query it with a correlation id before retrying',
          'Otherwise decide per message type which error is worse: a duplicate or a missing notification',
          'A local sent-log records attempts, not outcomes, so it cannot resolve this case on its own',
          'Document the residual duplicate rate and push the partner for an idempotency key',
        ],
        modelAnswer:
          'A timeout is an unknown outcome, not a failure, so retrying may duplicate and not retrying may lose. If the partner has any way to look up what was sent, for example by a reference I pass in, I query that before retrying. If not, the decision is per message type: for a one-time security code a duplicate is harmless and a missing message is not, so I retry; for a marketing message I would rather drop it. My sent-log helps with crashes and replays, but it records that I attempted the call, not whether it succeeded, so it cannot resolve the timeout. I would make the residual duplicate rate visible and ask the partner for an idempotency key, because that is the only real fix.',
      },
    ],
    prerequisites: ['Dead-letter exchanges and TTL-based retries', 'Consumer acknowledgements', 'Circuit breakers'],
    versions: [
      { tech: 'RabbitMQ', range: '4.0+', note: 'Quorum queues have a default delivery limit of 20.' },
      { tech: 'RabbitMQ', range: '4.3+', note: 'Quorum queues can delay redelivery of returned messages natively, and the delivery limit counts deliveries rather than explicit negative acknowledgements.' },
      { tech: 'RabbitMQ', range: '3.x and 4.x', note: 'Disk and memory alarms block publishing connections cluster-wide.' },
    ],
    references: [
      { title: 'RabbitMQ documentation: Dead Letter Exchanges', url: 'https://www.rabbitmq.com/docs/dlx', kind: 'official', locator: 'Routing Dead-Lettered Messages: Delayed Retries' },
      { title: 'RabbitMQ documentation: Quorum Queues (poison message handling)', url: 'https://www.rabbitmq.com/docs/quorum-queues', kind: 'official', locator: 'Poison Message Handling; Delayed Retry' },
      { title: 'RabbitMQ documentation: Memory and Disk Alarms', url: 'https://www.rabbitmq.com/docs/alarms', kind: 'official', locator: 'Alarms in Clusters' },
      { title: 'RabbitMQ documentation: Queue Length Limits', url: 'https://www.rabbitmq.com/docs/maxlength', kind: 'official', locator: 'Default Max Queue Length Limit Behaviour' },
      { title: 'RabbitMQ documentation: Consumers', url: 'https://www.rabbitmq.com/docs/consumers', kind: 'official', locator: 'Cancelling a Consumer' },
      { title: 'Release It!, second edition (Nygard)', kind: 'book', locator: 'Chapter 5, Stability Patterns: Circuit Breaker' },
    ],
    estimatedSeconds: 600,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'references', 'versions', 'explanation', 'rubric'], limitations: 'Broker behaviour checked against RabbitMQ 4.4 documentation. Circuit breaker, retry and idempotency design is judgement, read for balance, not verified. The book locator was not checked.', fingerprint: 'f810e7e4e59150c9' },
  },
])
