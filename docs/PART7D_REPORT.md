# Part 7D report: advanced engineering practice

Date: 2026-12-12.

**Baseline.** `2d7bc7b`, the accepted Part 7.0. The plan is in `docs/PART7D_PLAN.md` and the dependencies are in `docs/PART7_DEPENDENCIES.md`.

**Scope as directed.** P7D.1 to P7D.9, under the five owner decisions recorded in `docs/ROADMAP.md`. Parts 7B, 7A and 7C were not started. No release tag was created.

## Summary

- **Executable practice.** Part 7D adds the following, each graded by the existing Code Lab with no new capability in the sandbox:
  - 12 Code Lab exercises (2 SQL, 10 Python), five of them in a new format where the learner writes tests;
  - two visualizers;
  - one new project stage, `rest-api/tenant-isolation`;
  - a query-count guard in an existing project stage;
  - an optional profiling experiment.
- **Teaching.** 17 lessons, 31 questions (20 of them open questions with rubrics) and 11 new registry concepts. Several existing concepts also gained objectives.
- **Gaps.** All 27 gaps homed in Part 7D have a recorded disposition. Thirty gaps carry phase 7D in the audit; three of them were handled in Part 7.0: CPU profiling, tracing and logging, and modernization concepts.
  - 16 addressed;
  - 10 partially addressed;
  - 1 deferred: the optional `rest-api` ports-and-adapters stage.

  The partially addressed gaps say in their status notes exactly what remains.

- **Intermittent failures** (owner decision 1). Both root causes were found. The Firefox failure was observed in a full run; for cloudSync the failure did not recur on demand, but its mechanism (the 1 s window exceeded under load) was measured. Neither is a synchronization or isolation defect, and neither is a release blocker:
  - `cloudSync`: test timing;
  - Firefox isolation: the test server's loopback binding.
- **CI** (owner decision 3). CI now verifies only the projects a change affects. It verifies all of them when shared tooling changes, and the real PostgreSQL, Kafka and Redis tests are kept.
- **New audit competencies** (owner decision 2):
  - Git version control;
  - core Java fundamentals;
  - design-pattern vocabulary.

  Each was added after its resources were examined: Git version control is `inspected`; the other two are `sampled`. Each has one backlog gap. No question bank was added.

- **Review.** Everything new was reviewed by independent model reviewers, corrected and re-reviewed. No human reviewed anything.
- **Not done.** The ports-and-adapters stage was not built. No human review took place.

## Commits

| Commit    | Content                                                                                                                         |
| --------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `4725315` | CI: verify only the affected projects; the Part 7.0 acceptance decisions recorded                                               |
| `25bd34b` | P7D.1 performance, P7D.2 learner-written tests, three new audit competencies                                                    |
| `b119ba7` | P7D.3 concurrency and language, P7D.4 security teaching, the Firefox test-server fix                                            |
| `446590e` | P7D.5 schema, index and persistence; P7D.6 architecture and readiness; `rest-api` revision 2; audit mappings; flaky-test record |
| `065b73c` | P7D.7 visualizers, P7D.8 integration                                                                                            |
| this one  | report, status documents, the hexagonal gap deferred, performance record                                                        |

## Delivered, by package

