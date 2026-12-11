# Project and specialization coverage audit

Part 6.2, phases I and L (specification sections 26, 27, 33, 34 and 35). This document audits
the six engineering projects, the ten specialization tracks and the Staff extension, evaluates
the ten deferred project candidates and the sixteen deferred visualizer candidates, and checks
the gaps that the backlog and the tracks report. Its data companions are
`audit/competencies/mappings/projects.json` (69 mappings), `audit/competencies/gaps/projects.json`
(14 gaps) and `audit/competencies/inspection/projects.json`. Nothing under `projects/` was run or
changed. No application code or content was changed. The review was done by a model; no human
reviewed it.


> **Gap identifiers.** The gap ids in this document are those of the consolidated register (`docs/COMPETENCY_GAPS.md`). During consolidation, duplicate gaps raised by different audit groups were merged into one id, and five gaps raised without the project evidence were withdrawn (`docs/PART6_2_REPORT.md`).

## 1. What was inspected, and how to read the terms

**Read in full:** the six specifications in `src/content/projects/` (requirements, invariants,
acceptance criteria with their test names, stages with tasks, hints, experiments, incorrect
variants, assessment links, self-review prompts, interview prompts, limitations), and the eleven
files in `src/content/specializations/`.

**Searched or sampled:** the reference sources and tests under `projects/` (with grep, for
status codes, logging, authentication, async code and payment calls), the `verification.json`
files (counts only), `docs/PROJECTS_ARCHITECTURE.md` and `docs/BACKLOG.md`. For the reported
gaps, lessons, primers, concepts and question titles and tags were searched; question bodies
outside the projects were not read in full.

**Terms.** The Academy cannot see or run a learner's project (`docs/PROJECTS_ARCHITECTURE.md`:
everything it stores about a project is reported by the learner). The audit therefore separates
four levels of evidence:

| Level | Meaning in this document |
| --- | --- |
| Taught | A stage goal, hint, guidance or background resource explains the idea. |
| Exercised | The learner has to implement or run something for it (dimension E, or an experiment). |
| Checked by supplied tests | A supplied acceptance test rejects wrong behaviour, and an incorrect variant in `projects/<id>/incorrect/` proves the test can fail. The learner runs these locally. The Academy never observes the run, so this is a property of the starter and reference, not evidence about a learner. |
| Assessed by the Academy | Linked in the project's `assessment` list as a question, exercise, incident or design. These go through the normal attempt pipeline. Each project links six, one per kind (recall, mechanism, implementation, diagnosis, trade-off, transfer). |
| Self-reported | Notes, ADRs, experiment observations, guarantees, self-review findings, interview notes and ticked criteria. |

Competencies were not inferred from frameworks. Spring Boot, JPA, Testcontainers, Kafka clients
and Docker Compose appear in the references; they count only where a stage task asks for the
behaviour and, where possible, a test checks it.

**Mapping to dimensions.** Stages that implement something map to E (implementation). The
failure experiments give controlled fault injection with a predicted result, which is F at the
level of "introduced" (a known fault, observed), not diagnosis of an unknown cause; the incidents
remain the F evidence. Architecture and review stages map to G (decision, ADR, trade-off) and,
for the written parts, I; both are self-reported and ungraded. Dimension J cannot be reached by
any project.

**Supplied suites, not written ones.** In all six projects the learner receives the test suite.
No stage task asks for writing a test (challenges ch-ttl and ch-partitioned-relays mention
testing only inside a larger task). The test competencies are therefore exercised by reading,
explaining and satisfying tests, not by authoring them (gap `GAP-TEST-WRITE-TESTS-NO-PRACTICE`).

### Project facts

| Project | Level, language | Hours | Stages | Supplied tests (reference) | Incorrect variants | Experiments | Interview prompts | Challenges |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `lru-cache` | 1, Java | 6 to 13 | 6 (1 optional) | 17 | 6 | 1 failure, 1 performance | 5 | 3 |
| `rest-api` | 2, Java, Spring Boot, PostgreSQL | 8 to 15 | 7 | 33 | 9 | 1 failure, 1 performance | 6 | 3 |
| `rate-limiter` | 2, Java, Redis | 10 to 18 | 7 | 24 | 9 | 2 failure, 1 performance | 6 | 3 |
| `event-pipeline` | 3, Java, Kafka, PostgreSQL | 15 to 25 | 7 | 23 | 10 | 3 failure | 6 | 4 |
| `ferry-reservation` | 3, Java, PostgreSQL | 25 to 40 | 7 | 27 | 8 | 2 failure | 6 | 6 |
| `satellite-telemetry` | 3, Python, Kafka, PostgreSQL | 25 to 40 | 7 | 28 | 9 | 1 failure, 1 performance | 6 | 5 |

Test counts and variant rejection come from `projects/*/verification.json` (the starter fails
every test it should, the reference passes all, every variant is rejected). Satellite-telemetry's
starter passes 3 of 28 tests. These records were written in Part 6 and were only read here.

### Cross-project observations

1. **Strong at implementation under failure.** Every project forces its failures at an exact
   point (a paused Redis, an `Error` after the send, a table lock that makes eight requests
   overlap, a latch). This is the main strength and it is more than a question bank can give.
2. **Test authoring, security, profiling and tracing are absent** across all six (gaps below).
3. **Writing is required but never assessed.** Ferry asks for four ADRs and a trade-off
   analysis; satellite-telemetry for two ADRs and an operator list; two projects for a written
   guarantee. All are the learner's own notes.
4. **Several stage tasks are not enforced by tests, and the projects say so.** The event
   pipeline's discussion states that a REQUIRED outbox, a consumer that does not use one
   transaction, or a select-then-insert duplicate check would pass its suite. The rest-api's
   503 mapping for an unreachable database is in the reference and tested nowhere (the project
   discussion says so). Rate-limiter's demo server 429 and 503 mapping is illustrative only.
5. **Concurrent-stress tests are labelled as such.** Where a test can pass by luck the
   specification says so and gives a deterministic test beside it (rest-api concurrent
   retirement, rate-limiter paused-write test, ferry forced races).

## 2. Per-project audit

### 2.1 LRU cache (`lru-cache`)

