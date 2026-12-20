# Part 9B: performance, scalability, reliability and learning infrastructure

## Context

**Starting point.** `main` = `0f2887f`: `v3.9.0`, DATA_VERSION 6, coach schema v1 and guide v5 in production. The worktree `C:\Users\vamva\Projects\sba-wt` sits on the merged `part9a-release` branch with a clean tree. There is no AGENTS.md.

**Why Part 9B.** Parts 9C to 9E will multiply the curriculum. Today the app cannot carry that growth. Part 9B prepares the engine, content loading, scheduling, Coach contract and CI for it. It does so without changing what Part 9A concluded about learners, and without production changes.

**What the read-only exploration confirmed (file:line).**

- **Content loading is all-or-nothing.**
  - `loadRawContent()` loads every content file (`src/content/repository.ts:113-134,244`; `store.ts:157-177`).
  - Every `full()` route, including `question/:id` and `session/:id` (`router.tsx:68,91-133`), triggers it, and so does background prefetch (`background.ts:25`).
  - Cold question load: 251 requests, about 12 MB of JS.
  - Startup ships `virtual:content-meta` with metadata for every item (565 KB; `vite.config.ts:232-262`) and indexes all of it (`repository.ts:209-236`).
  - There is no version check between metadata and body chunks. `chunkError.ts` only matches error text.
- **Search.** It rebuilds a flat array per render memo and scans it linearly (`search.ts:195,531`). The search page forces the full load.
- **Derivation.**
  - `derive()` classifies the whole history three times (`selectors.ts:40,187`, `evidence.ts:130`), and `replayReviews` a fourth.
  - `planForDay` (`daily.ts:668`) runs a full `derive` of the pre-day history. It is re-run after every attempt, separately in `PlanPage` and `useTodayProgress`.
  - The Coach context runs `derive` twice and `conceptState` for every concept three times.
  - `conceptState` and `conceptActions` filter all lessons, events and attempts per concept, so every "all concepts" view costs O(C×(A+E+L)) (`states.ts:367`, `next.ts:85-90,226`).
  - `TestOutReport` is not memoised.
  - `useConceptContext` reads raw attempts and a fresh `now` (`useConceptActions.ts:43-53`).
  - Part 9A measured `derive` at 535–638 ms for 100k attempts.
- **AI-033.** Reviews are one block of `min(due, 30)` items × 1.5 min (`daily.ts:362-375`), so any day of 45 minutes or less holds only reviews.
  - Acceptance K is asserted in `studyPlanPlanner.test.ts:427-451` and `integrity/findings.test.ts:357-376`.
  - There is no review-only or new-focus mode.
- **AI-025.** `ROLE_MAX_LEVEL` is 4 for senior, lead and staff (`goal.ts:32`). It is the only role input (`daily.ts:349`).
  - Available signals: objective level and relevance, modules (leadership, architecture-ddd, system-design), assessment dimensions (communication, transfer), rubric `must|senior|staff` levels, incident leadership rehearsal, and specialization stages.
- **AI-047.** `ConceptActionTarget` has no exercise kind (`next.ts:44-49,167-190`). `daily.ts:454` drops non-practice `objectives-open` actions.
  - The diagnostic follow-up is an ordinary practice session with hints and never updates the diagnostic (`create.ts:70-92`, `ReportPage.tsx:73`).
  - Familiar-only retention is detectable from `ConceptStateResult.retention` (`states.ts:222,246`). What refreshed the review clock is not recorded.
- **Coach.**
  - The schema is strict zod with `schemaVersion: literal(1)` (`coach/schema.ts:12,123-300`).
  - The SQL `push_coach_context` hard-codes version 1 and a top-level key allowlist (`20261213000000_coach_sharing.sql:139-147`).
  - The MCP reads only v1 and otherwise answers `unsupported-schema-version` (`private.ts:302-318`).
  - There is a 256 KiB limit on each layer. There is no version negotiation.
  - `invalid_payload` is not retried (`share.ts:134`).
