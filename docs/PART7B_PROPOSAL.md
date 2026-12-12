# Part 7B proposal: Advanced Production Incident Lab

> **Delivered.** Part 7B was delivered on 2026-12-12 and is pending owner acceptance. See `docs/PART7B_REPORT.md`.
> The text below is the original proposal, unchanged.

**Status: proposal only.** Nothing here is implemented, and nothing will be until the owner
approves a separate implementation specification.

Evidence:

- `docs/INCIDENT_COVERAGE.md`, which audits all 10 incidents and the 9 candidates;
- `docs/COMPETENCY_GAPS.md`;
- `audit/competencies/`.

## Why

**Diagnosis is strong.** All ten incidents teach evidence-based diagnosis with hypotheses,
mitigations and fixes.

**But the set is narrow and leaves leadership untaught.**

- All ten run on a Java stack.
- Each has complete, consistent evidence and a single root cause.
- Seven of the ten are triggered by a release.
- Incident leadership is absent from all ten: command, delegation, stakeholder updates and
  impact estimation.
- Six incidents lack the lab layer: misleading signals explained, observed mitigation
  consequences, recovery verification and a reference postmortem.

## Recommendation

Add the incident-leadership layer once, enrich the six basic incidents, and add new incidents in
three waves. Each new incident is added only after the teaching it depends on exists.

**Treat 19 as a ceiling, not a quota.** A verified set is better than an unverified 19. Waves 1
and 2 add three incidents each, so stopping after either gives 13 or 16 incidents.

## Work, in order

### 1. Shared layers

