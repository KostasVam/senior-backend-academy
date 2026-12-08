# Part 5.1: Performance, curriculum integration and release hardening

A bounded closing phase before Part 6: faster start-up, the five missing concepts, complete
journeys, everyday usability, accessibility where the environment allows, simulation
fidelity, and a stable release. It is not a feature expansion: no new visualizers, projects or
tracks. All decisions of Parts 1 to 5 stand unless this file says otherwise.

## Baseline (commit `e518fa5`, recalculated)

| Measure                                  | Count                                    |
| ---------------------------------------- | ---------------------------------------- |
| Questions                                | 793 (676 automatically graded, 117 open) |
| Registry concepts                        | 169                                      |
| Lessons                                  | 40, in 37 files                          |
| Primers                                  | 77 (2 drafts)                            |
| Flashcard concepts                       | 126                                      |
| Interactive visualizers                  | 12                                       |
| System design scenarios / incidents      | 16 / 10                                  |
| Code Lab exercises                       | 29 (16 SQL, 13 Python)                   |
| Comparisons / knowledge paths / glossary | 14 / 10 / 112                            |
| Unit and integration tests               | 1,311 in 55 files                        |
| Playwright tests                         | 50                                       |
| Persisted data version                   | 4                                        |

The figures match the Part 5 report and the generated README statistics.

## Work packages

| Package | Scope                                                                                            | Status |
| ------- | ------------------------------------------------------------------------------------------------ | ------ |
| P5.1.1  | Start-up measurement, dependency audit, compact metadata                                         | done   |
| P5.1.2  | Circuit breakers, cascading failure, synchronization, executors and thread pools, hot partitions | done   |
| P5.1.3  | Journeys and resource integration                                                                | done   |
| P5.1.4  | Usability inspection and accessibility                                                           | done   |
| P5.1.5  | Visualizer fidelity and feedback                                                                 | done   |
| P5.1.6  | Persistence, offline and security regression                                                     | done   |
| P5.1.7  | Documentation, release, Part 6 readiness                                                         | done   |

## P5.1.1: Start-up performance and content loading

### How it was measured

`npm run perf:startup` (`scripts/measure-startup.ts`) drives the production build in Edge with
Playwright. The local build is served by a small static server that compresses with gzip, as
GitHub Pages does; `--url` measures the deployed site instead. Each run has a fresh browser
context. Learner history is synthetic (2,400 answers to 480 questions over 120 days, 200 study
events), generated with a fixed seed from the content's own ids. Five runs per scenario;
the tables give the median and the range. Timings come from the browser's performance
timeline, including `sba:` entries the app records (`src/domain/perf.ts`; nothing is sent
anywhere). Scenarios:

- cold load with empty storage, and with the synthetic history;
- warm load (service worker installed) and offline load;
- cold load straight into a question page;
- mobile viewport (390 × 844), and the same with 4× CPU slowdown, 1.6 Mbit/s and 150 ms
  latency.

"Usable" is the moment the dashboard has rendered with the learner's progress (or, for a
deep link, the page heading). Raw results are in `docs/perf/`. One machine, one browser:
the absolute numbers are specific to it; the comparisons are like for like.

### What start-up needed, by inspection

Start-up waited for every content file (249 chunks, 3.2 MiB compressed, 9.7 MiB of
JavaScript) before showing anything, because one in-memory index served every page.
Inspecting the consumers, with the compiler as the check:

| Needed for                                                   | Fields actually used                                                                                                                                                                                                                        |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mastery, replay, spaced repetition, weaknesses               | item id, revision, kind, module, subtopic, difficulty                                                                                                                                                                                       |
| Concept evidence, Test Out eligibility, coverage of concepts | the concept registry's assessment mappings and objectives; question ids                                                                                                                                                                     |
| Daily plan, recommendations, roadmap of the dashboard        | the above, lesson objectives, prerequisites and segment ids, paths, goals                                                                                                                                                                   |
| Lists, filters and search by title                           | titles, tags, formats, answer types, review status, minutes, enrichment flags                                                                                                                                                               |
| Not needed until an item is opened                           | question prompts, options, explanations, rationales, model answers, follow-ups, exhibits; lesson segment bodies; design sections, variants, checks and Studio blocks; incident evidence and lab blocks; exercise code and data; primer text |