| Aspect | Finding |
| --- | --- |
| Competencies taught | Hash map plus linked list as one structure with invariants (C-CSF-DATA-STRUCTURE-SELECTION); why a read that reorders is a write (C-CONC-SHARED-STATE-AND-RACES, C-CONC-LOCKING-DESIGN); that O(1) is not constant time on hardware (C-CSF-COMPLEXITY-ANALYSIS, C-CSF-HARDWARE-MEMORY-BEHAVIOUR); partitions and boundaries from reading tests (C-TEST-TEST-DESIGN). |
| Exercised | Stages `core-structure`, `eviction`, `concurrency` (E); the failure experiment `remove-the-lock` and the performance experiment `cost-by-size`. |
| Checked by supplied tests | 17 tests: contract, recency, eviction at capacity 1, ten thousand seeded random operations against `ModelLru`, a reflection rule that forbids `LinkedHashMap`, two eight-thread stress tests. Six variants rejected. |
| Assessed by the Academy | Six links: `algorithms-structures-017`, `java-contracts-001`, `exercise-py-lru-cache`, `concurrency-locks-040`, `redis-patterns-007`, `incident-redis-cache-stampede`. |
| Self-reported | Invariants written as a comment, failure observation, the table of timings and its explanation, self-review, interview answers. |
| Limits of the checks | The reflection test checks a design rule, not speed (a list kept in another class would pass). Concurrency tests cannot prove absence of races; the stage teaches that. The benchmark is a rough one-machine experiment without a harness, and it does not separate cache misses from allocation and GC. |
| Outside its scope | TTL, loading on a miss, weights, listeners, persistence, other eviction policies (all listed as exclusions); the equals and hashCode contract (assumed); memory footprint and allocation; profiling; lock-free designs. |
| Useful additional requirements | (a) A hit-rate experiment on a skewed trace and on a scan, using the existing `stats()`, so that interview prompt `lru-limits` is backed by a measurement. (b) An optional `-Xlog:gc` and JFR recording of `RecencyBench` (gap `GAP-PROJECT-PROFILING`). |
| Unnecessary complexity | Implementing W-TinyLFU or Caffeine-style buffering, off-heap storage, lock-free lists, a JMH harness. The challenges (segments, TTL, node reuse) are already the right size. |

### 2.2 REST API (`rest-api`)

| Aspect | Finding |
| --- | --- |
| Competencies taught | HTTP status semantics and problem documents (C-NET-HTTP-SEMANTICS, C-NET-API-CONTRACT-DESIGN); validation at the boundary (C-FWK-BOUNDARY-VALIDATION-CONFIG); integrity enforced in the database (C-DB-RELATIONAL-MODELING); versioned migrations (C-DB-SCHEMA-MIGRATION, V1 only); two windows of a lost update and optimistic locking (C-DB-TRANSACTION-INVARIANTS); proxy and self-invocation (C-FWK-PROXY-AOP-PITFALLS); N+1 query counting (C-FWK-ORM-PERFORMANCE). |
| Exercised | Stages `schema`, `create-and-read`, `list`, `update-and-retire`, `batch`, `persistence`; experiments `database-goes-away` (failure) and `n-plus-one` (performance). |
| Checked by supplied tests | 33 tests over HTTP and JDBC against real PostgreSQL: constraints refused when rows are written directly (SQLSTATE 23505, 23514, 23503), 201, 400, 404, 409, no internals in errors, pagination limits, stale-version refusal, forced-overlap concurrent DELETE, batch rollback with row counts, restart. Nine variants rejected. |
| Assessed by the Academy | `networking-http-002`, `spring-transactions-008`, `exercise-sql-keyset-page`, `incident-hibernate-n-plus-one`, `testing-integration-001`, `design-order-management`. |
| Self-reported | Index choices and reasons, the self-invocation explanation, query counts before and after, the database-down observation, the `@Version` comment, self-review findings (one on dependency direction). |
| Limits of the checks | Index design, query counts, the 503 mapping, layering and dependency direction are asked but not tested. The stress test for increments can pass by luck (the stale-write test is the deterministic one). Presence of Spring and JPA is not evidence of persistence-context knowledge: entity states, flush and lazy loading are used but not assessed (`GAP-FWK-PERSISTENCE-CONCEPT`). |
| Outside its scope | Authentication and authorization, caching, rate limiting, gateways (stated exclusions); API versioning; health endpoints and logging; connection-pool configuration; security headers; cursor pagination (challenge only); migration rollback and expand-and-contract (challenge only, untested). |
| Useful additional requirements | (a) A tenant-isolation stage with tests for broken object-level authorization (`GAP-SEC-NO-EXECUTABLE-PRACTICE`). (b) A test for the 503 mapping, since the reference already implements it. (c) A propagation experiment (REQUIRED, REQUIRES_NEW, NESTED) in the batch stage (`GAP-FWK-TX-PARTIAL-FAILURE-DESIGN`). |
| Unnecessary complexity | HATEOAS, GraphQL, CQRS, a gateway, a cache layer, full OAuth with Spring Security, splitting the application into services (the review asks when to split; building it adds nothing). |

### 2.3 Distributed rate limiter (`rate-limiter`)

| Aspect | Finding |
| --- | --- |
| Competencies taught | Token-bucket arithmetic in integers (units, not fractional tokens); atomic decision across instances with a Lua script; clocks that lag; expiry; bounded waits; fail-open versus fail-closed; hot keys; what the limiter does not guarantee. Maps to C-CONC-BACKPRESSURE-AND-OVERLOAD, C-CONC-SHARED-STATE-AND-RACES, C-DIST-TIME-ORDERING-CLOCKS, C-NET-TIMEOUTS-RETRIES, C-REL-RESILIENCE-PATTERNS, C-REL-OBSERVABILITY-SIGNALS. |
| Exercised | Stages `bucket`, `refill`, `expiry`, `concurrency`, `failure`, `operate`; failure experiments `split-the-script` (admits 10 of 10 overlapping requests against the capacity of 3) and `redis-outage`; performance experiment `two-instances`. |
| Checked by supplied tests | 24 tests on a manual clock against real Redis: exact refill boundaries, partial progress kept, lagging clock adds nothing, key isolation, TTL equals time to full, forced overlap with `CLIENT PAUSE WRITE` (exactly 3 of 10), stress with 32 threads (exactly 100 of 1,600), closed port, paused server within the timeout, script cache flush. Nine variants rejected. |
| Assessed by the Academy | `redis-ha-004`, `redis-ha-001`, `exercise-py-token-bucket`, `incident-retry-storm-cascade`, `distsys-resilience-004`, `design-notification-platform`. |
| Self-reported | Stored-state note, lagging-clock rule, expiry reasoning, hot-key note, three fail-open or closed choices, experiment numbers, the three-sentence guarantee, self-review. |
| Limits of the checks | Only refused connections and timeouts are tested (not BUSY, LOADING, READONLY or an exhausted pool). Failover and partitions are only an experiment; the failover that the assessment links as `redis-ha-001` is outside the project (replication is excluded). One run, one machine. |
| Outside its scope | Redis Cluster, Sentinel and replication; sliding-window algorithms (challenge); per-route policies and reloading; an HTTP gateway. Logs and traces; tail-latency measurement (the mean store time is reported). |
| Useful additional requirements | Percentile latency of the store call in the two-instance experiment (p95 and p99, not the mean), since the learner is asked to reason about a hot key. A test for the demo server's 429 and 503 mapping is optional; the specification keeps it illustrative on purpose. |
| Unnecessary complexity | A Redis Cluster or Sentinel Compose setup, a real gateway, Prometheus and Grafana, a tracing stack, sliding-window logs as a second required algorithm. |

