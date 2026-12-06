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
])
