# Part 6 plan: engineering projects, implementation challenges and specializations

Plan of record for Part 6. Architecture decisions are in `docs/PROJECTS_ARCHITECTURE.md`.
All decisions of Parts 1 to 5.1 stand unless this file or the architecture file says
otherwise.

## Baseline

Stable release `v2.0.0`, commit `52567e4`, recounted on 2026-12-08 against the repository:

| Measure                                                     | Value                                    |
| ----------------------------------------------------------- | ---------------------------------------- |
| Registry concepts                                           | 174                                      |
| Lessons                                                     | 43                                       |
| Questions                                                   | 795                                      |
| Assessable items (questions, designs, incidents, exercises) | 850                                      |
| Visualizers / design scenarios / incidents                  | 12 / 16 / 10                             |
| Code Lab exercises                                          | 29 (16 SQL, 13 Python)                   |
| Unit and integration tests                                  | 1,360 in 64 files                        |
| Playwright tests                                            | 57                                       |
| Data version                                                | 4                                        |
| Compressed JavaScript before the dashboard is usable        | 559 KiB (`docs/perf/release-local.json`) |

Toolchains available for verification on the development machine: Temurin JDK 21.0.5,
Maven 3.9.10, Python 3.11.2, Node 24.14.0, Docker with `postgres:17`, `redis:7-alpine` and
`apache/kafka:4.1.0` images. CI runs on GitHub-hosted Ubuntu runners.

## Work packages

| Package | Scope                                                                                                     | Status      |
| ------- | --------------------------------------------------------------------------------------------------------- | ----------- |
| P6.0    | Audit, the nine decisions, confidence correction design, this plan                                        | done        |
| P6.1    | Project and stage schema, registry, resource kind, events, workspace, data version 5, confidence capture  | done        |
| P6.2    | Deterministic archives, manifests, fingerprints, licensing, `content:projects`, CI job, offline exclusion | done        |
| P6.3    | Project catalogue, detail page, stages, progress recording, downloads                                     | done        |
| P6.4    | Pilot: LRU cache (Java 21), end to end                                                                    | done        |
| P6.5    | REST API (Java 21, Spring Boot, PostgreSQL, Flyway)                                                       | done        |
| P6.6    | Distributed rate limiter (Java 21, Redis)                                                                 | done        |
| P6.7    | Reliable event pipeline (Java 21, PostgreSQL, Kafka)                                                      | done        |
| P6.8    | Ferry reservation platform (Java 21, Spring Boot, PostgreSQL)                                             | done        |
| P6.9    | Satellite telemetry pipeline (Python, Kafka, PostgreSQL)                                                  | done        |
| P6.10   | Review workbench: decisions, performance, failures, self-review, interview, portfolio                     | done        |
| P6.11   | Ten specialization tracks and the Staff extension                                                         | done        |
| P6.12   | Daily plan project blocks, paths, Test Out, delayed review, summaries                                     | done        |
| P6.13   | Release verification                                                                                      | done        |

Order follows the specification, with one change recorded here: the confidence correction
(specification section 4) is implemented in P6.1, together with data version 5, so that
design workspaces change shape once and the deployed site never holds two different
version-5 formats. Reusable parts of P6.10 (decision records, observations) are built in
P6.3 because the pilot needs them.

## P6.0: Baseline and decisions

- **Audit.** The documents listed in the specification and the implementation were read:
  persistence (`src/domain/persistence/`: seven object stores, structure version 2, data
  version 4), resources (`src/domain/content/resources.ts`: nine kinds), paths
  (`src/domain/content/explorer.ts`), tracks and goals, the daily plan
  (`src/domain/plan/daily.ts`), scoring (`src/domain/scoring.ts`, `src/domain/srs.ts`) and
  the lab and incident submissions. Nothing of Part 6 existed; `docs/PART6_READINESS.md`
  described options only.
- **Decisions.** Q1 to Q9 as specified, with the implementation choices in
  `docs/PROJECTS_ARCHITECTURE.md`: a `project` resource kind with `project/stage`
  references; events for activity and ordinary attempts for knowledge, no project score; a
  `projects` object store in the existing database and data version 5; deterministic ZIP
  archives with manifests and a verification record written only by actual runs; no
  mastery from project work; statuses set by the learner and shown apart from evidence;
  archives outside start-up and outside the precache; optional project blocks in the daily
  plan.
- **Confidence.** Design attempts store `uncertain` as a constant
  (`src/features/lab/LabPage.tsx`), and so do incident attempts
  (`src/features/incident/IncidentPage.tsx`). The scoring code shows the effect of a real
  value: `attemptScore` ignores confidence for blended grading, calibration counts only
  automatic grading, and the spaced-repetition grade for a strong self- or blended-graded
  result is 5 for "sure" and 4 otherwise. So capturing the real value changes only review
  intervals of future strong lab and incident attempts. Historical attempts stay as recorded.
- **Specializations** will be a new content type over the shared registry rather than an
  extension of the accelerated track's schema, whose stages are modules and subtopics.

## P6.1: Project domain, persistence and data version 5

- **Content type.** `src/domain/content/project.ts`: projects with stages, requirements,
  invariants, acceptance criteria that name the tests deciding them, experiments, hints,
  guided-mode guidance, self-review dimensions, interview prompts, toolchain and tested
  environments, and the review record of the specification. Projects are a large content kind
  (`src/content/projects/*.ts`, loaded on demand); start-up carries only `ProjectMeta` (title,
  summary, level, language, technologies, domain, hours, concepts and stage outline).
- **Resource kind and paths.** `project` (`project` or `project/stage`) with
  `producesEvidence: false`; knowledge paths accept project steps, shown as "Built in your
  environment, not evidence".
- **Validator** (`src/content-tools/projects.ts`): schema; concepts, objectives and
  prerequisites exist; every functional requirement and invariant is covered by an acceptance
  criterion; every criterion names a test or is a manual experiment with stated limitations,
  and is decided in exactly one stage; stage dependencies resolve and have no cycle; optional
  stages decide nothing; review questions exist and are mapped in the registry to a concept
  the project practises; every resource reference resolves.
- **Events.** Ten `project-*` learning event types with `projectId`, `stageId` and, for a
  planned session, `minutes`. Never evidence.
- **Persistence.** Data version 5, database structure version 3 with a `projects` store; the
  memory adapter, `replaceAll`, export, import preview, merge (newer copy wins as a whole) and
  deletion (events kept) cover it. Migration 4 → 5 adds an empty list and changes nothing
  else. Golden export `tests/fixtures/exports/v5.json`.
