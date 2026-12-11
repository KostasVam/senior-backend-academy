# Part 6 report: engineering projects, implementation challenges and specializations

Part 6 adds engineering projects that the learner builds in their own environment, a review
workbench for the engineering records around them, ten specialization tracks with a Staff
engineering extension, and their integration with the daily plan and the concept pages.
Decisions are in `docs/PROJECTS_ARCHITECTURE.md`. Details are in `docs/PART6_PLAN.md`, one
section per work package. This report summarises them and the release verification (P6.13).

All content and code reviews in this part were done by models. Nothing was reviewed or tested
by a person, and nothing used a screen reader. No claim is made that the Academy improves
learning, that any project is production-ready, that a track qualifies anyone for anything, or
that a simulation is complete.

## Work packages and commits

Baseline: `v2.0.0`, commit `52567e4`.

| Package | Delivered                                                                                                 | Commits              |
| ------- | --------------------------------------------------------------------------------------------------------- | -------------------- |
| P6.0    | Audit, the nine readiness decisions, the confidence correction design, the plan                           | `8b36c0c`            |
| P6.1    | Project and stage schema, registry, `project` resource kind, events, workspace, data version 5            | `c0aa837`            |
| P6.2    | Deterministic archives, manifests, fingerprints, licensing, `content:projects`, CI job, offline exclusion | `e6cc29c`            |
| P6.3    | Catalogue, detail page, stages, progress recording, downloads                                             | `de89b46`            |
| P6.4    | Pilot: LRU cache (Java 21), end to end                                                                    | `de89b46`            |
| P6.5    | REST API (Java 21, Spring Boot, PostgreSQL, Flyway)                                                       | `cc4eea0`, `1a1b9f5` |
| P6.6    | Distributed rate limiter (Java 21, Redis)                                                                 | `80bf1ce`            |
| P6.7    | Reliable event pipeline (Java 21, PostgreSQL, Kafka)                                                      | `59fae37`            |
| P6.8    | Ferry reservation platform (Java 21, Spring Boot, PostgreSQL)                                             | `20e6ed5`            |
| P6.9    | Satellite telemetry pipeline (Python 3.11, Kafka, PostgreSQL)                                             | `ca17ae3`            |
| P6.10   | Review workbench and independent assessment lists                                                         | `6c3468c`            |
| P6.11   | Ten specialization tracks and the Staff engineering extension                                             | `df4607c`            |
| P6.12   | Project block in the daily plan, catalogue filters, progress summary, concept discovery                   | `2384d1e`            |
| P6.13   | Release verification, this report                                                                         | `6cb96da`            |

An unrelated test fix, `0129a3f`, made the keyboard-only question test deterministic.

## Architectural decisions

The nine decisions (`docs/PROJECTS_ARCHITECTURE.md`, Q1 to Q9):

1. **A `project` resource kind.** It can name a project or a stage. It never produces evidence.
2. **Events, not attempts.** Project work is recorded as ten `project-*` learning events.
   Knowledge is assessed only by attempts on questions, exercises, designs and incidents.
3. **Data version 5**, adding a `projects` store with one workspace per project.
4. **Templates.** Versioned and fingerprinted, with MIT code and CC BY-NC-SA Markdown.
5. **Mastery is unchanged.** Opening, reporting or finishing a project changes no score.
6. **Review provenance.** Every project and specialization carries a review record with a
   fingerprint.
7. **Status words.** The learner's report is never called verified, passed or certified.
8. **Offline and size.** Archives are not precached. Per-archive and total budgets apply.
9. **Daily plan.** An optional project block. Writing stays in the learner's repository.

