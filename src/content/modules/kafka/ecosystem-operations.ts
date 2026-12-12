import { code, defineQuestions } from '@/content/define'

export default defineQuestions('kafka', 'ecosystem-operations', [
  {
    id: 'kafka-operations-001',
    tags: ['schema-registry', 'avro', 'schema-evolution', 'backward-compatibility'],
    difficulty: 'advanced',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Avro changes that pass a BACKWARD compatibility check',
    prompt:
      'The subject `orders-value` in Schema Registry holds the Avro schema below as its latest version and uses the compatibility mode **BACKWARD**. Each option is a proposed next version that differs from it in exactly one way.\n\nWhich proposals will the registry **accept**? Select all that apply.',
    exhibits: [
      {
        id: 'schema-v1',
        kind: 'code',
        language: 'json',
        title: 'orders-value, latest version',
        code: code`
          {
            "type": "record",
            "name": "OrderPlaced",
            "namespace": "shop.orders",
            "fields": [
              {"name": "orderId",     "type": "string"},
              {"name": "customerId",  "type": "string"},
              {"name": "amountCents", "type": "int"},
              {"name": "couponCode",  "type": ["null", "string"], "default": null}
            ]
          }
        `,
      },
    ],
    options: [
      {
        id: 'add-with-default',
        text: 'Add `{"name": "currency", "type": "string", "default": "EUR"}`',
        rationale:
          'Accepted. A consumer on the new schema reading an old record finds no `currency` and fills in the default.',
      },
      {
        id: 'add-without-default',
        text: 'Add `{"name": "channel", "type": "string"}`',
        rationale:
          'Rejected. A consumer on the new schema cannot read old records: they contain no `channel` and the schema gives no default to use.',
      },
      {
        id: 'remove-field',
        text: 'Remove the field `customerId`',
        rationale:
          'Accepted. A consumer on the new schema reading an old record simply ignores the extra `customerId`. (Old consumers could not read new records, but BACKWARD does not check that direction.)',
      },
      {
        id: 'widen-type',
        text: 'Change the type of `amountCents` from `int` to `long`',
        rationale:
          'Accepted. Avro schema resolution promotes a written `int` to a reader `long`, so new consumers read old records correctly.',
      },
      {
        id: 'rename',
        text: 'Rename `customerId` to `buyerId`, without an alias',
        rationale:
          'Rejected. Avro matches fields by name, so this is a removal of `customerId` plus the addition of `buyerId` with no default. The addition fails for the same reason as any new field without a default.',
      },
      {
        id: 'tighten-nullable',
        text: 'Replace `couponCode` with `{"name": "couponCode", "type": "string"}`',
        rationale:
          'Rejected. Old records may contain the `null` branch of the union, which a reader expecting a plain `string` cannot resolve.',
      },
    ],
    answer: ['add-with-default', 'remove-field', 'widen-type'],
    explanation:
      'BACKWARD asks one question: **can a consumer using the new schema read data written with the previous schema?** In Avro terms the new schema is the reader schema, the old one is the writer schema, and Avro schema resolution decides.\n\n- A field present in the reader and missing in the writer needs a **default**. So adding a field is allowed only with a default.\n- A field present in the writer and missing in the reader is **ignored**. So removing a field is allowed, with or without a default.\n- A written `int` can be promoted to a reader `long` (also to `float` or `double`). The reverse narrowing is not allowed.\n- A reader that does not accept `null` cannot read a writer union that may contain `null`.\n- Fields are matched by name. A rename without an alias is a removal plus an addition.\n\nBACKWARD is the registry default, and it implies an upgrade order: **consumers first**, then producers, because only new-reads-old was verified. FORWARD checks the opposite direction (old consumers read new data: add fields freely, delete only fields with defaults, upgrade producers first). FULL requires both, which leaves adding and removing fields that have defaults. Without the `_TRANSITIVE` suffix the check is made against the latest version only.',
    productionImplications:
      'The mode is a statement about deployment order, so pick it for how your teams release. With many independent consumers you usually cannot make them all upgrade first, and FULL (or FORWARD) is the safer contract for event topics, while BACKWARD suits topics that are replayed from the beginning by new code. Note what BACKWARD lets through: removing a required field passes the check and breaks every consumer still on the old schema as soon as the producer deploys. Give new fields defaults as a habit, never reuse a field name with a different meaning, run the compatibility check in CI against the registry, and disable automatic schema registration by producers in production.',
    misconceptions: [
      {
        claim: 'BACKWARD compatible means old consumers keep working with new data.',
        correction: 'It is the reverse: new consumers can read old data. Old consumers reading new data is FORWARD compatibility.',
      },
      {
        claim: 'Removing a field is always a breaking change.',
        correction: 'For readers on the new schema it is harmless, so BACKWARD allows it. It breaks old readers only if the field had no default in their schema.',
      },
      {
        claim: 'Adding an optional (nullable) field is enough for compatibility.',
        correction: 'A union with `null` is not a default. The field needs `"default": null` (with `null` first in the union) to be readable from old data.',
      },
    ],
    modelAnswer:
      'Backward means a consumer on the new schema can read data written with the old one, so I treat the new schema as the reader. Adding a field with a default is fine, the reader fills it in. Adding one without a default fails, because old records have nothing for it. Removing a field passes, the reader ignores what it does not know. Widening int to long passes because Avro promotes it. A rename without an alias is a removal plus an add without default, so it fails, and making the nullable coupon a plain string fails because old records can hold null. The catch with backward is the direction: it only protects new consumers, so consumers have to upgrade before producers. For a topic with many consuming teams I would rather use full compatibility.',
    followUps: [
      {
        prompt: 'Under BACKWARD the removal of `customerId` was accepted. Walk through what happens in production if the producer deploys that schema first.',
        difficulty: 'advanced',
        keyPoints: [
          'Consumers still on the old schema use it as reader schema, where customerId is required without a default',
          'Resolving new records against it fails with a deserialization error on every new record',
          'For those consumers each such record is a poison message: blocked partition or dead-letter flood',
          'Avoid by upgrading consumers first, or by using FULL so that only fields with defaults can be removed',
        ],
      },
      {
        prompt: 'You must make a change that no compatibility mode allows, such as changing the meaning and type of a field. How do you roll it out?',
        difficulty: 'expert',
        keyPoints: [
          'Treat it as a new contract: a new topic (or a new subject and event type) rather than a new version',
          'Run both in parallel: dual-publish or a translating bridge, migrate consumers, then retire the old one',
          'Alternatively expand and contract inside the schema: add the new field with a default, migrate readers, stop writing and later remove the old one',
          'Do not switch the subject to NONE temporarily; replay of old data would then fail for new consumers',
        ],
      },
    ],
    prerequisites: ['Avro reader and writer schemas', 'Schema Registry subjects and versions'],
    versions: [
      { tech: 'Confluent Schema Registry', range: 'current', note: 'BACKWARD is the default compatibility mode; checks are against the latest version unless a TRANSITIVE mode is used.' },
      { tech: 'Apache Avro', range: '1.8+', note: 'Schema resolution rules used here are stable across versions.' },
    ],
    references: [
      { title: 'Confluent documentation: Schema Evolution and Compatibility', url: 'https://docs.confluent.io/platform/current/schema-registry/fundamentals/schema-evolution.html', kind: 'official' },
      { title: 'Apache Avro specification: Schema Resolution', url: 'https://avro.apache.org/docs/1.11.1/specification/', kind: 'spec' },
    ],
    hints: ['Decide which schema plays the reader and which the writer under BACKWARD.', 'What does a reader do with a field it expects but the data does not contain?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'kafka-operations-002',
    tags: ['hot-partition', 'key-skew', 'partition-count', 'ordering', 'repartitioning', 'event-replay'],
    difficulty: 'expert',
    format: 'open-ended',
    interaction: 'open',
    title: 'One merchant, one overloaded partition',
    prompt:
      'Topic `order-events` has 12 partitions and is keyed by `merchantId`, "so that each merchant\'s events are processed in order". One marketplace merchant now produces about 40% of all events. Partition 7 takes most of the write load of its leader broker, and the consumer that owns partition 7 is hours behind while the other eleven are idle half the time.\n\nA teammate proposes: *"Just increase the topic to 48 partitions."*\n\nEvaluate that proposal. Then say what you would do instead and how you would roll it out.',
    rubric: [
      { id: 'same-key-same-partition', text: 'Explains that all records with one key go to one partition, so more partitions cannot spread a single hot key', weight: 3, level: 'must' },
      { id: 'mapping-changes', text: 'Explains that changing the partition count changes the key-to-partition mapping for existing keys, which breaks per-key ordering across the change and any state tied to partitions', weight: 3, level: 'must' },
      { id: 'question-ordering', text: 'Challenges the ordering requirement: order is usually needed per order, not per merchant, and proposes a finer key such as orderId', weight: 3, level: 'must' },
      { id: 'confirm-skew', text: 'Confirms the diagnosis with data: per-partition bytes-in and lag, a sample of key distribution, consumer processing rate', weight: 1, level: 'senior' },
      { id: 'alternatives', text: 'Offers options if merchant-level order is truly required: sub-keying the hot merchant into a bounded number of buckets, a dedicated topic for it, or concurrency inside the consumer that preserves order per order', weight: 2, level: 'senior' },
      { id: 'rollout', text: 'Rolls out through a new topic or an explicit cutover point, with old data drained before consumers switch, instead of an in-place change under load', weight: 2, level: 'senior' },
      { id: 'irreversible', text: 'Notes that partitions cannot be reduced afterwards and that the topic may be compacted or co-partitioned with others', weight: 1, level: 'senior' },
      { id: 'downstream', text: 'Identifies downstream impact: consumers and stream jobs that assume the merchant key or co-partitioning, per-merchant aggregations, contracts with other teams', weight: 2, level: 'staff' },
      { id: 'future-proof', text: 'Plans for the next hot key: monitoring of key share and per-partition lag, headroom, and a stated ordering scope in the topic contract', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Accepts the partition increase as the fix for the hot merchant',
      'Believes existing records are redistributed when partitions are added',
      'Switches to random or round-robin partitioning without discussing ordering',
      'Adds consumers to the group to help with partition 7',
      'Proposes reducing the partition count later if it does not work',
    ],
    explanation:
      '**Why 48 partitions does not fix it.** The default partitioner computes a hash of the key modulo the number of partitions. Every event of the large merchant has the same key, so they all land in one partition whether there are 12 or 48. The other merchants would be spread more thinly; the hot partition would stay as hot, and its single owner in the consumer group would be as far behind.\n\n**Why it also causes harm.** Changing the count changes `hash(key) mod N` for most keys. Events already written stay where they are; new events for the same merchant go to a different partition. Until the old partition is drained, two consumers hold events of the same merchant and the per-key order the topic was designed for is gone. Anything that relies on "same key, same partition" is affected too: compacted topics, Kafka Streams state and joins that need co-partitioned topics. And the change cannot be undone, because partitions cannot be removed.\n\n**The real question is the ordering scope.** Per-merchant order is rarely a business requirement. What usually must be ordered is the lifecycle of *one order*. Keying by `orderId` keeps that guarantee and spreads the large merchant over all partitions, because it has many orders.\n\nIf some consumer truly needs merchant-level order, the options are narrower: split only the hot merchant into a fixed number of sub-keys (for example `merchantId` plus a bucket of the order id), give it a dedicated topic sized for it, or keep the key and make the consumer faster with concurrent processing that is serialised per order.\n\n**Rollout.** Create a new topic with the new key (and a partition count chosen for the next few years). Switch producers at a defined point, let consumers finish the old topic to its end, then move them to the new one, so no order is processed out of sequence across the boundary. Keep handlers idempotent during the switch and keep the old topic until its retention expires.',
    productionImplications:
      'Key choice is a capacity decision as much as a correctness one: the largest key sets the load of the hottest partition, and one consumer thread must keep up with it. Monitor the distribution, not the average: per-partition bytes-in and lag, and the share of traffic of the top keys. Write the ordering scope into the topic contract ("ordered per order id") so that the key can be reasoned about later. Over-provision partitions moderately at creation, since increasing them later is disruptive for keyed topics and reducing them is impossible. A single very large customer is a recurring pattern in multi-tenant systems and usually deserves an explicit isolation mechanism rather than a larger shared topic.',
    misconceptions: [
      {
        claim: 'More partitions spread the load of a hot key.',
        correction: 'A key maps to exactly one partition. More partitions spread the *other* keys.',
      },
      {
        claim: 'Kafka rebalances existing data when partitions are added.',
        correction: 'Existing records never move. Only new records use the new mapping, which is why per-key order breaks across the change.',
      },
      {
        claim: 'Ordering per merchant is what the business needs.',
        correction: 'Usually the invariant is about one entity instance, such as one order. Choosing the smallest ordering scope that is really required is what makes parallelism possible.',
      },
    ],
    modelAnswer:
      'I would push back on the forty-eight partitions. The partition is chosen by hashing the key, so every event of that merchant goes to one partition whatever the count is. We would spread the small merchants more thinly and partition seven, wherever it ends up, would be just as hot. And it does damage: the key-to-partition mapping changes, existing records do not move, so for a while a merchant\'s events sit in two partitions and the ordering we wanted is broken, plus we can never go back down.\n\nThe first thing I would ask is who needs order per merchant. In my experience what has to be ordered is one order\'s lifecycle. If that is true here, we key by order id: same guarantee where it matters, and the big merchant spreads across all partitions because it has many orders. I would confirm the skew with per-partition metrics and a key sample first.\n\nI would not change the existing topic in place. I would create a new topic with the new key, switch producers at a defined point, have consumers drain the old topic to the end and then move, and keep handlers idempotent through the cutover. If some consumer really needs merchant-level order, I would isolate that merchant with sub-keys or its own topic instead. Afterwards I would add monitoring on key share and per-partition lag, because there will be a next large merchant.',
    followUps: [
      {
        prompt: 'You move to a new topic keyed by `orderId`. How do you cut over so that no order has its events processed out of sequence?',
        difficulty: 'advanced',
        keyPoints: [
          'Producers switch at one point: after it, nothing is written to the old topic',
          'Each consumer group finishes the old topic to its end offset before starting on the new topic',
          'Or dual-write for a period and deduplicate by event id, switching consumers after lag on both is zero',
          'Carry a per-order version so that a late or duplicated event can be detected and ignored',
        ],
        modelAnswer:
          'The risk is an order with early events in the old topic and later ones in the new topic, processed by different consumers at the same time. So I make the boundary explicit. Producers switch behind a flag at a single moment and stop writing to the old topic. Consumers stay on the old topic until they reach its final end offset, with lag zero, and only then subscribe to the new one. Since the hot partition is hours behind, that drain is the long part, and I would speed it up temporarily if needed. I also carry a version per order in the events and make the handlers idempotent, so if something does arrive twice or late it is detected instead of applied.',
      },
      {
        prompt: 'After the migration a consumer team must rebuild its read model by replaying the last 30 days of the topic. What has to be true for that to be safe, and how would you run it?',
        difficulty: 'expert',
        keyPoints: [
          'Retention must cover the period, and old events must still be readable with current schemas',
          'Handlers must be idempotent and must not repeat external side effects such as emails or payments during replay',
          'Rebuild into a new table or index and swap, rather than mutating the live model while it serves traffic',
          'Use a separate consumer group or reset offsets with the group stopped; throttle so the replay does not starve live consumption',
          'Order is only guaranteed within a partition, so the model must not depend on cross-partition order',
        ],
        modelAnswer:
          'First the preconditions: the topic retains at least thirty days, and thirty-day-old events still deserialize, which is where schema compatibility pays off. Then the handler: a replay delivers everything again, so the projection must be idempotent and anything with an external effect, notifications for example, has to be switched off or guarded for the replay. I would not replay into the live model. I would start a new consumer group that builds a fresh copy of the read model from the chosen timestamp, let it catch up to the present, compare it with the old one, and then swap. If I had to reuse the group, I would stop it and reset its offsets by timestamp with the consumer groups tool. I would rate-limit the replay so brokers and the database are not saturated, and remember that order holds per partition only, so the model cannot assume a global order.',
      },
    ],
    prerequisites: ['Partitioning by key', 'Consumer groups', 'Per-partition ordering'],
    versions: [{ tech: 'Apache Kafka', range: 'all versions', note: 'Partitions can be added to a topic but never removed; existing records are not moved.' }],
    references: [
      { title: 'Apache Kafka documentation: Basic Kafka Operations (modifying topics)', url: 'https://kafka.apache.org/documentation/#basic_ops', kind: 'official' },
      { title: 'Apache Kafka documentation: Design, The Producer (load balancing and keyed partitioning)', url: 'https://kafka.apache.org/documentation/#theproducer', kind: 'official' },
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 6, Partitioning: skewed workloads and relieving hot spots' },
    ],
    estimatedSeconds: 540,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'kafka-operations-003',
    tags: ['log-compaction', 'tombstones', 'delete-retention', 'data-erasure'],
    difficulty: 'advanced',
    format: 'single-choice',
    interaction: 'single',
    title: 'A compacted topic and a consumer that was away',
    prompt:
      'Topic `customer-profile` uses `cleanup.policy=compact` with the default `delete.retention.ms` of 24 hours. The key is the customer id. The value is the current profile, or `null` (a tombstone) when a customer exercises the right to erasure.\n\nThe service `support-search` keeps a search index in sync: it upserts on a value and deletes on a tombstone. Because of a deployment freeze it was stopped for **four days** and then resumed from its committed offsets.\n\nWhich outcome must the team expect?',
    options: [
      {
        id: 'missed-tombstones',
        text: 'Profiles erased during the outage can stay in the search index indefinitely, because their tombstones may already have been removed from the log.',
        rationale:
          'Correct. A tombstone is kept for `delete.retention.ms` after compaction has processed it and is then removed. A consumer that lags by more than that can find neither the old value nor the tombstone, so it never learns that the key was deleted.',
      },
      {
        id: 'offset-out-of-range',
        text: 'The consumer fails with an offset-out-of-range error, because the records at its committed offsets were compacted away.',
        rationale:
          'Compaction never invalidates offsets. A fetch at an offset whose record was removed returns the next record that still exists. Out-of-range errors come from time or size based deletion of whole segments, which this topic does not use.',
      },
      {
        id: 'nothing-missed',
        text: 'Nothing is missed: compaction keeps at least the latest record of every key, and for an erased customer the latest record is the tombstone.',
        rationale:
          'That holds for values, not for tombstones. If tombstones were kept for ever, deleted keys would never free their space, so they are retained only for a limited time.',
      },
      {
        id: 'every-update',
        text: 'The consumer receives every update made during the four days in order, because compaction only touches records older than `delete.retention.ms`.',
        rationale:
          '`delete.retention.ms` governs tombstones only. Ordinary records in closed segments can be compacted as soon as the cleaner runs, so intermediate updates of a key may be gone; the consumer sees at least the latest value of each surviving key.',
      },
    ],
    answer: 'missed-tombstones',
    explanation:
      'Log compaction keeps, for each key, at least the most recent record, and removes older records of that key from closed segments. Offsets never change and order is preserved; the log just gets holes.\n\nA **tombstone** (a record with a null value) is the way to delete a key. Compaction first removes the older values of the key and keeps the tombstone, so that consumers can see the deletion. After `delete.retention.ms` the tombstone itself is removed, otherwise deleted keys would occupy the log for ever.\n\nThe documented consequence: a consumer sees every delete marker only if it reaches the head of the log within `delete.retention.ms`. `support-search` lagged by four days against a 24-hour window. For a customer erased on day one, both the profile and the tombstone can be gone when it resumes. It reads on from its committed offset, sees nothing for that key and keeps the indexed profile.\n\nA consumer that starts **from the beginning** is not affected in the same way: it never sees the erased profile either, so its state is correct. The problem is specific to a consumer that already holds state and then lags too long.\n\nThe remedies are to rebuild the index from offset zero after any outage longer than the window, or to raise `delete.retention.ms` above the longest outage you intend to tolerate.',
    productionImplications:
      'For compacted topics, consumer lag has a hard deadline that is unrelated to data volume: alert when lag *in time* approaches `delete.retention.ms`, and make "rebuild from scratch" a routine, tested operation for every materialised view. When tombstones implement legal erasure, a consumer that misses one keeps personal data it believes to be current, so tie the retention window to your recovery procedures rather than leaving the default. Remember also that compaction is not immediate: the active segment is never compacted and the cleaner waits for a dirty ratio, so an erased value can physically remain in the log for some time after the tombstone was written.',
    misconceptions: [
      {
        claim: 'A compacted topic always contains the final record for every key that ever existed.',
        correction: 'It contains the latest value of every key that still exists. Tombstones of deleted keys are removed after `delete.retention.ms`.',
      },
      {
        claim: 'Compaction can invalidate the offsets a consumer has committed.',
        correction: 'Offsets are permanent. Reading from an offset whose record was compacted away continues with the next available record.',
      },
      {
        claim: 'Writing a tombstone removes the data immediately.',
        correction: 'It marks the key for removal. Older values disappear when the cleaner next compacts the segments that hold them, and the active segment is not compacted at all.',
      },
    ],
    modelAnswer:
      'The risk is missed deletes. In a compacted topic a tombstone is only kept for delete retention, twenty-four hours here, after the cleaner has processed it; then it is dropped so that deleted keys do not live for ever. A consumer that was away for four days and resumes from its offset may find neither the old profile nor the tombstone for a customer erased on day one, so it never deletes that profile from the index. Offsets stay valid, so there is no error to warn us. A consumer starting from the beginning would be fine, because it never sees the erased profile at all. So after an outage longer than the window I rebuild the index from offset zero, and I would alert on lag in time against delete retention, or raise the retention to cover the outages we accept.',
    followUps: [
      {
        prompt: 'A customer was erased an hour ago, yet a consumer reading the topic from the beginning still receives the old profile. Why, and what controls how long that lasts?',
        difficulty: 'advanced',
        keyPoints: [
          'Compaction is asynchronous; the old value stays until the cleaner compacts its segment',
          'The active segment is never compacted, so segment roll settings (segment.ms, segment.bytes) matter',
          'min.cleanable.dirty.ratio and max.compaction.lag.ms decide when the cleaner runs; the latter gives an upper bound',
          'The consumer does also receive the tombstone afterwards, so its final state is correct',
        ],
      },
      {
        prompt: 'How do tombstones interact with a CDC pipeline, for example Debezium feeding a compacted topic?',
        difficulty: 'expert',
        keyPoints: [
          'On a row delete Debezium emits a delete event and, by default, a following tombstone with the same key so compaction can drop the key',
          'Consumers must handle a null value without failing; some deserializers and sinks need explicit configuration for it',
          'The key must be the primary key of the row for compaction to be meaningful',
          'The same delete.retention.ms deadline applies to every downstream consumer that maintains state',
        ],
      },
    ],
    prerequisites: ['Retention policies', 'Consumer offsets', 'Keys and compaction basics'],
    versions: [
      { tech: 'Apache Kafka', range: '0.9+', note: 'Log compaction with tombstones and delete.retention.ms (default 24 hours).' },
      { tech: 'Apache Kafka', range: '3.1+', note: 'Tombstone removal time is tracked from when the cleaner first processes the tombstone, making the retention window more predictable.' },
    ],
    references: [
      { title: 'Apache Kafka documentation: Design, Log Compaction', url: 'https://kafka.apache.org/documentation/#compaction', kind: 'official' },
      { title: 'Apache Kafka documentation: Topic configs (delete.retention.ms, min.cleanable.dirty.ratio)', url: 'https://kafka.apache.org/documentation/#topicconfigs', kind: 'official' },
    ],
    hints: ['What would happen to disk usage if delete markers were kept for ever?', 'Compare the length of the outage with the one duration mentioned in the configuration.'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'kafka-operations-004',
    tags: ['retention', 'log-segments', 'segment-ms', 'cleanup-policy'],
    difficulty: 'foundational',
    format: 'true-false',
    interaction: 'boolean',
    title: 'How old the oldest record in a 7-day topic can be',
    prompt:
      'A low-volume audit topic receives a few hundred small records per day. It uses `cleanup.policy=delete`, `retention.ms=604800000` (7 days), and the default segment settings (`segment.bytes` of 1 GiB, `segment.ms` of 7 days). Producers use the default `CreateTime` timestamps.\n\nTrue or false: a consumer that reads this topic from the beginning never receives a record older than 7 days.',
    answer: false,
    explanation:
      'False. Retention is enforced **per log segment**, not per record. A partition log is a sequence of segment files, and the broker deletes a whole segment once the newest timestamp in it is older than `retention.ms`. The **active** segment, the one being written to, is never deleted.\n\nA segment is closed (rolled) when it reaches `segment.bytes` or when it is `segment.ms` old. This topic writes far less than 1 GiB a week, so each segment is rolled by time and holds about 7 days of records. Its oldest record is therefore up to 7 days old when the segment closes, and the segment only becomes deletable once its *newest* record is 7 days old, another 7 days later. Just before deletion the segment still serves records almost 14 days old, plus up to `log.retention.check.interval.ms` (5 minutes by default) until the cleanup thread notices.\n\nRetention is a lower bound on how long data stays readable, not an upper bound.',
    productionImplications:
      'Do not use `retention.ms` as a precise data-deletion control, for example for privacy obligations, without also lowering `segment.ms` so segments roll often enough; the effective maximum age is roughly `retention.ms + segment.ms`. Very small `segment.ms` values create many small files and more open file handles, so pick a value that matches the precision you need. Consumers that rely on data being gone (or present) after a certain age should not assume exact retention either. For deleting individual keys, compaction with tombstones is the tool, and it has its own timing rules.',
    misconceptions: [
      {
        claim: 'Kafka deletes each record as soon as it is older than `retention.ms`.',
        correction: 'Kafka deletes whole closed segments once their newest record is past retention. Records can live up to about `retention.ms + segment.ms`.',
      },
      {
        claim: 'Lowering `retention.ms` frees disk space immediately.',
        correction: 'Only closed segments whose newest record is past the new limit are removed. The active segment stays until it rolls.',
      },
    ],
    modelAnswer:
      'False. Kafka deletes whole segments, and only closed ones, once the newest record in the segment is past retention. On a quiet topic a segment is only rolled after segment.ms, seven days, so it holds a week of data, and then it lives another week until its newest record expires. Just before it goes, the oldest records in it are nearly fourteen days old. If I need a tighter bound I lower segment.ms as well.',
    followUps: [
      {
        prompt: 'A legal requirement says audit records must not be readable after 10 days. How would you configure the topic, and what else would you check?',
        difficulty: 'intermediate',
        keyPoints: [
          'Choose retention.ms plus segment.ms below 10 days with margin, for example 7 days and 1 day',
          'Account for log.retention.check.interval.ms and for tiered or remote storage if used',
          'Check copies outside the topic: mirrored clusters, sink connectors, consumer-side stores and backups',
          'Make sure producer timestamps are sane; retention by time uses record timestamps',
        ],
      },
    ],
    prerequisites: ['Partitions as logs'],
    versions: [
      { tech: 'Apache Kafka', range: '0.10.1+', note: 'Time-based retention and rolling use record timestamps.' },
    ],
    references: [
      { title: 'Apache Kafka 4.0 documentation: Topic configs (retention.ms, segment.ms, segment.bytes)', url: 'https://kafka.apache.org/40/configuration/topic-level-configs/', kind: 'official' },
      { title: 'Kafka: The Definitive Guide, 2nd edition (Shapira, Palino, Sivaram, Petty)', kind: 'book', locator: 'Chapter 6, Kafka Internals: Physical Storage (Segments)' },
    ],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'kafka-operations-005',
    rev: 2,
    tags: ['transactional-outbox', 'debezium', 'cdc', 'kafka-connect'],
    difficulty: 'intermediate',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'The path of an event through a CDC-based outbox',
    prompt:
      'An order service uses the transactional outbox pattern. A Debezium PostgreSQL source connector running on Kafka Connect reads the `outbox` table, and the Debezium outbox event router transformation turns each row into a Kafka record. A downstream consumer deduplicates by event id.\n\nPut the steps the pipeline takes for one new order in order.',
    items: [
      { id: 'write', text: 'In one database transaction, the service inserts the order row and an outbox row containing the event id, aggregate id, event type and payload.' },
      { id: 'commit', text: 'PostgreSQL commits the transaction; the inserts are durable in the write-ahead log.' },
      { id: 'decode', text: 'The connector receives the committed outbox insert through logical decoding from its replication slot.' },
      { id: 'route', text: 'The outbox event router builds a record for the topic of the aggregate type, keyed by the aggregate id, with the event id in a header.' },
      { id: 'produce', text: 'The Connect worker\'s producer writes the record and the brokers acknowledge it.' },
      { id: 'offset', text: 'Connect commits the source offset (the log sequence number), and the connector confirms it to the replication slot so PostgreSQL can recycle the WAL.' },
    ],
    order: ['write', 'commit', 'decode', 'route', 'produce', 'offset'],
    explanation:
      'The outbox pattern avoids the dual write of "update the database and publish to Kafka", either of which can fail alone:\n\n1. The business change and the event are written in **one local transaction**, so both exist or neither does.\n2. Only committed changes leave the database: logical decoding emits a transaction\'s changes at commit time, in commit order.\n3. Debezium reads them from the replication slot.\n4. The event router transformation turns the outbox row into a domain event: the topic comes from the aggregate type, the key from the aggregate id (preserving per-aggregate order) and the payload from the row.\n5. The Connect worker produces the record.\n6. Only after records are acknowledged does Connect commit the source offset, and the connector confirms that LSN to the slot. Until then PostgreSQL keeps the WAL.\n\nThe consumer is not part of this sequence: it can read the record as soon as the brokers acknowledge it, before or after Connect commits its offset.\n\nBecause step 6 follows step 5, a crash between them makes the connector re-read and re-publish from the last committed offset. The pipeline is therefore at-least-once by default, which is why the consumer deduplicates by event id. Kafka Connect can provide exactly-once delivery for source connectors that support it (KIP-618), but consumers usually stay idempotent anyway.',
    productionImplications:
      'Watch the replication slot: if the connector stops, PostgreSQL retains WAL for the slot indefinitely and the disk can fill, so alert on slot lag in bytes and on connector task failures. Outbox rows can be deleted right after insertion (the insert is still in the WAL), or cleaned up by a scheduled job; otherwise the table grows forever. Keep the outbox key equal to the aggregate id so that events of one aggregate stay in order on one partition. During failover of the database primary, check how the slot is preserved, since a lost slot means missed or replayed events.',
    misconceptions: [
      {
        claim: 'The outbox pattern makes event publication exactly-once.',
        correction: 'It removes lost and phantom events from the dual write. Delivery to Kafka is still at-least-once by default, so consumers must be idempotent.',
      },
      {
        claim: 'Debezium sees changes as soon as a row is inserted.',
        correction: 'Logical decoding emits changes when the transaction commits. Rolled-back transactions never produce events.',
      },
    ],
    modelAnswer:
      'The service writes the order and the outbox row in one transaction, and Postgres commits it to the WAL. Debezium gets the committed insert from its replication slot, the outbox router turns it into a record on the aggregate\'s topic keyed by aggregate id, and the Connect producer writes it. Only after the broker acknowledges does Connect commit the source offset and confirm the LSN to the slot, so a crash in between means the event is published again. That is why the consumer deduplicates by event id as the last step.',
    followUps: [
      {
        prompt: 'The connector was down for six hours over a weekend. What happened in PostgreSQL meanwhile, and what happens when it restarts?',
        difficulty: 'advanced',
        keyPoints: [
          'The replication slot kept all WAL since the last confirmed LSN, so disk usage grew',
          'On restart the connector resumes from its committed offset and publishes six hours of events in commit order',
          'Consumers see a burst of old events; lag alerts fire and downstream rate limits matter',
          'If the slot had been dropped or invalidated (for example by max_slot_wal_keep_size), events would be lost and a new snapshot or reconciliation is needed',
        ],
      },
    ],
    prerequisites: ['Dual-write problem', 'Change data capture'],
    versions: [
      { tech: 'Apache Kafka Connect', range: '3.3+', note: 'Exactly-once support for source connectors (KIP-618), when the connector supports it.' },
      { tech: 'PostgreSQL', range: '13+', note: 'max_slot_wal_keep_size can invalidate a slot that retains too much WAL.' },
    ],
    references: [
      { title: 'Debezium documentation: Outbox Event Router', url: 'https://debezium.io/documentation/reference/stable/transformations/outbox-event-router.html', kind: 'official' },
      { title: 'Microservices.io: Transactional outbox pattern', url: 'https://microservices.io/patterns/data/transactional-outbox.html', kind: 'article' },
      { title: 'KIP-618: Exactly-Once Support for Source Connectors', url: 'https://cwiki.apache.org/confluence/display/KAFKA/KIP-618%3A+Exactly-Once+Support+for+Source+Connectors', kind: 'spec' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'kafka-operations-006',
    tags: ['kafka-connect', 'kafka-streams', 'mirrormaker', 'schema-registry', 'tool-choice'],
    difficulty: 'intermediate',
    format: 'compare-approaches',
    interaction: 'matching',
    title: 'Choosing a Kafka ecosystem component for each need',
    prompt: 'Match each need of a retail platform to the component that fits it best. Two components are not the best fit for any of the needs.',
    left: [
      { id: 'cdc', text: 'Publish every committed change of a PostgreSQL `inventory` table to Kafka without changing the application that writes the table' },
      { id: 'sink', text: 'Load the `orders` topic continuously into a search index, with retries and offset tracking, without writing a custom consumer' },
      { id: 'windowed', text: 'Inside a Java service, compute 5-minute order totals per store and join them with a store reference topic, keeping state that survives restarts' },
      { id: 'dr', text: 'Copy topics to a cluster in another region for disaster recovery, including translated consumer group offsets' },
      { id: 'contracts', text: 'Let producers and consumers agree on payload structure and block incompatible changes to it' },
    ],
    right: [
      { id: 'debezium', text: 'A Debezium source connector on Kafka Connect' },
      { id: 'sink-connector', text: 'A sink connector on Kafka Connect' },
      { id: 'streams', text: 'Kafka Streams' },
      { id: 'mm2', text: 'MirrorMaker 2' },
      { id: 'registry', text: 'A schema registry with a compatibility mode per subject' },
      { id: 'plain-consumer', text: 'A plain consumer group with auto-commit' },
      { id: 'compaction', text: 'Log compaction on the topic' },
    ],
    pairs: { cdc: 'debezium', sink: 'sink-connector', windowed: 'streams', dr: 'mm2', contracts: 'registry' },
    explanation:
      '- **Change data capture** reads the database\'s replication log, so the writing application stays unchanged and every committed change, including deletes, is captured in commit order. Debezium connectors run on Kafka Connect.\n- **Sink connectors** move data out of Kafka with built-in offset management, retries, dead-letter queues for some error types and scaling across tasks, which a hand-written consumer would have to reimplement.\n- **Kafka Streams** is a library embedded in the application. Windowed aggregations and stream-table joins are built in, and local state stores are backed by changelog topics so state is restored after a restart or a move.\n- **MirrorMaker 2** is built on Connect and replicates topics, topic configuration and consumer group offsets (through checkpoints and offset translation) to another cluster.\n- **A schema registry** stores versioned schemas per subject and rejects a new schema that breaks the configured compatibility mode; serializers register or look up schemas and embed a schema id in each record.\n\nA plain consumer could do some of these jobs with a lot of custom code, but it is the best fit for none of them. Log compaction keeps the latest value per key; it is a retention policy, not a data-movement or processing tool.',
    productionImplications:
      'Choosing the managed component over custom code moves operational concerns into well-known places: Connect worker health and task restarts, Streams state directories and restore times, MirrorMaker 2 replication lag and offset translation, schema registry availability on the producer path. Each also has failure modes to plan for: a schema registry outage blocks producers that need to register or look up new schemas, a failed connector task stops data silently unless monitored, and MirrorMaker 2 translates offsets only for groups that it checkpoints, so failover runbooks must be tested.',
    misconceptions: [
      {
        claim: 'Kafka Streams is a separate cluster that processing jobs are submitted to.',
        correction: 'It is a library inside your application. Scaling means running more instances of the application, which share work through a consumer group.',
      },
      {
        claim: 'Mirroring topics to another cluster lets consumers resume at the same numeric offsets.',
        correction: 'Offsets differ between clusters. MirrorMaker 2 emits checkpoints that translate consumer group offsets for the target cluster.',
      },
    ],
    modelAnswer:
      'For the inventory table I would use Debezium on Connect, because CDC reads the WAL and needs no change to the writer. Loading orders into search is a sink connector, which gives me offsets and retries for free. Windowed totals joined with a reference table inside a Java service is Kafka Streams, with state stores backed by changelogs. Cross-region disaster recovery with consumer offsets is MirrorMaker 2. And agreeing on payload structure is a schema registry with a compatibility mode. Compaction is a retention policy, not one of these tools.',
    followUps: [
      {
        prompt: 'After a regional failover with MirrorMaker 2, a consumer group resumes in the target cluster. Which records may it reprocess or miss, and why?',
        difficulty: 'advanced',
        keyPoints: [
          'Replication is asynchronous, so the latest records in the source may never have reached the target',
          'Checkpoints are emitted periodically, so translated offsets lag and some records are reprocessed',
          'Consumers must be idempotent and the business must accept a recovery point objective greater than zero',
          'Test the failover, including how producers are redirected and how failback works',
        ],
      },
    ],
    prerequisites: ['Kafka topics and consumer groups', 'Change data capture'],
    versions: [
      { tech: 'Apache Kafka', range: '2.4+', note: 'MirrorMaker 2 (KIP-382); automatic group offset sync from 2.7 (KIP-545).' },
    ],
    references: [
      { title: 'Apache Kafka documentation: Kafka Connect', url: 'https://kafka.apache.org/documentation/#connect', kind: 'official' },
      { title: 'Apache Kafka documentation: Kafka Streams', url: 'https://kafka.apache.org/documentation/streams/', kind: 'official' },
      { title: 'KIP-382: MirrorMaker 2.0', url: 'https://cwiki.apache.org/confluence/display/KAFKA/KIP-382%3A+MirrorMaker+2.0', kind: 'spec' },
    ],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'kafka-operations-007',
    tags: ['capacity-planning', 'retention', 'disk-sizing', 'replication-factor'],
    difficulty: 'intermediate',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Disk needed for a three-day topic',
    prompt:
      'A clickstream topic receives **25 MB/s** on average, measured as compressed batches as they are stored. It uses `retention.ms` of **3 days** and **replication factor 3**. Two consumer groups read it in full.\n\nEstimate the total disk space the topic occupies across the whole cluster, in TB (10^12 bytes). Ignore index files and segment granularity, and use 1 MB = 10^6 bytes.',
    unit: 'TB',
    expected: 19.44,
    fullWithinPct: 5,
    partialWithinFactor: 1.5,
    explanation:
      '1. Seconds in 3 days: 3 × 86,400 = 259,200 s.\n2. Data written in that time: 25 MB/s × 259,200 s = 6,480,000 MB = 6.48 TB.\n3. Every byte is stored on 3 replicas: 6.48 × 3 = **19.44 TB**.\n\nThe number of consumer groups does not matter for storage: Kafka keeps one log per replica regardless of how many groups read it. Compression matters only in that the measured rate is already the stored size.\n\nIn practice add headroom on top: segments are deleted only when entirely past retention, which adds up to one `segment.ms` or `segment.bytes` worth of data per partition, traffic is not flat, and disks should not run near full. On a 6-broker cluster with balanced replicas, the raw figure is 3.24 TB per broker before that headroom.',
    productionImplications:
      'Disk exhaustion takes a broker\'s log directory offline, so capacity plans should include retention slack, traffic growth, the replica that a failed broker\'s partitions will move to during recovery, and a free-space alert well before the limit. Retention is often the cheapest lever, and tiered storage (production-ready since Kafka 3.9) can move older segments to object storage when long retention is needed. Consumer groups add network traffic but no disk, which is a common surprise in estimates.',
    misconceptions: [
      {
        claim: 'Each consumer group needs its own copy of the data.',
        correction: 'All groups read the same log. Storage depends on write rate, retention and replication factor only.',
      },
      {
        claim: 'Retention of 3 days means the disk holds exactly 3 days of data.',
        correction: 'Deletion happens per closed segment, so the disk holds somewhat more than the retention period, especially on low-volume partitions.',
      },
    ],
    modelAnswer:
      'Three days is about 259,000 seconds, so at 25 megabytes a second that is roughly 6.5 terabytes of log. Three replicas make it about 19.4 terabytes across the cluster. The two consumer groups do not change that, since they read the same log. Then I would add headroom for segment slack, growth and broker failure, so I would plan for perhaps 30 percent more and keep disks well below full.',
    followUps: [
      {
        prompt: 'One of six brokers fails permanently and its partitions are reassigned to the other five. How much data must be copied, and what limits how fast?',
        difficulty: 'advanced',
        keyPoints: [
          'The failed broker held about one sixth of the replicas: roughly 3.24 TB to recreate',
          'The surviving brokers each need about 0.65 TB more disk',
          'Copy speed is bounded by network, disk and the replication throttle chosen to protect client traffic',
          'Until the copy finishes, the affected partitions run with one replica fewer',
        ],
      },
    ],
    prerequisites: ['Retention', 'Replication factor'],
    versions: [
      { tech: 'Apache Kafka', range: '3.9+', note: 'Tiered storage (KIP-405) is production-ready.' },
    ],
    references: [
      { title: 'Apache Kafka 4.0 documentation: Topic configs (retention.ms)', url: 'https://kafka.apache.org/40/configuration/topic-level-configs/', kind: 'official' },
      { title: 'Kafka: The Definitive Guide, 2nd edition (Shapira, Palino, Sivaram, Petty)', kind: 'book', locator: 'Chapter 2, Installing Kafka: Hardware Selection (disk capacity)' },
    ],
    hints: ['Do consumer groups store anything in the topic?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'kafka-operations-008',
    tags: ['kafka-streams', 'state-stores', 'changelog', 'standby-replicas', 'kubernetes'],
    difficulty: 'expert',
    format: 'case-study',
    interaction: 'open',
    title: 'A stateful stream processor that stalls after every deployment',
    prompt:
      'A fraud-scoring service is a Kafka Streams application (Kafka 4.x, `at_least_once`) with six instances on Kubernetes, deployed as a Deployment with a rolling update. It keeps per-card aggregates in RocksDB state stores of about 40 GB per instance; `state.dir` points to an `emptyDir` volume. `num.standby.replicas` is 0.\n\nEvery deployment causes 30 to 40 minutes during which several tasks are reported as restoring, input lag climbs, and fraud scores arrive late. Between deployments the service is healthy.\n\nExplain what is happening and propose a plan to make deployments uneventful. Say how you would verify the result.',
    rubric: [
      { id: 'restore-cause', text: 'Identifies that each new pod starts with an empty state directory, so every task it receives must rebuild its stores by replaying the changelog topics from the start', weight: 3, level: 'must' },
      { id: 'persistent-state', text: 'Proposes persistent local state, for example a StatefulSet with a persistent volume per instance, so a restarted instance only restores the changelog tail after its checkpoint', weight: 3, level: 'must' },
      { id: 'standbys', text: 'Proposes standby replicas (`num.standby.replicas=1` or more), explaining that a standby keeps a warm copy on another instance so that failover needs little or no restore, at the cost of extra disk and changelog reads', weight: 2, level: 'must' },
      { id: 'static-membership', text: 'Uses static membership (`group.instance.id`) with a session timeout longer than a pod restart, so a restarting instance keeps its tasks instead of triggering task movement', weight: 2, level: 'senior' },
      { id: 'warmup', text: 'Explains warmup replicas and `acceptable.recovery.lag` (KIP-441): tasks stay on caught-up instances while warmups restore in the background, with probing rebalances moving them when ready', weight: 2, level: 'senior' },
      { id: 'changelog-size', text: 'Looks at the changelog itself: compaction settings, retention of windowed stores and state that could be smaller, since restore time scales with changelog size', weight: 1, level: 'senior' },
      { id: 'verify', text: 'Defines verification: restore duration and remaining records via a state restore listener or metrics, lag during a deployment, end-to-end scoring latency, and a test deployment under production-like state size', weight: 2, level: 'staff' },
      { id: 'tradeoffs', text: 'Discusses costs and risks: double disk for standbys, rack-aware standby placement, slower rollouts with StatefulSets, and what happens on node loss', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Proposes making the internal changelog topics non-compacted or shorter-lived to speed up restores',
      'Assumes the state is reloaded from the input topics rather than from changelog topics',
      'Suggests turning off logging for the state stores in production without addressing recovery',
      'Recommends increasing partitions of the input topic as the main fix',
      'Treats the problem as consumer lag that more instances will fix',
    ],
    explanation:
      '**What happens.** A Kafka Streams state store is a local cache of a **changelog topic**: every update to the store is also written to a compacted internal topic. When an instance is given a stateful task and has no usable local copy of the store, it must replay the changelog from the beginning before the task can process input. With `emptyDir`, a new pod always starts empty. A rolling update replaces every pod, so each one restores about 40 GB from Kafka, and while it does, its tasks are idle and lag grows. With `num.standby.replicas=0` no other instance has a warm copy to take over.\n\n**The plan.**\n\n1. **Keep local state across restarts.** Run as a StatefulSet with a persistent volume per instance, so the same identity returns with its RocksDB files and its checkpointed changelog position. It then restores only the changelog records written since that position, which is far less data than a full replay.\n2. **Avoid task movement during a restart.** Set `group.instance.id` per pod (the StatefulSet ordinal is a natural value) and a session timeout longer than a normal pod restart. The tasks wait for the instance instead of moving to others that would have to restore them.\n3. **Standby replicas.** With `num.standby.replicas=1`, each store is continuously replicated to another instance from the changelog. If an instance is lost for good, its tasks fail over to warm standbys. Set a `client.tag.` value per instance (for example the zone) and list the tag in `rack.aware.assignment.tags` to place standbys in another zone.\n4. **Let the assignor protect availability.** With the KIP-441 assignor, Streams keeps an active task on an instance whose state is within `acceptable.recovery.lag` and restores elsewhere through warmup replicas (`max.warmup.replicas`), moving tasks with probing rebalances only when the new owner has caught up.\n5. **Shrink what must be restored.** Check that changelogs are compacted effectively, that windowed stores do not retain more than needed, and whether the aggregates can be smaller.\n\n**Verification.** Register a state restore listener or use the restore metrics to measure restore time and remaining records per store, run a deployment against production-sized state, and watch input lag and scoring latency during it.',
    productionImplications:
      'Stateful stream processing turns deployments, node failures and scaling into data-movement events whose cost is proportional to state size. Plan for that from the start: persistent state, standbys, static identities and capacity for restore traffic on the brokers. Remember that restoring reads the whole changelog from the brokers, so many instances restoring at once can also slow other consumers of the cluster. Losing a persistent volume, for example after a node replacement, falls back to a full restore; standbys are what keep that case fast.',
    misconceptions: [
      {
        claim: 'Kafka Streams rebuilds state by reprocessing the input topics.',
        correction: 'It restores stores from their changelog topics, which contain the store updates, not the input.',
      },
      {
        claim: 'Standby replicas make local persistent storage unnecessary.',
        correction: 'Standbys help when tasks move. In a rolling update, every instance restarts, and without persistent state each one still restores what it is assigned when it comes back.',
      },
    ],
    modelAnswer:
      'The state stores live on emptyDir, so every new pod starts with no RocksDB data and has to replay the changelog topics for each stateful task it gets, around forty gigabytes per instance. A rolling update does that six times, and with zero standbys nobody has a warm copy, so tasks sit idle while they restore and lag builds up.\n\nI would fix it in layers. First, a StatefulSet with persistent volumes, so a restarted instance comes back with its files and checkpoint and only restores the tail of the changelog. Second, static membership with the pod ordinal as instance id and a session timeout longer than a restart, so tasks wait for the pod instead of moving. Third, one standby replica, placed in another zone, so losing an instance or a volume does not mean a full restore. The newer assignor then keeps tasks on caught-up instances and warms up new ones in the background. I would also look at whether the stores and changelogs are bigger than they need to be.\n\nTo verify, I would measure restore time and remaining records with a restore listener, and do a rolling deployment with production-sized state while watching lag and scoring latency.',
    followUps: [
      {
        prompt: 'A node fails and a pod comes back on another node without its persistent volume. Walk through what happens with and without standby replicas.',
        difficulty: 'expert',
        keyPoints: [
          'Without standbys, the tasks of that instance move or wait, and whoever runs them restores the full changelog',
          'With standbys, the assignor promotes an instance with a warm, nearly caught-up copy to active almost immediately',
          'The returning empty instance gets warmup replicas and receives active tasks only after catching up (acceptable.recovery.lag)',
          'Rack-aware standby placement prevents the standby from sharing the failed failure domain',
        ],
        modelAnswer:
          'Without standbys, whichever instance ends up running those tasks has to replay their changelogs from the beginning, so we are back to the thirty-minute stall for those partitions. With one standby, another instance already has a copy that is only slightly behind, so the assignor makes it active and processing resumes after a short catch-up. The pod that came back empty is not given active tasks straight away: it gets warmup replicas, restores in the background, and the probing rebalances move tasks to it once it is within the acceptable recovery lag. I would place standbys in a different zone with the rack-aware tags, otherwise a zone failure could take out the active and the standby together.',
      },
      {
        prompt: 'The team proposes switching to `exactly_once_v2` at the same time. What does that change for state, restores and the deployment plan?',
        difficulty: 'expert',
        keyPoints: [
          'Store updates, changelog writes, output and input offsets become part of Kafka transactions',
          'Under exactly-once, Streams consumers default to read_committed, so aborted changelog records are skipped when state is restored',
          'After an unclean crash, local state may have to be rebuilt more completely, because uncommitted local changes cannot be trusted',
          'Make one change at a time and measure restore behaviour under each guarantee',
        ],
        modelAnswer:
          'Exactly-once puts the changelog writes, the output records and the input offsets into one transaction per commit, and the consumers read with read committed, so restored state does not include aborted updates. The catch for this problem is crash behaviour: local RocksDB may contain writes from a transaction that was aborted, so after an unclean shutdown Streams cannot trust the local copy as freely and may rebuild more of it from the changelog. That makes persistent volumes alone less effective after crashes and makes standbys more important. I would not combine the two changes; I would fix restores first, measure, and then switch the guarantee and measure again.',
      },
    ],
    prerequisites: ['Kafka Streams state stores and changelog topics', 'Consumer group rebalancing', 'Kubernetes StatefulSets'],
    versions: [
      { tech: 'Apache Kafka clients', range: '2.3+', note: 'Static membership via group.instance.id (KIP-345), which Streams applications pass through their consumer configuration.' },
      { tech: 'Kafka Streams', range: '2.6+', note: 'Warmup replicas, acceptable.recovery.lag and probing rebalances (KIP-441).' },
      { tech: 'Kafka Streams', range: '3.2+', note: 'Rack-aware standby placement with rack.aware.assignment.tags (KIP-708).' },
    ],
    references: [
      { title: 'Apache Kafka 4.0 documentation: Kafka Streams configuration', url: 'https://kafka.apache.org/40/streams/developer-guide/config-streams/', kind: 'official', locator: 'num.standby.replicas, acceptable.recovery.lag, max.warmup.replicas, rack.aware.assignment.tags' },
      { title: 'Apache Kafka 4.0 documentation: Kafka Streams architecture', url: 'https://kafka.apache.org/40/streams/architecture/', kind: 'official', locator: 'State: fault tolerance and changelog topics' },
      { title: 'Apache Kafka 4.0 documentation: Running Streams applications', url: 'https://kafka.apache.org/40/streams/developer-guide/running-app/', kind: 'official', locator: 'State restoration during workload rebalance' },
      { title: 'KIP-129: Streams Exactly-Once Semantics', url: 'https://cwiki.apache.org/confluence/display/KAFKA/KIP-129%3A+Streams+Exactly-Once+Semantics', kind: 'spec', locator: 'Uncleanly shutting down a task' },
      { title: 'KIP-441: Smooth Scaling Out for Kafka Streams', url: 'https://cwiki.apache.org/confluence/display/KAFKA/KIP-441%3A+Smooth+Scaling+Out+for+Kafka+Streams', kind: 'spec' },
      { title: 'KIP-345: Introduce static membership protocol to reduce consumer rebalances', url: 'https://cwiki.apache.org/confluence/display/KAFKA/KIP-345%3A+Introduce+static+membership+protocol+to+reduce+consumer+rebalances', kind: 'spec' },
    ],
    estimatedSeconds: 600,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'references', 'versions', 'explanation', 'rubric'], limitations: 'Streams behaviour read against Kafka 4.0 documentation and KIPs. Later 4.x releases may change exactly-once crash handling and were not read. Trade-off discussion was read for balance, not verified.', fingerprint: '481bf9126210b13b' },
  },
  {
    id: 'kafka-operations-009',
    tags: ['schema-evolution', 'semantic-compatibility', 'replay', 'offset-reset', 'idempotent-consumer'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'A fee field that changed meaning, and a 30-day rebuild',
    prompt: [
      'A fictional payments platform publishes `PaymentCaptured` events in Avro to a Kafka topic, with a schema registry in the default BACKWARD mode. The `fee` field (type `long`, minor units) has always meant the platform fee **excluding** VAT. Eleven days ago the producer team started filling it with the fee **including** VAT, to match invoices. The schema did not change, so the registry accepted every message and no consumer logged an error.',
      '',
      'Today finance reports that the fee revenue on the dashboard is about 20% too high since that deploy. The dashboard is a read model built by a consumer group `fee-dashboard`, which upserts daily totals into PostgreSQL and also emails each merchant a monthly fee statement on the first day of the month. The topic has `retention.ms` of 14 days.',
      '',
      '1. Explain why every compatibility check passed, and what kind of compatibility was broken.',
      '2. Propose how to fix the contract so that this cannot happen silently again.',
      '3. Plan the rebuild of the read model by replaying events: what you can and cannot replay, how you move the consumer group, and what must be true of the consumer before you start.',
    ].join('\n'),
    rubric: [
      { id: 'representation-vs-meaning', text: 'Distinguishes compatibility of the representation (same field name and type, so readers decode it) from compatibility of the meaning (the value now means something else); registry modes check only the first', weight: 3, level: 'must' },
      { id: 'new-field', text: 'Fixes the contract by keeping the old field\'s meaning and adding a new field (for example `fee_incl_vat`) or a new event version, rather than changing the meaning of an existing field', weight: 3, level: 'must' },
      { id: 'idempotent-replay', text: 'Requires the consumer to be idempotent before replaying (one row per event upserted by event id with totals derived from those rows, or a reset to the start of the first affected day before recomputing whole days; never an increment), so re-reading events does not double or truncate the totals', weight: 3, level: 'must' },
      { id: 'side-effects', text: 'Suppresses or deduplicates side effects during replay: merchant emails must not be re-sent', weight: 2, level: 'must' },
      { id: 'reset-procedure', text: 'Describes moving the group: stop the consumers, reset offsets to the datetime before the deploy (preview first, then execute), or rebuild into a new table with a new group and switch over', weight: 2, level: 'senior' },
      { id: 'interpret-by-cutover', text: 'Notes that the replayed events still mix meanings: events after the deploy must be interpreted as including VAT, reliably by a producer or schema version carried in each event (deploy time is ambiguous during a rolling deploy), or corrected at the source', weight: 2, level: 'senior' },
      { id: 'retention', text: 'Checks retention: 11 days of affected events are within 14 days, but anything older than 14 days is gone from the topic and must come from the system of record', weight: 1, level: 'senior' },
      { id: 'throttle-verify', text: 'Throttles the replay so PostgreSQL and live traffic are not overloaded, and verifies the rebuilt totals against an independent source such as the ledger or invoices', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Says a stricter registry mode such as FULL_TRANSITIVE would have caught the change',
      'Proposes resetting offsets while the consumers are running',
      'Replays into a consumer that increments totals without deduplication',
      'Forgets the monthly emails during the replay',
      'Assumes the whole history can be replayed from the topic regardless of retention',
    ],
    explanation: [
      '**1. Why nothing failed.** Schema registry modes compare schemas. Confluent defines BACKWARD as "consumers using the new schema can read data produced with the last schema"; all modes are statements about whether a reader can decode a writer\'s data, and Avro schema resolution matches fields by name and type. Here nothing about the representation changed: same field, same type, same schema. What broke is the **meaning**: a consumer that sums `fee` as "excluding VAT" now adds VAT into the revenue line, with no error anywhere. The local experiment in docs/verification/part7b/schema-evolution.md shows the same shape with a unit change: 5 of 5 events decoded with Avro and with JSON, and the total was wrong.',
      '',
      '**2. Fixing the contract.** Never change what an existing field means. Keep `fee` meaning "excluding VAT" (the producer reverts or fills it correctly) and add a new field such as `fee_incl_vat`, with a default, or publish a new event type or version for the new meaning. Write the meaning and unit into the schema\'s documentation, and add a contract test on the producer side that asserts values for known inputs, because compatibility modes cannot check them. Data-contract rules can enforce some value constraints, but not a business meaning such as "includes VAT".',
      '',
      '**3. The replay.**',
      '',
      '- **What exists.** With 14 days of retention, the 11 days since the deploy are still in the topic; older events are not, so a rebuild further back needs the system of record.',
      '- **The consumer first.** Replayed events are processed a second time. The consumer must write idempotently: keep one row per event, upserted by event id, and derive the daily totals from those rows; or reset to the start of the first affected day, so every day it recomputes is complete. Recomputing a day from a reset in the middle of it leaves that day partial, and `total = total + fee` doubles it. The monthly emails must be switched off for the replay or deduplicated by a key for the merchant and month.',
      '- **The meaning of old events.** The events written in the last 11 days still carry the fee including VAT. The rebuild must tell them apart by a producer or schema version carried in each event, such as a header; deploy time is not reliable, because old and new producers overlap during a rolling deploy. Otherwise the producer must republish corrected events; replaying them unchanged reproduces the error.',
      '- **Moving the group.** Stop the `fee-dashboard` consumers; the Kafka documentation says to "first make sure that the consumer instances are inactive" before resetting. Run `kafka-consumer-groups.sh --reset-offsets --to-datetime <before the deploy>` for the topic without `--execute` to see the planned offsets, then with `--execute`. The documented datetime format has no time zone, so confirm how your version reads it. A safer variant is a new consumer group writing to a new table, then switching the dashboard once the totals match.',
      '- **Throttle and verify.** Limit the replay rate (smaller `max.poll.records`, a pause between batches) so PostgreSQL keeps serving live traffic, and compare the rebuilt totals with an independent source such as invoices or the ledger.',
    ].join('\n'),
    productionImplications:
      'Treat the meaning and unit of each field as part of the contract, document them in the schema, and test them on the producer side. Keep every consumer idempotent and its side effects switchable, so a replay is a routine operation; and make sure retention covers the period you would need to replay.',
    misconceptions: [
      {
        claim: 'If the schema registry accepted the change, consumers are safe.',
        correction:
          'The registry checks that readers can decode the data. A field that keeps its name and type but changes its meaning passes every mode.',
      },
      {
        claim: 'Replaying the topic fixes the read model.',
        correction:
          'Replaying re-reads the same events. If the events carry the wrong meaning, a replay reproduces the error unless the consumer interprets them by version or cutover, and a non-idempotent consumer doubles the totals.',
      },
    ],
    modelAnswer:
      'Every check passed because the registry and Avro only check the representation: can a reader decode what a writer wrote. The field kept its name and type, so it decoded perfectly. What broke is the meaning: `fee` silently went from excluding VAT to including it, so the revenue sum is about 20% high and nothing could flag it. I would restore `fee` to its documented meaning and add a new field `fee_incl_vat`, or a new event version, and add a producer-side contract test that checks values, because no compatibility mode can. For the rebuild, the 11 affected days are still within the 14 days of retention; anything older would have to come from the ledger. Before replaying I make the consumer idempotent: it upserts one row per event, keyed by event id, and derives the daily totals from those rows instead of adding. I turn off the merchant emails or dedupe them by merchant and month. The replayed events from the last 11 days still include VAT, so the rebuild tells them apart by a producer version header, since deploy time is ambiguous during a rolling deploy, or the producer republishes them. Then I stop the consumers, preview the reset to a time before the deploy, execute it, throttle the replay, and compare the totals with invoices before switching back. Rebuilding into a new table with a new group avoids touching the live one.',
    followUps: [
      {
        prompt: 'Why might rebuilding into a new table with a new consumer group be safer than resetting the existing group?',
        difficulty: 'intermediate',
        keyPoints: [
          'The live dashboard keeps serving while the rebuild runs',
          'The rebuilt totals can be compared with the old ones and with the ledger before switching',
          'Rollback is switching back; nothing is lost if the rebuild is wrong',
        ],
        modelAnswer:
          'The live table keeps serving while the new one is built, I can compare the two and the ledger before switching, and if the rebuild is wrong I simply do not switch. Resetting the live group rewrites the data people are looking at while it runs.',
      },
      {
        prompt: 'Your registry subject is in BACKWARD mode and you need to replay three months of events written under four schema versions. What else must be true?',
        difficulty: 'advanced',
        keyPoints: [
          'BACKWARD checks the new schema only against the last version',
          'Replaying older events needs the current reader to read every version still in the topic: BACKWARD_TRANSITIVE, or a check against each version',
          'Each message must carry its writer schema id so the reader can resolve it',
          'Retention must cover three months, or the events come from an archive or the system of record',
        ],
        modelAnswer:
          'BACKWARD only guarantees that the current schema reads data written with the previous one. To replay three months I need the current reader to read all four versions, which is BACKWARD_TRANSITIVE or an explicit check against each, and each message must carry its writer schema id. Retention must also reach back three months, or I need an archive.',
      },    ],
    prerequisites: ['Avro schemas and a schema registry', 'Consumer groups and offsets', 'Idempotent consumers'],
    versions: [{ tech: 'Apache Kafka', range: '4.2', note: 'The reset procedure follows the Kafka 4.2 operations documentation for kafka-consumer-groups.sh.' }],
    references: [
      { title: 'Confluent documentation: Schema Evolution and Compatibility for Schema Registry', url: 'https://docs.confluent.io/platform/current/schema-registry/fundamentals/schema-evolution.html', kind: 'official' },
      { title: 'Apache Avro 1.12.0 Specification: Schema Resolution', url: 'https://avro.apache.org/docs/1.12.0/specification/#schema-resolution', kind: 'spec' },
      { title: 'Apache Kafka 4.2 documentation: Basic Kafka Operations (managing consumer groups)', url: 'https://kafka.apache.org/42/operations/basic-kafka-operations/', kind: 'official' },
      { title: 'Apache Kafka 4.2 documentation: Topic configs (retention.ms)', url: 'https://kafka.apache.org/42/configuration/topic-configs/', kind: 'official' },
    ],
    estimatedSeconds: 660,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked by an independent model against the PostgreSQL 17 docs, curl, dig and OpenSSL docs, RFC 8446, the HikariCP README, the Avro spec, Confluent compatibility docs and Kafka 4.2 docs; exhibits matched to the recorded local runs and arithmetic recomputed. Findings applied and re-reviewed. No human expert review.',
      fingerprint: 'dc3b2250aecdb7c4',
    },
  },
])