- **Confidence.** The lab asks for confidence before the reveal (both reveal buttons stay
  disabled until it is chosen) and the incident before the debrief; the attempt records it.
  `docs/ALGORITHMS.md` section 4 states the effect.
- **Tests.** `tests/unit/projects.test.ts` (validator rules, stage order, resource kind,
  project work leaving attempts and derived progress unchanged, confidence leaving score and
  calibration unchanged and changing only the review grade of a strong result);
  `tests/unit/persistence.test.ts` (4 → 5 migration with nothing inferred, v5 import, a
  forbidden status and an oversized report rejected, conflicting workspaces merged, both
  adapters, upgrade of a structure-version-2 database); `goldenDerived` includes v5; the
  Playwright Studio test checks that the chosen confidence is the one stored.

## P6.2: Artifact infrastructure

- **Layout.** `projects/<id>/starter/`, `reference/`, `incorrect/<mistake>/` (files laid over the
  reference, with a `MISTAKE.md`) and `verification.json`.
- **Archives** (`build/archive.ts`): files must be UTF-8 text with an allowed name; build
  output, tool and dependency directories, binaries, wrapper scripts and JARs, environment and
  key files, secrets, absolute home paths and e-mail addresses outside example domains are
  refused; CRLF is read as LF. The ZIP writer sorts entries and fixes timestamps and
  permissions, so the same files give the same bytes. Built archives are checked again for
  path traversal, absolute paths and repeated entries. Limits: 256 KiB a file, 1 MiB an
  archive, 10 MiB for all archives.
- **Manifests** (`build/projects.ts`): project, specification revision, template version,
  toolchain, tested and expected environments, licences with the list of educational files,
  every file with size and SHA-256, the fingerprint, the archive checksum, and the
  verification status: `executed` (with what ran and the test counts) only while the record's
  fingerprints match the files, otherwise `stale` or `not-run`. Each archive gets the MIT
  `LICENSE` and a generated `NOTICE.md`.
- **Build.** The `project-artifacts` plugin emits archives and manifests under `projects/`
  and fails the build on any problem or over budget; `virtual:project-artifacts` gives the app
  the manifests. The service worker neither precaches nor handles anything under `projects/`,
  so a download offline fails instead of saving the cached page.
- **`npm run content:projects`.** Without arguments: file and archive checks, acceptance tests
  present in starter and reference, and the verification record matching the files, with
  every named test passing on the reference, the starter's suite failing, and each incorrect
  implementation rejected by its listed tests. With `--run`: builds and tests each file set in
  a temporary directory (Maven with JDK 21 at `JAVA21_HOME`, or pytest), reads the JUnit XML
  reports and writes the record. It runs no Docker commands of its own.
- **CI.** The check job runs the static check on every push. A `projects` job re-executes the
  artifacts on Ubuntu when a project or the artifact tooling changed, and on manual runs;
  deployment waits for it.
- **Licensing.** `LICENSE-CONTENT.md` classifies `projects/` (code, build files and tests MIT;
  Markdown CC BY-NC-SA 4.0; the record MIT) and `public/` (MIT).
- **Tests.** `tests/node/archive.test.ts` (determinism, round trip, CRLF, traversal and
  absolute entries, forbidden files, secrets, binary and oversized content) and two service
  worker tests.

## P6.3: Project pages and workspace

- **Routes.** `/projects` (catalogue, in the Engineering Labs group, shortcut `g j`) and
  `/projects/<id>` with sections by query: overview, `?view=setup`, `?stage=<id>`,
  `?view=acceptance`, `?view=records`, `?view=review`. The catalogue uses the start-up
  metadata; the project page loads the full content like the other labs. Search indexes
  projects.
