# Production incident coverage audit

Part 6.2 semantic audit, specification sections 23 to 25. This document evaluates the 10 production incidents in `src/content/incidents/`, assesses what they teach about incident leadership, evaluates the nine proposed Part 7B incident candidates, and gives a reasoned view on the 19-incident planning target.


> **Status after Part 7B.** This audit describes the catalogue at Part 6.2: ten incidents, four of them enriched, and no leadership practice.
>
> - Part 7B enriched the six basic incidents.
> - It added six of the nine candidates in section 5: thread-pool starvation, Kafka hot partition, distributed lock lease expiration, database migration lock queue, breaking event schema and stale reads after failover.
> - It added an optional, self-assessed leadership rehearsal to five incidents, which is never scored.
> - The owner deferred the DNS failure, signing-key rotation and silent data corruption candidates.
>
> The audit below is not updated. See `docs/PART7B_REPORT.md`.


> **Gap identifiers.** The gap ids in this document are those of the consolidated register (`docs/COMPETENCY_GAPS.md`). During consolidation, duplicate gaps raised by different audit groups were merged into one id, and five gaps raised without the project evidence were withdrawn (`docs/PART6_2_REPORT.md`).

## 1. Method and limits

All ten incident files were inspected. For every incident the alert, context, timeline, evidence catalogue (category, caption and exhibit kind of each exhibit), steps, hypotheses, mitigations, fixes, `notesRubric` and `debrief` were read in full. For the four enriched incidents (those with a `lab` section) the `lab` part was also read in full: starting hypotheses, misleading exhibits, recovery signals and rubric, and the postmortem reference. The individual numeric tables, log excerpts and code exhibits were read for the incidents' key exhibits and skimmed elsewhere, so this audit does not claim to have re-checked every figure in every exhibit.

The platform code that scores and reviews incidents (`src/domain/incident/review.ts`) was also read, because several criteria in section 23 (communication, postmortem, recovery) are provided by the platform for every incident and not by the incident files.

Not done: the technical claims in the incidents were not re-verified against real systems. The review blocks in the files record the following provenance, and this audit does not upgrade it:

| Incidents | `review` block |
|---|---|
| hikari-pool-exhaustion | `verified`, method `reasoning`, 2026-12-06 |
| hibernate-n-plus-one, k8s-oomkilled, kafka-rebalance-loop, outbox-publishing-stall, redis-cache-stampede | `reviewed`, method `reasoning`, 2026-12-06 |
| postgres-deadlocks, kafka-duplicate-processing, jvm-memory-leak, retry-storm-cascade | `reviewed`, method `docs`, `second-model`, 2026-12-08, with stated limitations (post-mitigation figures are invented for the exercise; none reviewed by a human) |

No finding below is the result of human review.

### The two tiers

The six basic incidents share one structure: `alert`, `context` (summary and service graph), `timeline`, `evidence` (8 to 11 exhibits of kinds series, table, code, trace, deploys), `initialEvidence`, `steps` (8 to 10 investigative actions, each with a cost in minutes, a value of key, supporting, low or misleading, and a rationale), `hypotheses` (five or six, with verdicts root, contributing or wrong), `mitigations` (six, with effects such as resolves, reduces, neutral, harmful), `fixes` (six, with qualities root, defense, cosmetic, harmful), `notesRubric`, `debrief` and `references`.

The four enriched incidents (postgres-deadlocks, kafka-duplicate-processing, jvm-memory-leak, retry-storm-cascade) add:

- a `kind` on each step;
- a `consequence` text on each mitigation and, for most of them, post-mitigation `evidence` exhibits that the learner can open after choosing (for example the quarter-hour error series after disabling the import);
- a `lab` object with `startingHypotheses` shown before investigation, `misleading` (two exhibits per incident, each with an explanation of why the signal misleads and why it is explainable), `recovery` (signals to watch and why a mitigation does not remove the root cause), three incident-specific rubrics (`evidence`, `reasoning`, `recovery`), and a `postmortem` reference with `contributing`, `detection` and `actions`;
- in postgres-deadlocks, `alternativePaths` for the ideal diagnostic order.

Platform features that apply to every incident, basic or enriched: a 14-field postmortem editor with a four-item rubric (blameless, system causes, impact, specific actions) and Markdown export; a generic recovery and reasoning rubric used when an incident has none of its own; and a "communication" judgment dimension whose rubric is the incident's `notesRubric`.

## 2. Evaluation matrix (section 23)

Legend:

- **S** substantive: dedicated, incident-specific content that a learner is assessed on or must use.
- **P** partial: present but implicit (only in explanatory prose), generic (platform default) or thin.
- **A** absent.

Columns: the four enriched incidents first, then the six basic ones. PG postgres-deadlocks, KD kafka-duplicate-processing, JM jvm-memory-leak, RS retry-storm-cascade; HB hibernate-n-plus-one, HK hikari-pool-exhaustion, K8 k8s-oomkilled, RB kafka-rebalance-loop, OB outbox-publishing-stall, RC redis-cache-stampede.