| Package                         | Executable practice                                                                                                                                                        | Teaching                                                                                                                                                                                       | Real-system record (`docs/verification/part7d/`)                                                                                                                                        |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P7D.1 Performance               | `lru-cache` experiment `profile-recency` (JFR, GC log, one change, re-measure), template 1.1.0                                                                             | lessons `performance-investigation-method`, `performance-latency-attribution`, `performance-capacity-and-headroom`; 7 questions; concepts `performance-investigation`, `capacity-and-headroom` | `benchmark-warmup.md` (warm-up artefact reproduced on JDK 21), `lru-cache-profiling.md`, `capacity-queueing.md`, `exhibit-checks.md`                                                    |
| P7D.2 Test authoring            | 5 Code Lab exercises where the learner submits tests, graded against a correct implementation and 4 to 7 planted faults; one has a fault-injecting fake                    | lesson `testing-writing-tests-and-fault-injection`; objectives added to 5 existing testing concepts                                                                                            | the worked fault-injection example run on Python 3.11                                                                                                                                   |
| P7D.3 Concurrency, language     | scripted-interleaving test, asyncio on a virtual-time loop (gather, timeout, semaphore, cancellation), vector clocks                                                       | lessons `concurrency-testing-and-cancellation`, `python-asyncio`, `distributed-clocks-and-causality`; 5 questions                                                                              | `concurrency-cancellation-and-stress.md` with `RacyStress`, `SafePublication`, `ShutdownDeadlineDemo` on JDK 21                                                                         |
| P7D.4 Security                  | HS256 token validation (39 cases, 8 negatives); `rest-api/tenant-isolation` (see below)                                                                                    | lessons on request attacks, a ranked threat model of the optional cloud sync, supply chain, privacy by design, password storage; 12 questions                                                  | `rest-api-tenant-isolation.md`                                                                                                                                                          |
| P7D.5 Database, framework       | SQL schema-constraints exercise (39 behaviour probes); index-workload exercise graded by plan shape and rows discarded by a filter; `rest-api` `QueryCountTest`            | lessons `jpa-persistence-context`, `spring-transaction-propagation-and-partial-failure`; concept `persistence-context`; 3 questions                                                            | `sql-plans.md` (PGlite against PostgreSQL 17.2), `hibernate-persistence-context/` (Hibernate 7.4), `spring-tx-propagation/` (Spring Boot 4.2), `persistence-context-and-propagation.md` |
| P7D.6 Architecture, reliability | aggregate-invariant exercise (28 cases)                                                                                                                                    | lessons on aggregates and bounded contexts, production readiness, infrastructure as code and managed services; 4 questions; 5 concepts; the `delivery-cloud` primer extended                   | none (the managed-service example cites provider documentation)                                                                                                                         |
| P7D.7 Visualizers               | `consistent-hashing`, `thread-pool-saturation`; each has predictions before results, a text and table view, and a reference test that recomputes its figures independently | —                                                                                                                                                                                              | the reference tests in `tests/unit/`                                                                                                                                                    |
| P7D.8 Integration               | —                                                                                                                                                                          | Part 7D items wired into 8 specializations and 4 knowledge paths, prerequisites ordered; goal scopes extended; `HOW_TO_USE_THE_ACADEMY.md` notes on the new exercise formats                   | —                                                                                                                                                                                       |

### Project changes

| Project     | Change                                                                                                                                                                                                                                                                                                                                                                                                                                  | Verification                                                                                                                                              |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lru-cache` | Template 1.1.0. Adds the optional `profile-recency` experiment and `ProfileWorkload.java`. No acceptance criterion changed.                                                                                                                                                                                                                                                                                                             | `content:projects --run --only lru-cache` locally, and by CI                                                                                              |
| `rest-api`  | Spec revision 2, template 1.1.0. New stage `tenant-isolation`: a synthetic `X-Test-User` stub (stated as not authentication), a tenant column through Flyway V2, scoped queries and tenant-scoped uniqueness, 404 for cross-tenant access including update and delete, the client-supplied tenant ignored, and Argon2id password storage through Spring Security with a work-factor test. The persistence stage gains `QueryCountTest`. | reference 48 of 48; starter fails 48 of 48; every incorrect variant rejected by its listed tests; re-run by the CI `projects` job (Maven, Testcontainers) |
| other four  | unchanged; their `verification.json` files are identical to the baseline                                                                                                                                                                                                                                                                                                                                                                | `content:projects`: 6 projects, 0 problems                                                                                                                |

Learners with an existing `rest-api` or `lru-cache` workspace see the existing "outdated" notice. Their records are kept, and new stages start as not started. `DATA_VERSION` is unchanged and no migration of learner data was needed.

## Content counts

|                                              | Before (`2d7bc7b`) | After       |
| -------------------------------------------- | ------------------ | ----------- |
| Questions                                    | 813                | 844         |
| Open questions                               | 127                | 147         |
| Items against the curriculum target of 640   | 839                | 870         |
| Lessons                                      | 50                 | 67          |
| Registry concepts                            | 179                | 190         |
| Code Lab exercises (SQL, Python)             | 29 (16, 13)        | 41 (18, 23) |
| Recorded wrong solutions grading must reject | 145                | 218         |
| Visualizers                                  | 12                 | 14          |

## Intermittent failures (owner decision 1)

The full analysis is in `docs/verification/part7d/flaky-tests.md`. In summary:

| Test                                                                            | Classification                                   | Root cause and evidence                                                                                                                                                                                                                                                                                                                                          | Fix                                                                                                                                                                                               | Verification                                                                                                                                                     |
| ------------------------------------------------------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/integration/cloudSync.test.tsx`, conflict review page                    | timing-dependent test; no sync code on this path | The route loads its page lazily. Its first import is transformed in the test worker. From render to heading, import and render together took 657 to 856 ms when the file ran alone and 3,398 ms in a full parallel run, above `findBy`'s 1 s limit; the render alone took 456 to 586 ms. The test uses an in-memory store: no IndexedDB, network or sync engine. | The test awaits the page module first, a step with no time limit. The heading assertion keeps its 1 s limit and now waits only for the render. No timeout raised, no retry, no assertion removed. | 30 of 30 runs of the file, the early ones beside two full suites; 3 clean full runs of 1,600 tests                                                               |
| Firefox: `isolation.spec.ts` (service worker allowed), `security.spec.ts` links | test-environment instability; not isolation      | Every failure was `NS_ERROR_CONNECTION_REFUSED` at the first navigation, before learner code ran. `vite preview` listened only on `[::1]` (netstat; curl to 127.0.0.1 refused, to `[::1]` 200), and Firefox sometimes resolved `localhost` to 127.0.0.1.                                                                                                         | The preview server and `baseURL` are bound to `127.0.0.1`. No timeout, retry or assertion changed.                                                                                                | 3 consecutive full Playwright runs, 89 passed and 6 skipped each, on a loaded machine; the two later full runs before commits (89 and 91 passed) were also clean |