### 2.4 Reliable event pipeline (`event-pipeline`)

| Aspect | Finding |
| --- | --- |
| Competencies taught | The dual-write problem; the outbox in the business transaction; a polling relay (mark after acknowledgement, stop at a failure, park only non-retriable failures); the idempotent consumer on event id; commit order of database and offset; per-order ordering with one relay; poison messages to a dead-letter topic; what "exactly once" does and does not mean. Maps to C-MSG-OUTBOX-INBOX, C-MSG-DELIVERY-SEMANTICS, C-MSG-IDEMPOTENT-CONSUMERS, C-DIST-IDEMPOTENT-OPERATIONS, C-MSG-CONSUMER-GROUPS-OFFSETS, C-MSG-KAFKA-PARTITIONS-ORDERING, C-MSG-RETRY-DLQ-POISON, C-FWK-TRANSACTION-PROPAGATION. |
| Exercised | Stages `outbox`, `relay`, `consumer`, `failures`, `poison`, `operate`; failure experiments `dual-write`, `kill-under-load`, `broker-outage`. |
| Checked by supplied tests | 23 tests against real PostgreSQL and Kafka: rollback leaves nothing in either, crash between send and mark publishes again, broker paused, parking only after a non-retriable limit, a second relay never overtakes, duplicates applied once, consumer crash before offset commit, poison message moved aside, status values. Ten variants rejected. |
| Assessed by the Academy | `kafka-producers-001`, `kafka-operations-005`, `exercise-sql-upsert-counters`, `incident-kafka-duplicate-processing`, `kafka-consumers-002`, `design-event-driven-ecommerce`. |
| Self-reported | Failure-point lists, the dedupe-key reasoning, offset-order notes, two alerts with thresholds, the three-sentence guarantee, self-review. |
| Limits of the checks | The specification itself says the suite would pass a REQUIRED rather than MANDATORY outbox append, a consumer that uses two transactions, or a select-then-insert duplicate check. One broker; no leader change. |
| Outside its scope | CDC, Kafka transactions, several brokers, a schema registry, replay (challenge `ch-replay`), cleanup of old rows (challenge `ch-cleanup`). No correlation id or tracing. |
| Useful additional requirements | (a) A concurrent-delivery test of the same event, so that the select-then-insert variant is rejected (turns a stated limit into a check). (b) A correlation id carried from the request to the consumer (`GAP-PROJECT-TRACING-LOGGING`). (c) A test that rejects a non-MANDATORY outbox append, if the project owner accepts changing the verified suite (`GAP-FWK-TX-PARTIAL-FAILURE-DESIGN`). |
| Unnecessary complexity | Debezium and Kafka Connect, Avro and a registry, Kafka Streams, exactly-once transactions, a saga orchestrator, partition-aware consumer scaling beyond the stated challenge. |

### 2.5 Ferry reservation platform (`ferry-reservation`)

| Aspect | Finding |
| --- | --- |
| Competencies taught | An inventory invariant under any interleaving (one conditional update); a state machine with a timer in it; payment idempotency key derived from the reservation; expiry from database state, with `skip locked` for the sweeper; crash recovery; ADRs for expiry strategy, locking, payment inside the transaction, modular monolith. Maps to C-DB-TRANSACTION-INVARIANTS, C-DB-LOCKING-CONTENTION, C-DIST-IDEMPOTENT-OPERATIONS, C-DIST-DISTRIBUTED-WORKFLOW-RECOVERY, C-SD-REQUIREMENTS-INVARIANTS, C-ARCH-ADR-DECISIONS, C-ARCH-MONOLITH-MICROSERVICES, C-ARCH-MODULARITY-COUPLING. |
| Exercised | Stages `model`, `reserve`, `expire`, `concurrency`, `recovery`, `architecture`; experiments `last-seats` (fifty travellers, ten seats) and `kill-during-confirmation`. |
| Checked by supplied tests | 27 tests: state machine allows exactly the documented transitions, confirmation and cancellation idempotent, expired hold refused whether or not the sweeper ran, four forced races (last seat, duplicate confirmations, duplicate cancellations, expiry versus confirmation) with waits detected in `pg_stat_activity`, rollback before commit, retry charges once, HTTP statuses and reasons. Eight variants rejected. |
| Assessed by the Academy | `databases-tx-004`, `databases-tx-012`, `exercise-sql-double-booking`, `incident-postgres-deadlocks`, `spring-jpa-004`, `design-ticket-booking`. None of them assesses the payment key, the state machine or the expiry design that the project requires. |
| Self-reported | Domain model and state machine drawing, API contract, how each test forces its race, four ADRs, crash-point list, architecture diagram, trade-off analysis, self-review. |
| Limits of the checks | `ac-load` leaves the interleaving to chance and says so. The payment call sits inside the database transaction; the ADR on that choice is unchecked, and the alternative is challenge `ch-pending-payment`. A charge that is not retried before the hold expires stays without a booking and nothing reconciles it (a stated assumption). |
| Outside its scope | Assigned seats, vehicles, waitlists, booking changes (challenges); real payment providers, refunds; reconciliation; several services; notifications (described, not built); traveller identity and authorization; time zones (UTC assumed). |
| Useful additional requirements | (a) A rubric for the ADRs (`GAP-PROJECT-SELF-REPORTED-WRITING`). (b) A task naming the aggregate boundary and the ports (`GAP-ARCH-DDD-REGISTRY-PRACTICE`); `PaymentGateway` is a port in the reference that no stage mentions. (c) A small query or sweeper that lists charges without bookings, which makes the stated assumption visible and links to the financial track (`GAP-TRACK-FINANCIAL-CAPSTONE`). |
| Unnecessary complexity | A real payment sandbox, seat maps, a UI, event sourcing or CQRS, building the notification path (the stage correctly asks only for a description), splitting into services. At 25 to 40 hours the project should not grow; extensions belong in optional tasks or challenges. |

### 2.6 Satellite telemetry pipeline (`satellite-telemetry`)