| Criterion | PG | KD | JM | RS | HB | HK | K8 | RB | OB | RC |
|---|---|---|---|---|---|---|---|---|---|---|
| Initial alert | S | S | S | S | S | S | S | S | S | S |
| Symptoms | S | S | S | S | S | S | S | S | S | S |
| Impact assessment | P | S | P | P | P | P | P | P | P | P |
| Plausible hypotheses | S | S | S | S | S | S | S | S | S | S |
| Metrics | S | S | S | S | S | S | S | S | S | S |
| Logs | S | S | S | S | S | S | S | S | S | S |
| Distributed traces | S | S | S | S | S | S | A | S | S | S |
| Technical exhibits | S | S | S | S | S | S | S | S | S | S |
| Evidence consistency | S | S | S | S | S | S | S | S | S | S |
| Diagnostic actions | S | S | S | S | S | S | S | S | S | S |
| Misleading but explainable signals | S | S | S | S | P | P | P | P | P | P |
| Root-cause analysis | S | S | S | S | S | S | S | S | S | S |
| Mitigation | S | S | S | S | S | S | S | S | S | S |
| Side effects of mitigation | S | S | S | S | P | P | P | P | P | P |
| Recovery verification | S | S | S | S | P | P | P | P | P | P |
| Permanent corrective action | S | S | S | S | S | S | S | S | S | S |
| Postmortem | S | S | S | S | P | P | P | P | P | P |
| Incident leadership | A | A | A | A | A | A | A | A | A | A |
| Communication | P | P | P | P | P | P | P | P | P | P |
| Assessment rubric | S | S | S | S | S | S | S | S | S | S |
| Concept relationships | P | P | P | P | P | P | P | P | P | P |

### What the ratings mean

**Impact assessment.** Every alert states who is affected, and kafka-duplicate-processing quantifies it in a way that changes the response (27 orders today, 69 in three days, about 1.3 million captures, 14 tickets, which is why refunds come first). In the others impact is stated but never estimated or prioritised by the learner. No incident asks the learner to estimate business impact (revenue at risk, customers affected, regulatory exposure) from the evidence.

**Hypotheses, root cause, mitigation and fixes (all ten).** These are the strongest part of the set. Each incident has five or six hypotheses with a verdict and an evidence-based reason, a trigger-versus-cause distinction built into the rubric, six mitigations including harmful and neutral ones with reasons, and six fixes graded root, defense, cosmetic or harmful. The wrong options are plausible reflexes (raise the pool size, scale out, restart, resize the database, raise `deadlock_timeout`, switch the GC), which is the right design for diagnosis practice.

**Distributed traces.** Nine of ten have a trace exhibit. k8s-oomkilled has none, which is appropriate: the process was killed by the kernel and a trace would show nothing; the equivalent evidence is the kernel log, the cgroup working-set series and Native Memory Tracking.

**Evidence consistency.** Within the exhibits read, the numbers cross-check (for example 500 x 0.9 s = 450 s against 300 s in the rebalance loop; 6 x 100 connections against `max_connections = 200` in hibernate; the TTL drift of the Redis spikes). The ratings reflect authoring care, not verification against real systems.

**Misleading but explainable signals.** The enriched four have a dedicated `lab.misleading` block with two exhibits each and an explanation of why the signal looks like evidence and why it is explainable (for example the `carrier-adapter responded in 5544 ms` log lines in jvm-memory-leak, which are caller-side GC pauses). The basic six teach the same skill indirectly through steps marked `misleading` or `low` and through wrong hypotheses (the hourly cron job in redis-cache-stampede, the "healthy for five minutes" restart in kafka-rebalance-loop), but there is no per-exhibit explanation and no list of starting hypotheses.

**Side effects and recovery verification.** The enriched four let the learner observe the consequence of a chosen mitigation through further evidence, and `lab.recovery` states the signals to watch, how long to watch (three quarter-hour runs; at least a day of post-GC floor; kill-the-consumer test), and why the mitigation does not remove the root cause. The basic six describe effects only in the `why` text of each mitigation, and recovery verification relies on the platform's generic rubric ("named the signals that show recovery", "kept service recovery apart from root-cause elimination", "checked business invariants"). The basic six do not state which signals confirm recovery for their own scenario.

**Postmortem.** Every incident offers the platform's postmortem editor, so a learner can write one. The enriched four add a reference postmortem (`contributing`, `detection`, `actions`), which covers three of the 14 fields. None includes a reference timeline, owners or due dates for actions. The basic six have only the narrative and prevention list in the debrief.

**Incident leadership.** Absent from all ten. See section 4.

**Communication.** The platform's "communication" dimension is judged against `notesRubric`. Those criteria are technical write-up criteria for a peer reader (mechanism, evidence, trigger versus cause), not stakeholder communication. kafka-duplicate-processing has one item that touches customers (`customers-first`: identify, refund, inform). Therefore P for all and S for none.

**Assessment rubric.** All ten have an authored `notesRubric` with must, senior and staff levels. The enriched four additionally have incident-specific evidence, reasoning and recovery rubrics. The basic six use the platform's generic rubric for those three dimensions.

**Concept relationships.** An incident file carries `module`, `subtopic`, `tags` and `references`, not a list of concept ids. Relationships exist only as back-links: the concept registry cites eight of the ten incidents (hibernate-n-plus-one and redis-cache-stampede are cited by no concept), and specializations list all ten. Rated P for all. The links are neither bidirectional nor linked to catalogue competencies.

## 3. Per-incident notes

Competency ids are from the catalogue in `audit/competencies/competencies/`. Dimension F (diagnosis) is the main dimension for every incident. D (applied reasoning), A (explanation of the failure mechanism through the debrief), and I (written notes and postmortem against a rubric, self-assessed) are listed where the incident really supports them.

### Enriched incidents

**incident-postgres-deadlocks** (databases, advanced). Lock-order cycle between a new 15-minute import job and the reservation path. Strongest points: the learner must read the server log, not the application log, to see both statements; `deadlock_timeout` is explained and rejected as a lever; the long batch transaction is separated as an amplifier from lock ordering as the cause; recovery has to be verified over several quarter-hour runs because the system is quiet between bursts. Competencies: C-DB-LOCKING-CONTENTION (F, D), C-REL-ROOT-CAUSE-ANALYSIS (F), C-REL-INCIDENT-RESPONSE-MITIGATION (F), C-DB-MVCC-ISOLATION (D, isolation level rejected with evidence), C-REL-POSTMORTEM-LEARNING (I, self-assessed). C-CONC-DEADLOCK-DIAGNOSIS is only touched: it concerns thread dumps and in-process deadlocks, and this incident is a database deadlock diagnosed from the server log.

