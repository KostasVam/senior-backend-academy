import { defineQuestions } from '@/content/define'

export default defineQuestions('kafka', 'delivery-semantics', [
  {
    id: 'kafka-delivery-001',
    tags: ['exactly-once', 'transactions', 'external-side-effects', 'idempotency-key', 'zombie-fencing'],
    difficulty: 'expert',
    format: 'case-study',
    interaction: 'open',
    title: 'A double charge in an "exactly-once" pipeline',
    prompt:
      'A payments team runs `settlement-worker`. For each record on `payment-authorized` it:\n\n1. calls the card acquirer over REST to capture the funds,\n2. inserts a row into its PostgreSQL database,\n3. produces a record to `payment-captured`.\n\nThe worker uses a transactional producer with a `transactional.id`, commits its input offsets with `sendOffsetsToTransaction`, and downstream consumers read with `isolation.level=read_committed`. The design document states: *"capture is exactly-once"*.\n\nLast week a customer was charged twice after a worker pod was OOM-killed.\n\nExplain what the Kafka transaction guarantees in this design, how the double charge happened, and how you would redesign the worker so that each payment is captured once in effect.',
    rubric: [
      { id: 'scope', text: 'States what the transaction covers: the records produced to Kafka and the input offsets, committed or aborted together, with read_committed consumers seeing only committed output', weight: 3, level: 'must' },
      { id: 'outside', text: 'States that the REST call and the database insert are outside the transaction and are neither rolled back nor deduplicated by it', weight: 3, level: 'must' },
      { id: 'sequence', text: 'Reconstructs the failure: capture succeeded, the pod died before commitTransaction, the transaction was aborted, the offset was not committed, the record was reprocessed and captured again', weight: 2, level: 'must' },
      { id: 'idempotency-key', text: 'Proposes a deterministic idempotency key for the acquirer call, derived from the payment and not generated per attempt', weight: 3, level: 'senior' },
      { id: 'db-idempotent', text: 'Makes the database write idempotent or atomic with deduplication: unique constraint on the payment id, or a processed-events record in the same database transaction', weight: 2, level: 'senior' },
      { id: 'fencing', text: 'Explains zombie fencing by transactional id and epoch, and that it stops a stale instance from committing to Kafka but not from calling the acquirer', weight: 2, level: 'senior' },
      { id: 'reframe', text: 'Reframes exactly-once as at-least-once delivery plus idempotent effects, and limits the Kafka guarantee to state that lives in Kafka', weight: 2, level: 'staff' },
      { id: 'unknown-outcome', text: 'Addresses unknown outcomes and providers without idempotency support: query before retry, reconciliation against acquirer reports, an alerting path for mismatches', weight: 2, level: 'staff' },
      { id: 'tx-cost', text: 'Questions holding a Kafka transaction open across a slow external call (transaction timeout, read_committed consumers stalled) and considers an outbox or dropping the transaction for this step', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Claims that a Kafka transaction makes the HTTP call or the database insert exactly-once',
      'Proposes a distributed two-phase commit with the acquirer as if a REST API were a transactional resource',
      'Fixes the problem by disabling retries or by committing offsets before the capture, without naming the lost captures that causes',
      'Generates a new idempotency key on every attempt',
      'Says read_committed prevents the worker itself from seeing a record twice',
    ],
    explanation:
      '**What the transaction covers.** A Kafka transaction makes a set of writes to Kafka atomic: records produced to any number of partitions and, through `sendOffsetsToTransaction`, the consumer group offsets of the input. Either all become visible to `read_committed` readers and the group moves forward, or none do. That is the *consume-transform-produce* guarantee, and it is complete when the transform has no effects outside Kafka.\n\n**What it does not cover.** The acquirer and PostgreSQL know nothing about the Kafka transaction. An abort does not undo a capture or a database row.\n\n**The double charge.** The worker captured the funds (step 1) and was killed before `commitTransaction`. The open transaction was aborted, by the coordinator on timeout or by the replacement instance calling `initTransactions` with the same `transactional.id`. The input offset was part of that transaction, so it was not committed. The replacement read the same `payment-authorized` record and captured again. Kafka behaved correctly: from its point of view the first attempt never happened.\n\n**Redesign.** Accept that the input will be delivered at least once and make every effect idempotent:\n\n- Send the acquirer an **idempotency key** derived from the payment (for example the payment id plus the operation), so a repeated capture returns the original result.\n- Give the database row a unique key on the payment id, or insert a processed-event marker in the same database transaction as the row, so a repeat is a no-op.\n- Publish `payment-captured` from the database with a transactional outbox, or keep producing directly and let consumers deduplicate on payment id.\n\nOnce the effects are idempotent, the Kafka transaction adds little to this worker and has costs: it stays open during a slow external call, which risks `transaction.timeout.ms` and holds back `read_committed` consumers of the output partitions.\n\n**Fencing.** The `transactional.id` gives the producer a stable identity with an epoch. A new instance bumps the epoch, and the old one gets `ProducerFencedException` when it tries to produce or commit. That stops a zombie from committing stale output to Kafka. It cannot stop the zombie from finishing an HTTP call that is already on the wire.',
    productionImplications:
      'Audit every "exactly-once" claim by listing the effects of the handler and asking, for each, what happens if the handler runs twice. For money movement the answer must be an idempotency key honoured by the counterparty, plus reconciliation against the acquirer settlement report, because timeouts leave outcomes unknown and no client-side mechanism removes that. Keep external calls out of Kafka transactions: a transaction pinned open by a slow dependency delays every `read_committed` consumer of the partitions it touched. Alert on aborted-transaction rate and on duplicate-key rejections in the database; the second is the signal that redelivery is happening and being absorbed.',
    misconceptions: [
      {
        claim: 'Exactly-once semantics means each record is delivered to the application once.',
        correction: 'Records can be delivered again after an abort. The guarantee is that the Kafka-side results of processing (output records and offsets) are committed once.',
      },
      {
        claim: 'Putting an HTTP call between beginTransaction and commitTransaction makes it part of the transaction.',
        correction: 'Only produce requests and offset commits sent through the transactional producer are part of it. Anything else has already happened if the transaction aborts.',
      },
      {
        claim: 'Zombie fencing prevents an old instance from causing side effects.',
        correction: 'It prevents the old instance from writing to Kafka under that transactional id. External calls it has in progress still complete.',
      },
    ],
    modelAnswer:
      'The Kafka transaction makes two things atomic: the records I produce and the input offsets I send through the producer. Read-committed consumers either see the output and the group has moved on, or neither. That is exactly-once for consume, transform, produce inside Kafka. It says nothing about the acquirer call or the database insert.\n\nSo the double charge is easy to reconstruct. The worker captured the funds, then died before commit. The transaction was aborted, the offset was never committed, the replacement pod read the same record and captured again. Kafka did the right thing; our side effect was simply not idempotent.\n\nThe redesign is to treat delivery as at-least-once and make each effect safe to repeat. The capture call carries an idempotency key derived from the payment id, so the acquirer returns the first result on a retry. The database row has a unique constraint on the payment id, or I write a processed marker in the same database transaction. For the outgoing event I would use an outbox from that database, or let consumers deduplicate on payment id. I would also stop holding a Kafka transaction open across a remote call, and I would reconcile against the acquirer report daily, because a timeout on capture is an unknown outcome and only reconciliation closes that gap.',
    followUps: [
      {
        prompt: 'The capture call times out and the worker does not know whether the acquirer executed it. What should the worker do?',
        difficulty: 'advanced',
        keyPoints: [
          'Treat the outcome as unknown, not as failed',
          'Retry with the same idempotency key, or query the capture status by that key first',
          'Never mint a new key for a retry of the same payment',
          'Bound the retries, then park the payment for reconciliation and alert rather than drop or blindly repeat',
        ],
        modelAnswer:
          'A timeout tells me nothing about what the acquirer did, so I must not record it as a failure and I must not start a fresh attempt under a new key. I retry with the same idempotency key, which either executes the capture for the first time or returns the result of the first one, or I query the status by that key if the API offers it. I do that with backoff a bounded number of times. If it is still unknown I move the payment to a pending-reconciliation state, alert, and let the reconciliation against the acquirer report settle it. The record is not skipped silently and not captured blindly.',
      },
      {
        prompt: 'A worker instance stalls in a long GC pause, its partitions are reassigned, and then it wakes up and tries to commit its transaction. How does Kafka stop it?',
        difficulty: 'expert',
        keyPoints: [
          'Each transactional id has a producer epoch; initTransactions on a new instance bumps it and aborts the open transaction',
          'The stale producer receives ProducerFencedException and must close',
          'With one producer per consumer instance (KIP-447), sendOffsetsToTransaction passes the consumer group metadata, and the coordinator rejects offsets from a stale generation',
          'Fencing covers writes to Kafka only',
        ],
        modelAnswer:
          'There are two fences. The older one is the transactional id: when another instance initialises a producer with the same id, the coordinator bumps the epoch and aborts whatever was open, and the stale producer gets a producer-fenced exception on its next produce or commit. That needed a transactional id tied to the input partitions. The newer model, KIP-447, lets each instance keep one producer: I pass the consumer group metadata to send-offsets-to-transaction, so the offset commit carries the member id and generation, and after a rebalance the coordinator rejects offsets from the old generation, which fails the stale transaction. Either way the zombie cannot commit output or offsets. What neither can do is recall an HTTP request the zombie already sent, which is why the idempotency key is still required.',
      },
      {
        prompt: 'Would implementing the worker in Kafka Streams with `processing.guarantee=exactly_once_v2` have prevented the double charge?',
        difficulty: 'expert',
        keyPoints: [
          'No: exactly_once_v2 wraps input offsets, state store changelogs and output records in one Kafka transaction',
          'A call to an external system from a processor is still re-executed when a task is retried',
          'It would make Kafka-side state such as aggregates consistent, which is a real benefit for pure stream processing',
          'The external call still needs an idempotency key',
        ],
        modelAnswer:
          'No. Exactly-once in Kafka Streams is the same transaction mechanism applied to more Kafka state: the input offsets, the changelog topics behind the state stores and the output topics commit together. So a count or a join result is not double-counted after a failure. But if a processor calls the acquirer, that call is outside the transaction just as before, and when the task is restarted from the last committed offset the call runs again. Streams would help me if the logic were purely Kafka to Kafka. For a capture I still need the idempotency key and the reconciliation.',
      },
    ],
    prerequisites: ['Idempotent producer', 'Consumer offsets', 'Idempotency keys'],
    versions: [
      { tech: 'Apache Kafka', range: '0.11+', note: 'Transactions (KIP-98).' },
      { tech: 'Apache Kafka', range: '2.5+', note: 'sendOffsetsToTransaction with consumer group metadata (KIP-447).' },
      { tech: 'Apache Kafka', range: '4.0+', note: 'The older sendOffsetsToTransaction overload taking a group id string was removed.' },
    ],
    references: [
      { title: 'KIP-98: Exactly Once Delivery and Transactional Messaging', url: 'https://cwiki.apache.org/confluence/display/KAFKA/KIP-98+-+Exactly+Once+Delivery+and+Transactional+Messaging', kind: 'spec' },
      { title: 'KIP-447: Producer scalability for exactly once semantics', url: 'https://cwiki.apache.org/confluence/display/KAFKA/KIP-447%3A+Producer+scalability+for+exactly+once+semantics', kind: 'spec' },
      { title: 'Apache Kafka documentation: Design, Using Transactions', url: 'https://kafka.apache.org/documentation/#usingtransactions', kind: 'official' },
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 11, Fault tolerance: idempotence and exactly-once message processing' },
    ],
    estimatedSeconds: 600,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'kafka-delivery-002',
    tags: ['read-committed', 'last-stable-offset', 'transactions', 'consumer-lag', 'isolation-level'],
    difficulty: 'expert',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'A read_committed consumer that stops at a fixed offset',
    prompt:
      'Partition `order-events-2` is written by several services, some transactional and some not. At **09:10** the group `invoice-builder` (`isolation.level=read_committed`) has received no records from it for eight minutes. Its `poll` calls return empty, there are no errors and no rebalances. The group `order-analytics` (default isolation level) reads the same partition without delay.\n\nThe producer `batch-importer` is configured with `transaction.timeout.ms=900000`.\n\nWhich explanation fits the exhibits?',
    exhibits: [
      {
        id: 'offsets',
        kind: 'table',
        title: 'order-events-2 at 09:10',
        columns: ['Marker', 'Offset'],
        rows: [
          ['Log end offset', 58210],
          ['High watermark', 58210],
          ['Last stable offset', 41877],
          ['Position of order-analytics', 58210],
          ['Position of invoice-builder', 41877],
        ],
      },
      {
        id: 'producers',
        kind: 'table',
        title: 'Active producers on order-events-2 (from kafka-transactions.sh describe-producers, simplified)',
        columns: ['Producer id', 'Client', 'Current transaction start offset', 'Last write'],
        rows: [
          [7012, 'batch-importer', 41877, '09:02:11'],
          [7044, 'order-service', 'none', '09:09:58'],
          [7051, 'returns-service', 'none', '09:09:57'],
        ],
        caption: 'Simplified: the real tool prints epoch timestamps and -1 for no open transaction, and has no client column; client names were added by matching producer ids.',
      },
    ],
    options: [
      {
        id: 'open-transaction',
        text: 'Producer 7012 has an open transaction starting at offset 41,877. Until it ends, `read_committed` readers receive nothing from that offset on, whoever wrote it.',
        rationale:
          'Correct. The last stable offset is the first offset of the oldest open transaction, and a `read_committed` fetch stops there because records are delivered in offset order. Records from other producers behind it wait too. The stall began about eight minutes ago, when the transaction started, so with a 15-minute transaction timeout the coordinator would abort it around 09:17 if the producer does nothing.',
      },
      {
        id: 'aborted-filtering',
        text: 'The records from offset 41,877 on belong to aborted transactions. `invoice-builder` is filtering them out and will reach the end once it has scanned them.',
        rationale:
          'Skipping aborted records moves the consumer position forward; it would not sit at one offset for eight minutes. An aborted transaction is also complete, so it would not hold the last stable offset below the high watermark.',
      },
      {
        id: 'only-transactional',
        text: 'Only the records of producer 7012 are withheld. `invoice-builder` has consumed everything else, and its lag is the size of that one transaction.',
        rationale:
          'A consumer has a single position per partition and reads in offset order. It cannot deliver offset 50,000 from another producer while offset 41,877 is undecided, so everything after the open transaction is held back.',
      },
      {
        id: 'replication',
        text: 'Followers are behind, so the committed portion of the log ends at 41,877. `order-analytics` is reading uncommitted data from the leader.',
        rationale:
          'The high watermark equals the log end offset, so replication is complete. No consumer reads beyond the high watermark, whatever its isolation level.',
      },
      {
        id: 'stuck-consumer',
        text: 'The `invoice-builder` member that owns the partition is hung. Restarting it will resume consumption from 41,877.',
        rationale:
          'The member is polling and getting empty results without errors. A restarted consumer would fetch with the same isolation level and be stopped at the same last stable offset.',
      },
    ],
    answer: 'open-transaction',
    explanation:
      'A partition has two read limits. The **high watermark** bounds every consumer: it is how far the in-sync replicas have replicated. The **last stable offset** (LSO) additionally bounds `read_committed` consumers: it is the offset of the first record of the oldest transaction that is still open, or the high watermark when no transaction is open.\n\nThe exhibit shows the high watermark at the log end (58,210) and the LSO at 41,877, which is exactly the transaction start offset of producer 7012. That producer last wrote at 09:02:11 and has neither committed nor aborted.\n\nA `read_committed` consumer must return records in offset order and may only return transactional records whose outcome is known. It therefore cannot pass 41,877, even though most of the 16,333 records behind it come from non-transactional producers or from transactions that have since committed. `order-analytics` uses `read_uncommitted`, so it reads up to the high watermark and sees no delay (it would also see records of transactions that later abort).\n\nThe situation ends when the transaction completes. If the producer is hung, the transaction coordinator aborts it once `transaction.timeout.ms` has elapsed; here that is 15 minutes after the transaction began. The consumer has been stalled since about 09:02, which is when the transaction opened at offset 41,877, so the abort would come around 09:17. The default is one minute, and the broker caps it with `transaction.max.timeout.ms` (15 minutes by default) precisely because long transactions stall readers.',
    productionImplications:
      'One slow or stuck transactional producer delays every `read_committed` consumer of every partition it has written to in that transaction, including consumers interested only in other producers. Keep transactions short, do not call external systems inside them, and resist raising `transaction.timeout.ms`. Lag tools compare the committed position with the log end offset, so this shows up as growing lag on a healthy consumer; comparing with a `read_uncommitted` reader or inspecting producer state with `kafka-transactions.sh` separates it from a slow consumer. Restarting the stuck producer with the same `transactional.id` aborts the open transaction during `initTransactions`.',
    misconceptions: [
      {
        claim: '`read_committed` only delays the records of transactions that are still open.',
        correction: 'It delays everything after the first open transaction in the partition, because delivery is in offset order.',
      },
      {
        claim: 'Non-transactional producers are unaffected by transactions on the same partition.',
        correction: 'Their writes succeed, but `read_committed` consumers cannot see those records until earlier open transactions complete.',
      },
      {
        claim: 'Lag on a `read_committed` consumer means the consumer is slow.',
        correction: 'It can be fully caught up to the last stable offset. Check the gap between the LSO and the high watermark before scaling consumers.',
      },
    ],
    modelAnswer:
      'The high watermark is at the log end, so replication is fine, but the last stable offset is stuck at 41,877, and that is exactly where the batch importer has an open transaction. A read-committed consumer reads in offset order and can only hand out records whose transaction outcome is known, so it stops at the first open transaction, and everything after it waits, including non-transactional records from other services. The analytics group is read-uncommitted, so it goes to the high watermark. It clears when that transaction commits or aborts; if the importer is hung, the coordinator aborts it at the transaction timeout, which someone raised to fifteen minutes, so around 09:17. I would find out why the importer holds a transaction open that long and put the timeout back.',
    followUps: [
      {
        prompt: 'How would you confirm this diagnosis on a live cluster, and how would you unblock the consumers quickly?',
        difficulty: 'advanced',
        keyPoints: [
          'Compare a read_uncommitted position or the log end offset with the stalled read_committed position',
          'Use kafka-transactions.sh (describe-producers, describe, list) to find the producer and transactional id holding the open transaction',
          'Restart or stop the producer: initTransactions with the same transactional id aborts the open transaction; otherwise wait for the timeout',
          'For transactions that outlive their timeout (hanging), the tool can find and abort them',
        ],
      },
      {
        prompt: 'A team proposes switching `invoice-builder` to `read_uncommitted` to avoid such stalls. What do they give up?',
        difficulty: 'expert',
        keyPoints: [
          'They would process records from transactions that are later aborted',
          'Output of a consume-transform-produce step is no longer atomic from their point of view; they may act on results whose input offsets were never committed',
          'Control markers are still filtered by the client, but aborted data records are delivered',
          'Acceptable only if the consumer is idempotent and tolerant of phantom records; otherwise fix transaction duration instead',
        ],
      },
    ],
    prerequisites: ['Kafka transactions', 'High watermark', 'Consumer isolation level'],
    versions: [
      { tech: 'Apache Kafka', range: '0.11+', note: 'Transactions and isolation.level.' },
      { tech: 'Apache Kafka', range: '3.0+', note: 'kafka-transactions.sh for inspecting and aborting transactions (KIP-664).' },
    ],
    references: [
      { title: 'Apache Kafka documentation: Consumer configs (isolation.level)', url: 'https://kafka.apache.org/documentation/#consumerconfigs', kind: 'official' },
      { title: 'Apache Kafka documentation: Producer configs (transaction.timeout.ms)', url: 'https://kafka.apache.org/documentation/#producerconfigs', kind: 'official' },
      { title: 'KIP-664: Provide tooling to detect and abort hanging transactions', url: 'https://cwiki.apache.org/confluence/display/KAFKA/KIP-664%3A+Provide+tooling+to+detect+and+abort+hanging+transactions', kind: 'spec' },
    ],
    hints: ['Two offsets in the first table are equal and one is not. Which producer row matches the odd one?', 'In what order must a consumer deliver the records of one partition?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'kafka-delivery-003',
    tags: ['dead-letter-topic', 'retry-topic', 'poison-message', 'blocking-retry', 'idempotent-consumer'],
    difficulty: 'advanced',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Matching consumer failures to a handling strategy',
    prompt:
      'A consumer applies account events to a relational database. Match each failure on the left with the handling strategy that fits it best. Two strategies are not used.',
    left: [
      {
        id: 'poison',
        text: 'The payload of one record fails schema deserialization. The same bytes will fail on every attempt.',
      },
      {
        id: 'outage',
        text: 'The database is failing over and every write is rejected. Events of an account must be applied in the order they were produced.',
      },
      {
        id: 'sporadic',
        text: 'About one event in 10,000 hits a lock timeout and would succeed a few seconds later. The events are independent of each other, and the partition must not stall.',
      },
      {
        id: 'redelivered',
        text: 'After a rebalance, a record whose database write had already been committed is delivered again, because the offset commit was lost.',
      },
    ],
    right: [
      { id: 'dead-letter', text: 'Publish the record with error details to a dead-letter topic, commit past it and continue' },
      { id: 'blocking', text: 'Stop taking new records: pause the partitions or retry the same record in place with backoff until the dependency recovers' },
      { id: 'retry-topic', text: 'Forward the record to a delayed retry topic, commit, and keep consuming the main topic' },
      { id: 'idempotent', text: 'Record the processed event id in the same database transaction as the change, and skip ids already seen' },
      { id: 'skip', text: 'Catch the exception, log it and commit the offset' },
      { id: 'kafka-transaction', text: 'Wrap the handler in a Kafka transaction and read downstream with `read_committed`' },
    ],
    pairs: {
      poison: 'dead-letter',
      outage: 'blocking',
      sporadic: 'retry-topic',
      redelivered: 'idempotent',
    },
    explanation:
      'The strategies differ in what they do to **progress** and to **order**.\n\n- **Poison message → dead-letter topic.** Retrying cannot help, and blocking would stall the partition for ever. Moving the record aside with its error, original topic, partition and offset keeps it available for repair and lets the partition continue. Logging and skipping makes the same progress but throws the data away.\n- **Dependency outage with ordering → blocking retry.** Every record will fail, so non-blocking retries would only shovel the whole stream into retry topics and then the dead-letter topic, and they would reorder events per account. Stopping consumption keeps order and keeps the backlog in Kafka, where it is cheap. The consumer must keep calling `poll` on paused partitions to stay in the group.\n- **Rare transient failure, independent events → retry topic.** A blocking retry would hold up thousands of healthy records for one slow one. A retry topic with a delay moves the failed record out of the way. The price is ordering: later records of the same key overtake it, which is acceptable here only because the events are independent.\n- **Redelivery after a lost commit → idempotent consumer.** This is at-least-once delivery working as designed. The effect lives in a database, so the deduplication must live there too, atomically with the change. A Kafka transaction does not help: it covers Kafka writes and offsets, not rows in another system.',
    productionImplications:
      'Classify exceptions explicitly (not retriable, retriable-blocking, retriable-non-blocking) instead of one catch-all policy; a single policy turns either a bad record into a stalled partition or a dependency outage into a dead-letter flood. Every dead-letter topic needs an owner, an alert on arrival rate and a replay procedure, otherwise it is a slower way to lose data. Publish to the retry or dead-letter topic with acknowledgement before committing the source offset. And decide per topic whether per-key order is a requirement, because that single fact determines whether non-blocking retry is allowed at all.',
    misconceptions: [
      {
        claim: 'Retry topics are a strict improvement over blocking retries.',
        correction: 'They trade order for progress. Where events of a key must be applied in order, a record parked in a retry topic is overtaken by its successors.',
      },
      {
        claim: 'A dead-letter topic is the right place for anything that fails.',
        correction: 'It is for records that cannot succeed. During a dependency outage every record fails, and dead-lettering them all converts a temporary outage into a manual recovery.',
      },
      {
        claim: 'Kafka exactly-once transactions remove duplicates in the consumer database.',
        correction: 'They make Kafka-side output and offsets atomic. A write to an external database needs its own deduplication, ideally in the same database transaction.',
      },
    ],
    modelAnswer:
      'I sort failures by whether retrying can help and whether order matters. A record that cannot be deserialized will never succeed, so it goes to a dead-letter topic with its error and coordinates and the partition moves on. A database failover fails everything and we need per-account order, so I stop consuming, pause and back off, and let the backlog sit in Kafka. A rare lock timeout on independent events should not stall the partition, so that one goes to a delayed retry topic, accepting that it will be applied later than its neighbours. And a record redelivered after a lost commit is just at-least-once: the handler has to be idempotent, with the processed event id stored in the same database transaction as the change. Kafka transactions would not help there, because the effect is in the database.',
    followUps: [
      {
        prompt: 'With a non-blocking retry topic, events for the same account can be applied out of order. How can a consumer tolerate that?',
        difficulty: 'advanced',
        keyPoints: [
          'Carry a per-entity version or sequence number and ignore or reject events older than the stored version',
          'Design events as full state or as commutative updates where possible',
          'Alternatively, once a key has a record in retry, route later records of that key to the retry path too',
          'Otherwise use blocking retry for topics where order is a correctness requirement',
        ],
      },
      {
        prompt: 'How do you replay records from a dead-letter topic safely after the bug is fixed?',
        difficulty: 'expert',
        keyPoints: [
          'Replayed records arrive late relative to newer events for the same key, so the consumer must be order-tolerant or the replay must check current state',
          'Handlers must be idempotent, since some dead-lettered records may have been partly applied',
          'Preserve original topic, partition, offset, timestamp and headers for traceability',
          'Replay through the normal consumer path with a rate limit, and keep a second-level dead-letter destination for records that fail again',
        ],
      },
    ],
    prerequisites: ['At-least-once delivery', 'Offset commits', 'Per-partition ordering'],
    versions: [{ tech: 'Apache Kafka', range: 'all versions', note: 'Retry and dead-letter topics are application or framework patterns, not broker features of consumer groups.' }],
    references: [
      { title: 'Spring for Apache Kafka reference: Non-Blocking Retries', url: 'https://docs.spring.io/spring-kafka/reference/retrytopic.html', kind: 'official' },
      { title: 'Apache Kafka documentation: Message delivery semantics', url: 'https://kafka.apache.org/documentation/#semantics', kind: 'official' },
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 11, Messaging systems: acknowledgments and redelivery' },
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
])
