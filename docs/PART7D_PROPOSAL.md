# Part 7D proposal: Advanced Performance, Reliability & Architecture

**Status: proposal only.** Nothing here is implemented. Part 7D starts only after the owner approves
a separate implementation specification.

**Delivered (Part 7D, 2026-12-12).** Part 7D was implemented as `docs/PART7D_PLAN.md` and is awaiting
owner acceptance. See `docs/PART7D_REPORT.md` for the outcome and the package table in the plan for the
status of each package. The text below is the original proposal and is unchanged.

Evidence:

- `docs/SENIOR_STAFF_COVERAGE.md`
- `docs/PROJECT_COVERAGE.md` (projects, project candidates, the 16 visualizer candidates)
- `docs/COMPETENCY_GAPS.md`
- `audit/competencies/`

## Why

The question bank explains and assesses most advanced mechanisms. What is missing is executable
or measured practice in five areas:

- **Profiling.** No project or exercise uses a profiler, GC log or flight recorder.
- **Security.** No exercise or project touches authentication, authorization or tenant isolation.
- **Testing.** The learner never writes a test, because every test suite is supplied.
- **Locking.** Locking design is assessed by recognition only.
- **Architecture.** Architecture patterns (DDD, hexagonal) are recognised but never built.

Several advanced topics also have no teaching at all. These are performance method, cost and
headroom, operational readiness, supply chain and privacy.

## Recommendation

Prefer extending the six existing projects and adding Code Lab exercises over new projects. Of
the ten deferred project candidates, only the double-entry ledger may become a project, and only
after a ledger Code Lab exercise has been tried (`GAP-TRACK-FINANCIAL-CAPSTONE`, backlog). Build at
most two visualizers.

## Work by area

### Performance engineering

| Gap                                                         | Intervention                                                                                                                                                             |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GAP-PERF-CPU-PROFILING` (high)                             | Concept and primer on sampling profilers and flame graphs, plus questions that read a supplied flame graph                                                               |
| `GAP-PROJECT-PROFILING` (high; absorbs JVM tuning practice) | An optional measured experiment in `lru-cache/metrics` using `-Xlog:gc` and Java Flight Recorder: baseline, one change, re-measure. Depends on `GAP-PERF-CPU-PROFILING`. |
| `GAP-PERF-METHOD-LESSON`                                    | A lesson on performance method: measure first, form a hypothesis, find the bottleneck, change one thing at a time                                                        |
| `GAP-PERF-LATENCY-ATTRIBUTION`                              | A worked trace that attributes latency across hops, and a transfer question                                                                                              |
| `GAP-PERF-CAPACITY-COST`                                    | Cost versus headroom with numbers. Prerequisite for the cost case in 7C.                                                                                                 |
| `GAP-PERF-BENCHMARK-PRACTICE` (low)                         | Noise, variance and reporting uncertainty                                                                                                                                |

### Reliability and operations

| Gap                                                              | Intervention                                                                                                                                                                   |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GAP-PROJECT-TRACING-LOGGING` (absorbs instrumentation practice) | Structured logs, correlation ids and trace propagation in one project stage (`event-pipeline/operate` or `satellite-telemetry`). Prerequisite for the 7A observability design. |
| `GAP-REL-OPERATIONAL-READINESS`                                  | Production readiness review: a concept and a written checklist exercise                                                                                                        |
| `GAP-INFRA-IAC-THIN`                                             | Infrastructure as code: drift, plan and apply, state, reviewable change                                                                                                        |
| `GAP-INFRA-MANAGED-FAILURE-SEMANTICS` (low)                      | Limits, quotas and failure behaviour of managed services                                                                                                                       |

### Architecture evolution

| Gap                                                                              | Intervention                                                                                                                                                                                       |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GAP-ARCH-MODERNIZATION-CONCEPTS`                                                | A concept for strangler fig, seams, characterization tests, parallel run and CDC. It refers to expand and contract, which `GAP-DB-MIGRATION-PRACTICE` (7B) teaches. Prerequisite for case 3 in 7C. |
| `GAP-ARCH-DDD-REGISTRY-PRACTICE` (absorbs the track-level DDD and hexagonal gap) | DDD concepts in the registry (bounded context, aggregate) and a Code Lab exercise on aggregate invariants                                                                                          |
| `GAP-ARCH-HEXAGONAL-STRUCTURING`                                                 | A project stage that names the ports and adapters already present in the `rest-api` reference, plus a transfer question                                                                            |

### Security engineering

| Gap                                                                       | Intervention                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GAP-SEC-NO-EXECUTABLE-PRACTICE` (high; absorbs the project security gap) | A tenant-isolation stage in `rest-api` with a supplied token stub and tests, plus Code Lab exercises for password hashing and token validation. No full authentication service. Depends on the tenant-isolation teaching of `GAP-SEC-TENANT-ISOLATION` (7A). |
| `GAP-SEC-THREAT-MODEL-METHOD`                                             | An open question that asks for a ranked threat model of a supplied flow                                                                                                                                                                                      |
| `GAP-SEC-ATTACK-CLASSES-NOT-TAUGHT`                                       | A lesson on SSRF, CSRF and CORS, deserialization, and replay                                                                                                                                                                                                 |
| `GAP-SEC-SUPPLY-CHAIN-MISSING`                                            | Dependency triage and build provenance: a concept and a written exercise                                                                                                                                                                                     |
| `GAP-SEC-PRIVACY-MISSING`                                                 | Privacy by design (classification, retention, deletion, unintended copies): a concept, a lesson and a written exercise                                                                                                                                       |

