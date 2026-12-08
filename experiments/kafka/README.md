# Kafka experiments behind the consumer-group and delivery-semantics visualizers

Run on 2026-12-08, Docker image `apache/kafka:4.1.0` (Kafka 4.1.0, single-node KRaft, plain `docker run -d --name sba-kafka apache/kafka:4.1.0`; clients run inside the container). Exp 7 used a second container with an advertised listener `localhost:19092` so a proxy could sit in the path:

```
docker run -d --name sba-kafka2 -e KAFKA_NODE_ID=1 -e KAFKA_PROCESS_ROLES=broker,controller \
 -e KAFKA_LISTENERS=PLAINTEXT://:9092,CONTROLLER://:9093 -e KAFKA_ADVERTISED_LISTENERS=PLAINTEXT://localhost:19092 \
 -e KAFKA_CONTROLLER_LISTENER_NAMES=CONTROLLER -e KAFKA_CONTROLLER_QUORUM_VOTERS=1@localhost:9093 \
 -e KAFKA_LISTENER_SECURITY_PROTOCOL_MAP=CONTROLLER:PLAINTEXT,PLAINTEXT:PLAINTEXT \
 -e KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR=1 -e KAFKA_TRANSACTION_STATE_LOG_REPLICATION_FACTOR=1 \
 -e KAFKA_TRANSACTION_STATE_LOG_MIN_ISR=1 apache/kafka:4.1.0
```

The image has only a JRE, so the Java helpers are compiled on the host (`javac --release 11 -cp kafka-clients-4.1.0.jar -d cls *.java`, jar copied from `/opt/kafka/libs`) and copied to `/tmp/cls` in the container. `sh run.sh expN-....sh` copies a script into the container and runs it. All topic, group and client names are fictional. Timestamps in the logs are epoch milliseconds modulo 1,000,000.

Files: `Worker.java` (consumer: modes normal / noCommit / commitFirst / processFirst, optional idempotent id file), `Prod.java` (records to an explicit partition), `Prod2.java` + `DropProxy.java` (lost acknowledgement), `Defaults.java`, `expN-*.sh` (scripts), `expN.out` (captured output).

## Consumer groups (`kafka-consumer-groups` visualizer)

| Exp | What it shows | Result vs the visualizer |
|---|---|---|
| 1 `exp1-assignment.sh` | c1..c5 join a 4-partition topic (classic protocol, `RangeAssignor`). `kafka-consumer-groups --describe --members --verbose`. | Matches the scale-out scenario: c1 alone 0-3; two members 0,1 / 2,3; three members c1: 0,1, c2: 2, c3: 3; four members one each; c5 has 0 partitions. |
| 2 `exp2-crash-before-commit.sh` | c1 (P0, never commits) processes offsets 0-5, `kill -9`; c2 owns P1 and commits. `session.timeout.ms=12000`. | Matches crash-before-commit: P1 kept flowing while P0 stalled with c1 still listed (LOG-END-OFFSET 8, lag `-`); c2 got P0 at 151997 ms, kill at 139534 ms (about 12.5 s, the session timeout); c2 re-applied P0 0-5 (plus new 6, 7). |
| 3 `exp3-graceful-leave.sh` | SIGTERM, so `close()` sends LeaveGroup; with and without a commit of P0 0-3. | Matches commit-then-leave (c2 starts at 4: only new records `@4`, `@5` applied) and leave-without-commit (c2 re-applies `@0`-`@3`). Hand-over about 0.03 s after c1's close, no session timeout. |
| 5 `exp5-defaults.out` | Client defaults read from the 4.1.0 jar. | `group.protocol=classic`, `partition.assignment.strategy=[Range, CooperativeSticky]`, `session.timeout.ms=45000`, `auto.offset.reset=latest`, `enable.auto.commit=true`. The visualizer's "classic, eager Range" is the real default; its assumption of explicit commits and offset 0 differ from client defaults. |
| 6 `exp6-kip848-and-lag.sh` | (a) `group.protocol=consumer`, server assignor `range`; (b) lag display. | (a) c1 was revoked only P0,P1 and kept P2,P3 (incremental), unlike classic: matches the visualizer's note. (b) CURRENT-OFFSET 6, LOG-END-OFFSET 9, LAG 3 = end minus committed: matches. |
| 8 `exp8-default-strategy.sh` | Default strategy list, second member joins. | c1 REVOKED all four, then got P0,P1; c2 got P2,P3: the default list resolves to eager Range. Confirms the "versions" text. |

Excerpt (exp 2, c2): `151997 c2 REVOKED [orders-b-1]` / `152013 c2 ASSIGNED [orders-b-0, orders-b-1]` / `152392 c2 APPLY orders-b-0@0 rec-0` (c1 had applied it before the kill).

Differences worth knowing: with nothing committed the real CLI shows lag `-`; a taken-over partition with no committed offset starts per `auto.offset.reset` (default `latest`, so it would skip the backlog; the experiments used `earliest`, the visualizer's offset 0). Real rebalances take time (join and sync phases), the visualizer's are instant.

## Delivery semantics (`kafka-delivery-semantics` visualizer)

| Exp | What it shows | Result |
|---|---|---|
| 7 `exp7-lost-ack.sh` | `DropProxy` swallows the response to the first Produce; the producer (`request.timeout.ms=3000`) retries. | Matches lost-ack and lost-ack-idempotent: `enable.idempotence=false` gives offsets 0 and 1 (log end offset 2, duplicate); `true` gives one record (log end offset 1, retry acknowledged at offset 0). |
| 4 `exp4-delivery-order.sh` (a) | `commitSync()` right after `poll()`, then halt before processing. | Matches commit-first: after restart the first record is never applied; the next one is (`APPLY deliv-a-0@1 rec-2`). Lost. |
| 4 (b) | Apply, then halt before commit. | Matches process-first: `APPLY deliv-b-0@0 rec-1` appears before and after the crash. Duplicate. |
| 4 (c) | Same, with applied ids in a file standing for a DB table. | Matches process-first-idempotent: `SKIP rec-1 already applied` after restart. This is application logic; Kafka does nothing here. |

Not tested: transactions and `read_committed` (the visualizer says it does not model them), a restarted producer (new producer id), broker-side sequence-window details. The `/tmp/applied.txt` file is a stand-in, not an atomic transaction with the effect.
