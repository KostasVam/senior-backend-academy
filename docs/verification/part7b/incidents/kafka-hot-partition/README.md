# Verification: incident-kafka-hot-partition

Part 7B, P7B.4 (Wave 1). Incident file: `src/content/incidents/kafka-hot-partition.ts` (`rev: 1`, written as a draft; since reviewed, see its `review` block). Run on 2026-12-12.

## What was run

| Item    | Version                                                                                                           |
| ------- | ----------------------------------------------------------------------------------------------------------------- |
| Broker  | Docker image `apache/kafka:4.1.0` (`kafka-topics --version`: 4.1.0), single-node KRaft, container `p7b-hot-kafka` |
| Python  | CPython 3.11.2, temporary venv outside the repository                                                             |
| Clients | confluent-kafka 2.16.2 (librdkafka 2.16.0), kafka-python 3.0.13 (used only for its murmur2 function)              |
| Host    | Windows 11, 6 cores; consumers and producer ran on the host against `localhost:29092`                             |

The broker was started as in `experiments/kafka/README.md` (exp 7 variant), with one listener that is reachable from both the host and the container:

```
docker run -d --name p7b-hot-kafka -p 29092:29092 -e KAFKA_NODE_ID=1 -e KAFKA_PROCESS_ROLES=broker,controller \
 -e KAFKA_LISTENERS=PLAINTEXT://:29092,CONTROLLER://:9093 -e KAFKA_ADVERTISED_LISTENERS=PLAINTEXT://localhost:29092 \
 -e KAFKA_CONTROLLER_LISTENER_NAMES=CONTROLLER -e KAFKA_CONTROLLER_QUORUM_VOTERS=1@localhost:9093 \
 -e KAFKA_LISTENER_SECURITY_PROTOCOL_MAP=CONTROLLER:PLAINTEXT,PLAINTEXT:PLAINTEXT \
 -e KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR=1 -e KAFKA_TRANSACTION_STATE_LOG_REPLICATION_FACTOR=1 \
 -e KAFKA_TRANSACTION_STATE_LOG_MIN_ISR=1 -e KAFKA_GROUP_INITIAL_REBALANCE_DELAY_MS=0 apache/kafka:4.1.0
python -m venv <tmp>/hotvenv && <tmp>/hotvenv/Scripts/python -m pip install confluent-kafka kafka-python
<tmp>/hotvenv/Scripts/python -u docs/verification/part7b/incidents/kafka-hot-partition/exp-hot-partition.py > docs/verification/part7b/incidents/kafka-hot-partition/exp-hot-partition.out.txt
```

The container and its volumes were removed afterwards.

Files:

- `exp-hot-partition.py`: the orchestrator. It runs `kafka-topics`, `kafka-consumer-groups --describe`, `kafka-console-producer` and `kafka-console-consumer` inside the container through `docker exec`.
- `producer.py`: produces skewed telemetry, with `partitioner=murmur2_random` and optional salting.
- `consumer.py`: the Python aggregator, with a fixed service time per record enforced by pacing.
- `exp-hot-partition.out.txt`: the full observed output of the run the incident cites.

An earlier run used a pacing loop that lost time on Windows sleeps, so its consumers reached only about 200 to 340 records per second instead of 400. The mechanism was the same: the hot partition's lag grew in every phase. That run was discarded and the consumer fixed (`next_free` is no longer reset after an overslept record). The file above is the second run.

## Observed results (`exp-hot-partition.out.txt`)

| Part | Claim                                                                      | Observed                                                                                                                                                                                                                                                        |
| ---- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A    | Keyed records are placed by murmur2 of the key, modulo the partition count | Java console producer (default partitioner), murmur2 computed in Python, kafka-python's murmur2 and confluent-kafka `murmur2_random` agree for 6 keys. confluent-kafka's default (`consistent_random`, CRC32) puts 5 of the 6 keys elsewhere (t-017: 2 vs 4).   |
| B    | One tenant with 60% of 1,000 records/s makes one partition hot             | Partition 2 takes in 645 to 654 records/s; the other five take in 34 to 122.                                                                                                                                                                                    |
| B    | Its single owner caps it; adding consumers does not help                   | Lag change of partition 2: +250/s with 3 consumers, +215/s with 6, +230/s with 7. Consumed 404, 434 and 416/s, against a cap of 400/s per consumer (offset deltas over about 23 s, with 5 s auto-commits). Lag 14,948 at 50 s, 22,655 at 77 s, 39,502 at 149 s. |
| B    | Assignment                                                                 | Range: with 3 consumers agg-2 owns partitions 2 and 3; with 6 consumers each owns one; the 7th, agg-7, is `assigned []`.                                                                                                                                        |
| B    | Co-owned cold partition                                                    | With 3 consumers, partition 3 (shared with the hot partition 2) was consumed at 32 of 50/s (lag +18/s), while partitions owned by other consumers kept up.                                                                                                      |
| C    | Key frequency                                                              | Partition 2 sample: t-017 is 2,761 of 3,000 (92.0%). Partition 3: three tenants at about 33% each. The producer's own count is t-017 at 90,096 of 150,000 (60.1%).                                                                                              |
| D    | Adding partitions does not split a key and remaps others                   | 6 to 12 partitions: t-017 stays on partition 2; 17 of 24 tenant keys move to a new partition.                                                                                                                                                                   |
| E    | Salting levels the load                                                    | t-017 keyed as `t-017#<crc32(device) mod 12>`: buckets land on all 6 partitions (3 buckets collide on partition 4). With 6 consumers every partition's lag change is +4 to +12/s.                                                                               |

