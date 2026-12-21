# Performance audit (Part 9B, P9B.1)

Date: 2026-12-20. Baseline: `main` at `0f2887f` (v3.9.0). STRESS (500,000 attempts) was run after the changes, in quick mode. Machine for every number here: Intel i5-8600K (6
cores), 32 GB, Windows 11, Node 24.14, Microsoft Edge for the browser runs. One machine, so the numbers
compare before and after; they are not a promise for other devices.

**How to read a finding.**
- **Measured** means a benchmark or a browser run showed it.
- **Confirmed** means the code shows it but nothing timed it.
- **Suspected** means it is plausible and unverified.
- **Rejected** means it was measured and is not a problem.

Budgets and the before/after tables are in [PERFORMANCE_BUDGETS.md](PERFORMANCE_BUDGETS.md); the report is
[PART9B_REPORT.md](PART9B_REPORT.md).

## Where data lives and where it is computed

```mermaid
flowchart LR
  subgraph Authoritative
    IDB[(IndexedDB per profile:<br/>attempts, events, sessions,<br/>item state, settings, sync records)]
    Cloud[(Supabase snapshot,<br/>optional, 5 MiB)]
    Src[[Content sources<br/>src/content/**]]
  end
  subgraph Build
    Meta[virtual:content-meta<br/>start-up metadata]
    Bodies[virtual:content-bodies<br/>one chunk per source file]
    Cat[coach catalogue<br/>dist/coach/**]
  end
  subgraph "Derived (never stored)"
    Derive["derive()<br/>evidence, SRS, mastery"]
    Idx["indexes (WeakMap)<br/>by item, concept, lesson"]
    Plan["planForDay()<br/>deriveShared, 2 entries"]
    Views["Concepts, Foundations,<br/>analytics, Test Out"]
    Coach["coach context v1/v2"]
  end
  Src --> Meta & Bodies & Cat
  IDB <--> Store[(Zustand store)]
  Cloud <-. sync .-> IDB
  Meta --> Store
  Bodies -. loadItems per route .-> Store
  Store --> Derive --> Idx --> Views
  Derive --> Plan --> Views
  Derive --> Coach -. consent .-> Cloud
```

The only sources of truth are IndexedDB (and its cloud copy) and the content sources. Everything in the
"Derived" box is recomputed from them. Caches are keyed on the identity of their inputs (the content object,
the attempts array, the time and the settings) and are dropped with them; none is written to storage.

## Findings