The small kinds (concept registry, foundations checklist, paths, comparisons, glossary,
handbook index, visualizer entries, tracks, flashcards: about 260 KiB compressed together)
are needed whole by the Concept Explorer and progress pages and are kept as they are.

### What changed

- **Two levels of content, one source.** `src/content/meta.ts` defines the start-up metadata
  of the six large kinds and `projectMeta`, which derives it. The build generates
  `virtual:content-meta` by running `projectMeta` on the content repository
  (`vite.config.ts`); nothing is written by hand. A unit test checks that the generated
  module equals the projection of the content as it is now, and that ids, revisions and
  classification agree.
- **Start-up** loads the metadata (one 70 KiB chunk, gzip) and the small kinds. Progress is
  derived from the metadata only, which is complete for every item; tests check that replay,
  mastery, reviews, weaknesses, concept evidence, the recommendation and the daily plan are
  identical whether derived from the metadata or from the full content.
- **Full content** loads when a page needs item bodies (`<WithContent>`: questions, sessions
  and reports, lessons, labs, incidents, exercises, concept pages, flashcards, mock
  interviews, roadmap, coverage), and otherwise in the background once the first page has rendered, unless the
  browser asks to save data. Concurrent requests share one load; a failed load is shown with
  "Try again" and "Reload", says whether the device is offline, and changes nothing about
  progress.
- **Sessions** (practice, diagnostic, exam, weakness, Test Out) are built from the metadata,
  so they can be started before the full content is in; their pages then load it.
- **Search** indexes titles, ids, tags, concepts, aliases and glossary terms from start-up and
  adds item text (prompts, primers, alerts) when the full content is in. Results and facets do
  not change; the search page starts the full load.
- **The service worker** is registered after the background load instead of on the window's
  load event, so that on a first visit its precache does not download the content a second
  time while the first page is still loading.

### Results

Full tables, method and limits are in `docs/PERFORMANCE.md`; raw samples in `docs/perf/`.
Local production build, median of five runs:

| Measure                                             | Before (`e518fa5`) | After     |
| --------------------------------------------------- | ------------------ | --------- |
| JS transferred before the dashboard is usable       | 3,253 KiB          | 548 KiB   |
| Requests before usable                              | 251                | 95        |
| Dashboard usable, cold, desktop                     | 842 ms             | 649 ms    |
| Dashboard usable, slow mobile (4× CPU, 1.6 Mbit/s)  | 20,630 ms          | 6,216 ms  |
| Script time before usable, slow mobile              | 1,512 ms           | 1,038 ms  |
| Opening a question after the dashboard, desktop     | 47 ms              | 47 ms     |
| Opening a question after the dashboard, slow mobile | 635 ms             | 13,442 ms |
| JS heap during study, with history                  | 18.4 MiB           | 20.4 MiB  |

### Targets

| Target                                                                             | Result                                                                                                                                                             |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| At least 50% less compressed JavaScript transferred before the dashboard is usable | Met: 83% less                                                                                                                                                      |
| Meaningful reduction in start-up script time under CPU throttling                  | Met: 31% less (1,512 to 1,038 ms); no reduction unthrottled                                                                                                        |
| No change in mastery, replay, recommendations or daily planning                    | Tested: identical (`tests/unit/contentMeta.test.ts`)                                                                                                               |
| No significant regression in opening lessons, questions or labs                    | Met on desktop and offline. Not met in one case: on a slow connection, an item opened within about 15 s of start-up waits for the background load (see trade-offs) |
| No significant increase in memory during study                                     | About 2 MiB (11%) more, for the metadata kept beside the full content                                                                                              |
| No WASM engine loaded outside the Code Lab                                         | Unchanged: the engines load only in the Code Lab                                                                                                                   |

### Decisions and trade-offs

