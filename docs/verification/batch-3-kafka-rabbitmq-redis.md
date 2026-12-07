# Batch 3: Kafka, RabbitMQ and Redis

Date: 2026-12-07. Items: 12 primers, 6 open questions.

Method: every claim was read against the section named below. Documentation pages were fetched once and reused. The Kafka documentation describes 4.0 unless noted; the RabbitMQ and Redis pages are the "latest" versions (RabbitMQ 4.4, Redis 8.x), and version-specific statements were checked against the version notes on those pages. Reviewer: a model (`second-model`); no human has checked this batch.

## Sources

| # | Source | Section | Version |
|---|---|---|---|
| S1 | Kafka producer configs (https://kafka.apache.org/40/configuration/producer-configs/) | acks, enable.idempotence, max.in.flight.requests.per.connection, linger.ms, batch.size, delivery.timeout.ms, max.block.ms, compression.type, retries, partitioner.class, buffer.memory, transactional.id | Kafka 4.0 |
| S2 | Kafka consumer configs (https://kafka.apache.org/40/configuration/consumer-configs/) | session.timeout.ms, max.poll.interval.ms, max.poll.records, group.instance.id, partition.assignment.strategy, group.protocol, enable.auto.commit, isolation.level | Kafka 4.0 |
| S3 | Kafka broker configs (https://kafka.apache.org/40/configuration/broker-configs/) | unclean.leader.election.enable, min.insync.replicas, replica.lag.time.max.ms, default.replication.factor, replica.selector.class | Kafka 4.0 |
| S4 | Kafka topic configs (https://kafka.apache.org/40/configuration/topic-level-configs/) | cleanup.policy, delete.retention.ms, retention.ms, retention.bytes, min.insync.replicas | Kafka 4.0 |
| S5 | Kafka design documentation (https://kafka.apache.org/40/design/design/) | Message Delivery Semantics; Replication; Log Compaction; Efficiency; Consumer Position; Static Membership; Rebalance | Kafka 4.0 |
| S6 | KafkaProducer and KafkaConsumer Javadoc (https://kafka.apache.org/40/javadoc/org/apache/kafka/clients/producer/KafkaProducer.html, .../consumer/KafkaConsumer.html) | send(ProducerRecord, Callback); sendOffsetsToTransaction; class overview; Offsets and Consumer Position; Manual Offset Control; Detecting Consumer Failures; Multi-threaded Processing | Kafka 4.0 |
| S7 | Kafka 4.0 client source (https://github.com/apache/kafka/tree/4.0/clients/src/main/java/org/apache/kafka/clients/producer): KafkaProducer.doSend, BuiltInPartitioner, internals/Sender, internals/RecordAccumulator.insertInSequenceOrder; errors/TimeoutException, RecordTooLargeException, SerializationException, NotEnoughReplicasException | exception handling in doSend; partitionForKey; canRetry; sequence ordering | tag 4.0 |
| S8 | KIP-101, KIP-392, KIP-429, KIP-441, KIP-480, KIP-679, KIP-848, KIP-129, KIP-345, KIP-708 (cwiki.apache.org) | leader epoch; follower fetch; incremental rebalance; warmup replicas; sticky partitioner; producer defaults; new consumer protocol; Streams EOS; static membership; rack-aware standbys | see items |
| S9 | Kafka Streams documentation (https://kafka.apache.org/40/streams/developer-guide/config-streams/, .../streams/architecture/, .../streams/developer-guide/running-app/, .../streams/upgrade-guide/) | config table; State; State restoration during workload rebalance; versions of KIP-441, KIP-708, exactly_once_v2 | Kafka 4.0 |
| S10 | Kafka operations (https://kafka.apache.org/40/operations/basic-kafka-operations/, .../operations/monitoring/) | Managing consumer groups (LAG, reset offsets); adding partitions; UnderReplicatedPartitions, OfflinePartitionsCount | Kafka 4.0 |
| S11 | Kafka Connect user guide (https://kafka.apache.org/40/kafka-connect/user-guide/) | Error handling and dead letter queue (sink connectors) | Kafka 4.0 |
| S12 | Confluent Schema Registry: Schema evolution and compatibility (https://docs.confluent.io/platform/current/schema-registry/fundamentals/schema-evolution.html) and Schema Registry fundamentals | Compatibility types; Order of upgrading clients | current docs |
| S13 | Debezium: PostgreSQL connector, and "Reliable Microservices Data Exchange With the Outbox Pattern" (https://debezium.io/blog/2019/02/19/reliable-microservices-data-exchange-with-the-outbox-pattern/) | Overview (log-based capture); outbox in one transaction, at-least-once | current docs |
| S14 | RabbitMQ exchanges, AMQP 0-9-1 concepts (https://www.rabbitmq.com/docs/exchanges, https://www.rabbitmq.com/tutorials/amqp-concepts) | Exchange types; Default Exchange; Alternate Exchanges; Exchange-to-Exchange Bindings; headers exchange and x-match; queue properties; declaration and PRECONDITION_FAILED | RabbitMQ 4.4 |
| S15 | RabbitMQ publishers, confirms, reliability guide (https://www.rabbitmq.com/docs/publishers, /confirms, /reliability) | Unroutable Message Handling; When Will Published Messages Be Confirmed; Automatic Requeueing; Data Safety on the Publisher / Consumer Side; transactions "decrease throughput by a factor of 250"; confirm batching and latency | RabbitMQ 4.4 |
| S16 | RabbitMQ queues, classic queues, quorum queues, streams (https://www.rabbitmq.com/docs/queues, /classic-queues, /quorum-queues, /streams) | queue types and declaration; mirroring removed in 4.x; Poison Message Handling (delivery limit 20 from 4.0); Delayed Retry (4.3); When Not to Use Quorum Queues; "What is a Stream" | RabbitMQ 4.4 |
| S17 | RabbitMQ dead lettering, TTL, queue length limits, consumers, prefetch, alarms (https://www.rabbitmq.com/docs/dlx, /ttl, /maxlength, /consumers, /consumer-prefetch, /alarms) | dead-letter reasons and delayed retries; per-message TTL at queue head; default drop-head; Cancelling a Consumer; ordering; per-consumer prefetch; Alarms in Clusters | RabbitMQ 4.4 |
| S18 | RabbitMQ 3.9.0 release notes (GitHub release v3.9.0, and the 3.9 announcement discussion) | streams introduced as a queue type | 3.9 |
| S19 | Redis eviction, EXPIRE, transactions, UNLINK, KEYS, SCAN, latency (https://redis.io/docs/latest/develop/reference/eviction/, /commands/expire/, /develop/using-commands/transactions/, /commands/unlink/, /commands/keys/, /commands/scan/, /operate/oss_and_stack/management/optimization/latency/) | Eviction policies; Details (How Redis expires keys, refreshing); Errors inside a transaction; What about rollbacks; WATCH; scripts are transactional; UNLINK complexity; "Single threaded nature of Redis"; "Latency generated by fork" | Redis 8.x docs, features since noted |
| S20 | Redis persistence, replication, Sentinel, cluster specification, scaling (https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/, /replication/, /sentinel/, /reference/cluster-spec/, /scaling/) | RDB and AOF advantages and disadvantages; How durable is the append only file; Interactions between AOF and RDB; Allow writes only with N attached replicas; WAIT paragraph; Sentinel quorum vs majority, three boxes; Write safety, Availability; Key distribution model, hash tags; cluster-require-full-coverage | Redis 8.x docs |
| S21 | Redis distributed locks pattern, SET, EVAL intro, INCR, SET (https://redis.io/docs/latest/develop/clients/patterns/distributed-locks/, /commands/set/, /develop/programmability/eval-intro/, /commands/incr/) | single-instance lock and release script (DELEX from 8.4); Is the algorithm asynchronous; Pattern: rate limiter; keys passed as arguments | Redis 8.x docs |
| S22 | Kleppmann, How to do distributed locking (https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html) | efficiency vs correctness; Making the lock safe with fencing | 2016 article (not primary documentation; used for the fencing definition and the Redlock critique that the Redis page itself invites) |
| S23 | Nishtala et al., Scaling Memcache at Facebook, NSDI 2013 (https://www.usenix.org/system/files/conference/nsdi13/nsdi13-final170_update.pdf); Vattani et al., Optimal Probabilistic Cache Stampede Prevention, VLDB 2015 (https://www.vldb.org/pvldb/vol8/p886-vattani.pdf) | Section 2 (delete on write because deletes are idempotent), 3.2.1 Leases; abstract and Section 5 (XFetch) | papers |
| S24 | Amazon ElastiCache caching strategies (https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/Strategies.html) and Redis Bloom filter docs (https://redis.io/docs/latest/develop/data-types/probabilistic/bloom-filter/) | Lazy loading; Write-through; Adding TTL; Bloom filter (no false negatives) | current docs |
| S25 | RFC 6265 section 6.1; RFC 7519 sections 1 and 4.1.4; OWASP Session Management Cheat Sheet; Redis ACL page and TLS page; IETF draft-ietf-httpapi-idempotency-key-header-09 section 2.2 | cookie limits; self-contained token and exp; renew session id after privilege change, cookie attributes; ACLs and TLS since Redis 6; key uniqueness and reuse with a different payload | as named |

## Items

### primer:kafka/architecture-replication
- Claims checked: ISR definition and `replica.lag.time.max.ms` default 30 s, plus controller-session condition — Documented, S5 Replication, S3 — corrected (the primer named only the lag condition). Producers write to the leader, followers fetch like consumers, fetch from followers since 2.4 — Documented, S8 KIP-392, S3 `replica.selector.class`; version 2.4 from the Kafka downloads page listing — confirmed. High watermark and committed messages — Documented, S5 Replication, S8 KIP-101 — confirmed. Leader epoch used for truncation — Documented, S8 KIP-101 — corrected (truncation was compared with offsets alone; KIP-101 compares it with truncating to the high watermark). Unclean leader election default false — Documented, S3 — confirmed. RF 3, `min.insync.replicas=2`, `acks=all` and the `NotEnoughReplicas` effect — Documented, S5, S4, S7 — confirmed. KRaft only in 4.x, ZooKeeper removed in 4.0 — Documented, S3 `process.roles`, S5 — confirmed. Page cache, sequential I/O, zero-copy — Documented, S5 Efficiency — confirmed, and the TLS exception was added. Partition count cannot be reduced, adding partitions changes key mapping — Documented, S10 — corrected ("hard to reduce" became "cannot reduce").
- Judgement and guidance reviewed: interview angle and pitfalls read for balance; no changes.
- Code: none.
- Changes: ISR definition; leader-epoch wording; removed the unsupported claim that KRaft "scales partition counts and controller failover better"; zero-copy and TLS; `acks=all` qualifier on the `min.insync.replicas` pitfall; partition reduction.
- Not verified: none left in the text.
- Review record: reviewed, method docs, checks claims and versions.

### primer:kafka/producers
- Claims checked: `acks` meanings and defaults — Documented, S1 — confirmed. Defaults `acks=all` and idempotence from 3.0 — Documented, S8 KIP-679, S6 class overview — confirmed. `batch.size`/`linger.ms` batching, compression types — Documented, S1 — confirmed; the `linger.ms` default of 5 ms in 4.0 (0 before) was added — S1. Partitioner (key hash, sticky for null keys) — Documented, S1 `partitioner.class`, S7 BuiltInPartitioner — confirmed. Idempotence with up to five in-flight requests, single-session scope — Documented, S1, S6 — confirmed. Asynchronous send, `delivery.timeout.ms`, `max.block.ms` — Documented, S1, S6 — confirmed, with a correction: serialization errors and interrupts are thrown from `send`, while API errors are returned through the callback and the future (S7 doSend).
- Judgement and guidance reviewed: pitfalls and interview angle read; the transactions remark was tightened (a transactional read-process-write loop, not "transactions" in general).
- Code: none.
- Changes: `linger.ms` default; error delivery from `send`; resend remark.
- Not verified: none left in the text.
- Review record: reviewed, method docs, checks claims and versions.

### primer:kafka/consumers
- Claims checked: one consumer per partition per group, separate groups read independently — Documented, S5 Consumer Position. Rebalance triggers and the `poll` liveness rule — Documented, S6 Detecting Consumer Failures and subscribe notes, S2 — confirmed; "added partitions" replaced the vague "metadata changes". Eager protocol stops the group, cooperative moves only changed partitions — Documented, S8 KIP-429 (2.4.0) — confirmed. Static membership — Documented, S5 Static Membership, S2 `group.instance.id` — confirmed. KIP-848 GA in 4.0, opt-in via `group.protocol` — Documented, S8 KIP-848, S2 (default `classic`) — corrected to name the setting. Committed offset is the next offset to read; auto-commit and at-least-once rules — Documented, S6 Offsets and Consumer Position, Manual Offset Control; commit-before-processing gives at-most-once — S5 Message Delivery Semantics — confirmed. Lag definition — Documented, S10 (kafka-consumer-groups output) — confirmed. Thread safety — Documented, S6 Multi-threaded Processing — confirmed.
- Judgement and guidance reviewed: pitfalls and interview angle read for balance.
- Code: none.
- Changes: rebalance trigger wording; KIP-848 opt-in.
- Not verified: none left in the text.
- Review record: reviewed, method docs, checks claims and versions.

### primer:kafka/delivery-semantics
- Claims checked: three semantics, idempotent producer, transactions, `read_committed`, scope of exactly-once — Documented, S5 Message Delivery Semantics, S2 `isolation.level` — confirmed. `sendOffsetsToTransaction` — Documented, S6 — confirmed. Kafka Streams `exactly_once_v2` — Documented, S9 `processing.guarantee`, upgrade guide (3.0.0 rename) — confirmed. Dead-letter option for Connect sinks — Documented, S11 — confirmed.
- Judgement and guidance reviewed: ordering consequences of retry topics, bounded retries, poison messages, dedup in the same transaction as the effect: read for balance, reasonable and stated with their trade-offs. Not verified against a source (no official Kafka description of retry-topic designs exists).
- Code: none.
- Changes: none.
- Not verified: the retry-topic design is design judgement, not documented behaviour.
- Review record: reviewed, method docs, checks claims and versions; limitations name the judgement parts.

### primer:kafka/ecosystem-operations
- Claims checked: retention by time or size regardless of consumption — Documented, S4 — confirmed (`retention.bytes` is per partition, added). Compaction keeps at least the last value per key; active segment not compacted; tombstone removed after `delete.retention.ms` (24 h) — Documented, S5 Log Compaction, S4 — corrected (the primer said the tombstone "deletes that key after" the delay; the tombstone itself is what is removed). Schema Registry versioned schemas, schema id in messages, compatibility types, BACKWARD upgrade order and allowed changes — Documented, S12 — confirmed; attributed to Confluent (not part of Apache Kafka), and "checked at registration" was reworded because the page excerpts read did not state when the check runs. Streams is a library, state backed by compacted changelog topics — Documented, S9 architecture — confirmed. Connect converters, transforms and sink DLQ — Documented, S11 — confirmed. CDC reads the transaction log; outbox in the same transaction, at-least-once — Documented, S13 — confirmed. Replay by offset reset needs inactive consumers — Documented, S10 — corrected. Partition increase changes key mapping — Documented, S10 — confirmed. Monitoring under-replicated and offline partitions — Documented, S10 monitoring — confirmed.
- Judgement and guidance reviewed: hot-partition remedies and the failure list: read for balance.
- Code: none.
- Changes: tombstone wording; Schema Registry attribution and compatibility wording; reset requires stopped consumers; `retention.bytes` per partition.
- Not verified: none left in the text.
- Review record: reviewed, method docs, checks claims and versions.

### primer:rabbitmq/routing-topology
- Claims checked: four exchange types, topic wildcards, headers `x-match` — Documented, S14 Exchange Types and headers exchange — confirmed. Default exchange — Documented, S14 Default Exchange — confirmed. Unroutable messages dropped unless `mandatory` or an alternate exchange — Documented, S15 Unroutable Message Handling, S14 Alternate Exchanges — confirmed. Exchange-to-exchange bindings — Documented, S14 — confirmed. Redeclaration with different arguments fails with `PRECONDITION_FAILED` — Documented, S14/S16 — confirmed. Queue types; classic mirroring removed in 4.x — Documented, S16 — confirmed. Auto-delete and exclusive queue semantics — Documented, S14/S16 — confirmed.
- Judgement and guidance reviewed: pitfalls (key scheme design, one queue per subscriber) and interview angle read; no change.
- Code: none.
- Changes: none.
- Not verified: none.
- Review record: reviewed, method docs, checks claims and versions.

### primer:rabbitmq/reliability
- Claims checked: manual acks, requeue and `redelivered` — Documented, S15 confirms; auto-ack unsafe — confirmed. Publisher confirms timing for durable and quorum queues; asynchronous and batched; transactions far slower (factor of 250 in the docs) — Documented, S15 — confirmed. Durable queue plus persistent message — Documented, S15 reliability guide — confirmed. Persistent messages are written in batches, confirm latency up to a few hundred ms — Documented, S15 — confirmed. Prefetch — Documented, S17 consumer-prefetch — corrected (the primer tied a value of 1 to "ordering"; the documentation does not say that, so the sentence now speaks only of fairness and throughput). Dead-letter reasons — Documented, S17 dlx — corrected (queue-level expiry of the whole queue is not dead-lettered; the primer said "queue TTL"). Quorum queues: Raft, majority, always persist, delivery limit — Documented, S16 — confirmed. Retry designs — Documented/Judgement: the TTL cycle is described in S17 dlx (Delayed Retries); native delayed retry for quorum queues from 4.3 added — S16. Per-message TTL is checked at the head of the queue — Documented, S17 ttl — confirmed.
- Judgement and guidance reviewed: pitfalls and interview angle read for balance.
- Code: none.
- Changes: prefetch sentence; dead-letter reason wording; native delayed retry.
- Not verified: none left in the text.
- Review record: reviewed, method docs, checks claims and versions.

### primer:rabbitmq/messaging-models
- Claims checked: competing consumers and ordering after redelivery — Documented, S17 queues ordering ("When messages can be reordered") — confirmed. At-least-once with acks — Documented, S15 reliability guide — confirmed. Broker features (per-message TTL, priorities, dead-lettering) — Documented, S16/S17 — confirmed. Streams non-destructive reads and replay; introduced in 3.9 — Documented, S16 streams, S18 — confirmed. Kafka retained log, per-partition ordering, parallelism capped by partitions — Documented, S5 — confirmed.
- Judgement and guidance reviewed: when to choose a broker or a log, backpressure comparison, interview angle: balanced, states trade-offs; read, not verified.
- Code: none.
- Changes: none.
- Not verified: none in the factual parts.
- Review record: reviewed, method docs, checks claims and versions.

### primer:redis-caching/data-structures-expiry
- Claims checked: core types and O(log N) sorted-set operations — Documented, S19 data types and command pages — confirmed, with the range-result term added. Single-threaded command execution; slow commands and fork latency — Documented, S19 latency — confirmed. MULTI/EXEC isolation, no rollback, WATCH, scripts transactional — Documented, S19 transactions — confirmed. `KEYS` warning, `SCAN`, `UNLINK` asynchronous — Documented, S19 — confirmed. Lazy plus active expiry; overwrite clears TTL — Documented, S19 EXPIRE — corrected (`KEEPTTL` exception). Eviction policies, default `noeviction`, volatile policies behave like noeviction without TTLs, approximated LRU/LFU — Documented, S19 eviction (default from the `maxmemory-policy noeviction` line of redis.conf, 8.0 tag) — corrected (the list ended with "and `random`"; `allkeys-random` named, `maxmemory` default added). Cluster keys in one slot, keys passed explicitly to scripts — Documented, S20 hash tags, S21 EVAL intro — confirmed.
- Judgement and guidance reviewed: big-key remark, pitfalls and interview angle.
- Code: none.
- Changes: sorted-set complexity wording; `KEEPTTL`; eviction list and defaults.
- Not verified: the general statement that a huge hash or list is slow to read and replicate rests on command complexity (O(N)), not on a documentation sentence; it is low risk and stated as a tendency.
- Review record: reviewed, method docs, checks claims and versions.

### primer:redis-caching/caching-patterns
- Claims checked: cache-aside (lazy loading) steps and stale-data disadvantage — Documented, S24 Lazy loading — confirmed. Delete on write rather than update, because deletes are idempotent — Documented, S23 Scaling Memcache section 2 — corrected (the stated reason was "avoids writing a stale computed value"). Write-through costs write latency — Documented, S24 Write-through — confirmed. TTL as backstop — Documented, S24 Adding TTL — confirmed. Stale set race and lease-based stampede protection — Documented, S23 section 3.2.1 — confirmed. Probabilistic early refresh — Documented, S23 Vattani et al. (XFetch) — confirmed. Bloom filter gives no false negatives — Documented, S24 — confirmed.
- Judgement and guidance reviewed: write-behind (defined by the pattern, loss on cache failure follows from it; no primary source read), jitter, warm-up, hot-key mitigations and the pitfalls: reasonable, read for balance, not verified.
- Code: none.
- Changes: delete-versus-update rationale.
- Not verified: write-behind semantics and the avalanche and hot-key mitigations have no primary source in this batch; they are presented as practice.
- Review record: reviewed, method docs, checks claims and references; limitations say the pattern advice is judgement.

### primer:redis-caching/persistence-ha
- Claims checked: RDB fork and copy-on-write, loss since last snapshot — Documented, S20 persistence, S19 latency — confirmed. AOF fsync policies; `everysec` is the default and loses about a second — Documented, S20 How durable is the append only file — confirmed. AOF used at restart when both enabled — Documented, S20 Interactions between AOF and RDB — confirmed. Asynchronous replication, `WAIT` does not make the system consistent — Documented, S20 replication introduction — confirmed. Sentinel quorum for detection, majority for failover, at least three in independent failure domains — Documented, S20 Sentinel — confirmed and used to correct the pitfall (the primer said "two or four" Sentinels need an odd count; the documentation says at least three, and a majority must be reachable). Cluster 16384 slots, CRC16, redirections, same-slot rule — Documented, S20 cluster specification — confirmed. `min-replicas-to-write` bounds the loss window — Documented, S20 replication — confirmed.
- Judgement and guidance reviewed: pitfalls on memory headroom and restore testing, interview angle: read; the remark that a restart after long uptime can be slow is judgement (S20 states only that RDB restarts faster than AOF).
- Code: none.
- Changes: default and loss wording for `everysec`; Sentinel count and failure-domain wording.
- Not verified: none in the factual parts.
- Review record: reviewed, method docs, checks claims and versions.

### primer:redis-caching/locks-limits-idempotency
- Claims checked: `SET key token NX PX ttl` and conditional release — Documented, S21 distributed locks — confirmed; `DELEX key IFEQ` from Redis 8.4 added. Lease expiry and the need for fencing tokens; Redlock lacks a token — Documented/article, S21, S22 — confirmed. Redlock timing and clock-drift assumptions — Documented, S21 Is the algorithm asynchronous — confirmed. Atomic rate-limit check — Documented, S21 INCR Pattern: rate limiter — corrected (the primer said an "atomic `INCR` with an expiry set on the first increment"; the documentation says `INCR` then a client-side `EXPIRE` has a race that leaks the key, fixed with a Lua script or MULTI). Idempotency key uniqueness and rejection of a reused key with a different payload — Documented, S25 draft section 2.2.
- Judgement and guidance reviewed: rate-limit algorithm comparison (fixed window allows about double across a boundary; sliding window and token bucket properties) is derived from the definitions, not from a source; in-progress state and fail-open versus fail-closed are design guidance.
- Code: none.
- Changes: `DELEX`; rate-limiter atomicity wording.
- Not verified: rate-limit algorithm properties (derivable, no source read).
- Review record: reviewed, method docs, checks claims and versions; limitations name the algorithm comparison.

### kafka-operations-008
- Claims checked: state stores are caches of compacted changelog topics, restored by replay, from the checkpoint when local state exists, from the start otherwise — Documented, S9 architecture and running-app — confirmed. `num.standby.replicas` default 0, standbys cost local storage and reduce failover time — Documented, S9 config — confirmed. KIP-441 behaviour (active task only on instances within `acceptable.recovery.lag`, warmup replicas, `max.warmup.replicas` default 2, probing rebalances) — Documented, S9 config, S8 KIP-441, upgrade guide 2.6.0 — confirmed. Static membership and session timeout — Documented, S5 Static Membership, S2 — confirmed (note: the version row said "Kafka Streams 2.3+"; the 2.3 requirement belongs to the client, so the row now says Apache Kafka clients). Rack-aware standbys with `rack.aware.assignment.tags` and `client.tag.` — Documented, S9 config, upgrade guide 3.2.0 (KIP-708) — confirmed; the need to set `client.tag.` per instance was added. EOS: updates in changelog and offsets in one transaction, aborted updates skipped, local state not reusable after an unclean shutdown — Documented, S8 KIP-129 "Uncleanly shutting down a task"; Streams consumers default to `read_committed` under exactly-once (S9 config) — corrected (the item claimed the restore consumer reads read_committed; the documentation shows the default for Streams consumers, not a restore-specific statement).
- Judgement and guidance reviewed: rubric, red flags, follow-ups and production implications read for balance; the trade-offs (double disk, slower rollouts, restore traffic on brokers) are reasonable and stated.
- Code: none (no code in the item).
- Changes: checkpoint wording; `client.tag.`; read-committed wording; version row; references now carry locators and four sources (architecture, running Streams applications, KIP-129).
- Not verified: behaviour in Kafka releases after 4.0 (a search result mentioned a 4.4 option for transactional state stores that changes EOS crash handling; not read from the documentation, so the item states 4.0 behaviour only).
- Review record: reviewed, method docs, checks claims, references, versions, explanation, rubric.

### kafka-producers-008
- Claims checked: order of steps in `send` (metadata wait, serialization, partition choice, size check, append) — Documented, S7 doSend — confirmed. Where `send` blocks and `max.block.ms` — Documented, S1, S6 — confirmed. Which errors are thrown — Documented, S7 doSend catch clauses and the exception class hierarchy — corrected: `TimeoutException` (metadata or buffer wait) and `RecordTooLargeException` derive from `ApiException`, which `doSend` catches, calls the callback with, and returns as a failed future; only `SerializationException` (a `KafkaException`) and interrupts are thrown. The Javadoc `@throws` list still names the timeout, so the Javadoc and the source differ. Sticky partition changes after about `batch.size` bytes, murmur2 key hash — Documented, S1 `partitioner.class`, S7 BuiltInPartitioner — corrected ("when a batch is full"). Sender thread, batching per broker, `max.in.flight` — Documented, S6 class overview, S1 — confirmed. Idempotent producer: producer id and sequence number (the unsupported "epoch" was removed) — Documented, S5 — confirmed. Leader append, `acks=all` waits for ISR, `min.insync.replicas` rejection — Documented, S5 Replication, S4 — confirmed. `NotEnoughReplicasException` is retriable — Documented, S7 — confirmed. `delivery.timeout.ms` counted from when `send()` returns — Documented, S1 — corrected. Callbacks per partition in order, generally on the I/O thread — Documented, S6 send Javadoc — confirmed (wording "generally"). Follow-up on in-flight retries: later batches rejected out of sequence, retried; reenqueue in sequence order; duplicate sequence acknowledged without appending — Documented, S7 Sender.canRetry comment and `insertInSequenceOrder`, `DUPLICATE_SEQUENCE_NUMBER` branch — confirmed.
- Judgement and guidance reviewed: rubric, red flags, production implications and outbox advice read for balance.
- Code: none.
- Changes: explanation, model answer and rubric corrected for error delivery; `delivery.timeout.ms` anchor; sticky partition wording; references now include the producer configs and the source.
- Not verified: the book locator (Kafka: The Definitive Guide, chapter 3) was not checked; it carries no claim that the text depends on.
- Review record: reviewed, method docs, checks claims, references, versions, explanation, rubric.

### rabbitmq-models-006
- Claims checked: acks, confirms and quorum queues give at-least-once — Documented, S15 reliability guide (acknowledgements guarantee at-least-once; retransmission can duplicate; consumers must deduplicate or be idempotent) — confirmed. Sources of duplicates — Documented, S15 reliability guide, confirms — confirmed. `redelivered` flag meaning — Documented, S15 reliability guide — confirmed. Kafka exactly-once scope — Documented, S5 — confirmed. Version row for RabbitMQ 3.x and 4.x — confirmed.
- Judgement and guidance reviewed: inbox pattern requirements (stable id, one transaction, ack after commit, retention window), alternatives and follow-ups: sound and balanced; no change to content.
- Code: none.
- Changes: reference locators added.
- Not verified: the Kleppmann chapter locator was not checked against the book.
- Review record: reviewed, method docs, checks claims, references, versions, explanation, rubric.

### rabbitmq-reliability-007
- Claims checked: wait queues per delay tier because TTL expiry happens at the head — Documented, S17 ttl — confirmed. Native delayed retry for quorum queues — Documented, S16 Delayed Retry, S17 dlx — added as "from RabbitMQ 4.3". Cancelling a consumer does not requeue in-flight deliveries; closing the channel does — Documented, S17 consumers, S15 confirms — confirmed. Quorum delivery limit 20 from 4.0; dropped or dead-lettered at the limit — Documented, S16 — confirmed; the 4.3 change (explicit nacks no longer count) was added to the versions and the follow-up, which previously implied that a requeue never spends an attempt. Requeue position — Documented, S17 queues ordering — corrected ("keep their place near the head" became "return toward the head, a quorum queue puts them at the front"; dead-lettered messages were also dropped from that comparison). `x-max-length` default overflow drops from the head — Documented, S17 maxlength — confirmed. Disk and memory alarms block publishers cluster-wide, not consumers — Documented, S17 alarms — confirmed. Backlog size 2 h x 50,000/h = 100,000 messages — arithmetic, confirmed.
- Judgement and guidance reviewed: failure classification, circuit breaker, idempotency key and sent-log, residual-risk follow-up: balanced.
- Code: none.
- Changes: native delayed retry and version row; requeue wording; follow-up key point and model answer; references with locators plus queue length limits and consumers.
- Not verified: none in the text.
- Review record: reviewed, method docs, checks claims, references, versions, explanation, rubric.

### redis-locks-006
- Claims checked: a stateless token stays valid until its expiry — Documented, S25 RFC 7519 sections 1 and 4.1.4 — confirmed. Cookie size limit — Documented, S25 RFC 6265 section 6.1 (user agents must support at least 4096 bytes per cookie) — corrected to the RFC wording. Session store with TTL refresh; one write per refresh reaching replication and AOF — Documented, S19 EXPIRE, S20 replication — confirmed. Eviction versus a store, separate instance for cache and persistent keys — Documented, S19 eviction — confirmed. Asynchronous replication can lose recent writes on failover — Documented, S20 — confirmed. New session id at login, Secure, HttpOnly and SameSite — Documented, S25 OWASP (Renew the Session ID After Any Privilege Level Change; cookie attributes) — confirmed. ACL users and TLS from Redis 6.0 — Documented, S25 ACL and TLS pages (TLS needs a build option) — confirmed.
- Judgement and guidance reviewed: JWT versus session trade-off, hybrid design, sliding-expiration cost and threshold refresh, failure modes: balanced.
- Code: none.
- Changes: cookie limit sentence; references with locators plus RFC 6265 and the replication page.
- Not verified: none in the text.
- Review record: reviewed, method docs, checks claims, references, versions, explanation, rubric.

### redis-ha-006
- Claims checked: asynchronous replication, last failover wins, no merge — Documented, S20 cluster spec Write safety — confirmed. Majority side available after node timeout plus a failover of one to two seconds — Documented, S20 Availability — confirmed. Minority-side master refuses writes after the node timeout, writes lost up to that point, larger window on the minority side, brief refusal after healing — Documented, S20 Write safety — confirmed; the post-healing refusal was added to the explanation. `WAIT` and `min-replicas-to-write` with `min-replicas-max-lag` semantics — Documented, S20 replication — confirmed. `cluster-require-full-coverage` (default yes) and `cluster-allow-reads-when-down` — Documented, S20 scaling — confirmed. Replica placement rubric item — corrected: it said zone B ends with no master, but M2 stays in zone B; after the failover zone C holds no master (M3 returns as a replica) and zone A holds two.
- Judgement and guidance reviewed: mitigations and business framing, follow-up on `min-replicas-to-write 1` and `min-replicas-max-lag 5`: balanced.
- Code: none.
- Changes: replica-placement rubric text; post-healing note in the explanation.
- Not verified: none in the text.
- Review record: reviewed, method docs, checks claims, references, versions, explanation, rubric.

## Unverified
- Write-behind caching semantics, avalanche and hot-key mitigations (primer:redis-caching/caching-patterns): presented as practice; no primary source read. The primer stays `reviewed` with a limitation that says so.
- Retry-topic and dead-letter topology (primer:kafka/delivery-semantics): design judgement.
- Rate-limit algorithm properties (primer:redis-caching/locks-limits-idempotency): derivable from the definitions; no source read.
- Book locators (Kafka: The Definitive Guide, Designing Data-Intensive Applications, Release It!): not checked against the books.
- Kafka Streams crash handling under exactly-once after 4.0 (kafka-operations-008): only 4.0 behaviour was read from documentation.
- Schema Registry timing of the compatibility check: the text no longer states it.

## Coordinator check

The coordinating reviewer re-read these sources and compared them with this record:

- **RabbitMQ quorum queues page (version 4.4):**
  - Confirmed that delayed retry is available from 4.3.
  - Confirmed that explicit returns stop counting toward the delivery limit from 4.3.
  - Confirmed that the default delivery limit is 20 from 4.0.
- **RabbitMQ queues page:**
  - It says that a quorum queue requeues at the front *when a delivery limit is set*.
  - `rabbitmq-reliability-007` said this of every quorum queue. Its rubric now names the condition, and its fingerprint was taken again.
- **Kafka 4.0 `KafkaProducer.doSend`:** the record's account matches how the method handles exceptions. An `ApiException`, which includes timeouts and oversized records, completes the callback and the returned future. A `SerializationException` and an interrupt are thrown.

The other corrections were accepted on the evidence recorded above. They were not re-fetched.