These are labelled **observed** in the incident (exhibit `local-repro`). Scale differs from production by design: 6 partitions, 1,000 records/s, 400 records/s per consumer.

## Production numbers: synthetic but consistent

Every production number is derived in `../incident-kafka-hot-partition-consistency.py` from one model, and the script checks each exhibit and text figure against it (output in `../incident-kafka-hot-partition-consistency.out.txt`, 110 checks).

- **Model.** 24 partitions; 12 pods with range assignment; 2,000 records/s per Python process (0.5 ms per record); background of 9,600 records/s spread evenly (400 per partition); t-4413 goes from 480 to 4,800 records/s at 06:00.
- **Hot partition.** Its rate is the hot tenant's traffic plus its share of the background: 4,800 + 400 = 5,200 records/s.
- **Lag growth** is arrival minus service: 5,200 − 1,750 = +3,450/s on partition 5, and 400 − 250 = +150/s on the co-owned partition 4. The 250/400 share served on partition 4 is modelled on the observed 32/50 in part B.
- **Key placements are real.** t-4413 is on partition 5 with 24 and with 48 partitions. Its 8 buckets land on partitions 20, 4, 2, 16, 23, 9, 18 and 10. The 66 background tenants on partition 5 and the 84 on partition 4 are counted with murmur2 over t-0001 to t-1800. Of the 1,801 tenant keys, 927 move when the topic goes from 24 to 48 partitions.

Two figures in `after-add-partitions` are **illustrative** and not derived: 18,940 device-state rows with decreasing seq, and 312 alarm flaps. Their bounds are derived: 70 affected tenants, and backlogs of about 24 and 79 minutes.

Review round 1 (independent model, fix-then-accept), applied:

- The gateway is stated to be a Java producer with the default partitioner. Any Python producer of these keys must set `murmur2_random`, because librdkafka's default (CRC32) puts t-4413 on partition 15.
- Production captions carry "Exhibit data: synthetic but consistent", and the two unverified counts are marked illustrative.
- Rollup partials are stored per (tenant, minute, bucket) with replace semantics and summed at read, so redelivery cannot double-count.
- The second and third largest tenants are cut to about 30 records/s, so their partitions stay inside the 389 to 412 band.
- The add-partitions lag is recomputed for 12 pods (the owner of partition 5 then owns partitions 4 to 7): 12,330,100 at 07:00.
- `pod-cpu` substitutes for `partition-rates`.

## Sources (fetched 2026-12-12)

- Kafka producer configs, https://kafka.apache.org/42/configuration/producer-configs/: if no partition is given and a key is present, the partition is chosen "based on a hash of the key"; records without a key use the sticky partition. The page does not name the hash.
- murmur2 itself is named in `BuiltInPartitioner` (Kafka source) and in librdkafka's description of `murmur2_random` ("Java Producer compatible Murmur2 hash of key"). Part A confirms it empirically.
- librdkafka CONFIGURATION.md, https://github.com/confluentinc/librdkafka/blob/master/CONFIGURATION.md: `partitioner` defaults to `consistent_random` ("CRC32 hash of key").
- Kafka design, https://kafka.apache.org/42/design/design/: each partition "is consumed by exactly one consumer within each subscribing consumer group at any given time"; semantic partitioning by key.
- Kafka basic operations, https://kafka.apache.org/42/operations/basic-kafka-operations/:
  - the `kafka-consumer-groups --describe` columns (CURRENT-OFFSET, LOG-END-OFFSET, LAG, CONSUMER-ID);
  - "adding partitions doesn't change the partitioning of existing data"; with `hash(key) % number_of_partitions`, keys may be shuffled.
- KIP-480 (sticky partitioner, records with a null key) and KIP-794 ("do not affect partitioning for keyed messages").

## Not done, and limits

- **Links.** The incident schema has no related-resource field. The places that link to incidents all sit in items whose review fingerprints would break if edited:
  - the `consistent-hashing` visualizer's `apply`;
  - the `hot-partitions` concept's `assessments`;
  - lessons such as `distributed-hot-partitions`.

  So links were left to the P7B.6 integration package, which added them. Intended targets:
  - `consistent-hashing` (visualizer);
  - questions `kafka-consumers-008`, `kafka-consumers-004`, `kafka-operations-002` and `sysdesign-modeling-001`;
  - lesson `distributed-hot-partitions`;
  - concepts `hot-partitions` and `hash-partitioning`;
  - concept `python-concurrency-models` and lesson `python-asyncio`, for the point that threads do not raise CPU-bound throughput.

- **Overlap with `kafka-consumers-008`.** The question asks the learner to read one per-partition table. The incident adds:
  - the investigation (describe, rates, key sample, decoys);
  - the co-owned partition;
  - the downstream consequences of each remedy: additive rollups, seq-guarded state, per-device order, and random versus device-bucket salting;
  - the backlog drain plan.
- **No leadership block.** Its stakeholder and communication content would largely repeat the existing leadership pilot.
- **Production setup not run.** The production cluster (Kafka 3.8, 3 brokers) and the PostgreSQL writes were not reproduced. The local consumer's service time is enforced by pacing, standing in for CPU-bound work.
- **Review.** Written before review. The incident was later reviewed and re-reviewed by an independent model and marked `reviewed` with a fingerprint; no human review.