- **Full content is loaded as one unit.** Loading per module or per item was considered.
  51 pages read one index, sessions and reports span modules, and the question page, concept
  page and roadmap look items up across kinds; splitting the index per module would touch
  most of them for a gain only on slow connections in the first seconds. The background load
  covers the common case. The cost is measured below: on a slow connection, an item opened
  within the first seconds waits for the background load.
- **No derived cache was introduced.** Replay of 2,400 answers takes about 20 ms on the test
  machine and about 130 ms with 4× CPU slowdown, so persisting derived progress is not needed.

## P5.1.2: The five missing concepts

The Part 5 report listed five steps of the engineering journeys that used the nearest
concept because the registry had none. Each is now a registry concept with objectives,
prerequisites, assessments mapped from existing items, readings and a review record, and
each is taught by a lesson. No existing concept was duplicated; the new ones link to the
neighbours they build on.

| Concept                  | Builds on (prerequisites)                                                   | Kept distinct from                              | Lesson                                              |
| ------------------------ | --------------------------------------------------------------------------- | ----------------------------------------------- | --------------------------------------------------- |
| `circuit-breakers`       | `timeouts`, `retries-backoff`                                               | retries, rate limiting, bulkheads, timeouts     | `resilience-circuit-breakers-and-cascading-failure` |
| `cascading-failure`      | `retries-backoff`, `server-thread-pool`, `latency-throughput`               | a single dependency's outage                    | the same lesson                                     |
| `synchronization`        | `thread`, `shared-mutable-state`                                            | `shared-mutable-state` (the hazard), `deadlock` | `concurrency-synchronization-and-thread-pools`      |
| `executors-thread-pools` | `thread`, `synchronization`                                                 | `server-thread-pool` (request threads)          | the same lesson                                     |
| `hot-partitions`         | `hash-partitioning`, `kafka-partitions-ordering`, `consumer-groups-offsets` | `hash-partitioning` (the mechanism)             | `distributed-hot-partitions`                        |

Each lesson has prerequisites, a quick check, an explanation per concept at four depths
(quick refresher to production application) with stated simplifications, a diagram with a
text alternative, a worked example per concept whose numbers were checked by hand, an
incorrect approach and why it fails, guided practice, recall, application and transfer on
existing items, and a summary. Misconceptions and failure modes are in the production depth
and the summaries.

**Assessments.** 37 mappings (35 to existing questions and incidents, 2 to new questions), with the dimensions each
really exercises. Two new questions were written where an objective had no item:
`kafka-consumers-008` (reading per-partition lag to find a hot partition) and
`distsys-resilience-014` (a breaker whose minimum number of calls is never reached at
night). Every objective has at least one item and every concept at least two questions, so
Test Out can demonstrate it; a unit test checks this (`tests/unit/part51Concepts.test.ts`).

**Review.** Written by one model and reviewed by separate model instances against official
documentation (Java SE 21 API, JLS 17, JEP 444 and 491, Kafka 4.1 and 4.2 documentation and
release announcements, DynamoDB developer guide, Resilience4j, Google SRE book). The reviews
corrected, among others: the version of Kafka share groups (preview in 4.1, production-ready
in 4.2), a window that "fills in 17 minutes" (100 seconds), the claim that a breaker without
a timeout never sees slow calls (it sees calls that end slowly, not calls that never end),
the extent of JDK 24's pinning change, the behaviour of `ExecutorService.close()`, and three
mappings that did not exercise their objective. Status is `reviewed` by `second-model`;
none is marked verified, and no person has reviewed this content. The lesson's Java lock
example was compiled and run with JDK 17 (eight threads, 800,000 increments, none lost); the
other code shown is not executed.

## P5.1.3: Journeys and resource integration

### Journeys 3, 4 and 6

| Journey                                     | Path                                   | Added                                                                         | Removed                                                                           |
| ------------------------------------------- | -------------------------------------- | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Data structures to distributed partitioning | `hash-function-to-partitioned-cluster` | `hot-partitions`, its lesson, a question on amortized cost                    | two hot-key questions now inside the lesson; one question to stay within 20 steps |
| Networking to production resilience         | `dns-to-resilient-call`                | `cascading-failure`, `circuit-breakers`, their lesson, a TCP question         | three questions now inside the lesson                                             |
| Concurrency to resource management          | `process-to-saturated-pool`            | `synchronization`, `executors-thread-pools`, their lesson, a process question | two questions now inside the lesson, one of them practised there with support     |