**Not fixed.** `tests/unit/exercise.test.ts` timed out once in its 10 s `beforeAll` while loading the content bank. This happened during one loaded full run, and the failure did not recur in later runs. It is recorded in the same file and in the backlog.

## CI (owner decision 3)

- **How projects are selected.** `build/affected.ts` maps changed paths to projects. The comparison base is the commit of the newest successful CI run on `main`.
  - A change to shared tooling, CI configuration or a project's shared files selects every project.
  - Releases verify all projects.
- **What is kept.** The real PostgreSQL, Kafka and Redis tests. The mapping is tested in `tests/node/affected.test.ts` and described in `docs/CI.md`.
- **Observed in Part 7D.**
  - `25bd34b` ran all six projects: its comparison base predated `4725315`, which changed `ci.yml`.
  - `446590e` and `065b73c` ran the projects their changes touched, each from the base described above.
  - One run (`b119ba7`) was cancelled by the next push's concurrency group, which is the intended behaviour. The following run covered it.

## Review

Every reviewer was a separate model agent with a fresh context. Each was given the files and the primary sources, not the author's conclusions. Each package went through review, then correction, then re-review. Items were marked `reviewed` by `second-model` with a fingerprint only after the reviewer approved.

| Area                                 | What the reviews caught that changed the content (examples)                                                                                                                                                                                                                                                                                           |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Performance (P7D.1)                  | inconsistent exhibit figures, re-derived by script (`exhibit-checks.md`); the queueing assumptions stated with the M/M/1 caveat                                                                                                                                                                                                                       |
| Learner-written tests (P7D.2)        | grading state leaking between runs; fixed by a fresh namespace per run plus a final re-check on the correct implementation, and a stateful suite added as a verified negative in every exercise                                                                                                                                                       |
| Concurrency (P7D.3)                  | grading holes in the interleaving and asyncio exercises; wrong numbers in the `RacyStress` record; a wrong key in `concurrency-locks-042`                                                                                                                                                                                                             |
| Security (P7D.4)                     | weak JWT grading and factual errors; missing teaching on salts and work factors, added as a password-storage lesson and question, and a new objective (`ps-params`) on the existing `password-storage` concept; bcrypt's 72-byte limit and the scrypt parameter rows in `rest-api`                                                                    |
| Database and framework (P7D.5)       | `spring-transactions-010` blamed pool timeouts on `REQUIRES_NEW`, although the audit method was self-invoked (rewritten around the calls made while the transaction holds its connection); missing NOT NULL probes; an index budget that held only because PGlite counts buffers differently from PostgreSQL (replaced by an engine-independent rule) |
| Architecture and reliability (P7D.6) | aggregate grading holes; an inaccurate claim about deleting automated backups                                                                                                                                                                                                                                                                         |
| Visualizers (P7D.7)                  | a prediction that could never be shown (two at the same step; a validator test now prevents it); M/M/1 stated without its assumptions                                                                                                                                                                                                                 |
| Integration (P7D.8)                  | an exercise placed before the lesson it needs; concepts removed from tracks only to silence goal-scope warnings (restored, scopes extended); security lessons without a route                                                                                                                                                                         |

