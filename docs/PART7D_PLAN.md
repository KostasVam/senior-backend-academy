# Part 7D plan: advanced performance, reliability and architecture practice

**When it starts.** Part 7D begins only after the Part 7.0 closure gate (`docs/PART7_0_PLAN.md`).
The gaps are those of `docs/PART7D_PROPOSAL.md`. Three of them move to Part 7.0 because other
phases depend on them: CPU profiling, modernization concepts, and tracing and logging. See
`docs/PART7_DEPENDENCIES.md`.

**Principles.** Prefer extending the six existing projects and the Code Lab. No new standalone
project, no browser Java, no hosted execution. At most two visualizers, and only if their gap is
still meaningful after Part 7.0.

## Packages

| Package                            | Gaps                                                                                                                                                                                  | Main deliverables                                                                                                                                                                                                                                                                 | Status                                                                                                                                     |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| P7D.1 Performance                  | `GAP-PERF-METHOD-LESSON`, `GAP-PERF-BENCHMARK-PRACTICE`, `GAP-PROJECT-PROFILING`, `GAP-PERF-LATENCY-ATTRIBUTION`, `GAP-PERF-CAPACITY-COST`                                            | Method lesson with a real warm-up artefact; a JFR, GC-log and CPU-sampling experiment in `lru-cache/metrics` run on JDK 21; a worked trace waterfall plus a transfer trace; capacity and headroom with stated queueing assumptions                                                | Done (25bd34b); GAP-PERF-BENCHMARK-PRACTICE and GAP-PROJECT-PROFILING partly addressed                                                     |
| P7D.2 Test authoring               | `GAP-TEST-WRITE-TESTS-NO-PRACTICE`, `GAP-TEST-FAULT-INJECTION-MISSING`                                                                                                                | Code Lab exercises in which the learner writes tests, graded against a correct implementation and planted faults (boundary, invariant, fault detection, regression); fault-injection lesson and exercise                                                                          | Done (25bd34b); GAP-TEST-WRITE-TESTS-NO-PRACTICE partly addressed                                                                          |
| P7D.3 Concurrency and language     | `GAP-CONC-CONCURRENCY-TESTING`, `GAP-CONC-LOCKING-DESIGN-ASSESSMENT`, `GAP-CONC-CANCELLATION-SHUTDOWN-DEPTH`, `GAP-LANG-PYTHON-ASYNCIO-PRACTICE`, `GAP-DIST-CLOCKS-ORDERING-PRACTICE` | Scripted-interleaving test exercise; three open locking and happens-before questions; cancellation and shutdown worked example; asyncio lesson and an exercise on a virtual-time loop; vector-clock exercise                                                                      | Done (b119ba7); GAP-CONC-LOCKING-DESIGN-ASSESSMENT partly addressed                                                                        |
| P7D.4 Security                     | `GAP-SEC-NO-EXECUTABLE-PRACTICE`, `GAP-SEC-THREAT-MODEL-METHOD`, `GAP-SEC-ATTACK-CLASSES-NOT-TAUGHT`, `GAP-SEC-SUPPLY-CHAIN-MISSING`, `GAP-SEC-PRIVACY-MISSING`                       | `rest-api` tenant-isolation stage with a documented test identity stub and incorrect variants; password hashing with a maintained library in the project; HS256 token validation exercise; threat model, attack classes, supply chain and privacy teaching with written exercises | Done (b119ba7); GAP-SEC-NO-EXECUTABLE-PRACTICE and GAP-SEC-ATTACK-CLASSES-NOT-TAUGHT partly addressed                                      |
| P7D.5 Database and framework       | `GAP-DB-SCHEMA-DESIGN-PRACTICE`, `GAP-DB-INDEX-PLAN-HANDS-ON`, `GAP-FWK-PERSISTENCE-CONCEPT`, `GAP-FWK-ORM-REGRESSION-GUARD`, `GAP-FWK-TX-PARTIAL-FAILURE-DESIGN`                     | DDL exercise graded by behaviour; index exercise graded by plan node types on PGlite; persistence-context concept and lesson verified on Hibernate; query-count regression test in `rest-api`; propagation comparison verified on Spring                                          | Done (446590e); GAP-FWK-ORM-REGRESSION-GUARD, GAP-DB-SCHEMA-DESIGN-PRACTICE and GAP-DB-INDEX-PLAN-HANDS-ON partly addressed                |
| P7D.6 Architecture and reliability | `GAP-ARCH-DDD-REGISTRY-PRACTICE`, `GAP-ARCH-HEXAGONAL-STRUCTURING`, `GAP-REL-OPERATIONAL-READINESS`, `GAP-INFRA-IAC-THIN`, `GAP-INFRA-MANAGED-FAILURE-SEMANTICS`                      | DDD concepts and an aggregate-invariant exercise; optional `rest-api` ports-and-adapters stage; readiness review exercise; infrastructure-as-code plan review; managed-service failure semantics                                                                                  | Done with deferred item (446590e); ports-and-adapters stage deferred (GAP-ARCH-HEXAGONAL-STRUCTURING); GAP-INFRA-IAC-THIN partly addressed |
| P7D.7 Visualizers                  | none (they support `C-DIST-PARTITIONING-SKEW` and `C-CONC-EXECUTORS-AND-SIZING`)                                                                                                      | Consistent hashing and thread-pool saturation, each checked against an independent reference script, or a documented decision to defer                                                                                                                                            | Done (065b73c): consistent-hashing and thread-pool-saturation visualizers                                                                  |
| P7D.8 Integration                  | none                                                                                                                                                                                  | Tracks, paths, lessons and concept links; audit mappings and gap dispositions                                                                                                                                                                                                     | Done (065b73c)                                                                                                                             |
| P7D.9 Verification                 | none                                                                                                                                                                                  | All checks, project runs, reviews, performance, automated accessibility, live check, `docs/PART7D_REPORT.md`, release proposal `v3.2.0` (not tagged)                                                                                                                              | Done: `docs/PART7D_REPORT.md`; `v3.2.0` proposed, not tagged (CI change in 4725315)                                                        |

