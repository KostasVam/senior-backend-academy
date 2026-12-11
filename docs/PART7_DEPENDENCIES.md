# Part 7 dependencies

Which part implements each gap, and in what order. The gap register (`docs/COMPETENCY_GAPS.md`, generated from `audit/competencies/gaps/`) is canonical. This document is derived from it.

A gap keeps the phase that first proposed it (`phase`), so the four proposals stay linked. A gap that several phases need is implemented once, in Part 7.0 (`home: 7.0`).

## Approved order

1. **Part 7.0.** Audit closure and the eight shared prerequisites.
2. **Part 7D.** Advanced performance, reliability and architecture practice.
3. **Part 7B.** Advanced production incident lab.
4. **Part 7A.** Advanced system design.
5. **Part 7C.** Staff engineering and technical leadership lab.

The order follows educational dependencies, not phase letters. Only 7.0 and 7D are authorized; 7B, 7A and 7C each need their own specification.

## Single homes for shared mechanisms

| Mechanism                                        | Single instructional home                             | Referenced by                                                                                                 |
| ------------------------------------------------ | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Expand and contract, lock queues, backfills      | `GAP-DB-MIGRATION-PRACTICE` (7.0)                     | `GAP-ARCH-MODERNIZATION-CONCEPTS`, `GAP-DESIGN-MIGRATION-THIN` (7A), `GAP-INCIDENT-MIGRATION-LOCK-QUEUE` (7B) |
| Promotion, fencing, split brain, RPO and RTO     | `GAP-DB-FAILOVER-PROMOTION` (7.0)                     | `GAP-DESIGN-MULTI-REGION` (7A), `GAP-INCIDENT-REPLICATION-FAILOVER` (7B)                                      |
| OAuth 2.0, OpenID Connect, token validation      | `GAP-SEC-OAUTH-OIDC-THIN` (7.0)                       | `GAP-DESIGN-IDENTITY-TRUST` (7A), the token exercise of `GAP-SEC-NO-EXECUTABLE-PRACTICE` (7D)                 |
| Signing-key rotation, JWKS caching               | `GAP-SEC-KEY-ROTATION-NOT-TAUGHT` (7.0)               | `GAP-DESIGN-IDENTITY-TRUST` (7A), `GAP-INCIDENT-KEY-ROTATION` (7B)                                            |
| CPU profiling and flame graphs                   | `GAP-PERF-CPU-PROFILING` (7.0)                        | `GAP-PROJECT-PROFILING` (7D)                                                                                  |
| Incremental modernization techniques             | `GAP-ARCH-MODERNIZATION-CONCEPTS` (7.0)               | `GAP-STAFF-MODERNIZATION-LEADERSHIP` (7C)                                                                     |
| Structured logging and trace-context propagation | `GAP-PROJECT-TRACING-LOGGING` (7.0, `event-pipeline`) | `GAP-DESIGN-OBSERVABILITY-PLATFORM` (7A), the 7D reliability strand                                           |
| Capacity, headroom and cost                      | `GAP-PERF-CAPACITY-COST` (7D)                         | `GAP-STAFF-COST-ANALYSIS` (7C)                                                                                |
| Learner-written tests (Code Lab format)          | `GAP-TEST-WRITE-TESTS-NO-PRACTICE` (7D)               | `GAP-TEST-FAULT-INJECTION-MISSING`, `GAP-CONC-CONCURRENCY-TESTING`, `GAP-FWK-ORM-REGRESSION-GUARD` (all 7D)   |

## Tenant-isolation strand (decided)

1. **Teaching:** `GAP-SEC-TENANT-ISOLATION`, in Part 7.0.
2. **Executable practice:** the `rest-api` tenant stage, part of `GAP-SEC-NO-EXECUTABLE-PRACTICE`, in Part 7D.
3. **Full multi-tenant design:** `GAP-DESIGN-TENANT-ISOLATION`, in Part 7A.

The executable practice does not wait for the design scenario.

## Implemented in Part 7.0

| Gap                               | Priority | Proposed in | Depends on                  | Needed by                                                                                           |
| --------------------------------- | -------- | ----------- | --------------------------- | --------------------------------------------------------------------------------------------------- |
| `GAP-DB-MIGRATION-PRACTICE`       | high     | 7B          | none                        | `GAP-ARCH-MODERNIZATION-CONCEPTS`, `GAP-DESIGN-MIGRATION-THIN`, `GAP-INCIDENT-MIGRATION-LOCK-QUEUE` |
| `GAP-PERF-CPU-PROFILING`          | high     | 7D          | none                        | `GAP-PROJECT-PROFILING`                                                                             |
| `GAP-SEC-KEY-ROTATION-NOT-TAUGHT` | high     | 7B          | none                        | `GAP-DESIGN-IDENTITY-TRUST`, `GAP-INCIDENT-KEY-ROTATION`                                            |
| `GAP-SEC-TENANT-ISOLATION`        | high     | 7A          | none                        | `GAP-DESIGN-TENANT-ISOLATION`, `GAP-SEC-NO-EXECUTABLE-PRACTICE`                                     |
| `GAP-ARCH-MODERNIZATION-CONCEPTS` | medium   | 7D          | `GAP-DB-MIGRATION-PRACTICE` | `GAP-STAFF-MODERNIZATION-LEADERSHIP`                                                                |
| `GAP-DB-FAILOVER-PROMOTION`       | medium   | 7A          | none                        | `GAP-DESIGN-MULTI-REGION`, `GAP-INCIDENT-REPLICATION-FAILOVER`                                      |
| `GAP-PROJECT-TRACING-LOGGING`     | medium   | 7D          | none                        | `GAP-DESIGN-OBSERVABILITY-PLATFORM`                                                                 |
| `GAP-SEC-OAUTH-OIDC-THIN`         | medium   | 7A          | none                        | `GAP-DESIGN-IDENTITY-TRUST`                                                                         |