The reviewers also listed what they could not verify. For example, the P7D.5 reviewer had no Docker, so it relied on the author's PostgreSQL 17.2 runs for the new SQL grading rule. These limits are written into each item's review `limitations`.

## Audit

- **Totals.**

  |              | Before 7D | After |
  | ------------ | --------- | ----- |
  | Competencies | 165       | 168   |
  | Mappings     | 1,769     | 1,918 |
  | Gaps         | 112       | 115   |

  The validator reports 0 errors.

- **Moved mappings.** 159 mappings were added in Part 7D. Ten mappings moved from `part7-0.json` to the new Java-fundamentals and design-pattern competencies in `p7d-new-competencies.json`; the net growth is 149.
- **Confidence.** 86 competencies are `inspected` and 82 are `sampled`. Two of the three new competencies are `sampled` (see decision 4 below).
- **New mappings.** They are in `audit/competencies/mappings/`, one file per package: `p7d-1.json`, `p7d-2.json` to `p7d-6.json`, `p7d-7.json` and `p7d-rest-api.json`, plus `p7d-new-competencies.json`.
  - Closed items give no constructed-answer (C) or interview (I) evidence.
  - Graded Code Lab exercises and project stages count as implementation (E) evidence.
  - Recognition-only items are marked as such.
- **Owner decision 4.** The full audit was not repeated. The resources behind the 7D competencies were inspected in Part 7.0. Before 7B, 7A and 7C, the resources behind their own competencies are still to be inspected.

### Gap dispositions

