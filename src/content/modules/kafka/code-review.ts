import { code, defineQuestions } from '@/content/define'

export default [
  ...defineQuestions('kafka', 'consumers', [
  {
    id: 'kafka-consumers-040',
    tags: ['code-review', 'offset-commit', 'idempotent-consumer', 'wakeup', 'thread-safety'],
    difficulty: 'expert',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'Review: ledger credit consumer',
    prompt:
      'A pull request adds a consumer that credits merchant balances from `payments.captured` events (Java 21, Apache Kafka clients 4.x, classic consumer group protocol, `enable.auto.commit=false`, a `Deserializer` for `PaymentCaptured` already configured). Delivery is at least once and a rebalance or restart can redeliver events. `PaymentCaptured` has `eventId()`, `merchantId()` and `amount()`. `LedgerService.credit` adds the amount to the merchant balance and does not check for duplicates. Deployments send `SIGTERM` to the process.\n\nSelect every line that contains a defect that must be fixed before merge.',
    snippet: {
      language: 'java',
      code: code`
        public class LedgerCreditConsumer implements Runnable {

            private final KafkaConsumer<String, PaymentCaptured> consumer;
            private final LedgerService ledger;

            public LedgerCreditConsumer(KafkaConsumer<String, PaymentCaptured> consumer, LedgerService ledger) {
                this.consumer = consumer;
                this.ledger = ledger;
                Runtime.getRuntime().addShutdownHook(new Thread(consumer::close));
            }

            @Override
            public void run() {
                consumer.subscribe(List.of("payments.captured"));
                while (true) {
                    ConsumerRecords<String, PaymentCaptured> records = consumer.poll(Duration.ofMillis(500));
                    for (ConsumerRecord<String, PaymentCaptured> record : records) {
                        PaymentCaptured event = record.value();
                        ledger.credit(event.merchantId(), event.amount());
                        TopicPartition partition = new TopicPartition(record.topic(), record.partition());
                        consumer.commitSync(Map.of(partition, new OffsetAndMetadata(record.offset())));
                    }
                }
            }
        }
      `,
    },
    answer: [9, 19, 21],
    lineNotes: {
      '14': 'Subscribing by topic name with group management is the normal setup and enables rebalancing across instances.',
      '15': 'An endless poll loop is the standard consumer structure. It becomes correct only when it can be interrupted with `wakeup()`, which is the point of the shutdown-hook defect.',
      '16': 'A short poll timeout in a loop is correct. `poll` also keeps the consumer in the group, so processing between polls must stay under `max.poll.interval.ms`.',
      '20': 'Building the `TopicPartition` from the record is correct for a per-record commit.',
    },
    explanation:
      'There are three defects.\n\n**1. `close()` called from another thread (line 9).** `KafkaConsumer` is not thread-safe; the only method that may be called from another thread is `wakeup()`. The shutdown hook runs on its own thread while the main thread is inside `poll`, which can raise `ConcurrentModificationException`, skip the final commit and leave the member in the group until its session times out, which delays a rebalance. Fix: the hook calls `consumer.wakeup()` and the consumer thread catches `WakeupException`, then closes the consumer in a `finally` block and the hook joins that thread.\n\n**2. Non-idempotent processing under at-least-once delivery (line 19).** After a crash between `credit` and the commit, or a rebalance, the same event is delivered again and the merchant is credited twice. Duplicates are a normal part of the delivery contract, not an edge case. Fix: record `event.eventId()` in the same database transaction as the credit, with a unique constraint, and skip events already seen; or make the credit an upsert keyed by event id.\n\n**3. Off-by-one in the committed offset (line 21).** The committed offset is the position of the next record to read, so after processing `record` the commit must be `record.offset() + 1`. Committing `record.offset()` means that after a restart the last processed event is read again, so every restart or rebalance produces a duplicate credit on top of the first defect. Fix: `new OffsetAndMetadata(record.offset() + 1)`, or `commitSync()` after the batch.\n\nCorrected code:\n\n```java\nRuntime.getRuntime().addShutdownHook(new Thread(consumer::wakeup));\n\ntry {\n    while (true) {\n        for (ConsumerRecord<String, PaymentCaptured> record : consumer.poll(Duration.ofMillis(500))) {\n            PaymentCaptured event = record.value();\n            ledger.creditOnce(event.eventId(), event.merchantId(), event.amount());\n            consumer.commitSync(Map.of(\n                new TopicPartition(record.topic(), record.partition()),\n                new OffsetAndMetadata(record.offset() + 1)));\n        }\n    }\n} catch (WakeupException e) {\n    // shutting down\n} finally {\n    consumer.close();\n}\n```',
    productionImplications:
      'Double credits are a financial incident, and they appear only around restarts and rebalances, which makes them hard to reproduce. Test consumers by killing them between the side effect and the commit. Idempotency has to be in the data store, because the commit and the side effect cannot be made atomic across two systems. For graceful shutdown, `wakeup()` plus a join in the hook gives a clean `close()`, which commits and leaves the group promptly instead of waiting for a session timeout.',
    misconceptions: [
      {
        claim: 'Committing the record\'s own offset marks it as processed.',
        correction:
          'The committed offset is the next offset to consume. Commit `offset + 1`, otherwise the last record is delivered again after a restart.',
      },
      {
        claim: 'With manual commits after processing, duplicates cannot happen.',
        correction:
          'Manual commits give at-least-once delivery: a crash after the side effect and before the commit, or a rebalance, redelivers records. Only idempotent processing or a transactional sink removes the effect of duplicates.',
      },
    ],
    modelAnswer:
      'Three defects. The shutdown hook calls `close()` from another thread, but `KafkaConsumer` is not thread-safe and only `wakeup()` is allowed from outside; I would call `wakeup()`, catch `WakeupException` in the loop and close in a `finally`. The `credit` call is not idempotent, and at-least-once delivery means redelivery after a crash or rebalance will double-credit; I would store the event id with a unique constraint in the same transaction as the credit. And the commit uses `record.offset()` instead of `record.offset() + 1`, so the last processed event is redelivered after every restart.',
    followUps: [
      {
        prompt: 'You deduplicate by `eventId` in the ledger database. Why can you still not claim exactly-once, and what does Kafka transactions add or not add here?',
        difficulty: 'expert',
        keyPoints: [
          'Kafka transactions make consume, process and produce atomic only when the output is another Kafka topic',
          'A write to an external database is outside the Kafka transaction, so the dedupe table (or an outbox) is what makes the effect idempotent',
          'Effectively-once is at-least-once delivery plus idempotent processing',
        ],
      },
    ],
    prerequisites: ['Consumer offsets and commits', 'At-least-once delivery', 'KafkaConsumer thread safety'],
    versions: [{ tech: 'Apache Kafka', range: '3.x to 4.x', note: 'KafkaConsumer is not thread-safe in all versions; `wakeup()` is the supported cross-thread call' }],
    references: [
      {
        title: 'Apache Kafka Javadoc: KafkaConsumer (thread safety, offsets, wakeup)',
        url: 'https://kafka.apache.org/41/javadoc/org/apache/kafka/clients/consumer/KafkaConsumer.html',
        kind: 'official',
      },
      {
        title: 'Apache Kafka documentation: Message Delivery Semantics',
        url: 'https://kafka.apache.org/41/documentation/#semantics',
        kind: 'official',
      },
    ],
    estimatedSeconds: 300,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
]),
]
