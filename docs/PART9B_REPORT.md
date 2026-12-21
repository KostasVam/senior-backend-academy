# Part 9B report: performance, scalability, reliability and learning infrastructure

Date: 2026-12-20. Baseline: `main` at `0f2887f` (v3.9.0, DATA_VERSION 6, coach context schema 1, coaching guide 5).
Plan: [PART9B_PLAN.md](PART9B_PLAN.md). Checkpoint log: [PART9B_PROGRESS.md](PART9B_PROGRESS.md).

Every number here was measured on one machine: an Intel i5-8600K (6 cores), 32 GB, Windows 11, Node 24.14, and
Microsoft Edge 159 for the browser runs. The numbers compare before with after on that machine. They do not
predict other devices.

## 1. Executive summary

Part 9B makes the Academy ready for a much larger curriculum without changing what it concludes about a
learner.

- **Start-up loads what the page needs.** A cold load straight into a question went from 1,399 ms, 251 requests
  and 3,808 KiB of JavaScript to 470 ms, 113 requests and 714 KiB. On the slow mobile profile, the time to the
  first useful activity went from 28.8 s to 7.4 s.
- **The engine no longer repeats itself.** All-concepts views, the day plan and the coach context reuse one
  derivation and shared indexes. At LARGE (2,000 concepts, 100,000 attempts) the Concepts page went from 9.6 s to
  118 ms, the day plan from 10.7 s to 1.4 s and the coach context from 28.9 s to 2.3 s.
  Differential tests against frozen Part 9A copies show identical results.
- **Short days keep time for new material** (AI-033). Due reviews take about 70% of the time after repair, and new
  material gets the rest. Very short days use a deficit rule. Three modes are offered, and every split is
  explained. Simulations ran 420 times with no budget violation. On a 15-minute day over 90 days, the learners
  met about 9.5 new concepts instead of 2.2.
- **Target roles order new material** (AI-025), and **exercises have direct actions** (AI-047). The **diagnostic
  follow-up is an independent check**, and **the review clock says when it rests only on familiar questions**
  (AI-049).
- **Coach context schema version 2** is built: a migration, a rollback, pgTAP tests, the function, guide 6 and a
  runbook. It was **deployed on 2026-12-21** with the owner's approval (section 21). The client falls back to
  version 1 wherever the cloud does not accept version 2.
- **Persistence:** tabs tell each other about imports, resets and writes. A full storage is named in the
  not-saved message. Settings are written as a patch. New sessions are written at once.
- **CI:** lab builds retry a registry rate limit, a stuck probe Pod is described before it is deleted, lab 2
  compares sizes within one image store, and Playwright waits for the page it asked for.

**Status (2026-12-21).** The owner approved Part 9B. Pull requests #7 to #10 are merged, the production migration
and function are deployed, and `v3.10.0` is released (section 21). Two
waves of independent AI review found 38 issues. All were verified; 36 were fixed with tests and 2 are recorded as limitations. **No
human has reviewed Part 9B.**

## 2. Baseline architecture

At `0f2887f`:
- **Content was all-or-nothing.** Every page with an item body loaded every content file, and so did a background
  prefetch after start-up. A cold question load made 251 requests.
- **Derivation was repeated.** `derive()` classified the history more than once. `planForDay` re-derived the whole
  pre-day history on every call, after every answer, from two pages. The coach context derived twice and computed
  every concept's state three times. `conceptState` and `conceptActions` filtered all lessons, events and attempts
  once per concept, so an all-concepts view cost O(concepts × history). The prerequisite order was quadratic.
- **Persistence:** with sync off, tabs did not tell each other about an import or a reset. A new session was
  written after a 300 ms debounce.
- **Scheduling:** due reviews were one block of up to 30 items × 1.5 min, so any day of 45 minutes or less held
  only reviews (AI-033).
- **Coach:** schema 1 only, checked in SQL by a literal version and a key allowlist.

The data-flow diagram is in [PERFORMANCE_AUDIT.md](PERFORMANCE_AUDIT.md).

## 3. Confirmed findings

The audit ([PERFORMANCE_AUDIT.md](PERFORMANCE_AUDIT.md)) lists PERF-001 to PERF-016. Each is marked measured,
confirmed (by the code only), suspected or rejected; a finding is called measured only when a benchmark or a
browser run showed it. Summary:

| Id | Finding | Status |
| --- | --- | --- |
| PERF-001 | All content loaded for any item page | Measured; fixed |
| PERF-002, 003 | Per-concept scans of the whole history | Measured (57% of LARGE CPU profile); fixed |
| PERF-004 | Day plan re-derived after every answer | Measured; fixed |
| PERF-005 | Coach context derived twice, states three times | Measured; fixed |
| PERF-006 | Quadratic prerequisite order | Measured; fixed |
| PERF-007 | Independent answers filtered per item | Measured; fixed |
| PERF-008 | `derive` classifies more than once | Measured; **open** |
| PERF-009 | Start-up metadata holds every item | Measured; open, watched |
| PERF-010 | Linear search | Rejected (42 ms for 5 queries at LARGE) |
| PERF-011 | New session lost on a quick reload | Measured (e2e); fixed |
| PERF-012 | Stale second tab after import or reset | Reproduced (e2e); fixed |
| PERF-013 | `learnerFacts` linear in the history | Measured; open |
| PERF-014 | 5 MiB cloud snapshot cap | Measured; owner decision |
| PERF-015 | First open of a page after start-up fetches its file | Measured; reduced, accepted |
| PERF-016 | Memory of caches | Measured; bounded |