### Testing, concurrency and language practice

| Gap                                                                               | Intervention                                                                                                                                                          |
| --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GAP-TEST-WRITE-TESTS-NO-PRACTICE` (high; absorbs the project test-authoring gap) | Exercises where the learner writes tests, graded by running them against correct and planted-faulty implementations                                                   |
| `GAP-TEST-FAULT-INJECTION-MISSING`                                                | A lesson, and an exercise that injects faults through a seam                                                                                                          |
| `GAP-CONC-CONCURRENCY-TESTING`                                                    | The projects already force and explain races. Missing: a lesson on deterministic interleaving, and an exercise where the learner writes the test that provokes a race |
| `GAP-CONC-LOCKING-DESIGN-ASSESSMENT` (high)                                       | Open questions that ask for a locking design and a happens-before explanation, with rubrics                                                                           |
| `GAP-CONC-CANCELLATION-SHUTDOWN-DEPTH`                                            | A worked example of cancellation and graceful shutdown                                                                                                                |
| `GAP-LANG-PYTHON-ASYNCIO-PRACTICE` (absorbs the track-level asyncio gap)          | An asyncio lesson and exercise, after confirming the browser Python runtime supports it                                                                               |
| `GAP-DIST-CLOCKS-ORDERING-PRACTICE`                                               | A Code Lab exercise on vector clocks and conflict detection                                                                                                           |

### Data and frameworks

| Gap                                                                          | Intervention                                                                                                          |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `GAP-DB-SCHEMA-DESIGN-PRACTICE`                                              | A DDL exercise with constraints                                                                                       |
| `GAP-DB-INDEX-PLAN-HANDS-ON`                                                 | Index design checked against real `EXPLAIN` output in the SQL Code Lab, which runs PostgreSQL (PGlite) in the browser |
| `GAP-FWK-PERSISTENCE-CONCEPT` (absorbs the Hibernate behaviour gap)          | A persistence-context concept: entity states, flush, cascade and merge                                                |
| `GAP-FWK-ORM-REGRESSION-GUARD`                                               | Query-count assertions as a regression guard: a worked example from the existing `rest-api` N+1 experiment            |
| `GAP-FWK-TX-PARTIAL-FAILURE-DESIGN` (absorbs the propagation comparison gap) | A worked comparison of propagation modes under partial failure, and an open design question                           |

### Visualizers

At most two, chosen from the 16 candidates:

- **Consistent hashing.** Key movement under mod N versus a ring with and without virtual nodes.
  It is deterministic and cheap to verify.
- **Thread-pool saturation.** Arrival rate, pool size, queue growth and wait, on a virtual clock.

The other candidates are better served by code, experiments or incidents. The reasons are in
`docs/PROJECT_COVERAGE.md` section 4.

## Objectives

After Part 7D, a learner has:

- measured and tuned a JVM workload;
- written tests and seen them catch faults;
- implemented authorization with tenant isolation;
- designed and explained locking.

They can also explain performance method, readiness, supply chain and privacy at Senior depth.

## Acceptance criteria

1. Every gap above is closed or re-scoped by the owner.
2. Each new executable exercise has:
   - a reference solution;
   - planted incorrect implementations that the tests reject;
   - tests that pass in CI.
3. Project artifact fingerprints change only for the projects deliberately extended, and the
   new fingerprints are recorded.
4. `npm run check`, `content:exercises`, `content:projects` and `npx playwright test` pass. The
   audit mappings are updated.

## Verification

- **Profiling.** Results are reported with the platform and JDK version, without general claims.
- **Visualizers.** They are checked against a script that computes the same figures.
- **Security exercises.** Reviewed with a security focus. The review method is recorded.

## Out of scope

- New standalone projects other than the conditional ledger.
- A Kubernetes environment.
- Production-grade authentication services.

## Delivered in Part 7.0

The prerequisites below were delivered in Part 7.0 (`docs/PART7_0_REPORT.md`) and reviewed by separate models. Gap status is recorded in the audit (`audit/competencies/gaps`). This proposal builds on them and does not repeat them.

| Gap                               | Status after 7.0    | Delivered                                                                                                                                                                            | Left for this phase                                                                 |
| --------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| `GAP-PERF-CPU-PROFILING`          | addressed           | lesson `performance-cpu-profiling`; concept `cpu-profiling`; `java-gc-015` to `017`; real JFR recording                                                                              | hands-on profiling in `lru-cache` (`GAP-PROJECT-PROFILING`)                         |
| `GAP-ARCH-MODERNIZATION-CONCEPTS` | partially addressed | lesson `architecture-incremental-modernization`; concept `incremental-modernization`                                                                                                 | E (implementation), if a suitable exercise is found                                 |
| `GAP-PROJECT-TRACING-LOGGING`     | addressed           | `event-pipeline` stage `operate` (spec rev 2, template 1.1.0): correlation id, W3C trace-context propagation through the outbox and Kafka, allow-list log redaction, structured logs | none in this phase                                                                  |
| `GAP-SEC-TENANT-ISOLATION`        | partially addressed | teaching (lesson, questions, RLS reproduction)                                                                                                                                       | the executable `rest-api` tenant-isolation stage (`GAP-SEC-NO-EXECUTABLE-PRACTICE`) |