## Implemented in Part 7D

| Gap                                    | Priority | Proposed in | Depends on                 | Needed by                 |
| -------------------------------------- | -------- | ----------- | -------------------------- | ------------------------- |
| `GAP-CONC-LOCKING-DESIGN-ASSESSMENT`   | high     | 7D          | none                       | none                      |
| `GAP-PROJECT-PROFILING`                | high     | 7D          | `GAP-PERF-CPU-PROFILING`   | none                      |
| `GAP-SEC-NO-EXECUTABLE-PRACTICE`       | high     | 7D          | `GAP-SEC-TENANT-ISOLATION` | none                      |
| `GAP-TEST-WRITE-TESTS-NO-PRACTICE`     | high     | 7D          | none                       | none                      |
| `GAP-ARCH-DDD-REGISTRY-PRACTICE`       | medium   | 7D          | none                       | none                      |
| `GAP-ARCH-HEXAGONAL-STRUCTURING`       | medium   | 7D          | none                       | none                      |
| `GAP-CONC-CANCELLATION-SHUTDOWN-DEPTH` | medium   | 7D          | none                       | none                      |
| `GAP-CONC-CONCURRENCY-TESTING`         | medium   | 7D          | none                       | none                      |
| `GAP-DB-INDEX-PLAN-HANDS-ON`           | medium   | 7D          | none                       | none                      |
| `GAP-DB-SCHEMA-DESIGN-PRACTICE`        | medium   | 7D          | none                       | none                      |
| `GAP-DIST-CLOCKS-ORDERING-PRACTICE`    | medium   | 7D          | none                       | none                      |
| `GAP-FWK-ORM-REGRESSION-GUARD`         | medium   | 7D          | none                       | none                      |
| `GAP-FWK-PERSISTENCE-CONCEPT`          | medium   | 7D          | none                       | none                      |
| `GAP-FWK-TX-PARTIAL-FAILURE-DESIGN`    | medium   | 7D          | none                       | none                      |
| `GAP-INFRA-IAC-THIN`                   | medium   | 7D          | none                       | none                      |
| `GAP-LANG-PYTHON-ASYNCIO-PRACTICE`     | medium   | 7D          | none                       | none                      |
| `GAP-PERF-CAPACITY-COST`               | medium   | 7D          | none                       | `GAP-STAFF-COST-ANALYSIS` |
| `GAP-PERF-LATENCY-ATTRIBUTION`         | medium   | 7D          | none                       | none                      |
| `GAP-PERF-METHOD-LESSON`               | medium   | 7D          | none                       | none                      |
| `GAP-REL-OPERATIONAL-READINESS`        | medium   | 7D          | none                       | none                      |
| `GAP-SEC-ATTACK-CLASSES-NOT-TAUGHT`    | medium   | 7D          | none                       | none                      |
| `GAP-SEC-PRIVACY-MISSING`              | medium   | 7D          | none                       | none                      |
| `GAP-SEC-SUPPLY-CHAIN-MISSING`         | medium   | 7D          | none                       | none                      |
| `GAP-SEC-THREAT-MODEL-METHOD`          | medium   | 7D          | none                       | none                      |
| `GAP-TEST-FAULT-INJECTION-MISSING`     | medium   | 7D          | none                       | none                      |
| `GAP-INFRA-MANAGED-FAILURE-SEMANTICS`  | low      | 7D          | none                       | none                      |
| `GAP-PERF-BENCHMARK-PRACTICE`          | low      | 7D          | none                       | none                      |

## Later phases that depend on 7.0 or 7D

| Gap                                  | Implemented in | Depends on (delivered in 7.0 or 7D)                          |
| ------------------------------------ | -------------- | ------------------------------------------------------------ |
| `GAP-DESIGN-IDENTITY-TRUST`          | 7A             | `GAP-SEC-OAUTH-OIDC-THIN`, `GAP-SEC-KEY-ROTATION-NOT-TAUGHT` |
| `GAP-DESIGN-MIGRATION-THIN`          | 7A             | `GAP-DB-MIGRATION-PRACTICE`                                  |
| `GAP-DESIGN-MULTI-REGION`            | 7A             | `GAP-DB-FAILOVER-PROMOTION`                                  |
| `GAP-DESIGN-OBSERVABILITY-PLATFORM`  | 7A             | `GAP-PROJECT-TRACING-LOGGING`                                |
| `GAP-DESIGN-TENANT-ISOLATION`        | 7A             | `GAP-SEC-TENANT-ISOLATION`                                   |
| `GAP-INCIDENT-KEY-ROTATION`          | 7B             | `GAP-SEC-KEY-ROTATION-NOT-TAUGHT`                            |
| `GAP-INCIDENT-MIGRATION-LOCK-QUEUE`  | 7B             | `GAP-DB-MIGRATION-PRACTICE`                                  |
| `GAP-INCIDENT-REPLICATION-FAILOVER`  | 7B             | `GAP-DB-FAILOVER-PROMOTION`                                  |
| `GAP-STAFF-COST-ANALYSIS`            | 7C             | `GAP-PERF-CAPACITY-COST`                                     |
| `GAP-STAFF-MODERNIZATION-LEADERSHIP` | 7C             | `GAP-ARCH-MODERNIZATION-CONCEPTS`                            |

Prerequisites that still belong to Part 7B are listed in `docs/PART7B_PROPOSAL.md`. They are the deadlock and thread-dump diagnosis, the leases and fencing interleaving, the schema-evolution rollout, backup and recovery, the network diagnosis evidence, and the incident leadership layer.
