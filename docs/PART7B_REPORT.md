# Part 7B report: advanced Production Incident Lab and incident leadership

Date: 2026-12-12.

**Baseline.** `v3.2.0`, released at `e65c5e4`. The plan is in `docs/PART7B_PLAN.md`, the proposal in `docs/PART7B_PROPOSAL.md` and the dependencies in `docs/PART7_DEPENDENCIES.md`.

**Scope as directed.** P7B.0 to P7B.7 of the owner's Part 7B specification. Parts 7A and 7C were not started. No `v3.3.0` tag was created.

## Summary

- **Catalogue.** The Incident Lab grows from 10 to 16 incidents, and all 16 are now enriched (4 before). Six basic incidents were enriched and six new incidents were added in two waves.
- **Leadership.** An optional, self-assessed leadership rehearsal is shown in the debrief of five incidents. It is never scored and never reaches attempts or mastery.
- **Postmortem.** The postmortem gained optional causal-analysis sections and self-review criteria. Every incident now has a reference postmortem.
- **Prerequisite teaching.** Before the incidents that need it, Part 7B added:
  - 6 lessons;
  - 15 questions;
  - 3 registry concepts;
  - 1 Python Code Lab exercise, `exercise-py-lease-fencing`.

  Each is built on real local runs recorded in `docs/verification/part7b/`.

- **Evidence.** Every new or enriched incident has its own consistency script, and every exhibit is labelled observed, derived, synthetic but consistent, or illustrative. Production-scale numbers are synthetic but consistent in every incident.
- **Gaps.** All 28 gaps with phase 7B have a disposition:
  - 9 addressed;
  - 12 partially addressed;
  - 4 deferred by the owner;
  - 2 withdrawn;
  - 1 confirmed and outside the scope.
- **Review.** Independent model reviewers checked every new or enriched item against fetched primary sources. Their findings were corrected and re-reviewed. No human reviewed anything.
- **Not done.**
  - The four incidents deferred by the owner were not built: DNS failure, key-rotation outage, silent data corruption and further security incidents.
  - The multi-team leadership case study was not built.
  - Leadership is not scored, by owner decision.
  - No human review took place.

## Commits

| Commit    | Content                                                                         | CI (check, cloud, projects, deploy)                  |
| --------- | ------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `e65c5e4` | Release 3.2.0                                                                   | run 48956212827 green; the tag run 48959764584 green |
| `248b6d3` | P7B.0 competency inspection and plan; P7B.1 prerequisite teaching               | run 48961247065 green                                |
| `35bb1e4` | the `v3.2.0` release recorded in `ROADMAP.md` and the Part 7D report            | —                                                    |
| `76eba71` | P7B.2 leadership and postmortem layer; P7B.3 six incidents enriched             | run 48970734461 green                                |
| `8e66315` | P7B.4 Wave 1: three new incidents (catalogue at 13)                             | run 48974022069 green                                |
| `a8cc777` | P7B.5 Wave 2: three new incidents (catalogue at 16)                             | run 48979083101 green                                |
| `809f07a` | P7B.6 integration: links, specializations, paths, guide, audit and dispositions | run 48981237935 green                                |
| this one  | P7B.7 report, status documents, performance record                              | not yet run                                          |

The `v3.2.0` tag is annotated, and its GitHub release is https://github.com/KostasVam/senior-backend-academy/releases/tag/v3.2.0. After the release, Settings on the deployed site showed "Version 3.2.0".

## Content counts

|                                              | `v3.2.0`    | Now         |
| -------------------------------------------- | ----------- | ----------- |
| Questions                                    | 844         | 859         |
| Open questions                               | 147         | 153         |
| Items against the curriculum target of 640   | 870         | 891         |
| Registry concepts                            | 190         | 193         |
| Lessons                                      | 67          | 73          |
| Code Lab exercises (SQL, Python)             | 41 (18, 23) | 42 (18, 24) |
| Recorded wrong solutions grading must reject | 218         | 226         |
| Incidents                                    | 10          | 16          |
| Enriched incidents                           | 4           | 16          |
| Incidents with a leadership rehearsal        | 0           | 5           |

These are unchanged: designs (16), visualizers (14), projects (6), specializations (11) and knowledge paths (10).

## Audit reconciliation

### Competencies inspected (P7B.0)

Owner decision 4 of Part 7.0 required this before Part 7B started.

- **What was read.** The resources behind the 39 competencies that the Part 7B gaps reference. They were read in full, except designs, which were read at their relevant injections, as in Part 7.0. The records are:
  - `audit/competencies/inspection/p7b-conc-dist-msg-db.json`: 22 competencies;
  - `audit/competencies/inspection/p7b-net-fwk-rel-lead.json`: 17 competencies.
- **Confidence.** 16 competencies moved from `sampled` to `inspected`. The audit now has 102 `inspected` and 66 `sampled` competencies. The competencies that stay `sampled` are listed in the inspection files with the resources that were only partly read.
- **Dimension states lowered** where the evidence did not support them:
  - DNS H, TCP B and H, TLS B and network-failure-diagnosis B fell to `mentioned`.
  - Pooling C fell to `introduced`.
  - Postmortem I fell to `introduced`.
  - CSF hashing H fell to `introduced`.
- **Dimension states raised:**
  - Leases F rose to `introduced`, from `redis-locks-002`.
  - Messaging backpressure E rose to `implementation`, from `satellite-telemetry/failures`.
- **Overstated mappings.** The inspection recorded overstated mappings. P7B.6 corrected 25 of them in place, each with a "P7B.6 correction" note in its limits (`audit/competencies/inspection/p7b-6.json`). Four mappings were removed. Examples:
  - `incident-retry-storm-cascade` had interview (I) evidence for incident leadership and postmortem learning. It now has B only, which comes from the optional rehearsal.
  - The same incident's ownership mapping was removed.
  - Two recall flashcards had been counted as leadership explanation (A); they now count as recall (C). As a result, C-LEAD-INCIDENT-LEADERSHIP A fell from `taught` to `introduced`.

