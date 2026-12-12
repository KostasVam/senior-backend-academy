# Part 7B plan: advanced Production Incident Lab and incident leadership

Date: 2026-12-12.

**Baseline.** Part 7D was released as `v3.2.0`. The release commit is `e65c5e4`, which follows the closure commit `1bfe300`.

**Proposal and dependencies.** See `docs/PART7B_PROPOSAL.md` and `docs/PART7_DEPENDENCIES.md`.

**Scope.** This is the owner's Part 7B specification. Parts 7A and 7C are not started. No `v3.3.0` tag is created without separate approval.

## Baseline counts (recounted from the sources)

| Resource                                  | Count |
| ----------------------------------------- | ----- |
| Questions                                 | 844   |
| Registry concepts                         | 190   |
| Lessons                                   | 67    |
| Code Lab exercises                        | 41    |
| Visualizers                               | 14    |
| Designs                                   | 16    |
| Incidents (4 enriched, 6 basic)           | 10    |
| Engineering projects                      | 6     |
| Specializations, Staff extension included | 11    |

## Competency inspection (owner decision 4)

The resources behind the 39 competencies referenced by the Part 7B gaps were read in full. The only exception is designs, which were read only at their relevant injections, as in Part 7.0. The records are:

- `audit/competencies/inspection/p7b-conc-dist-msg-db.json`
- `audit/competencies/inspection/p7b-net-fwk-rel-lead.json`

New relationships are mapped in `mappings/p7b-0-*.json`.

- **Confidence.** 16 competencies moved from `sampled` to `inspected`. Eleven stay `sampled`, because some of their mapped lessons or stages were read only in part; the inspection files list them.
- **Dimension states.** Several were lowered where the evidence did not support them:
  - DNS H, TCP B and H, TLS B, and network-failure-diagnosis B fell to `mentioned`.
  - Pooling C fell to `introduced`.
  - Postmortem I fell to `introduced`.
  - CSF hashing H fell to `introduced`.
- **Dimension states raised:**
  - Leases F rose to `introduced`, from `redis-locks-002`.
  - Messaging backpressure E rose to `implementation`, from `satellite-telemetry/failures`.
- **Overstated mappings.** About 20 were noted for correction in P7B.6. One example: `incident-retry-storm-cascade` is mapped to interview (I) evidence for leadership, ownership and postmortem learning, which it does not support.

## Gap reconciliation

There are 28 gaps with phase 7B. The table shows each verdict after inspection and the intervention planned for it.