| Gap                                        | Work                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GAP-INCIDENT-LEADERSHIP-LAYER` (high)     | An optional leadership track on the lab. It covers taking or assigning incident command, a timed stakeholder update, a business-impact estimate, recovery prioritization and follow-up owners. It is written as deliverables against a rubric and works for any lab incident. The register merges the earlier incident-command gap into this one. |
| `GAP-INCIDENT-BASIC-NOT-ENRICHED` (medium) | Bring the lab layer to `incident-hibernate-n-plus-one`, `incident-hikari-pool-exhaustion`, `incident-k8s-oomkilled`, `incident-kafka-rebalance-loop`, `incident-outbox-publishing-stall` and `incident-redis-cache-stampede`.                                                                                                                     |
| `GAP-REL-RCA-POSTMORTEM-WRITING` (medium)  | A written causal analysis and postmortem, checked against the reference postmortem with a rubric.                                                                                                                                                                                                                                                 |

### 2. Prerequisite teaching

The teaching must exist before the incident that relies on it.

| Gap                                      | Teaching                                                                                                                                                                                                                                                                                               | Enables                                                                     |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| `GAP-DB-MIGRATION-PRACTICE` (high)       | A concept and lesson on online schema migration: lock levels of DDL, lock queueing, expand and contract, backfills. This is the single home of expand and contract; `GAP-ARCH-MODERNIZATION-CONCEPTS` (7D) refers to it. Writing a migration is already rehearsed in `rest-api` and design injections. | `GAP-INCIDENT-MIGRATION-LOCK-QUEUE`; also `GAP-DESIGN-MIGRATION-THIN` in 7A |
| `GAP-CONC-DEADLOCK-DIAGNOSIS-PRACTICE`   | A worked thread-dump reading for starvation and deadlock                                                                                                                                                                                                                                               | `GAP-INCIDENT-THREAD-POOL-STARVATION`                                       |
| `GAP-DIST-LEASES-FENCING-PRACTICE`       | A worked interleaving of a paused lease holder, and an open question                                                                                                                                                                                                                                   | `GAP-INCIDENT-LEASE-FENCING`                                                |
| `GAP-MSG-SCHEMA-EVOLUTION-CDC`           | Rollout order of producer and consumer, and compatibility modes in practice                                                                                                                                                                                                                            | `GAP-INCIDENT-SCHEMA-EVOLUTION`                                             |
| `GAP-DB-BACKUP-RECOVERY-TEACHING`        | Backup and point-in-time recovery in the databases domain                                                                                                                                                                                                                                              | `GAP-INCIDENT-DATA-INTEGRITY-RECOVERY`                                      |
| `GAP-NET-DIAGNOSIS-EVIDENCE` (high)      | Evidence exhibits with real `dig`, `ss`, `curl -v` and `tcpdump` output                                                                                                                                                                                                                                | `GAP-INCIDENT-DNS-NETWORK-DIAGNOSIS`                                        |
| `GAP-SEC-KEY-ROTATION-NOT-TAUGHT` (high) | Zero-downtime key rotation (overlap window, key ids, caches)                                                                                                                                                                                                                                           | `GAP-INCIDENT-KEY-ROTATION`; also the identity design in 7A                 |
| `GAP-DB-FAILOVER-PROMOTION` (in 7A)      | Promotion and split brain                                                                                                                                                                                                                                                                              | `GAP-INCIDENT-REPLICATION-FAILOVER`                                         |

**Smaller diagnostic items.** Each is one or two evidence-based questions or a worked example:

| Gap                                 | Item                                              |
| ----------------------------------- | ------------------------------------------------- |
| `GAP-MSG-CONSUMER-GROUP-DIAGNOSIS`  | Rebalance and lag from consumer logs              |
| `GAP-NET-TLS-CERT-MTLS`             | Certificate expiry and mutual TLS failures        |
| `GAP-NET-POOL-METRICS`              | Pool sizing across tiers from metrics             |
| `GAP-FWK-STARTUP-FAILURE-DIAGNOSIS` | Dependency-injection failures from startup output |
| `GAP-DB-LOCK-DIAGNOSIS`             | `pg_locks` and the deadlock log                   |
| `GAP-MSG-REPLAY-REPROCESSING`       | A worked replay decision after a consumer defect  |

### 3. New incidents, in waves

| Wave | Incident                             | Gap                                    | Why here                                                                                                                   |
| ---- | ------------------------------------ | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| 1    | Thread pool starvation               | `GAP-INCIDENT-THREAD-POOL-STARVATION`  | Two essential competencies; reproducible locally. The thread dump distinguishes it from `incident-hikari-pool-exhaustion`. |
| 1    | Kafka hot partition                  | `GAP-INCIDENT-PARTITION-SKEW`          | Cheap and distinct                                                                                                         |
| 1    | Distributed lock lease expiration    | `GAP-INCIDENT-LEASE-FENCING`           | Fencing; reproducible with an injected clock                                                                               |
| 2    | Database migration blocks production | `GAP-INCIDENT-MIGRATION-LOCK-QUEUE`    | Essential Senior competency with no incident today                                                                         |
| 2    | Breaking event schema deployment     | `GAP-INCIDENT-SCHEMA-EVOLUTION`        | Use the silent mis-defaulting variant with a replay decision, to avoid duplicating `incident-outbox-publishing-stall`      |
| 2    | Stale reads after failover           | `GAP-INCIDENT-REPLICATION-FAILOVER`    | Hardest evidence to author: replication log positions                                                                      |
| 3    | Silent data corruption               | `GAP-INCIDENT-DATA-INTEGRITY-RECOVERY` | The best carrier for the leadership layer; the largest effort                                                              |
| 3    | JWT signing-key rotation outage      | `GAP-INCIDENT-KEY-ROTATION`            | Adds a security incident                                                                                                   |
| 3    | DNS resolution failure               | `GAP-INCIDENT-DNS-NETWORK-DIAGNOSIS`   | The highest verification risk                                                                                              |

**After wave 3.** If capacity allows, three further incidents widen the set beyond its current
pattern:

- an incident on a Python stack;
- an incident with ambiguous evidence, where the right move is to decide under uncertainty;
- a security incident beyond the rotation of a leaked secret.

Together they cover `GAP-INCIDENT-AMBIGUOUS-EVIDENCE-STACK-DIVERSITY` and
`GAP-SEC-INCIDENT-RESPONSE-MISSING`.

**MVCC internals.** `GAP-TRACK-MVCC-INTERNALS` (low): version storage, vacuum and bloat fit an
incident on table bloat, and should come only after the waves above.

## Objectives

After Part 7B, a learner can:

- diagnose failures in concurrency, partitioning, coordination, schema changes, replication and
  data integrity;
- verify recovery;
- practise the communication and coordination side of an incident, as rehearsal.

## Acceptance criteria

**Every new or enriched incident has:**

- consistent exhibits (metrics, logs, and traces where relevant);
- at least one misleading but explainable signal;
- graded mitigations with their side effects;
- recovery signals;
- a reference postmortem.

**The leadership layer:**

- applies to at least three incidents;
- states plainly that it rehearses incident leadership and does not demonstrate it.

**Prerequisites.** Each prerequisite gap is closed before its dependent incident ships, and the
validator's dependency check passes.

**Checks.** `npm run check` and `content:validate` pass, and the audit mappings are updated.

## Verification

- **Local reproduction.** Thread starvation, lease expiry and migration lock queueing can be
  reproduced with small local programs or PostgreSQL in Testcontainers. Record the commands.
- **Version-dependent incidents.** Failover, DNS and key rotation are checked against vendor
  documentation for named versions, through a second-model review with fetched sources.
- **Exhibits.** Numbers in exhibits must be internally consistent. The existing incident
  validators check timelines.

## Out of scope

- A real cluster or live infrastructure.
- Grading of learner free text by the application.
- Claims that the leadership layer verifies real incident command.

## Delivered in Part 7.0

The prerequisites below were delivered in Part 7.0 (`docs/PART7_0_REPORT.md`) and reviewed by separate models. Gap status is recorded in the audit (`audit/competencies/gaps`). This proposal builds on them and does not repeat them.

| Gap                               | Status after 7.0    | Delivered                                                                                                                                  | Left for this phase                                                                        |
| --------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| `GAP-DB-MIGRATION-PRACTICE`       | addressed           | lesson `databases-online-schema-migration`; concept `online-schema-migration`; `databases-migrations-008`, `-009`; lock-queue reproduction | the migration-lock-queue incident can link to the lesson instead of teaching the mechanism |
| `GAP-SEC-KEY-ROTATION-NOT-TAUGHT` | addressed           | lesson `security-signing-key-rotation`                                                                                                     | the key-rotation incident can link to the lesson                                           |
| `GAP-DB-FAILOVER-PROMOTION`       | partially addressed | lesson `databases-failover-and-promotion`                                                                                                  | a failover incident can link to the lesson                                                 |