### Existing gaps confirmed or corrected

The verdict for each gap after inspection is in `docs/PART7B_PLAN.md`. In summary:

- **Confirmed:** 18 gaps. Some were narrowed: leases and fencing to dimensions B, C and E, and pool metrics to sizing across layers.
- **Corrected:**
  - `GAP-REL-RCA-POSTMORTEM-WRITING`: a 14-field postmortem and a rubric already existed; what was missing was causal-analysis technique and critique.
  - `GAP-INCIDENT-AMBIGUOUS-EVIDENCE-STACK-DIVERSITY`: all ten incidents already had decoys; what was missing was absent evidence and a non-Java stack.
- **Withdrawn,** as redundant:
  - `GAP-MSG-CONSUMER-GROUP-DIAGNOSIS`. `incident-kafka-rebalance-loop` already meets its acceptance: consumer-group diagnosis from logs and metrics, with graded mitigations. `kafka-consumers-008` and `-003` add closed diagnosis items. The remaining weakness of that incident was tracked by `GAP-INCIDENT-BASIC-NOT-ENRICHED`, which is now addressed.
  - `GAP-DB-LOCK-DIAGNOSIS`. `incident-postgres-deadlocks` has real deadlock logs and a `pg_blocking_pids` snapshot. The Part 7D question `databases-migrations-008` and the lesson `databases-online-schema-migration` show a lock-queue blocker chain. The remaining lock-queue incident work was tracked by `GAP-INCIDENT-MIGRATION-LOCK-QUEUE`, which is now addressed.

  The plan proposed both withdrawals. The status notes record them as withdrawn, not as proposed.

- **Deferred by the owner:** four incident gaps (see "Educational impact").

### New prerequisite resources (P7B.1)

| Resource                                                                                                                 | Built on (record in `docs/verification/part7b/`)                                                                                                    | Gap                                                                           |
| ------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| lesson `concurrency-thread-dump-diagnosis`; `concurrency-locks-050`, `concurrency-executors-050`, `-051`                 | real `jstack` and `jcmd` dumps of eight small programs on JDK 21.0.5 (`thread-dumps.md`)                                                            | `GAP-CONC-DEADLOCK-DIAGNOSIS-PRACTICE`                                        |
| lesson `spring-startup-failure-diagnosis`; `spring-container-050`, `-051`                                                | real Spring Boot 4.2.0 start-up output: constructor cycle, missing bean, a property that does not bind (`spring-startup.md`)                        | `GAP-FWK-STARTUP-FAILURE-DIAGNOSIS`                                           |
| lesson `distributed-leases-and-fencing`; `exercise-py-lease-fencing`; `distsys-consensus-010`                            | a PostgreSQL fenced-row worked example; the exercise runs on an injected clock, and the learner writes the grant and the storage-side check         | `GAP-DIST-LEASES-FENCING-PRACTICE`                                            |
| concept `schema-evolution`; lesson `messaging-schema-evolution`; `kafka-operations-009`                                  | real Avro resolution runs with fastavro, including a unit change that still deserializes (`schema-evolution.md`)                                    | `GAP-MSG-SCHEMA-EVOLUTION-CDC`, `GAP-MSG-REPLAY-REPROCESSING`                 |
| concept `database-backup-recovery`; lesson `databases-backup-and-pitr`; `databases-ops-013` to `-015`                    | a real `pg_basebackup` and WAL restore to a time target on PostgreSQL 17.2 (`backup-pitr.md`)                                                       | `GAP-DB-BACKUP-RECOVERY-TEACHING`                                             |
| concept `network-failure-diagnosis`; lesson `networking-failure-diagnosis-and-tls`; `networking-transport-024` to `-028` | real `dig`, `ss`, `curl -v`, `tcpdump`, nginx, OpenSSL and `curl` output from local containers (`network-diagnosis.md`, `tls.md`, `pool-sizing.py`) | `GAP-NET-DIAGNOSIS-EVIDENCE`, `GAP-NET-TLS-CERT-MTLS`, `GAP-NET-POOL-METRICS` |

A prerequisite lesson does not close an incident gap. No incident gap changed status in P7B.1.

### Existing resources reused

- **Part 7.0 records:**
  - the PostgreSQL 17.2 lock-queue run, reused by the migration incident;
  - the PostgreSQL 17.2 failover run, reused by the stale-reads incident;
  - the lessons `databases-online-schema-migration` and `databases-failover-and-promotion`;
  - the signing-key rotation and OAuth teaching, as prerequisites.
- **Part 7D material:**
  - the `thread-pool-saturation` visualizer, linked from the starvation incident;
  - the `consistent-hashing` visualizer and the lesson `distributed-hot-partitions`, linked from the hot-partition incident.
- **Experiments:** `experiments/kafka` (its Kafka 4.1.0 image) and `experiments/outbox` (row reordering on PostgreSQL 17.2), reused by the enrichments.
- **The Incident Lab itself:** the existing `lab` contract and scoring, unchanged.

## Existing incidents

### Enriched (P7B.3)

Each of the six basic incidents gained:

- a `lab` block: starting hypotheses, misleading signals with explanations, recovery signals, incident-specific rubrics and a reference postmortem;
- a kind on each step;
- a consequence on each mitigation, with post-mitigation evidence;
- a consistency script in `docs/verification/part7b/incidents/`.

`rev` is unchanged in all six: no verdict, mitigation effect or fix quality changed.

| Incident                  | Observed evidence added                                                                                                    | Mitigations with consequences | Consistency script     |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ----------------------------- | ---------------------- |
| `hibernate-n-plus-one`    | none; exhibits are synthetic but consistent or illustrative                                                                | 6                             | 108 checks passed      |
| `hikari-pool-exhaustion`  | `jstack` excerpt matched to a real HikariCP 7.1.0 run                                                                      | 6                             | 107 checks passed      |
| `k8s-oomkilled`           | Docker runs with `eclipse-temurin:21-jdk`: exit 137, `OOMKilled`, and the default direct-memory cap for each collector     | 6                             | 99 checks passed       |
| `kafka-rebalance-loop`    | client log from a local Kafka 4.1.0 run (classic group protocol) showing the poll timeout and the failed commit            | 7                             | 135 checks, 0 failures |
| `outbox-publishing-stall` | serialized record size with kafka-clients 3.7.0 and 4.1.0; `RecordTooLargeException`; reordering from `experiments/outbox` | 7                             | 113 checks, 0 failures |
| `redis-cache-stampede`    | none; all numbers come from one deterministic model                                                                        | 6                             | 115 checks passed      |