## 4. Implemented architecture

- **Content.** `virtual:content-bodies` makes one chunk per source file. `loadItems(refs)` loads the files of the
  items a page shows, removes duplicates, retries once after 500 ms, and checks each body's revision against the
  start-up metadata (`ContentVersionError`, shown as "The Academy was updated: reload"). Routes declare their
  items (`WithContent items={…}`). Pages that need everything (coverage, roadmap, search) still load it, with a
  visible loading state. The background prefetch covers only active sessions' questions.
- **Engine.** Indexes are kept in WeakMaps keyed on the input arrays (`src/domain/concepts/indexes.ts`):
  recently answered items, lessons and events by concept, independent answers by item.
  - `deriveShared` keeps two derivations, keyed on the content, the interview date, the time and the attempts
    compared element by element.
  - The store's derived cache keeps two entries in a 10-minute bucket and is dropped on import, reset, profile
    switch and another tab's change.
  - `useDeferredValue` renders feedback before the derivation.
  - No cache is stored. Each is rebuilt from IndexedDB and the content, the only sources of truth.
- **Persistence.**
  - A BroadcastChannel (`sba-store`) announces writes, imports and resets: one message per profile, holding the
    profile and the kind of change only.
  - The other tabs re-read storage. They read again if the learner changed something during the read, and drop
    the read if the profile changed.
  - Settings are patched in one transaction, so a stale tab does not write back old values.
  - A full storage is named in the not-saved message.
- **Planning.**
  - `allocation.ts` holds the pure rule: share, deficit and modes.
  - `daily.ts` applies it after the fixed work: repair, moved work, the project block, rehearsal close to the
    interview.
  - `simulate.ts` and `bench/suites/schedule.ts` hold the simulator.
  - Role profiles (`ROLE_PROFILES`) reorder only new material.
- **Coach v2.** It is a superset schema: version 2 fields are required in version 2 and forbidden in version 1.
  `toVersion1()` gives the exact version 1 context. The client sends version 2 and falls back to version 1 when
  the cloud refuses it.
- **Diagnostics.** These are opt-in with `localStorage['sba:diagnostics'] = '1'`. They log to the console only:
  start-up phases, content loads, derive and plan timings, storage failures and coach payload size. No answers
  are logged and nothing leaves the browser.

## 5. Performance measurements

The full tables are in [PERFORMANCE_BUDGETS.md](PERFORMANCE_BUDGETS.md). Engine figures are medians of 20 runs
after warm-up, each profile in its own child process. Browser figures are medians of 5 runs of the production
build served with gzip; the range is in brackets.

### Browser

| Measure | Before (v3.9.0) | After | Change |
| --- | ---: | ---: | ---: |
| Cold start, empty storage: usable (ms) | 687 (667–1,026) | 724 (679–1,115) | +5% |
| Cold start with 2,400 answers: usable (ms) | 782 (752–825) | 864 (794–908) | +10% |
| Warm start: usable (ms) | 662 (644–740) | 676 (619–744) | +2% |
| Deep link to a question, cold: usable (ms) | 1,399 (1,258–1,655) | 470 (422–519) | –66% |
| Slow mobile, cold start with history: usable (ms) | 6,974 (6,894–7,355) | 7,029 (6,901–7,080) | +1% |
| Launch to first useful activity (ms) | 1,517 (1,465–2,134) | 870 (832–970) | –43% |
| Launch to first useful activity, slow mobile (ms) | 28,839 (28,681–29,165) | 7,367 (7,333–7,542) | –74% |
| Requests before usable, question deep link | 251 (251–251) | 113 (113–113) | –55% |
| JS transferred before usable, question deep link (KiB) | 3,808 (3,808–3,818) | 714 (714–714) | –81% |
| JS transferred before usable, cold start (KiB) | 667 (667–667) | 672 (672–672) | +1% |
| JS heap after start–up (MiB) | 25 (25–25) | 8.3 | –66% |
| Then open a question (ms) | 70 (65–77) | 89 (62–100) | +27% |
| Then open a lesson (ms) | 50 (34–52) | 51 (39–58) | +2% |
| Then open the project catalogue (ms) | 34 (27–46) | 48 (36–55) | +41% |
| Then open a project page (ms) | 44 (33–71) | 60 (41–68) | +36% |
| Slow mobile: then open a question (ms) | 19,685 (19,669–20,097) | 1,023 (961–1,055) | –95% |
| Slow mobile: then open a project page (ms) | 585 (576–809) | 799 (795–835) | +37% |
| JS heap after opening them (MiB) | 28 (28–28) | 12 (12–12) | –56% |
| JS transferred by then (KiB) | 3,752 (3,750–3,760) | 837 (837–837) | –78% |

### Engine (median ms; before → after)