- **Workspace** (`src/domain/projects/workspace.ts`, pure). Starting records the specification
  revision, the starter version and the assistance level (guided opens the step-by-step
  guidance; independent and challenge fold it away). Stage status is set by the learner;
  ticking the first task starts a stage. Hints are revealed one at a time. Acceptance criteria
  are reported as met, not met, not applicable or unchecked, with a note. Test runs are pasted
  as text and shown only as text; Maven and pytest totals are read from the output to prefill
  the numbers, which stay "reported". Failure and performance observations, decision records
  (the Studio's record and validation; a revision supersedes and both stay), self-review
  findings without a score, and interview notes. A repository address is kept as text: http(s)
  only, refused with a user name, password or token, never fetched. Pasted text that looks like
  a key or password raises a warning. A project can be finished with what is left unresolved,
  and reopened. Deleting a workspace keeps its events.
- **Progress** shows, apart from each other: stages reported implemented, acceptance reports,
  requirements and invariants not yet covered by reports met or not applicable, and the records.
  Every figure is labelled as the learner's report. A changed specification revision is flagged.
- **Events.** Starting the project and a stage, reporting a stage implemented, an acceptance
  report, a test run, a self-review finding, a hint, downloading the reference and finishing
  are recorded as learning events. No attempt is written.
- **Downloads.** Starter and reference links come from the build's manifests with size,
  version, file list, SHA-256 and licences, and the Academy's own verification line ("ran on
  …: n passed, m failed", or stale or not run), which states that it describes the supplied
  files. The reference is folded away with a note to compare after one's own attempt.
- **Writes.** A discrete action is stored at once; typing in notes is coalesced, as in the
  Studio. (The e2e test found that a test run recorded just before a reload could be lost
  while all project writes were coalesced.)
- **Tests.** `tests/unit/projectWorkspace.test.ts` (stages, hints, progress and unresolved
  requirements, test summary parsing, limits, credentials refused, decisions superseded,
  finishing, events); `tests/node/projectArtifacts.test.ts` (build and app manifest shapes
  agree; an unrun template is `not-run`); the route test; a Playwright test (start, download
  the starter archive and check it is a ZIP, tick a task, reveal a hint, paste a test run with
  markup and check it is shown as text, reload, and check that only events and no attempts
  were stored); the project pages in the accessibility scan (both themes) and the 320-pixel
  reflow test.

## P6.4: Pilot, LRU cache

- **Specification** `src/content/projects/lru-cache.ts`: six stages (an optional background,
  contract, index and recency list, eviction and removal, concurrency, statistics and measured
  cost), nine acceptance criteria covering every functional requirement and invariant and both
  non-functional requirements, two experiments (remove the lock; time per operation by size),
  self-review prompts, five interview prompts, references. Review questions are existing bank
  items; the unmapped `algorithms-patterns-001` (LRU on `LinkedHashMap`) is now mapped to
  `synchronization/sync-lock-tools`.
- **Artifacts** `projects/lru-cache/`: Maven project pinned to JDK 21, JUnit 5.11.4 and fixed
  plugin versions, with an enforcer rule for Java 21 and Maven 3.9. 17 acceptance tests: 14 for
  `LruCache` (including a seeded comparison with a list model over 10,000 random operations), 2
  stress tests for `ConcurrentLruCache` and a design rule test that rejects `LinkedHashMap`.
  The starter has the same tests and skeletons that throw; the reference is a hash map with a
  sentinel-bounded doubly linked list and one `ReentrantLock` for the concurrent cache.
  `RecencyBench` is the performance experiment, not a test.
- **Incorrect implementations** (6): evicts the most recent, a hit does not refresh, an update
  adds a duplicate node, holds one too few, removal leaves the node, and a correct cache built
  on `LinkedHashMap`. Concurrency mistakes are not included: a race is found only by chance, so
  a test that must reject them would be flaky.
- **Executed** on 2026-12-08 on Windows 11 with JDK 21.0.5 and Maven 3.9.10
  (`projects/lru-cache/verification.json`): reference 17 of 17 passed; starter compiled, 17
  failed; each incorrect implementation failed at least the tests the specification names. CI
  re-executes on Ubuntu when the project changes.
- **Review.** A second model (not independent human review) read the specification, the
  templates and the run record. It found two errors: the contract and eviction stages could not
  pass their own tests in the starter, because `rejectsNullKeysAndValues` needed `size()` and
  `removeDeletesEntry` needed `stats()`. The contract stage now includes `size()` and the null
  checks, and the removal test checks the recency list instead of the eviction count. Running
  two partial solutions confirmed both fixes: contract only passes both contract tests, and
  everything but `stats()` fails only `countsHitsMissesAndEvictions`. The review also found
  overstatements, which were corrected: Caffeine does not avoid locks altogether, segments are
  Guava's design, a read-write lock is unsafe only when reads relink, the failure experiment
  may not fail in ten runs, `LinkedHashMap` needs `removeEldestEntry`, and the performance rise
  is most likely, not shown to be, caused by cache misses. The artifacts were then run again.
  The fixes were not re-reviewed.
- **Measured** (one run of `RecencyBench` on the same machine, not a benchmark): about 55, 68,
  99 and 198 ns per operation at 1,000, 10,000, 100,000 and 1,000,000 entries. The
  specification's expected outcome quotes these as an example, not a target.

## P6.5: REST API

- **Specification** `src/content/projects/rest-api.ts`: an equipment-management API, level 2,
  8 to 15 hours. Six stages: an optional background; schema and migrations; create, read and
  errors; lists and pagination; updates, optimistic locking and retirement; an all-or-nothing
  batch; restart, failure and review. 12 acceptance criteria covering the 10 functional and
  3 non-functional requirements and the 3 invariants. Two experiments: stopping PostgreSQL
  under a running API, and counting the queries of one page. Three challenges: keyset
  pagination, `If-Match`, and a two-step V2/V3 migration. Six interview prompts. Review
  questions are existing bank items mapped to the ten objectives (HTTP, REST, errors,
  validation, integrity, pagination, indexes, optimistic locking, transaction boundaries,
  dependency injection).
- **Artifacts** `projects/rest-api/`:
  - A Maven project on Spring Boot 4.2.0 (the parent pins Hibernate 7.4, Flyway 12.11, Jackson
    3.1, JUnit 6.1 and Testcontainers 2.0.5), PostgreSQL 17.6 in a container, and an enforcer
    rule for Java 21 and Maven 3.9.
  - The acceptance tests are black-box. `ApiTestSupport` starts one PostgreSQL container per
    run and the application once per test class, on a random port. The tests talk to it over
    HTTP, and to the database over JDBC for the constraint tests. The README therefore fixes an
    API contract and a schema contract, not an internal design.
  - The starter has the same tests, `EquipmentApplication`, the configuration, `compose.yaml`,
    and a `package-info.java` per layer saying what belongs there.
  - The reference layers its code as web → service → persistence. Services return DTO
    records, and `open-in-view` is off.
  - Errors are RFC 9457 problem documents with stable types. A database that cannot be reached
    gives 503 with `Retry-After`.
  - Optimistic locking uses an explicit version comparison plus `@Version`. DELETE is a
    conditional retirement update. The batch runs in one transaction, flushed.
  - The clock ticks in microseconds. The first run of the tests caught a mismatch between
    100 ns Windows timestamps and PostgreSQL's microseconds.
- **Incorrect implementations** (9):
  - rules only in the application;
  - duplicate as 500;
  - missing item as 500;
  - unbounded page size;
  - non-atomic batch;
  - last write wins;
  - no input validation;
  - Hibernate owning the schema;
  - retirement that loses a race with itself.

  The last one is caught by a concurrent test. Its first version relied on the requests
  overlapping by chance: it failed the variant in 3 of 3 local runs, but the variant passed it
  on the Ubuntu CI runner (commit `cc4eea0`). The test now holds a SHARE lock on the table, so
  reads pass and writes wait, until all eight requests are waiting in PostgreSQL. That makes
  the overlap certain: the variant failed 3 of 3 runs again, and the reference passed.
- **Executed** on 2026-12-08 on Windows 11 with JDK 21.0.5, Maven 3.9.10 and Docker 29.8.2
  (`projects/rest-api/verification.json`): reference 33 of 33 passed; starter compiled, 33
  failed; each incorrect implementation failed at least the tests the specification names
  (from 1 failing test for `missing-is-server-error` to 23 for `hibernate-owns-schema`).
  Testcontainers removed its containers afterwards; no other container was touched. CI
  re-executes everything on Ubuntu when a project changes.
- **Review.** A second model, not an independent human, read the specification, the templates
  and the incorrect variants. It found three errors:
  - Malformed JSON, ids and parameters answered 400 with the default `about:blank` type, and
    messages that named Java types. The tests did not check the type.
  - The N+1 experiment predicted n + 2 queries, while its own expected outcome said one query
    per distinct category.
  - The exact comparison of timestamps was an unhinted trap for correct designs.

  It also found inaccuracies:
  - batch errors reported only the first field, and an unknown category was not named by item;
  - "every error" claims while an unexpected 500 was Spring's plain JSON;
  - DELETE answered 409 under concurrent calls;
  - an overbroad hint about repository transactions;
  - a wrong reason why `hibernate-owns-schema` fails;
  - an unspecified batch body and PUT on retired items.

  All were fixed:
  - the 400 handlers were overridden;
  - a 503 handler and a catch-all were added;
  - batch errors now list every field;
  - DELETE became a conditional update;
  - the hints and texts were corrected;
  - the contract was completed.

  The review prompted new or stronger tests: problem types on every 400, ETags, an unknown
  category on update, oversized and partly invalid batches, concurrent retirements, and five
  responses checked for leaks. The fixes were not re-reviewed.

## P6.6: Distributed rate limiter

- **Registry.** New concept `rate-limiting` (distributed systems), with two objectives:
  - algorithms (L2): mapped to four existing questions (`redis-locks-003`, `redis-locks-004`,
    `algorithms-patterns-006`, `redis-data-004`), which had no rate-limiting concept before;
  - shared state (L3): mapped to the existing `design-rate-limiter` scenario.

  Review status: draft until reviewed.
- **Specification** `src/content/projects/rate-limiter.ts`:
  - level 2, 10 to 18 hours;
  - seven stages: an optional background, the bucket in one script, exact refill and the clock,
    expiry, many instances, failure, and operating two instances with a review;
  - eight acceptance criteria;
  - three experiments: splitting the script into read and write, stopping Redis under two
    instances, and two instances sharing one limit;
  - three challenges and six interview prompts.
- **Artifacts** `projects/rate-limiter/`:
  - Java 21, Jedis 8.1.0, Redis 8.2.3 in Testcontainers 2.0.5, and JUnit 5.11.4.
  - The core is one Lua script that does the whole decision in integer units: one token is
    `period` units, and each millisecond adds `rate` units. Boundaries are exact to the
    millisecond, partial refill is kept, and a clock behind the stored time refills nothing.
  - State expires when the bucket would be full again.
  - `RedisTokenBucket` turns connection errors and timeouts into degraded decisions under a
    fail-open or fail-closed policy, lets script errors through, answers `NOSCRIPT` with
    `EVAL`, and counts its decisions.
  - A demo HTTP server (429/503 with `Retry-After`) and a bounded load client serve the
    experiments.
  - The starter has the contract classes and the demo complete; the script and `tryAcquire`
    are left to write.
- **Tests** (24):
  - The refill and time tests run on a manual clock, with periods of a minute or more, because
    expiry runs on Redis's real clock.
  - Atomicity is forced, not hoped for: `CLIENT PAUSE WRITE` lets ten requests read but holds
    every write back, so a read-decide-write limiter admits all ten, every run, where the
    script admits three. A stress test with four instances adds contention.
  - The failure tests use a closed port, `CLIENT PAUSE ALL` with a 300 ms read timeout, and
    `SCRIPT FLUSH`.
- **Incorrect implementations** (9):
  - read-decide-write;
  - no expiry;
  - fixed window;
  - whole tokens only (partial refill lost);
  - stored time follows a lagging clock;
  - one bucket for all clients;
  - no failure policy;
  - always fail open;
  - script never reloaded.
- **Executed** on 2026-12-08 on Windows 11 with JDK 21.0.5, Maven 3.9.10 and Docker 29.8.2
  (`projects/rate-limiter/verification.json`):
  - reference 24 of 24 passed;
  - starter compiled, 24 failed;
  - each incorrect implementation failed at least the tests the specification names;
  - before the run, `read-decide-write` failed the forced-overlap test in 3 of 3 separate runs.

  The archive allow-list now includes `.lua`.
- **Experiments run by the author** (one run, quoted in the specification as such):
  - Two demo servers shared one limit: each of two clients was admitted 6 times in 332 ms
    across both servers (a burst of 5 plus about 1.7 tokens).
  - With Redis stopped, fail-open admitted all requests, each counted as degraded.
  - After a restart, limits applied again without restarting the servers, and the lost script
    cache was handled.
  - The first load-client version sent each client to only one server; that was fixed before
    these numbers.
- **Second-model review** (a separate model reading the specification, artifacts and concept;
  not a human review). It found no errors in the script, the expected numbers or the incorrect
  implementations, and these inaccuracies, all fixed:
  - Real-time expiry under a manual clock: tests with periods of a second or less could see a
    drained bucket expire on a slow run (the worst was a 10 ms period). Every manual-clock test
    now uses periods of a minute or more, with the same exact arithmetic.
  - Only `JedisConnectionException` reached the failure policy. The reference now also treats
    `BUSY`, `LOADING`, `READONLY`, `MASTERDOWN` and an exhausted pool as unavailability (untested,
    and said so). The demo server bounds the pool wait.
  - The bounded-wait requirement ignored the pool wait and the second call after `NOSCRIPT`.
  - Claims about expiry needed the clock assumption, and the atomicity test's determinism claim
    was too strong.
  - One experiment quoted a per-server figure that did not match the shared bucket.
  - `redis-data-004` (a TTL-refreshed counter) moved from the algorithms objective to the
    shared-state one.
  - The Java incorrect implementations were rebased so that each differs from the reference
    only in its mistake. Contradicting comments were removed from two Lua variants.
- **A side effect found by the unit tests.** The new concept made one plan test fail: with
  `foundations: 'include'` and the 'theory' balance, foundation activities are ordered after
  every new concept, so for the distributed-systems goal (now seven new concepts for four
  activities and three extras) none fit. The test now marks foundations as preferred, so it no
  longer depends on content volume. The planner is unchanged; whether 'include' should reserve a
  place for foundations is left as a question for the learning integration (P6.12).

## P6.7: Reliable event pipeline

- **Registry.** No new concept: the project practises existing ones, namely the transactional
  outbox, Spring transaction boundaries, delivery guarantees, idempotency, consumer groups and
  offsets, and Kafka partition ordering.
- **Specification** `src/content/projects/event-pipeline.ts`:
  - level 3, 15 to 25 hours;
  - seven stages: an optional background, the outbox, the relay, the idempotent consumer,
    order with crashes and redelivery, poison messages, and operating an outage with a review;
  - eight acceptance criteria;
  - three experiments: a dual write, killing the application under load, and stopping Kafka
    while orders keep coming;
  - four challenges, among them change data capture and partitioned relays;
  - links to both Kafka visualizers, the outbox visualizer, the idempotency design and two
    incidents (duplicate processing and a stuck outbox).
- **Artifacts** `projects/event-pipeline/`:
  - Spring Boot 4.2.0 with Spring Kafka 4.2.0 and the Kafka 4.4.0 client, PostgreSQL 17.6 and
    `apache/kafka:4.4.0` (KRaft), in Testcontainers 2.0.5.
  - The outbox row is appended with `MANDATORY` propagation.
  - The relay holds a transaction-scoped advisory lock (one relay at a time), publishes in `id`
    order, marks each row after the acknowledgement, and stops at the first failure. It waits
    out retriable failures and parks a row as `FAILED` after `maxAttempts` permanent ones.
  - The consumer deduplicates on the event id (`on conflict do nothing`) in the same
    transaction as its effect.
  - Poison messages go to `orders.dlt`.
  - A status endpoint reports the backlog and its age.
  - The starter leaves five places to write; the schema, the event format, the publisher, the
    listener, the status and the configuration are given.
- **Tests** (23). Each failure is forced at an exact point:
  - a rollback stands for a crash before the commit;
  - an `Error` thrown after the real send stands for a crash before marking;
  - pausing the Kafka container stands for an unavailable broker;
  - a plain consumer in the group applies a record and closes without committing, so the
    listener gets it again;
  - each event is published twice to produce duplicates;
  - a malformed record with the same key is sent ahead of a valid event.

  The two-relay test holds relay A inside its first publication with a latch while the order is
  cancelled and relay B runs.
- **Incorrect implementations** (10): dual write, outbox in its own transaction, mark before
  send, skip a failed event, retry forever, park during an outage, parallel relays with
  `SKIP LOCKED`, a consumer that is not idempotent, dedupe by order id, poison retried forever.
- **Found by the broker-outage experiment.** The first reference counted every failure towards
  the retry limit. During a 40-second Kafka outage it parked two valid events, and two
  customers ended up 10 points short.

  The fix classifies failures: Kafka's `RetriableException`s become a retriable
  `PublishException` and never park a row. The second run still parked events, because
  `KafkaTemplate.send` threw "Send failed" synchronously instead of failing the future; the
  publisher now classifies that path too. The third run parked nothing and delivered
  everything.

  This became a test (`neverParksAnEventWhileTheBrokerIsUnavailable`), a stricter outage test
  (maxAttempts 2, three paused rounds) and the incorrect implementation `parks-during-outage`.
- **Experiments run by the author** (one run each, quoted in the specification as such):
  - Broker outage: 30 orders were accepted during a 44 s outage, the backlog reached 40 events
    aged 43 s, and the first event made 12 attempts. The outbox drained 5 s after the restart;
    the consumer resumed about 45 s later.
  - Hard kill after 54 of 200 orders: 8 events were pending; after the restart 3 records were
    redelivered and skipped as duplicates, and all points matched the orders table.
  - Port 5432 was taken by a local PostgreSQL, so `compose.yaml` takes `POSTGRES_PORT`.
- **Second-model review** (a separate model reading the specification and artifacts; not a
  human review). Fixed:
  - `mark-before-send` is rejected only by the crash test: a failed send resets the row to
    `PENDING`.
  - The consumer stage needs the relay, because `StatusTest` runs relay rounds.
  - The consumer's short retry (two retries, half a second apart) dead-letters valid events
    during a database outage longer than a second; this is now stated as a limitation.
  - A publisher comment was wrong about which errors `send` throws synchronously.
  - A discussion text overstated how the timeouts bound the relay's transaction.
  - "Commit order" became outbox order, serialised per order by the row lock.
  - The 45 s consumer resume is now described as consistent with the session timeout, not
    explained by it.
  - The stages ask for parts the tests do not enforce (`MANDATORY`, one transaction in the
    consumer); these are now named as self-review items.
- **Executed** on 2026-12-08 on Windows 11 with JDK 21.0.5, Maven 3.9.10 and Docker 29.8.2
  (`projects/event-pipeline/verification.json`):
  - reference 23 of 23 passed;
  - starter compiled, 23 failed;
  - every incorrect implementation failed at least the tests the specification names.

  By hand, the `dual-write` variant failed the rollback test with "nothing reached Kafka for an
  order that was never committed ==> expected: <0> but was: <1>", which is what the specification's
  dual-write experiment quotes.

## P6.8: Ferry reservation platform

- **Registry.** No new concept: the project practises existing ones, namely architecture
  decisions, module boundaries, integrity constraints, transaction scope, lost updates, row
  locking, optimistic locking (by comparison), idempotency under concurrency, Spring transaction
  boundaries, deterministic tests and API error translation.
- **Specification** `src/content/projects/ferry-reservation.ts`:
  - level 3, domain `maritime`, 25 to 40 hours;
  - a fictional platform: real port names, invented vessels, timetable and fares, a simulated
    payment gateway, passengers as names only;
  - seven stages: an optional background, the model (domain, state machine, contract),
    hold/confirm/cancel, expiry, forced races, crashes and retries, and an architecture review
    with ADRs (style, expiry, locking, payment in the transaction);
  - eight acceptance criteria, two experiments, six challenges (vehicles, a PAYMENT_PENDING state,
    optimistic locking, booking changes, notifications through an outbox, a waitlist).
- **Artifacts** `projects/ferry-reservation/`:
  - Spring Boot 4.2.0, PostgreSQL 17.6, Flyway, Testcontainers 2.0.5; no Kafka or Redis, which the
    requirements do not justify.
  - Capacity counters per sailing and category, changed by one conditional `update`; check
    constraints as a last line of defence.
  - `confirm` and `cancel` lock the reservation row; the payment is keyed by the reservation id
    and happens inside the lock (its cost is an ADR task).
  - The sweeper claims due holds with `for update skip locked`, keeps no state, and releases
    counters once per row in a fixed order.
  - Time comes from an injected `Clock`.
- **Tests** (27). Races are forced, not hoped for: the test locks the contested row in its own
  transaction, or pauses the confirmation inside the payment call, until `pg_stat_activity`
  shows the competing request waiting for a lock (or finished). A rollback stands for a crash
  before the commit; an `Error` thrown after the gateway charged stands for a crash between the
  charge and the commit. Two tests start many requests at a barrier and check the invariant.
- **Incorrect implementations** (8): read-then-write inventory, no row lock, expiry ignoring
  status, confirmation ignoring the expiry time, a payment key per attempt, a repeated
  confirmation refused, inventory in its own transaction, cancellation keeping the capacity.
  The first run showed that `expiry-ignores-status` is caught by the schema's check constraint
  (the sweep fails) rather than releasing the booking; its MISTAKE.md says so.
- **Gap found while writing the variants.** No test rolled back a transaction after a counter
  change, so `REQUIRES_NEW` on the inventory would have passed; `aHoldRolledBackBeforeItsCommitLeavesNothingHeld`
  was added.
- **Experiments run by the author** (quoted in the specification as one run each):
  - 50 simultaneous holds for 10 seats, three runs: the reference gave 10 × 201 and 40 × 409 every
    time. The read-then-write version accepted 37, 50 and 50 holds while its counter showed 10, 9
    and 5, and no constraint fired.
  - Hard kill during sequential confirmations: 42 CONFIRMED and 1 HELD, counters matching; after
    the restart, with one-minute holds, the leftover hold expired 3 s after its expiry time.
- **Second-model review** (not a human review). Fixed:
  - A failing race test could hang the suite: locks are now released after every test, the
    truncate has a `lock_timeout`, and each test has a 120 s limit.
  - Three StateMachineTest and ApiTest tests need the sweeper, so they now belong to the expiry
    stage, not to hold/confirm/cancel.
  - Two sweepers could deadlock on inventory rows in different orders; releases are now grouped
    and ordered.
  - Cancellation rules were inconsistent: a hold whose time is up is now refused like in
    `confirm`, and a live hold may be cancelled after closing; both are tested.
  - `canMoveTo` is now used by the service, not only tested.
  - Overclaims softened (what the tests show, distinct status codes, reconciling a charge after
    the hold expired, the in-memory gateway in the kill experiment); hours match the stages.
- **Executed** on 2026-12-08 on Windows 11 with JDK 21.0.5, Maven 3.9.10 and Docker 29.8.2
  (`projects/ferry-reservation/verification.json`): reference 27 of 27 passed; starter compiled,
  27 failed; every incorrect implementation failed at least the tests the specification names.

## P6.9: Satellite telemetry pipeline

- **Registry.** No new concept: the project practises JSON and validation at the boundary,
  schema compatibility, deterministic tests, idempotency keys, Kafka keys and ordering, offset
  commits, acknowledgement order, retries with backoff, Little's law and hot partitions, and
  architecture decisions.
- **Specification** `src/content/projects/satellite-telemetry.ts`:
  - level 3, domain `telemetry`, 25 to 40 hours, the first project in Python;
  - synthetic events with a documented, versioned JSON schema; the specification, the README
    and the code say that it is not a spacecraft protocol and that alerts are thresholds, not
    anomaly detection;
  - seven stages: an optional background, the event contract and generator, processing and
    storage, ingest and the consumer, failures and backpressure, lag and partition skew, and an
    engineering review (event time, keys, idempotency, backpressure, storage and retention,
    schema evolution, observability, limits of the synthetic system);
  - twelve acceptance criteria, two experiments, five challenges (dead-letter topic, retention,
    watermarks, batching, a breaking schema version).
- **Toolchain.** Python 3.11, confluent-kafka 2.16.2, psycopg 3.3.10, pytest 9.2.0,
  Testcontainers 4.15.0, `apache/kafka:4.4.0` (KRaft, one broker), `postgres:17.6`. Chosen and
  run together before writing the project (a spike producing, consuming and writing to
  PostgreSQL from Testcontainers).
- **Artifacts** `projects/satellite-telemetry/`:
  - a seeded generator injecting exact numbers of gaps, delays, duplicates, invalid messages
    and out-of-range readings, in arrival order;
  - validation at the edge and again in the consumer, with stable reason codes; versions 1 and
    2 accepted, unknown fields ignored, newer versions refused;
  - the ingestion time travels in a record header (the broker refuses record timestamps more
    than an hour in the future, found when the first run published nothing);
  - one transaction per message: `insert … on conflict (event_id) do nothing`, late readings
    stored and flagged without alerts, invalid messages recorded in `rejected_event`;
  - offsets committed after the database commit; database errors retried with exponential
    backoff, then fatal without a commit; producer backpressure by waiting on `BufferError`;
  - metrics with stated units (messages, milliseconds, seconds, records of lag).
- **Tests** (28): 8 without containers (schema, generator), 10 against PostgreSQL, 10 through
  Kafka. Failures are injected at exact points: a processor wrapper raising `OperationalError`
  before writing, a `BaseException` after the fifth commit standing for a crash before the offset
  commit, a paused broker container, a producer with a 10-message queue.
- **Incorrect implementations** (9): offset committed before processing, arrival time stored as
  event time, out-of-order readings dropped, invalid messages raising, alerts ignoring quality
  and lateness, no conflict handling, unknown versions accepted, lateness judged by the wall
  clock, messages dropped when the producer queue is full. Each overlay is generated from the
  reference by a script, so it differs from it only in the mistake.
- **Runner.** `content:projects` now runs pytest through `site.addsitedir` on the installed
  dependencies: with `PYTHONPATH` alone, `.pth` files are not processed, and on Windows the
  Docker SDK then cannot load pywin32.
- **Experiments run by the author** (one run each on Windows 11 with Docker; quoted in the
  specification):
  - 6,000 readings at 300 a second with 5 ms of work per message, about 75 messages a second per
    consumer. One consumer: lag 4,317 when production ended, drained at 84 s, end-to-end p50 31 s.
    Three consumers keyed by device: the 10 devices hashed 3, 1 and 6 to the partitions, so the
    busiest consumer still lagged (p50 10.8 s, the others under 1 s), drained at 50 s. Three
    consumers with a constant key: one partition, two idle consumers, drained at 83 s. A rerun
    after later CLI fixes gave numbers within 3 % of these.
  - Database stopped for 31 s, then the consumer killed and restarted: lag grew at the event
    rate, the restarted consumer waited about 45 s for the dead member's session to expire, then
    drained at about 140 a second; 6,000 published, 6,000 stored, no duplicates.
  - Running the experiments found four defects in the CLI, all fixed before the final runs:
    `init-db` let its admin client be garbage-collected before the topic was created (Kafka then
    auto-created it with one partition, and the error read like "already exists"); clients on
    Windows could try `::1` for `localhost`, which the compose port mapping does not serve
    (now 127.0.0.1); `consume` measured idleness from its start, so a consumer restarted after a
    crash gave up before the group rebalanced; and it crashed when `committed()` timed out
    during that rebalance (lag is now reported as unknown).
- **Second-model review** (not a human review), all fixed:
  - Messages that pass validation but cannot be stored (a NUL character, a sequence beyond a
    bigint, an integer too large for a float, a NUL byte in a rejected payload) raised out of the
    processor and would have stopped the partition on every redelivery; they are now refused or
    stored safely, and tested.
  - The starter's TODOs described the failures stage's retries and backpressure, and shipped the
    reference's validation helpers; both trimmed, and the starter is now generated from the
    reference by a script.
  - The CLI's `--delayed` could never produce a late reading in a live run; removed. `produce`
    now reports readings refused at ingest and undelivered, validates the rate, and offers
    `--anomalies`; `status` explains a missing topic.
  - The pipeline test checked `gaps <= 4`; it now compares every sensor's missing sequences with
    what the generator left out. The reprocessing test asserts alerts exist; the generator test
    counts out-of-range readings; the key test was renamed to what it checks.
  - `lateness-by-wall-clock` was rejected only because the test dates are in 2030; a new test
    processes an hour-old reading that was ingested on time.
  - A consumer's first `run` now waits up to 30 s for the group assignment, so slow runners do
    not end a test before the first record.
  - Documented: a consumer retrying longer than `max.poll.interval.ms` leaves the group and
    stops (nothing lost); "undelivered" means "not known to be delivered".
- **Executed** on 2026-12-11 on Windows 11 with Python 3.11.2 and Docker 29.8.2
  (`projects/satellite-telemetry/verification.json`): reference 28 of 28 passed; starter 25
  failed and 3 generator tests passed (the generator is provided); every incorrect
  implementation failed at least the tests the specification names.

## P6.10: Engineering review workbench

Built on what P6.3 already had (the Studio's decision records with supersession, observations,
self-review findings, interview notes); everything new is in `src/domain/projects/review.ts`
(pure) and `src/features/projects/ReviewWorkbench.tsx`.

- **Decision records.** Unchanged semantics: the Studio's record, a revision supersedes and both
  stay. New: a downloadable ADR template in Markdown with the same ten fields, for the learner's
  own repository, and an export of the learner's project records as Markdown with superseded
  ones marked and linked. Both say that the repository's records are authoritative and that the
  Academy's are learning notes; nothing reads or synchronizes local files.
- **Performance experiments.** Thirteen structured fields (workload, dataset, hardware,
  operating system, toolchain, configuration, warm-up, duration, throughput, latency, error
  rate, resources, limitations), the kind of measurement (microbenchmark, integration load test,
  production measurement, each explained), and up to twenty predicted and measured values. A
  prediction can be taken from the Studio's capacity calculators. The comparison is arithmetic
  on two reported numbers; there is no score and no ranking across machines, and every record
  says it is self-reported.
- **Failure experiments.** Ten fields after the Incident Lab's structure: initial state,
  hypothesis, failure introduced, its bound, evidence, mitigation, application recovery,
  business invariants restored, unresolved problems, improvements. The failure and its bound are
  required; the other fields are listed as "not stated yet". Nothing parses or judges pasted
  evidence.
- **Self-review.** A rubric for the fourteen dimensions (what each asks, what shows it, common
  gaps) shown only for the dimensions a project selects, with the principles that there is no
  score and that more patterns or infrastructure earn nothing. Findings have a kind: demonstrated
  strength, unresolved concern (with severity and status) or recommended improvement. Findings
  recorded before P6.10 have no kind and read as concerns.
- **Interview defence.** Nine questions shared by every project (what was built, why, the
  alternatives, invariants, failures, testing, remaining trade-offs, scale, production) before
  the project's own follow-ups with their considerations. Answers use the existing interview
  notes under reserved `defence-` ids (the validator refuses that prefix for project prompts).
  "Copy for AI review" reuses the existing component: the specification, the rubric and only the
  notes the learner ticks, with a warning against credentials, employer code and private
  repository contents, and a secret-shape check of the selected notes. Nothing is sent.
- **Portfolio.** An optional fourteen-item checklist ticked by the learner, and how to publish
  their own implementation themselves (own licence for own code, the starter's MIT notice kept,
  no ownership claimed, nothing published or created by the Academy).
- **Independent assessment.** A required `assessment` list in every project: existing items of
  six kinds (recall, mechanism, implementation, diagnosis, trade-off, transfer), at least one of
  each, each an assessable kind that resolves. Each project uses questions, a Code Lab exercise,
  an incident and a design scenario, so the learner shows the knowledge away from the project's
  code. A new section of the project page lists them with "attempted before"; the overview
  separates the Academy's tested reference, the learner's reported implementation and knowledge
  assessed by attempts. Scheduling a delayed assessment is part of P6.12.
- **Persistence.** Optional fields only (`scope`, `details`, `metrics` on observations, `kind`
  on findings, `portfolio` on the workspace), so data version 5 and its golden export stand;
  older records parse unchanged.
- **Tests.** `tests/unit/projectReview.test.ts` (rubric without levels, field lists, missing
  fields, comparison, ADR template and export with supersession, review request with and
  without selected notes, defence ids, portfolio); `tests/unit/projectWorkspace.test.ts`
  (fields kept and refused, required failure fields, metrics, finding kinds, portfolio);
  `tests/unit/projects.test.ts` (assessment kinds, duplicates, non-assessable and unknown
  references); a Playwright test (failure experiment refused without its failure, saved with
  it, ADR template download, a strength, the portfolio, the assessment list, reload, no
  attempts); the assessment section in the accessibility scan.
- **Second-model review** (not a human review), all fixed: an LRU recall question whose
  description claimed more than the item covers (replaced); the portfolio licensing note said
  every kept starter file is MIT, while kept Markdown is CC BY-NC-SA 4.0 (corrected); the ferry
  SQL exercise was described as detecting the project's own invariant (reworded: interval
  overlap, not capacity); a generic duplicate-cleanup exercise for the event pipeline
  (replaced by the upsert exercise); "independently assessed" could read as external
  certification (now "tested away from your code"); a calculator result of infinity could be
  used as a prediction (disabled), and predictions now say they are in base units. The six
  projects' review records carry the new fingerprints.