**Pilot.** `incident-retry-storm-cascade` received the leadership pilot in P7B.2 (see "Incident leadership").

**Unchanged.** `jvm-memory-leak`, `kafka-duplicate-processing` and `postgres-deadlocks`, which were already enriched.

**Reference postmortems.** All 16 incidents now have one. The six added in P7B.3 are annotated worked examples for the learner to compare with their own postmortem, and they are not scored.

**Review results.** Each enrichment was reviewed by an independent model against the sources named in its review block (for example the HikariCP README, Hibernate 6.6 documentation and source, Kafka configuration documentation and KIP-345, cgroup v2 documentation, and the XFetch paper). The findings were applied and re-reviewed.

- `hikari-pool-exhaustion` was `verified` by reasoning at `v3.2.0`. It is now `reviewed` by a second model, because the validator does not allow a second-model review to mark an item `verified`.
- All 16 incidents are now `reviewed`, and none is `verified`.

## New incidents

### Delivered catalogue

| Incident                               | Title                                                                                   | Wave | Stack and context                   | Deployment-triggered                          | Leadership |
| -------------------------------------- | --------------------------------------------------------------------------------------- | ---- | ----------------------------------- | --------------------------------------------- | ---------- |
| `incident-thread-pool-starvation`      | Freight quotes stop for good after an eight-second burst                                | 1    | Java executors, HikariCP            | no; a burst, three days after the last deploy | no         |
| `incident-kafka-hot-partition`         | Telemetry rollups fall behind while most consumers sit idle                             | 1    | Python consumers, Kafka             | no                                            | no         |
| `incident-lease-expiry-stale-writer`   | Short picks and phantom sold-outs at one warehouse after a routine stock reconciliation | 1    | Java, lease service, PostgreSQL     | no                                            | yes        |
| `incident-migration-lock-queue`        | Nobody can check out at lunchtime peak, minutes after a routine deploy started          | 2    | Flyway migration, PostgreSQL        | yes                                           | yes        |
| `incident-event-schema-semantic-break` | SLA credits to merchants jump fivefold while every schema check stays green             | 2    | Avro events, Kafka                  | yes                                           | yes        |
| `incident-stale-reads-after-failover`  | Resolved tickets reopen and replies vanish after a night-time database failover         | 2    | PostgreSQL asynchronous replication | no; a host failure                            | yes        |

The plan's diversity targets are met:

- one Python-context incident: the hot partition;
- incidents not triggered by a deployment: the hot partition, lease expiry and the failover;
- meaningful evidence uncertainty:
  - lease expiry has a rotated GC log, so the pause is inferred;
  - in the failover, the number of lost commits is deliberately uncertain;
- interacting contributing factors: lease expiry;
- recovery that puts data correctness before throughput: lease expiry and the schema break.

### Failure mechanisms

- **Thread-pool starvation.** Tasks wait on other tasks in the same bounded executor. After an eight-second burst every worker is waiting, and the service stays stuck after the burst ends. The JVM reports no deadlock. A healthy HikariCP pool is the decoy, and a larger pool only moves the threshold.
- **Kafka hot partition.** One tenant's key dominates the traffic, so one partition lags while the other consumers are idle. Extra consumers do not help, and adding partitions moves other keys but not the hot one. The incident covers salting, its cost to per-device ordering, and idempotent rollups.
- **Lease expiry.** A GC pause longer than the lease TTL lets a stale leader write inventory deltas after another holder has the lease. Recovery puts correct stock before throughput. The fix is a fencing token checked by the store, plus idempotency.
- **Migration lock queue.** A non-rewriting `ADD COLUMN` waits for `ACCESS EXCLUSIVE` behind a 52-minute `REPEATABLE READ` export, and every checkout query queues behind it. The rubric asks for blocker versus waiter, and `lock_timeout` with retries.
- **Semantic schema break.** A delay field changes from seconds to milliseconds in the same Avro field, so every compatibility check passes. The learner must:
  - attribute events across a rolling-deploy overlap with no version header;
  - meet a replay deadline that retention sets;
  - choose between rollback and an idempotent replay;
  - reconcile the credits already sent.
- **Stale reads after failover.** A lagging asynchronous standby is promoted and acknowledged commits are lost. The unfenced old primary keeps accepting writes. Stale routing and a response cache are the alternative explanations. The incident covers:
  - the RPO incurred against the stated one;
  - WAL forensics with `pg_waldump` on a separate copy;
  - id collisions across tenants.

### Technical reproduction and verification provenance