- **Persistence and sync.**
  - Attempts are put one at a time. Import, migration and any sync that changes local data rewrite every store (`idb.ts:295-304`, `engine.ts:220`).
  - With sync off, tabs never tell each other about an import or reset; the BroadcastChannel exists only while the scheduler runs.
  - The cloud snapshot cap is 5 MiB.
- **CI.**
  - The `infra` job has no Maven cache. Its Docker BuildKit `.m2` cache is per runner, and there is no retry.
  - `projects.ts` already exits explicitly. Its hang is probably native threads from Vite or Rolldown; a stopgap is in `ci.yml:277-300`.
  - `probe_pod` raises with `last=None` and deletes the pod (`labkit/k8s.py:106,138-156`).
  - Lab 2 compares `docker image inspect .Size` with a hard-coded 141.2 MB (`test_lab02_containers.py:199-214`).
  - The Playwright `open()` helpers assert an h1 with the default 5 s and no app-ready condition. The `e2e` step rebuilds although the job already built.

## Approach

### Principles

- **Measure first.** No optimisation lands without a before/after number on the same seed and profile.
- **One derivation, one classification.** Indexes and caches are derived from `derive()` output and keyed on their inputs, never stored and never a second truth.
- **No persisted-shape change.** DATA_VERSION stays 6. Before adding any field to a synced record, verify whether `SnapshotSchema` is strict. If an older 3.9.0 client would reject it, keep the value local (kv, per device) or out of the snapshot.
- **Coach v2 is additive.** Readers accept v1 and v2. The client falls back to v1 while the server does not accept v2. Nothing is deployed.
- **No new dependencies unless necessary.** The bench harness is our own small loop.

### Delivery

Four PRs, each leaving `main` coherent. Commits carry no attribution.

| PR | Branch | Contains |
| --- | --- | --- |
| A | `part9b` | Plan, progress, audit, benchmarks, budgets, learning-engine performance, selective loading, persistence fixes, diagnostics |
| B | `part9b-planning` (stacked on A) | AI-033 scheduler, AI-025 roles, AI-047 and diagnostic reassessment, AI-049 transparency |
| C | `part9b-coach-v2` (stacked on B) | Schema v2, migration, function, guide v6, runbook |
| D | `part9b-ci` (from `main`, independent) | Maven, `projects.ts` exit diagnostics, `probe_pod`, lab 2 image size, Playwright readiness, preflight |

The final report and the README, ROADMAP and BACKLOG updates go on the last PR of the stack (C).

### P9B.0–1 Baseline and audit

- **Plan and progress.** `docs/PART9B_PLAN.md` and `docs/PART9B_PROGRESS.md`, with a checkpoint log updated after every phase.
- **`docs/PERFORMANCE_AUDIT.md`:**
  - a Mermaid data-flow diagram of where authoritative data lives (IndexedDB stores, cloud snapshot, content sources) and where derived data is computed (`derive`, `planForDay`, hooks, the coach builder);
  - findings PERF-001… with location, severity, trigger, behaviour, evidence, impact, fix, verification and status;
  - each finding marked confirmed, suspected or rejected; a finding is "measured" only once the bench shows it.

### P9B.2 Benchmark framework (`bench/`, run with `node`, no new dependency)

- **`bench/synthetic/curriculum.ts`.**
  - A seeded generator for the MEDIUM, LARGE and STRESS profiles.
  - It produces concepts with objectives (levels, relevance), a prerequisite DAG, lessons, questions of every interaction type with realistic bodies (prompt, options, rationales, code, references), exercises, and mappings.
  - Output is validated with the real zod `ContentSchema` and the domain invariants.
  - Ids carry a `syn-` prefix.