**Confidence correction.** Design and incident attempts now record the confidence chosen
before the reveal (the specification's section 4). Before, they always recorded `uncertain`.
Existing attempts are unchanged.

## Data migration

**Data version 5.**
- Database structure version 3 adds a `projects` store.
- Migration 4 → 5 adds an empty workspace list and infers nothing.
- Golden export `tests/fixtures/exports/v5.json`. Exports of versions 1 to 5 import, migrate and
  replay to the same derived state (`goldenDerived`).
- Merge keeps the newer copy of a workspace as a whole. Deleting a project keeps its events.

**Optional fields, no new data version.**
- P6.10 added scope, details and metrics to observations, a kind to findings, and a portfolio
  list to the workspace.
- P6.12 added `project` to the plan settings.
- Older records parse unchanged.

## Learning evidence semantics

**What counts as evidence.** Only attempts are evidence. Opening a project, ticking tasks,
reporting a stage implemented, pasting a test report, recording experiments, a self-review or
finishing the project leave attempts and derived progress unchanged. Unit tests in
`tests/unit/projects.test.ts` check that. Each project lists at least six independent
assessment items, one for each kind: recall, mechanism, implementation, diagnosis, trade-off
and transfer. They are ordinary questions, Code Lab exercises, incidents and design scenarios,
so they go through the existing scoring, spaced repetition and delayed checks.

**How it is shown.**
- Specialization progress counts only core concepts with a correct independent answer. Project
  steps are labelled "Built in your environment, not evidence".
- The project overview separates three things: the Academy's reference (tested in CI), the
  learner's implementation (reported), and the learner's knowledge (assessed away from the
  code).

## Project catalogue and the six projects

`/projects` filters by level, language, technology, domain, estimated effort, concept
practised, prerequisites and the learner's own projects. Each card shows the prerequisites
with their evidence, the reported stage count and the number of assessment items. Each project
page has these sections:
- overview, setup and downloads, and stages with tasks, hints and dependencies
- acceptance, test runs and records, review and interview, and independent assessment.

| Project             | Level | Stack                                                      | Acceptance tests | Incorrect implementations rejected | Archives (starter / reference, zip) |
| ------------------- | ----- | ---------------------------------------------------------- | ---------------- | ---------------------------------- | ----------------------------------- |
| LRU cache           | 1     | Java 21, JUnit                                             | 17               | 6                                  | 11.5 / 12.0 KiB                     |
| REST API            | 2     | Java 21, Spring Boot 4.2, PostgreSQL 17.6, Flyway          | 33               | 9                                  | 18.4 / 29.4 KiB                     |
| Rate limiter        | 2     | Java 21, Jedis 8.1, Redis 8.2.3                            | 24               | 9                                  | 24.7 / 26.0 KiB                     |
| Event pipeline      | 3     | Java 21, PostgreSQL 17.6, Kafka 4.4 (KRaft)                | 23               | 10                                 | 31.4 / 32.8 KiB                     |
| Ferry reservation   | 3     | Java 21, Spring Boot 4.2, PostgreSQL 17.6                  | 27               | 8                                  | 35.6 / 35.6 KiB                     |
| Satellite telemetry | 3     | Python 3.11, Kafka 4.4 (KRaft), PostgreSQL 17.6, pytest    | 28               | 9                                  | 29.1 / 30.3 KiB                     |

**Versions.**
- Every starter and reference template is version 1.0.0, with its specification at revision 1.
- Fingerprints and archive checksums are in `projects/<id>/verification.json` and in the
  generated manifests.
- The archives total about 317 KiB compressed, within the 10 MiB budget, and are not
  precached.

**Actual toolchains.**
- Local: Windows 11, Temurin JDK 21.0.5, Maven 3.9.10, Python 3.11.2, Node 24.14.0, and Docker
  29.8.2 running Testcontainers 2.0.5 (Java) or 4.15.0 (Python).
- CI: GitHub-hosted Ubuntu, which re-executes every artifact whenever a project or the tooling
  changes.
- Other platforms are described as expected, not tested.

**Compilation and execution results.** These come from the records, checked against the files
by `npm run content:projects`.
- Every starter compiles and its acceptance suite fails as designed. The telemetry starter
  passes 3 of 28 tests for parts it already provides.
- Every reference passes all of its acceptance tests.
- Every incorrect implementation compiles and is rejected by the tests its `MISTAKE.md` names.
  Examples: a `LinkedHashMap` shortcut, a fixed window instead of a token bucket, a dual write
  instead of an outbox, a missing row lock, arrival time used as event time.
- The local records were produced on 2026-12-08 (Java projects) and 2026-12-10 (telemetry).
- CI run 48751471987 (commit `6c3468c`, 2026-12-11) rebuilt and re-ran every starter,
  reference and incorrect implementation on Ubuntu, and passed.

**Experiments.**
- **Failure experiments.**
  - Removing the cache lock under the stress tests.
  - Stopping PostgreSQL, Redis, Kafka or the telemetry database while work continues.
  - Killing the application under load or during confirmations.
  - Sending the event inside the transaction.
  - Splitting the rate limiter's decision into read, decide and write.
- **Performance and capacity experiments.**
  - Time per operation from 1,000 to 1,000,000 cache entries.
  - Counting the queries of one page.
  - Two instances sharing one limit.
  - Fifty travellers for ten seats.
  - Slow processing with more consumers and a constant key.
- All were run once by the author on one machine and are quoted in the specifications as one
  run, not as benchmarks. Running them found defects that were fixed (`docs/PART6_PLAN.md`,
  P6.6 to P6.9).

## Review workbench (P6.10)

- **Experiments.** Performance experiments have 13 structured fields, three measurement scopes
  (microbenchmark, load test, production) and predicted against measured metrics. Failure
  experiments state the failure introduced and how it was bounded.
- **Decisions and review.** ADR template and decision downloads as Markdown. Findings are
  marked as strengths, concerns or improvements. A rubric of 14 dimensions without levels.
- **Defence and portfolio.** Nine defence prompts, and a review request that the learner copies
  into a tool of their choice. A 14-item portfolio checklist.
- **Nothing leaves the browser.** No request is sent anywhere. Secrets in pasted text are
  warned about, and notes are rendered as text.

## Specializations (P6.11)

**Ten tracks and one extension.**
- Computer science and backend foundations; Java backend; Python backend; database engineering;
  distributed systems and messaging; software architecture; production engineering; financial
  systems; maritime software; space and telemetry.
- The Staff engineering extension.

**How a track is built.**
- Each track orders existing concepts, lessons, visualizers, comparisons, labs, incidents,
  exercises and project stages. It also names question-bank subtopics where the registry has
  no concept.
- Each track states its boundaries, for example "not flight software", "not accounting or
  regulatory training" or "not a maritime qualification", and names a learning goal for the
  daily plan.
- No question bank or concept registry was duplicated.

**What the validator enforces.**
- References resolve, and every core concept has mapped questions.
- A track names projects and a capstone.
- Core concepts are inside the goal's scope.
- A project stage comes after the stages it depends on.

**Goals.** Four goals were added and six widened, each by its track's core concepts, with
nothing removed.

**Pages.**
- `/specializations` and `/specializations/<id>` show progress from evidence only.
- Test Out is offered for the foundations and for each stage.
- "Use as my learning goal" changes only the plan's goal.

## Learning integration (P6.12)

- **Project block in the daily plan.** Optional, 15 to 90 minutes or custom. It names one next
  step: a missing prerequisite, start, continue the current stage, record tests, self-review,
  or prepare an explanation. Repair and due reviews come first, and so does rehearsal close to
  an interview. The plan says when the block does not fit. Deferring uses the existing
  "Tomorrow" event.
- **Progress summary** on the project page: concept gaps, assessment items attempted, a
  suggested next step, and a statement that none of it is evidence of competence.
- **Discovery.** Concept pages list the projects and specializations that practise them.
  Knowledge paths accept project steps.

## Existing resources reused and new content

**Reused.**
- The concept registry (175 concepts), 43 lessons, 795 questions, 29 Code Lab exercises,
  16 design scenarios, 10 incidents and 12 visualizers.
- The calculators, Test Out, spaced repetition, the daily planner, the review provenance
  workflow and the export pipeline.

**New.**
- Six projects, each with a specification, starter, reference, incorrect implementations and
  a verification record.
- One registry concept, used by the rate limiter.
- Eleven specializations and four goals.
- No new questions. The independent assessment lists use existing items.

## Review provenance

| Content          | Total | Draft | Reviewed | Verified |
| ---------------- | ----- | ----- | -------- | -------- |
| Questions        | 795   | 1     | 784      | 10       |
| Design scenarios | 16    | 0     | 15       | 1        |
| Incidents        | 10    | 0     | 9        | 1        |
| Code Lab         | 29    | 0     | 29       | 0        |
| Concepts         | 175   | 3     | 172      | 0        |
| Lessons          | 43    | 1     | 41       | 1        |
| Paths            | 10    | 0     | 10       | 0        |
| Comparisons      | 14    | 0     | 14       | 0        |
| Visualizers      | 12    | 0     | 12       | 0        |
| Primers          | 77    | 2     | 75       | 0        |
| Projects         | 6     | 0     | 6        | 0        |
| Specializations  | 11    | 0     | 11       | 0        |

`reviewed` means a second model checked the item. `verified` means the answer key was
confirmed by execution or against a source. Neither means human review.
- **Projects.** The second-model reviews were followed by fixes and by re-running the artifacts
  (`docs/PART6_PLAN.md`).
- **Specializations.** Two model reviewers checked every reference and claim, and a third model
  applied their findings. The result was checked by the validator, not re-reviewed.

## Startup performance

Method and conditions: `docs/PERFORMANCE.md`. Same machine and browser as for `v2.0.0` (Edge 158),
local production build served with gzip, median of five runs. Raw samples are in
`docs/perf/part6-local.json` and the table in `docs/perf/part6-local.md`. The `v2.0.0` column is
`docs/perf/release-local.json`. The measurement script now also opens the project catalogue
and a project page after the dashboard.

| Measure                                        | `v2.0.0`  | Part 6    |
| ---------------------------------------------- | --------- | --------- |
| JS transferred before the dashboard is usable  | 559 KiB   | 579 KiB   |
| Requests before usable                         | 95        | 98        |
| Dashboard usable, cold, desktop, empty storage | 635 ms    | 614 ms    |
| Dashboard usable, cold, desktop, with history  | 726 ms    | 656 ms    |
| Dashboard usable, slow mobile                  | 6,237 ms  | 6,425 ms  |
| Script time before usable, slow mobile         | 1,063 ms  | 1,011 ms  |
| Opening a question after start-up, slow mobile | 13,523 ms | 14,362 ms |
| Opening the project catalogue, desktop / slow  | –         | 30 / 322 ms |
| Opening a project page, desktop / slow         | –         | 29 / 531 ms |
| Service worker precache (gzip)                 | 3.9 MiB   | 4.09 MiB  |
| Project archives (not precached)               | –         | 317 KiB   |

**Startup.** Part 6 adds 20 KiB of compressed JavaScript before the dashboard, within its
50 KiB budget. That is project metadata, the specialization route entries and the new
navigation. Project specifications, specializations, archives and the review workbench load
on demand.

**Timings.** Desktop timings are within run-to-run variation. Under slow mobile conditions
the dashboard is about 3% later.

**The delayed first question.** On a slow connection, a question opened in the first seconds
waits for the background content load. That trade-off is unchanged since Part 5.1, and it is
about 6% longer now (14.4 s instead of 13.5 s after the dashboard) because the full content is
larger: project and specialization content loads with it. The Part 5.1 loading design was
not reopened. The regression is small and stays within the documented trade-off.

**Deployed site.** Measured after `2384d1e`, three runs (`docs/perf/part6-deployed.json`).
- 587 KiB of JavaScript and 98 requests before usable.
- Dashboard usable at 671 ms on desktop and 5,482 ms under slow mobile conditions.
- Project catalogue opened in 50 ms on desktop and 291 ms under slow mobile conditions.
- A project page opened in 43 ms on desktop and 557 ms under slow mobile conditions.

## Security and privacy verification

These are preserved and covered by Playwright tests against the production build:
- **Same-origin only.** The strict Content Security Policy, and no request to another origin
  from any navigation page or any Part 6 page (project views, specializations, the plan).
- **Links.** External links open only when followed, in a new tab, without a referrer.
- **Code Lab.** Isolation, worker restrictions, and time and output limits, unchanged.

**What the Academy never does.**
- It never fetches a repository, reads local files or asks for credentials. The repository
  URL is stored as text and opened only when followed.
- It renders notes and pasted reports as text, never as HTML.
- It warns about secrets in pasted text.
- It does not transmit the review request: the learner copies it themselves.

**Archive checks** (`tests/node/archive.test.ts` and `npm run content:projects`). Archives are
checked for unintended files, secrets, absolute paths, e-mail addresses outside example
domains, binaries, path traversal and repeated entries.

## Offline behaviour

The service worker precaches 406 files: 12.0 MiB uncompressed, 4.09 MiB with gzip, computed
from `dist/sw.js`. At `v2.0.0` it was 377 files, 11.5 MiB and 3.9 MiB. Part 6 code and content
chunks account for about 0.5 MiB of that, or 0.17 MiB compressed. Project archives and
manifests are excluded, so a download made offline fails visibly instead of saving the app
page. A Playwright test opens two Part 6 pages offline after one visit: a project stage and a
specialization.

## Accessibility verification

**Automated checks.**
- **axe scan.** WCAG A and AA, light and dark themes, on the Academy pages. The scan now also
  covers every project view, the assessment view and three specialization pages.
- **Reflow.** No horizontal scrolling at 320 CSS pixels on project, specialization and plan
  pages.
- **Keyboard.** A question can be answered with the keyboard alone. Visualizer controls were
  checked under forced colours and reduced motion.
- **Status.** Project status is shown as text and badges with words, never by colour alone.

**Not done.** No screen reader, touch device, real browser zoom or high-contrast theme was
used, and no person verified accessibility.

## Test results at release

| Command                                 | Result                                                                                        |
| --------------------------------------- | --------------------------------------------------------------------------------------------- |
| `npm run check`                         | Typecheck and lint clean; 1,451 tests in 71 files pass; content valid; build succeeds         |
| `npm run content:exercises`             | 16 SQL and 13 Python exercises, 0 failures                                                    |
| `npm run content:snippets -- --no-skip` | 83 passed, 0 failed, 0 skipped                                                                |
| `npm run content:validate`              | 0 errors, 0 warnings                                                                          |
| `npm run content:report -- --check`     | Reports up to date                                                                            |
| `npm run content:projects`              | 6 projects, 316.7 KiB of archives, 0 problems; every record matches its files                 |
| Reference suites (CI `projects` job)    | All starters, references and incorrect implementations re-executed on Ubuntu for `6c3468c`; skipped by design for `2384d1e`, which changed no project files |
| `npx playwright test`                   | 75 passed, after one fix (below)                                                              |
| `npm run perf:startup`                  | Local, all seven scenarios; deployed, two scenarios                                           |

**Failure found and fixed.** The new reflow check found that the specialization page
overflowed at 320 CSS pixels, because a button label naming the goal did not wrap. The labels
are shorter now and the goal is named in the text beside them.

**Not re-run locally.** The full local Docker re-execution (`content:projects -- --run`) was
not repeated in P6.13. The CI job re-executed every artifact on Ubuntu for `6c3468c`, the last
push that changed project content. Since then no project file or artifact tool has changed.
The local records date from 2026-12-08 and
2026-12-10, and their fingerprints still match the files.

Nothing else was skipped.

Unit tests added in Part 6 cover the following.
- **Project content.** Schema and stable ids, stage dependencies and cycles, resource
  references, acceptance criterion coverage, assessment lists, manifests, fingerprints,
  archive safety and licensing classification.
- **Persistence.** Migration 4 → 5 and golden exports, workspace save, restore and merge,
  notes, ADRs, test reports and events.
- **Learning integration.** Opening, reporting and finishing a project and pasting a test
  report leave attempts and derived progress unchanged. The daily-plan project block. Track
  validation and progress from evidence only.

Playwright tests added in Part 6 cover the following.
- **Projects.** Catalogue and filters, stage navigation, starter download, reference reveal,
  progress recording and resume, and the review workbench.
- **Learning integration.** Specializations with Test Out, the plan block, and offline and
  same-origin checks of project and specialization pages.
- **Accessibility.** Reflow and axe scans.

## CI, deployment and live verification

| Commit    | Package | CI (check, projects) | Deploy  |
| --------- | ------- | -------------------- | ------- |
| `6c3468c` | P6.10   | success, success     | success |
| `2384d1e` | P6.11 and P6.12 (`df4607c` was pushed with it) | success; projects job ran, artifact step skipped (no project changes) | success |

Earlier packages were confirmed at the time (`docs/PART6_PLAN.md`). For `6c3468c` (run
48751471987), the `projects` job took 30 minutes and the `check` job 6.

**Live verification (2026-12-11, deployed `2384d1e`, Edge).** Each check was made on the live
site.
- These pages rendered their headings: `/specializations`, two specialization pages, the
  project catalogue, a project's assessment and review views, a concept page and the plan.
- The catalogue's language filter narrowed six projects to one.
- The concept page listed the projects that practise it.
- The plan offered the project block.
- There were no console errors and no request to another origin.

P6.13 itself (`6cb96da`): CI `check` and `projects` succeeded (the artifact step was skipped because no project files changed), and the deployment succeeded. On the live site, the specialization page no longer overflows at 320 CSS pixels.

## Known limitations

**Reviews and learning claims.**
- No human review of any content, code or project, and no study with learners. The
  specialization review findings were applied without a re-review.
- Track progress uses the questions mapped to each concept. Several topics are practised only
  through questions: Spring transactions, Hibernate and JVM tuning, asyncio, MVCC, replication
  details, DDD, hexagonal architecture, tracing, timetabling and long-form writing. The tracks
  say so.
- Project experiments ran once on one Windows machine. Figures in the specifications are
  illustrations, not benchmarks.

**Platforms tested.**
- Reference implementations were executed on Windows 11 locally and on Ubuntu in CI. macOS
  and other Linux distributions are expected to work but were not tested.
- Only Edge and Chromium were used. The update path between two deployed builds was not
  tested.

**Project block in the daily plan.**
- The block follows the current workspace, so recording progress during the day can change
  which step it shows (its key, and so its status, stays the same).
- The question whether `foundations: include` should reserve a place in the plan (from P6.6)
  is still open.

**Accessibility.** As stated above.

## Remaining backlog

**Deferred by the specification (section 47).**
- HashMap, authentication, idempotency service, job orchestrator, ledger, vessel tracking and
  earth-observation projects.
- CDC outbox, more visualizers, full enrichment of designs and incidents.
- Cloud and Kubernetes challenges, multi-language versions, benchmark tooling.
- Repository grading, hosted Java execution, a browser IDE.

**Found in Part 6.**
- Lessons for the topics above that are practised only through questions.
- A long-form writing exercise for Staff communication.
- Dedicated tracing material.
- A re-review of the specialization fixes.

`docs/BACKLOG.md` holds the organised backlog.

## Release

Release: `v3.0.0`, titled "Backend Engineering Academy — Engineering Projects
and Specializations".

**Why a major version.** The only earlier tags are `v1.0.0` and `v2.0.0`, and the policy so far
has been a new major version for each part that changes the data version or adds a feature
area. Part 6 does both (data version 5, and projects with specializations), so a major version
follows. `v2.0.0` is not changed or overwritten.

**Done.** With the maintainer's confirmation:
- `package.json` and the version shown in Settings are now 3.0.0.
- `v3.0.0` is tagged on `4620e81`, after CI run 48767090721 (check, projects and deploy)
  succeeded for that commit.
- The release is https://github.com/KostasVam/senior-backend-academy/releases/tag/v3.0.0.

**Closing documentation, after the tag.** These changes touch documentation only.
- `docs/BACKLOG.md` and `README.md` were reconciled with Part 6.
- `docs/ROADMAP.md` records the proposed next phases.
- The tag was not moved: the application code and content at `v3.0.0` are those of the
  release, and moving a published tag would rewrite it.

**Checks at the close.**
- The project files have not changed since `6c3468c`, whose CI run (48751471987) rebuilt and
  re-ran every artifact on Ubuntu. `npm run content:projects` confirms that every
  verification record still matches its files.
- Golden exports of data versions 1 to 5 import, migrate and replay to the same derived state.
- The Playwright import tests pass.

## Continuation point

Part 6 is closed, with `v3.0.0` as the stable baseline. The open items are those under Known
limitations and Remaining backlog. Proposed next phases are in `docs/ROADMAP.md`; none of them
is authorised.