The notes saying that these steps had no concept of their own were removed from the steps
and the review records.

### Audit of all paths

Every path was checked with the content index for three properties. Before this package:

- 15 concept steps in 8 of the 10 paths had no practice on the path that is mapped to them
  (counting the items in the path's lessons); `thread-to-safe-update` alone had five.
- Two practice steps were not mapped to any concept of their path
  (`design-vessel-tracking`, `distsys-resilience-001`).
- Two practice steps repeated an item that a lesson of the same path practises with support
  (`java-gc-005`, `spring-web-004`), so the path offered as a check an item the learner had
  just been guided through.

Each gap was closed with an existing question already mapped to that concept in the
registry, chosen at the level of the path's audience; the two assisted repeats were removed.
`distsys-resilience-001` is now mapped through the new resilience concepts. Mapping the
vessel-tracking design to `hot-partitions` was proposed and rejected in review: the design
partitions by vessel id, which hashes evenly, and its hot cells are in the spatial index, not
in a partition; it stays on the path as the application of partitioning by key, without
evidence for a path concept. Paths stay within the 20-step limit by removing steps that the new lessons
cover. Eight other repeats are left: those items appear in an independent stage of a lesson
on the path (quick check, recall, application, transfer), so a later attempt after a delay
is legitimate retrieval practice.

Two validation rules keep this true: a path step that a lesson of the same path practises
with support is an error; a concept step without mapped practice on its path is a warning.
`npm run content:validate` now reports neither.

### Discoverability

Checked against the existing pages rather than new features:

- **Concept to practice:** a concept page lists the lessons that teach it, its mapped items,
  the visualizers that teach it and Test Out. The five new concepts each have a lesson and at least two questions.
- **Incident to prerequisites:** incident and design pages show the concepts they exercise
  and "Assumes you know" from those concepts' prerequisites (`LabConnections`); the new
  concepts now appear there for the incidents mapped to them.
- **Visualizer to assessment:** every visualizer's three "Check yourself" questions are
  mapped in the registry to a concept the visualizer teaches (12 of 12). The thread
  interleaving visualizer now also teaches `synchronization` (critical sections), so it is
  offered from that concept's page.

### Assessment integrity

- An item appears in at most one step of a lesson; the validator does not check worked
  examples' `next`, and the reviewer removed two `next` references that repeated a practice
  item in the same lesson.
- Mappings were reviewed for the dimensions they claim; in P5.1.2 the reviewers removed two
  mappings as stretched, moved one to a better objective and corrected the dimensions of two.
- The path changes, the new mapping and the visualizer objective were reviewed by a separate
  model instance (not a person).

## P5.1.4: Usability inspection and accessibility

**Inspection.** An expert inspection of ten journeys (first visit, daily study, practice,
a lesson, search and Test Out, a path, an incident, a design scenario, the Code Lab, progress
and export), by one evaluator, a model, with Nielsen's heuristics and a cognitive walkthrough,
in Edge at 1280 × 800 and 390 × 844, with an empty profile and with the v4 fixture. It is not a
study with learners: there are no success rates or timings. Some journeys were walked only in
part; the report says which. Findings, evidence and severities are in
`docs/USABILITY_INSPECTION.md`: 21 findings, none of severity 3 or 4, nine of severity 2.

**Changes.** All nine severity 2 findings and two of severity 1 were changed, each as small as
possible (see the response table in the inspection report). Among them:

- **Dashboard and Today focus:** the plan card's main button now starts the next activity
  instead of opening the plan page, which kept the next step one click further away.
- **Navigation consistency:** an error inside a page no longer removes the navigation; a path
  page says where to start or continue; the sidebar shows that it continues below the fold.
- Two display errors: the session report's practice button counted unanswered questions as
  "missed", and the dashboard could list the same module as strongest and weakest.

**Accessibility.** One level A failure was found and fixed: every page had the same document
title (WCAG 2.4.2). Keyboard-only answering is now tested in the browser, and the automated
WCAG checks cover the new pages. See `docs/ACCESSIBILITY.md` for what was checked and what this
environment cannot check (screen readers, real zoom, high-contrast themes, touch devices).

**Backlog:** the ten cosmetic findings left (U2, U4, U7, U8, U9, U11, U12, U14, U19, U22), the
eight-field first visit to Today, and one wording pass over navigation labels and headings
(sentence case, one name per page).

## P5.1.5: Visualizer fidelity and feedback

**Inspection.** For the five priority visualizers, each engine's header (what is modelled and
what is simplified), every scenario, prediction and explanation, and the entry's claims,
version notes and references were read and compared with official documentation. Before this
package, the two Kafka visualizers and the process-memory visualizer had not been compared
with running systems (`docs/PART5_REPORT.md`).

