# Flaky tests (Part 7d)

## cloudSync

**Test:** `tests/integration/cloudSync.test.tsx` › conflict review page › "is reachable and says when there is nothing to review".
**Symptom:** it failed once during a full `npm run check` while waiting for the "Sync conflicts" heading. It passed when run alone, and the next full run passed.

### What the test exercises

- `bootApp()` boots the store with a `MemoryAdapter`. There is no IndexedDB, no fetch mock and no sync engine. The scheduler, remote client and engine in `src/app/sync/` are not imported by this test.
- `renderAt('/sync/conflicts')` renders the real route tree. The route element is `page(() => import('@/features/sync/ConflictsPage'))`, a `React.lazy` page (`src/app/router.tsx`).
- `ConflictsPage` renders the `PageHeader` with the heading straight away. It calls `adapter.readForSync()` in an effect, with a `live` guard, and shows "No conflicts" when the list is empty.
- Timing assumptions: both assertions use `findBy*` with the default 1000 ms timeout and real timers. The code involved has no debounce, no timer and no unawaited promise. The `useSyncStatus` store is reset in `afterEach`, and the earlier tests in the file only set that store, so the tests are not coupled by order.

### Evidence

A temporary diagnostic test was used and then deleted. It rendered the same route and recorded the time from `renderAt` until the heading appeared, with a 30 s budget.

| Condition                                                                | Time to "Sync conflicts" heading |
| ------------------------------------------------------------------------ | -------------------------------- |
| File alone, idle machine (3 runs)                                        | 657, 702, 856 ms                 |
| During a full parallel `npx vitest run` (82 jsdom environments, 6 cores) | **3398 ms**                      |

The default `findBy` budget is 1000 ms. The heading took 66–86% of that budget on an idle machine and 3.4 times the budget under full-suite load. In a run like the loaded one, the original test fails.

Then the page module was preloaded with `await import('@/features/sync/ConflictsPage')` before rendering, and the two parts were timed separately:

| Condition                                                              | Preload import | Render to heading | Heading to "No conflicts" |
| ---------------------------------------------------------------------- | -------------- | ----------------- | ------------------------- |
| 30 loop runs in the worktree, the first ones alongside two full suites | 3–17 ms        | 456–586 ms        | 27–77 ms                  |
| During full suites (main checkout and worktree)                        | 3–8 ms         | 526–586 ms        | 36–48 ms                  |

Once the page is preloaded, the time from render to heading is about 0.5 s and hardly changes with load. Most of it is fixed: React 19.3.1 holds back the reveal of a resolved Suspense boundary by `FALLBACK_THROTTLE_MS = 300` (`react-dom-client.development.js`), and `React.lazy` still suspends once even when its module is already loaded. The part that grows under load is the first dynamic import. On a cold import, Vite transforms `ConflictsPage` and its graph (`app/sync/resolve`, `domain/sync/merge`, `canonical`, `settings`, `ui/primitives`) inside the test worker, and that work competes with the other workers for CPU.

### Root cause and classification

**Test-only timing problem caused by test-environment load.** The 1000 ms `findBy` window covered two things: rendering the page, and the cold transform and import of a lazily loaded route chunk. The transform time has no bound under CPU contention. A slow transform made the test fail although the page behaved correctly.

**Not a product defect.** No synchronization code runs in this test. The page's only asynchronous step, `readForSync`, has a `live` guard that drops results after unmount. Nothing in this test's path can produce a wrong conflict decision or lose data. **No release blocker.**

### Fix

In `tests/integration/cloudSync.test.tsx`, the test now runs `await import('@/features/sync/ConflictsPage')` after `bootApp()` and before `renderAt(...)`. A comment explains why.

- The variable work is now a separate step that the test awaits. This step has no `findBy` deadline and is limited only by the suite's 30 s `testTimeout`.
- The `findBy` assertions keep the default 1000 ms timeout. They now cover only the render, measured at 456–586 ms across all runs with or without load. That time is mostly React's fixed 300 ms throttle.
- No timeout was raised, no retry was added and no assertion was removed. The route still goes through its own `React.lazy` entry in the real router, so the test still checks that `/sync/conflicts` is wired up.

### Verification

Verification ran in the stable worktree copy, `C:\Users\vamva\Projects\sba-wt`, with the test file identical to the main checkout. The main checkout was unsuitable: other agents were editing `src/content` during the investigation. A half-written content file (`spring-hibernate/transactions.ts`, unterminated string) made 6 loop runs fail in the transform step, and `handbook.test.ts` failed on content in progress. Neither failure is related to this test.

- File loop: 30/30 runs passed. Each run executed `cloudSync.test.tsx` (8 tests) together with the diagnostic test. The first runs overlapped two concurrent full suites.
- Full `npx vitest run` while the loop was running: 2/2 passed (1601/1601, diagnostic included).
- Full `npx vitest run` after removing the diagnostic, 3 runs in a row: 3/3 passed, 1600/1600 each (59–75 s).

### Related observation, not fixed here

In one loaded full run before the fix, `tests/unit/exercise.test.ts` failed with `HookTimeoutError: Hook timed out in 10000ms` in `beforeAll(() => testContent())`. That hook loads the whole content bank under the same CPU contention, so this is the same class of load-dependent timing. It did not recur in the 5 later full runs. It is listed here for follow-up and was out of scope for this change.

## Firefox Code Lab isolation

**Tests:** `tests/e2e/isolation.spec.ts` and `tests/e2e/security.spec.ts`, Firefox project only. They failed intermittently in full Playwright runs and passed when run alone. Observed: once in the Part 7.0 closing run, and twice in one full run on 2026-12-12: `isolation.spec.ts:95` (learner test function, service worker allowed) and `security.spec.ts:159` (external links).

**Symptom.** Every failure was `page.goto: NS_ERROR_CONNECTION_REFUSED` at the first navigation of the test, before any learner code ran. Tests before and after it in the same run reached the same server.

**Evidence.**

- `playwright.config.ts` started `vite preview --port 4173` and used `baseURL: http://localhost:4173`.
- A probe on this machine (Windows 11, Node 24) started `vite preview` the same way. `netstat` showed it listening only on `[::1]:4173`. `curl http://127.0.0.1:4199/` was refused, while `curl http://[::1]:4199/` returned 200.
- So a connection refusal while the server is up means the browser connected to 127.0.0.1. Firefox resolves `localhost` itself and can pick the IPv4 loopback address. Chromium (Edge) did not fail this way in any run.

**Root cause.** Test-environment instability. The preview server listened on one loopback address, and the browser sometimes used the other.

**Classification.**

- **Isolation and the sandbox: not involved.** The refusal happens before the page loads. The isolation assertions themselves (16 blocked routes, no request leaves the origin) never failed.
- **Security isolation defect: none.**
- **Synchronization defect: none.**

**Fix (test infrastructure only).** `playwright.config.ts` now starts `vite preview --host 127.0.0.1` and uses `http://127.0.0.1:4173` for `baseURL` and the readiness URL. Server and browser then agree on one address. No timeout, retry or assertion changed.

**Verification.** After the fix, three consecutive full `npx playwright test` runs in a clean worktree, on a busy machine with Maven and PGlite jobs running in parallel: 89 passed and 6 skipped each time (Chromium and Firefox), and no connection error. Before the fix, the same full run had 2 Firefox failures. This is a small sample: the failure was intermittent, so three clean runs show the mechanism is gone but do not bound its former rate.