| Aspect | Finding |
| --- | --- |
| Competencies taught | Versioned event contract and validation at the edge (including `bool` as `int` and NaN); event time versus ingestion time; deterministic lateness; idempotent storage on event id; partition key choice; offset commit after the transaction; retry with backoff versus poison messages; backpressure on a full producer queue; lag and Little's law; partition skew from a constant key. Maps to C-MSG-CDC-SCHEMA-EVOLUTION (versioning only), C-SEC-SECURE-CODING (validation only), C-DIST-TIME-ORDERING-CLOCKS, C-MSG-IDEMPOTENT-CONSUMERS, C-MSG-KAFKA-PARTITIONS-ORDERING, C-MSG-RETRY-DLQ-POISON, C-NET-TIMEOUTS-RETRIES, C-CONC-BACKPRESSURE-AND-OVERLOAD, C-MSG-BACKPRESSURE-LAG, C-PERF-QUEUEING-TAIL-LATENCY, C-DIST-PARTITIONING-SKEW. |
| Exercised | Stages `contract`, `store`, `pipeline`, `failures`, `load`, `review`; experiments `database-outage` (failure) and `consumers-and-keys` (performance). |
| Checked by supplied tests | 28 pytest tests (pytest, Testcontainers): same seed gives same emissions, schema acceptance and refusal, late events judged by ingestion time, alerts once for GOOD on-time readings, duplicate skipped, reprocessing leaves state unchanged, invalid records ahead of a valid one do not stop the partition, consumer dies before offset commit, database retries and stop without commit, undelivered events reported, full queue waits. Nine variants rejected. |
| Assessed by the Academy | `kafka-replication-009`, `kafka-consumers-007`, `exercise-py-in-order-delivery`, `incident-kafka-rebalance-loop`, `kafka-operations-006`, `design-vessel-tracking`. |
| Self-reported | Schema table, compatibility policy, policy list, key ADR, ADRs on invalid messages and on storage and retention, experiment numbers and Little's law comparison, operator metrics and alerts, self-review. |
| Limits of the checks | The database is not actually stopped in the tests (the experiment does that by hand); a broker restart or leader change is not tested; one broker. The reference has no logging. The reference uses the synchronous client; there is no asyncio. No type checker is part of the project (requirements are pytest and Testcontainers), although the Python track's capstone reason mentions type-hinted models; the project's objectives do not include type hints. |
| Outside its scope | Real spacecraft packet formats, ground protocols, mission operations, anomaly detection (all stated exclusions); retention and downsampling (challenge); several brokers and a registry; device clock skew and device resets (assumptions). |
| Useful additional requirements | (a) Structured log lines carrying `event_id` and a correlation id from ingest to store (`GAP-PROJECT-TRACING-LOGGING`). (b) Either a type-check step or removal of the type-hint claim from the track's capstone reason (see section 5). |
| Unnecessary complexity | CCSDS or AIS decoding, an anomaly-detection model, Spark or Flink, a time-series database, Avro with a registry, a Kubernetes deployment. |

### 2.7 Competency-to-project summary

Each cell is the strongest evidence a project stage gives (E = implementation checked by supplied
tests; e = exercised but not checked; d = reasoning task or written note, self-reported).

| Competency | lru | rest | rate | event | ferry | sat |
| --- | --- | --- | --- | --- | --- | --- |
| C-CSF-DATA-STRUCTURE-SELECTION | E | | | | | |
| C-CONC-SHARED-STATE-AND-RACES | E | | E | | E | |
| C-CONC-BACKPRESSURE-AND-OVERLOAD | | | E | | | E |
| C-DB-RELATIONAL-MODELING, C-DB-SCHEMA-MIGRATION | | E (V1 only) | | | | |
| C-DB-TRANSACTION-INVARIANTS | | E | | | E | |
| C-DB-LOCKING-CONTENTION | | | | | E | |
| C-FWK-TRANSACTION-PROPAGATION | | E (REQUIRED) | | E (REQUIRES_NEW rejected) | E | |
| C-FWK-PROXY-AOP-PITFALLS | | E | | | | |
| C-FWK-PERSISTENCE-CONTEXT, C-FWK-ORM-PERFORMANCE | | e | | | | |
| C-NET-HTTP-SEMANTICS, C-NET-API-CONTRACT-DESIGN | | E | | | e (API) | |
| C-NET-TIMEOUTS-RETRIES, C-REL-RESILIENCE-PATTERNS | | | E | | | E |
| C-DIST-IDEMPOTENT-OPERATIONS, C-MSG-IDEMPOTENT-CONSUMERS | | | | E | E | E |
| C-MSG-OUTBOX-INBOX, C-MSG-RETRY-DLQ-POISON | | | | E | | E |
| C-MSG-KAFKA-PARTITIONS-ORDERING, C-MSG-CONSUMER-GROUPS-OFFSETS | | | | E | | E |
| C-DIST-TIME-ORDERING-CLOCKS | | | E (clock lag) | | | e (event time) |
| C-DIST-DISTRIBUTED-WORKFLOW-RECOVERY | | | | | E | |
| C-REL-OBSERVABILITY-SIGNALS | | | E | d | | E |
| C-ARCH-ADR-DECISIONS, C-ARCH-MONOLITH-MICROSERVICES | | | | | d | d |
| C-TEST-* (reading supplied tests) | d | d | d | | d | |
| C-SEC-AUTHN, C-SEC-AUTHZ | none | none | none | none | none | none |
| C-PERF-PROFILE-CPU-HEAP, C-PERF-GC-BEHAVIOUR-TUNING | none (hand timing only) | | | | | |
| C-INFRA-* (containers, Kubernetes, CI/CD) | none | none | none | none | none | none |

Compose files are supplied; no stage asks the learner to write a Dockerfile, a pipeline or a
deployment, so no INFRA competency is exercised.

## 3. Deferred project candidates (specification section 27)

Standard applied: recommend a new project only where it closes a meaningful gap that a smaller
exercise, lesson, incident or project extension would not. Nothing below is implemented.

