# Implementation plan (Part 3)

This file tracks the Part 3 work: what each package changes, what it depends on, how it is
accepted, and where it stands. A package is **done** only when its acceptance checks have
run and passed. A user interface on its own does not make a package done.

Status values: `todo`, `in progress`, `done`, `blocked` (needs the owner's decision).

Baseline: commit `6950b78` (the commit the Part 3 review was based on). It was confirmed
as `origin/main` when the work started on 2026-12-07.

## Findings reproduced against the baseline

| # | Finding | How it was reproduced | Result |
|---|---|---|---|
| F1 | Learner Python can make network requests | A probe exercise run in the production build (Playwright, `scratchpad/probe.mjs`) called `js.fetch`, `XMLHttpRequest`, `EventSource`, dynamic `import()`, `new Function`, and a nested `Worker` | **Confirmed.** Six requests reached `example.org`. The README's claim "nothing you type leaves the tab" was false |
| F2 | Learner Python can reach same-origin storage | The same probe opened `indexedDB`, `caches` and `navigator.storage.getDirectory()` | **Confirmed.** All three were reachable, so learner code could read or change saved progress |
| F3 | Package loading is possible | `pyodide_js.loadPackage('micropip')` and `pyodide.http.pyfetch` | **Confirmed** (both calls were accepted) |
| F4 | Expected values are evaluated in the learner's namespace | Reading `PYTHON_HARNESS`: `eval(c['expect'], ns)` runs after the learner's code, in the same dict | **Confirmed** by reading the code: a solution that defines a name used in an expectation, or patches `builtins`, changes the expected value |
| F5 | Equality is the learner's `__eq__` | `ok = bool(got == want)` | **Confirmed**: an object whose `__eq__` always returns `True` passes every case |
| F6 | Output is buffered without limit | `io.StringIO()` collects everything and is truncated only at the end | **Confirmed** |
| F7 | Timestamps lose fractional seconds | `cellText` formats a `Date` to whole seconds | **Confirmed** by reading the code: `10:00:00.1` and `10:00:00.9` compare equal |
| F7b | Timestamps are shifted by the machine's time zone | Running PGlite's default parsers in Node with `TZ` set to another zone (`scratchpad/pg-parsers.mjs`) | **Confirmed**: `timestamp` values are read as local time, so the displayed time depends on the learner's zone, and two values can collide at a daylight-saving change. Fixed in P0.3 by never converting values |
| F8 | Reset leaves session state behind | `RESET` drops only the `lab` schema | **Confirmed** by reading the code: settings, temporary tables, prepared statements and objects in other schemas survive into the next run, including the reference run |
| F9 | Concurrent requests interleave in the SQL worker | `onmessage` is `async` with no queue | **Confirmed** by reading the code. The UI disables its buttons while busy, but the client did not serialise calls |
| F10 | Large result sets are sent whole to the page | `runSql` returns every row | **Confirmed** |
| F11 | Lint warnings | `npx oxlint` | **Confirmed**: `set-state-in-effect` in `DesignEditor.tsx` and `ItemTools.tsx`. A full run showed 14 warnings in all |
| F12 | The README shows old counts | README against `npm run content:report` | **Confirmed**: the README said 614 questions, 640 items and 18 formats. The content has 648 questions, 674 items and 17 formats in use. The 34 drills and low-level design questions had been added without updating the counts, and the README still said 54 open questions were draft (64 are) |
| F13 | The answer-length cue | `docs/COVERAGE.md` | To be measured in P0.6 |

## Priority 0: correctness and trust

### P0.1 Code Lab execution security (`done`)
- **Changes:**
  - A Content Security Policy is added to the production `index.html` as a meta tag: `connect-src 'self'`, `script-src 'self' 'wasm-unsafe-eval'`, and `worker-src 'self' blob:`.
  - Workers are started from a `blob:` wrapper, so they inherit the page's policy. A worker loaded from its own URL takes its policy from HTTP headers, and GitHub Pages cannot set those.
  - After an engine has started, the worker removes its network, storage and nested-worker APIs from its global scope.
  - The client runs one request at a time per engine. Captured output and returned rows are capped.
- **Acceptance:**
  - A Playwright test runs the network and storage probe against the production build, with the service worker blocked and with it allowed. No request leaves the origin and no storage API is reachable.
  - Unit tests cover the client queue, the timeout, recovery after termination and the output caps.
- **Limits to document:**
  - The policy is a meta tag. It cannot set `frame-ancestors` or reporting.
  - A browser that does not apply the page's policy to `blob:` workers relies on the removal of the APIs alone.
  - Same-origin requests remain possible, because the engines must load the site's own files.
- **Result:**
  - Before: the probe reached `example.org` six times, and storage was open.
  - After: all 13 probe routes report `blocked`, and no request leaves the origin, with the service worker blocked or allowed (`tests/e2e/smoke.spec.ts`).
  - `pyodide.http` is imported when the engine starts, before the APIs are removed. The worker was checked for references it might still hold. In the worker, `pyfetch`'s bound `fetch` is `None` and `pyxhr` fails. Both are now part of the probe.
  - The same probe was run against the live site after the deploy, and nothing was reached.
  - A sweep of every route in the production build shows no policy violations and no console errors. To get there, zod's `eval` feature probe was switched off (`jitless`), and the inline theme script was moved to `public/theme.js`.
  - Offline use still works: the SQL engine runs offline once it has been used, and an engine that was never used fails with the documented message.
  - Unit tests: `tests/unit/engine.test.ts`.
  - The limits above are documented in `README.md` and `SECURITY.md`.

### P0.2 Python grading correctness (`done`)
- **Changes:**
  - Expectations are parsed with `ast.literal_eval` in trusted code before any learner code runs. The validator enforces that every expectation is a literal.
  - Comparison is strict by type and does not call the learner's `__eq__`. Floats use a tight tolerance.
  - Harness helpers are bound outside the learner's namespace.
  - `builtins`, `sys.stdout`, trace hooks and modules imported by the learner are restored before each run.
  - Output is capped as it is written. Shown values use `reprlib`.
  - Exercises gain negative solutions that CI must reject.
- **Acceptance:** unit tests and `content:exercises` show that the following fail:
  - shadowing an expected name, patching `builtins`, an always-equal object, a wrong return type, and state carried over from the previous run;
  - every negative solution.
- **Depends on:** P0.1 (the worker lifecycle).
- **Result:**
  - `tests/unit/pythonHarness.test.ts` (15 tests, real Pyodide).
  - All 13 exercises have 5 negative solutions each (65 in all), and 34 hidden cases were added for edges that the prompts specify. `content:exercises` rejects every negative.
  - Edges that the prompts leave open were deliberately not tested, for example a negative `k` in `top_k` and an empty `ratios` in `allocate`.

### P0.3 SQL grading correctness (`done`, with one change of approach)
- **Changes:**
  - Values are compared by PostgreSQL's own text output (identity parsers), so precision is never lost. Canonical forms:
    - timestamps keep their fractional seconds, and `timestamptz` is converted to UTC;
    - numeric values have trailing zeros removed;
    - JSON is parsed and written with sorted keys;
    - booleans and arrays get canonical forms.
  - The reset now uses `DISCARD ALL` and `RESET ALL`, drops every non-system schema, and restores the output settings.
  - ~~Reference results are computed at build time and stored in a generated file.~~ **Changed:** the reference still runs live, but only after the full reset, and before the learner's statements on each data set. Learner state therefore cannot reach it (a unit test deletes the rows in one submit and checks the next). A stored result would also have to be regenerated whenever PGlite's output changes, which is a second source of truth for no gain.
  - Exercises can have several datasets and negative solutions.
- **Acceptance:**
  - Unit tests run against real PGlite for fractional timestamps, time zones, numerics, NULL, JSON and JSONB, arrays, booleans, and leftover session state.
  - CI rejects every negative solution.
- **Depends on:** P0.2 (shared schema changes for negative solutions).
- **Result:**
  - `tests/unit/sqlEngine.test.ts` (11 tests, real PGlite) and the `canonicalCell` tests in `tests/unit/exercise.test.ts`.
  - The reset sends `DISCARD ALL` on its own, because a multi-statement call runs as one transaction and `DISCARD ALL` refuses to run inside one.
  - All 16 exercises have 5 negative solutions each (80 in all) and 17 hidden data sets. Each data set rejects at least one negative.
  - **Known gap:** a mistake that depends on the order of tied rows can pass by luck. For example, keyset paging without an `id` tie-breaker returns ties in index order on PGlite. The grader cannot detect this without a randomised plan.

### P0.4 Lint warnings (`done`)
- All 14 warnings were fixed in the code, and no rule was disabled:
  - state that follows a prop is now adjusted during render, not in an effect (`ItemTools`, `DesignEditor`, `Shell`);
  - the latest hotkeys are kept in a layout effect;
  - non-component exports were moved to their own modules (`stripMarkdown.ts`, `confidenceKeys.ts`, `RouteFallbacks.tsx`);
  - an unused catch binding and a needless escape were removed.
- `npm run lint` now runs `oxlint --deny-warnings`, so a new warning fails CI.

### P0.5 Accurate inventory (`done`)
- **Changes:**
  - Counting rules are written down in `docs/CONTENT_GUIDE.md`.
  - README statistics become machine-managed (`<!-- stats:start -->` ... `<!-- stats:end -->`) and are generated by `content:report`.
  - CI fails when `docs/COVERAGE.md` or the README statistics are stale.
- **Result:**
  - `npm run content:report -- --check` runs in CI.
  - The prose in the README no longer repeats counts.
  - `docs/COVERAGE.md` no longer carries a date, so regenerating unchanged content changes nothing.
  - The README now says that `reviewed` means a second reading, not a guarantee.

### P0.6 Content quality metrics (`done`)
- **Changes:**
  - The report adds: how often the correct option is the longest, the distribution of correct positions, the share of options with absolutes, and repeated option texts.
  - The worst cues are fixed in the questions themselves.
- **Measured** (first run of the new report):
  - The correct option is the longest in 47% of single-choice questions (chance is 25% to 33%). It is at least 25% longer than every other option in 33 questions.
  - In 79% of multiple-choice questions, the correct options are longer on average than the wrong ones.
  - Absolute words appear in 20% of wrong options and 23% of correct ones, so they give no cue.
  - No option text is repeated across three or more questions.
  - In authored order, the correct option comes first in 162 of 199 single-choice questions. Every mode that shows choice questions shuffles the options (the mock interview, which does not, uses open questions only), so learners never see this order.
- **Fixed:**
  - The 33 questions with a clearly longer correct option were rewritten. Each correct option was trimmed, with the detail moved into its rationale, or the wrong options were given comparable, specific and still wrong detail, or both. No answer key changed.
  - "Correct option is the longest" fell from 47% to 35%, and "clearly the longest" from 33 questions to 0.
  - The validator now warns about a clearly longer correct option, so the cue cannot return unnoticed.
  - The edits were made by a model and then read in full by a second model, with one wording corrected (GCM nonce reuse). Neither reading is independent verification. The items keep their earlier review status, because their keys and the facts they test are unchanged.
- **Multiple choice (done in P0.8):**
  - Correct options longer on average: 79% before, 32% after.
  - Longest option correct: 57 of 71 before, 27 after, against about 36 expected by chance.
  - 56 questions were reworded, with every new option checked against a source. No key changed.
  - Details, the slight reverse tendency that remains, and how to read the figures: `docs/verification/multi-select.md`.
  - The report now also shows the median length ratio and the longest-option count with its chance level.

### P0.7 Review provenance (`done`)
- **Changes:**
  - `ReviewSchema` is extended with optional checks: key, distractors, explanation, rubric, references, claims against sources, compiled, executed, output verified, versions. It also gains a content fingerprint and limitations. Existing entries keep their meaning.
  - Validation rejects inconsistent claims: `compiled` without code, `reviewed` with no checks, or a fingerprint mismatch.
  - History is not upgraded: older entries keep their method as recorded.
- **Result:**
  - `ReviewSchema` gains optional `checks`, `by`, `fingerprint` and `limitations`. All 780 existing records (648 questions, 16 designs, 10 incidents, 29 exercises, 77 primers) validate unchanged.
  - `checkReview` enforces the rules, with tests in `tests/unit/review.test.ts`.
  - `npm run content:fingerprint -- <id>` prints the value to record. Primers are named `primer:module/subtopic`.
  - The question feedback shows who reviewed an item, what was checked and what was not covered, when these are recorded.
  - No existing item was promoted.

### P0.8 Outstanding content verification (`done`)
- **Scope** (recounted before starting): 76 draft primers and 64 draft open questions, including the 10 low-level design questions, in eight domain batches.
- **Method:**
  - One agent per batch listed each item's claims, checked them against primary sources, corrected the content and wrote a record in `docs/verification/batch-N-*.md`.
  - The coordinator read every report, fetched sources again to spot-check claims, and accepted or rejected corrections, as recorded in each file's "Coordinator check".
  - Each batch is a separate commit that passed `npm run check` on its own tree, built in a separate worktree.
- **Result:**
  - At the end of the batches, 136 of the 140 items were `reviewed` by a second model, each with checks, limitations and a fingerprint, and four stayed `draft`.
  - The closure check settled two of the four:
    - `spring-web-008` is `reviewed`. Its JWK refresh, outage and issuer-selection claims were confirmed by an integration test against a stub identity provider on Spring Security 6.5.11 and 7.2.0 (`docs/verification/evidence/spring-web-008/`).
    - `architecture-ddd/design-principles` is `reviewed`. Its definitions were checked against Martin's 1996 articles and Liskov and Wing (1994).
  - Two stay `draft`: `design-patterns/creational-structural` and `design-patterns/behavioral`. Their Gang of Four definitions could not be checked, because the book was not reachable. This is accepted, and is not a release blocker.
  - No item is `verified`.
- **Low-level design:**
  - All 10 Java listings were compiled and run on JDK 21 against recorded scaffolding, with tests of behaviour and invariants.
  - Running them found and fixed real defects:
    - a circuit breaker reclosed by a late success;
    - a token bucket reading the clock outside `compute`;
    - a loader that stranded waiters on an `Error`;
    - a rule that excluded itself;
    - null handling;
    - missing members.
  - The coordinator re-ran three of them from the repository text.
- **Coordinator corrections to agent output:**
  - A batch weakened a documented Hibernate fact (in-memory pagination with fetch joins); this was restored from the 6.6 guide.
  - `method: 'executed'` on primers without code was changed to `docs`.
  - A phi accrual claim resting on a search summary was checked against the original report.
  - The version-checked `UPDATE` shape was corrected from the Hibernate guide.
  - Fencing was sourced to PostgreSQL 26.3.
- **Resume point:** nothing outstanding in P0.8. The remaining unverified claims are listed in each batch file's "Unverified" section. The two draft primers can be raised once someone checks them against the Gang of Four text.

> **Part 4 is planned and tracked in `docs/PART4_PLAN.md`.** Its learning-science rationale is in `docs/LEARNING_SCIENCE.md`. This file stays the record of Parts 1 to 3.

## Priority 0 closure (accepted by the owner on 2026-12-07)

Priority 0 is closed. These limitations are accepted and stay documented. They are not release blockers:

- **Residual answer-length bias.** It is measured in `docs/COVERAGE.md` and explained in `docs/verification/multi-select.md`. Answers are not changed only to make the statistics symmetrical.
- **Grading is not tamper-proof.** Grading runs in the browser and can be changed by the learner.
- **Code Lab isolation limits**, as documented in `SECURITY.md`.
- **One historical commit does not build on its own** (`becb592`; see "Commit history note"). History is not rewritten.
- **Some references were not independently verified.** Each batch file in `docs/verification/` lists them under "Unverified".

All verification metadata, fingerprints and regression tests stay in place.

## Release baseline: v1.0.0 (2026-12-07)

- **Tag:** `v1.0.0` on commit `bada93a`. The GitHub release is "v1.0.0 — Interview Academy", and its notes list the features, the inventory, the verification status and the known limitations.
- **Checks at the baseline:**
  - the main branch is clean;
  - `npm run check`: type checking, lint, 873 tests, content validation with 0 errors and 0 warnings, and the build;
  - Code Lab verification: 29 exercises with their wrong solutions;
  - snippet execution with `--no-skip`: 60 passed, 0 skipped;
  - 9 Playwright tests, including export and import, Code Lab isolation and third-party notices;
  - the generated reports are up to date;
  - CI and deploy succeeded, and the live site was probed.
- **Inventory:** 674 items (648 questions, 16 designs, 10 incidents), 29 Code Lab exercises, 77 primers and 126 flashcard concepts. Two primers are draft.

## Release baseline: v2.0.0 (2026-12-08)

The second stable baseline, after Parts 4, 5 and 5.1. What it contains, how it was verified
and what remains are in `docs/PART5_1_REPORT.md`; the organised backlog is in
`docs/BACKLOG.md`, and preparation for Part 6 in `docs/PART6_READINESS.md`.

## Superseded Part 3 backlog

The Part 4 and Part 5 specifications replace the order of the unfinished Part 3 backlog. Each feature below now belongs to exactly one part, so that nothing is built twice.

| Former Part 3 item | Now in | Under |
|---|---|---|
| Interview relevance metadata | Part 4 | Interview relevance |
| Goal-oriented tracks (extending the accelerated track) | Part 4 | Goal-oriented learning tracks |
| Roadmap fixes: misconception attribution, coverage of items that are not questions, sequencing | Part 4 | Roadmap improvements |
| Concept registry and prerequisites (the concept-level part of the Concept Explorer, reading metadata) | Part 4 | Concept registry and prerequisites |
| Active recall and teach-back | Part 4 | Active recall |
| Competency evidence | Part 4 | Multidimensional mastery |
| (new in Part 4) | Part 4 | Adaptive learning; daily learning plans |
| Concept Explorer as a full feature | Part 5 | Concept Explorer |
| Six visualizers (Kafka consumer groups, delivery semantics, transactions, locks and deadlocks, thread interleaving, outbox) | Part 5 | Interactive Engineering Visualizers |
| System Design Lab workflow and ADRs | Part 5 | System Design Studio |
| Incident evidence | Part 5 | Production Incident Lab |
| Expansion and polish | Deferred | No new features or question banks before the Part 4 curriculum and concept mapping audit (P4.1) |

**Ownership.** Part 4 owns:
- the concept model;
- the learning architecture (mastery, recall, adaptive sequencing, plans);
- the integration contracts that Part 5 builds on: how a visualizer, the studio or the incident lab links to concepts and records evidence.

Part 5 consumes these contracts and does not define its own concept or mastery model. `docs/NEXT_PHASE.md` maps each feature to the systems that already exist.

## Commit history note

Commit `becb592` ("Remove the answer-length cue from 33 questions") does not build on its own. Its `src/content-tools/validate.ts` imports `./fingerprint`, which was only added in the next commit, `e6ceb5c`. CI ran on `e6ceb5c` and passed, and every later commit builds. History is not rewritten. If you bisect, skip `becb592` (`git bisect skip`).

From now on, `npm run check` runs on the exact tree of each commit before it is made.

## Licensing (decided by the owner on 2026-12-07)
- Code and tooling: MIT (`LICENSE`).
- Educational content: CC BY-NC-SA 4.0 (`LICENSE-CONTENT.md`). That file defines what counts as content, because much of it is TypeScript data.
- Third-party notices: generated at build time into `third-party-notices.txt` by the `thirdPartyNotices` plugin. The engine licenses that npm packages do not ship are kept in `build/licenses/`. An e2e test checks that the file is published.

## Unresolved issues and owner decisions
- **Isolation limit:** if the page's policy cannot be enforced in workers on some browser, the remaining options are:
  1. a host that sends headers (`Content-Security-Policy` on worker scripts, and `Cross-Origin-Embedder-Policy`);
  2. running engines in a sandboxed cross-origin iframe;
  3. accepting the documented limit.

  Any of these needs the owner's approval. The host will not be changed without it.