| Operation | real (10,000 attempts) | MEDIUM (500 concepts, 10,000 attempts) | LARGE (2,000 concepts, 100,000 attempts) |
| --- | ---: | ---: | ---: |
| Day plan (`planForDay`) | 122 → 73 | 288 → 115 | 10,677 → 1,425 |
| Day plan again, same day | – → 12 | – → 24 | 9,025 → 182 |
| Concepts page (all concepts) | 50 → 7.8 | 152 → 18 | 9,556 → 118 |
| Foundations overview | 60 → 11 | 208 → 22 | 9,911 → 152 |
| Concept analytics | 5.5 → 5.2 | 25 → 15 | 262 → 96 |
| Coach context | 249 → 126 | 675 → 203 | 28,869 → 2,265 |
| `derive` (cold) | 52 → 62 | 80 → 98 | 1,047 → 1,226 |
| Derive after one new answer | 48 → 57 | 78 → 92 | 1,072 → 1,240 |
| `learnerFacts` (plan page) | 43 → 56 | 76 → 89 | 1,157 → 1,218 |
| Test Out (8 concepts) / diagnostic (40 items) | 4.2 / 0.5 → 4.5 / 0.5 | 4.5 / 4.6 → 5.7 / 6.2 | 63 / 47 → 74 / 59 |
| Search, 5 queries | 2.4 → 3.6 | 6.5 → 6.8 | 30 → 33 |
| Export / import (JSON) | 14 / 17 → 17 / 21 | 17 / 18 → 19 / 21 | 195 / 213 → 199 / 220 |

LARGE "before" is quick mode (3 runs): the full-mode baseline did not finish within the worker's time limit.
The before and after columns come from two sessions hours apart. Operations whose code Part 9B did not change
(export, import) moved by 1.0–1.25× between them, so differences of that size are not attributed to Part 9B.
`derive` was compared back to back instead: three runs back to back on the same machine (before, after, before again), median ms:

| Operation | Profile | Before | After | Before again |
| --- | --- | ---: | ---: | ---: |
| `derive` (cold) | real | 55.9 | 60.4 | 59.7 |
| `derive` (cold) | MEDIUM | 88.3 | 91.6 | 87.1 |
| Derive after one new answer | real | 61.3 | 57.3 | 59.4 |
| Derive after one new answer | MEDIUM | 87.0 | 91.4 | 86.3 |
| `learnerFacts` | real | 52.6 | 60.4 | 57.9 |
| `learnerFacts` | MEDIUM | 84.5 | 88.3 | 83.9 |
| Export (unchanged code) | real | 16.6 | 18.2 | 17.8 |

`derive` is within 1–8% of the two runs before, about as far as the two runs before are from each other: no
regression is shown. `learnerFacts` is 4–15% slower in this run: a possible small regression, not explained,
recorded in section 16.

### Ten learner distributions at MEDIUM

All ten distributions were measured: new, casual, consistent, returning, backlog, uneven, misconceptions,
retries, guided-heavy and long absence (the final run in quick mode, 3 runs per operation).
- The day plan went from 247–568 ms to 63–135 ms.
- The Concepts page went from 169–506 ms to 10–22 ms.
- The coach context went from 756–948 ms to 161–248 ms.
- `derive` went from 68–112 ms to 72–117 ms. Part 9B did not change it; the difference is within the variation
  between sessions (see the A/B above).

The per-learner table is in [PERFORMANCE_BUDGETS.md](PERFORMANCE_BUDGETS.md).

### STRESS (maximum tested)

STRESS was measured once, after the code changes, in quick mode. It had 5,000 concepts, 100,000 questions and
500,000 attempts. All 113,725 synthetic items passed the real schemas, and the Node heap reached 3,138 MB.

| Operation | Time |
| --- | ---: |
| `derive` | 7.7 s |
| Day plan | 10.0 s |
| Day plan, again on the same day | 554 ms |
| Concepts page | 436 ms |
| Foundations | 542 ms |
| Coach context | 13.8 s |
| `learnerFacts` | 8.0 s |
| Search, 5 queries | 129 ms |
| Export (216 MB) | 1.1 s |

The start-up metadata was 45.8 MB. STRESS is a failure boundary rather than a supported size: a browser tab
would not hold its heap.

### Variability, regressions, unmeasured areas and supported scale

- **Variability.** Between sessions hours apart, untouched code moved by up to 25%. Two A/B runs, each back to
  back (before, after, before again), gave `derive` at real size 56, 56 and 57 ms (first) and 56, 60 and 60 ms
  (final). The cross-session 52 → 62 ms is therefore variation, not a regression.
- **Regressions.**
  - Opening a question or lesson page after start-up now fetches its file. It took 70 and 50 ms before, when
    everything was already loaded; after: 89 and 51 ms. The project catalogue and a project page are 14–16 ms
    slower; on the slow mobile profile a project page is about 210 ms slower.
  - A cold start with a history is about 80 ms slower in the median, with overlapping ranges.
  - The Node bench process heap is higher (MEDIUM 383 → 838 MB), because the suite keeps every input alive. The
    browser heap after start-up fell from 24.6 to 8.3 MiB.
- **Not measured.**
  - The browser at synthetic sizes: `perf:startup` uses the real curriculum.
  - IndexedDB write times at large histories (`fake-indexeddb` does not time like a browser).
  - Cloud sync timings.
  - Real phones (slow mobile is DevTools throttling).
  - macOS.