| Candidate | Gap it would close | What exists | Smaller option | Recommendation |
| --- | --- | --- | --- | --- |
| 1. HashMap from scratch | C-CSF-DATA-STRUCTURE-SELECTION already has an implementation in `lru-cache`; a hash-table internals implementation is not required anywhere. | Lesson `hash-tables-and-hashmap`, visualizer `hash-tables`, concept `hash-table`, lru-cache index. | One Code Lab exercise (chaining, resize, load factor, a bad hash). | **Do not build a project.** A Code Lab exercise at most; low priority. |
| 2. Authentication and authorization service | Real: no project exercises authorization (`GAP-SEC-NO-EXECUTABLE-PRACTICE`). | Lessons, primers and questions in SEC; rest-api excludes auth. | A tenant-isolation stage in `rest-api` with a supplied token stub and tests; Code Lab exercises for password hashing and token validation. | **Do not build a service.** A full auth service invites hand-made credential handling, which the Academy teaches against, and is large to verify. Extend `rest-api` instead (priority high, see gap). |
| 3. Dedicated idempotency service | HTTP `Idempotency-Key` handling (same key with a different payload, concurrent same-key requests) is not implemented anywhere; message-level and payment-key idempotency are. | `design-idempotency-service`, the consumer in `event-pipeline`, the payment key in `ferry-reservation`, `exercise-sql-upsert-counters`. | A stage or challenge in `rest-api` or `ferry-reservation`: `Idempotency-Key` on a POST, with a concurrent test. | **Do not build a project.** Add a challenge to `rest-api`; low to medium priority. |
| 4. Distributed job orchestrator | Leases, fencing and heartbeats (C-DIST-LEASES-FENCING) have no implementation; recovery of a workflow after a worker dies. | `design-job-scheduler`, the consensus lesson (leases and fencing), expiry in ferry, the relay in event-pipeline. | A deterministic Code Lab exercise: a lease with an injected clock and a fencing token rejecting a paused holder. | **Defer.** Overlaps `event-pipeline` (relay, parking) and `ferry-reservation` (expiry). Do the exercise first; reconsider only if the exercise shows the idea cannot be practised small. |
| 5. Double-entry ledger | Real: the financial-systems track's capstone contains no payments or ledger (`GAP-TRACK-FINANCIAL-CAPSTONE`); ledger invariants are assessed by design and SQL only. | `design-double-entry-ledger`, `design-bank-transfer`, `design-payment-processing`, running-balance and reconciliation SQL exercises. | A Code Lab exercise (balanced postings, posting key, derived balance); or a reconciliation query added to ferry. | **The one candidate worth a project, conditionally.** First add the exercise. If the track owner wants a capstone in its own domain, a ledger project (append-only postings, balanced transactions, concurrent transfers, idempotent posting key, reconciliation query) is the best fit. It should not copy ferry or event-pipeline. Medium priority. |
| 6. Vessel tracking platform | It would repeat `satellite-telemetry`: the assessment already uses `design-vessel-tracking` as the transfer item for that project, and the track says the project has "the same shape". | Design, project, track text. | None needed. | **Reject.** Building it adds a second pipeline and pulls toward AIS specifics, against section 35. |
| 7. Earth-observation data processing | Batch reprocessing and replay are thin (`ch-replay`, `ch-retention` are challenges only). | Reprocessing everything leaves state unchanged is already an acceptance test in satellite-telemetry. | A replay task inside `satellite-telemetry` (reprocess from offset zero and compare). | **Reject as a project.** Raster and geospatial handling is a specialist domain; the transferable idea is covered by a small task. |
| 8. CDC-based transactional outbox | Operating a CDC outbox (replication slots, Connect). | `ch-cdc` challenge, `kafka-operations-005`, comparison `outbox-vs-dual-write-vs-2pc`, `experiments/outbox`. | Keep as a challenge; optionally a worked example of the Debezium event router. | **Do not build.** Debezium, Connect and slot monitoring are operational overhead for little additional engineering insight over the polling relay already built. |
| 9. Kubernetes operational challenge | C-INFRA-K8S-WORKLOAD-OPERATION has no executable practice. | `incident-k8s-oomkilled`, questions, `experiments/` notes on containers. | An incident on a failing probe or rollout, and external reading. | **Defer.** The Academy cannot see a learner's cluster, the setup (kind, minikube) is heavy and platform dependent, and verification would be one machine. Prefer incidents. |
| 10. Performance profiling project | Profiling and GC-log practice (`GAP-PROJECT-PROFILING`). | `lru-cache/metrics` hand timing, JVM lesson, primers. | An optional experiment inside `lru-cache/metrics` using `-Xlog:gc` and JFR. | **Do not build a project.** Extend `lru-cache` (small, priority high). |

Summary: one conditional new project (ledger) and one deferred (job orchestrator); the other
eight are better served by exercises, challenges or project extensions.

## 4. Deferred visualizer candidates (specification section 33)

Twelve visualizers exist: `binary-floating-point`, `graph-traversal`, `hash-tables`,
`java-thread-interleaving`, `kafka-consumer-groups`, `kafka-delivery-semantics`,
`locks-deadlocks`, `process-memory`, `request-lifecycle`, `search-trees`, `transactional-outbox`
and `transactions-isolation`. Priorities below are drafts. "Best method" asks whether a
simulation teaches this better than code, a measured experiment, a worked example or an
incident. A mechanism being animatable is not a reason.

