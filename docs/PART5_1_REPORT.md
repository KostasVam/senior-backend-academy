# Part 5.1 report: performance, curriculum integration and release hardening

Part 5.1 closed Part 5 by making the Academy faster to start, filling the five concept gaps
the Part 5 journeys had, fixing usability and accessibility problems, comparing five
visualizers with running systems, and adding persistence, offline and security regression
tests. It added no new feature area. Decisions and details are in `docs/PART5_1_PLAN.md`, one
section per work package; this report summarises them.

All reviews in this part were done by models. Nothing here was reviewed or tested by a person,
and no claim is made that the Academy improves learning.

## Work packages and commits

Baseline: `e518fa5` (the last Part 5 commit).

| Package | Delivered                                                                                  | Commits              |
| ------- | ------------------------------------------------------------------------------------------ | -------------------- |
| P5.1.1  | Start-up from generated metadata, full content in the background; measurement script       | `847252b`, `95c57ed` |
| P5.1.2  | Five registry concepts, three lessons, two questions, 37 assessment mappings               | `d1b9c95`            |
| P5.1.3  | Journeys use the new concepts; every path concept has practice; two new validator rules    | `c91d4f4`            |
| P5.1.4  | Usability inspection (21 findings), eleven fixes, page titles, keyboard and axe tests      | `27ec5c9`            |
| P5.1.5  | Real-system experiments for five visualizers, one engine fix, feedback audit of all twelve | `ae786cc`            |
| P5.1.6  | Golden-export, offline-worker and security regression tests; two offline fixes             | `2795d50`, `eff59f7` |
| P5.1.7  | Backlog, Part 6 readiness, this report, documentation, release `v2.0.0`                    | tagged `v2.0.0`      |

## Performance

Method, conditions and raw samples: `docs/PERFORMANCE.md` and `docs/perf/`. Same machine,
same browser (Edge 158), local production build served with gzip, median of five runs.

| Measure                                        | Before (`e518fa5`) | After P5.1.1 | At release |
| ---------------------------------------------- | ------------------ | ------------ | ---------- |
| JS transferred before the dashboard is usable  | 3,253 KiB          | 548 KiB      | 559 KiB    |
| Requests before usable                         | 251                | 95           | 95         |
| Dashboard usable, cold, desktop, empty storage | 842 ms             | 649 ms       | 635 ms     |
| Dashboard usable, cold, desktop, with history  | 930 ms             | 697 ms       | 726 ms     |
| Dashboard usable, slow mobile                  | 20,630 ms          | 6,216 ms     | 6,237 ms   |
| Script time before usable, slow mobile         | 1,512 ms           | 1,038 ms     | 1,063 ms   |
| Opening a question after start-up, slow mobile | 635 ms             | 13,442 ms    | 13,523 ms  |

"Slow mobile" is a 390-pixel viewport with 4× CPU slowdown, 1.6 Mbit/s and 150 ms latency.
The release column was measured on 2026-12-08 (`docs/perf/release-local.json`, three of the six
scenarios). The deployed site showed the same pattern after P5.1.1 (heading shown under slow
mobile conditions: 19.3 s before, 5.2 s after; `docs/PERFORMANCE.md`).

- **Measured improvements.** 83% less compressed JavaScript and 62% fewer requests before the
  dashboard is usable; under slow mobile conditions the dashboard is usable about 3.3 times
  sooner, with 30% less script time and less blocking time. On the desktop, 17–27% sooner.
  The release build keeps these figures; the content and code added since P5.1.1 cost about
  11 KiB.
- **Expected but not measured.** Learners on real phones and real mobile networks should see a
  similar relative gain; only emulated throttling was measured.
- **Unverified assumptions.** That GitHub Pages compresses the precached files as the local
  server does (only start-up transfer was measured on the deployed site); that the emulated
  conditions resemble real devices.
- **Remaining trade-offs.** On a slow connection, an item opened in the first seconds after
  start-up waits for the background content load (about 13.5 s after the dashboard, where it
  was 0.6 s before, but after a 20.6 s start-up). The metadata kept beside the full content
  costs about 2 MiB of memory during study. Opening a question page directly is as fast as
  before, not faster.