| Id | Where | Finding | Status | Evidence | Fix | Result |
| --- | --- | --- | --- | --- | --- | --- |
| PERF-001 | `src/content/repository.ts`, `src/app/router.tsx`, `src/app/background.ts` | Every page with an item body (a question, a session, a lesson, a lab) loaded all content, and so did a background prefetch after start-up. | Measured | Cold load of a question: 251 requests, 3,808 KiB of JS, usable after 1,399 ms | Item-scoped loading (`loadItems`), with one chunk per source file, deduplication, one retry and a version check (`ContentVersionError`). The background prefetch covers only active sessions' questions. | 113 requests, 714 KiB, 700 ms |
| PERF-002 | `src/domain/concepts/next.ts` | `conceptActions` rebuilt the set of recently answered items from the whole history once per concept: O(concepts × attempts) in every "all concepts" view. | Measured | CPU profile at LARGE: 57% of the time | The set is built once per history (`indexes.ts`). | Concepts page at LARGE: 9.6 s → 113 ms |
| PERF-003 | `src/domain/concepts/states.ts`, `next.ts` | `conceptState` filtered all lessons and study events once per concept. | Measured (in PERF-002's views) | Same profile | Lessons and events indexed by concept, once per input array | Included above |
| PERF-004 | `src/domain/plan/daily.ts` | `planForDay` re-derived the whole history before the day on every call, and it is called after every answer, from Today and from the plan page. | Measured | `planForDay` at LARGE: 10.7 s, and 9.0 s again on the same day | `deriveShared`: the derivation of the history before the day is reused while the same attempts (same objects, same order), content, settings and time are passed. Two entries. | 1.23 s; 129 ms again on the same day |
| PERF-005 | `src/domain/coach/context.ts` | The coach context derived twice and computed every concept's state three times. | Measured | 28.9 s at LARGE | It uses the shared derivation and the indexes. | 1.98 s at LARGE |
| PERF-006 | `src/domain/concepts/foundations.ts` | The prerequisite order picked the next concept with a linear scan: quadratic in the number of concepts. | Measured | `foundationsOverview` 9.9 s at LARGE | Kahn's algorithm with a heap; the same order (tested). | 146 ms |
| PERF-007 | `src/domain/analytics/evaluation.ts` | Independent answers were found by filtering the history once per item. | Measured | `conceptAnalytics` 262 ms at LARGE | Grouped once (`independentByItem`) | 92 ms |
| PERF-008 | `src/domain/replay.ts` | `derive` classifies the history more than once (evidence, mastery, reviews). | Measured, **not fixed** | About 55 ms at today's size (10,000 attempts; an A/B run gave 56 ms before and after, so Part 9B did not slow it), 1.0–1.3 s at LARGE (100,000), 7.7 s at STRESS (500,000) | Deferred: the derivation runs after the answer is shown (`useDeferredValue`), so feedback does not wait for it. Classifying once would mean changing four modules for a cost that is below the budget at real sizes. | Open; see the budget table |
| PERF-009 | `vite.config.ts` (`virtual:content-meta`) | Start-up metadata holds every item. | Measured | 565 KB today, 2.7 MB at MEDIUM; parsed and indexed in 43 ms at LARGE (Node) | Not split. The plan split it only if this mattered at LARGE; it does not yet. | Open, watched |
| PERF-010 | `src/app/search.ts` | Search scans a flat index on each query. | Rejected | 5 queries take 42 ms at LARGE (about 8 ms each), within the 200 ms budget | None | — |
| PERF-011 | `src/app/store.ts` | A new session was written only after a 300 ms debounce, so a reload right after starting a session lost it. A bug as much as a performance issue. | Measured (e2e, at baseline too) | `tests/e2e/loading.spec.ts` failed at baseline | New sessions are written at once; edits stay debounced | Fixed |
| PERF-012 | `src/app/store.ts`, `src/app/crossTab.ts` | With sync off, a second tab kept the old state after an import or reset, and could write it back. | Confirmed (code), then reproduced in e2e | `tests/e2e/tabs.spec.ts` | Tabs tell each other (BroadcastChannel; profile and kind only) and re-read storage | Fixed |
| PERF-013 | `src/domain/studyPlan/facts.ts` | `learnerFacts` is linear in the history and is computed when the plan page opens. | Measured, not fixed | 1.1 s at LARGE, 50 ms today | None in Part 9B | Open |
| PERF-014 | Export and sync | The cloud copy is limited to 5 MiB. A history of 10,000 attempts exports to 4.4 MB. | Measured | Benchmark `export` size; behaviour past the limit tested in `tests/unit/syncEngine.test.ts` (the last cloud copy kept, the device history intact, nothing pending or pushed again) | Owner decision 2026-12-21: keep the complete history; no change in `v3.10.0`; Part 9B.1 | Open, high priority (Part 9B.1) |
| PERF-015 | Item-scoped loading | Opening a question, lesson or project page after start-up now fetches its chunk. Before, the content was already in memory because the start-up prefetch had loaded it. A fixed ~300 ms of the first measurement was React holding back the reveal of the route's Suspense fallback; the loaded items are now shown in a transition. | Measured | After start-up: a question 70 → 348 ms, a lesson 50 → 337 ms in the first measurement; question 89 ms and lesson 51 ms (before Part 9B: 70 and 50 ms) after the transition fix (desktop, unthrottled) | Reduced; the rest is accepted: start-up and the first question are much faster, the first open of other pages is slower than when everything was preloaded. Measured on 2026-12-21, before the merge: the first open of a page that loads the whole curriculum is the largest case, a concept page 72 → 840 ms on the desktop (19.8 → 22.3 s on the slow-mobile profile); search, opened after it, was unchanged (50 → 47 ms). | See PERFORMANCE_BUDGETS.md; follow-up in BACKLOG.md |
| PERF-016 | Memory | The engine caches hold up to two derivations and per-array indexes. | Measured | Browser heap after start-up 24.6 → 8.2 MiB (bodies are no longer loaded); after studying it is the same as before (about 26 MiB). Node benchmark process heap after the whole suite is higher (MEDIUM 383 → 838 MB), because the suite keeps every input alive between operations. | Bounded caches (two entries; WeakMaps keyed on arrays that the store replaces) | Watched |

## Equivalence

No finding was fixed by changing what the engine concludes. The differential tests
(`tests/unit/engine/differential.test.ts`) compare the new functions with frozen copies of the Part 9A ones
(`tests/unit/engine/frozen/`) on seeded and adversarial histories:
- states, reasons, actions and their order;
- retention, limitations, diagnostic results and Test Out outcomes;
- the prerequisite order.

They require exact equality. The caches recognise a history by the identity of its attempts array (the
shared derivation also compares a new array element by element); a history edited in place, in the same array,
would not be seen. The store never edits arrays in place (it replaces them), so this is a guard
against a future misuse, recorded rather than fixed (review finding E4).

The operation-count guards (`tests/unit/engine/operationCounts.test.ts`) fail if an
"all concepts" view reads the history once per concept again. They are checked to fail on the frozen Part 9A
code.
