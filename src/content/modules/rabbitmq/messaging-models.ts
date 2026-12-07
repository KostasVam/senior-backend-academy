import { defineQuestions } from '@/content/define'

export default defineQuestions('rabbitmq', 'messaging-models', [
  {
    id: 'rabbitmq-models-001',
    tags: ['competing-consumers', 'message-ordering', 'single-active-consumer', 'hash-exchange', 'partitioning'],
    difficulty: 'advanced',
    format: 'single-choice',
    interaction: 'single',
    title: 'Per-account order with three competing consumers',
    prompt:
      'Three instances of a service consume the queue `account-updates` with manual acknowledgements and a prefetch of 10. Occasionally two updates for the **same account** are applied in the wrong order. The publisher sends all updates on one channel, in the right order.\n\nThe team needs updates of one account to be processed in publish order, and wants all three instances to keep sharing the work.\n\nWhich change meets both requirements?',
    options: [
      {
        id: 'hash-partition',
        text: 'Hash updates by account id into several queues, each with a single active consumer.',
        rationale:
          'Correct. A hashing exchange routes all updates of an account to the same queue, and each queue is processed by one consumer at a time, so per-account order holds. Different queues are processed in parallel by different instances, and a standby takes over a queue if its consumer dies.',
      },
      {
        id: 'prefetch-one',
        text: 'Set the prefetch to 1 on all three consumers, so that no instance holds more than one update.',
        rationale:
          'Two updates of one account can still be delivered to two instances at the same moment, and the second may finish first. A prefetch of 1 narrows the window; it does not serialise processing per account.',
      },
      {
        id: 'sac-one-queue',
        text: 'Enable single active consumer on `account-updates`, keeping the three instances attached.',
        rationale:
          'This restores order, but only one instance receives messages while the other two wait as standbys. It gives up the second requirement.',
      },
      {
        id: 'quorum',
        text: 'Convert `account-updates` to a quorum queue, so that the Raft log fixes the delivery order.',
        rationale:
          'The queue already holds the messages in the right order. The reordering happens after delivery, between consumers that work concurrently, which replication does not affect.',
      },
      {
        id: 'confirm-each',
        text: 'Have the publisher wait for the confirm of each update before sending the next one.',
        rationale:
          'Publishing on a single channel already preserves order in the queue. Slowing the publisher changes nothing about concurrent consumers.',
      },
    ],
    answer: 'hash-partition',
    explanation:
      'A queue is FIFO: messages published on one channel are enqueued, and dispatched, in that order. **Order of delivery is not order of processing.** With competing consumers, update 1 for account A goes to instance X and update 2 to instance Y a moment later; if Y is faster, update 2 is applied first. A redelivery after a failure reorders even more visibly.\n\nOrder therefore needs a single consumer per ordered stream of messages. There are two ways to get that:\n\n- **Single active consumer** on one queue: several consumers attach, exactly one receives messages, another takes over if it goes away. Order holds, parallelism is gone.\n- **Partition first, then single consumer per partition.** A hashing exchange routes by a hash of the routing key (the account id) to one of N queues, always the same one for the same key. Each queue has a single active consumer. Accounts are spread over the queues, so the instances work in parallel, and each account is still handled by one consumer at a time.\n\nRabbitMQ provides the consistent-hash exchange as a plugin and, in recent releases, a built-in modulus-hash exchange for this purpose. The design is the same idea as keyed partitions in Kafka, built from exchanges and queues.',
    productionImplications:
      'Decide the ordering scope before the topology: "per account" allows partitioning, "global" allows only one consumer. With hashed queues, plan the number of queues up front, because changing it remaps keys while messages are still queued, and check the spread, since one very active account makes one queue hot. Requeueing a failed message can reorder it relative to its successors, so in ordered flows prefer in-place retry in the consumer, and on quorum queues set a delivery limit so returned messages go back to the head. Make handlers idempotent and, where possible, version-aware so that a late update is recognised.',
    misconceptions: [
      {
        claim: 'A FIFO queue guarantees that messages are processed in order.',
        correction: 'It guarantees the order of delivery. With more than one consumer, processing overlaps and can complete in any order.',
      },
      {
        claim: 'A prefetch of 1 gives ordered processing.',
        correction: 'Each consumer then holds one message, but several consumers still work at the same time on consecutive messages.',
      },
      {
        claim: 'Ordered processing and parallel consumers are incompatible in RabbitMQ.',
        correction: 'Partition by key into several queues and consume each with a single active consumer: order per key, parallelism across keys.',
      },
    ],
    modelAnswer:
      'The queue delivers in order, but three consumers process concurrently, so two updates of one account can be handled by two instances and finish in either order. To keep order I need one consumer at a time per account. Single active consumer on this queue would do that, but then only one instance works. What satisfies both requirements is partitioning: publish through a hashing exchange on the account id into, say, six queues, and put a single active consumer on each. Every account always lands in the same queue and is processed serially, while different queues are processed in parallel and fail over to a standby. I would fix the number of queues up front and keep the handlers idempotent, because redelivery can still happen.',
    followUps: [
      {
        prompt: 'With the partitioned design in place, a consumer rejects an update with requeue. What happens to the order for that account?',
        difficulty: 'advanced',
        keyPoints: [
          'A requeued message is put back near its original position when possible, but messages already delivered under the prefetch window may be processed before it',
          'With prefetch greater than 1, later updates of the same account can already be in the consumer buffer',
          'Retry in place inside the consumer before giving up, or use prefetch 1 for strict order',
          'On quorum queues a delivery limit ensures returned messages go to the front of the queue',
        ],
      },
      {
        prompt: 'You need to go from 6 to 12 partition queues. What is the risk and how do you do it?',
        difficulty: 'expert',
        keyPoints: [
          'Changing the number of bound queues changes the hash mapping, so an account may move to another queue while older updates are still in the old one',
          'A modulus hash remaps almost all keys; a consistent hash remaps a fraction',
          'Drain before switching: stop or divert publishing, let consumers empty the old queues, then change bindings',
          'Or stand up a new exchange and queue set and cut publishers over at a defined point; version checks in the handler catch stragglers',
        ],
      },
    ],
    prerequisites: ['Competing consumers', 'Prefetch', 'Exchanges and routing keys'],
    versions: [
      { tech: 'RabbitMQ', range: '3.8+', note: 'Single active consumer.' },
      { tech: 'RabbitMQ', range: '3.x and 4.x', note: 'Consistent-hash exchange ships as a plugin; a built-in modulus-hash exchange exists in recent 4.x releases.' },
    ],
    references: [
      { title: 'RabbitMQ documentation: Queues (message ordering)', url: 'https://www.rabbitmq.com/docs/queues', kind: 'official' },
      { title: 'RabbitMQ documentation: Consumers (single active consumer)', url: 'https://www.rabbitmq.com/docs/consumers', kind: 'official' },
      { title: 'RabbitMQ consistent hash exchange plugin', url: 'https://github.com/rabbitmq/rabbitmq-server/tree/main/deps/rabbitmq_consistent_hash_exchange', kind: 'official' },
    ],
    hints: ['Is the order lost in the queue or after delivery?', 'How many consumers may work on one account at a time, and how many accounts are there?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'rabbitmq-models-002',
    tags: ['rabbitmq-vs-kafka', 'work-queue', 'per-message-acknowledgement', 'consumer-scaling'],
    difficulty: 'intermediate',
    format: 'compare-approaches',
    interaction: 'single',
    title: 'Broker or log for a queue of rendering jobs',
    prompt:
      'A document service needs a channel for rendering jobs:\n\n- a job takes between 2 seconds and 6 minutes;\n- jobs are independent of each other, and order does not matter;\n- a failed job should be tried again later without holding up other jobs;\n- workers autoscale between 5 and 80 instances; the peak is 200 jobs per second;\n- nobody needs to read old jobs again.\n\nThe team is choosing between RabbitMQ and Kafka with an ordinary consumer group. Which assessment is the soundest?',
    options: [
      {
        id: 'rabbitmq-per-message',
        text: 'RabbitMQ: each job is acknowledged on its own, so a slow or failed job does not hold back the others.',
        rationale:
          'Correct. A queue with competing consumers hands each job to one worker and tracks it individually. A six-minute job occupies one worker and nothing else; a failed job can be rejected to a delayed retry; going from 5 to 80 workers needs no topology change.',
      },
      {
        id: 'kafka-skip-commit',
        text: 'Kafka: a consumer group balances the load in the same way, and a failed job is retried simply by not committing its offset.',
        rationale:
          'An offset is one position per partition, not a per-job acknowledgement. Not committing holds back every later job in that partition, and committing a later offset marks the failed job as done. Long jobs also collide with `max.poll.interval.ms`, and 80 workers need at least 80 partitions.',
      },
      {
        id: 'kafka-throughput',
        text: 'Kafka: only a log can sustain the throughput, and RabbitMQ would become the bottleneck at 200 jobs per second.',
        rationale:
          'Two hundred messages per second is well within what a RabbitMQ queue handles. Throughput is not the deciding factor for this workload; the consumption model is.',
      },
      {
        id: 'rabbitmq-exactly-once',
        text: 'RabbitMQ: it delivers each job to exactly one worker exactly once, which a Kafka consumer group cannot guarantee.',
        rationale:
          'RabbitMQ with acknowledgements is at-least-once: a job is redelivered when a worker dies or an acknowledgement is lost. The conclusion is right for the wrong reason, and workers must still be idempotent.',
      },
      {
        id: 'no-difference',
        text: 'Either: both give at-least-once delivery with consumer scaling, so the choice has no practical consequence here.',
        rationale:
          'The delivery guarantee is the same; the unit of acknowledgement and of parallelism is not. Those differences are exactly what long, uneven, independently retried jobs are sensitive to.',
      },
    ],
    answer: 'rabbitmq-per-message',
    explanation:
      'The workload is a classic **work queue**: independent tasks of very uneven duration, per-task retry, elastic workers, no replay. Compare how the two models treat it.\n\n**RabbitMQ queue.** The broker tracks every message. A worker takes a job, and the job stays unacknowledged for as long as it takes; other jobs flow to other workers. A failed job is rejected and can be dead-lettered into a delayed retry without touching its neighbours. Any number of workers can attach to the queue; a small prefetch keeps the distribution fair when durations vary.\n\n**Kafka consumer group.** The unit of assignment is the partition and the unit of progress is an offset. Within a partition a consumer cannot mark job 7 done and job 5 pending. A slow or failing job therefore blocks the partition, or has to be copied to a retry topic by the application. Processing that takes minutes must be reconciled with `max.poll.interval.ms`, usually by pausing partitions and working on other threads. Parallelism is capped by the partition count, so 80 workers need at least 80 partitions, chosen in advance.\n\nNone of this makes Kafka unable to run jobs, but every requirement in the list is something RabbitMQ gives directly and Kafka consumer groups need extra machinery for. What Kafka would add, retention and replay for many independent readers, is explicitly not needed.\n\nThe gap is narrowing: Kafka share groups (KIP-932, production-ready in 4.2) provide per-record acknowledgement and more consumers than partitions. The question fixes an ordinary consumer group to keep the comparison clear.',
    productionImplications:
      'Choose by consumption model first and by throughput last. Signs that a workload wants a queue: independent tasks, per-task retry and delay, uneven processing times, elastic worker pools. Signs that it wants a log: several independent consumers of the same events, replay, ordered streams per key, long retention. Teams that force a job queue onto consumer groups end up operating retry topics, pause and resume logic and oversized partition counts. Teams that force an event stream onto queues discover that a new consumer cannot see the past. Running both systems is common and reasonable when both shapes exist.',
    misconceptions: [
      {
        claim: 'Not committing an offset is the Kafka equivalent of a negative acknowledgement.',
        correction: 'An offset is a position, not a per-message flag. Later commits cover the uncommitted record, and until then nothing behind it is recorded as done.',
      },
      {
        claim: 'Kafka is the better choice whenever scale matters.',
        correction: 'Scale in bytes per second favours a log. Scale in number of independent, slow workers favours a queue, because consumer group parallelism is bounded by partitions.',
      },
      {
        claim: 'RabbitMQ gives exactly-once delivery to workers.',
        correction: 'With acknowledgements it is at-least-once; redelivery happens after worker failure or a lost acknowledgement.',
      },
    ],
    modelAnswer:
      'This is a work queue, so I would pick RabbitMQ. Jobs are independent, very uneven in duration, retried one by one, and the worker pool is elastic. A RabbitMQ queue tracks each message: a six-minute job ties up one worker and nothing else, a failed job is rejected into a delayed retry on its own, and I can attach eighty workers without planning anything. With a Kafka consumer group progress is an offset per partition, so one slow or failed job holds up its partition unless I build retry topics; long jobs fight the max poll interval; and eighty workers need at least eighty partitions. Kafka\'s strengths, replay and many independent readers, are not needed here. Both are at-least-once, so workers are idempotent either way. If the platform had Kafka share groups, I would reconsider, since they add per-record acknowledgement.',
    followUps: [
      {
        prompt: 'What would have to change in the requirements for Kafka to become the better choice?',
        difficulty: 'intermediate',
        keyPoints: [
          'Several independent consumers need the same job events (audit, analytics, billing)',
          'Consumers need to re-read history, or new consumers need past events',
          'Jobs for the same document must be processed in order',
          'Much higher sustained volume with short, uniform processing times',
        ],
      },
      {
        prompt: 'Suppose the organisation only runs Kafka. How would you implement this job queue on it responsibly?',
        difficulty: 'advanced',
        keyPoints: [
          'Size partitions for the maximum worker count, or use share groups where available (Kafka 4.2+)',
          'Decouple polling from processing: pause partitions, run jobs on a worker pool, keep polling to stay in the group',
          'Commit only contiguous completed offsets; track out-of-order completion in memory',
          'Use retry topics with delay and a dead-letter topic for failed jobs; make jobs idempotent',
          'State the operational cost of this machinery compared with a queue',
        ],
      },
    ],
    prerequisites: ['Competing consumers', 'Kafka consumer groups and offsets'],
    versions: [
      { tech: 'Apache Kafka', range: '4.2+', note: 'Share groups (KIP-932) add queue-like consumption and are outside the comparison made here.' },
      { tech: 'RabbitMQ', range: '3.x and 4.x', note: 'Queue semantics described apply to classic and quorum queues.' },
    ],
    references: [
      { title: 'RabbitMQ documentation: Consumers', url: 'https://www.rabbitmq.com/docs/consumers', kind: 'official' },
      { title: 'Apache Kafka documentation: Design, The Consumer', url: 'https://kafka.apache.org/documentation/#theconsumer', kind: 'official' },
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 11, Messaging systems: message brokers compared with partitioned logs' },
    ],
    hints: ['What is the smallest unit each system lets a consumer mark as done?', 'Which listed requirement would Kafka retention help with?'],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'rabbitmq-models-003',
    tags: ['queue-vs-log', 'replay', 'retention', 'rabbitmq-streams', 'destructive-consumption'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'A new consumer that wants the past',
    prompt:
      'Payment events are published to a RabbitMQ topic exchange and routed to two quorum queues, one for the ledger service and one for the notification service. A new fraud-scoring team asks for three things:\n\n1. all payment events of the last 30 days, to train a model;\n2. the live feed from now on;\n3. the ability to read the feed again from an earlier point after they fix a bug in their consumer.\n\nA colleague answers: *"Bind a third queue to the exchange and you are done."*\n\nExplain what that gives the fraud team and what it does not, why, and which options you would put on the table.',
    rubric: [
      { id: 'no-history', text: 'States that a newly bound queue receives only messages published after the binding exists; the exchange stores nothing and the other queues have deleted what was acknowledged', weight: 3, level: 'must' },
      { id: 'model-difference', text: 'Explains the two models: a queue holds per-message state and removes a message when it is acknowledged; a log retains records by policy and each reader keeps its own position', weight: 3, level: 'must' },
      { id: 'no-replay', text: 'States that requirement 3 cannot be met by a queue: once acknowledged, a message cannot be read again', weight: 2, level: 'must' },
      { id: 'options', text: 'Proposes concrete options for replay: a RabbitMQ stream bound to the same exchange, or bridging the events to Kafka, each with retention sized for the replay window', weight: 3, level: 'senior' },
      { id: 'backfill', text: 'Recognises that the past 30 days exist in no broker and must be backfilled from a system of record such as the payments database or the ledger', weight: 2, level: 'senior' },
      { id: 'consumer-consequences', text: 'Describes what changes for the consumer on a log: offset tracking, replay needs idempotent handling, no per-message reject or dead-lettering by the broker', weight: 2, level: 'senior' },
      { id: 'keep-queues', text: 'Keeps queues for the ledger and notification consumers where per-message acknowledgement and dead-lettering fit, instead of migrating everything', weight: 1, level: 'staff' },
      { id: 'governance', text: 'Raises retention as a data decision: storage cost, personal and payment data kept for 30 days or more, erasure, access control, ownership of the stream', weight: 2, level: 'staff' },
      { id: 'evolution', text: 'Considers the contract for replayed data: schema evolution so old events stay readable, and consistency between backfilled and live events', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Believes a new queue will receive messages published before it was bound',
      'Suggests the fraud team read from the ledger queue as well, turning two different consumers into competing ones',
      'Suggests never acknowledging messages so that they can be read again',
      'Proposes replacing RabbitMQ with Kafka everywhere as the only answer',
      'Ignores where the historical 30 days would come from',
    ],
    explanation:
      '**What a third queue gives.** From the moment the binding exists, the exchange copies each matching payment event into the new queue. That satisfies requirement 2 and nothing else.\n\n**Why the past is not there.** An exchange routes and forgets; it has no storage. A queue is a buffer between a publisher and one logical consumer: the broker tracks each message, hands it to a consumer and **deletes it when it is acknowledged**. The ledger and notification queues are (ideally) nearly empty. No component of this topology holds last week\'s events.\n\n**Why replay is not possible on a queue.** Consumption is destructive. After the acknowledgement the message is gone, so "start again from Tuesday" has nothing to read. Holding messages unacknowledged to keep them is not a workaround: it blocks the prefetch window, and the messages are redelivered rather than retained.\n\n**The other model.** A log (a Kafka topic, or a **RabbitMQ stream**) appends records and keeps them according to a retention policy, whether or not anyone has read them. A consumer is a position in the log. Several consumers read the same records independently, a new consumer can start from the beginning or from a timestamp, and replay is moving the position back.\n\n**Options.**\n\n- Bind a **stream** to the existing exchange, with retention covering the replay window. The fraud team reads it from an offset or a timestamp; the two queues stay as they are. This meets requirements 2 and 3 with the smallest change.\n- Bridge payment events into **Kafka** if the organisation already runs it and other teams will want the feed.\n- For requirement 1, **backfill** from the system of record. Whatever is chosen today starts empty; only the payments database or ledger has the last 30 days. The backfill and the live feed must overlap and be deduplicated.\n\n**Costs to state.** Thirty days or more of payment events is retained personal and financial data that needs an owner, access control and an erasure story. The fraud consumer must track its offset, be idempotent under replay, and handle bad records itself, because a log has no per-message reject or dead-letter exchange.',
    productionImplications:
      'The request "can we get the old messages" is the usual moment a team learns which model it has. Decide per flow: commands and jobs for one consumer fit queues; facts that several teams will want, now or later, fit a log, and it is cheap to add a stream or topic next to the queues early and expensive to reconstruct history later. Size retention from the replay requirement and the data policy together. And treat replay as a feature that must be exercised: consumers that were never replayed usually have side effects that make the first real replay dangerous.',
    misconceptions: [
      {
        claim: 'An exchange keeps messages so that queues bound later can catch up.',
        correction: 'Exchanges only route. A message that matched no binding at publish time, or that predates a binding, is not available to it.',
      },
      {
        claim: 'A queue and a topic differ mainly in performance.',
        correction: 'They differ in where consumption state lives and in what consuming does: a queue deletes on acknowledgement, a log retains and lets each reader keep a position.',
      },
      {
        claim: 'RabbitMQ cannot do replay, so this requires Kafka.',
        correction: 'RabbitMQ streams (3.9 and later) are append-only logs with retention and offset-based, non-destructive consumption. Whether to use them or Kafka is a platform decision.',
      },
    ],
    modelAnswer:
      'A third queue gives them the live feed from the moment it is bound, and that is all. The exchange does not store anything, and the two existing queues delete each message when it is acknowledged, so the last thirty days are not in RabbitMQ anywhere. And they could not re-read their own queue after a bug fix either, because consuming from a queue is destructive.\n\nWhat they are describing is a log: records kept by retention, each reader with its own position, replay by moving the position back. I would offer two ways to get that. The smallest change is a RabbitMQ stream bound to the same exchange with retention that covers their replay window; they read it by offset or timestamp and the ledger and notification queues stay untouched. If we already run Kafka and expect more teams to want this feed, I would bridge the events into a topic instead.\n\nNeither brings back the past, because a new stream starts empty. The thirty days have to be backfilled from the payments database or the ledger, with an overlap against the live feed and deduplication on the payment id.\n\nI would also raise the non-technical part: we would be retaining payment data for a month or more, so it needs an owner, access control and an answer for erasure, and their consumer has to be idempotent and track offsets, since a log will not dead-letter a bad message for them.',
    followUps: [
      {
        prompt: 'Why can one slow consumer threaten a RabbitMQ broker in a way that a slow Kafka consumer usually does not?',
        difficulty: 'advanced',
        keyPoints: [
          'A queue backlog is broker state that exists because the consumer is slow; it grows without bound unless limits are set',
          'Large backlogs cost memory and disk and can trigger alarms that block publishers, affecting unrelated flows',
          'Limits (max length, TTL) protect the broker by discarding or rejecting, which is data loss or back-pressure',
          'In a log, data is retained for a fixed time or size regardless of readers; a slow reader only lags, until it falls off the retention window',
        ],
        modelAnswer:
          'In RabbitMQ a backlog exists only because a consumer has not taken the messages yet, and the broker has to hold and track every one of them. If the consumer is slow or down, the queue grows, and without limits it eats disk and memory until the broker raises an alarm and blocks publishers on the whole node, including ones that have nothing to do with that queue. I can cap it with a length limit or a TTL, but then I am choosing between dropping messages and pushing back on the publisher. In Kafka the amount of data kept does not depend on consumers at all: the topic keeps, say, seven days. A slow consumer just has a larger lag and costs the broker nothing extra. Its risk is different: if it falls behind by more than the retention, the data it has not read is deleted.',
      },
      {
        prompt: 'The fraud team chooses a RabbitMQ stream. How does handling a record that cannot be processed differ from what they would do on a queue?',
        difficulty: 'expert',
        keyPoints: [
          'There is no per-message reject, requeue or dead-letter exchange for a stream; the record stays in the log',
          'Progress is an offset: to move on, the consumer must advance past the record itself',
          'The consumer needs its own error path: store the failed record or its offset elsewhere, then continue',
          'Store the offset only after successful processing for at-least-once, and make processing idempotent because a restart re-reads from the stored offset',
          'Order is preserved in the stream, so skipping or parking a record is an explicit decision about order',
        ],
        modelAnswer:
          'On a queue they would reject the message and let the broker dead-letter it. A stream has none of that: there is no per-message reject or requeue and no dead-letter exchange, and the record stays in the log whatever they do. Their progress is an offset, so the decision is theirs. For a transient failure they retry in place, which blocks the stream behind it, the same trade-off as a Kafka partition. For a record that will never work they write it, or just its offset and the error, to a side store or a separate queue, and then advance. They store the offset only after processing succeeds, which makes it at-least-once, so processing has to be idempotent. The upside is that after fixing the bug they can go back to that offset and read the original record again, which is the reason they wanted a log.',
      },
    ],
    prerequisites: ['Exchanges, queues and bindings', 'Consumer acknowledgements', 'Kafka topics and offsets at a conceptual level'],
    versions: [
      { tech: 'RabbitMQ', range: '3.9+', note: 'Streams: replicated append-only logs with non-destructive consumption.' },
      { tech: 'RabbitMQ', range: '4.0+', note: 'Quorum queues and streams are the replicated data structures.' },
    ],
    references: [
      { title: 'RabbitMQ documentation: Streams', url: 'https://www.rabbitmq.com/docs/streams', kind: 'official' },
      { title: 'RabbitMQ documentation: Queues', url: 'https://www.rabbitmq.com/docs/queues', kind: 'official' },
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 11, Messaging systems: partitioned logs and replaying old messages' },
    ],
    estimatedSeconds: 540,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'rabbitmq-models-004',
    tags: ['messaging-patterns', 'competing-consumers', 'publish-subscribe', 'request-reply', 'single-active-consumer', 'rabbitmq-streams'],
    difficulty: 'foundational',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Building common messaging patterns from RabbitMQ parts',
    prompt:
      'Each requirement on the left describes a messaging pattern. Match it with the RabbitMQ construct that implements it most directly. Two constructs on the right are not used.',
    left: [
      { id: 'work', text: 'Thumbnail jobs should be spread across however many workers are running; each job must be done by one worker.' },
      { id: 'fan', text: 'Billing, shipping and analytics each need their own copy of every `order.placed` event and consume at their own pace.' },
      { id: 'rpc', text: 'A service sends a price-quote request and needs the answer to that particular request back, matched to the request it made.' },
      { id: 'standby', text: 'A reconciliation job must run on exactly one of three instances at a time, and another instance must take over within seconds if it dies.' },
      { id: 'reread', text: 'A new risk model must read the last week of payment events, and its team wants to read them again after each bug fix.' },
    ],
    right: [
      { id: 'one-queue-many', text: 'One queue with several consumers attached' },
      { id: 'queue-per-sub', text: 'One queue per subscribing service, each bound to a fanout or topic exchange' },
      { id: 'reply-to', text: 'A `reply_to` queue (or direct reply-to) together with a `correlation_id` property' },
      { id: 'sac', text: 'A queue with single active consumer enabled, with all three instances subscribed' },
      { id: 'stream', text: 'A stream with retention, read from an offset or timestamp' },
      { id: 'priority', text: 'A priority queue declared with `x-max-priority`' },
      { id: 'dlx', text: 'A dead-letter exchange on the job queue' },
    ],
    pairs: {
      work: 'one-queue-many',
      fan: 'queue-per-sub',
      rpc: 'reply-to',
      standby: 'sac',
      reread: 'stream',
    },
    explanation:
      'RabbitMQ has few primitives, and most patterns are combinations of them.\n\n- **Competing consumers (work queue).** Several consumers on **one queue**. The broker hands each message to one consumer, and adding workers adds throughput.\n- **Publish-subscribe.** One queue **per subscriber**, each bound to an exchange that copies the message to every matching queue. Each subscriber consumes its own queue at its own pace, and a subscriber may itself run competing consumers on its queue.\n- **Request-reply.** The requester sets `reply_to` to a queue it listens on (its own exclusive queue, or the direct reply-to pseudo-queue) and a `correlation_id`; the responder publishes the answer to that queue with the same id, and the requester matches it.\n- **Exclusive processing with failover.** **Single active consumer** on a queue: all instances subscribe, the broker delivers only to one, and promotes another when it goes away.\n- **Re-reading history.** A queue deletes a message once it is acknowledged, so it cannot be read again. A **stream** keeps messages according to retention and lets each reader start at an offset or timestamp, as often as it likes.\n\nA priority queue changes the order in which one queue delivers, and a dead-letter exchange handles messages leaving a queue. Neither implements any of the five requirements.',
    productionImplications:
      'Confusing these patterns produces familiar incidents: a "broadcast" built as one shared queue, where each subscriber sees only some events; a request-reply that waits for ever because the reply queue disappeared with its connection; a scheduled job running on every instance because nobody enabled single active consumer. Write down which pattern each flow is, then check the topology against it. For request-reply over a broker, always set a timeout and treat late replies as discardable.',
    misconceptions: [
      {
        claim: 'Several consumers on one queue each receive every message.',
        correction: 'They compete: each message goes to one of them. Publish-subscribe needs a queue per subscriber.',
      },
      {
        claim: 'A queue can be replayed by a new consumer if the messages are durable.',
        correction: 'Durability protects messages until they are acknowledged; after that they are deleted. Replay needs a stream or another log.',
      },
    ],
    modelAnswer:
      'Spreading jobs over workers is competing consumers: one queue, many consumers, each message to one of them. Every service needing its own copy is publish-subscribe: a queue per service bound to a fanout or topic exchange. A reply matched to my request is request-reply: I set reply-to and a correlation id, and the responder answers to that queue. One active instance with hot standbys is single active consumer on the queue. Re-reading last week is not something a queue can do, since messages are deleted on ack, so that is a stream read from an offset or timestamp.',
    followUps: [
      {
        prompt: 'Billing runs four instances and must receive every `order.placed` event exactly once across them, alongside shipping and analytics. How do you combine the patterns?',
        difficulty: 'intermediate',
        keyPoints: [
          'One queue per subscribing service, so billing, shipping and analytics each get a copy',
          'Within billing, the four instances are competing consumers on the billing queue',
          'Each event is therefore processed by one billing instance (at least once, so handlers stay idempotent)',
          'Scaling billing never affects the other services',
        ],
      },
    ],
    prerequisites: ['Exchanges, queues and bindings'],
    versions: [
      { tech: 'RabbitMQ', range: '3.8+', note: 'Single active consumer.' },
      { tech: 'RabbitMQ', range: '3.9+', note: 'Streams.' },
    ],
    references: [
      { title: 'RabbitMQ documentation: Consumers (single active consumer)', url: 'https://www.rabbitmq.com/docs/consumers', kind: 'official' },
      { title: 'RabbitMQ documentation: Direct Reply-to', url: 'https://www.rabbitmq.com/docs/direct-reply-to', kind: 'official' },
      { title: 'RabbitMQ documentation: Streams', url: 'https://www.rabbitmq.com/docs/streams', kind: 'official' },
      { title: 'Enterprise Integration Patterns (Hohpe, Woolf)', kind: 'book', locator: 'Chapter 5, Message Construction: Request-Reply; Chapter 10, Messaging Endpoints: Competing Consumers' },
    ],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'rabbitmq-models-005',
    tags: ['competing-consumers', 'backlog', 'consumer-scaling', 'capacity-planning'],
    difficulty: 'intermediate',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Draining a backlog after doubling the workers',
    prompt:
      'An image-processing queue has a backlog of **1,200,000** messages after a long incident. Messages keep arriving at a steady **800 per second**. Each worker processes **100 messages per second**, and that rate does not change with the number of workers. The broker and downstream systems are not the bottleneck.\n\nThe team scales from 6 to 12 workers at once. Assuming those rates hold, how many **minutes** after scaling will the queue be empty?',
    unit: 'minutes',
    expected: 50,
    fullWithinPct: 5,
    partialWithinFactor: 2,
    explanation:
      'A backlog drains at the difference between the consumption rate and the arrival rate, not at the consumption rate.\n\n- Before scaling: 6 × 100 = 600 per second consumed against 800 arriving, so the backlog was **growing** by 200 per second.\n- After scaling: 12 × 100 = 1,200 per second consumed.\n- Net drain: 1,200 − 800 = **400 per second**.\n- Time: 1,200,000 / 400 = 3,000 seconds = **50 minutes**.\n\nThe tempting answer is 1,200,000 / 1,200 = 1,000 seconds, about 17 minutes, which forgets that new messages keep arriving. That error is a factor of three here, and it grows as consumer capacity approaches the arrival rate: with 9 workers the net drain would be 100 per second and the backlog would take more than three hours.',
    productionImplications:
      'Plan consumer capacity with headroom over the peak arrival rate, because recovery time after an incident is backlog divided by headroom, not by capacity. Watch the age of the oldest message as well as depth, since that is what users feel. Before scaling consumers, check that the downstream (database, API) can take the extra load; otherwise the extra workers only move the bottleneck. Large backlogs also cost the broker disk and memory, so a long drain is a period of elevated risk.',
    misconceptions: [
      {
        claim: 'Doubling the consumers halves the time to clear a backlog.',
        correction: 'The drain rate is consumption minus arrival. Doubling consumption from 600 to 1,200 per second takes the drain from minus 200 to plus 400 per second.',
      },
    ],
    modelAnswer:
      'What matters is the net drain rate. Twelve workers at a hundred each consume twelve hundred a second, but eight hundred keep arriving, so the backlog shrinks by four hundred a second. One point two million divided by four hundred is three thousand seconds, which is fifty minutes. Dividing by twelve hundred would give about seventeen minutes, which is the classic mistake, and it gets much worse as capacity approaches the arrival rate.',
    followUps: [
      {
        prompt: 'The product owner wants the backlog cleared in 20 minutes. How many workers does that need, and what would you check before adding them?',
        difficulty: 'intermediate',
        keyPoints: [
          'Required net drain: 1,200,000 / 1,200 s = 1,000 per second, so consumption must be 1,800 per second: 18 workers',
          'Check that the downstream dependencies can handle 1,800 per second',
          'Check the prefetch and partitioning so the extra workers actually receive messages',
          'Plan to scale back once the backlog is gone, so normal operation does not run oversized',
        ],
      },
    ],
    prerequisites: ['Competing consumers', 'Throughput arithmetic'],
    versions: [],
    references: [
      { title: 'RabbitMQ documentation: Consumers', url: 'https://www.rabbitmq.com/docs/consumers', kind: 'official' },
      { title: 'Site Reliability Engineering, chapter 22: Addressing Cascading Failures', url: 'https://sre.google/sre-book/addressing-cascading-failures/', kind: 'book' },
    ],
    hints: ['Messages keep arriving while the backlog drains.'],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'rabbitmq-models-006',
    tags: ['delivery-guarantees', 'exactly-once', 'idempotent-consumer', 'inbox-pattern', 'deduplication'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'A proposal to drop the deduplication table',
    prompt:
      'An account service consumes `payment.settled` messages from a RabbitMQ 4.x quorum queue and credits the account in PostgreSQL. It keeps a `processed_messages` table to skip messages it has already applied.\n\nIn a design review a colleague proposes removing that table: *"We use publisher confirms, quorum queues and manual acknowledgements, so RabbitMQ gives us exactly-once delivery. The table is dead weight."*\n\nHow do you respond? Explain what the setup does and does not guarantee, and what you would keep or change.',
    rubric: [
      { id: 'at-least-once', text: 'States that confirms, quorum queues and manual acks together give at-least-once delivery, not exactly-once', weight: 3, level: 'must' },
      { id: 'dup-sources', text: 'Names concrete sources of duplicates: republish after a lost or late confirm, redelivery after a consumer crash or a lost ack, manual replays', weight: 3, level: 'must' },
      { id: 'effect-once', text: 'Reframes the goal as an effect applied once (effectively-once processing), achieved by the consumer', weight: 2, level: 'must' },
      { id: 'atomic', text: 'Insists the dedup record and the account credit are written in the same database transaction, and the ack is sent after the commit', weight: 3, level: 'senior' },
      { id: 'stable-id', text: 'Requires a stable id assigned by the producer (payment or event id), not a broker delivery tag or a message id generated per publish attempt', weight: 2, level: 'senior' },
      { id: 'alternatives', text: 'Considers alternatives: natural idempotency (unique constraint on payment id, conditional update), and when they replace the table', weight: 2, level: 'senior' },
      { id: 'retention', text: 'Addresses retention of the dedup table: how long a duplicate can arrive, and pruning without opening a gap', weight: 1, level: 'staff' },
      { id: 'kafka-eos', text: 'Can contrast with Kafka exactly-once semantics, which cover read-process-write within Kafka and not side effects in an external database', weight: 1, level: 'staff' },
      { id: 'test', text: 'Proposes demonstrating the risk (kill the consumer after commit and before ack) rather than arguing in the abstract', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Agrees that the table can be dropped',
      'Proposes acknowledging before processing to avoid redelivery',
      'Deduplicates on the delivery tag or the redelivered flag',
      'Writes the dedup record in a separate transaction from the credit',
    ],
    explanation:
      'Every element of the setup protects against **loss**, and each one does it by allowing **duplication**.\n\n- **Publisher confirms**: if a confirm is lost or late, the publisher cannot tell whether the broker has the message and publishes it again.\n- **Manual acknowledgements**: the consumer commits the credit, then sends the ack. If it crashes, is redeployed or loses its connection in between, the broker redelivers the message, which was already applied.\n- **Operations**: replays from a dead-letter queue, a shovel, or a backfill all resend messages.\n\nThat is **at-least-once delivery**. No broker can make delivery exactly-once to a consumer with external side effects, because the ack and the database commit are two separate actions in two systems. What the business needs is that the **effect** happens once, and only the consumer can ensure that.\n\nThe `processed_messages` table is the standard way (the inbox or idempotent-consumer pattern), provided that:\n\n1. the id is **stable**: assigned by the producer to the event (for example the payment id), so a republished copy carries the same id; a delivery tag or a per-attempt id does not work;\n2. inserting the id and crediting the account happen in **one transaction**, with a unique constraint on the id, and the ack is sent after the commit;\n3. the table is kept long enough to cover the longest delay with which a duplicate can arrive, including replays.\n\nIf the operation is naturally idempotent, the table may be redundant: a unique constraint on `payment_id` in the ledger entries table gives the same protection. Without either, removing the table turns every redelivery into a double credit.',
    productionImplications:
      'Duplicates are rare in steady state and common during exactly the events that matter: deployments, broker failovers, network partitions and replays after incidents. A consumer that is not idempotent therefore fails at the worst time and in a way that looks like a financial bug. Prove the property with a test that kills the consumer between commit and ack, and monitor the rate of skipped duplicates: a sudden rise usually reveals a publisher retry storm or a replay.',
    misconceptions: [
      {
        claim: 'Publisher confirms plus manual acknowledgements give exactly-once delivery.',
        correction: 'They give at-least-once. Confirms cause republishing when the outcome is unknown, and acks cause redelivery when they are lost.',
      },
      {
        claim: 'The `redelivered` flag identifies every duplicate.',
        correction: 'It marks messages requeued by the broker. A copy republished by the producer arrives as a new message with the flag unset.',
      },
      {
        claim: 'Kafka exactly-once semantics would make the table unnecessary.',
        correction: 'Kafka transactions make read-process-write within Kafka atomic. A write to an external database still needs idempotency or a transactional offset store.',
      },
    ],
    modelAnswer:
      'I would keep the table. Confirms, quorum queues and manual acks are all about not losing messages, and each of them does it by allowing duplicates: if a confirm is lost the publisher sends the payment again, and if our consumer dies after committing the credit but before acking, the broker redelivers it. Add replays from a dead-letter queue and duplicates are guaranteed to happen, mostly during deploys and failovers. That is at-least-once delivery; exactly-once delivery with a side effect in another system is not something a broker can give us, because the ack and the commit are two actions in two systems.\n\nWhat we want is the credit applied once, and that is the consumer\'s job. The table does it if the id is the payment or event id set by the producer, not a delivery tag, and if the insert into the table and the credit commit in one transaction with a unique constraint, with the ack after the commit. If the ledger already has a unique constraint on payment id, that makes the table redundant, and I would be happy to replace one with the other. I would settle the argument with a test that kills the consumer between commit and ack.',
    followUps: [
      {
        prompt: 'The table now has 400 million rows. How do you prune it without reopening the duplicate window?',
        difficulty: 'advanced',
        keyPoints: [
          'Find the longest time a duplicate can arrive: publisher retry horizon, queue retention, dead-letter replay policy',
          'Keep ids for comfortably longer than that, then delete by time in batches, or drop partitions by day',
          'Make replays older than the window an explicit operation that checks the ledger instead',
          'Alternatively rely on a natural key in the ledger, which needs no separate pruning',
        ],
        modelAnswer:
          'First I would work out how late a duplicate can arrive: how long publishers retry, how long a message can sit in the queue or the dead-letter queue, and how far back we allow replays. Say that is seven days; I keep ids for thirty. Then I partition the table by day and drop old partitions, which is far cheaper than deleting rows. Anything older than the window, like a replay of last quarter, becomes a deliberate procedure that checks the ledger itself. And if the ledger has a unique constraint on payment id, I would question whether we need the separate table at all.',
      },
      {
        prompt: 'The consumer must also call an external card-network API as part of handling the message. Does the inbox table still make processing effectively-once?',
        difficulty: 'expert',
        keyPoints: [
          'No: the external call is outside the database transaction, so a crash after the call and before commit repeats the call',
          'Recording the attempt before the call turns a duplicate call into a possibly missing one',
          'The external API needs its own idempotency key, derived from the stable event id',
          'Otherwise split the work: commit an intent, perform the call from an outbox-driven worker with idempotency and reconciliation',
        ],
        modelAnswer:
          'Not on its own. The table works because the dedup insert and the credit are in one transaction. An external call cannot join that transaction, so if I crash after the call and before the commit, the redelivered message makes the call again. If I record the attempt first, a crash leaves me not knowing whether the call happened. The real fix is an idempotency key on the external API, derived from the event id, so repeating the call is harmless. If the API does not support that, I split the flow: commit an intent in the database, have an outbox worker perform the call with its own retries and a status check, and reconcile against the card network\'s reports.',
      },
    ],
    prerequisites: ['Publisher confirms and consumer acknowledgements', 'Database transactions and unique constraints'],
    versions: [{ tech: 'RabbitMQ', range: '3.x and 4.x', note: 'Delivery semantics with confirms and manual acknowledgements are at-least-once.' }],
    references: [
      { title: 'RabbitMQ documentation: Reliability Guide', url: 'https://www.rabbitmq.com/docs/reliability', kind: 'official', locator: 'Data Safety on the Publisher Side; Data Safety on the Consumer Side' },
      { title: 'RabbitMQ documentation: Consumer Acknowledgements and Publisher Confirms', url: 'https://www.rabbitmq.com/docs/confirms', kind: 'official', locator: 'When Consumers Fail or Lose Connection: Automatic Requeueing; Publisher Confirms' },
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 11, Fault tolerance: exactly-once semantics and idempotence; Chapter 12, Operation identifiers' },
    ],
    estimatedSeconds: 480,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'references', 'versions', 'explanation', 'rubric'], limitations: 'Delivery guarantees checked against RabbitMQ documentation. The inbox pattern advice is design judgement, read for balance. The book locator was not checked.', fingerprint: 'a2ce76f5e10ecada' },
  },
])