- **Supported scale.** It is comfortable at today's curriculum with up to 10,000 attempts. MEDIUM (500 concepts,
  5,000 questions) stays within the budgets. LARGE (2,000 concepts, 100,000 attempts) works, with pauses of about
  1 s after an answer (PERF-008), on the plan page (PERF-013) and when sharing with a coach. STRESS is the
  measured failure boundary.

## 6. Content loading changes

- **Chunks and routes.** One chunk is made per content source file, and routes declare the items they show. The
  item pages are question, session, lab, incident, lesson, concept and project.
- **Version safety.** Every body's `rev` is checked against the start-up metadata (questions, lessons' items,
  projects). A mismatch raises `ContentVersionError` and is never mixed silently. A missing chunk is retried once
  after 500 ms and then reported with "Try again" and "Reload".
- **Reveal delay removed.** When a page's items arrive, they are shown in a React transition. React otherwise
  holds back the reveal of a route's Suspense fallback for up to 300 ms, which was measured as a fixed ~340 ms on
  every such page.
- **Tests.**
  - Unit: deduplication, concurrency, retry, revision mismatch, projects.
  - e2e (`tests/e2e/loading.spec.ts`): deep link, missing chunk, stale build, concurrent navigation, refresh
    during a session.
- **Author contract.** It is in [CONTENT_EXPANSION_READINESS.md](CONTENT_EXPANSION_READINESS.md): a body's file
  is its chunk, and `rev` must change with any change a learner would see.

## 7. Learning engine equivalence

- **Differential tests** (`tests/unit/engine/differential.test.ts`) compare the new code with frozen copies of the
  Part 9A functions (`tests/unit/engine/frozen/`). They cover seeded histories and adversarial ones: out-of-order
  attempts, identical timestamps, stale revisions, mixed assistance, lapses, diagnostic and Test Out sessions,
  ties in every sort key, and a prerequisite cycle. They also check indexes reused across times. Equality is
  exact: states, reasons, actions and their order, retention, limitations, diagnostic results, Test Out outcomes
  and the prerequisite order.
- **Operation-count guards** (`tests/unit/engine/operationCounts.test.ts`) fail if an all-concepts view reads the
  history once per concept, or if the shared derivation is not reused. They fail on the frozen Part 9A code. They
  also check every key input of the shared derivation: the time, the interview date, the content and a swapped
  attempt.
- **Part 9A suites.** The integrity, learner and compatibility suites pass unchanged.
- **Intended changes.** None in the engine. The planner changed on purpose, under AI-033, AI-025, AI-047 and the
  follow-up (sections 8 and 9).

## 8. Scheduling policy and simulations

**Policy** (`src/domain/plan/allocation.ts`, `daily.ts`):

- **Fixed work first.** Repair, work moved from yesterday and rehearsal the day before the interview come first.
  The project block and rehearsal close to the interview have their minutes set aside, but only when the smallest
  review block still fits beside them. Reviews keep priority over them, as in 3.9.0.
- **The share.** Of the time left, due reviews take about 70% by minutes (configurable). One piece of new
  material gets the rest: a lesson is split to its share. The new material is, in order:
  1. the material moved to today;
  2. the study plan's next activity, if its purpose is to learn;
  3. otherwise the planner's own.
- **Very short days.** When the 30% cannot hold the smallest piece, new material comes every few days
  (`everyDays`), counted in study days in local time. New material counts as a lesson begun, continued or
  finished, a Test Out, or a first answer on a concept not answered before (outside a diagnostic). Reviews moved
  from yesterday make the day a review day.
- **No filler.** Without due reviews or without new material, the day is what it was.
- **Modes.** Mixed (default), reviews only (the Part 9A behaviour) and new material first. The mode is an
  optional field of the plan settings. A 3.9.0 device reading it drops it, and the plan then uses the default
  (tested).
- **Explanations.** A note gives the split ("20 of 30 minutes go to reviews…"), and each activity says why it is
  there.

**Simulations** (`npm run bench -- --suite schedule --profile real`):
- the real curriculum (208 concepts) and four learners (consistent, casual, returning with a backlog, struggling);
- 30, 90 and 180 days, at 5 to 90 minutes;
- five policies: review-first, 70/30, 80/20, 60/40 and adaptive;
- 420 runs and 0 budget violations.

90 days, mean over the four learners:

| Minutes | Policy | New concepts | Backlog at end | Max review delay (days) | Longest gap without new (days) |
| ---: | --- | ---: | ---: | ---: | ---: |
| 10 | review-first | 2.0 | 32.0 | 30 | 77 |
| 10 | 70/30 | 6.2 | 54.8 | 44 | 3 |
| 15 | review-first | 2.2 | 25.8 | 18 | 77 |
| 15 | 70/30 | 9.5 | 50.8 | 29 | 2 |
| 15 | 80/20 | 8.2 | 46.0 | 26 | 3 |
| 15 | 60/40 | 13.5 | 72.5 | 40 | 1 |
| 30 | review-first | 13.5 | 13.8 | 11 | 57 |
| 30 | 70/30 | 19.5 | 39.5 | 14 | 0 |
| 60 | review-first | 33.5 | 31.8 | 11 | 0 |
| 60 | 70/30 | 34.5 | 32.5 | 11 | 0 |