- **`bench/synthetic/learners.ts`.** Ten seeded learner distributions (new, casual, consistent, returning experienced, backlog, uneven, misconceptions, retries, guided-heavy, long absence) over any curriculum, the real one included.
- **`bench/run.ts` (`npm run bench -- --profile large --suite engine`).**
  - Each profile runs in an isolated child process with `--max-old-space-size`.
  - Warm-up runs come first, then N repetitions, reporting median, p95 when n ≥ 20, min/max, and heap.
  - Suites: derive (cold), derive (cached), single answer, `planForDay` and the daily plan, session builders, Test Out, diagnostic, search, coach context, concept-page computations, export/import serialisation, and IndexedDB writes through `fake-indexeddb` if it is already a dev dependency (check first).
  - JSON results go to the scratchpad, plus a markdown summary. Each run records the environment: CPU, RAM, OS, Node and browser versions.
- **Browser bench.** `scripts/measure-startup.ts` gains `--content <real|syn:medium|syn:large>`:
  - it builds to a temporary outDir with an env-selected synthetic content directory;
  - it also gains user journeys (open a question by deep link, start a session, answer, open a concept, search).
  - A `check-dist` guard fails if any `syn-` id appears in a production `dist`.
- **Safety.**
  - `scripts/preflight.ts` checks free memory and disk and refuses to start when below a profile's estimate. Sizing is progressive (medium, then large, then stress) and stops on threshold.
  - STRESS runs as algorithmic suites only. If even that is unsafe, the limiting resource is recorded with a reproducible CI-runner alternative (`workflow_dispatch`).
  - Generated fixtures stay in the scratchpad or `os.tmpdir()`, never committed.
- **Baseline.** Recorded at `0f2887f` before any optimisation, in `docs/PART9B_REPORT.md` §5.

### P9B.3 Budgets

- `docs/PERFORMANCE_BUDGETS.md` lists, for each provisional target, the measured baseline, the measured result, a regression threshold and its status (met, unmet, or environment-limited).
- **CI protection is deterministic.** Operation-count tests: `classifyEvidence` runs once per `derive`; `conceptState` work is O(C+A) through instrumented counters; `planForDay` reuses the cache. Also chunk-count and size checks on the startup bundle.
- `npm run bench:check` (wall-clock against the budgets) is manual, plus an optional `workflow_dispatch` job. It is not a required check.

### P9B.4 Selective content loading

1. **Per-module body loading.**
   - In `repository.ts`, `loadRawContent(filter)` takes a filter by kind and module, and loads go through a promise map that removes duplicates.
   - `store.ts` replaces `ensureContent()` with `ensureItems(refs)` and `ensureModules(ids)`. They merge loaded modules into `content` without dropping earlier ones. A bounded LRU of module bodies is added only if memory measurements justify it.
   - `question/:id`, `session/:id`, `lab/:id`, `lessons/:id` and `concepts/:id` load only the modules of the item, the session's items or the concept's mappings. That module is known from the metadata.
   - Pages that truly need everything (coverage, roadmap, full flashcards) keep the full load, behind a visible loading state.
   - Background full prefetch is removed: the network is idle-limited to likely-next modules only.
2. **Startup metadata split.**
   - Core metadata carries only what `derive`, the planner and session builders need: id, rev, module, subtopic, difficulty, interaction, estimatedSeconds and flags.
   - Display metadata (titles, tags) and a build-time **search index** (title, aliases, tags, stripped prompt prefix) become separate lazy chunks.
   - This is done only if the bench shows the metadata parse cost matters at LARGE.
   - The search index's size is measured and the choice justified.
3. **Version consistency.**
   - The content metadata embeds the `curriculumVersion` hash already computed for the coach, and every body chunk exports it.
   - When the loader finds a mismatch, or an item `rev` that differs from the metadata, it raises `ContentVersionError`. The UI then shows a concise "The Academy was updated: reload" with a Reload button, and nothing is silently mixed.
   - A chunk 404 gets one bounded retry, then the same state.
4. **Untouched.**
   - The service worker. Its precache list is noted as a scaling limit in the readiness doc; no PWA work.
   - The MCP curriculum. The coach catalogue build is unchanged and stays drift-checked.
   - The anti-spoiler sections.
