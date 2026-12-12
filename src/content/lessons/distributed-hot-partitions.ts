import { defineLessons } from '../define'

/**
 * Hot partitions and key skew. Every practice step reuses an existing, mapped item
 * (kafka-consumers-008 was added with this lesson); the lesson adds explanation, a
 * diagram and a worked example around them.
 */
export default defineLessons([
  {
    id: 'distributed-hot-partitions',
    title: 'Hot partitions: when one key overloads one partition',
    objectives: [
      { concept: 'hot-partitions', objective: 'hot-skew' },
      { concept: 'hot-partitions', objective: 'hot-limits' },
      { concept: 'hot-partitions', objective: 'hot-diagnose' },
      { concept: 'hot-partitions', objective: 'hot-mitigate' },
    ],
    level: 3,
    prerequisites: ['hash-partitioning', 'kafka-partitions-ordering', 'consumer-groups-offsets'],
    minutes: 40,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['hash-partitioning', 'kafka-partitions-ordering', 'consumer-groups-offsets'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check: extra consumers and a growing lag',
        items: [{ kind: 'question', id: 'kafka-consumers-004' }],
      },
      {
        id: 'what-is-hot',
        type: 'explanation',
        title: 'Why one partition gets all the traffic',
        depths: {
          refresher: [
            '- A **partition key** is hashed to pick a partition, so **all records with one key go to one partition**.',
            '- Hashing spreads distinct **keys** evenly, not **load**. If a few keys carry most of the traffic, their partitions carry it too: a **hot partition**.',
            '- One partition has one owner at a time: one consumer in a Kafka consumer group, one leader. The owner has a fixed throughput, so a hot partition saturates while the others idle.',
            '- **More consumers than partitions add nothing** in an ordinary consumer group, and **more partitions do not split one key**.',
            '- Remedies change the key or the routing: a finer key, a salted key with a bounded number of buckets, or an isolated topic or shard. Each costs per-key order or read simplicity.',
            '- Detect it per partition: input rate, consumed rate, lag and the share of the top keys. Group totals hide it.',
          ].join('\n'),
          foundational: [
            'A partitioned system divides data or traffic among partitions so that many machines share the work. The rule that decides the partition is usually a hash of a **partition key**: the same key always gives the same partition. That is what makes per-key ordering and single-node lookups possible.',
            '',
            'The hash spreads the **distinct keys** evenly. It cannot spread the **requests** of one key. Real key popularity is rarely uniform: a few customers, tenants, products or accounts produce most of the traffic, and the rest produce little. The distribution is **skewed**.',
            '',
            'When a skewed key lands on a partition, that partition is **hot**: it takes far more work than the average. Because each partition has one owner at a time, the work cannot be shared. In a Kafka consumer group each partition is read by exactly one member, and each partition has one leader broker that serves its produce requests. A storage system such as a database or key-value store places each partition on one node. That owner has a fixed throughput.',
            '',
            'So the picture is lopsided. Suppose each of 12 partitions can handle 1,000 events per second and the topic receives 6,000 per second. The average load is 500 per partition, the cluster looks half empty, and yet if one tenant sends 2,400 per second under one key, its partition is asked for far more than 1,000. Its backlog (**consumer lag** in Kafka) grows steadily while eleven consumers are mostly idle.',
            '',
            'Two tempting fixes do not work. **Adding consumers** beyond the number of partitions gives the extra ones no partition to read. **Adding partitions** changes how other keys are spread, but the hot key still hashes to one partition. The remedy must change the key or the routing, which is what the production depth covers.',
          ].join('\n'),
          mechanism: [
            "**Why one key means one partition.** Kafka's producer chooses a partition by hashing the record key when one is given, so all records for a key go to the same partition. The partition is one ordered log with one leader broker, and the consumer group assigns it to exactly one member at a time (Apache Kafka design documentation). This is what gives per-key order, and it is also the ceiling for one key.",
            '',
            '**Load on the busiest partition.** If a share *f* of the traffic *T* has one key and the rest is spread evenly over *P* partitions, the hot partition receives `f·T + (1 − f)·T / P` and every other partition receives `(1 − f)·T / P`. The hot partition is the one that fails first, however low the average `T / P` is.',
            '',
            '**Lag growth.** With a consumed rate *c* per partition owner, lag on a partition grows at `input − c` records per second when the input is larger. Lag on the other partitions stays near zero. This asymmetry, one partition with a large input rate and a consumer running at its maximum, is the signature of skew. A **uniform capacity shortage** raises lag on every partition at similar rates, and a **stuck record** shows one partition whose consumed rate drops to about zero.',
            '',
            '**Adding partitions.** Kafka can add partitions to a topic but does not move existing data, and does not support reducing the number. For keys placed by `hash(key) mod partitions` the mapping can change after the increase (Apache Kafka operations documentation). Existing records stay where they are, new records of a key may go to another partition, and the per-key order across the change is lost until the old partition is drained. It also does nothing for one key: it still maps to one partition.',
            '',
            "**Salting.** Appending a suffix to the key, for example `tenant-17#3`, makes one logical key into *B* physical keys that hash to different partitions, so a hot key's load divides by about *B* if the buckets land on different partitions. Amazon DynamoDB documents the same technique as write sharding, with a random suffix or one calculated from an attribute you query on. The price is stated there too: reading everything for the logical key means querying every suffix and merging the results. With Kafka, records of the logical key are now in several partitions, so there is no order between them unless the consumer or the data (a version or sequence number) rebuilds it.",
          ].join('\n'),
          production: [
            '- **Choose the key for the smallest ordering scope you need.** Order is usually needed per order, per account or per device, not per tenant. A finer key such as an order id gives the same guarantee where it matters and spreads a large tenant over every partition.',
            '- **Know your heavy keys.** Keep a periodic sample of the top keys by share of traffic. The distribution tends to become more skewed as the largest customers grow, so a key that is fine today may not be next year.',
            '- **Alert per partition, not on totals.** Watch the maximum lag over partitions, per-partition bytes or records in, and the consumed rate of each owner. Group-wide averages and totals look healthy while one partition is hours behind. Lag in time (lag divided by the consumed rate) is easier to reason about than lag in records.',
            "- **Salt only the keys that need it.** Flag the few hot keys and give only them a bounded number of buckets. Choose the bucket count from the load: it must bring each bucket below one owner's throughput with headroom. Remember that several buckets can still hash to the same partition.",
            '- **Plan the reads.** Salting turns a read of one key into a read of every bucket and a merge, and loses the order between buckets. Decide whether consumers need per-key order, and if so carry a sequence number so that order can be rebuilt or violations detected.',
            '- **Isolate very large tenants.** A dedicated topic, consumer group, or shard behind a routing directory contains a large tenant, at the price of routing logic and a second pipeline.',
            "- **Change partition counts through a plan.** Increasing the count in place under load splits a key's history across two partitions. Prefer a new topic with the target layout and an explicit cutover: producers switch at one point, and consumers finish the old topic before they start the new one.",
            '- **Size partitions with headroom at creation,** because partitions cannot be removed later and increasing them is disruptive for keyed topics.',
            '- **Scale-out of consumers has a limit.** In an ordinary consumer group, instances beyond the partition count are idle standbys. Kafka share groups are a separate group type in which that limit does not apply, with different ordering behaviour.',
          ].join('\n'),
        },
        simplifications: [
          'The lesson treats the consumer as the bottleneck; a hot partition can also saturate the leader broker or a storage node, with the same cause and the same remedies.',
          'Hash collisions between the salted buckets are mentioned but not quantified.',
          'Share groups and other models that let several consumers read one partition are named only to mark the limit of the ordinary consumer group.',
        ],
      },
      {
        id: 'partition-load-picture',
        type: 'diagram',
        title: 'The load of 12 partitions under one dominant tenant',
        purpose:
          'Notice that eleven partitions are far below the capacity of their consumer while one is far above it. The average load, 500 per second, is half the capacity and gives no hint of the problem. Only a per-partition view shows it.',
        exhibit: {
          id: 'records-per-partition',
          kind: 'table',
          title: 'Topic with 12 partitions, 6,000 events per second, keyed by tenant id. One tenant sends 40%.',
          columns: ['Partition', 'Events in per second', 'Consumer capacity per second', 'Lag change per second'],
          rows: [
            ['0 to 10 (each)', 300, 1000, 'about 0 (consumer keeps up)'],
            ['11 (holds the large tenant)', 2700, 1000, '+1,700'],
            ['Average over the 12', 500, 1000, 'looks healthy'],
          ],
          caption:
            "Small tenants are assumed to spread evenly: 3,600 / 12 = 300 per partition. Partition 11 adds the large tenant's 2,400.",
        },
        alt: 'A table for a topic of 12 partitions that receives 6,000 events per second. Partitions 0 to 10 each receive 300 events per second and each consumer can handle 1,000, so their lag does not grow. Partition 11 holds the tenant that sends 40 percent of the traffic and receives 2,700 events per second against the same capacity of 1,000, so its lag grows by 1,700 per second. The average over all 12 partitions is 500 per second, which looks healthy.',
      },
      {
        id: 'trace-hot-partition',
        type: 'worked-example',
        title: 'Worked example: sizing a hot partition and testing two fixes',
        problem:
          'A topic has 12 partitions and receives 6,000 events per second, keyed by tenant id. One tenant produces 40% of all events. Each partition has one consumer that processes at most 1,000 events per second. Find the load on the hot partition and the growth of its lag, decide whether doubling the consumers helps, and check whether salting the key of that tenant over 6 buckets does.',
        assumptions: [
          'The remaining 60% of events come from many small tenants and spread evenly over all 12 partitions.',
          'Ordinary consumer group: each partition has exactly one owner at a time.',
          'The six salted keys of the large tenant hash to six different partitions.',
        ],
        steps: [
          {
            text: 'Compute the average: 6,000 / 12 = 500 events per second per partition, against a capacity of 1,000, so the average utilisation is 50%.',
            why: 'This is the number a group-level dashboard would show. Computing it first makes clear that it cannot reveal a hot partition.',
            state: 'average 500/s of 1,000/s',
          },
          {
            text: "Compute the large tenant's traffic: 40% of 6,000 = 2,400 events per second. All of it has one key, so all of it goes to one partition.",
            why: 'A key maps to one partition, and the partition is what has one owner. The skew is a property of the key distribution.',
            state: 'one partition receives at least 2,400/s from this tenant',
          },
          {
            text: 'Add the small tenants. The other 60% is 3,600 events per second over 12 partitions, which is 300 each. The hot partition receives 2,400 + 300 = 2,700. The other eleven receive 300.',
            why: 'The hot partition also carries its share of the background load, and the busiest partition decides the result.',
            state: 'hot partition 2,700/s · eleven partitions 300/s',
          },
          {
            text: 'Compute the lag growth of the hot partition: input 2,700 minus consumed 1,000 = 1,700 events per second. Per minute that is 102,000 and per hour 6,120,000. The other eleven consumers are busy 300 / 1,000 = 30% of the time and their lag stays near zero.',
            why: "Lag is the signature of the problem. It grows linearly as long as the input stays above the single owner's ceiling.",
            state: 'hot lag +1,700/s (6,120,000 per hour) · others ≈ 0',
          },
          {
            text: 'Double the consumers from 12 to 24. How many events per second does the consumer of the hot partition now process, and what do the 12 new consumers do?',
            why: 'In an ordinary consumer group a partition has exactly one owner at a time, so the number of partitions, 12, caps the number of working consumers. The test shows whether the learner applies that rule.',
            learnerCompletes: true,
            state:
              'Still 1,000/s for the hot partition. The 12 new consumers receive no partition and are idle standbys. Lag still grows by 1,700/s.',
          },
          {
            text: "Salt the large tenant's key over 6 buckets. Its 2,400 events divide into 2,400 / 6 = 400 per bucket, and each bucket lands on a different partition that also receives 300 from the small tenants: 400 + 300 = 700 per second, below 1,000.",
            why: 'The remedy must split the key itself. After the split each owner is asked for less than it can do, so lag stops growing and drains at 1,000 − 700 = 300 per second.',
            state: 'six partitions at 700/s · six at 300/s · all below 1,000/s',
          },
          {
            text: 'Write the cost of the remedy: events of this tenant are in six partitions, so there is no order between them, and any read or processing that needs everything for the tenant must combine six streams or six keys.',
            why: 'A remedy without its cost is a recipe, and the cost decides whether salting is acceptable. If per-tenant order is required, a sequence number or a finer key such as order id is needed.',
          },
        ],
        result:
          'The hot partition receives 2,700 events per second against a capacity of 1,000 and falls behind by 1,700 per second, 6,120,000 events per hour, while the average utilisation is only 50%. Doubling the consumers changes nothing, because only 12 can own partitions. Salting the large tenant over 6 buckets brings every partition to at most 700 per second, at the price of order between buckets and a fan-out on reads.',
        incorrectApproach: {
          approach:
            'Double the consumer instances to 24, or raise the topic to 48 partitions, to "spread the load" of the hot tenant.',
          whyItFails:
            "In an ordinary consumer group a partition has one owner, so the extra 12 consumers are idle and the hot partition is still read at 1,000 per second. More partitions only thin out the small tenants: the large tenant's key still maps to one partition. Adding partitions also changes the key-to-partition mapping for new records, existing data is not moved, and per-key order is broken across the change.",
        },
        next: { kind: 'question', id: 'sysdesign-modeling-001' },
      },
      {
        id: 'guided-busiest-partition',
        type: 'guided',
        title: 'Guided practice: load on the busiest partition',
        item: { kind: 'question', id: 'sysdesign-modeling-001' },
        support:
          "Use the formula of the mechanism explanation: the busiest partition receives the large key's traffic plus an even share of the rest. Remember that the partition with the large key also receives a share of the small keys. Hints are available.",
      },
      {
        id: 'recall-fix-hot-merchant',
        type: 'recall',
        title: 'Recall: evaluating the fix for a hot key',
        item: { kind: 'question', id: 'kafka-operations-002' },
      },
      {
        id: 'apply-read-the-lag',
        type: 'application',
        title: 'Application: reading per-partition rates and lag',
        item: { kind: 'question', id: 'kafka-consumers-008' },
      },
      {
        id: 'transfer-shard-key',
        type: 'transfer',
        title: 'Transfer: from a topic to a sharded database',
        item: { kind: 'question', id: 'distsys-scaling-006' },
        shift:
          'The partitions are now database shards, the load is writes to one primary per shard instead of records read by consumers, and the large tenants must be placed or split without a topic to replay.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Hashing spreads distinct keys, not the load of one key: one dominant key makes one partition hot.',
          'A partition has one owner (one consumer in a group, one leader), so its throughput is capped no matter how idle the rest of the cluster is.',
          'In an ordinary consumer group, consumers beyond the partition count are idle, and more partitions do not split one key.',
          'Diagnose per partition: input rate, consumed rate and lag. Skew looks like one partition with a high input and a consumer at its maximum; a capacity shortage raises all partitions; a stuck record shows a consumed rate near zero.',
          'Remedies change the key or the routing: a finer key, bounded salting for the hot keys, or isolation. Each costs per-key order, read fan-out or migration risk.',
          'Adding Kafka partitions does not move existing data and can change which partition new records of a key use.',
        ],
      },
    ],
    completion: {
      attempt: ['quick-check', 'recall-fix-hot-merchant', 'apply-read-the-lag', 'transfer-shard-key'],
    },
    resources: [{ kind: 'incident', id: 'incident-kafka-hot-partition' }],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: 'd1d03c2f57d839ba',
      limitations:
        "Reviewed earlier (2026-12-08); that review's scope still applies. P7B.6 added links to the new Incident Lab scenarios only. An independent model re-checked each addition for accuracy, fit and order. No human review.",
    },
  },
])