**incident-kafka-duplicate-processing** (kafka, advanced). Redelivery after abrupt pod stops, with a non-idempotent payment capture. Strongest points: repair of customers (refunds) is the first mitigation and the rubric rewards it; "exactly-once" settings on the producer are tested as a neutral and a cosmetic option; `commit-first` is graded harmful because it converts a visible problem into an invisible one; rollback and scale-to-zero are shown to repeat the trigger. Competencies: C-MSG-IDEMPOTENT-CONSUMERS (F, D), C-MSG-DELIVERY-SEMANTICS (F, D), C-DIST-IDEMPOTENT-OPERATIONS (F), C-MSG-CONSUMER-GROUPS-OFFSETS (F, partial), C-SD-FINANCIAL-CORRECTNESS (D, partial: reconciliation as detection). It is the most business-impact-aware incident in the set.

**incident-jvm-memory-leak** (java-jvm, advanced). Unbounded static cache in a release; the post-GC floor rises linearly under constant load. Strongest points: the discriminating measurement (heap after GC across days, restarts and `-Xmx` changes) is the core of the diagnosis; the earlier incident that was closed with "heap too small" and the unopened heap dump is built into the story; slope-based time-to-failure prediction (75 hours at 4g, 125 hours at 6g) is a staff-level rubric item. Competencies: C-LANG-JVM-EXECUTION-AND-MEMORY (F), C-PERF-GC-BEHAVIOUR-TUNING (F), C-PERF-PROFILE-CPU-HEAP (F), C-PERF-PERF-METHODOLOGY (F), C-REL-ROOT-CAUSE-ANALYSIS (F), C-REL-ALERTING-DESIGN (D, partial: alert on the live-set trend).

**incident-retry-storm-cascade** (distributed-systems, expert). Metastable failure: three layers of three retries sustained overload after a 38-second switchover ended. The deepest incident in the set. Strongest points: the decisive exhibit is rates between layers, not any service's health; scaling, restarting the chain, raising timeouts and failing back are all shown as ineffective or harmful; the correct mitigation (shed load at the edge) deliberately accepts a short clean partial outage to end a long messy one, which is the one example of recovery prioritization in the set; the postmortem asks how a shared client default reached three layers. Its timeline contains one line, "Incident commander asks for a diagnosis", which is context only. Competencies: C-REL-RESILIENCE-PATTERNS (F, D), C-NET-TIMEOUTS-RETRIES (F, D), C-CONC-BACKPRESSURE-AND-OVERLOAD (F, D), C-REL-INCIDENT-RESPONSE-MITIGATION (F), C-REL-ROOT-CAUSE-ANALYSIS (F), C-SD-FAILURE-BOUNDARIES (D, partial), C-DIST-PARTIAL-FAILURE-MODEL (partial).

### Basic incidents

**incident-hikari-pool-exhaustion** (spring-hibernate, advanced). Remote call inside `@Transactional` pins pooled connections. Clear signature ("pool exhausted, database idle, sessions idle in transaction"). Good trigger-versus-cause rubric item and a defensible fix hierarchy. Competencies: C-NET-POOLING-CAPACITY (F), C-PERF-THREAD-DUMP-SATURATION (F; the thread dump is a supporting exhibit, not the key one), C-FWK-TRANSACTION-PROPAGATION (D, transaction scope), C-REL-RESILIENCE-PATTERNS (D, bulkhead and breaker as defences), C-NET-TIMEOUTS-RETRIES (partial). The only basic incident that mentions a business trade-off for a mitigation ("promotions are unavailable meanwhile, which is a business trade-off to announce"), in one sentence.