5. **Tests.**
   - Unit tests: loader dedup and concurrency, retry, mismatch.
   - Playwright: a deep link on a fresh load; a missing chunk (route intercept returns 404); stale build (serve build 1, swap to build 2, navigate); concurrent navigation; refresh during a session.
6. **Contract.** A content-author contract section goes into `docs/CONTENT_EXPANSION_READINESS.md`.

### P9B.5 Learning engine

- **Classify once in `derive`.**
  - `Derived` gains `facts` and indexes: facts by item, facts by concept, attempts by item, lessons by concept, and study events by concept.
  - `historyByItem`, `summarize`, `computeConceptEvidence` and `replayReviews` accept the precomputed facts. The functions stay; facts are an optional fast path whose result must equal the slow path.
- **`conceptState` and `conceptActions`.** They read indexes instead of filtering all lessons, events and attempts. The whole set of concept states for a `derive` is memoised once (`derived.conceptStates(now)`, keyed on `computedAt`) and reused by Foundations, the Concepts page, analytics, the daily plan and the coach builder.
- **`planForDay`.**
  - Memoised in the store on (content identity, day start, settings, a pre-day fingerprint).
  - The fingerprint is the count and an id hash of attempts and events dated before the day start, computed in O(n) with no sort.
  - New attempts made today do not invalidate it; sync or import of older attempts does.
- **The rest.**
  - The coach context, study-plan facts and review reuse `Derived`.
  - `TestOutReport` and `useConceptContext` move to `derived.attempts` and `computedAt`.
- **Answer path.**
  - Feedback renders from the attempt alone. The re-derivation is deferred with `startTransition`, so visible feedback stays under 100 ms. Total completion is measured separately.
  - Incremental append (updating facts, history and SRS for one new attempt) is implemented only if the bench shows the deferred full derive is still above budget at LARGE. It would include a full-derive fallback on any non-append change.
- **Invalidation.** Covered explicitly for:
  - new, imported, replaced and synced histories;
  - reset and account switch (caches keyed per profile store instance; cleared on `replaceAll` and profile change);
  - content revision change;
  - time, including the 10-minute bucket, the day boundary and time zone;
  - settings and goal changes.
- **Differential tests (`tests/unit/engine/differential.test.ts`).**
  - The fast path is compared with the slow path, the Part 9A functions called without precomputed facts. Inputs are seeded random histories and adversarial ones: out-of-order attempts, identical timestamps, stale revisions, mixed assistance, lapses, and diagnostic and Test Out sessions.
  - Equality is exact on correctness, assistance, method, objective coverage, states, retention, limitations, diagnostic results, Test Out outcomes and reasons.
  - Existing Part 9A suites (integrity, learners, compat) must pass unchanged.

### P9B.6 Scheduling (AI-033)

- **Policy in `daily.ts`.**
  - It applies when due-review minutes exceed `REVIEW_SHARE` × budget (`constants.ts`, 0.7, configurable) and eligible new material exists. Reviews are then capped at about 70% of the time, and new material gets the rest, by minutes rather than by count.
  - Misconception repair comes first, as an explicit exception that is explained.
  - **Very short days** (where 30% cannot fit the smallest new activity) use a deficit rule over the last 7 study days: new material is planned on a day when its share fell below target.
  - No filler. When there is no new material or the review queue is empty, the whole budget goes to what exists.
  - Prerequisite-blocked new material is skipped, with the reason given.
- **Modes.**
  - Mixed (the default), review-only and new-focus, chosen on Today.
  - The mode is stored per device in kv, not synced, unless the `SnapshotSchema` check shows a synced setting is safe.
