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
  {
    id: 'kafka-consumers-005',
    tags: ['auto-offset-reset', 'new-consumer-group', 'committed-offsets', 'offset-retention'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'A new consumer group that skips the history',
    prompt:
      'Topic `card-authorizations` keeps 7 days of data (`cleanup.policy=delete`). On Monday a team deploys a new service with a new consumer group, `fraud-features`, to compute features from the full 7 days. The consumer uses the default configuration apart from `group.id` and the deserializers.\n\nThe group starts without errors and its lag stays near zero, but it only ever processes authorizations produced after its first start. Which explanation and fix are correct?',
    options: [
      {
        id: 'latest',
        text: 'A group with no committed offsets starts where `auto.offset.reset` says, and the default is `latest`. Set it to `earliest` for this group.',
        rationale:
          'Correct. Set it before the group\'s first start, or reset the group\'s offsets to the earliest position. The reset policy applies only when the group has no valid committed offset for a partition, which is exactly the situation of a brand-new group. With `latest` it starts at the log end, so the existing seven days are never read.',
      },
      {
        id: 'seek-every-start',
        text: 'Consumers always start at the log end, so old records are skipped. Call `seekToBeginning` on the assigned partitions every time the service starts.',
        rationale:
          'The first sentence is wrong: an existing group resumes from its committed offsets. Seeking to the beginning on every start would also reprocess seven days of data after each deployment or rebalance.',
      },
      {
        id: 'retention',
        text: 'The older records were removed by retention when the new group subscribed, because a topic\'s retention counts from the time a group starts reading it.',
        rationale:
          'Retention is based on record timestamps and segment age, not on consumers. Reading never deletes or expires anything, and the seven days are still on the brokers.',
      },
      {
        id: 'isolation',
        text: 'The default `isolation.level` hides records that were written before the consumer joined. Set `isolation.level=read_uncommitted`.',
        rationale:
          '`read_uncommitted` is already the default, and isolation level concerns transactional records, not the age of records. It has nothing to do with where a new group starts.',
      },
    ],
    answer: 'latest',
    explanation:
      'A consumer group resumes each partition from its **committed offset**. When there is none, because the group is new or because its offsets have expired, the consumer falls back to `auto.offset.reset`:\n\n- `latest` (the default) starts at the end of the log, so only records produced from now on are read.\n- `earliest` starts at the oldest record still retained.\n- `none` throws an exception, forcing the application to decide.\n\nThe group behaves as configured: no committed offsets, so it starts at the log end, and lag near zero only confirms that it keeps up with new data. Setting `auto.offset.reset=earliest` before the first start, or resetting the group with `kafka-consumer-groups.sh --group fraud-features --reset-offsets --to-earliest --all-topics --execute` while it is stopped, makes it read the seven days. After the first commits the setting no longer matters for partitions that have committed offsets.',
    productionImplications:
      'The same fallback applies when committed offsets expire. With the default `offsets.retention.minutes` of 7 days, a group that has had no active members for a week loses its offsets and, with `latest`, silently skips everything produced while it was away; with `earliest` it reprocesses everything still retained. Choose the policy per group deliberately and write it down: `earliest` for consumers that must see every record and are idempotent, `latest` for consumers that only care about current events, and `none` where silent skipping or reprocessing would both be harmful. For backfills, an explicit offset reset by time or to earliest is clearer than relying on the policy.',
    misconceptions: [
      {
        claim: 'A new consumer group reads a topic from the beginning.',
        correction: 'With the default `auto.offset.reset=latest`, a new group starts at the end and skips existing records.',
      },
      {
        claim: '`auto.offset.reset` decides where the consumer starts on every restart.',
        correction: 'It is used only when there is no valid committed offset, for example for a new group or after offsets expired or fell out of retention.',
      },
    ],
    modelAnswer:
      'The group is new, so it has no committed offsets, and in that case the consumer uses auto.offset.reset, which defaults to latest. It started at the end of the log and has been keeping up with new records ever since, which is why lag is zero. I would stop it, reset its offsets to earliest with the consumer groups tool, or set auto.offset.reset to earliest before the first start, and let it work through the seven days. The same thing would happen to an existing group that was idle long enough for its offsets to expire, so I choose that setting deliberately for every group.',
    followUps: [
      {
        prompt: 'The `fraud-features` group is switched off for 10 days during a migration and then started again with `auto.offset.reset=earliest`. What happens, and why?',
        difficulty: 'intermediate',
        keyPoints: [
          'With the default offsets.retention.minutes of 7 days, the offsets of an empty group expire',
          'The group falls back to earliest and starts at the oldest retained record',
          'Records from the first three days of the downtime have been deleted by the 7-day retention, so they are lost to this group',
          'The rest is reprocessed, so processing must be idempotent',
        ],
      },
    ],
    prerequisites: ['Consumer groups and committed offsets'],
    versions: [
      { tech: 'Apache Kafka', range: '2.0+', note: 'offsets.retention.minutes defaults to 7 days (1 day before, KIP-186).' },
    ],
    references: [
      { title: 'Apache Kafka documentation: Consumer configs (auto.offset.reset)', url: 'https://kafka.apache.org/documentation/#consumerconfigs', kind: 'official' },
      { title: 'KIP-186: Increase offsets retention default to 7 days', url: 'https://cwiki.apache.org/confluence/display/KAFKA/KIP-186%3A+Increase+offsets+retention+default+to+7+days', kind: 'spec' },
    ],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'kafka-consumers-006',
    tags: ['commit-async', 'offset-commit', 'duplicates', 'commit-callback'],
    difficulty: 'advanced',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'A committed offset that moves backwards',
    prompt:
      'This consumer projects ledger events into a read model; `projection.apply` is idempotent. The team accepts a few duplicates after a rebalance. What they cannot explain is that monitoring occasionally shows the **committed offset of a partition moving backwards**, by thousands of records, shortly after brief group coordinator disruptions. After the next rebalance those records are processed again.\n\nSelect the **one line** that causes the committed offset to move backwards.',
    snippet: {
      language: 'java',
      code: code`
        public final class LedgerProjector implements OffsetCommitCallback {
            private final KafkaConsumer<String, LedgerEvent> consumer;
            private final Projection projection;
            private volatile boolean running = true;

            LedgerProjector(KafkaConsumer<String, LedgerEvent> consumer, Projection projection) {
                this.consumer = consumer;   // enable.auto.commit=false
                this.projection = projection;
            }

            void run() {
                consumer.subscribe(List.of("ledger-events"));
                while (running) {
                    ConsumerRecords<String, LedgerEvent> records = consumer.poll(Duration.ofMillis(200));
                    Map<TopicPartition, OffsetAndMetadata> offsets = new HashMap<>();
                    for (ConsumerRecord<String, LedgerEvent> r : records) {
                        projection.apply(r.value());
                        offsets.put(new TopicPartition(r.topic(), r.partition()),
                                new OffsetAndMetadata(r.offset() + 1));
                    }
                    if (!offsets.isEmpty()) {
                        consumer.commitAsync(offsets, this);
                    }
                }
                consumer.commitSync();
                consumer.close();
            }

            @Override
            public void onComplete(Map<TopicPartition, OffsetAndMetadata> offsets, Exception e) {
                if (e instanceof RetriableCommitFailedException) {
                    consumer.commitAsync(offsets, this);   // try again
                } else if (e != null) {
                    log.warn("offset commit failed: {}", offsets, e);
                }
            }
        }
      `,
    },
    answer: [32],
    lineNotes: {
      '19': 'Committing the last processed offset plus one is correct: the committed offset names the next record to read.',
      '22': 'Committing asynchronously after each processed batch is a normal pattern. It is the retry in the callback that breaks ordering of commits.',
      '25': 'A final synchronous commit on shutdown is the recommended counterpart to asynchronous commits in the loop.',
      '31': 'Detecting retriable failures is fine; what matters is what the code does with an old offset map.',
    },
    explanation:
      'Line 32 retries a failed asynchronous commit with the **old** offsets.\n\nThe consumer sends asynchronous commits in the order they are made and invokes their callbacks in that order, but by the time a callback for a failed commit runs, later commits may already have been sent and accepted. Consider:\n\n1. Commit A for offset 10,000 is sent; the coordinator is briefly unavailable, so it will fail.\n2. The loop processes more records and sends commit B for offset 14,000.\n3. A\'s callback runs with a retriable error and re-sends offset 10,000.\n4. B succeeds, and then the retried A succeeds. The committed offset is now 10,000 again.\n\nNothing visibly fails, but the group has stepped back 4,000 records, and the next rebalance or restart replays them. This is the "moving backwards" pattern in the monitoring.\n\nThe usual fix is simply not to retry asynchronous commits: the next commit in the loop supersedes a failed one anyway, and the final `commitSync` on shutdown (plus one on partition revocation) covers the end. If a retry is wanted, keep a monotonically increasing commit sequence number and retry only when no newer commit has been made since.',
    productionImplications:
      'Asynchronous commits trade a small window of redelivery for throughput; that is fine with idempotent processing, but a backward-moving committed offset turns a small window into an unbounded one. Pair `commitAsync` in the loop with `commitSync` in `onPartitionsRevoked` of a `ConsumerRebalanceListener` and on shutdown, so a rebalance starts from the latest processed position. Committed offsets that decrease are worth alerting on, since in normal operation they only move forward unless someone resets them.',
    misconceptions: [
      {
        claim: 'Retrying a failed offset commit is always safe because it only repeats what was intended.',
        correction: 'A retry of an old asynchronous commit can land after a newer one and overwrite it with a smaller offset.',
      },
      {
        claim: 'A failed `commitAsync` loses progress unless it is retried.',
        correction: 'The next commit for the same partition carries a later offset and supersedes it. Only the final commit before revocation or shutdown matters, which is why that one is synchronous.',
      },
    ],
    modelAnswer:
      'The retry in the commit callback. Async commits are sent in order, but when the callback for a failed commit runs, a newer commit with a higher offset may already be on its way or done. Re-sending the old offsets can then succeed after the newer one and move the committed position backwards, which is exactly what monitoring shows. I would drop the retry, because the next async commit supersedes the failed one, and make the commits that really matter synchronous: in the revocation callback and on shutdown. If I really wanted retries, I would guard them with a sequence number so only the latest commit is retried.',
    followUps: [
      {
        prompt: 'The class has no `ConsumerRebalanceListener`. What does that cost during a rebalance, and what would the listener do?',
        difficulty: 'advanced',
        keyPoints: [
          'An async commit may still be in flight or may have failed when partitions are revoked, so the new owner restarts from an older offset',
          'In onPartitionsRevoked, commit the processed offsets of the revoked partitions synchronously',
          'With the cooperative protocol only the revoked partitions need this; the others keep being consumed',
          'Processing must stay idempotent because a crash still causes redelivery',
        ],
      },
    ],
    prerequisites: ['Offset commit strategies', 'Asynchronous callbacks'],
    versions: [
      { tech: 'Apache Kafka clients', range: '0.9+', note: 'commitAsync sends commits in invocation order and invokes callbacks in the same order.' },
    ],
    references: [
      { title: 'KafkaConsumer (Kafka 4.0 API): commitAsync', url: 'https://kafka.apache.org/40/javadoc/org/apache/kafka/clients/consumer/KafkaConsumer.html', kind: 'official' },
      { title: 'Kafka: The Definitive Guide, 2nd edition (Shapira, Palino, Sivaram, Petty)', kind: 'book', locator: 'Chapter 4, Kafka Consumers: Commits and Offsets (Asynchronous Commit)' },
    ],
    hints: ['What happens if two commits for the same partition complete in a different order than they were made?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'kafka-consumers-007',
    tags: ['cooperative-rebalancing', 'incremental-rebalance', 'cooperative-sticky-assignor', 'kip-429'],
    difficulty: 'advanced',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'A third member joins a cooperative consumer group',
    prompt:
      'Consumers A and B form a group that uses the **classic** group protocol with `partition.assignment.strategy=org.apache.kafka.clients.consumer.CooperativeStickyAssignor`. They own six partitions, three each. Consumer C starts and joins the group. A rebalance listener commits offsets on revocation.\n\nPut the events in the order in which they happen until C is consuming.',
    items: [
      { id: 'join', text: 'C sends a JoinGroup request, and the coordinator starts a rebalance.' },
      { id: 'rejoin', text: 'A and B rejoin, each reporting the partitions it owns, and keep processing those partitions meanwhile.' },
      { id: 'compute', text: 'The group leader computes an assignment that removes one partition each from A and B, without giving those partitions to C yet.' },
      { id: 'revoke', text: 'A and B receive their assignments, call `onPartitionsRevoked` for only the removed partitions, and commit their offsets.' },
      { id: 'second', text: 'Because they gave up partitions, A and B rejoin, which starts a second rebalance.' },
      { id: 'assign', text: 'The leader assigns the two now unowned partitions to C.' },
      { id: 'start', text: 'C calls `onPartitionsAssigned`, fetches the committed offsets of the two partitions, and starts consuming.' },
    ],
    order: ['join', 'rejoin', 'compute', 'revoke', 'second', 'assign', 'start'],
    explanation:
      'The **eager** protocol made every member revoke all its partitions at the start of a rebalance, so the whole group stopped. The **cooperative** (incremental) protocol of KIP-429 avoids that by splitting the move into two rebalances:\n\n1. C\'s JoinGroup triggers a rebalance.\n2. The existing members rejoin and include the partitions they own in their subscription metadata. They do **not** revoke anything up front and keep processing.\n3. The leader computes the target assignment but only *takes away* partitions that must move. A partition is never handed to a new owner in the same rebalance in which the old owner still holds it, so no partition is ever owned twice.\n4. Each member compares its new assignment with what it owns and revokes only the difference, calling `onPartitionsRevoked` for those partitions so it can commit their offsets.\n5. A member that revoked something rejoins, which triggers a second rebalance.\n6. Now the freed partitions are unowned and the leader gives them to C.\n7. C starts from the committed offsets, which is why committing on revocation matters.\n\nPartitions that do not move are processed throughout. The price is a second rebalance round.',
    productionImplications:
      'Cooperative rebalancing removes the stop-the-world pause during scaling and rolling deploys, which matters most for groups with many partitions or slow-starting consumers. Upgrading a running group from eager to cooperative needs a two-step rolling bounce (first list both assignors, then remove the eager one), and every member must support the cooperative protocol. Since Kafka 3.0 the default `partition.assignment.strategy` lists `RangeAssignor` first and `CooperativeStickyAssignor` second, so groups are still eager unless configured. On Kafka 4.x the new consumer group protocol (`group.protocol=consumer`, KIP-848) moves assignment to the broker and makes rebalances incremental without a group-wide synchronization barrier.',
    misconceptions: [
      {
        claim: 'In a cooperative rebalance, partitions move directly from the old owner to the new one in a single round.',
        correction: 'They are revoked in the first round and assigned in the second, so that no partition is ever owned by two members at once.',
      },
      {
        claim: 'Cooperative rebalancing means no consumer ever pauses.',
        correction: 'Members keep processing the partitions that stay with them. The partitions that move are idle between revocation and assignment.',
      },
    ],
    modelAnswer:
      'C joins and triggers a rebalance. A and B rejoin and say which partitions they own, but unlike the eager protocol they do not revoke anything and keep processing. The leader works out the target assignment but only takes partitions away in this round: one each from A and B, not yet given to C. A and B revoke just those two, commit their offsets in the revocation callback, and because they gave something up they rejoin, which starts a second rebalance. In that round the two partitions are free and go to C, which starts from the committed offsets. The two-round design is what guarantees a partition is never consumed by two members at once.',
    followUps: [
      {
        prompt: 'How do you move a running group from the eager `RangeAssignor` to `CooperativeStickyAssignor` without downtime?',
        difficulty: 'advanced',
        keyPoints: [
          'First rolling bounce: configure both assignors with the cooperative one listed and the eager one still supported',
          'The group keeps using the eager protocol until every member supports cooperative',
          'Second rolling bounce: remove the eager assignor',
          'A single bounce that switches directly can mix protocols and fail or behave eagerly',
        ],
      },
      {
        prompt: 'On Kafka 4.x the group could use `group.protocol=consumer` instead. How does the same scale-out look under that protocol?',
        difficulty: 'expert',
        keyPoints: [
          'Members send heartbeats to the group coordinator, which computes the target assignment itself (KIP-848)',
          'There are no JoinGroup and SyncGroup rounds and no group-wide barrier; each member converges independently',
          'A partition is still released by its old owner before the coordinator assigns it to C',
          'Client-side assignors such as CooperativeStickyAssignor are replaced by server-side assignors',
        ],
      },
    ],
    prerequisites: ['Consumer groups and rebalancing', 'Rebalance listeners'],
    versions: [
      { tech: 'Apache Kafka clients', range: '2.4+', note: 'Incremental cooperative rebalancing and CooperativeStickyAssignor (KIP-429).' },
      { tech: 'Apache Kafka clients', range: '3.0+', note: 'Default partition.assignment.strategy is [RangeAssignor, CooperativeStickyAssignor].' },
      { tech: 'Apache Kafka', range: '4.0+', note: 'The new consumer group protocol (KIP-848) is generally available; the classic protocol remains supported.' },
    ],
    references: [
      { title: 'KIP-429: Kafka Consumer Incremental Rebalance Protocol', url: 'https://cwiki.apache.org/confluence/display/KAFKA/KIP-429%3A+Kafka+Consumer+Incremental+Rebalance+Protocol', kind: 'spec' },
      { title: 'KIP-848: The Next Generation of the Consumer Rebalance Protocol', url: 'https://cwiki.apache.org/confluence/display/KAFKA/KIP-848%3A+The+Next+Generation+of+the+Consumer+Rebalance+Protocol', kind: 'spec' },
    ],
    hints: ['Can a partition be assigned to C while A still owns it?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'kafka-consumers-008',
    tags: ['consumer-lag', 'hot-partition', 'key-skew', 'partitions', 'diagnosis'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'One partition far behind, seven keeping up',
    prompt:
      'Topic `payment-events` has 8 partitions and is keyed by `merchantId`. Group `ledger-writer` runs 8 instances, one per partition, and each instance can process about 500 records per second. Producers write about 2,800 records per second in total. An hour ago the lag was zero everywhere; the table shows the situation now.\n\nWhat does the output show, and what is the right next step?',
    exhibits: [
      {
        id: 'per-partition',
        kind: 'table',
        title: 'Per-partition rates and lag of group ledger-writer, one hour after the lag started',
        columns: ['PARTITION', 'RECORDS-IN/s', 'CONSUMED/s', 'LAG'],
        rows: [
          [0, 200, 200, 0],
          [1, 200, 200, 40],
          [2, 200, 200, 0],
          [3, 200, 200, 120],
          [4, 200, 200, 0],
          [5, 1400, 500, 3240000],
          [6, 200, 200, 15],
          [7, 200, 200, 0],
        ],
        caption: 'RECORDS-IN is the rate at which records are appended to the partition; CONSUMED is the rate at which its single group member processes them.',
      },
    ],
    options: [
      {
        id: 'skew',
        text: 'Key skew: partition 5 takes 7 times the traffic of the others, probably from one large merchant. Sample its keys, then change the key or isolate it.',
        rationale:
          'Correct. Partition 5 takes in 1,400 records per second against 500 that its owner can process, so its lag grows by 900 per second (3,240,000 after an hour), while the other seven receive 200 and keep up. The 2,800 per second in total is well below the 4,000 the group could process, which is why the group total looks healthy.',
      },
      {
        id: 'capacity',
        text: 'The group as a whole is too slow. Scale `ledger-writer` from 8 to 16 instances, so that every partition gets more processing power and the backlog drains.',
        rationale:
          'Seven partitions are already caught up, and in a consumer group each partition has exactly one owner, so the eight extra instances would receive no partition and partition 5 would stay at 500 records per second.',
      },
      {
        id: 'poison',
        text: 'A poison record is blocking partition 5. Find the offending record, skip it and restart the consumer of that partition so that it resumes.',
        rationale:
          'A blocked partition would show a consumed rate near zero. Here the owner processes 500 records per second, its maximum; the lag grows because the input is 1,400 per second.',
      },
      {
        id: 'partitions',
        text: 'Increase the topic to 16 partitions and run 16 instances, so that the load of partition 5 spreads over more consumers.',
        rationale:
          'A key always maps to one partition, so a merchant that produces most of partition 5\'s traffic still lands on a single partition after the change. The change also remaps keys for new records and breaks per-key order across it, and existing records are not moved.',
      },
      {
        id: 'broker',
        text: 'The broker that leads partition 5 is unhealthy and slows its consumer. Restart it so that leadership moves to another broker.',
        rationale:
          'Nothing shows a broker problem: the consumer reads 500 records per second from partition 5. The difference lies in the input rate, which comes from the keys, not from where the leader runs.',
      },
    ],
    answer: 'skew',
    explanation:
      'Read the table per partition, never as a group total. Seven partitions take in 200 records per second and their owners consume 200: lag is near zero. Partition 5 takes in 1,400 and its owner consumes 500, its ceiling, so lag grows by 1,400 - 500 = 900 per second, which is 900 × 3,600 = 3,240,000 records in an hour.\n\nThe pattern separates three causes that look alike on a group dashboard. **Uniform capacity shortage** raises lag on every partition at a similar rate (compare the earlier question with six equal partitions). A **stuck record** shows one partition with a consumed rate near zero. **Key skew** shows one partition with an input rate far above the others and a consumer running at its maximum, as here.\n\nBecause one member owns the partition and the other seven are busy only 40 percent of the time (200 of 500 per second), more instances cannot help. The remedy has to change how records are spread: a finer key, a bounded suffix for the hot merchant, or a separate topic for it, each with a price in ordering or read complexity.',
    productionImplications:
      'Alert on the **maximum** lag over partitions and on per-partition input rate, not on group totals or averages. Keep a periodic sample of the top keys by share, so that the first large merchant is noticed before it saturates a consumer. Express lag in time as well as in records: 3,240,000 records at 500 per second is about 1.8 hours of processing for this partition alone.',
    misconceptions: [
      {
        claim: 'If total consumption exceeds total production, the group will keep up.',
        correction: 'Each partition is processed by one member, so the busiest partition must be below one member\'s throughput on its own.',
      },
      {
        claim: 'High lag on one partition means that consumer is broken.',
        correction: 'Compare its consumed rate with its input rate first. A consumer running at its maximum behind an overloaded partition is healthy and simply outnumbered by its input.',
      },
    ],
    modelAnswer:
      'I read it per partition. Seven partitions take two hundred a second and keep up. Partition five takes fourteen hundred, and its consumer does five hundred, which is its limit, so it falls behind by nine hundred a second, about three million records an hour. That is key skew, a hot partition, not a stuck record, because the consumer is running flat out, and not a capacity shortage, because the other consumers are well under their limit. More instances would sit idle, and more partitions would not split one merchant. I would sample the keys of partition five to confirm the big merchant, then look at what ordering we really need: key by order, or add a bounded suffix for that merchant, or give it its own topic.',
    followUps: [
      {
        prompt: 'You confirm that one merchant produces 1,200 of the 1,400 records per second in partition 5. Name two options and what each costs.',
        difficulty: 'advanced',
        keyPoints: [
          'Key by a finer entity such as order id, if per-merchant order is not required',
          'A bounded suffix for that merchant only spreads writes but gives up or must rebuild per-merchant order',
          'A dedicated topic or consumer group isolates it at the price of another pipeline and routing',
          'Concurrency inside the consumer, serialised per key, raises the ceiling of one partition without changing the key',
        ],
      },
    ],
    prerequisites: ['Consumer groups', 'Kafka partitions and keys'],
    versions: [
      { tech: 'Apache Kafka', range: 'all versions', note: 'In a consumer group each partition is consumed by exactly one member at a time. Share groups (preview in 4.1, announced production-ready in 4.2) are a different group type and are not bound by this limit.' },
    ],
    references: [
      { title: 'Apache Kafka documentation: Design, The Consumer and Message Delivery', url: 'https://kafka.apache.org/42/design/design/', kind: 'official' },
    ],
    hints: ['Compare RECORDS-IN with CONSUMED for each partition.', 'Which cause would show a consumed rate of zero?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-08', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'claims', 'references', 'versions'], fingerprint: '9177b8c1bad3c69c', limitations: 'All numbers recomputed by hand; claims checked against the Kafka 4.2 design and operations pages and release announcements. No human expert review; no real cluster output compared.' },
  },
])