**Content loading changes.** Start-up loads the application shell and compact metadata for
every item (generated at build time from the content itself; no second catalogue), plus the
small content kinds whole. Progress is replayed against the metadata, and a test confirms it
gives the same results as the full content for every golden export. The full content loads in
idle time, then the service worker stores the build for offline use; under Save-Data, neither
happens until the learner asks.

## Curriculum

- **Missing concepts addressed:** `circuit-breakers`, `cascading-failure`, `synchronization`,
  `executors-thread-pools`, `hot-partitions`, each with objectives, prerequisites, assessments
  and a review record.
- **New educational content:** three lessons (`resilience-circuit-breakers-and-cascading-failure`,
  `concurrency-synchronization-and-thread-pools`, `distributed-hot-partitions`), two questions
  (`kafka-consumers-008`, `distsys-resilience-014`) and handbook entries.
- **Existing resources reused:** 35 of the 37 assessment mappings point to existing questions
  and incidents; the lessons practise existing items; a visualizer check was mapped to
  `synchronization`.
- **Updated journeys:** eight knowledge paths now name the new concepts instead of the nearest
  substitute, and every concept step on a path has mapped practice on that path. Two validator
  rules keep it so: an error when a path's practice step is one a lesson on the path practises
  with support, and a warning when a concept step has no practice on the path.
- **Discoverability** was checked through the existing concept pages ("Learn and practise"),
  lab connections and visualizer check questions; no new navigation was needed.

## Usability and accessibility

An expert inspection of ten journeys by one model, with Nielsen's heuristics and a cognitive
walkthrough, found 21 issues, none of severity 3 or 4 (`docs/USABILITY_INSPECTION.md`). It was
not a study with learners. The nine of severity 2 and two more were fixed, among them: the
dashboard's plan card now starts the next activity; ending a session with unanswered
questions asks first; a page whose code cannot load keeps the navigation and explains offline
or a new version; path pages say where to start or continue; the import choice comes into
view; design stages without input are not counted as written.

**Accessibility verification.** One WCAG level A failure was found and fixed: every page had
the same document title (2.4.2). Automated: page titles on five pages, answering a question
by keyboard alone, axe-core on the new pages in both themes (no violations), reflow at 320
pixels and forced colours (emulated) from Part 5. **Not available:** a screen reader, real
browser zoom, real Windows high-contrast themes, touch devices. axe-core results are not a
manual verification (`docs/ACCESSIBILITY.md`).

## Visualizers

Experiments are in `experiments/`, with versions, commands and output.

| Visualizer                 | Compared with                                    | Result                                                                        |
| -------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------- |
| `kafka-consumer-groups`    | Kafka 4.1.0 (Docker, single-node KRaft)          | Every scenario matched in outcome                                             |
| `kafka-delivery-semantics` | Kafka 4.1.0                                      | Every scenario matched                                                        |
| `transactional-outbox`     | PostgreSQL 17.2; a file standing in for a broker | Atomicity, republish after a relay crash and idempotent consumer matched      |
| `process-memory`           | JDK 17.0.15 with G1, Serial and Parallel         | Reachability, leak and stack depth matched; resident memory depends on the GC |
| `request-lifecycle`        | nginx 1.26.3, OpenSSL 3.3.7, curl 8.14.1         | TLS 1.3 one round trip, TLS 1.2 two, connection reuse matched                 |

**Simulation limitations.** A match is one run of one version on one machine; the simulations
are simplified models and are not described as reproducing these systems. Not compared:
Kafka transactions (not modelled) and cooperative rebalancing; the outbox's dual-write
scenarios; Linux RSS and JIT liveness; the TCP handshake, DNS and pool timings (taken from
RFCs and arithmetic). The other seven visualizers keep their Part 5 verification
(`docs/PART5_REPORT.md`).

**Fixed:** the locks sandbox's deadlock check ran only for the longest waiter, so a
three-transaction deadlock could never be resolved; it now runs for the longest waiter in a
cycle, as PostgreSQL's per-waiter check does. Kafka version notes now state the 4.1 client
defaults. Every prediction explanation in the twelve visualizers now names the misconception
behind the wrong options; a separate model review found four errors and thirteen smaller
issues in the new text, all fixed.