- **Explanations.** A plan note gives the allocation ("21 of 30 min reviews: 120 due…"), and each activity has a reason (urgent review, introduction, deferral).
- **Simulator.**
  - `src/domain/plan/simulate.ts` (pure) and `bench/schedule.ts` evaluate review-first, 70/30, 80/20, 60/40 and the deficit-adaptive policy.
  - Synthetic learners on the real curriculum, over 30, 90 and 180 days, at 5, 10, 15, 30, 45, 60 and 90 minutes.
  - Metrics: new concepts introduced, backlog growth, maximum delay of important reviews, starvation events, budget violations, unused time, repetition, subject spread, prerequisite progression.
  - Stated as scheduling behaviour, not retention.
  - 70/30 stays the default unless the evidence argues strongly otherwise; any such evidence is reported as an owner decision.
- **Acceptance K.**
  - Its tests are rewritten to K′ ("reviews keep priority up to the allocation; new material is not starved; review-only mode keeps the old behaviour").
  - `docs/PART8_3_REPORT.md` keeps the original K, marked superseded with the reason.
  - The AI-033 finding test flips to the new expected behaviour.

### P9B.7 Roles (AI-025)

- `ROLE_PROFILES` in `domain/content/goal.ts` replaces `ROLE_MAX_LEVEL`, keeping the junior and mid levels identical. Each profile is transparent weights over existing signals: modules, objective level, dimensions (communication, transfer), rubric `senior|staff`, incident leadership, and specialization stages.
- The weights only order new material and Test Out suggestions.
- Prerequisite gaps, misconceptions and reviews keep priority for every role: a Staff goal never skips foundations.
- **Tests.** For each role on the same history, the top new activities differ wherever content exists, and foundational gaps still come first.
- **Coverage report.** For each role, how many concepts and items serve each emphasis. Where the content is thin (for example mentoring or influence), it is reported as a gap for 7C and 9C, not faked.

### P9B.8 Actions, diagnostics, AI-049

- **Exercise target.** `ConceptActionTarget` gains `{kind:'exercise', id}`. It links to the Code Lab route, flows through `useRunTarget`, the daily plan (as a `resource` activity) and the coach links.
- **Recommendation audit.** Every recommendation is checked for dead ends, with a test that every action resolves to an existing route.
- **Diagnostic reassessment.**
  - The follow-up becomes an independent check: no hints, feedback at the end, the existing exam-style session settings.
  - The diagnostic report shows "Follow-up result" for the group, kept apart from the original record, which is never altered.
  - The link between the two uses existing session fields where possible. Otherwise it is an optional field, after the strictness check above.
- **AI-049.** `ConceptStateResult` records which kind of answer last refreshed the review clock. A "retained or refreshed only by familiar questions" limitation is shown on the concept page and reaches the coach (v2), with no stronger evidence awarded. Missing assessment coverage is listed for 9C–9E.

### P9B.9 Coach v2

- **Schema.**
  - `coach/schema.ts` exports `CoachContextV1` (unchanged) and `CoachContextV2`, a superset.
  - Per concept it adds structured `coverage` (essential total, shown, missing ids, unassessable ids), `evidence` (independent, assisted, selfAssessed, automatic), `limitations` (an enum list: self-assessed, recognition-only, familiar-only, no-automatic, curriculum-gap, diagnostic-sample), `retention` (kinds, last new-item date), `nextAction` (ref and reason).
  - Top level: `goal` (id and role), `schedule` (review and new minutes, policy, mode).
  - Absent, unknown, null and 0 are defined explicitly. `reason` strings stay.
  - Payload: if the 256 KiB limit is reached, concept lists are trimmed lowest priority first, but limitations are never dropped while their state is kept.
- **Database.** A new migration replaces `push_coach_context`, accepting `schema_version in (1,2)` and the v2 key allowlist. The rollback SQL and pgTAP tests are updated.
- **Function.** `private.ts` validates by version, v1 or v2. Tools return v2 fields when present and leave them absent for stored v1 rows, which stay readable. Guide v6 describes the fields; the guide-version decision is documented.
- **Client.** It sends v2. On a version-unsupported answer (a distinct SQL error code is added) it falls back to v1 and records it, which covers a partial deployment.
- **Tests.**
  - Unit: v1 and v2 fixtures, the upcast and fallback matrix, malformed, oversized and unsupported payloads, stale data, rollback.
  - Cloud: in CI only. Local Supabase is never started on the owner's Docker.
  - Benchmark: payload size and build cost on the bench profiles.