**Real-system experiments** (`experiments/`, with versions, commands and captured output):

| Visualizer                 | Compared with                                | Result                                                                                                                                                                                                                                                                   |
| -------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `kafka-consumer-groups`    | Kafka 4.1.0, single-node KRaft in Docker     | Every scenario matched in outcome: range assignment for one to five members, an idle fifth member, a crashed member's partitions stalling until the session timeout, uncommitted work read again, a graceful leave handing over at once, lag as log end minus committed. |
| `kafka-delivery-semantics` | Kafka 4.1.0                                  | Every scenario matched: a lost acknowledgement duplicates without idempotence and not with it; commit-first loses a record after a crash; process-first repeats it; an idempotent consumer applies it once (application logic, not a Kafka feature).                     |
| `transactional-outbox`     | PostgreSQL 17.2, a file as the broker        | Atomic commit, republish after a relay crash, idempotent consumer and `SKIP LOCKED` matched. The dual-write scenarios need a broker and were not run.                                                                                                                    |
| `process-memory`           | Temurin JDK 17.0.15, G1, Serial and Parallel | Reachability, a static root as a leak and stack depth matched. Resident memory after a collection depends on the collector: Serial kept it, as the model does; Parallel shrank partly; G1, the default, returned most of it. The explanation now says so.                |
| `request-lifecycle`        | nginx 1.26.3, OpenSSL 3.3.7, curl 8.14.1     | One round trip for a TLS 1.3 handshake and two for TLS 1.2, and connection reuse, matched with 40 ms added delay. The TCP handshake, DNS and the pool arithmetic were not measured.                                                                                      |

The Kafka records now use `method: 'executed'`; the other three stay `docs`, because not every
scenario was reproduced. All remain `reviewed` by a second model; none is `verified`.

**Problems found and fixed.**

- `locks-deadlocks`: in the sandbox, the deadlock check always ran for the longest waiter. With
  three transactions, where the longest waiter only waited for a member of a cycle, it reported
  "no cycle" on every attempt and the learner could never resolve the deadlock. PostgreSQL runs
  each waiter's own check, so a member of the cycle finds it. The engine now does the same
  (new unit test; scenario keys unchanged).
- Kafka: the version notes now state the 4.1 client defaults exactly (classic protocol; the
  default assignor list resolves to eager range; `auto.offset.reset=latest`, so the replay
  from offset 0 assumes `earliest`), and that the lost-acknowledgement scenario needs
  idempotence turned off explicitly.
- Smaller factual corrections from the review below (the byte range, exact integers in
  floating point, collision handling in open addressing, which transaction a serialization
  failure hits).

**Educational feedback audit** (all 12 visualizers). The player shows one explanation per
prediction. Every explanation said why the keyed answer is right, but none said why the other
options are wrong. Each now also names the misconception behind the wrong options (for
example "a monitor is a read-write lock", "the database knows the application's rule").
All 35 predictions of the seven other visualizers were traced against their engines: keys and
timing were correct.

**Review.** A separate model reviewed every changed explanation, the experiments and the
engine fix. It found four errors (among them an explanation that contradicted itself about a
committed offset) and thirteen smaller issues; all were fixed before the commit.