| Gap                                                            | Priority | Verdict                                                                                                      | Intervention                                                                                                           | Package      |
| -------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- | ------------ |
| `GAP-CONC-DEADLOCK-DIAGNOSIS-PRACTICE`                         | medium   | confirmed                                                                                                    | Thread-dump diagnosis lesson with real `jstack` output; the starvation incident asks for successive dumps              | P7B.1, P7B.4 |
| `GAP-DIST-LEASES-FENCING-PRACTICE`                             | medium   | confirmed, narrowed to B, C and E                                                                            | Lesson; Python exercise on an injected clock where the learner writes the storage-side fencing check; an open question | P7B.1        |
| `GAP-MSG-SCHEMA-EVOLUTION-CDC`                                 | medium   | confirmed                                                                                                    | Concept and lesson; real serialized events read by old and new readers; an open question                               | P7B.1        |
| `GAP-DB-BACKUP-RECOVERY-TEACHING`                              | medium   | confirmed                                                                                                    | Lesson on backups and point-in-time recovery, from a real `pg_basebackup` and WAL restore on PostgreSQL 17             | P7B.1        |
| `GAP-NET-DIAGNOSIS-EVIDENCE`                                   | high     | confirmed                                                                                                    | Lesson section and questions built on real `dig`, `ss`, `curl -v` and `tcpdump` output against local containers        | P7B.1        |
| `GAP-NET-TLS-CERT-MTLS`                                        | medium   | confirmed                                                                                                    | Worked example built on real `openssl s_client` and `curl` output (chain, SAN, expiry, client certificate)             | P7B.1        |
| `GAP-NET-POOL-METRICS`                                         | medium   | confirmed, narrowed: sizing across layers                                                                    | One question, using the enriched Hikari incident's metrics                                                             | P7B.1, P7B.3 |
| `GAP-FWK-STARTUP-FAILURE-DIAGNOSIS`                            | medium   | confirmed                                                                                                    | Real Spring Boot startup failures (circular dependency, missing bean) as exhibits; one question                        | P7B.1        |
| `GAP-MSG-REPLAY-REPROCESSING`                                  | medium   | confirmed                                                                                                    | Worked replay example in the schema-evolution lesson; the replay decision in the schema incident                       | P7B.1, P7B.5 |
| `GAP-MSG-CONSUMER-GROUP-DIAGNOSIS`                             | medium   | proposed withdrawn: `incident-kafka-rebalance-loop` meets the acceptance                                     | none beyond the P7B.3 enrichment                                                                                       | —            |
| `GAP-DB-LOCK-DIAGNOSIS`                                        | low      | proposed withdrawn: `incident-postgres-deadlocks` and `databases-migrations-008` cover it                    | none                                                                                                                   | —            |
| `GAP-INCIDENT-LEADERSHIP-LAYER`                                | high     | confirmed                                                                                                    | Optional leadership rehearsal in the Incident Lab, substantive on 3 or more incidents                                  | P7B.2        |
| `GAP-REL-RCA-POSTMORTEM-WRITING`                               | medium   | confirmed, corrected: a 14-field postmortem and a rubric exist; technique and critique are missing           | Causal-analysis structure, annotated reference postmortems, self-review rubric                                         | P7B.2        |
| `GAP-INCIDENT-BASIC-NOT-ENRICHED`                              | medium   | confirmed                                                                                                    | Enrich the six basic incidents                                                                                         | P7B.3        |
| `GAP-INCIDENT-THREAD-POOL-STARVATION`                          | high     | confirmed                                                                                                    | New incident, verified on JDK 21                                                                                       | P7B.4        |
| `GAP-INCIDENT-PARTITION-SKEW`                                  | medium   | confirmed; must not duplicate `kafka-consumers-008`                                                          | New incident, Python consumer context, reproduced on local Kafka                                                       | P7B.4        |
| `GAP-INCIDENT-LEASE-FENCING`                                   | high     | confirmed                                                                                                    | New incident, deterministic reproduction                                                                               | P7B.4        |
| `GAP-INCIDENT-MIGRATION-LOCK-QUEUE`                            | high     | confirmed                                                                                                    | New incident, reusing the Part 7.0 PostgreSQL 17.2 lock-queue observations                                             | P7B.5        |
| `GAP-INCIDENT-SCHEMA-EVOLUTION`                                | high     | confirmed                                                                                                    | New incident: a semantic break with a replay decision                                                                  | P7B.5        |
| `GAP-INCIDENT-REPLICATION-FAILOVER`                            | high     | confirmed                                                                                                    | New incident, reusing the Part 7.0 failover observations                                                               | P7B.5        |
| `GAP-INCIDENT-AMBIGUOUS-EVIDENCE-STACK-DIVERSITY`              | low      | confirmed, corrected: all ten incidents have decoys; what is missing is absent evidence and a non-Java stack | Partly addressed by the new incidents: one Python context, and evidence uncertainty in two                             | P7B.4, P7B.5 |
| `GAP-INCIDENT-DATA-INTEGRITY-RECOVERY`                         | high     | deferred by the owner (silent data corruption)                                                               | backlog                                                                                                                | —            |
| `GAP-INCIDENT-DNS-NETWORK-DIAGNOSIS`                           | medium   | deferred by the owner                                                                                        | backlog; the network evidence teaching in P7B.1 is a prerequisite, not a closure                                       | —            |
| `GAP-INCIDENT-KEY-ROTATION`                                    | medium   | deferred by the owner                                                                                        | backlog                                                                                                                | —            |
| `GAP-SEC-INCIDENT-RESPONSE-MISSING`                            | medium   | deferred by the owner (further security incidents)                                                           | backlog                                                                                                                | —            |
| `GAP-TRACK-MVCC-INTERNALS`                                     | low      | confirmed; outside this scope (vacuum and bloat incident deferred)                                           | none                                                                                                                   | —            |
| `GAP-DB-MIGRATION-PRACTICE`, `GAP-SEC-KEY-ROTATION-NOT-TAUGHT` | high     | addressed in Part 7.0                                                                                        | reused as prerequisites                                                                                                | —            |

