import { definePrimers } from '@/content/define'

export default definePrimers('kafka', [
  {
    subtopic: 'architecture-replication',
    summary:
      'Kafka is a distributed, replicated, append-only log. A **topic** is split into **partitions**; each partition is an ordered log stored on a **leader** broker and copied by **follower** replicas. Ordering and parallelism exist per partition, never across a topic.\n\nDurability comes from replication and from what the producer waits for. Kafka 4.x uses **KRaft** only: a Raft-based controller quorum stores cluster metadata, and ZooKeeper is gone, so the older design matters mainly for understanding legacy clusters and the questions about them.',
    keyPoints: [
      'Producers write to the **partition leader**, and consumers read from it by default (reading from a follower in the same rack is an option since Kafka 2.4, KIP-392). Followers fetch from the leader like consumers and exist mainly for failover. Each record has a monotonically increasing **offset** within its partition.',
      'The **in-sync replica set (ISR)** is the leader plus the followers that keep an active session with the controller and have not fallen behind by more than `replica.lag.time.max.ms` (30 seconds by default). A follower that lags is removed from the ISR and rejoins when it catches up. Only ISR members are eligible to become leader by default.',
      'The **high watermark** is the highest offset replicated to all ISR members; consumers can read only up to it. A **leader epoch** numbers each leadership term, and followers use it to find where to truncate divergent data after a failover, instead of truncating to their locally known high watermark.',
      '**Unclean leader election** (`unclean.leader.election.enable`, off by default) would allow an out-of-sync replica to lead, trading acknowledged data for availability. Leave it off where loss is unacceptable.',
      'Replication factor 3 with `min.insync.replicas=2` and `acks=all` tolerates one broker failure without losing acknowledged writes or availability for producers; if the ISR drops below 2, producers get `NotEnoughReplicas` errors, which is the intended trade of availability for durability.',
      'In **KRaft**, controller nodes run a Raft quorum (an odd number, usually 3 or 5) holding the metadata log; brokers fetch metadata from it. It removes the separate ZooKeeper system, so one system holds the cluster metadata. Kafka 4.0 removed ZooKeeper mode entirely.',
      'Data is stored as segment files on disk, written through the page cache and served with sequential I/O and zero-copy transfer (not available when TLS is enabled), which is why Kafka is fast without keeping data in heap memory.',
    ],
    pitfalls: [
      'Choosing `replication.factor=3` but leaving `min.insync.replicas=1` and `acks=1`, and believing the data is safe. A leader failure right after an acknowledged write can lose it.',
      'Setting `min.insync.replicas` equal to the replication factor, so a single broker restart blocks every producer that uses `acks=all`.',
      'Assuming ordering across a topic. Only records in the same partition are ordered, and adding partitions later changes the key-to-partition mapping.',
      'Running one partition too few or too many without a plan. Partition count caps consumer parallelism per group, and Kafka cannot reduce it for an existing topic.',
    ],
    interviewAngle:
      'Interviewers ask what happens when a leader dies or a follower falls behind, and what a producer sees. A strong answer uses ISR, high watermark and leader epoch precisely, links `acks`, replication factor and `min.insync.replicas` into a stated durability and availability trade-off, and knows KRaft versus the old ZooKeeper design. Senior answers include partition-count planning and rack-aware replica placement.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'versions'], limitations: 'Claims read against Kafka 4.0 documentation, KIP-101 and KIP-392. Interview angle and pitfalls were read for balance, not verified.', fingerprint: 'e72e34cf97aa4bf1' },
  },
  {
    subtopic: 'producers',
    summary:
      'The producer decides how records are partitioned, batched, compressed and acknowledged. Those settings determine ordering, durability, throughput and latency, and the defaults are good only for some workloads.\n\nMost producer questions are trade-off questions: what you give up in latency for throughput, and in throughput for safety, and which guarantees survive a retry.',
    keyPoints: [
      '`acks=0` does not wait, `acks=1` waits for the leader only, and `acks=all` waits for all in-sync replicas (at least `min.insync.replicas`). Kafka 3.0 and later default to `acks=all` with idempotence enabled.',
      '**Batching**: records for the same partition are grouped into a batch, sent when `batch.size` bytes accumulate or `linger.ms` elapses, whichever comes first. A small `linger.ms` raises throughput and compression efficiency at a small latency cost; its default is 5 ms from Kafka 4.0 (0 before). `compression.type` (`lz4`, `zstd`, `snappy`, `gzip`) compresses whole batches.',
      'The **partitioner** maps a record key to a partition by hashing, so equal keys share a partition and are ordered. Records without a key are spread across partitions in a sticky way per batch. A skewed key creates a **hot partition**.',
      'Retries can reorder records when several batches are in flight and an earlier one fails. **Idempotent producers** (`enable.idempotence=true`) attach a producer id and sequence numbers, so the broker discards duplicates from retries and keeps order within a partition for up to five in-flight requests.',
      'Idempotence covers a single producer session and a single partition against retry duplicates only. It does not de-duplicate application-level resends after a restart; that needs a transactional read-process-write loop or consumer-side idempotency.',
      '`send` is asynchronous: it returns a future, and most errors arrive in the callback or when the future is read (a serialization error or an interrupt is thrown from `send` itself). `delivery.timeout.ms` bounds the total time including retries, and `max.block.ms` bounds blocking on a full buffer or metadata.',
    ],
    pitfalls: [
      'Calling `send` and ignoring the result, so failures are invisible. The record is gone, and the application proceeds as if it were delivered.',
      'Using a low-cardinality or skewed key, such as a country code or a tenant with most of the traffic, which concentrates load on one partition and one consumer.',
      'Disabling retries or idempotence to "avoid duplicates" and instead accepting silent loss on a transient broker error.',
      'Tuning `linger.ms` and `batch.size` by guess. Measure throughput, latency and batch fill rate on real traffic.',
    ],
    interviewAngle:
      'Interviewers ask how you would configure a producer for payments versus for click events, and then what happens on a leader failover. A strong answer ties `acks`, idempotence, retries and ordering together, explains batching and key choice, and states what remains unprotected, such as a crash between a database write and the send. Senior answers raise the dual-write problem and point to the transactional outbox.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'versions'], limitations: 'Claims read against Kafka 4.0 producer documentation and client source. Interview angle and pitfalls were read for balance, not verified.', fingerprint: '48dda558387b771a' },
  },
  {
    subtopic: 'consumers',
    summary:
      'Consumers read a topic cooperatively: partitions of subscribed topics are divided among the members of a **consumer group**, and each partition has at most one consumer in the group at a time. The group\'s progress is stored as committed **offsets**.\n\nThe operational questions are about group membership and offsets: when a rebalance happens, what it costs, how commits relate to processing, and why consumers fall behind.',
    keyPoints: [
      'Parallelism is bounded by the partition count: consumers beyond the number of partitions sit idle. Separate groups each read the full topic independently, which is how Kafka serves multiple applications from one log.',
      'A **rebalance** is triggered by a member joining, leaving or being considered dead (no heartbeat within `session.timeout.ms`, or no `poll` within `max.poll.interval.ms`), or by changes such as added partitions. With the classic eager protocol, all members stop and give up partitions, so processing pauses group-wide.',
      '**Cooperative rebalancing** (`CooperativeStickyAssignor`) moves only the partitions that change owner, in incremental steps. **Static membership** (`group.instance.id`) lets a restarting member keep its assignment within the session timeout, avoiding a rebalance. In Kafka 4.0 the broker-driven consumer protocol (KIP-848) is generally available; clients opt in with `group.protocol=consumer`.',
      'Committed offset means "the next offset to read". **Auto-commit** commits periodically in `poll`, so a crash can lose in-flight records (committed before processed) or reprocess them. Manual commit after processing gives at-least-once; committing before processing gives at-most-once.',
      'The consumer must call `poll` regularly. Slow processing beyond `max.poll.interval.ms` evicts it from the group, causing a rebalance and duplicate processing; the remedies are smaller `max.poll.records`, faster handling, or moving work to another thread with care for commits.',
      '**Lag** is the log end offset minus the committed offset, per partition. Growing lag means consumers cannot keep up; adding consumers helps only up to the partition count, and a single slow or poisoned partition shows as lag in one place.',
      '`KafkaConsumer` is not thread safe. The usual patterns are one consumer per thread, or one polling thread handing records to workers, which must manage ordering and offset commits explicitly.',
    ],
    pitfalls: [
      'Doing long processing between polls and being evicted, then rebalancing in a loop under load, since each rebalance makes the backlog worse.',
      'Committing offsets for records handed to a worker pool but not yet processed, which loses them if the consumer crashes.',
      'Scaling consumers beyond the partition count and expecting more throughput.',
      'Assuming no duplicates with manual commits. A crash after processing and before commit replays the records, so handlers must be idempotent.',
    ],
    interviewAngle:
      'Interviewers ask why a group keeps rebalancing, or why lag grows even after adding consumers. A strong answer links heartbeats, `poll` intervals and processing time to rebalances, distinguishes eager from cooperative protocols, and reasons about commit placement relative to side effects. Staff-level answers cover scaling beyond partition limits, ordering with parallel workers, and capacity planning from lag and partition counts.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'versions'], limitations: 'Claims read against Kafka 4.0 consumer documentation, Javadoc and KIP-429 and KIP-848. Interview angle and pitfalls were read for balance, not verified.', fingerprint: '9aee5173fc5e0708' },
  },
  {
    subtopic: 'delivery-semantics',
    summary:
      'Delivery semantics describe what a consumer of a message can rely on across failures: **at-most-once** (may lose, never duplicates), **at-least-once** (never loses, may duplicate) and **exactly-once** (effects happen once). In practice, at-least-once with idempotent handling is the foundation.\n\nKafka offers exactly-once processing inside its own boundary, through idempotent producers and transactions. The moment a side effect leaves Kafka, such as a database write or an email, that guarantee needs your cooperation.',
    keyPoints: [
      '**At-least-once** is produced by retries on the producer side and by committing the offset after processing on the consumer side. Duplicates come from producer retries without idempotence, consumer reprocessing after a crash or rebalance, and upstream resends.',
      '**Transactions** let a producer write to several partitions and commit consumer offsets atomically (`transactional.id`, `sendOffsetsToTransaction`). Consumers with `isolation.level=read_committed` see only committed transactional records, and a read-process-write loop within Kafka becomes exactly-once.',
      'Exactly-once covers Kafka-to-Kafka pipelines, as in Kafka Streams with `processing.guarantee=exactly_once_v2`. External effects need **idempotent consumers**: a unique event id with a deduplication table, an upsert, or a conditional update that makes a replay harmless.',
      'Ordering is only per partition and can break when a retry topic reprocesses a failed record later, or when several consumers handle one key. Events can also arrive out of order across partitions, so use versions or timestamps and tolerate the older event.',
      'Failures need a policy. A **poison message** that always fails will block its partition if retried in place. Common designs are bounded retries with backoff, then a **dead-letter topic** with the original payload, error and metadata for later inspection and redrive.',
      '**Retry topics** (delayed re-publication through tiered topics) keep the main partition moving, at the cost of losing order and adding operational surface. Distinguish transient errors (retry) from permanent ones (dead-letter immediately), and alert on dead-letter volume.',
    ],
    pitfalls: [
      'Claiming "exactly-once" for a pipeline that writes to a database or calls an API, when the guarantee ends at the Kafka boundary.',
      'Retrying a failing record in a tight loop in place, which blocks the partition and grows lag for every message behind it.',
      'Sending bad messages to a dead-letter topic and never looking at it, so data loss becomes a silent backlog.',
      'Using a dedup table that is updated in a separate transaction from the business effect, which reopens the duplicate window.',
    ],
    interviewAngle:
      'Interviewers ask whether Kafka can guarantee exactly-once, expecting precision about its scope. A strong answer separates delivery from processing effects, explains idempotent producers, transactions and `read_committed`, and designs the consumer for idempotency with the dedup record in the same transaction as the effect. Senior answers define the error-handling policy: classification, retry topology, dead-letter handling and the ordering consequences.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'versions'], limitations: 'Exactly-once scope and transactions checked against Kafka 4.0 documentation. Retry-topic, dead-letter and ordering advice is design judgement that was read for balance, not verified.', fingerprint: 'dc0f9c47eb322382' },
  },
  {
    subtopic: 'ecosystem-operations',
    summary:
      'Around the core log sits an ecosystem: retention and compaction decide how long data lives, a schema registry controls how message formats evolve, Kafka Connect and Kafka Streams move and process data, and change data capture (CDC) feeds events from databases.\n\nThe production questions combine these: how to evolve a schema without breaking consumers, how to publish database changes reliably, and how to diagnose a hot partition or a lagging group.',
    keyPoints: [
      '**Retention** deletes old segments by time (`retention.ms`) or size (`retention.bytes`, per partition), whether or not consumers have read them. **Compaction** (`cleanup.policy=compact`) keeps at least the latest record per key; a `null` value (tombstone) marks a delete and is itself removed after `delete.retention.ms` (24 h default). Compaction suits changelogs and state; the active segment is never compacted.',
      '**Schema Registry** (a Confluent product, not part of Apache Kafka) stores versioned Avro, Protobuf or JSON Schema definitions; messages carry a schema id. Per-subject compatibility modes (`BACKWARD` by default, `FORWARD`, `FULL`, transitive variants) govern which versions it accepts. Under `BACKWARD`, adding an optional field or removing one is allowed, and consumers upgrade before producers.',
      '**Kafka Streams** is a client library, not a cluster: it provides stateless and stateful processing, windowing and joins, with local state stores backed by changelog topics and exactly-once processing within Kafka. **Kafka Connect** runs source and sink connectors, with converters, transforms and a dead-letter option for sinks.',
      '**CDC** with a tool such as Debezium reads a database\'s transaction log and publishes row changes to topics, avoiding polling and dual writes. The **transactional outbox** writes the event to an outbox table in the same transaction as the business change, and a relay (often CDC) publishes it, giving at-least-once delivery without a distributed transaction.',
      '**Replay** is possible because the log is retained: reset a group\'s offsets (with its consumers stopped) to a timestamp or the beginning to rebuild state. Consumers must be idempotent or write to a fresh target, and replay needs retention long enough, or compacted topics.',
      'A **hot partition** comes from skewed keys or one large tenant: one broker and one consumer carry the load while others idle. Remedies include a better or salted key (accepting per-key ordering loss), more partitions for future keys, or isolating the heavy key.',
      'Frequent production failures: a consumer lagging beyond retention (data lost), a broker disk filling, under-replicated partitions after a restart, and rebalance storms. Monitor lag, under-replicated and offline partitions, request latency, and disk usage.',
    ],
    pitfalls: [
      'Publishing to Kafka and writing to the database in the same code path with no outbox, so a crash between them leaves the two out of sync.',
      'Making an incompatible schema change, such as renaming or retyping a field, and breaking running consumers; set a compatibility mode and enforce it in CI.',
      'Assuming compaction removes old values immediately, or that it works without keys. Consumers can still read older values until a cleaning pass happens.',
      'Increasing partitions on a keyed topic without considering that the key-to-partition mapping changes, which breaks per-key ordering for existing keys.',
    ],
    interviewAngle:
      'Interviewers present a production scenario, such as lag growing on one partition, a schema change to a live topic, or keeping a search index in sync with a database, and ask for design and diagnosis. A strong answer picks retention or compaction by data meaning, uses outbox and CDC rather than dual writes, enforces schema compatibility, and names the metrics it would watch. Staff candidates add replay strategy, capacity planning and the operational cost of running Kafka versus a managed service.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'versions'], limitations: 'Retention, compaction and Connect checked against Kafka 4.0 documentation; Schema Registry against Confluent documentation. Hot-partition and operations advice is judgement, read for balance, not verified.', fingerprint: '615d386e952da0e6' },
  },
])