| Incident                    | What was run (record in `docs/verification/part7b/incidents/`)                                                                                                                            | Versions                                                                                                           | Consistency script |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------ |
| thread-pool-starvation      | the same-pool program under bursts, with full successive `jstack` and `jcmd` dumps; separate pools and a larger pool as controls (`thread-pool-starvation/`)                              | Temurin JDK 21.0.5+11, HikariCP 7.1.0 with in-memory H2 2.5.252, Windows 11                                        | 101 checks passed  |
| kafka-hot-partition         | a single-node broker with Python producers and consumers: per-partition lag, assignment and key frequency; extra consumers; added partitions (`kafka-hot-partition/`)                     | `apache/kafka:4.1.0`, CPython 3.11.2, confluent-kafka 2.16.2 (librdkafka 2.16.0)                                   | 110 checks passed  |
| lease-expiry                | a deterministic virtual-clock reproduction (no fencing, fencing, restart, fencing with idempotency); a conditional write on PostgreSQL; the JDK 21 GC log format (`lease-expiry/`)        | Python 3.11.2, PostgreSQL 17.6, `eclipse-temurin:21-jdk` (GC log line format only; the pause values are synthetic) | 135 checks passed  |
| migration-lock-queue        | the Part 7.0 lock-queue run, plus cancel, terminate, a removed client and `transaction_timeout` (`migration-lock-queue/`)                                                                 | PostgreSQL 17.2 (`postgres:17`)                                                                                    | 158 checks passed  |
| event-schema-semantic-break | serialized events decoded by old and new readers; an idempotent replay; an offset reset refused while the group is active and a reset past the log start (`event-schema-semantic-break/`) | fastavro 1.14.0, CPython 3.11.2, `apache/kafka:4.1.0`                                                              | 151 checks passed  |
| stale-reads-after-failover  | the Part 7.0 failover run, plus LSNs, timeline history, lost commits in the old WAL, a forensic copy, `pg_rewind --dry-run` and synchronous replication (`stale-reads-after-failover/`)   | PostgreSQL 17.2 (`postgres:17`), Docker 29.8.2                                                                     | 215 checks passed  |

Each consistency script recomputes the related numbers in its incident from one model and checks them against the incident text. Where the incident quotes observed output, the script also checks the quoted lines against the recorded run.

### Synthetic versus observed evidence