| Gap                                    | Status              | What remains                                                                                                                                                                    |
| -------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GAP-PERF-METHOD-LESSON`               | addressed           | —                                                                                                                                                                               |
| `GAP-PERF-LATENCY-ATTRIBUTION`         | addressed           | —                                                                                                                                                                               |
| `GAP-PERF-CAPACITY-COST`               | addressed           | —                                                                                                                                                                               |
| `GAP-PERF-BENCHMARK-PRACTICE`          | partially addressed | no executable benchmark exercise for the learner; the evidence is a reading question and the record                                                                             |
| `GAP-PROJECT-PROFILING`                | partially addressed | the acceptance as written is not met: no GC count, pause or allocation-rate comparison for two sizes and no worked GC-log example; the experiment is optional and self-reported |
| `GAP-TEST-WRITE-TESTS-NO-PRACTICE`     | partially addressed | no integration or contract test exercise; C and I untouched                                                                                                                     |
| `GAP-TEST-FAULT-INJECTION-MISSING`     | addressed           | —                                                                                                                                                                               |
| `GAP-CONC-CONCURRENCY-TESTING`         | addressed           | —                                                                                                                                                                               |
| `GAP-CONC-LOCKING-DESIGN-ASSESSMENT`   | partially addressed | only the happens-before model answer was executed; the two locking questions were not                                                                                           |
| `GAP-CONC-CANCELLATION-SHUTDOWN-DEPTH` | addressed           | —                                                                                                                                                                               |
| `GAP-LANG-PYTHON-ASYNCIO-PRACTICE`     | addressed           | —                                                                                                                                                                               |
| `GAP-DIST-CLOCKS-ORDERING-PRACTICE`    | addressed           | —                                                                                                                                                                               |
| `GAP-SEC-NO-EXECUTABLE-PRACTICE`       | partially addressed | no executable practice for keys and secrets; nothing builds a login or session                                                                                                  |
| `GAP-SEC-THREAT-MODEL-METHOD`          | addressed           | —                                                                                                                                                                               |
| `GAP-SEC-ATTACK-CLASSES-NOT-TAUGHT`    | partially addressed | only SSRF has a worked example; replay has no dedicated item; rate limiting is not covered                                                                                      |
| `GAP-SEC-SUPPLY-CHAIN-MISSING`         | addressed           | —                                                                                                                                                                               |
| `GAP-SEC-PRIVACY-MISSING`              | addressed           | —                                                                                                                                                                               |
| `GAP-DB-SCHEMA-DESIGN-PRACTICE`        | partially addressed | key and type choices are not graded; no schema-critique item                                                                                                                    |
| `GAP-DB-INDEX-PLAN-HANDS-ON`           | partially addressed | no graded before-and-after comparison or redundancy judgement                                                                                                                   |
| `GAP-FWK-PERSISTENCE-CONCEPT`          | addressed           | —                                                                                                                                                                               |
| `GAP-FWK-ORM-REGRESSION-GUARD`         | partially addressed | the query-count guard is supplied, not written by the learner                                                                                                                   |
| `GAP-FWK-TX-PARTIAL-FAILURE-DESIGN`    | addressed           | —                                                                                                                                                                               |
| `GAP-ARCH-DDD-REGISTRY-PRACTICE`       | addressed           | —                                                                                                                                                                               |
| `GAP-ARCH-HEXAGONAL-STRUCTURING`       | deferred            | the optional `rest-api` ports-and-adapters stage was not built (in the backlog)                                                                                                 |
| `GAP-REL-OPERATIONAL-READINESS`        | addressed           | —                                                                                                                                                                               |
| `GAP-INFRA-IAC-THIN`                   | partially addressed | state locking appears only in a rubric line; no exercise                                                                                                                        |
| `GAP-INFRA-MANAGED-FAILURE-SEMANTICS`  | addressed           | —                                                                                                                                                                               |

**All 115 gaps:**

| Status              | Gaps |
| ------------------- | ---- |
| addressed           | 21   |
| partially addressed | 13   |
| confirmed           | 79   |
| deferred            | 2    |

**High-priority gaps (25):**

| Status              | Gaps |
| ------------------- | ---- |
| addressed           | 3    |
| partially addressed | 5    |
| confirmed           | 17   |

The confirmed ones by home: 7B 8, 7C 5, 7A 4. No high-priority 7D gap remains confirmed.

## Checks

The final local runs were on `065b73c` plus this commit's documentation changes.

| Check                                                                                         | Result                                                                                                                                                                                                                                                                                   |
| --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run check` (typecheck, lint, unit and integration tests, validation, audit check, build) | pass: 85 test files, 1,633 tests                                                                                                                                                                                                                                                         |
| `npm run content:validate`                                                                    | 0 errors, 0 warnings                                                                                                                                                                                                                                                                     |
| `npm run content:report -- --check`                                                           | pass                                                                                                                                                                                                                                                                                     |
| `npm run audit:competencies -- --check`                                                       | 0 errors                                                                                                                                                                                                                                                                                 |
| `npm run content:exercises`                                                                   | 18 SQL and 23 Python exercises, 0 failures                                                                                                                                                                                                                                               |
| `npm run content:snippets -- --no-skip`                                                       | 83 passed, 0 failed, 0 skipped                                                                                                                                                                                                                                                           |
| `npm run content:projects`                                                                    | 6 projects, 0 problems                                                                                                                                                                                                                                                                   |
| `content:projects -- --run --only <id>`                                                       | `lru-cache` and `rest-api` run locally (Maven, Docker); the other four unchanged                                                                                                                                                                                                         |
| `npx playwright test` (Chromium through Edge, and Firefox)                                    | 91 passed, 6 skipped, 0 failed                                                                                                                                                                                                                                                           |
| `npm run test:cloud` against the local Supabase stack                                         | 14 of 14 (3 files); the stack was stopped afterwards                                                                                                                                                                                                                                     |
| `npm run test:db` (pgTAP)                                                                     | 58 of 58                                                                                                                                                                                                                                                                                 |
| CI for `446590e` and `065b73c`                                                                | check, cloud, projects and deploy all succeeded                                                                                                                                                                                                                                          |
| Live site                                                                                     | after the `065b73c` deploy, Edge opened the two visualizers, the index and JWT exercises, the password-storage lesson, the `rest-api` tenant stage and the Java track; each rendered its heading with no page errors. The `rest-api` and `lru-cache` 1.1.0 starters download (HTTP 200). |
| Accessibility                                                                                 | automated only: the existing Playwright checks for reflow at 320 px, keyboard use under forced colours and reduced motion, and page titles, now including both new visualizers. One reflow failure in a new visualizer was found and fixed. No manual or assistive-technology testing.   |

## Performance

Measured with `npm run perf:startup` on a fresh local production build of the Part 7D content, compared with Part 6.1 on the same machine (`docs/perf/part7d-local.md`):

| Metric (median)                                    | Part 6.1 | Part 7D |
| -------------------------------------------------- | -------- | ------- |
| Dashboard usable, desktop cold (ms)                | 564      | 554     |
| Dashboard usable, slow mobile (ms)                 | 6,398    | 6,494   |
| Compressed JS before usable (KiB)                  | 557      | 590     |
| Requests before usable                             | 99       | 101     |
| Item opened in the first seconds, slow mobile (ms) | 14,371   | 16,184  |