**incident-hibernate-n-plus-one** (spring-hibernate, intermediate). Per-row lazy loads after a mapper change. Good use of `pg_stat_statements` call counts (19.6 million calls equal to the parent's row count) and of latency versus rows returned to show linear per-row cost. Includes the six-day detection gap. Competencies: C-FWK-ORM-PERFORMANCE (F), C-DB-QUERY-PLAN-DIAGNOSIS (F, partial: plans are used to rule out an index problem), C-PERF-PERF-METHODOLOGY (F), C-FWK-PERSISTENCE-CONTEXT (D, partial). One of two incidents with no concept-registry back-link.

**incident-k8s-oomkilled** (infrastructure, advanced). Container limit leaves 512 MiB above a pre-touched 3,584 MiB heap. Teaches the two kinds of out-of-memory (JVM error versus kernel cgroup kill) from the first screen, with kernel log, working-set series and Native Memory Tracking. No trace, correctly. Competencies: C-INFRA-CONTAINER-RUNTIME-LIMITS (F, D), C-LANG-JVM-EXECUTION-AND-MEMORY (F, partial: native memory), C-INFRA-LINUX-PROCESS-RESOURCES (F, partial), C-INFRA-K8S-WORKLOAD-OPERATION (partial: QoS class, eviction versus OOM kill).

**incident-kafka-rebalance-loop** (kafka, advanced). `max.poll.records x time per record` exceeds `max.poll.interval.ms`. Good two-timer teaching (poll interval versus session timeout) and a two-phase explanation (capacity shortfall, then the cliff). Competencies: C-MSG-CONSUMER-GROUPS-OFFSETS (F), C-MSG-BACKPRESSURE-LAG (F), C-MSG-IDEMPOTENT-CONSUMERS (D, partial: redelivery), C-REL-ALERTING-DESIGN (D, partial: alert on time between polls, not only lag). It is the natural contrast case for a hot-partition incident (lag grows while consumers are idle in both).

**incident-outbox-publishing-stall** (distributed-systems, advanced). Head-of-line blocking on one oversized row. The safe-mitigation reasoning (quarantine, never delete) and the per-aggregate-ordering discussion are strong. Competencies: C-MSG-OUTBOX-INBOX (F), C-MSG-RETRY-DLQ-POISON (F, D), C-REL-ALERTING-DESIGN (D, partial: age of the oldest unpublished row), C-MSG-REPLAY-RECOVERY (D, partial: preserving an event for repair).

**incident-redis-cache-stampede** (redis-caching, advanced). Synchronized expiry of hot keys plus cache-aside without coalescing. The TTL-drift argument that rules out a cron job is a good example of reading a quantitative detail rather than assuming. The catalogue has no caching-strategy competency (cache-aside, stampede, invalidation, TTL design); the closest are C-SD-STORAGE-CHOICES (F only partly relevant, because that competency is about choosing), C-REL-RESILIENCE-PATTERNS (bulkhead), C-NET-POOLING-CAPACITY (shared pool taken by a miss storm) and C-PERF-QUEUEING-TAIL-LATENCY. This is a catalogue observation reported to the coordinator, not a content gap. One of two incidents with no concept-registry back-link.

### Properties of the set as a whole

- All ten are Java or Spring stacks on PostgreSQL, Kafka, Redis or Kubernetes. None involves Python, although the catalogue contains Python language competencies.
- Evidence in every incident is complete, internally consistent and leads to one root cause. No incident has missing, contradictory or unavailable evidence, a signal that cannot be explained, or a case where the right action is to decide under uncertainty.
- Failure categories covered: lock ordering, delivery semantics, memory leak, feedback loop (retry), per-row query cost, resource pinning, native memory budgeting, consumer timer misconfiguration, head-of-line blocking, synchronized expiry. Not covered: schema or rollout change risk, replication and consistency, time and clocks, networking and naming, certificate or key lifecycle, data integrity and recovery, and thread-pool starvation as a first-class cause.
- Seven of ten incidents are triggered by a release (of the service itself or of a dependency); retry-storm-cascade and redis-cache-stampede are triggered by planned infrastructure events, and hikari-pool-exhaustion by an external partner slowing down. Rollout-ordering, infrastructure-change and external-dependency triggers are thin.

## 4. Staff-level incident leadership (section 25)

Section 25 says that identifying the root cause does not demonstrate the ability to coordinate a real incident. The existing incidents are diagnostic exercises. The learner acts alone in a 28 or 30 minute budget, chooses investigative steps and a mitigation, and writes notes. There are no roles, no other participants who must be directed, no stakeholders to update, and no ambiguity about who owns a decision.

### Technical diagnosis versus incident leadership

| | Technical diagnosis | Incident leadership |
|---|---|---|
| What is assessed | Reading evidence, ruling hypotheses in and out, locating the mechanism, choosing a safe mitigation, designing the permanent fix | Establishing command and roles, deciding what to do first with incomplete information, delegating investigation, keeping stakeholders informed, deciding when to stop or escalate, owning follow-up |
| Who acts | One person investigating | A group with separate roles (lead, investigators, communicator) |
| Success criterion | A correct, evidenced explanation and a mitigation that works | Impact reduced in time, people coordinated, decisions recorded, learning converted into owned actions |
| Where it is in the Academy | All ten incidents (dimension F) | The question bank (`leadership-delivery-001`, an open question with an incident-leadership rubric: roles, mitigate first, stakeholder updates, blameless postmortem, owned actions) and the Part 7 interview scenario `production-failures`, not the incidents |

The incidents do exercise diagnostic judgment that a leader needs (stabilise before understanding, do not scale or restart reflexively, do not delete data, verify recovery with signals), but a learner who completes all ten with full marks has not been asked to do any of the leadership tasks below.

### Assessment of the ten leadership capabilities

| Capability | Rating | What exists | What is missing |
|---|---|---|---|
| Incident command | A | One timeline line in retry-storm-cascade ("Incident commander asks for a diagnosis") that sets context. No incident asks the learner to take or hand over command. | Roles, handover, decision log, declaring and closing an incident. |
| Delegation | A | Misleading steps such as "ask the DBA team to investigate" (hikari, redis, hibernate platform-team offer) teach that delegating before checking your own evidence wastes time. This is a diagnosis lesson, not delegation practice. | Choosing what to delegate, to whom, with what question and deadline. |
| Stakeholder updates | A | No exhibit or rubric item asks for an update to support, product or executives. | A status update with impact, current state, next update time, written for a non-engineer. |
| Cross-team coordination | P | Mitigations that need another team: kafka-rebalance-loop "ask the owning team to roll route-optimizer back"; hibernate "check with the front-end team"; outbox "warn consumer teams about the burst"; kafka-duplicate-processing support runbook. These appear in explanations only. | Negotiating with a team that has its own priorities, sequencing changes across teams, handing evidence to another team. |
| Business impact estimation | P | kafka-duplicate-processing quantifies affected customers and money. Hikari states the business cost of turning off promotions. | The learner is never asked to estimate impact or to weigh it against mitigation cost. |
| Recovery prioritization | P | retry-storm-cascade (accept a short clean partial outage to end a long messy one); kafka-duplicate-processing (repair customers first); outbox (preserve the event). All through mitigation choice. | Prioritising among several concurrent problems or among user groups; deciding what to restore first. |
| Incident communication | P | Platform "communication" dimension, judged against technical notes rubrics; postmortem editor. | Audience-specific communication (customers, executives, on-call peers), cadence, plain-language impact statements. |
| Follow-up ownership | P | Postmortem editor asks for actions with "an owner role and a way to verify it", and has "Follow-up verification". Enriched postmortem references list actions without owners or dates. jvm-memory-leak teaches that a ticket closed on a plausible story hides the real defect. | Tracking actions to completion, deciding which action to fund, re-opening a closed incident. |
| Organization-wide corrective actions | P | retry-storm-cascade debrief and rubric ask how a platform default reached three layers; hikari proposes an architecture test; the outbox and Kafka incidents propose standards (failure policy, size limits). These are the closest to Staff content. | Defining a standard or guardrail across teams, adoption path, owners. |
| Systemic risk reduction | P | Same items; also jvm-memory-leak (soak tests, runbook step), k8s-oomkilled (memory budget per release). | Ranking systemic risks, trading risk reduction against delivery cost, measuring whether the risk fell. |

Summary: 3 absent (command, delegation, stakeholder updates), 7 partial and none substantive. The partial items are explained in prose in debriefs and prevention lists; none are exercises with a rubric. The Staff-level hints that do exist (retry-storm-cascade and jvm-memory-leak rubric items at level `staff`) concern systemic technical learning, not coordination.

### Implication

The Academy cannot observe whether a person leads an incident well, and dimension J (organizational application) stays `external` in the catalogue. What it can do is rehearse. The smallest effective additions, in order:

1. A written leadership exercise attached to an enriched incident, for example retry-storm-cascade: write a 10-minute status update for executives, then a handover note, scored against a rubric (impact stated plainly, current state, next update time, no unverified claims).
2. A decision-log requirement in the lab: the learner records each decision with its evidence and the alternative rejected.
3. A Staff case study: one incident that spans three teams and ends in an organization-wide corrective action (for example, how to change a shared library's retry default across 40 services).

These are recorded as GAP-INCIDENT-LEADERSHIP-LAYER in `audit/competencies/gaps/incidents.json`. They should be authored as rehearsal and labelled as such.

## 5. Part 7B candidates (section 24)

For each candidate: the catalogue competencies it would cover that no existing incident practises (dimension F), the plausible mechanism, the synthetic evidence needed, the diagnostic reasoning, overlap with existing incidents, relevant existing projects and designs, what must be technically verified, authoring complexity and an educational priority. Priorities use the same scale as the gaps and are drafts.

### Summary table

| # | Candidate | Main missing competencies | Closest existing overlap | Complexity | Priority |
|---|---|---|---|---|---|
| 1 | Database migration blocks production | C-DB-SCHEMA-MIGRATION (essential, senior), C-DEL-MIGRATION-ROLLOUT, C-INFRA-DEPLOYMENT-STRATEGIES-ROLLBACK | postgres-deadlocks (lock waits), hikari-pool-exhaustion (pool symptom) | medium | high |
| 2 | Kafka hot partition | C-DIST-PARTITIONING-SKEW, C-MSG-KAFKA-PARTITIONS-ORDERING, C-CSF-HASHING-AND-PARTITION-KEYS | kafka-rebalance-loop (lag with idle consumers) | small to medium | high |
| 3 | Stale reads after failover | C-DB-REPLICATION-FAILOVER, C-DIST-CONSISTENCY-AVAILABILITY, C-DIST-REPLICATION-QUORUMS | retry-storm-cascade (switchover as trigger only) | medium to large | high |
| 4 | Thread pool starvation | C-CONC-EXECUTORS-AND-SIZING (essential), C-PERF-THREAD-DUMP-SATURATION (essential), C-CONC-ASYNC-CANCELLATION-AND-SHUTDOWN | hikari-pool-exhaustion (low CPU, everything waiting) | small to medium | high |
| 5 | DNS resolution failure | C-NET-DNS-RESOLUTION, C-NET-NETWORK-FAILURE-DIAGNOSIS (essential), C-NET-GATEWAY-LOAD-BALANCING | none | medium to large (verification) | medium |
| 6 | JWT signing-key rotation outage | C-SEC-KEYS-SECRETS (essential, mid), C-SEC-AUTHN-SESSIONS-TOKENS, C-SEC-OAUTH-OIDC | redis-cache-stampede (cache staleness, indirectly) | medium | medium |
| 7 | Breaking event schema deployment | C-MSG-CDC-SCHEMA-EVOLUTION, C-TEST-INTEGRATION-CONTRACT-TESTING, C-NET-API-VERSIONING | outbox-publishing-stall (unprocessable record blocks a stream) | medium | high, with a distinct angle |
| 8 | Distributed lock lease expiration | C-DIST-LEASES-FENCING, C-DIST-TIME-ORDERING-CLOCKS, C-DIST-PARTIAL-FAILURE-MODEL | kafka-duplicate-processing (duplicated side effect), jvm-memory-leak (GC pauses misread) | medium | high |
| 9 | Silent data corruption | C-DB-RECOVERY-BACKUP, C-REL-DISASTER-RECOVERY-RESTORE, C-SD-FINANCIAL-CORRECTNESS, C-MSG-REPLAY-RECOVERY | kafka-duplicate-processing (reconciliation), outbox-publishing-stall (silent divergence) | large | high, but sequence late |

### 1. Database migration blocks production

- Purpose: DDL locks and rollout safety. Competencies: C-DB-SCHEMA-MIGRATION (essential), C-DB-LOCKING-CONTENTION (secondary), C-DEL-MIGRATION-ROLLOUT, C-INFRA-DEPLOYMENT-STRATEGIES-ROLLBACK, C-NET-POOLING-CAPACITY (secondary).
- Mechanism: a deploy-time migration runs a statement needing an ACCESS EXCLUSIVE lock on a hot table. It queues behind a long-running transaction (an analytics session left idle in transaction). Every later query on the table queues behind the waiting DDL request, so the table appears to stop although the DDL has done nothing yet. The connection pool fills with waiters and the application fails. No `lock_timeout` was set.
- Synthetic evidence: `pg_stat_activity` with `wait_event_type = Lock` and a blocking chain from `pg_blocking_pids`; `pg_locks` with `granted = false`; migration tool log showing the statement and its start; deploy history; pool gauges; database CPU low; the age of the oldest open transaction.
- Diagnostic reasoning: low CPU plus many waiters means a lock problem; the head of the chain is not the migration but the idle transaction; killing the migration and not the idle transaction is a different decision from the reverse; the fix is `lock_timeout`, a retry loop, expand-contract changes and concurrent index builds.
- Overlap: postgres-deadlocks uses lock-wait evidence but no queue effect and no deploy. hikari-pool-exhaustion shares the pool symptom. Distinct: lock queueing behind a waiting request and deployment pipeline ownership.
- Existing material: `visualizer:locks-deadlocks`, `interview-scenario:migration-standards`, `design:design-monolith-migration`, databases module questions on DDL locks.
- Verification: lock modes taken by each `ALTER TABLE` form and which forms rewrite the table are version-specific and must be checked against the PostgreSQL documentation for the stated version; exhibit shapes should be produced by running the scenario on a real instance.
- Complexity: medium. Priority: high, because the competency is essential Senior and no incident practises it.

### 2. Kafka hot partition

- Purpose: partition skew, throughput and lag. Competencies: C-DIST-PARTITIONING-SKEW, C-MSG-KAFKA-PARTITIONS-ORDERING, C-CSF-HASHING-AND-PARTITION-KEYS, C-MSG-BACKPRESSURE-LAG, C-SD-SCALING-PARTITIONING.
- Mechanism: records are keyed by tenant or merchant id; one large tenant sends most traffic to one partition, so one consumer saturates while others idle. Aggregate lag grows but per-partition lag is concentrated.
- Synthetic evidence: per-partition end offset rates and lag; per-pod CPU; a sample of key frequencies; topic partition count and assignment; consumer group description.
- Diagnostic reasoning: aggregate lag hides the distribution; adding consumers cannot help a single partition; changing the key breaks ordering for that tenant, so the trade-off is between ordering and throughput (salting, sub-keys, splitting the tenant).
- Overlap: kafka-rebalance-loop also shows lag with idle consumers, which makes it a deliberate contrast, but the cause is data distribution, not timers. The Redis hot keys in redis-cache-stampede are a different mechanism.
- Existing material: `project:satellite-telemetry/load` (lag, consumers and partition skew, implemented), `visualizer:kafka-consumer-groups`, `design:design-vessel-tracking`.
- Verification: default partitioner hashing and its behaviour under key skew; consumer-group tooling output formats. Can be verified by running a local broker.
- Complexity: small to medium. Priority: high. It is inexpensive, distinct from every existing mechanism, and the project provides implementation practice to pair with.

### 3. Stale reads after failover

- Purpose: replication and consistency. Competencies: C-DB-REPLICATION-FAILOVER, C-DIST-CONSISTENCY-AVAILABILITY, C-DIST-REPLICATION-QUORUMS, C-DB-TRANSACTION-INVARIANTS (secondary).
- Mechanism: choose one of two linked variants. Variant one: after a write, the read is routed to an asynchronous replica that lags during a bulk job, so users see their order missing and retry, creating duplicates. Variant two: failover promotes a replica that was behind the old primary; the last seconds of acknowledged commits are lost and sequence values are reused. Teaching both is too large; the first with a short failover epilogue is recommended.
- Synthetic evidence: replication lag series (`pg_stat_replication` replay lag), write and read routing configuration, log positions at promotion, support tickets, application log of a read-after-write miss, failover log.
- Diagnostic reasoning: ties symptoms to time windows of lag; checks whether the read hit a replica; quantifies lost transactions from the log positions; decides between synchronous replication, read-your-writes routing and accepting staleness.
- Overlap: none on replication. retry-storm-cascade uses a switchover only as trigger.
- Existing material: `comparison:replication-vs-partitioning`, `comparison:acid-vs-cap-consistency`, `design:design-bank-transfer`, `design:design-payment-processing`.
- Verification: synchronous commit and promotion semantics must be checked against the replication documentation of the chosen database; managed-service failover behaviour differs by vendor and must not be asserted without a source. Log-position arithmetic in the exhibits must be internally consistent.
- Complexity: medium to large. Priority: high (C-DB-REPLICATION-FAILOVER is Senior and has no incident), but the log-position evidence is the most error-prone to author.

### 4. Thread pool starvation

- Purpose: executors and blocking I/O. Competencies: C-CONC-EXECUTORS-AND-SIZING (essential), C-PERF-THREAD-DUMP-SATURATION (essential), C-CONC-ASYNC-CANCELLATION-AND-SHUTDOWN, C-CONC-BACKPRESSURE-AND-OVERLOAD, C-CONC-DEADLOCK-DIAGNOSIS (the thread-pool deadlock variant).
- Mechanism: blocking calls run on a small shared pool (for example the common fork-join pool through `CompletableFuture.supplyAsync`), or tasks submit subtasks to the same bounded pool and wait for them. All pool threads wait on futures that need a pool thread; the queue grows; CPU is low.
- Synthetic evidence: thread dump with all pool threads parked in a future wait; executor gauges (active equals maximum, queue depth rising); low CPU; latency; no database lock waits; the code that submits and waits.
- Diagnostic reasoning: the thread dump is the key exhibit (unlike hikari-pool-exhaustion, where it is supporting); identify what the threads wait for; show why enlarging the pool only postpones the problem; fix by separating pools, removing the blocking wait, or bounding with rejection.
- Overlap: hikari-pool-exhaustion has the same "low CPU, everything waits" signature on a different resource, so the new incident needs a deliberately different discriminator (the dump, not the database).
- Existing material: `lesson:concurrency-synchronization-and-thread-pools`, concurrency module questions, the concurrency concepts.
- Verification: Java executor and fork-join semantics, thread dump format. This is the easiest candidate to verify, because a small reproduction can be run and its real `jstack` output used.
- Complexity: small to medium. Priority: high, because two essential competencies have no primary incident.

### 5. DNS resolution failure

- Purpose: networking and service discovery. Competencies: C-NET-DNS-RESOLUTION (mid), C-NET-NETWORK-FAILURE-DIAGNOSIS (essential), C-INFRA-K8S-WORKLOAD-OPERATION, C-NET-GATEWAY-LOAD-BALANCING.
- Mechanism: two realistic options. Option one: intermittent exact 5-second delays from UDP DNS queries lost and retried, amplified by a high `ndots` search list so each lookup becomes several queries and overloads the cluster resolver. Option two: a client that caches resolution beyond the record TTL and keeps calling a retired address after a service moves. Option one gives the richer evidence.
- Synthetic evidence: latency histogram with clusters at multiples of the resolver timeout; resolver query rate and error codes; the pod's `resolv.conf`; resolution timings from inside a pod; a trace with a long connect or lookup span.
- Diagnostic reasoning: latency clustered at a constant points at a timeout and not at load; separating DNS time from connect time; confirming with the resolver's own metrics; deciding between fixing the search list, node-local caching and client-side behaviour.
- Overlap: none. There is currently no networking incident, and C-NET-NETWORK-FAILURE-DIAGNOSIS is essential.
- Existing material: `visualizer:request-lifecycle` (DNS, TCP, TLS), networking-api module questions and concepts, `specialization` entries for production engineering.
- Verification: highest risk of the nine. Resolver and JVM DNS caching defaults, Kubernetes search-list behaviour, and the cause of the 5-second delays are version and platform specific and widely misreported. It needs a real cluster reproduction or primary-source documentation for each stated default.
- Complexity: medium to large because of verification. Priority: medium; the competency is `mid`, and verification cost is high, but it is the only candidate that adds network-layer evidence.

### 6. JWT signing-key rotation outage

- Purpose: authentication, security and caching. Competencies: C-SEC-KEYS-SECRETS (essential, mid), C-SEC-AUTHN-SESSIONS-TOKENS, C-SEC-OAUTH-OIDC, C-DEL-MIGRATION-ROLLOUT (ordering of a rotation).
- Mechanism: the identity provider starts signing with a new key and removes the old one from its key set at once, or resource services cache the key set for hours and do not refetch on an unknown key id. Some services and pods validate, others return 401, depending on cache age.
- Synthetic evidence: 401 rate by service and pod; gateway log lines with the validation error text and the token's key id (decoded header only, never real keys or tokens); the key set document with a fetch timestamp and caching headers; the rotation job log; service cache configuration.
- Diagnostic reasoning: an "invalid signature" burst after a quiet period looks like an attack or clock skew; the key id in the failing token versus the cached key set resolves it; the correct sequence is publish, then sign, then retire after tokens expire; mitigations include forcing a refetch, and are not "disable validation".
- Overlap: none. Cache-staleness reasoning echoes redis-cache-stampede but is not the same mechanism. A burst of simultaneous key-set refetches could create a small stampede variant.
- Existing material: `comparison:sessions-vs-tokens`, `comparison:hash-encrypt-mac-sign`, security module questions, `design:design-bank-transfer`.
- Verification: token and key-set specifications and the validating library's actual behaviour on an unknown key id (refresh policy, cache lifetime, rate limits) must be checked in the library documentation or source. Synthetic tokens must be clearly fake and must not embed anything resembling real secrets.
- Complexity: medium. Priority: medium. It adds the Security family, which has no incident, but it is partly a rollout-ordering lesson and could be combined with candidate 1's rollout reasoning.

### 7. Breaking event schema deployment

- Purpose: schema evolution and compatibility. Competencies: C-MSG-CDC-SCHEMA-EVOLUTION, C-TEST-INTEGRATION-CONTRACT-TESTING, C-NET-API-VERSIONING, C-MSG-REPLAY-RECOVERY, C-DEL-MIGRATION-ROLLOUT.
- Mechanism: a producer renames a field or changes a type and is deployed before consumers. Variant A (loud): deserialization fails and the consumer retries or sends to a dead-letter topic. Variant B (silent): the consumer's deserializer defaults the missing field and produces wrong business results (zero amounts). Recommend Variant B so that the incident does not duplicate outbox-publishing-stall.
- Synthetic evidence: consumer error or anomaly logs; dead-letter growth if any; lag; the schema registry compatibility setting and version history; sample records before and after with their schema ids; deployment order; business metric drift.
- Diagnostic reasoning: correlate the first bad record with the producer deploy; identify that the schema registry compatibility mode was not enforced; decide between rollback, replay of the affected range, and consumer patch; reason about what replay does to downstream idempotency.
- Overlap: outbox-publishing-stall shares "one unprocessable record blocks a stream" (loud variant). Variant B and the replay decision are distinct.
- Existing material: `project:event-pipeline/poison`, `project:satellite-telemetry/contract`, `design:design-event-driven-ecommerce`.
- Verification: compatibility rules of the chosen format and registry; deserializer defaults and error-handling behaviour of the consumer library. Can be verified by running real consumers.
- Complexity: medium. Priority: high, provided it is authored as Variant B with a replay decision.

### 8. Distributed lock lease expiration

- Purpose: fencing and race conditions. Competencies: C-DIST-LEASES-FENCING, C-DIST-TIME-ORDERING-CLOCKS, C-DIST-PARTIAL-FAILURE-MODEL, C-PERF-GC-BEHAVIOUR-TUNING (secondary), C-DB-TRANSACTION-INVARIANTS (secondary, a database check on a token).
- Mechanism: a job takes a lock with a time-limited lease. The holder is paused (long GC or slow downstream) beyond the lease. A second worker acquires the lock and starts. The first resumes and writes. Both complete, producing duplicate settlements or lost updates. The lock service behaved correctly.
- Synthetic evidence: lock acquire, expire and release log lines with timestamps from both workers; the first worker's GC log or a gap in its heartbeat; duplicate or conflicting rows with writer ids and no fencing column; the lock service key and expiry events.
- Diagnostic reasoning: reconstruct a per-worker timeline; show that the holder's belief outlived its lease; reject "make the lease longer" and "check the lock before every write" as incomplete; the fix is a monotonically increasing token checked by the resource being written.
- Overlap: kafka-duplicate-processing (a repeated side effect) and jvm-memory-leak (pauses make time vanish for the caller). The mechanism, fencing, is new.
- Existing material: `design:design-job-scheduler`, `design:design-ticket-booking`, `project:ferry-reservation/expire`, `project:rate-limiter` (Redis scripts), distributed-systems and Redis module questions on fencing.
- Verification: the lock command semantics of the chosen store; the claims about what a lease can and cannot guarantee need a primary source; can be reproduced by pausing a real process.
- Complexity: medium. Priority: high, because C-DIST-LEASES-FENCING has no incident and the reasoning about time and pauses is distinct.

### 9. Silent data corruption

- Purpose: data integrity, reconciliation and recovery. Competencies: C-DB-RECOVERY-BACKUP, C-REL-DISASTER-RECOVERY-RESTORE, C-SD-FINANCIAL-CORRECTNESS, C-MSG-REPLAY-RECOVERY, C-DIST-DISTRIBUTED-WORKFLOW-RECOVERY, C-CSF-NUMERIC-REPRESENTATION (if the cause is rounding).
- Mechanism: a release or a backfill writes wrong values (a rounding or time-zone defect, or a join error in a migration) for a cohort of records. No error or alert. It is found by reconciliation or a customer ticket after days. Backups taken since the start contain the corruption.
- Synthetic evidence: reconciliation report differences by day and cohort; ledger or event log versus balance table; deploy history; backup retention and point-in-time window; sample before and after rows; support tickets. The numbers must tie out exactly.
- Diagnostic reasoning: find the start time and the blast radius by cohort; decide between restore to a point in time and a forward fix computed from the event log; decide what to freeze; decide how to verify the repair; quantify customer impact.
- Overlap: kafka-duplicate-processing teaches continuous reconciliation of money; outbox-publishing-stall teaches silent divergence. Neither teaches backups, point-in-time recovery or repair.
- Existing material: `design:design-financial-reconciliation`, `design:design-double-entry-ledger`, `design:design-interest-accrual-engine`, `project:event-pipeline/operate`.
- Verification: point-in-time recovery semantics for the chosen database and what a backup does and does not contain; the repair arithmetic must be reproduced by actually computing it; any money rounding rules must be checked.
- Complexity: large. Priority: high educational value, and the best candidate to carry the incident-leadership layer (customer communication, regulatory exposure, decisions under uncertainty), but it should be authored after the leadership scaffolding exists.

## 6. View on the 19-incident target

The target equals the existing 10 plus these nine. It is a planning number. The brief says to prioritise failure diversity and educational quality. On that basis:

1. **Do not treat the nine as a fixed list.** Five of the nine fill a gap in an essential or Senior competency with a mechanism that no current incident has: migration blocking (1), replication (3), thread-pool starvation (4), lease expiration (8), schema evolution (7, in the silent variant). The hot partition (2) is cheap and distinct. DNS (5) and key rotation (6) add families that currently have no incident but carry the highest verification risk or the lowest competency level. Silent corruption (9) is the most valuable and the most expensive.
2. **Suggested order.** First wave of cheap, verifiable additions: thread-pool starvation (4), hot partition (2), distributed lock lease expiration (8). Second wave: migration blocks production (1), breaking schema (7), stale reads after failover (3). Third wave: silent data corruption (9), once the leadership layer exists, then key rotation (6) and DNS (5) if verification capacity allows. Stopping after the first or second wave (12 to 16 incidents) would not be a failure of the target.
3. **Enrich before adding.** Six basic incidents lack the lab features (misleading-signal explanations, observed mitigation consequences, recovery verification, reference postmortem). Enriching them raises the quality of existing, already-reviewed scenarios and costs less than a new incident each. It also tests the lab format on cheaper material. Recommended before the third wave.
4. **Add the leadership layer once,** as an extension of the lab applicable to several incidents, not as nine separate authoring efforts.
5. **Failure diversity beyond the nine.** The audit notes categories that the nine do not cover: a Python-stack incident (for example a blocked event loop); certificate or token expiry; disk or file-descriptor exhaustion; clock skew; a cloud managed-service limit or quota; an incident with ambiguous or incomplete evidence where the correct move is to decide under uncertainty. These are suggestions, not part of the specification list, and none is recommended over the nine without discussion.
6. **Avoid overlap.** Candidates 4 and 7 each overlap an existing mechanism (pool starvation in hikari-pool-exhaustion, stream blocking in outbox-publishing-stall). They should be authored with a distinct discriminating exhibit (the thread dump; silent mis-defaulting plus a replay decision), otherwise they add count, not diversity.
7. **Verification cost is a real constraint.** Each new incident needs technical verification against documentation or a real reproduction. Candidates 4 and 8 can be reproduced locally with a small program. Candidates 3, 5 and 6 depend on platform or library behaviour that varies by version and vendor. The 19 count should yield to verified quality: a verified 14 is better than an unverified 19.

## 7. Output files

- `audit/competencies/mappings/incidents.json`: incident to competency mappings (dimensions F, D, I where real).
- `audit/competencies/gaps/incidents.json`: confirmed gaps (leadership layer, basic-incident enrichment, ambiguous-evidence and stack diversity, and one gap per missing failure mechanism in the candidate list).
- `audit/competencies/inspection/incidents.json`: inspection record.
- Coverage upgrade proposals are written outside the repository for the coordinator to merge into the competency files.