- **Label on every exhibit.** Each is one of:
  - observed (from a recorded local run);
  - derived (computed from observed values);
  - synthetic but consistent (from the incident's consistency script);
  - illustrative.
- **Production-scale numbers.** They are synthetic but consistent in every incident: pools, rates, money, pod counts and timelines at scale. They come from the scripts, not from a production system.
- **Observed exhibits.** They come only from the small local runs listed above.

These were **not reproduced**:

- **NAT idle timeout.** It is stated arithmetic only, in the network lesson and the pool-sizing question.
- **A missing intermediate certificate.** The TLS record did not reproduce it.
- **Virtual-thread dumps.** Platform threads only, in both the thread-dump lesson and the starvation incident.
- **A replica in point-in-time recovery.** The backup run had no replica, and it used a time target only.
- **cgroup v2 memory files** in `k8s-oomkilled` are synthetic. The host runs cgroup v1.
- **For stale reads after failover:**
  - BMC or IPMI fencing;
  - a failover manager such as Patroni;
  - quorum synchronous replication;
  - real inter-site latency (the latency figures are synthetic);
  - crash recovery on reboot (a network disconnect stood in for the host failure; the journal lines are illustrative).
- **No schema registry was run** for the schema incident. Registry behaviour is inferred from the identical canonical form and the Confluent documentation.
- **The hot partition's production setup** (Kafka 3.8, three brokers) and its PostgreSQL writes were not reproduced.
- **The migration run had no application:** no Flyway, HikariCP or Kubernetes.

**Network runs.** In the first two attempts of `network-diagnosis.sh`, before `--dns` was added, the client used Docker's embedded resolver. So a few lookups of names under the reserved `.test` domain may have reached the host's normal resolver. `docs/verification/part7b/network-diagnosis.md` records this.

### Remaining limitations of the new incidents

- **One run, one machine.** Each run was one run on one Windows machine, with Docker on cgroup v1. Timings come from sleeps and are not performance measurements.
- **Hot partition and thread-pool starvation** have no leadership rehearsal. The hot-partition record says its stakeholder content would largely repeat the pilot.
- **`pg_rewind`** was run with `--dry-run` only.

## Incident leadership

### Implemented interface

**Where.** The leadership panel (`src/features/incident/LeadershipPanel.tsx`, `src/domain/incident/leadership.ts`) appears only in the debrief, after the attempt is recorded. Before the debrief, no leadership text is in the page.

**The incident provides** an optional `leadership` block, validated by `IncidentLeadershipSchema`:

- roles with responsibilities and constraints;
- stakeholders with their needs and update cadence;
- impact facts, each with a unit and the exhibit it comes from;
- the recovery decision, with its options and constraints.

**Revealed only after submission:**

- escalation guidance;
- annotated reference updates, one per audience, each with worse alternatives;
- reference impact ranges with their arithmetic;
- a descriptive rubric without weights.

### Supported deliverables

The learner writes:

- a role plan: incident commander, operations lead, communications lead, scribe, subject-matter expert and business owner;
- an impact estimate with a low and a high value, a unit and assumptions;
- a decision log, with alternatives and risk for each decision;
- updates for each audience the incident lists, each answering six questions: what happened, impact, current state, actions, next update and unknowns;
- an escalation note;
- follow-up actions with owners;
- the rubric criteria they tick after the reveal.

Submission needs at least one update that answers all six questions, and it can happen only once. The postmortem gained seven optional sections:

- context;
- trigger;
- mechanism;
- missing safeguards;
- detection delay;
- mitigation delay;
- uncertainty.

It also gained causal-analysis guidance and self-review criteria. The fourteen existing postmortem field ids are kept, so a postmortem saved before Part 7B renders exactly as before.

### Incidents with a leadership exercise

| Incident                               | Note                                               |
| -------------------------------------- | -------------------------------------------------- |
| `incident-retry-storm-cascade`         | the pilot (P7B.2)                                  |
| `incident-lease-expiry-stale-writer`   | Wave 1                                             |
| `incident-migration-lock-queue`        | Wave 2; customer-facing, with a status-page update |
| `incident-event-schema-semantic-break` | Wave 2                                             |
| `incident-stale-reads-after-failover`  | Wave 2                                             |

That is five incidents, above the plan's target of three. The incident list shows an "Optional leadership rehearsal" badge on each.

### Persistence and export

The full record is `docs/verification/part7b/leadership-persistence.md`.

- **Storage.** Leadership work is stored in the existing incident session state, under the key `leadership`. These are unchanged:
  - no new store;
  - `DATA_VERSION`;
  - the cloud format;
  - the 5 MiB snapshot limit.
- **Caps.** Every field and list is capped, and the whole value has a budget of 64 KiB per run. An edit that would exceed the budget is cut to what still fits, and a new entry is refused. The panel shows how much of the budget is used.
- **Closed format.** Unknown keys are dropped. Old or malformed data reads as empty.
- **Export.** It is carried unchanged through export and import, the import merge, the three-way sync merge and the cloud envelope. Tests cover each path. The Markdown postmortem export includes the leadership work.
- **Worst case.** One maximal run adds 65,536 bytes. With five incidents showing the panel, one maximal run of each adds 327,680 bytes, 6.25% of 5 MiB.
  - The record's scope table, written at P7B.2, now also lists the five incidents with a leadership block.
  - The number of runs is unbounded, as it already was for notes and postmortems.

### Self-assessment boundaries

- **Not scored.** Leadership and postmortem writing never enter the incident score, attempts, confidence, mastery or the planner.
  - `tests/unit/incidentLeadership.test.ts` shows an identical score and attempt with and without leadership input, and pins the attempt to its pre-7B fields.
  - `tests/integration/incidentLeadership.test.tsx` submits a run through the page both ways and asserts that the recorded attempts are deep-equal.
- **Not professional evidence.** The rehearsal is practice on fictional scenarios. It is not evidence of professional incident leadership, and the app says so. The audit credits it only as B (`introduced`) for C-LEAD-INCIDENT-LEADERSHIP and C-LEAD-STAKEHOLDER-COMM, never I.
- **Not scored by owner decision.** Leadership is not scored, so the scoring half of `GAP-INCIDENT-LEADERSHIP-LAYER` will not be done.

## Educational impact

### Updated mappings

- **Totals.**

  |              | `v3.2.0` | Now   |
  | ------------ | -------- | ----- |
  | Competencies | 168      | 168   |
  | Mappings     | 1,918    | 2,027 |
  | Gaps         | 115      | 115   |

  `audit:competencies -- --check` reports 0 errors.

- **New mappings.** 113 mappings were added, and 4 were removed. They are in `mappings/p7b-0-conc-dist-msg-db.json` (13), `p7b-0-net-fwk-rel-lead.json` (11), `p7b-1.json` (41) and `p7b-6.json` (48).
- **Rules applied in P7B.6:**
  - a simulated incident credits F and D, never E;
  - a leadership rehearsal credits at most B.
- **Dimension states raised by the incidents to `practised`** (F):
  - C-MSG-CDC-SCHEMA-EVOLUTION;
  - C-MSG-REPLAY-RECOVERY;
  - C-DIST-PARTITIONING-SKEW;
  - C-DIST-LEASES-FENCING.
- **Integration.** The six new incidents are linked from 9 concepts, 9 lessons and 2 visualizers, and they were added to the track's incidents.
  - They were placed in seven specializations: production, Java, database, distributed messaging, architecture, Python and Staff. In the Staff extension, the leadership rehearsal is stated as optional and never scored.
  - Missing prerequisite lessons were placed before each incident.
  - The knowledge paths `process-to-saturated-pool` and `bytes-to-durable-commit` were extended.
  - `docs/HOW_TO_USE_THE_ACADEMY.md` has a Production Incident Lab section.

**`se-replay` is unassessed.** The registry concept `schema-evolution` has four objectives. Its assessment list maps items to `se-compat-modes`, `se-semantic` and `se-cdc`, but none to `se-replay`, which is planning a replay. The lesson `messaging-schema-evolution` teaches that objective. So the content report lists the concept with "1 objective(s) unassessed" (`docs/FOUNDATIONS.md`), and it is not counted as substantive.

The audit is a separate record. Its `p7b-6.json` mapping credits `incident-event-schema-semantic-break` with F and D for the competency C-MSG-REPLAY-RECOVERY. That credit does not make the registry objective assessed.

### Gap dispositions

| Gap                                               | Priority | Status              | What remains                                                                                                                                              |
| ------------------------------------------------- | -------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GAP-INCIDENT-THREAD-POOL-STARVATION`             | high     | addressed           | —                                                                                                                                                         |
| `GAP-INCIDENT-LEASE-FENCING`                      | high     | addressed           | —                                                                                                                                                         |
| `GAP-INCIDENT-MIGRATION-LOCK-QUEUE`               | high     | addressed           | —                                                                                                                                                         |
| `GAP-INCIDENT-SCHEMA-EVOLUTION`                   | high     | addressed           | —                                                                                                                                                         |
| `GAP-INCIDENT-REPLICATION-FAILOVER`               | high     | addressed           | —                                                                                                                                                         |
| `GAP-INCIDENT-PARTITION-SKEW`                     | medium   | addressed           | —                                                                                                                                                         |
| `GAP-INCIDENT-BASIC-NOT-ENRICHED`                 | medium   | addressed           | —                                                                                                                                                         |
| `GAP-DB-MIGRATION-PRACTICE`                       | high     | addressed           | in Part 7.0; reused as a prerequisite                                                                                                                     |
| `GAP-SEC-KEY-ROTATION-NOT-TAUGHT`                 | high     | addressed           | in Part 7.0; reused as a prerequisite                                                                                                                     |
| `GAP-INCIDENT-LEADERSHIP-LAYER`                   | high     | partially addressed | the multi-team case study ending in an organisation-wide corrective action; the scored half will not be done (owner decision: leadership is never scored) |
| `GAP-NET-DIAGNOSIS-EVIDENCE`                      | high     | partially addressed | DNS and TCP F rest on one closed item each; G, H and I not delivered; NAT idle timeout, MTU, asymmetric routing and partial loss not reproduced           |
| `GAP-CONC-DEADLOCK-DIAGNOSIS-PRACTICE`            | medium   | partially addressed | E missing; virtual-thread dumps not covered; the learner captures nothing                                                                                 |
| `GAP-DIST-LEASES-FENCING-PRACTICE`                | medium   | partially addressed | no independent-recall (C) item; the exercise has no real lease service or concurrency                                                                     |
| `GAP-MSG-SCHEMA-EVOLUTION-CDC`                    | medium   | partially addressed | no registry run; Protobuf and JSON Schema not shown; CDC explained but not assessed; I missing                                                            |
| `GAP-MSG-REPLAY-REPROCESSING`                     | medium   | partially addressed | the replay commands were not run against a broker; `se-replay` has no dedicated assessment                                                                |
| `GAP-DB-BACKUP-RECOVERY-TEACHING`                 | medium   | partially addressed | no exercise (E); time target only, no LSN or xid target and no replica; F rests on one closed item                                                        |
| `GAP-NET-TLS-CERT-MTLS`                           | medium   | partially addressed | D and F rest on one item; G not delivered; missing intermediate, revocation and NAT idle timeout not reproduced                                           |
| `GAP-NET-POOL-METRICS`                            | medium   | partially addressed | no pool dashboards from several tiers; C and I not delivered                                                                                              |
| `GAP-FWK-STARTUP-FAILURE-DIAGNOSIS`               | medium   | partially addressed | no assessed item for the property-binding failure or a `--debug` conditions report; `spring-boot-starter` only                                            |
| `GAP-REL-RCA-POSTMORTEM-WRITING`                  | medium   | partially addressed | critiquing a flawed postmortem; no scoring, deliberately                                                                                                  |
| `GAP-INCIDENT-AMBIGUOUS-EVIDENCE-STACK-DIVERSITY` | low      | partially addressed | further ambiguous-evidence and non-Java incidents, deferred by the owner                                                                                  |
| `GAP-INCIDENT-DATA-INTEGRITY-RECOVERY`            | high     | deferred            | the silent-data-corruption incident (backlog)                                                                                                             |
| `GAP-INCIDENT-DNS-NETWORK-DIAGNOSIS`              | medium   | deferred            | the DNS resolution failure incident (backlog)                                                                                                             |
| `GAP-INCIDENT-KEY-ROTATION`                       | medium   | deferred            | the JWT signing-key rotation outage incident (backlog)                                                                                                    |
| `GAP-SEC-INCIDENT-RESPONSE-MISSING`               | medium   | deferred            | further security incidents (backlog)                                                                                                                      |
| `GAP-MSG-CONSUMER-GROUP-DIAGNOSIS`                | medium   | withdrawn           | redundant (see "Audit reconciliation")                                                                                                                    |
| `GAP-DB-LOCK-DIAGNOSIS`                           | low      | withdrawn           | redundant (see "Audit reconciliation")                                                                                                                    |
| `GAP-TRACK-MVCC-INTERNALS`                        | low      | confirmed           | outside this scope; the vacuum and bloat incident is deferred                                                                                             |

**Status notes brought up to date.** Six P7B.1 notes described the state at P7B.1 (for example "GAP-INCIDENT-LEASE-FENCING stays confirmed"). They now say how the incident gaps were dispositioned later: the lease, schema-evolution and replay notes point to the incidents that addressed them; the backup note says the data-integrity incident was deferred; the pool-metrics note says no question yet draws on the enriched Hikari incident's metrics, which remains open.

**Thread-dump acceptance.** The deadlock-diagnosis acceptance asks for an incident with at least two evidence reveals and a scoring path that rewards comparing dumps before restarting. In incident-thread-pool-starvation the key step `thread-dumps` reveals two exhibits (three successive dumps and their comparison) and counts toward the investigation score; the investigation phase comes before the restart mitigation, and a self-assessed rubric criterion asks for dumps before any restart. The gap stays partially addressed for its other remaining items (no implementation evidence, no virtual-thread dumps, nothing captured by the learner).

### All 115 gaps

| Status              | `v3.2.0` | Now |
| ------------------- | -------- | --- |
| addressed           | 21       | 28  |
| partially addressed | 13       | 25  |
| confirmed           | 79       | 54  |
| deferred            | 2        | 6   |
| withdrawn           | 0        | 2   |

### Remaining high-priority gaps

There are 25 high-priority gaps: 8 addressed, 7 partially addressed, 9 confirmed and 1 deferred. These remain open:

| Status              | Gap                                    | Home |
| ------------------- | -------------------------------------- | ---- |
| confirmed           | `GAP-DESIGN-BASIC-NOT-ENRICHED`        | 7A   |
| confirmed           | `GAP-DESIGN-MULTI-REGION`              | 7A   |
| confirmed           | `GAP-DESIGN-TENANT-ISOLATION`          | 7A   |
| confirmed           | `GAP-DESIGN-IDENTITY-TRUST`            | 7A   |
| confirmed           | `GAP-LEAD-RFC-WRITING`                 | 7C   |
| confirmed           | `GAP-LEAD-STAKEHOLDER-NOTE`            | 7C   |
| confirmed           | `GAP-STAFF-ADOPTION-PLAN`              | 7C   |
| confirmed           | `GAP-STAFF-ORG-CONSTRAINTS`            | 7C   |
| confirmed           | `GAP-STAFF-STRATEGY-WRITING`           | 7C   |
| partially addressed | `GAP-INCIDENT-LEADERSHIP-LAYER`        | 7B   |
| partially addressed | `GAP-NET-DIAGNOSIS-EVIDENCE`           | 7B   |
| partially addressed | `GAP-SEC-TENANT-ISOLATION`             | 7A   |
| partially addressed | `GAP-CONC-LOCKING-DESIGN-ASSESSMENT`   | 7D   |
| partially addressed | `GAP-PROJECT-PROFILING`                | 7D   |
| partially addressed | `GAP-SEC-NO-EXECUTABLE-PRACTICE`       | 7D   |
| partially addressed | `GAP-TEST-WRITE-TESTS-NO-PRACTICE`     | 7D   |
| deferred            | `GAP-INCIDENT-DATA-INTEGRITY-RECOVERY` | 7B   |

No high-priority 7B gap remains confirmed.

## Platform verification

### Checks

The final local runs were on `809f07a`, in a clean worktree.

| Check                                                                                         | Result                                                                                                                              |
| --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `npm run check` (typecheck, lint, unit and integration tests, validation, audit check, build) | pass: 88 test files, 1,685 tests                                                                                                    |
| `npm run content:validate`                                                                    | 0 errors, 0 warnings                                                                                                                |
| `npm run content:exercises`                                                                   | 18 SQL and 24 Python exercises, 0 failures                                                                                          |
| `npm run content:snippets -- --no-skip`                                                       | 83 passed, 0 failed, 0 skipped                                                                                                      |
| `npm run content:projects`                                                                    | 6 projects, 0 problems                                                                                                              |
| `npm run content:report -- --check`                                                           | pass                                                                                                                                |
| `npm run audit:competencies -- --check`                                                       | 0 errors; 168 competencies, 2,027 mappings, 115 gaps                                                                                |
| `npx playwright test` (Chromium through Edge, and Firefox)                                    | 93 passed, 6 skipped, 0 failed; includes the accessibility, isolation and security specs and the new `tests/e2e/leadership.spec.ts` |
| `npm run test:cloud` against the local Supabase stack                                         | 14 of 14 (3 files)                                                                                                                  |
| `npm run test:db` (pgTAP)                                                                     | 58 of 58; the stack was stopped afterwards                                                                                          |

The checks run on this report's documentation changes are listed under "Checks on this report's changes" below.

### Security regression

- **Unchanged.** The Code Lab sandbox, the CSP, package refusal and the isolation tests are unchanged, and the Playwright isolation and security specs pass.
- **New exercise.** `exercise-py-lease-fencing` runs in the existing Python worker with no new capability.
- **Learner text.** Leadership and postmortem text is never sent to a third party.
- **No shell commands.** The web app runs none. The commands in the incidents are simulated output.

### Cloud regression

- **Unchanged.** The cloud snapshot format, its 5 MiB limit and the persistence schema (`DATA_VERSION`).
- **Tests.** The `leadership` key travels inside the existing session state; the tests listed under "Persistence and export" cover its paths. `test:cloud` (14 of 14) and `test:db` (58 of 58) pass against the local stack.
- **Production.** No Supabase resource was provisioned and no GitHub OAuth was configured; production sync is still not configured. (The owner has since configured it; see "Release".)

### Performance

Measured with `npm run perf:startup`, 5 runs per scenario, msedge 158.0.4370.61, on local production builds of `v3.2.0` (`e65c5e4`) and Part 7B (`809f07a`). The record is `docs/perf/part7b-local.md`, with the raw runs in `docs/perf/part7b-before-local.json` and `part7b-after-local.json`.

| Metric (median)                               | `v3.2.0` | Part 7B |
| --------------------------------------------- | -------- | ------- |
| Dashboard usable, cold-empty (ms)             | 583      | 593     |
| Dashboard usable, slow-mobile (ms)            | 6,566    | 6,679   |
| Compressed JS before usable (KiB)             | 590      | 598     |
| Requests before usable                        | 101      | 101     |
| Question opened during slow-mobile start (ms) | 15,982   | 17,195  |
| JS transferred in total, cold-empty (KiB)     | 3,339    | 3,496   |

- **Before usable.** The 8 KiB more before usable is the larger metadata index: the incident metadata and the new lessons. Incident exhibits stay in lazy chunks, and the metadata test asserts the exact start-up key set.
- **Slow mobile.** The background-load delay grew by about 1.2 s. This is the known backlog item, and it grows with content.
- **Limits.** One machine; throttling is emulated.

### Accessibility

Automated only:

- `tests/e2e/leadership.spec.ts` runs axe on the leadership panel and checks reflow at 320 CSS pixels.
- The existing accessibility spec covers the incident list and two incident pages.

No manual or assistive-technology testing took place.

### CI and deployment

- **CI.** Every Part 7B commit's CI run (check, cloud, projects and deploy) succeeded; the run ids are in the commit table.
- **Deploy.** The deploy after `809f07a` published Part 7B to GitHub Pages.

### Live check

After the `809f07a` deploy, Edge on https://kostasvam.github.io/senior-backend-academy/ showed:

- 16 "Enriched evidence" entries and 5 "Optional leadership rehearsal" badges in the incident list;
- the three Wave 2 incidents, which open;
- no leadership panel before the debrief;
- "Version 3.2.0" in Settings.

### Intermittent failures

None of the three new failures was reproduced, and no retry was added for any of them; all three are load-related. The fourth item, the Part 7D exercise-test timeout, is carried over and still unresolved.

1. `tests/integration/flows.test.tsx` ("daily plan") failed once under full-suite load. It passed 3 of 3 alone, and the next full run passed.
2. `tests/integration/incidentLeadership.test.tsx` timed out on 4 tests in one full run. It passed alone and in the full rerun.
3. One run of the `contentMeta` unit file failed to load, then passed alone.
4. The Part 7D exercise-test timeout (`tests/unit/exercise.test.ts`) is still unresolved.

### Checks on this report's changes

Both were run locally on `809f07a` plus the P7B.7 documentation changes, before commit:

- `npm run check`: pass, with 88 test files and 1,685 tests; validation reported 0 errors and 0 warnings, and the audit check 0 errors.
- `npm run content:report -- --check`: pass. `docs/COVERAGE.md`, `docs/FOUNDATIONS.md` and the README statistics are up to date.

`npm run audit:competencies` and `npm run content:report` regenerated nothing: the generated documents were already current. Playwright, the cloud tests and the pgTAP tests were not rerun for the documentation changes. CI for this commit has not run yet.

## Data and privacy

- **Unchanged:**
  - `DATA_VERSION`;
  - the cloud format and its 5 MiB limit.
- **Leadership notes** live in the incident session state, capped at 64 KiB per run, and they are included in export.
- **Learner-written notes** are never sent to third parties.
- **No shell commands** run from the web app.
- **Scoring, attempts and mastery** are unchanged. A test proves that leadership input does not change them.

## Readiness for Part 7A

Part 7A is not started, and nothing below implements it. The prerequisite gaps that the 7A designs depend on are listed in `docs/PART7_DEPENDENCIES.md`, and every one has been delivered at least in part. Part 7B adds diagnosis practice on top of them.

| 7A area                         | Prerequisites now in place                                                                                                                                                                                                                       | Still open for 7A                                                                                                           |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| Multi-region architecture       | `GAP-DB-FAILOVER-PROMOTION` (partially addressed, Part 7.0 lesson); the stale-reads incident (promotion, fencing, RPO incurred against RPO stated, synchronous replication); the backup and PITR lesson (RPO and RTO)                            | `GAP-DESIGN-MULTI-REGION` and `GAP-DIST-WORKFLOW-MULTIREGION` are confirmed; the learner never runs a failover (E)          |
| Multi-tenant SaaS design        | `GAP-SEC-TENANT-ISOLATION` (partially addressed: Part 7.0 lesson, Part 7D executable `rest-api/tenant-isolation` stage); the hot-partition incident (one tenant's key skews a partition); cross-tenant id collisions in the stale-reads incident | `GAP-DESIGN-TENANT-ISOLATION` is confirmed; transfer (H) remains for tenant isolation                                       |
| Identity and access management  | `GAP-SEC-OAUTH-OIDC-THIN` and `GAP-SEC-KEY-ROTATION-NOT-TAUGHT` (addressed in Part 7.0); the TLS and mutual-TLS worked example (P7B.1)                                                                                                           | `GAP-DESIGN-IDENTITY-TRUST` is confirmed; the key-rotation incident is deferred; the design needs a security-focused review |
| Migration and rollout reasoning | `GAP-DB-MIGRATION-PRACTICE` (addressed); the migration lock-queue incident; the `schema-evolution` concept and lesson (compatibility modes, upgrade order); the semantic-break incident (rollout overlap, rollback against replay)               | `GAP-DESIGN-MIGRATION-THIN` is confirmed                                                                                    |
| Observability architecture      | `GAP-PROJECT-TRACING-LOGGING` (addressed in Part 7.0); network diagnosis evidence and thread-dump reading (P7B.1); misleading signals explained in all 16 incidents                                                                              | `GAP-DESIGN-OBSERVABILITY-PLATFORM` is confirmed                                                                            |
| Existing design enrichment      | for `design-job-scheduler`, the first design to enrich: the leases and fencing lesson, the exercise and the lease-expiry incident; for the idempotency and payment designs: idempotent replay in the schema incident                             | `GAP-DESIGN-BASIC-NOT-ENRICHED` is confirmed; 12 designs are not enriched                                                   |

Part 7A still needs an approved specification. Owner decision 4 also applies to it: the resources behind 7A's competencies and gaps must be inspected in full before work starts. Nothing in Part 7B blocks 7A.

## Release

The owner accepted Part 7B at `46ebfa8` and approved `v3.3.0`.

- **Release commit:** `8244f6a`, which sets the version to 3.3.0. The local checks were rerun on it:
  - `npm run check`: 1685 of 1685 tests;
  - Code Lab exercises: 18 SQL and 24 Python, 0 failures;
  - snippets: 83 of 83;
  - the content report, the project archives and the competency audit: clean;
  - `npm run content:projects -- --run`: all six project suites ran with JDK 21 (Temurin 21.0.5), including their incorrect implementations, with 0 problems;
  - Playwright: 93 passed and 6 skipped.
- **CI on `main`:** run 48993443943. Check, cloud, projects and deploy succeeded.
- **Tag:** annotated `v3.3.0` at `8244f6a`, titled "v3.3.0 — Production incident lab".
- **GitHub release:** https://github.com/KostasVam/senior-backend-academy/releases/tag/v3.3.0. The notes list the main limitations and refer to this report for the full record.
- **Live check:** Settings on the deployed site shows "Version 3.3.0", checked with Edge.

The release does not resolve any limitation listed in this report.

One carried-over limitation has changed since this report was written: the owner has configured production cloud sync. Only the owner's GitHub sign-in and first upload were verified, manually by the owner; the production acceptance checklist in `docs/CLOUD_SYNC_SETUP.md` is still pending. The limitation is kept below as it was written.

## Release proposal (as made before approval)

The proposal is `v3.3.0`, a compatible minor release. It contains Part 7B, at the commit that carries this report once its CI and deploy succeed.

- **Why minor.** It adds content and an optional feature. It does not change the data format, the cloud format or scoring, and existing learner data loads unchanged.
- **Not tagged.** Tagging needs separate owner approval.
- **Version.** The app still reports 3.2.0. The version bump in `package.json`, `package-lock.json` and Settings belongs to the release step after approval.

## Unresolved limitations

- **No human review.** Second-model review is not independent expert verification. The reviewers' own unverified points are written into each item's review limitations.
- **Synthetic production numbers.** Production-scale numbers in every incident are synthetic but consistent. Observed exhibits come from small local runs on one machine.
- **Not reproduced.** The items listed under "Synthetic versus observed evidence".
- **Leadership.**
  - It is self-assessed and unscored, by design.
  - The multi-team case study was not built.
  - It is rehearsal, not evidence of professional leadership.
- **Deferred incidents:**
  - DNS resolution failure;
  - JWT signing-key rotation outage;
  - silent data corruption;
  - further security incidents;
  - further ambiguous-evidence and Python incidents;
  - the vacuum and bloat incident.
- **Partially addressed gaps.** Twelve 7B gaps remain partially addressed (table above).
- **`se-replay`** has no assessment in the concept registry.
- **Intermittent tests.** Three load-related intermittent failures were seen and not reproduced. The Part 7D exercise-test timeout is still unresolved.
- **Carried over from Part 7D:**
  - the ports-and-adapters stage is deferred;
  - production cloud sync is not configured (since configured by the owner, with production acceptance pending; see "Release");
  - the slow-network first-content delay is a backlog item, now 17.2 s on emulated slow mobile.
- **Single measurement machine.** Performance is measured on one desktop with emulated throttling.
- **Unbounded runs.** The number of incident runs is unbounded, so the per-run leadership budget does not bound a learner's total data.
