import { code, defineQuestions } from '@/content/define'

export default defineQuestions('kafka', 'consumers', [
  {
    id: 'kafka-consumers-001',
    tags: ['offset-commit', 'at-least-once', 'manual-commit', 'seek', 'error-handling'],
    difficulty: 'intermediate',
    format: 'complete-code',
    interaction: 'fill-blanks',
    title: 'Completing an at-least-once consumer loop',
    prompt:
      'This consumer applies invoice events to a read model. `projector.apply` is idempotent. The requirement is **at-least-once**: no event may be skipped, also when `apply` throws a `TransientProjectionException` in the middle of a batch or the process dies at any point. A failed event must be attempted again by this consumer, in its original position.\n\nComplete the two blanks.',
    template: {
      language: 'java',
      code: code`
        props.put("enable.auto.commit", "false");

        try (KafkaConsumer<String, InvoiceEvent> consumer = new KafkaConsumer<>(props)) {
            consumer.subscribe(List.of("invoice-events"));
            while (running.get()) {
                ConsumerRecords<String, InvoiceEvent> records = consumer.poll(Duration.ofMillis(500));
                for (TopicPartition tp : records.partitions()) {
                    List<ConsumerRecord<String, InvoiceEvent>> batch = records.records(tp);
                    long lastProcessed = batch.get(0).offset() - 1;
                    try {
                        for (ConsumerRecord<String, InvoiceEvent> record : batch) {
                            projector.apply(record.value());
                            lastProcessed = record.offset();
                        }
                    } catch (TransientProjectionException e) {
                        {{on-failure}}
                    }
                    consumer.commitSync(Map.of(tp, new OffsetAndMetadata({{offset}})));
                }
            }
        }
      `,
    },
    blanks: [
      {
        id: 'on-failure',
        options: [
          {
            id: 'seek-back',
            text: '`consumer.seek(tp, lastProcessed + 1);`',
            rationale:
              'Correct. After `poll` the consumer position is already past the whole batch. Seeking back to the first unprocessed offset makes the next `poll` return the failed record and everything after it again.',
          },
          {
            id: 'log-only',
            text: '`log.warn("will retry later", e);`',
            rationale:
              'Nothing is retried. The in-memory position stays after the batch, so the next `poll` continues with newer records, and the next successful commit for this partition moves the committed offset past the records that were never applied.',
          },
          {
            id: 'pause',
            text: '`consumer.pause(List.of(tp));`',
            rationale:
              'Pausing stops fetching for the partition but does not move the position back. When the partition is resumed, consumption continues after the batch and the failed records are skipped.',
          },
          {
            id: 'commit-position',
            text: '`consumer.commitSync();`',
            rationale:
              'The no-argument `commitSync` commits the current position of every assigned partition, which is after the full batch. That records the failed event as done.',
          },
        ],
        answer: 'seek-back',
      },
      {
        id: 'offset',
        options: [
          {
            id: 'last-plus-one',
            text: '`lastProcessed + 1`',
            rationale:
              'Correct. A committed offset means "the next record this group should read". It is one more than the last record that was fully processed.',
          },
          {
            id: 'last',
            text: '`lastProcessed`',
            rationale:
              'This commits the offset of the last processed record itself. After every restart or rebalance that record is delivered again, and the group shows a lag of 1 on idle partitions.',
          },
          {
            id: 'batch-end',
            text: '`batch.get(batch.size() - 1).offset() + 1`',
            rationale:
              'This always commits the end of the batch, even when processing stopped halfway. If the process dies before the retried records succeed, they are lost for this group.',
          },
        ],
        answer: 'last-plus-one',
      },
    ],
    explanation:
      'Two positions are easy to confuse:\n\n- The **consumer position** lives in memory. `poll` advances it past every record it returns, whether or not the application has processed them.\n- The **committed offset** is stored by the group coordinator. It is where the group restarts after a crash or a rebalance, and by convention it is the offset of the *next* record to read.\n\nAt-least-once requires *process, then commit*, and committing no further than what has really been processed. That fixes the second blank: `lastProcessed + 1`. When the very first record of a batch fails, this re-commits the offset the batch started at, which is harmless.\n\nThe first blank handles the in-memory side. Without `seek`, the running consumer has already moved on: it will not see the failed records again unless it restarts, and the next good batch commits past them. `seek(tp, lastProcessed + 1)` rewinds the position so that the next `poll` fetches from the failed record, preserving order within the partition.\n\nThe result can deliver a record more than once (a crash between `apply` and `commitSync`), which is why the projector must be idempotent.',
    productionImplications:
      'This is a blocking retry: the partition makes no progress until the failing record succeeds, which preserves order and is right for transient faults. It needs a backoff between attempts and a limit, after which the record goes to a dead-letter topic; otherwise one poison record stalls the partition forever while lag grows. The loop must also keep calling `poll` within `max.poll.interval.ms` while it backs off, or the member is removed from the group. Committing synchronously after every partition batch is the simplest correct choice; `commitAsync` during normal operation with `commitSync` on revocation and shutdown reduces latency at the price of more redelivery after failures.',
    misconceptions: [
      {
        claim: 'Not committing an offset makes the consumer read the record again.',
        correction: 'Only after a restart or a rebalance. A running consumer continues from its in-memory position; to re-read now it must `seek`.',
      },
      {
        claim: 'The committed offset is the offset of the last processed record.',
        correction: 'It is the offset of the next record to consume, so it is the last processed offset plus one.',
      },
      {
        claim: 'Offsets are acknowledged per record, so one failed record can be left uncommitted while later ones are committed.',
        correction: 'A commit is a single position per partition. Committing offset N declares everything below N done.',
      },
    ],
    modelAnswer:
      'There are two positions. The consumer position is in memory and poll moves it past everything it returned. The committed offset is what the group restarts from, and it means the next record to read. For at-least-once I process first and then commit the last processed offset plus one, never the end of the batch if I stopped halfway. And when a record fails I seek back to it, because otherwise the running consumer has already moved past it and the next successful commit would cover it. That gives me blocking retry in order; duplicates are possible if I crash between processing and commit, so the handler has to be idempotent, and I would add backoff and a dead-letter path so a poison record cannot stall the partition forever.',
    followUps: [
      {
        prompt: 'How would this loop change if it switched to `commitAsync`, and what must happen when partitions are revoked?',
        difficulty: 'advanced',
        keyPoints: [
          'commitAsync does not block or retry; a failed commit is superseded by a later one',
          'Retrying a failed async commit can overwrite a newer offset with an older one, so do not retry blindly',
          'Commit synchronously in onPartitionsRevoked and on shutdown so the next owner starts from the right place',
          'More records are redelivered after a crash than with per-batch commitSync',
        ],
      },
      {
        prompt: 'A record fails on every attempt. How do you stop it from blocking the partition without losing it, and what does that do to ordering?',
        difficulty: 'advanced',
        keyPoints: [
          'Bound the retries, then publish the record with error context to a dead-letter topic and commit past it',
          'Wait for the dead-letter publish to be acknowledged before committing',
          'Later events for the same key are now processed without the failed one: per-key order is broken for that key',
          'If that is unacceptable, park subsequent events for the same key as well or stop the partition and alert',
        ],
      },
    ],
    prerequisites: ['Consumer groups and offsets', 'Delivery semantics'],
    versions: [{ tech: 'Apache Kafka clients', range: '2.0+', note: 'poll(Duration) and the APIs shown are unchanged through 4.x.' }],
    references: [
      { title: 'KafkaConsumer (Kafka 4.0 API): offsets and consumer position, manual offset control', url: 'https://kafka.apache.org/40/javadoc/org/apache/kafka/clients/consumer/KafkaConsumer.html', kind: 'official' },
      { title: 'Apache Kafka documentation: Message delivery semantics', url: 'https://kafka.apache.org/documentation/#semantics', kind: 'official' },
    ],
    hints: ['Where is the consumer position after `poll` returns?', 'What does a committed offset of 42 tell the next consumer to read first?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'kafka-consumers-002',
    tags: ['rebalancing', 'cooperative-rebalancing', 'static-membership', 'kip-848', 'consumer-groups'],
    difficulty: 'advanced',
    format: 'compare-approaches',
    interaction: 'matching',
    title: 'Choosing a mechanism to reduce rebalance disruption',
    prompt:
      'A team runs several consumer groups and wants fewer and cheaper rebalances. Each situation on the left is addressed most directly by one mechanism on the right. Match them. One mechanism is not used.',
    left: [
      {
        id: 'rolling-restart',
        text: 'In a rolling deployment each pod is back within 20 seconds under the same pod name. Its partitions should simply wait for it, and no other member should be touched.',
      },
      {
        id: 'scale-out',
        text: 'A classic-protocol group grows from ten to twelve members. The members whose partitions are not moving should keep processing while the two newcomers receive their share.',
      },
      {
        id: 'server-side',
        text: 'The team wants the group coordinator to compute assignments and each member to converge on its own heartbeats, with no group-wide join and sync round and no assignor running in a client.',
      },
      {
        id: 'slow-batch',
        text: 'A member is removed from the group in the middle of a slow batch, although its heartbeats arrive on time throughout.',
      },
    ],
    right: [
      { id: 'static', text: 'Static membership: a stable `group.instance.id` per pod and a session timeout longer than the restart' },
      { id: 'cooperative', text: 'Incremental cooperative rebalancing with `CooperativeStickyAssignor`' },
      { id: 'kip-848', text: 'The consumer group protocol of KIP-848 (`group.protocol=consumer`)' },
      { id: 'poll-budget', text: 'Less work between polls: a lower `max.poll.records` or a higher `max.poll.interval.ms`' },
      { id: 'session-only', text: 'A longer `session.timeout.ms` alone, keeping dynamic membership' },
    ],
    pairs: {
      'rolling-restart': 'static',
      'scale-out': 'cooperative',
      'server-side': 'kip-848',
      'slow-batch': 'poll-budget',
    },
    explanation:
      'The four mechanisms act on different causes.\n\n- **Static membership** (KIP-345). A member with a `group.instance.id` does not leave the group when it shuts down, and when an instance with the same id joins again within the session timeout it gets its previous assignment back without a rebalance. That is exactly a rolling restart. A longer session timeout *alone* does not achieve this: a dynamic member announces its departure on a clean shutdown, which triggers a rebalance at once, and returns under a new member id, which triggers another.\n- **Cooperative rebalancing** (KIP-429). The eager protocol makes every member revoke everything at the start of each rebalance. The cooperative protocol revokes only the partitions that have to move, in a second short round, so unaffected members never stop. It reduces the cost of a rebalance, not the number of rebalances.\n- **KIP-848.** The broker-side coordinator owns the assignment and tells each member, in heartbeat responses, what to revoke and what to take. There is no synchronisation barrier across the group and no client-side assignor; heartbeat interval and session timeout become broker settings.\n- **Poll budget.** Heartbeats come from a background thread and only prove that the process is alive. Progress is checked separately: a member that does not call `poll` within `max.poll.interval.ms` is considered stuck and is removed. Neither static membership nor a cooperative assignor changes that; the batch has to fit in the interval.',
    productionImplications:
      'These combine: static membership plus cooperative assignment is the usual recipe for classic groups on Kubernetes (StatefulSet pod names make natural instance ids). Static membership has a price: a member that really died keeps its partitions idle until the session timeout expires, so the timeout becomes your failure-detection time. For a static member that exceeds `max.poll.interval.ms`, partitions are likewise reassigned only after the session timeout. Moving a classic group to `CooperativeStickyAssignor` needs two rolling restarts so that eager and cooperative members never disagree. With `group.protocol=consumer` the client settings `session.timeout.ms`, `heartbeat.interval.ms` and `partition.assignment.strategy` are not used at all.',
    misconceptions: [
      {
        claim: 'Cooperative rebalancing means fewer rebalances.',
        correction: 'It means each rebalance stops less. The triggers are the same; in fact a cooperative reassignment takes two rounds.',
      },
      {
        claim: 'Raising `session.timeout.ms` stops rebalances during deployments.',
        correction: 'Dynamic members leave explicitly on shutdown and rejoin with a new identity. Only a stable `group.instance.id` lets the group treat the restart as the same member.',
      },
      {
        claim: 'A member that heartbeats on time cannot be removed from the group.',
        correction: 'Heartbeats and poll progress are separate checks. Exceeding `max.poll.interval.ms` removes a member even with perfect heartbeats.',
      },
    ],
    modelAnswer:
      'I separate the causes. For rolling restarts I want the group to not react at all, and that is static membership: a stable group instance id per pod and a session timeout longer than the restart, so the pod comes back as the same member. For scaling, a rebalance has to happen, so I want it to be cheap: the cooperative sticky assignor only revokes the partitions that move. If I want the broker to own assignment with no stop-the-world round and no client assignor, that is the KIP-848 consumer protocol, generally available from 4.0. And a member thrown out mid-batch despite healthy heartbeats is a max poll interval problem, so I shrink the batch or raise the interval. A longer session timeout without static membership does not help deployments, because a dynamic member leaves and rejoins under a new id.',
    followUps: [
      {
        prompt: 'What are the costs of static membership, and how do you choose the session timeout?',
        difficulty: 'advanced',
        keyPoints: [
          'A crashed member keeps its partitions unconsumed until the session timeout expires',
          'The timeout must exceed a normal restart but stay within the lag you can tolerate for a real failure',
          'Instance ids must be unique and stable; a duplicate id fences the older instance',
          'Scaling down permanently needs the member to be removed explicitly or to time out',
        ],
      },
      {
        prompt: 'How does the KIP-848 protocol differ from the classic protocol in who computes the assignment and how members learn of it, and what does that change operationally?',
        difficulty: 'expert',
        keyPoints: [
          'Classic: one member acts as group leader and runs the assignor; all members go through JoinGroup and SyncGroup together',
          'KIP-848: the coordinator computes a target assignment with a server-side assignor (uniform or range) and reconciles each member independently via heartbeats',
          'A slow or misbehaving member no longer blocks the whole group from finishing a rebalance',
          'Session timeout and heartbeat interval are broker or group configs; client-side custom assignors are not supported',
          'Enabled on the client with group.protocol=consumer; groups can be migrated by rolling the members',
        ],
      },
    ],
    prerequisites: ['Consumer groups and partition assignment', 'Heartbeats and session timeout'],
    versions: [
      { tech: 'Apache Kafka', range: '2.3+', note: 'Static membership (KIP-345), introduced for the classic protocol.' },
      { tech: 'Apache Kafka', range: '2.4+', note: 'Incremental cooperative rebalancing for consumers (KIP-429); a classic-protocol feature.' },
      { tech: 'Apache Kafka', range: '4.0+', note: 'KIP-848 consumer group protocol is generally available; clients opt in with group.protocol=consumer.' },
    ],
    references: [
      { title: 'KIP-345: Introduce static membership protocol to reduce consumer rebalances', url: 'https://cwiki.apache.org/confluence/display/KAFKA/KIP-345%3A+Introduce+static+membership+protocol+to+reduce+consumer+rebalances', kind: 'spec' },
      { title: 'KIP-429: Kafka Consumer Incremental Rebalance Protocol', url: 'https://cwiki.apache.org/confluence/display/KAFKA/KIP-429%3A+Kafka+Consumer+Incremental+Rebalance+Protocol', kind: 'spec' },
      { title: 'Apache Kafka documentation: Consumer Rebalance Protocol', url: 'https://kafka.apache.org/documentation/#consumer_rebalance_protocol', kind: 'official' },
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'kafka-consumers-003',
    tags: ['thread-safety', 'graceful-shutdown', 'wakeup', 'consumer-close'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'A consumer that never shuts down cleanly',
    prompt:
      'This consumer runs on its own thread. `shutdown()` is registered as a JVM shutdown hook. On most deployments the log shows `java.util.ConcurrentModificationException: KafkaConsumer is not safe for multi-threaded access`, occasionally `IllegalStateException: This consumer has already been closed`, and the partitions of the stopped pod are not consumed for about 45 seconds.\n\nSelect the **one line** that must change.',
    snippet: {
      language: 'java',
      code: code`
        public final class ShipmentConsumer implements Runnable {
            private final KafkaConsumer<String, ShipmentEvent> consumer;
            private final ShipmentHandler handler;
            private final CountDownLatch stopped = new CountDownLatch(1);

            ShipmentConsumer(Properties props, ShipmentHandler handler) {
                this.consumer = new KafkaConsumer<>(props);   // enable.auto.commit=false
                this.handler = handler;
            }

            @Override
            public void run() {
                try {
                    consumer.subscribe(List.of("shipment-events"));
                    while (true) {
                        ConsumerRecords<String, ShipmentEvent> records = consumer.poll(Duration.ofSeconds(1));
                        for (ConsumerRecord<String, ShipmentEvent> record : records) {
                            handler.handle(record.value());
                        }
                        consumer.commitSync();
                    }
                } catch (WakeupException e) {
                    // expected: shutdown was requested
                } finally {
                    consumer.close();
                    stopped.countDown();
                }
            }

            /** Called from the JVM shutdown hook thread. */
            public void shutdown() throws InterruptedException {
                consumer.close();
                stopped.await();
            }
        }
      `,
    },
    answer: [32],
    lineNotes: {
      '15': 'An endless loop is fine here. The intended exit is the `WakeupException` thrown by `poll` or `commitSync` after another thread calls `wakeup()`.',
      '20': 'Committing after the batch has been handled is the correct order for at-least-once processing.',
      '22': 'Catching `WakeupException` is the right way to leave the loop. The problem is that nothing ever causes it to be thrown.',
      '25': 'Closing in `finally` on the polling thread is correct. This is the close that commits nothing by itself but leaves the group promptly.',
      '33': 'Waiting for the polling thread to finish is necessary: without it the JVM could exit before the consumer has left the group.',
    },
    explanation:
      'Line 32 must be `consumer.wakeup();`.\n\n`KafkaConsumer` is not thread-safe. Every public method checks that no other thread is inside the consumer and throws `ConcurrentModificationException` otherwise. The single exception is `wakeup()`, which exists for this purpose: it may be called from any thread and makes a blocking call such as `poll` on the owning thread throw `WakeupException`.\n\nHere the shutdown hook thread calls `close()` while the polling thread is almost always inside `poll`. The hook thread gets the `ConcurrentModificationException` and dies. If it happens to arrive while the polling thread is inside the handler, the close succeeds and the next `commitSync` on the polling thread fails with "already been closed", so the batch just handled is never committed. In the common first case the loop never ends in an orderly way, the JVM exits, and the member disappears without telling the coordinator. The group only notices when the session timeout (45 seconds by default) expires, and the last batch is redelivered because its commit never happened.\n\nWith `wakeup()`, the polling thread leaves the loop through the `WakeupException`, the `finally` block closes the consumer on the thread that owns it, the member leaves the group at once, and the latch releases the shutdown hook.',
    productionImplications:
      'An unclean consumer shutdown turns every deployment into a small outage per pod: partitions idle for the session timeout, then a rebalance, then redelivery of the uncommitted batch. Multiply by the number of pods in a rolling update. The fix is the standard pattern: `wakeup()` from the signal handler, close on the polling thread, and a bounded wait in the hook that is shorter than the pod termination grace period. Frameworks such as Spring Kafka implement this for you; the bug appears in hand-written loops and in code that shares one consumer between a worker thread and a management or health-check thread.',
    misconceptions: [
      {
        claim: '`KafkaConsumer` can be closed from any thread, like most clients.',
        correction: 'Only `wakeup()` is safe to call from another thread. `close()` must run on the thread that uses the consumer.',
      },
      {
        claim: 'If a consumer process simply exits, the group rebalances immediately.',
        correction: 'Without a clean close the coordinator has to wait for the session timeout before it reassigns the partitions.',
      },
    ],
    modelAnswer:
      'The shutdown hook calls close on the consumer from a different thread, and the consumer is not thread-safe, so that throws the concurrent modification exception and the loop never exits cleanly. The process dies without leaving the group, which is why the partitions sit idle for the forty-five second session timeout. The only method that may be called from another thread is wakeup. So the hook should call wakeup, the poll loop then throws a wakeup exception, and the finally block closes the consumer on its own thread, which leaves the group immediately. The latch is already there so the hook waits for that to finish.',
    followUps: [
      {
        prompt: 'The handler can take up to two minutes per batch. What happens to the shutdown, and how would you bound it?',
        difficulty: 'intermediate',
        keyPoints: [
          'wakeup only interrupts blocking consumer calls; the handler runs to the end of the batch first',
          'The hook waits on the latch, possibly beyond the termination grace period, after which the process is killed anyway',
          'Check a stop flag between records and commit what has been processed before closing',
          'Use await with a timeout shorter than the grace period',
        ],
      },
      {
        prompt: 'How does the picture change if this consumer uses static membership?',
        difficulty: 'advanced',
        keyPoints: [
          'A static member does not leave the group on close; its partitions wait for the same instance id to return',
          'No rebalance occurs if the pod is back within the session timeout',
          'Committing processed offsets before close still matters, to avoid redelivery',
          'A pod that never returns holds its partitions until the session timeout',
        ],
      },
    ],
    prerequisites: ['Consumer poll loop', 'Consumer group membership'],
    versions: [
      { tech: 'Apache Kafka clients', range: '0.9+', note: 'Single-threaded access rule and wakeup() apply to all versions of the Java consumer.' },
      { tech: 'Apache Kafka clients', range: '3.0+', note: 'session.timeout.ms defaults to 45 seconds (10 seconds before, KIP-735).' },
    ],
    references: [
      { title: 'KafkaConsumer (Kafka 4.0 API): Multi-threaded Processing', url: 'https://kafka.apache.org/40/javadoc/org/apache/kafka/clients/consumer/KafkaConsumer.html', kind: 'official' },
      { title: 'Kafka: The Definitive Guide, 2nd edition (Shapira, Palino, Sivaram, Petty)', kind: 'book', locator: 'Chapter 4, Kafka Consumers: But How Do We Exit?' },
    ],
    hints: ['Which thread executes `shutdown()`, and which thread owns the consumer?', 'One consumer method is documented as safe to call from another thread.'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'kafka-consumers-004',
    tags: ['consumer-lag', 'scaling', 'partitions', 'consumer-groups'],
    difficulty: 'intermediate',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'Lag that ignores three extra consumers',
    prompt:
      'The group `notification-sender` consumes topic `notifications` with an ordinary consumer group. Each record triggers one synchronous HTTP call, so an instance handles about 150 records per second. Producers write about 1,200 records per second, spread evenly over the partitions. One hour ago the team scaled the deployment from 6 to 9 pods. The lag keeps growing at the same rate.\n\nBased on the output, which change lets the group catch up?',
    exhibits: [
      {
        id: 'group-offsets',
        kind: 'table',
        title: 'kafka-consumer-groups --describe --group notification-sender',
        columns: ['PARTITION', 'CURRENT-OFFSET', 'LOG-END-OFFSET', 'LAG', 'CLIENT-ID'],
        rows: [
          [0, 8412770, 8834105, 421335, 'sender-2'],
          [1, 8409312, 8831960, 422648, 'sender-0'],
          [2, 8415020, 8833471, 418451, 'sender-5'],
          [3, 8411684, 8835002, 423318, 'sender-1'],
          [4, 8413951, 8832876, 418925, 'sender-4'],
          [5, 8410233, 8834590, 424357, 'sender-3'],
        ],
      },
      {
        id: 'group-members',
        kind: 'table',
        title: 'kafka-consumer-groups --describe --group notification-sender --members',
        columns: ['CLIENT-ID', '#PARTITIONS'],
        rows: [
          ['sender-0', 1],
          ['sender-1', 1],
          ['sender-2', 1],
          ['sender-3', 1],
          ['sender-4', 1],
          ['sender-5', 1],
          ['sender-6', 0],
          ['sender-7', 0],
          ['sender-8', 0],
        ],
      },
    ],
    options: [
      {
        id: 'more-partitions',
        text: 'Increase the topic to 12 partitions and run 12 instances.',
        rationale:
          'Correct. Within a consumer group a partition is read by one member, so six partitions cap the group at six working instances, each needing 200 records per second and managing 150. With 12 partitions each receives about 100 per second, below the capacity of one instance, and the backlog drains.',
      },
      {
        id: 'more-pods',
        text: 'Scale to 18 pods, because nine are evidently still not enough for 1,200 records per second.',
        rationale:
          'The member list shows three pods with no partitions. Further pods join them as idle standbys; the six working members stay at 150 records per second each.',
      },
      {
        id: 'cooperative',
        text: 'Switch to `CooperativeStickyAssignor`, so that the three idle members take over part of the busiest partitions.',
        rationale:
          'No assignor can give part of a partition to a second member of the same group. Assignors decide which member owns which whole partition.',
      },
      {
        id: 'fetch-more',
        text: 'Raise `max.poll.records` and `fetch.max.bytes`, so that each instance pulls more records per poll.',
        rationale:
          'Fetching is not the bottleneck. Each instance spends its time in sequential HTTP calls; handing it larger batches does not make those faster and brings it closer to `max.poll.interval.ms`.',
      },
      {
        id: 'second-group',
        text: 'Give the three idle pods their own `group.id`, so that they also receive records.',
        rationale:
          'A second group gets its own copy of every record. Each notification would be sent twice, and the lag of the original group would not change.',
      },
    ],
    answer: 'more-partitions',
    explanation:
      'A consumer group divides **partitions**, not records, among its members, and each partition has exactly one owner in the group at a time. With six partitions the seventh, eighth and ninth members receive nothing, which the `--members` output shows as `#PARTITIONS 0`. They are hot standbys, useful for failover and nothing else.\n\nThe arithmetic then explains the lag. Each partition receives 1,200 / 6 = 200 records per second and its single owner processes 150, so every partition falls behind by 50 records per second, about 180,000 per hour. Scaling pods changed none of those numbers.\n\nTo raise the ceiling, either the number of partitions or the throughput per partition owner has to go up. Twelve partitions bring the inflow per partition to 100 records per second, under the capacity of one instance, so new data is handled and the old backlog drains at about 50 per second per original partition. The alternative, not offered here, is to make each owner faster: concurrent or batched HTTP calls inside the instance, with care for ordering and for committing only completed work.\n\nAdding partitions is one-way and changes the key-to-partition mapping, which matters if consumers rely on per-key order.',
    productionImplications:
      'Size partition counts for the consumer parallelism you may need later, because partitions cannot be removed and adding them reshuffles keys. Alert on the member count exceeding the partition count; an autoscaler driven by lag will otherwise keep adding idle pods. Read lag per partition, not as a group total: uniform growth points at capacity, a single lagging partition points at key skew or a stuck record. Lag in records is also less useful than lag in time, since a backlog of 420,000 records means about 35 minutes of production here and seconds elsewhere.',
    misconceptions: [
      {
        claim: 'Adding consumers to a group always adds throughput.',
        correction: 'Only up to the number of partitions. Beyond that, members are idle standbys.',
      },
      {
        claim: 'Kafka load-balances individual records across the consumers of a group.',
        correction: 'It assigns whole partitions. A consumer group has no per-record dispatch; share groups, a separate group type in recent versions, work differently.',
      },
    ],
    modelAnswer:
      'The members listing shows three pods with zero partitions. In a consumer group a partition has one owner, so with six partitions only six instances ever work and the extra three are standbys. Each partition takes in two hundred records a second and its owner does a hundred and fifty, so lag grows by fifty a second per partition no matter how many pods I add. I need more parallelism per record, so either more partitions, say twelve with twelve instances, or more concurrency inside each instance. If I add partitions I have to accept that keys move to different partitions, so I would check whether anything depends on per-key order first.',
    followUps: [
      {
        prompt: 'Before adding partitions, what would you check about keys and ordering, and what is the alternative if ordering matters?',
        difficulty: 'advanced',
        keyPoints: [
          'The default partitioner hashes the key modulo the partition count, so existing keys move',
          'Old records for a key stay in the old partition; new ones go elsewhere, so per-key order is not preserved across the change',
          'Alternative: keep the partition count and process concurrently inside each instance, serialising per key',
          'Or create a new topic with the target count and migrate with a controlled cutover',
        ],
      },
      {
        prompt: 'Your platform runs Kafka 4.2 or later. Would a share group remove the limit, and what would you give up?',
        difficulty: 'expert',
        keyPoints: [
          'Share groups (KIP-932) let several consumers read from the same partition with per-record acknowledgement',
          'The number of consumers is no longer capped by the partition count',
          'Ordering within a partition is not preserved across the consumers of a share group',
          'Delivery counts and redelivery are tracked by the broker, which suits independent jobs such as notifications',
        ],
      },
    ],
    prerequisites: ['Consumer groups', 'Partition assignment'],
    versions: [
      { tech: 'Apache Kafka', range: 'all versions', note: 'One owner per partition within a consumer group.' },
      { tech: 'Apache Kafka', range: '4.2+', note: 'Share groups (KIP-932) are production-ready and are not bound by this limit.' },
    ],
    references: [
      { title: 'Apache Kafka documentation: Design, The Consumer', url: 'https://kafka.apache.org/documentation/#theconsumer', kind: 'official' },
      { title: 'Apache Kafka documentation: Basic Kafka Operations (managing consumer groups)', url: 'https://kafka.apache.org/documentation/#basic_ops', kind: 'official' },
      { title: 'KIP-932: Queues for Kafka', url: 'https://cwiki.apache.org/confluence/display/KAFKA/KIP-932%3A+Queues+for+Kafka', kind: 'spec' },
    ],
    hints: ['Look at the second table before the first.', 'How many records per second arrive in one partition, and how many can its owner handle?'],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
])