| Candidate | Gap it could close | Existing material | Is a simulation the best method? | Verification needed | Priority |
| --- | --- | --- | --- | --- | --- |
| CPU caches and memory locality | C-CSF-HARDWARE-MEMORY-BEHAVIOUR: the effect is real timing | Lesson `hardware-memory-hierarchy-and-storage`; `lru-cache/metrics` measured 55 ns to 200 ns | No. A model cache would teach the model, not the effect. A measured experiment (array versus linked traversal) is more honest. | Measure on real hardware, report platform; no simulator claims. | Low (as visualizer); consider an experiment instead |
| Sorting algorithms | C-CSF-ALGORITHM-DESIGN-CORRECTNESS | Lesson `dsa-core-techniques`, three Python exercises | No. Sorting animations are common and the backend value is in stability, comparator contracts and cost, which exercises show. | Not needed if not built. | Not recommended |
| Recursion and call stack | Stack frames and overflow | `process-memory` already shows frames, depth overflow and heap; lesson `dsa-search-invariants-and-recursion` | Already covered. | Check the visualizer's recursion scene if extended. | Not recommended (extend `process-memory` if needed) |
| Thread pool saturation | C-CONC-EXECUTORS-AND-SIZING, C-PERF-THREAD-DUMP-SATURATION | Lesson `concurrency-synchronization-and-thread-pools` (sizing, queues, rejection), `incident-hikari-pool-exhaustion`, `request-lifecycle` (pool wait), questions on executors | Plausible: the link between arrival rate, pool size, queue growth and wait is dynamic. A deterministic simulation with a virtual clock fits. | Compare queue lengths with a real `ThreadPoolExecutor` run and with the closed-form queueing result; state simplifications. | Medium |
| Spring transaction propagation | C-FWK-TRANSACTION-PROPAGATION | Primer, flashcards, questions, three project stages with variants | No. Proxy behaviour is shown by code and row counts, and the projects already do so. | n/a | Not recommended; use a worked example or a `rest-api/batch` experiment (`GAP-FWK-TX-PARTIAL-FAILURE-DESIGN`) |
| Redis rate limiting | Algorithm comparison at a window edge | `rate-limiter` project with real Redis, `design-rate-limiter`, `exercise-py-token-bucket`, background task asking for the hand table | Marginal. The project's exact numbers and the hand table do the job; a trace comparison would only help that background task. | Reproduce the project's reference numbers. | Low |
| Cache stampede | C-SD-STORAGE-CHOICES, failure under load | `incident-redis-cache-stampede` (standard incident), `lru-cache` transfer link | No. Diagnosis from evidence is the better method; the backlog already lists enriching the other six incidents. | n/a | Low; enrich the incident instead |
| Circuit breakers | C-REL-RESILIENCE-PATTERNS | Lesson with states, Resilience4j defaults and the order of decoration, exercise `py-retry-backoff`, `rate-limiter/failure` | Marginal. A state machine is explained well in text; interaction with timeouts and retries is the harder part. | Check the state transitions against Resilience4j defaults. | Low |
| Retry storms | C-NET-TIMEOUTS-RETRIES | `incident-retry-storm-cascade` (lab), lesson, `exercise-py-retry-backoff` | No. The incident and the exercise practise it; amplification is arithmetic. | n/a | Low |
| Backpressure | C-CONC-BACKPRESSURE-AND-OVERLOAD, C-MSG-BACKPRESSURE-LAG | Lesson sections and transfer example, `satellite-telemetry/failures` and `/load` with real measurements | No. The project measures it on real software. | n/a | Not recommended |
| Saga orchestration | C-DIST-DISTRIBUTED-WORKFLOW-RECOVERY has no implementation | Rubric question in `transactions-messaging`, `design-bank-transfer`, `design-monolith-migration` | Partly. Compensation order and a stuck saga are state-table problems; a deterministic Code Lab state-machine exercise teaches more than watching. | If built: step failures, compensation and retry against a reference saga text. | Medium (exercise first) |
| Consistent hashing | C-DIST-PARTITIONING-SKEW, C-CSF-HASHING-AND-PARTITION-KEYS | Concept objectives on key movement, `scaling-topology` questions, `distributed-hot-partitions` lesson | Yes. Counting how many keys move under mod N versus a ring with and without virtual nodes is concrete, cheap and deterministic. | Exact moved fractions against a script; fixed hash and seed; note that production rings differ. | Medium |
| Load balancing | C-NET-GATEWAY-LOAD-BALANCING | Concept `reverse-proxy`, rate-limit and migration designs | Possibly: a slow backend under round robin versus least connections. Evidence of need is thin until the NET audit is read. | Compare with a real proxy run or the algorithms' definitions. | Low |
| Database replication and lag | C-DB-REPLICATION-FAILOVER (`GAP-DB-FAILOVER-PROMOTION`) | Replication lesson (lag, read-your-writes, quorums), `consistency-models` questions | Second choice. A replica-lag incident with metrics is the better first step. | Compare behaviour with PostgreSQL streaming replication documentation. | Medium after the incident |
| Consensus and leader election | C-DIST-REPLICATION-QUORUMS | Lesson (terms, election, majority), `distsys-consensus-001` to `008` | Fits a simulation best of all candidates, but a faithful Raft model is costly and a simplified one can mislead; log replication is not in the lesson. | A model checked against the Raft paper's rules, election only, with stated omissions. | Low to medium |
| JVM reachability and garbage collection | C-LANG-JVM-EXECUTION-AND-MEMORY | `process-memory` (mark and compact, reachability, residency), lesson, `incident-jvm-memory-leak` | Partly covered. The remaining gap is generational and G1 behaviour, where a toy model would mislead; real GC logs teach it. | If extended, compare with `-Xlog:gc` output from JDK 21. | Low; prefer the `GAP-PROJECT-PROFILING` experiment |

Order of value if any are built: consistent hashing, thread pool saturation, then the saga
exercise and the replication-lag incident. None is a release requirement.

## 5. Specialization audit (specification section 34)

All eleven files were read. Each track has stages that name concepts and an ordered list of
steps (lesson, visualizer, exercise, comparison, incident, design, project stage) and practice
sets of questions. The track data holds no workload field and the steps carry uneven time
estimates, so workload is given as step counts and project hours, not minutes. Counts are of
distinct steps.

### 5.1 Track summary

| Track | Distinct steps (lesson, visualizer, exercise, incident, design, project stage) | Practice question sets | Project hours (projects listed) | Capstone | Capstone suitability |
| --- | --- | --- | --- | --- | --- |
| `cs-foundations` | 23, 7, 5, 0, 0, 3 | 6 | 14 to 28 (`lru-cache`, `rest-api`) | `lru-cache` | Good: level 1, small, exercises structures, invariants, concurrency, measurement. |
| `java-backend` | 12, 3, 1, 4, 0, 7 | 22 | 33 to 58 (`rest-api`, `rate-limiter`, `event-pipeline`) | `event-pipeline` | Good; assumes the earlier two projects. Spring and JVM tuning remain thin (below). |
| `python-backend` | 11, 1, 12, 0, 0, 2 | 10 | 25 to 40 (`satellite-telemetry`) | `satellite-telemetry` | Weak progression: twelve small exercises, then one 25 to 40 hour level-3 project with no Python project at level 1 or 2. Its reason cites type-hinted models, but the project has no type checker and no type-hint objective. |
| `database-engineering` | 5, 4, 8, 3, 1, 7 | 5 | 25 to 40 (capstone) plus referenced stages | `ferry-reservation` | Good. |
| `distributed-messaging` | 6, 4, 2, 5, 2, 5 | 13 | 25 to 43 (`rate-limiter`, `event-pipeline`) | `event-pipeline` | Good; a replication or consensus exercise is missing, not the capstone's role. |
| `production-engineering` | 9, 2, 3, 9, 1, 8 | 11 | 10 to 18 (capstone) plus referenced stages | `rate-limiter` | Good for failure policy and metrics; tracing and profiling are not practised. |
| `software-architecture` | 5, 1, 0, 0, 6, 4 | 10 | 25 to 40 (capstone) | `ferry-reservation` | Good: the only project with ADRs and an architecture stage. |
| `financial-systems` | 4, 2, 6, 2, 7, 10 | 7 | 15 to 25 (capstone) plus ferry stages | `event-pipeline` | Mismatch: by its own words the capstone has no payments or ledger. |
| `maritime-software` | 6, 1, 3, 0, 3, 9 | 5 | 25 to 40 (capstone) plus satellite stages | `ferry-reservation` | Good for the generic skills; four of six stages are shared with other tracks. |
| `space-telemetry` | 5, 2, 1, 1, 1, 4 | 7 | 25 to 40 (capstone) plus one stage | `satellite-telemetry` | Good: builds every stage of the track. |
| `staff-engineering` (extension) | 2, 0, 0, 1, 4, 6 | 10 | stage hours 15 to 24.5 | none | Correctly has none: it states it does not infer Staff competence from completion. |

