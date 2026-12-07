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
| F12 | The README shows old counts | README against `npm run content:report` | To be checked in P0.5 |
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
  - After: all 11 probe routes report `blocked`, and no request leaves the origin, with the service worker blocked or allowed (`tests/e2e/smoke.spec.ts`).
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

### P0.5 Accurate inventory (`todo`)
- **Changes:**
  - Counting rules are written down in `docs/CONTENT_GUIDE.md`.
  - README statistics become machine-managed (`<!-- stats:start -->` ... `<!-- stats:end -->`) and are generated by `content:report`.
  - CI fails when `docs/COVERAGE.md` or the README statistics are stale.

### P0.6 Content quality metrics (`todo`)
- **Changes:**
  - The report adds: how often the correct option is the longest, the distribution of correct positions, the share of options with absolutes, and repeated option texts.
  - The worst cues are fixed in the questions themselves.

### P0.7 Review provenance (`todo`)
- **Changes:**
  - `ReviewSchema` is extended with optional checks: key, distractors, explanation, rubric, references, claims against sources, compiled, executed, output verified, versions. It also gains a content fingerprint and limitations. Existing entries keep their meaning.
  - Validation rejects inconsistent claims: `compiled` without code, `reviewed` with no checks, or a fingerprint mismatch.
  - History is not upgraded: older entries keep their method as recorded.

### P0.8 Outstanding content verification (`todo`)
- **Scope:** 76 draft primers, 54 draft open questions, and 10 low-level design questions (compile the Java sketches or label them as pseudocode).
- **Method:** cheaper agents check against primary sources, and the results are verified independently. An item is promoted only for the dimensions that were actually checked.

## Priority 1: learning effectiveness (`todo`)
- Interview relevance metadata.
- Goal-oriented tracks (extending the accelerated track).
- Roadmap fixes: misconception attribution, coverage of items that are not questions, sequencing.
- Concept Explorer built on the primers.
- Reading metadata.
- Active recall and teach-back.
- Competency evidence.

## Priority 2: interactive learning (`todo`)
- Six visualizers, one at a time: Kafka consumer groups, Kafka delivery semantics, database transactions, locks and deadlocks, thread interleaving, transactional outbox.
- Then the System Design Lab workflow and ADRs, and incident evidence.

## Priority 3: expansion and polish (`todo`)

## Unresolved issues and owner decisions
- **Project license:** not chosen. The options will be presented for approval.
- **Isolation limit:** if the page's policy cannot be enforced in workers on some browser, the remaining options are:
  1. a host that sends headers (`Content-Security-Policy` on worker scripts, and `Cross-Origin-Embedder-Policy`);
  2. running engines in a sandboxed cross-origin iframe;
  3. accepting the documented limit.

  Any of these needs the owner's approval. The host will not be changed without it.