**Reading.** On short days, review-first starves new material: a learner meets almost nothing new for 2.5
months. 70/30 trades a larger review backlog and longer review delays for steady new material. At 60 minutes the
policies converge. 70/30 stays the default; 80/20 is the cautious alternative. These are scheduling behaviour, not
retention. The simulator does not model forgetting.

**Acceptance.** Part 8.3 acceptance K ("due reviews fill a short day and the plan waits") is recorded as
superseded by K′ in `docs/PART8_3_REPORT.md`, with the reason. K holds in the "reviews only" mode, and both are
tested.

## 9. Goal-aware planning

- **Roles (AI-025).**
  - Junior and mid are unchanged. Senior plans exactly as with no role.
  - Lead and Staff order new material by transparent weights, each explained in one line: modules
    (architecture, system design, leadership), objective level, communication and transfer dimensions, and staff
    rubric levels.
  - Weights reorder only new material among the places new material has. Repair, reviews, prerequisite gaps and
    practice keep exactly their places (tested, including the tie case found in review).
  - Leadership content is thin (3 concepts, 1 lesson, 20 questions, nothing on mentoring or influence). This is
    recorded as a gap for 7C or 9C, not hidden.
- **Exercises (AI-047).** An objective that only a Code Lab exercise assesses gets an exercise action: on the
  concept page, in the daily plan and in coach links. A recommendation audit checks that every action and plan
  activity of ten synthetic learners opens existing content.
- **Diagnostic follow-up.** It is an independent check: no hints, feedback at the end, linked to its diagnostic.
  The report shows the follow-up result next to the diagnostic's, which is never changed.
- **AI-049.** The concept page and the coach (`reviewClock.familiarOnly`) say when the review clock was kept going
  only by questions answered before. The rule itself is unchanged.

## 10. Coach schema v2

- **Fields.**
  - Per concept: `coverage` (essential total, shown, missing, unassessable), `automaticCorrect`, `limitations`
    (stable codes) and `reviewClock`.
  - In preferences: `planMode` and `roleEmphasis`.
  - In today's plan: `schedule`.
  - Absent means unknown, never zero, and null is never used.
  - A Code Lab exercise is named by its link; there is no exercise target kind.
  - The contract is in [COACH_CONTEXT_CONTRACT.md](COACH_CONTEXT_CONTRACT.md), section "Version 2 fields".
- **Compatibility.** Readers accept 1 and 2. Stored version 1 rows stay readable. `toVersion1()` of a version 2
  context equals the version 1 context of the same data (tested).
  - The SQL `push_coach_context` accepts 1 and 2, and refuses others with `unsupported_schema_version`. It is
    covered by 11 pgTAP tests, run in CI only.
  - The function reads both versions. Guide version 6 is under the 1,600-word limit.
- **Fallback.** The client sends version 2. If the cloud refuses it (`invalid_payload` before the migration,
  `unsupported_schema_version` after), the client sends version 1. The page keeps to version 1 only after the
  cloud took version 1. A network failure, or a version 1 refused as malformed too, leaves version 2 to be tried
  next time.
- **Size.** The compact and detailed budgets hold with the version 2 fields (tested). At LARGE the coach context
  takes 2.3 s to build.
- **Deployment.** None. The runbook ([PRODUCTION_CHANGE_SET_9B.md](PRODUCTION_CHANGE_SET_9B.md)) gives the order:
  migration, function, then merge. Merging deploys Pages, so the database and function go first. It also gives
  the checks, the partial-deployment table and the rollback.

## 11. Persistence and synchronization

- **Fixed.**
  - New sessions are written at once.
  - Cross-tab announcements: per profile, with an immediate reload when a hidden tab is shown.
  - A reload keeps changes made during its read, retries later instead of giving up, and drops a read of a
    profile that was switched away.
  - Settings are patched in storage.
  - Cached derivations are dropped when another tab or a sync replaces the history.
  - A full storage is named.
- **Tested.**
  - Two tabs answering, an import in one tab while the other is open, and a settings change after an import
    (e2e, `tests/e2e/tabs.spec.ts`).
  - Storage full, repeated and duplicate imports, a change during a reload, and a profile switch during a reload
    (`tests/unit/persistenceFailures.test.ts`).
  - The adapters' generation and settings patch (`tests/unit/syncPersistence.test.ts`).
  - Sync `opId` idempotence was already covered and still passes.
- **`DATA_VERSION`** stays 6. The only new stored field (`settings.plan.mode`) is optional.
- **Open.**
  - Nested settings fields and the whole story list can still be overwritten by a stale tab.
  - The sync merge reads and writes all settings.
  - The 5 MiB snapshot cap (PERF-014).

## 12. CI reliability

Pull request D is independent of A to C.