Overlap between tracks (counted from the files): `rest-api` appears in 7 tracks, `event-pipeline`
in 6, `ferry-reservation` in 6, `satellite-telemetry` in 5, `rate-limiter` in 4, `lru-cache` in
3. The lesson `transactions-and-concurrency-control` appears in 6 tracks, `messaging-and-kafka` in
6, `web-api-design-essentials` in 6. Overlap is by design (each track a pathway through shared
material), but it means a learner doing three tracks repeats most steps, and the track's own
distinct contribution is small for `maritime-software` and `staff-engineering`.

### 5.2 Per-track notes

**cs-foundations.** Objectives are testable; the sequence (architecture, operating systems,
discrete math, data structures, algorithms, networking, databases, programming and testing) is a
sensible foundation order. Documented thin spots: processes, threads and virtual memory come from
questions and one visualizer, Big-O and amortized cost are practice only, test levels, doubles
and determinism have no lesson. `docs/BACKLOG.md` also lists 15 of 269 foundation topics untaught.
Missing transfer opportunity: no incident or design (the track is theory plus one small project).
Workload: 23 lessons and the largest step count; about 14 to 28 project hours.

**java-backend.** Sequence language, collections, JVM, concurrency, Spring, persistence, testing,
performance. Verified gaps: Spring transaction propagation, Hibernate and JVM tuning (section
5.3). It also lacks Java concurrency testing practice by writing, and a JFR or GC-log
experiment. Overlap: shares persistence with `database-engineering` and the pipeline with
`distributed-messaging`. Workload: the heaviest project load (33 to 58 hours) of any track.

**python-backend.** Objective 2 (type hints and what enforces them) and objective 4 (choose
between threads, processes and asyncio) have no executable check in the capstone. See `GAP-LANG-PYTHON-ASYNCIO-PRACTICE`. Missing: a Python-level web or ORM step (the track says so).
Suggested smaller intervention: none beyond the asyncio exercise; adding a level-2 Python project
would be disproportionate while the capstone is shared with two other tracks.

**database-engineering.** Strong coverage: modelling, SQL (six exercises), indexes, isolation,
locking with a visualizer and an incident, a capstone with races. Gaps: replication has no
practice, MVCC internals are primer-level (section 5.3), backup and recovery are excluded, and
`C-DB-RECOVERY-BACKUP` has no content here. Workload: moderate study, 25 to 40 hours capstone.

**distributed-messaging.** Strong: resilience (exercise, incident, project stage), messaging
(lesson, three comparisons, visualizer, incident), idempotency and outbox (visualizer, comparison,
two incidents, design, two project stages). Thin: consistent hashing is questions only; consensus
is a lesson section and questions (section 5.3); RabbitMQ and Redis are mostly questions.

**production-engineering.** Eight project stages and nine incident steps; the incident-response
stage uses four incidents, two of which (`incident-retry-storm-cascade`, `incident-postgres-deadlocks`) have the investigation lab. Missing: tracing, alerting
design, postmortem writing (a rubric exists in other content, not here), profiling. Its
`boundaries` already say tracing is absent.

**software-architecture.** Modularity, DDD, styles, migration and system design. No registry
concepts for DDD, no lesson on hexagonal structure; ADRs practised only in ferry. The stage
`styles` is built from one project stage, one design, one comparison and one lesson; the 41
questions of `architecture-ddd` carry the rest.

**financial-systems.** Money, transactions, idempotency, ledger, reconciliation, reliability:
seven designs and six exercises, no financial project (section above). Its boundaries correctly
exclude regulation, PCI DSS and accounting standards.

**maritime-software.** A generic backend track in a ferry domain. Distinct content: the
scheduling stage (priority queues, intervals, dependency order; timetabling excluded) and
`design-vessel-tracking`. Its boundary text excludes SOLAS, AIS, navigation and port regulation.

**space-telemetry.** Focused and consistent with its capstone. One odd step: a single question
(`kafka-operations-001`) is used as a step in the contract stage. Metrics have no teaching item;
the stage says so. Boundaries exclude flight software, CCSDS and aerospace standards.

**staff-engineering.** Reuses reviews and designs and says so; its stages assume the earlier
stages of the same project. It provides no capstone and no assessment of influence or
organizational application (dimension J stays external). It states there is no longer-form
writing exercise.

### 5.3 The reported gaps, confirmed or rejected

| Reported gap | Verdict | Evidence |
| --- | --- | --- |
| Spring transaction propagation | **Partly confirmed.** The "only tested" claim is too strong. | Concept `spring-transaction-boundaries` has four objectives; the primer defines REQUIRED, REQUIRES_NEW and NESTED; questions `spring-transactions-001`, `-002`, `-003`, `-007` involve propagation; three projects make the learner choose and test it (`rest-api/batch`, `event-pipeline/outbox` with the `outbox-own-transaction` variant, `ferry-reservation/recovery` with `inventory-own-transaction`). What is missing: a worked example or lesson, NESTED and SUPPORTS never run, and the event-pipeline suite cannot tell MANDATORY from REQUIRED. Gap `GAP-FWK-TX-PARTIAL-FAILURE-DESIGN`, medium. |
| Hibernate behaviour | **Confirmed for concept and entity states; rejected for N+1.** | No registry concept covers the persistence context; `spring-jpa-005` and `-006` are boolean and matching. Primer `spring-hibernate/jpa-persistence` and twelve `spring-jpa` questions exist; `incident-hibernate-n-plus-one` includes a trace and `rest-api` counts queries. Gap `GAP-FWK-PERSISTENCE-CONCEPT`, medium. |
| JVM tuning | **Partly confirmed.** | The lesson `processes-threads-and-jvm-memory` teaches `-Xmx` against a container limit with a worked example (2 GiB, 200 threads); the primer covers G1, ZGC, heap dumps and `jcmd`; `java-gc-001` to `-009` include a G1 log and a thread dump. No exercise or project produces measured GC or profile evidence; the track states profilers and GC flags are not taught. Gap `GAP-PROJECT-PROFILING`, high. |
| Python asyncio | **Confirmed for practice, not for explanation.** | The Python primer, the `python-concurrency-models` concept (`pcm-async-block`), a comparison and questions `python-runtime-002`, `-003`, `-006`, `-007`, `-040` exist; no exercise or project uses asyncio. Gap `GAP-LANG-PYTHON-ASYNCIO-PRACTICE`, medium. Whether the browser Python runtime supports asyncio is untested. |
| MVCC | **Largely rejected.** | The transactions lesson teaches snapshots per statement and per transaction, write skew, and the effect of long transactions on VACUUM, with worked examples; `transactions-isolation` shows snapshots; the concept has four objectives. Only version storage, hot updates and bloat are primer and question level, and no incident has a bloat cause. Gap `GAP-TRACK-MVCC-INTERNALS`, low. |
| Replication and consensus | **Partly confirmed.** | The 22 KB lesson covers quorums, Raft terms and election, leases and fencing and states that log replication and membership changes are omitted; eight consensus questions. No incident on replica lag or failover; no project replicates. Gap `GAP-DB-FAILOVER-PROMOTION`, medium. |
| DDD | **Partly confirmed.** | The primer and about 19 questions (4 open) exist; the registry has no DDD concept; the ferry model stage does not name aggregates or contexts. Gap `GAP-ARCH-DDD-REGISTRY-PRACTICE`, medium. |
| Hexagonal architecture | **Confirmed as thin.** | One question (`arch-styles-001`), a concept objective and a paragraph in the dependency-inversion lesson; ports (`PaymentGateway`, `EventPublisher`, `TimeSource`) exist in the references but no stage names them. Same gap. |
| Distributed tracing | **Partly confirmed.** | A primer paragraph on W3C trace context and OpenTelemetry, five questions (`sre-observability-002`, `-006`, `-009`, `distsys-resilience-003`, `arch-boundaries-009`), and one trace to read in `incident-hibernate-n-plus-one`. No lesson, exercise or project propagates a trace. Gap `GAP-PROJECT-TRACING-LOGGING`, medium. |
| Maritime timetabling | **Rejected as an Academy gap.** | The scheduling stage already uses intervals, priority queues, ordering and hold expiry; `exercise-sql-double-booking` detects overlaps. Timetabling and route optimisation are specialist and excluded by section 35. Recorded as `GAP-TRACK-MARITIME-TIMETABLING`, outside scope. |
| Staff long-form written communication | **Partly confirmed.** | 17 of 20 leadership questions are open with rubrics (paragraph-length), the Studio keeps decision records, ferry requires four ADRs. No multi-section, audience-specific document exercise; the staff stage says so. Gap `GAP-LEAD-RFC-WRITING`, medium; dimension J stays external. |