## P6.11: Specializations

- **Content type** `src/domain/content/specialization.ts`: kind (`track` or `extension`),
  audience, foundations, objectives, ordered stages (core registry concepts, steps that reuse
  the knowledge-path step with one addition, a project step may name a stage as
  `project/stage`, and question-bank subtopics for topics the registry has no concept for),
  optional advanced concepts, projects, a suggested capstone, a learning goal and
  `boundaries`, the track's own statement of what it is not. No concept, question or history
  is owned by a specialization.
- **Loading.** Specializations load with the full content (`src/content/specializations/`),
  never at start-up; the two pages use the full-content wrapper.
- **Validator** `src/content-tools/specializations.ts`: every concept, step, subtopic, project,
  project stage and goal exists; no concept is both core and advanced or both foundation and
  core; every core concept has at least one mapped question (a warning below two), because the
  assessment is the registry's mapped questions; a track names projects and a capstone; and every
  core concept is inside the goal's scope, so that choosing the goal makes the daily plan work on
  the track; and a project stage comes after the project stages it depends on, or its `why`
  says so ("After the earlier stages of this project ...").
- **Goals.** Four new goals (`space-telemetry`, `database-engineering`, `software-architecture`,
  `maritime-software`) scoped to their tracks' core concepts and modules. Six existing goals
  (`cs-foundations`, `java-backend`, `python-backend`, `financial-systems`,
  `production-engineering`, `lead-staff`) were widened by the core concepts of the track that
  uses them; nothing was removed from any goal. A learner with one of those goals sees these
  concepts in the plan from now on; history is unchanged.