- **Desktop timings** are within noise.
- **JavaScript before usable** grew by 33 KiB (+6%). The new visualizer models are not in the main chunk; the growth is consistent with the larger content index loaded at start-up, but it was not attributed chunk by chunk.
- **Slow mobile.** An item opened in the first seconds now waits 1.8 s longer for the background content load. This is the known cost of loading all content in the background, and it grows with the content. Loading per module would remove it; that was not attempted here.
- **Limits.** One machine; throttling is emulated. The per-run results were printed, not kept as JSON as they were for Part 6.1; the medians are in the record.

## Privacy, isolation and the cloud

- **Privacy.** `docs/PRIVACY.md` and the in-app privacy text now say that the hosting provider (Supabase), which runs the database, could technically read synced data. The privacy lesson uses the sync design as its example.
  - It makes no compliance claim and no end-to-end-encryption claim.
- **Code Lab isolation.** The isolation browser test now also probes from inside a learner-written test function. The new exercise formats run in the existing worker with no new capability, and the sandbox, CSP and package refusal are unchanged.
- **Cloud.** These are unchanged:
  - the cloud snapshot format;
  - its 5 MiB limit;
  - the persistence schema (`DATA_VERSION` 5).

  No Supabase resource was provisioned and no GitHub OAuth was configured. All cloud security tests are unchanged and pass.

## Unresolved limitations

- **No human review.** Second-model review is not independent expert verification. The reviewers' own unverified points are written into each item's review limitations.
- **Readable grading internals.** A learner who looks can read the grading internals and planted implementations of the learner-written-test exercises. This matches the Code Lab threat model: honest mistakes fail, and tampering is possible. Rejecting the supplied faults does not prove a suite complete.
- **Partially addressed gaps.** Ten 7D gaps remain partially addressed (table above), and the ports-and-adapters stage is deferred.
- **Engine-specific budget.** The index exercise keeps a 50-buffer budget for two of its queries. The budget holds on PGlite and on PostgreSQL 17.2, and it is disclosed as calibrated for the in-browser engine. The exercise accepts a range-first composite index for its second query and explains why that index is still worse.
- **Visualizer simplifications.** These are stated in the content:
  - consistent hashing: 1,000 seeded keys and a simple hash;
  - thread pool: FIFO queue, integer clock, no context-switch cost, caller-runs not modelled.
- **Unrouted visualizer.** `consistent-hashing` is in a specialization but not in the hashing knowledge path, which is at its 20-step limit.
- **Reference renderer.** The shared reference-list renderer does not wrap very long unbroken titles at 320 px. One title was shortened instead (backlog).
- **One flaky test not fixed.** The unit-test timeout described above is in the backlog.
- **Single measurement machine.** Performance is measured on one desktop with emulated throttling.

## Readiness for Part 7B

- **Prerequisites.** 7B's dependencies from 7D are in place:
  - performance method, latency attribution and capacity;
  - concurrency testing, cancellation and shutdown;
  - persistence context and transaction partial failure;
  - production readiness and managed-service failure semantics.
- **Remaining work before 7B.** Owner decision 4: before 7B starts, inspect in full the resources behind 7B's competencies and gaps. Eight high-priority 7B gaps remain confirmed. Among them are thread-pool starvation, DNS and network diagnosis, and migration lock queueing as incidents. The thread-pool visualizer and the migration lesson are prerequisites for them.
- **What 7B needs.** An approved specification. Nothing in 7D blocks 7B.

## Release

The owner accepted Part 7D at `1bfe300` and approved `v3.2.0`.

- **Release commit:** `e65c5e4`, which sets version 3.2.0 in `package.json`, `package-lock.json` and Settings. The local checks were rerun on it: 1633 of 1633 tests, 0 exercise failures, 83 of 83 snippets, Playwright 91 passed and 6 skipped.
- **CI on `main`:** run 48956212827. Check, cloud, all six project suites and deploy passed.
- **Tag:** annotated `v3.2.0` at `e65c5e4`. Tag run 48959764584: check, cloud and all six project suites passed; deploy is skipped on tags by design.
- **GitHub release:** https://github.com/KostasVam/senior-backend-academy/releases/tag/v3.2.0. The notes repeat the limitations below unchanged.
- **Live check:** Settings on the deployed site shows "Version 3.2.0", checked with Edge.

The release does not resolve any limitation listed in this report.

## Release proposal (as made before approval)

The proposal is `v3.2.0`: Part 7.0 and Part 7D, at the commit that carries this report once CI and deploy succeed. It is **not tagged**: tagging needs the owner's approval.