## Persistence, offline and security

- **Persistence.** Golden exports for data versions 1 to 4 import, migrate and give the same
  derived progress from the start-up metadata as from the full content; every store survives
  an export and import round trip unchanged. No derived progress is persisted; raw history is
  unchanged.
- **Offline.** The service worker stored a newer page over the installed one and cached files
  of newer builds; offline, a cached page could then ask for files the cache did not hold. It
  now serves one complete build offline and keeps only the code engines in its runtime cache.
  Tested against an in-memory cache: install, offline after a newer page, engine files,
  removal of old builds, a failed update leaving the installation working, other origins. The
  browser test of offline use after one visit passes. Precaching costs about 3.9 MiB
  compressed, after start-up.
- **Security.** Browser tests check the built page's Content Security Policy directive by
  directive, that the browser refuses an injected inline script and a request to another
  origin, that no navigation page requests another origin, and that links to other sites open
  only when followed. The Code Lab isolation tests (with the service worker blocked and
  allowed), time limits, output caps and grading isolation pass unchanged.

## Test results at release

| Command                                 | Result                                                                                |
| --------------------------------------- | ------------------------------------------------------------------------------------- |
| `npm run check`                         | Typecheck and lint clean; 1,360 tests in 64 files pass; content valid; build succeeds |
| `npm run content:exercises`             | 16 SQL and 13 Python exercises, 0 failures                                            |
| `npm run content:snippets -- --no-skip` | 83 passed, 0 failed, 0 skipped                                                        |
| `npm run content:validate`              | 0 errors, 0 warnings                                                                  |
| `npm run content:report -- --check`     | Reports up to date                                                                    |
| `npx playwright test`                   | 57 passed                                                                             |

Nothing was skipped. CI and deployment succeeded for every Part 5.1 commit, and the deployed
site was checked after each package (titles, new pages, no console errors).

## Content review status

| Content            | Total | Draft | Reviewed | Verified |
| ------------------ | ----- | ----- | -------- | -------- |
| Questions          | 795   | 1     | 784      | 10       |
| Design scenarios   | 16    | 0     | 15       | 1        |
| Incidents          | 10    | 0     | 9        | 1        |
| Code Lab exercises | 29    | 0     | 29       | 0        |
| Registry concepts  | 174   | 3     | 171      | 0        |
| Lessons            | 43    | 1     | 41       | 1        |
| Knowledge paths    | 10    | 0     | 10       | 0        |
| Comparisons        | 14    | 0     | 14       | 0        |
| Visualizers        | 12    | 0     | 12       | 0        |
| Primers            | 77    | 2     | 75       | 0        |

`verified` means the key was confirmed by execution or against a source during authoring
(`docs/CONTENT_GUIDE.md`); it never means human review. All Part 5.1 content is `reviewed` by
a second model.

## Remaining limitations

- No human review of any content, and no study with learners.
- No screen reader, real zoom, high-contrast or touch testing.
- On a slow connection, an item opened in the first seconds waits for the content load.
- Twelve design scenarios and six incidents are not enriched; 15 foundation topics are not yet
  taught and assessed.
- A real update between two deployed builds and browsers other than Edge were not tested.

The organised backlog, with value, priority and dependencies, is in `docs/BACKLOG.md`.

## Release

`v2.0.0`, titled "Backend Engineering Academy — Interactive Engineering Labs". The only
earlier tag is `v1.0.0`; Parts 4 to 5.1 added the concept model, lessons, the four Part 5 labs
and two data versions, so a new major version follows the existing tag. `package.json` and the
version shown in Settings were 0.1.0 and are now 2.0.0. The repository's name, licences and
hosting are unchanged.

## Part 6 readiness

`docs/PART6_READINESS.md` describes how engineering projects could reuse the concept registry,
objectives, lessons, Test Out, the Code Lab, visualizers, the Studio, the Incident Lab,
rubrics, daily planning, paths, persistence and review provenance, and lists nine questions
that need an explicit Part 6 decision, first among them how evidence from work done outside
the browser can enter the existing attempt pipeline without becoming a second assessment
system. Nothing of Part 6 is implemented.