## Packages and order

| Package | Content                                                                                                            | Gate                                                                                                                             |
| ------- | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| P7B.0   | `v3.2.0` release; competency inspection; this plan                                                                 | release CI, tag CI and deploy green; live version shows 3.2.0                                                                    |
| P7B.1   | Prerequisite teaching from the table above, each item built on real local evidence                                 | review, then re-review; `content:validate`, `content:exercises`, `check`                                                         |
| P7B.2   | Leadership and postmortem layer, piloted on `incident-retry-storm-cascade`                                         | score and mastery unchanged with and without leadership input; persistence bounds documented; e2e flow passes; review            |
| P7B.3   | Enrich hibernate N+1, Hikari pool, k8s OOMKilled, Kafka rebalance, outbox stall, Redis stampede                    | each incident has its own consistency script, a review and a re-review; `rev` bumped only where the answer key's meaning changes |
| P7B.4   | Wave 1: thread-pool starvation, Kafka hot partition, lease expiry                                                  | Wave 1 gate: the catalogue is at 13                                                                                              |
| P7B.5   | Wave 2: migration lock queue, semantic schema break, stale reads after failover                                    | Wave 2 gate: the catalogue is at 16 or fewer                                                                                     |
| P7B.6   | Integration: links, specializations, paths, guide, audit mappings and dispositions, overstated-mapping corrections | `audit:competencies -- --check`                                                                                                  |
| P7B.7   | Verification, report, release proposal `v3.3.0` (not tagged)                                                       | all checks; CI and deploy; live check                                                                                            |

## Shared-layer design

- **Content.** Incidents gain an optional `leadership` block containing: roles and constraints, stakeholders, impact facts with units, recovery priorities, escalation, annotated reference updates and impact ranges, and a descriptive rubric. Validator rules sit beside the existing `lab` rules.
- **Persistence.** Leadership drafts live in the existing incident session state, so they are covered by the existing export, merge and cloud snapshot.
  - No new store.
  - No `DATA_VERSION` change.
  - No change to the cloud format.
  - Per-field and per-list length caps bound the worst case, which is documented against the 5 MiB snapshot limit.
- **Scoring.** Leadership and postmortem writing never enter the incident score, attempts or mastery. Tests assert this.
- **Postmortem.** New optional fields separate the trigger, mechanism, contributing conditions, missing safeguards, detection delay, mitigation delay and context. Existing field ids are kept, so old sessions still render. The Markdown export includes the leadership work.

## Verification requirements

- **Real local evidence.** Every new prerequisite and incident claim rests on a real local run where that is feasible: JDK 21, PostgreSQL 17, Kafka through `experiments/kafka`, local containers for network and TLS, and Python.
  - Records go to `docs/verification/part7b/`, with versions, commands, inputs, expected and observed results, and limits.
  - The Part 7.0 and 7D experiments are reused when they establish the exact claim.
- **Exhibit labels.** Every exhibit is labelled as observed, derived, synthetic but consistent, or illustrative. Related numbers come from one consistency script for each incident.
- **Review.** Separate model reviewers check the work against fetched primary sources. Corrections are re-reviewed. No human review is claimed.
- **Regression.** The existing scoring, persistence, isolation, cloud and accessibility tests keep passing. Start-up is measured before and after; incident exhibits stay in lazy chunks.

## Diversity targets for the six new incidents

- One Python-context incident: the Kafka hot partition.
- At least two not triggered by a deployment: hot partition, lease expiry and failover.
- At least one with meaningful evidence uncertainty: failover, or the schema break.
- At least one with interacting contributing factors: lease expiry.
- At least one recovery that puts data correctness before throughput: lease expiry, or the schema break.

## Deferred

These stay in the backlog with their priority:

- the standalone silent-data-corruption, JWT key-rotation outage and DNS failure incidents;
- further security incidents and further ambiguous-evidence incidents;
- the PostgreSQL vacuum and bloat incident;
- further Python incidents.

A prerequisite lesson does not close an incident gap.