- **Runbook.** `docs/PRODUCTION_CHANGE_SET_9B.md` gives:
  - the order: migration, then function and guide, then client;
  - verification per step and rollback, client first;
  - behaviour during a partial deployment.

  Nothing is deployed.

### P9B.10 Persistence and sync

- **Measure.** `writeSnapshot` and full rewrites at large histories; serialisation; the 5 MiB snapshot limit against profile sizes.
- **Fix only confirmed issues:**
  - Diff-based apply instead of a full rewrite on sync, if measured slow.
  - An always-on cross-tab channel, so that after an import, reset or `replaceAll` other tabs reload instead of writing from a stale state.
  - `QuotaExceededError` and failed writes surface as visible "not saved" errors and are never shown as saved.
- **Tests** (`fake-indexeddb` and two-adapter tests, plus Playwright with two pages):
  - two tabs answering;
  - divergent devices and repeated or duplicate imports;
  - interrupted or duplicate sync (existing `opId`);
  - stale writes and account switch during an operation;
  - large export and import;
  - corrupted data.
- **Storage stays IndexedDB.** A migration happens only on measured need.

### P9B.11 CI (PR D)

- **Maven.**
  - Bounded resolver retries with backoff, using the Maven resolver's documented properties, verified against the docs.
  - Copy the pom first and resolve dependencies in their own layer.
  - Measure parallel pressure. Add a persistent cache only where the job can use it.
  - Starter, reference and mutant builds keep their checks.
  - Any change to lab shared code triggers the lab record run.
- **`projects.ts` exit.**
  - At the end of the run, a bounded dump of `process.getActiveResourcesInfo()` and the open handles.
  - The Vite server and Rolldown are closed properly.
  - The stopgap stays, and the root cause stays open unless found.
- **`probe_pod`.** On timeout and before deletion, it captures a bounded set of diagnostics: phase, container states (waiting and terminated reasons, exit codes), the pod's own events, and the last N log lines. No secrets.
- **Lab 2 image size.**
  - Verify against Docker documentation what `docker image inspect .Size` reports with the containerd image store compared with the classic store.
  - Replace the hard-coded reference comparison with a measurement taken from the learner's own image, plus invariants: the final image is smaller than the build stage, and the ratio is within bounds. The reference keeps its recorded value with platform and method.
- **Ports.** Count the green `cloud` runs since PR #4. The issue stays under watch unless the evidence is sufficient.
- **Playwright.**
  - `open()` and the accessibility helpers wait for the app's ready signal (an `sba:ready` mark or a data attribute) before asserting.
  - Worker count is bounded locally.
  - The duplicate CI build is removed.
- **Windows safety.** `preflight.ts` is used by the bench and heavy scripts. Docker Desktop's CLI is put on PATH for that process only. No global changes, no prune.

### P9B.12–14 Diagnostics and readiness documents

- **Developer diagnostics.** Opt-in, with the `localStorage` flag `sba:diagnostics`. They log startup phases, content loads (cache hit or miss, version), derive and plan timings, sync and storage failures, and coach payload size to the console. No learner answers. No external telemetry.
- **`docs/CONTENT_EXPANSION_READINESS.md`.**
  - What is supported and what is missing (multiple explanations, levels, traces, provenance, version applicability…).
  - Current limits and measured scale, the authoring workflow and validation.
  - Counts regenerated from the repository: the 154 single-item objectives, the 15 weak mappings, drafts.
  - Foundational changes only where a known blocker exists.
