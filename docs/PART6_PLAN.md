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
| P6.3    | Project catalogue, detail page, stages, progress recording, downloads                                     | not started |
| P6.4    | Pilot: LRU cache (Java 21), end to end                                                                    | not started |
| P6.5    | REST API (Java 21, Spring Boot, PostgreSQL, Flyway)                                                       | not started |
| P6.6    | Distributed rate limiter (Java 21, Redis)                                                                 | not started |
| P6.7    | Reliable event pipeline (Java 21, PostgreSQL, Kafka)                                                      | not started |
| P6.8    | Ferry reservation platform (Java 21, Spring Boot, PostgreSQL)                                             | not started |
| P6.9    | Satellite telemetry pipeline (Python, Kafka, PostgreSQL)                                                  | not started |
| P6.10   | Review workbench: decisions, performance, failures, self-review, interview, portfolio                     | not started |
| P6.11   | Ten specialization tracks and the Staff extension                                                         | not started |
| P6.12   | Daily plan project blocks, paths, Test Out, delayed review, summaries                                     | not started |
| P6.13   | Release verification                                                                                      | not started |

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

## Limitations recorded at the start

- No human reviewer and no assistive technology are available; reviews are by models.
- Reference implementations can be executed only with the toolchains listed above and in CI.
  Platforms other than the ones actually used will be described as expected, not tested.