## Learner-written tests: format and integrity

**Format.** The format reuses the Code Lab's Python exercise schema unchanged:

- The learner defines `test_*` functions.
- The exercise's `testSetup` holds a correct implementation and planted faulty ones, and runs the learner's tests against each.

**Grading.** A suite passes only if it:

- passes on the correct implementation, so it has no false positives;
- fails on every planted fault.

A suite that always fails is therefore rejected. The negatives verified by `npm run content:exercises` include an empty suite, an indiscriminate suite and a suite missing the decisive boundary.

**Independence.** Tests must be repeatable, because they run several times against each implementation. The grader loads the learner's code in a fresh namespace for every run, so module-level state does not carry over, and it re-checks the correct implementation after the faults. A stateful suite (one that counts its own runs) is a verified negative in every exercise. State kept deliberately elsewhere (`sys.modules`, builtins, attributes on imported modules) can still survive; a suite tuned to the exact case order can pass, which counts as tampering under the threat model above.

**Sandbox.** The tests run in the existing worker with no new capability, and the isolation browser test is extended to probe from inside a test function.

**What is not hidden.**

- Grading code and the planted implementations are readable by a learner who looks for them. This matches the Code Lab's stated threat model: honest mistakes fail; tampering is possible.
- Rejecting the supplied faults does not prove a suite complete.

## Project changes and compatibility

| Project          | Change                                                                 | Rev                                   | Template                              |
| ---------------- | ---------------------------------------------------------------------- | ------------------------------------- | ------------------------------------- |
| `event-pipeline` | Logging and trace context (Part 7.0)                                   | 2                                     | 1.1.0                                 |
| `rest-api`       | Tenant isolation, query-count guard, optional ports-and-adapters stage | 2                                     | 1.1.0                                 |
| `lru-cache`      | Profiling experiment, optional deterministic concurrency task          | Only if their meaning or files change | Only if their meaning or files change |

**What happens to existing workspaces.**

- They keep their records.
- The existing "outdated" notice tells learners which revision they started.
- New stages start as not started.
- Completed stages are not treated as evidence for new criteria.
- No data migration is needed.

**Verification.** Every changed project is re-verified with `npm run content:projects -- --run --only <id>` on real Maven, Docker and Testcontainers. Unchanged projects keep their fingerprints.

## Acceptance

Every gap of `docs/PART7D_PROPOSAL.md` gets an explicit disposition:

- closed with verified evidence;
- narrowed or withdrawn after inspection;
- partially addressed, with the remaining requirement;
- deferred, with a concrete reason.

The high-priority gaps get a separate model review. All checks pass, and CI and deploy succeed. The live site is checked.