**Not tested:** Kafka transactions and `read_committed` (not modelled), cooperative rebalancing,
static membership, a real outbox relay with a broker, JIT liveness and Linux RSS, DNS, HTTP/2
and packet loss. Timings are from one machine.

## P5.1.6: Persistence, offline and security regression

**Golden exports.** There is a golden export for every data version (v1 to v4, in
`tests/fixtures/exports/`). The existing tests import and migrate each one. New in
`tests/unit/goldenDerived.test.ts`: each version gives the same derived progress (catalogue,
history, reviews, mastery, summary, weaknesses, concept evidence) when replayed against the
start-up metadata as against the full content, which is the property P5.1.1 relies on, and
keeps every store (attempts, sessions, events, bookmarks and notes, designs with Studio
requirements and decision records, stories, settings) unchanged through an export and import
round trip.

**Offline and updates.** Reading the offline worker found one incoherence. A navigation
online stored the network's page over the installed one, and files fetched through the
worker were kept in the engine cache, whatever build they came from. After a new release,
the cached page could belong to the new build while the cache held the old build's files:
offline, that page would ask for files the cache did not hold, and the engine cache grew with
every release. Now the cached page is always the one installed with the worker, and only the
code engines' files go to the runtime cache. The worker is tested against an in-memory cache
and network (`tests/unit/serviceWorker.test.ts`): install, offline after a newer page was seen,
engine files, removal of old builds, and other origins. The offline test failed against the
previous worker. The browser test of offline use after one visit still passes.

**Failed updates and Save-Data.** A further test shows that a new build whose install fails
(one file cannot be downloaded) leaves the installed build's cache whole and serving. Under
Save-Data, start-up skipped the background content load but still registered the worker,
which downloaded the whole build (about 3.9 MiB compressed) regardless. Now nothing is
downloaded for offline use under Save-Data until the learner chooses "Store for offline use"
in Settings (`tests/integration/offlineSaveData.test.tsx`). Offline storage costs are in
`docs/PERFORMANCE.md`.

**Security.** `tests/e2e/security.spec.ts` checks the built page's Content Security Policy
directive by directive, that the browser refuses an injected inline script and a `fetch` to
another origin (with `securitypolicyviolation` events), and that none of the 25 navigation
pages, nor the newest content pages, requests another origin, and that links to other sites
open only when followed, in a new tab, without a referrer. The existing Code Lab tests were re-run
and pass: network and storage isolation with the service worker blocked and allowed
(`smoke.spec.ts`), and time limits, output caps and grading isolation (`engine.test.ts`,
`pythonHarness.test.ts`, `sqlEngine.test.ts`).

**Not tested:** a real update between two deployed builds in a browser (the worker logic is
tested in isolation), browsers other than Edge, storage eviction under quota pressure, and
headers GitHub Pages cannot send (`frame-ancestors`, reporting).

## P5.1.7: Release baseline and Part 6 readiness

- **Backlog.** `docs/BACKLOG.md` collects every deferred item (content enrichment, foundations
  gaps, the further visualizers, untested Kafka and network behaviour, assistive-technology
  testing, cosmetic usability findings, per-module content loading, other browsers) with its
  educational value, priority and dependencies, and separates what the constraints exclude
  (projects, tracks, cloud environments, Java in the browser, external AI grading, backend
  services). Nothing in it is a release requirement.
- **Part 6 readiness.** `docs/PART6_READINESS.md`, drafted by one model and checked against the
  code by another, which corrected three statements. Writing it found three stale statements in
  `docs/PART5_CONTRACT.md`: two were corrected (data version, visualizer route); the third, that
  design and incident attempts store a constant confidence, is recorded as a Part 6 decision,
  because changing it would alter replayed scores.
- **Report.** `docs/PART5_1_REPORT.md`, with before-and-after measurements under the same
  conditions, including a re-measurement of the release build (`docs/perf/release-local.json`).
- **Documentation.** README (Part 5 features, which it did not describe; architecture; tests;
  offline), performance, accessibility, security, the implementation plan and this plan.
- **Release.** `v2.0.0`, the next major version after `v1.0.0`; `package.json` and Settings now
  say 2.0.0.