## 6. Specialization boundaries (specification section 35)

The tracks already keep the distinctions the specification asks for. These notes record what
the audit found and what should stay as it is.

- **General backend engineering** is the core of every track. Every track except the Staff extension ends in a
  project built on generic mechanisms (transactions, messaging, concurrency, failure policy).
- **Financial domain expertise.** `financial-systems` teaches representation of money,
  invariants, idempotency and reconciliation. Its boundaries exclude accounting standards,
  PCI DSS, anti-money-laundering, tax and regulation. The ferry gateway is simulated. Any ledger
  work must stay engineering (balanced postings, idempotent keys), not accounting practice.
- **Maritime software engineering.** `maritime-software` explicitly teaches no maritime
  knowledge. The domain is a vehicle for reservation, capacity and scheduling skills. SOLAS,
  AIS message formats, navigation, stability and port regulation stay out. Timetabling is
  rejected as a gap for the same reason.
- **Space telemetry processing.** `space-telemetry` covers ground-side backend processing of
  synthetic events. Real packet formats (CCSDS), mission operations and anomaly detection are
  excluded in the project and the track.
- **Flight software, embedded systems and safety-critical engineering.** Not covered, and the
  space track says so. No project has timing, memory or certification constraints. They should
  not be added; each would need its own curriculum.
- **Regulatory expertise.** Not covered in any track; the financial, maritime and space
  boundaries each exclude it. A candidate that touches a regulated domain (ledger, vessel
  tracking) must keep to engineering mechanisms and fictional data.
- **Practical rule for new work.** If a proposed project or exercise needs knowledge of an
  industry standard to be correct (AIS, CCSDS, accounting rules, SOLAS), it is outside the
  Academy. If it needs only engineering mechanisms in a domain-flavoured setting, it can stay.
  The vessel-tracking and earth-observation candidates fail this test on value, not on rule:
  they repeat `satellite-telemetry` or add a specialist domain.

## 7. Gaps found in this audit

Fourteen gaps are in `audit/competencies/gaps/projects.json`, all with `phase: none`.

| Gap | Priority | Smallest intervention |
| --- | --- | --- |
| `GAP-SEC-NO-EXECUTABLE-PRACTICE` | high | Optional tenant-isolation stage in `rest-api`. |
| `GAP-PROJECT-PROFILING` | high | GC-log and JFR experiment in `lru-cache/metrics`. |
| `GAP-TEST-WRITE-TESTS-NO-PRACTICE` | medium | Optional "write a test that fails this variant" task per project. |
| `GAP-PROJECT-TRACING-LOGGING` | medium | Correlation id through `event-pipeline`. |
| `GAP-PROJECT-SELF-REPORTED-WRITING` | medium | Rubric on the ferry ADR stage. |
| `GAP-FWK-TX-PARTIAL-FAILURE-DESIGN` | medium | Propagation experiment and, if accepted, a MANDATORY test. |
| `GAP-FWK-PERSISTENCE-CONCEPT` | medium | One registry concept and worked example. |
| `GAP-LANG-PYTHON-ASYNCIO-PRACTICE` | medium | One Code Lab exercise (if the runtime supports it). |
| `GAP-DB-FAILOVER-PROMOTION` | medium | One replica-lag incident. |
| `GAP-ARCH-DDD-REGISTRY-PRACTICE` | medium | Ferry architecture prompts and two concepts. |
| `GAP-LEAD-RFC-WRITING` | medium | One self-assessed memo exercise. |
| `GAP-TRACK-FINANCIAL-CAPSTONE` | medium | Ledger Code Lab exercise first; project only conditionally. |
| `GAP-TRACK-MVCC-INTERNALS` | low | Optional bloat incident. |
| `GAP-TRACK-MARITIME-TIMETABLING` | outside-scope | None. |

## 8. Limits of this audit

- No code under `projects/` was read beyond targeted searches, run or changed; claims about
  test behaviour come from the specifications' acceptance text, the `verification.json` counts
  and grep of the references.
- The Academy cannot observe learners' project work, so no project here is evidence of a
  learner's competence. "Checked by supplied tests" describes the supplied suite.
- Questions, designs and incidents outside the projects were located by title, tag and
  targeted text search; their bodies were not read in full. Verdicts that depend on them
  (propagation, MVCC, replication, tracing) are marked `sampled` in the gap records.
- Workload figures are step counts and project hours; no study-time total was computed because
  step time estimates are uneven.
- Priorities are drafts; phases are not assigned.
- The visualizer and candidate evaluations are judgement from existing material. Nothing was
  built, measured or run.