- **`docs/PRIVATE_HOSTING_READINESS.md`.**
  - Read-only: it distinguishes a private source repository, a private deployed app, authenticated curriculum access and private learner data.
  - Covers GitHub Pages and Actions dependencies, public coach and catalogue endpoints, exposure through bundles and indexes, and the MCP.
  - Alternatives with costs, verified against primary documentation through the web-fetch agent.
  - Decision points for the owner.

### P9B.15–18 Verification, review, report, PRs

- **Runs.** The full `npm run check`, then Playwright (desktop and mobile), then the bench before and after on the same seeds. `test:cloud` and the labs run only in CI.
- **Journeys.** Each journey is listed in the plan and covered by e2e or integration tests.
- **Independent review.** At most four parallel AI reviewers per wave, in two or three waves covering the ten areas. They get the code, not my conclusions. Every finding is verified and then fixed with a test, rejected with a reason, or recorded.
- **Report.** `docs/PART9B_REPORT.md` with the 20 sections and before/after tables per profile. README, ROADMAP, BACKLOG, the Part 8.3 acceptance record, MCP_TOOLS and COACH_CONTEXT_CONTRACT are updated.
- **Push and stop.** Push, open PRs A–D, follow CI, and record every failure and retry. No merge, release, deploy or visibility change.
- **Owner checks stay open.** The manual checks (8.3 X and cross-device; 8.1 B, G, 8e; fresh browser; 6.1), macOS and human review remain open.

## Critical files

- **Content:** `src/content/repository.ts`, `src/app/store.ts`, `src/app/router.tsx`, `src/app/background.ts`, `src/app/chunkError.ts`, `src/app/WithContent.tsx`, `vite.config.ts`, `src/app/search.ts`.
- **Engine:** `src/domain/replay.ts`, `analytics/selectors.ts`, `concepts/{evidence,states,next,testOut}.ts`, `srs.ts`, `plan/daily.ts`, `coach/context.ts`, `studyPlan/{facts,review}.ts`, `features/concepts/useConceptActions.ts`, `features/session/*`.
- **Roles and goals:** `domain/content/goal.ts`, `content/goals.ts`.
- **Coach:** `domain/coach/{schema,context,markdown,mcpShared}.ts`, `app/coach/share.ts`, `supabase/migrations/<new>`, `supabase/rollback/*`, `supabase/tests/database/coach_*.sql`, `supabase/functions/academy-mcp/{private,learner,tools,guide}.ts`.
- **Persistence:** `domain/persistence/idb.ts`, `app/sync/{engine,scheduler}.ts`.
- **CI:** `.github/workflows/ci.yml`, `scripts/projects.ts`, `projects/cloud-platform-lab/**/labkit/k8s.py`, `.../test_lab02_containers.py`, lab Dockerfiles, `playwright.config.ts`, `tests/e2e/*`.
- **New:** `bench/**`, `scripts/preflight.ts`, `src/domain/plan/simulate.ts`, the docs listed above.
- **Reuse:** `src/domain/perf.ts` (timing marks), `scripts/measure-startup.ts`, `tests/helpers.ts` `testContent()`, the evidencePerf and studyPlanPerf patterns, `classifyEvidence`/`EvidenceOptions`, coach catalogue `curriculumVersion`, the sync `opId` idempotence.

## Verification

- **Per phase:** typecheck, lint, the targeted vitest suites, and the differential suite. The full `npm run check` runs before each push.
- **Bench:** `npm run bench -- --profile medium|large` (and stress, algorithmic, if preflight allows). `npm run perf:startup -- --content real|syn:medium|syn:large` gives the before/after on the same seeds.
- **Playwright:** `npm run e2e` (chromium and mobile), including the new loading, version, multi-tab and journey specs.
- **CI only:** `test:cloud` (coach v2 SQL and function), the lab jobs (Maven, `probe_pod`, lab 2) and the lab record.
- **Simulator:** the policy comparison tables.
- **Equivalence:** the differential and Part 9A suites pass unchanged, and any intended semantic change is listed separately in the report.