| Item | Change | Evidence |
| --- | --- | --- |
| A: Maven `429` | A lab build is retried after 60 s and 180 s when the end of its output is a registry rate limit. Each retry is a pytest warning. | Runs 49411239569, 49414665770 and 49502241636 failed on Maven Central's 429; safety tests cover retry, give-up, other failures and an earlier 429 that Maven recovered from |
| B: Node exit | `scripts/projects.ts` sets `process.exitCode`, prints what keeps it running and exits on an unref'd 60 s watchdog. It has no unconditional exit. | Local run: 3 pipes, 1 TCP server, 1 timer and 1 immediate listed; exited in 5 s. The root cause of the rare CI hang is still unknown. |
| C: `probe_pod` | On timeout it reports phase, container states, the Pod's own events (by uid) and the last 20 log lines, bounded and without secrets, before deleting the Pod | Safety tests |
| D: Lab 2 image size | Sizes are compared only within one image store (containerd or overlay2, from `docker info`). A learner's report naming another store fails with the store to write; only the course's recorded reference is skipped. | Docker documentation on the containerd store |
| E: ports | No change. 10 of 10 CI runs since the fix in pull request #4 (2026-12-18 14:43 UTC to 2026-12-19) passed, `cloud` job included; still watched, not declared resolved | Run list |
| F: Playwright | Pages wait for the shell to show the route asked for, then for nothing to be loading. The duplicate e2e build in CI is gone (`PW_PREBUILT`). | 76 e2e passed locally |
| G: Windows safety | Docker Desktop's CLI only through a process-local PATH; no global change, no prune | Session practice |

## 13. Private hosting readiness

[PRIVATE_HOSTING_READINESS.md](PRIVATE_HOSTING_READINESS.md) separates four concerns: a private source
repository, a private deployed app, authenticated curriculum access and private learner data. Vendor facts were
verified against primary documentation. One question is unsettled: whether GitHub Pages from a private repository
on a Pro plan is public. The document lists the dependencies (Pages, Actions, the public coach catalogue and MCP
endpoints, content in bundles), the alternatives and their costs, and the decision points for the owner. No change
was made.

## 14. Compatibility and migration requirements

- **Data.** `DATA_VERSION` 6 is unchanged, and there is no IndexedDB migration. 3.9.0 reads the new settings; it
  drops `plan.mode`, which the new client then reads as the default.
- **Content.** Bodies are checked against metadata revisions. A tab of an older build that loads a newer chunk
  says "reload" rather than mixing versions.
- **Coach.** A production migration (`20261220000000_coach_context_v2.sql`) and a function deploy are required for
  version 2. Both need the owner's separate approval and must come before the merge. Without them the new client
  shares version 1, and nothing breaks.
- **CI.** PR D changes lab shared code, so CI's `infra` and `infra-record` jobs must re-run, and the new
  `verification.json` must be committed to the branch.

## 15. Independent review

AI review only. **No human reviewed Part 9B.** The reviewers were separate AI agents given the code, not this
report's conclusions. Each wave had at most four at a time, all read-only. Every finding was checked against the
code, then fixed with a test or rejected with a reason.