- **Pages.** `/specializations` (Academy navigation, shortcut `g x`) and
  `/specializations/<id>`: the limits first, audience, objectives, foundations with Test Out,
  progress from independent answers only, each stage with its concepts and their evidence,
  the recommended sequence (study steps marked as not evidence, project steps as built in the
  learner's environment), question-bank practice and a Test Out over the stage's concepts; the
  projects with the learner's reported status; "Use as my learning goal" changes the plan's goal
  only, and asks to set up Today first when there is no plan.
- **Content.** Ten tracks (computer science and backend foundations, Java, Python, database
  engineering, distributed systems and messaging, software architecture, production
  engineering, financial systems, maritime software, space and telemetry) and the Staff
  engineering extension. Authored by two model agents from a generated catalogue of existing
  ids, the telemetry track by the coordinator as the exemplar; reviewed by two further model
  agents, whose findings (overclaimed coverage, `why` texts the item does not support, project
  stages placed before their dependencies, one wrong practice subtopic) were applied by another
  model agent and checked by the validator, without a re-review. No human review. Review records
  are `reviewed` by `second-model` with fingerprints. Thin coverage is stated in the tracks: Spring, Hibernate and JVM tuning (practice
  questions and incidents only), asyncio, MVCC (no dedicated visualizer), replication and
  consensus details, Redis beyond rate limiting, DDD and hexagonal architecture (no registry
  concepts), tracing, timetabling, and long-form writing for Staff communication.
- **Tests.** `tests/unit/specializations.test.ts` (schema, unknown references, unassessable
  concepts, track requirements, evidence-only progress with projects as study, project stage
  routes, ten tracks and one extension, no certification wording); the route test; a Playwright
  test (limits shown, zero progress, Test Out over a stage starts a session); three pages in the
  accessibility scan.

## P6.12: Learning integration

- **Daily plan project block** (spec 36; rules in docs/ALGORITHMS.md section 16). Plan settings
  gain an optional `project: {projectId, minutes}` and the activity kind `project`; both are
  optional in the persisted schema, so data version 5 stands. The settings form explains the
  cost: how many of the daily minutes the block takes and that repair and due reviews come
  first. The six actions of the spec map as follows: continue a project and work on tests are
  block steps; study a prerequisite is the first step before a project is started; review an
  experiment and prepare an interview explanation are the self-review and explain steps, which
  open the stage and the review view; defer is the existing "Tomorrow" action, recorded as
  `plan-activity-postponed`. No new event type was needed.
- **Catalogue** (spec 33): filters for level, language, technology, domain, estimated effort,
  concept practised, prerequisites (all answered correctly, or not) and the learner's own
  projects; each card shows the prerequisites with their evidence, the reported stage count and
  the number of independent assessment items. Every project has a starter template, so the
  "available templates" filter is a sentence, not a control. Project metadata gains the kinds of
  the assessment items (a few bytes).
- **Progress** (spec 35): the workspace card adds the project's concepts answered but not yet
  correctly, the independent assessment items attempted, and a suggested next step (the same
  rule as the plan block), and says that time spent and ticked boxes are not evidence of
  competence and that leaving a project loses nothing.
- **Discovery**: a concept page lists the projects whose objectives practise it and the
  specializations that include it. Knowledge paths already accepted project steps (P6.1).
- **Test Out**: from each specialization stage and its foundations (P6.11); the plan block's
  prerequisite step opens the concept page, which has Test Out.
- **Delayed review**: the independent assessment items are ordinary questions, exercises,
  designs and incidents, so their attempts go through the existing spaced-repetition and
  delayed-check rules. Nothing project-specific schedules them, so project work cannot count
  as a check.
- **Not done**: the open question from P6.4 about reserving a place for foundations with
  `include` is left unchanged; no project-specific dashboard page beyond the workspace card.
- **Tests**: `tests/unit/projectPlan.test.ts` (each next step, dependency order, budget, repair
  and reviews first, interview horizon, too long a block, finished project, status from events);
  Playwright tests for the block and for the catalogue filters.

## P6.13: Release verification

- **Required commands, CI and the live check.** All required commands were run, and CI and
  the live site were checked. The results are in `docs/PART6_REPORT.md`.
- **Performance.** The start-up measurement was repeated with the Part 6 build, locally (seven
  scenarios) and on the deployed site (two). The script now also opens the project catalogue
  and a project page.
- **Checks extended to Part 6 pages.** The same-origin, offline and 320-pixel reflow checks now
  cover project views, specialization pages and the plan. The reflow check found that a goal
  button on the specialization page did not wrap. It was fixed by shortening its label.
- **Release.** A release identifier, `v3.0.0`, is proposed. It is not tagged.

## Limitations recorded at the start

- No human reviewer and no assistive technology are available; reviews are by models.
- Reference implementations can be executed only with the toolchains listed above and in CI.
  Platforms other than the ones actually used will be described as expected, not tested.