| Wave | Area | Findings | Outcome |
| --- | --- | --- | --- |
| 1 | Engine and caches | E1 mixed deferred state; E2 derivation cache never cleared; E3 announcements lost on a quick profile switch; E4 the cache's length check sees only appends | E1–E3 fixed with tests; E4 recorded (the store never edits arrays in place) |
| 1 | Loading and persistence | L1 reload race; L2 lesson titles from bodies; L3 hidden tab delayed; L4 scheduler flag over the learner's edits; L5 no e2e; L6 project revisions unchecked; L7 no retry | All fixed with tests; L3 led to the settings patch, after the new e2e reproduced the overwrite |
| 1 | Planner | P1 new material missed Test Outs and primers; P2 project minutes not set aside; P3 moved new material counted twice; P4 role weight could pass a prerequisite gap; P5 mode through 3.9.0 untested; P6 daylight saving and one-slot note; test gaps | All fixed with tests (P4 with the reviewer's exact case) |
| 1 | Coach v2 | C1 runbook order (merge deploys the client); C2 version 1 latched too early, wrong size recorded; C3 exercise target declared but never written | Fixed; C3 by removing the kind from the contract |
| 2 | CI (PR D) | D1 readiness could pass on the old page; D2 lab 2 store mismatch skipped; D3 an earlier recovered 429 retried a later failure; D4 events by name; D5 log read unguarded; D6 heading check relaxed | All fixed with tests |
| 2 | The wave 1 fixes | W1 set-aside project minutes taken by uncapped reviews; W2 one postponement shaped two weeks; W3 reload gave up; W4 reload across a profile switch; W5 nested settings; W6 any first answer counted as new; W7 any plan activity counted as new; W8 runbook could roll back main's function; W9 latch on network errors; W10 cache kept after another tab's delete; W11 sync flag over edits; W12 weak assertions | Fixed with tests, except W5 (recorded in section 16: nested patches need a wider change) |

A local test failure first taken as transient was not: the diagnostic flow test failed in a loaded full run
(5.1 s, limit 5 s) and, its limit raised to 15 s, failed again in the final full run. Run alone, it failed on every cold
run, back to the first Part 9B engine commit, and passed on the baseline. On a cold run, the first visit of a page
waited for vitest to transform its lazy route module, longer than a `findBy` wait. The integration flows now import
those pages before they run (`c58cdb9`). With that change the test passed alone on 3 cold runs out of 3, and the whole
file passed.

The final local e2e run on pull request C (132 passed, 2 failed) found two more:
- The coach smoke test still expected the version 1 header, though the client now prepares version 2. This was a
  missed test update, now fixed.
- "Every page is titled after its main heading" timed out on a page still loading under the full parallel run.
  It also failed 1 time in 3 on the baseline, so it predates Part 9B. Pull request D moves it to the readiness
  helper.

## 16. Known limitations

- PERF-008: `derive` is about 1.2 s at 100,000 attempts and runs after each answer.
- PERF-013: the plan page's `learnerFacts` takes about 1.2 s at LARGE. It was 4–15% slower than before in the final
  back-to-back A/B run at real size and MEDIUM, a possible small regression that was not explained.
- PERF-014: the cloud snapshot is capped at 5 MiB, about 10,000 attempts.
- Opening a page after start-up fetches its file: a question 89 ms, a project page 60 ms here, against 70 and
  44 ms when everything was preloaded; a project page on the slow mobile profile about 210 ms slower.
- Two tabs changing different fields of the plan or coach settings at the same moment can overwrite each other.
  The sync merge reads and writes all settings, and stories are written as one list.
- The derivation cache's length check sees only appends (E4).
- `scripts/projects.ts`: the rare CI hang's cause is unknown; there is now a watchdog and a diagnostic.
- Roles: leadership content is thin.
- The simulator models scheduling, not memory.
- Browser timings were measured only at today's curriculum size and only on one desktop.

## 17. Owner decisions

Decided by the owner on 2026-12-21 (section 21): coach v2 deployed; 70/30 kept as the default; the complete
history is preserved, the 5 MiB limit and the snapshot format unchanged in this release, with Part 9B.1 recorded;
private hosting stays a future requirement, with no paid service approved; release `v3.10.0`. As written before the
decision:


1. **Coach v2 deployment.** Whether and when to apply the migration and deploy the function (before merging).
2. **The 5 MiB snapshot cap.** Compress, trim, or raise the limit.
3. **The default share.** Keep 70/30 (recommended), or 80/20.
4. **Private hosting.** Which concerns matter, and whether to pay for an option that keeps the deployed app
   private.
5. **Merge order and release.** The recommended order is A, B, C (after the migration and function), then D. The
   suggested version is `v3.10.0`.

Manual acceptance checks stay open. They are not marked passed by automated tests:
- Part 8.3 check X and the cross-device check;
- Part 8.1 checks B, G, 8e and the fresh-browser check;
- Part 6.1 production acceptance;
- macOS lab verification;
- human review.

## 18. Recommendations for Part 9C

- **Fix PERF-008 first.** Derive incrementally on an appended attempt, with a differential test against the full
  derivation, before the curriculum grows past MEDIUM.
- Write items for the 154 single-item essential objectives and the 15 weak mappings
  ([CONTENT_EXPANSION_READINESS.md](CONTENT_EXPANSION_READINESS.md)).
- Add leadership content (mentoring, influence) for the Lead and Staff weights.
- Decide the snapshot cap before learners pass 10,000 attempts.
- Run `perf:startup` at MEDIUM once synthetic content can be built into a browser bundle.

## 19. Deployment and rollback runbook

Deployed on 2026-12-21 in this order (section 21; the record is in [PRODUCTION_CHANGE_SET_9B.md](PRODUCTION_CHANGE_SET_9B.md), "Applied"):

1. Check that `main` has no database or function commits the branch lacks.
2. Apply the migration from the branch tip, and verify.
3. Deploy the function from the branch tip, and verify guide 6.
4. Merge A, B, C and wait for the Pages deploy, then verify version 2.

**Rollback**, in reverse: revert the merges (the client then sends version 1), redeploy the previous function,
then run `supabase/rollback/part9b_coach_v2_down.sql`. Pull requests A, B and D need no production step.

## 20. Exact verification commands

```sh
npm run check                      # typecheck, lint, unit and integration tests, content checks, build
npx playwright test                # e2e (chromium and mobile in CI; msedge locally)
npm run bench -- --suite engine --profile real,medium,large --out <dir>
npm run bench -- --suite engine --profile medium --all-learners --out <dir>
npm run bench -- --suite engine --profile stress --quick --out <dir>
npm run bench -- --suite schedule --profile real --out <dir>
npm run build && npm run perf:startup -- --runs 5
cd projects/cloud-platform-lab/reference && python -m pytest -q -p no:cacheprovider tests
# CI only: test:cloud (pgTAP, function), the infra and infra-record lab jobs
```

## Pull requests and CI

| Pull request | Branch | Base | CI |
| --- | --- | --- | --- |
| A, #7 | `part9b` | `main` | 50640690396: passed |
| B, #8 | `part9b-planning` | `part9b` | 50640694544: passed |
| C, #9 | `part9b-coach-v2` | `part9b-planning` | 50640698275: passed; rerun for this record |
| D, #10 | `part9b-ci` | `main` | 50640703018: failed as expected (the lab's verification record was stale after the labkit change); the record from that run's `infra-record` artifact was committed (`66518e0`); 50645172105: passed |

Before the merge. Every job passed in each run above, `infra` (8 labs), `infra-record`, `cloud`, `projects` and
`check` included; `deploy` is skipped on pull requests. No lab build met a registry rate limit in these runs, so the
new retry was not exercised in CI: its evidence is the earlier failed runs and the safety tests.

## 21. Merge, deployment and release (2026-12-21)

The owner approved the four pull requests, the production migration, the function and guide 6, the 70/30 default
and release `v3.10.0`, on the conditions in their written approval.

### Pre-merge verification

- **Heads.** The heads were the reviewed commits. Two commits were added before the production steps and CI
  passed on them:
  - `3878e94` (A): tests of the 5 MiB behaviour, below;
  - `7d144dd` (C): the runbook's `db push` needs `--remote` in CLI 3.x, which would otherwise have targeted the
    local database.

  `main` had not moved since `0f2887f`. No database or function commit was on `main` and missing from the branch.
- **Integration.** Pull requests A to D, merged locally in a temporary worktree:
  - `npm run check` passed: 2432 tests, content checks and the build.
  - Playwright: 133 passed and 1 failed. The failure was `security.spec.ts`, whose own 5-second helper timed out on
    a concept page still loading the whole curriculum under the full parallel run; it passed 3 times out of 3 alone.
  - That failure led to a measurement: the first open of a concept page went from 72 to 840 ms on the desktop
    (`docs/PERFORMANCE_BUDGETS.md`). This regression was not in the approved report. It is recorded as high-priority
    follow-up work and reported to the owner, not marked accepted.
- **PERF-014.** The behaviour at the 5 MiB limit was checked and three tests were added
  (`tests/unit/syncEngine.test.ts`). A device whose synced history grows past the limit, or whose push the database
  refuses for size:
  - keeps the last valid cloud copy;
  - keeps its own history intact and exportable;
  - leaves nothing pending and pushes nothing again;
  - reports a failure, never success, with the message "Nothing was cut: it stays on this device, and you can export
    it from Settings".

  An older cloud copy restored over newer local answers does not remove them. Two of the three tests fail when the
  size check is removed. No silent loss and no false success were found, so PERF-014 stays open, high priority, as
  Part 9B.1 (`docs/ROADMAP.md`).

### Production

Done before the client merges, from a clean checkout of `7d144dd`. The record is in `docs/PRODUCTION_CHANGE_SET_9B.md`,
"Applied".

1. **Migration.**
   - Only `20261220000000_coach_context_v2.sql` was pending, and it was the only one applied.
   - `push_coach_context` accepts versions 1 and 2 and refuses others.
   - The one stored context (version 1) is preserved.
2. **Function.**
   - `academy-mcp` went from deployment version 5 to 6.
   - Without a token, or with an invalid one, a request gets 401.
   - `get_coaching_guide` returns `guideVersion: 6`.
   - `get_learner_context` still reads the stored version 1 summary (`status: ok`).

No other production change was made. No learner data was written for these checks. The owner's shared context
becomes version 2 at their next sync from `v3.10.0`; until then the stored version 1 summary is served. That
check is the owner's.

### Merges

Each pull request was merged with a merge commit; no squash or rebase was used. Each dependent pull request was
retargeted to `main` only after its parent was merged; its diff was unchanged, because the `main` tree then equalled
the parent branch's. Main CI succeeded after every merge, the Pages deploy included.

| Pull request | Merge commit | PR CI (final head) | Main CI after the merge |
| --- | --- | --- | --- |
| #7 (A) | `a5c805d` | 50677691773: attempt 1 failed in lab 3, attempt 2 succeeded | 50685388939 |
| #8 (B) | `5c14787` | 50677692735 | 50859574239 |
| #9 (C) | `0957656` | 50677692003 (a duplicate run of the same push, 50677692004, was cancelled by the workflow's concurrency rule) | 50861067287 |
| #10 (D) | `6b18861` | 50861185461, after `main` was merged into the branch (`6832d59`) so that CI ran on the combined state | 50868850385 |

Two lab checks failed once each and passed on rerun, on lab code Part 9B did not change:
- **#7, lab 3.** A request reached a terminating version 1 Pod after the rollout.
- **Release commit, lab 4.** Two reads of the same memory-killed container disagreed on its termination reason
  (`Error` and `OOMKilled`).

Both are in the BACKLOG.

### Release

- **Release commit.** `f5075fb` (`APP_VERSION` and `package.json` 3.10.0; `DATA_VERSION` 6).
- **CI.** Run 50875649308: attempt 1 failed in lab 4 (above), attempt 2 succeeded, the deploy included.
- **Tag.** Annotated tag `v3.10.0`; tag run 50890056154 succeeded.
- **GitHub release.** https://github.com/KostasVam/senior-backend-academy/releases/tag/v3.10.0.
- **Live site.** `coach/version.json` reports `appVersion` 3.10.0.

### Live verification

Run from a fresh browser with no learner data and no sign-in:
- a deep link to a question opens it (0.7 to 2.2 s, the first visit included);
- the dashboard, a concept page (1.0 to 2.0 s the first time), a lesson, Today, the study plan and search work;
- Today offers the three plan modes, with the 70/30 mix selected;
- the coach summary is prepared as `sba-coach-context v2` with app 3.10.0;
- no console error and no failed request.

The first run right after the release deploy showed "This content could not be loaded" on the concept page. Three
runs minutes later passed. That run did not log requests, so the cause is not confirmed (BACKLOG).

### Not done

- **Manual checks.** The owner's checks (Part 8.3 X and cross-device; Part 8.1 B, G, 8e and the fresh-browser
  check; Part 6.1 production acceptance), macOS lab verification, and the owner's check that their shared context
  becomes version 2 stay open.
- **Human review.** No human has reviewed Part 9B.
- **Not started.** Part 9B.1, 9C, 9D, 9E and 7C.
