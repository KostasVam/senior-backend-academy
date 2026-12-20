# Performance

How start-up works, how it is measured, and the results. Part 5.1 (P5.1.1) changed start-up
from loading every content file to loading compact metadata; the details of that change are in
`docs/PART5_1_PLAN.md`.

## How start-up works

1. The page loads the application shell (`index-*.js`, about 170 KiB gzip) and the start-up
   content: the generated metadata of questions, designs, incidents, exercises, lessons and
   primers (`virtual:content-meta`, about 70 KiB gzip) and the small content kinds whole
   (concept registry, foundations, paths, comparisons, glossary, handbook index, visualizer
   entries, tracks, flashcards).
2. Stored progress is read from IndexedDB and replayed against the metadata. The metadata is
   complete for every item, so progress is never computed from a partial state.
3. The first page renders. Afterwards, in idle time, the service worker is registered and stores
   every file for offline use. Since Part 9B the full content is no longer loaded in the
   background: only the questions of active sessions are. When the browser asks to save data,
   this is skipped; Settings offers "Store for offline use".
4. A page that shows item bodies loads the files of those items only (Part 9B,
   `loadItems`), checks each body's revision against the metadata, and shows "Loading the
   content…" meanwhile. A failed load is retried once and then offers "Try again" and "Reload";
   a body from another version of the Academy offers "Reload". Pages that need the whole
   curriculum (search, coverage, roadmap) still load it.

Part 9B's measurements, before and after, are in [PERFORMANCE_BUDGETS.md](PERFORMANCE_BUDGETS.md); the
findings in [PERFORMANCE_AUDIT.md](PERFORMANCE_AUDIT.md). The engine benchmarks (`npm run bench`) are described
there too.

The SQL and Python engines load only in the Code Lab, as before.

## How it is measured

```
npm run build
npm run perf:startup                       # 5 runs per scenario, local build
npm run perf:startup -- --out results.json # raw samples as well
npm run perf:startup -- --url https://kostasvam.github.io/senior-backend-academy/
```

`scripts/measure-startup.ts` drives the production build in Edge through Playwright, with a
fresh browser context per run. The local build is served by a static server that compresses
with gzip and sends a ten-minute max-age, as GitHub Pages does. Learner history is synthetic:
2,400 answers to 480 questions over 120 days and 200 study events, generated with a fixed seed
from the content's own ids; it holds no personal data.

| Scenario      | Conditions                                                                                 |
| ------------- | ------------------------------------------------------------------------------------------ |
| cold-empty    | Empty cache and storage, desktop viewport, no throttling                                   |
| cold-history  | Empty cache, the synthetic history in storage                                              |
| warm          | Repeat visit with the service worker installed and the history in storage                  |
| offline       | As warm, with the network off                                                              |
| cold-question | Empty cache, opening a question page directly                                              |
| cold-mobile   | Empty cache and storage, 390 × 844 mobile viewport                                         |
| slow-mobile   | As cold-mobile with the history, 4× CPU slowdown, 1.6 Mbit/s down, 0.75 up, 150 ms latency |

"Usable" is when the dashboard has rendered with the learner's progress (`sba:dashboard-ready`),
or the page heading for a direct link. Timings of content loading, persistence, replay,
mastery and concept evidence come from `sba:` entries in the browser's performance timeline
(`src/domain/perf.ts`); nothing is recorded elsewhere or sent anywhere. Script time is Chrome's
`ScriptDuration` up to "usable". The heap is measured after a forced garbage collection.

Limits: one machine (a fast desktop) and one browser (Edge 158); CPU and network throttling
are emulated by Chrome DevTools Protocol, not real devices. Absolute numbers are specific to
the machine; before and after were measured the same way on the same machine.

## Results: local production build

Median of five runs; raw samples in `docs/perf/` (`baseline-local*.json` at `e518fa5`,
`after-local.json` after P5.1.1).

| Metric (median)                                 | cold-empty    | cold-history  | warm          | offline       | cold-mobile   | slow-mobile    |
| ----------------------------------------------- | ------------- | ------------- | ------------- | ------------- | ------------- | -------------- |
| Usable (ms)                                     | 842 → 649     | 930 → 697     | 790 → 658     | 775 → 664     | 840 → 614     | 20,630 → 6,216 |
| Largest Contentful Paint (ms)                   | 852 → 612     | 940 → 716     | 800 → 132     | 788 → 688     | 856 → 604     | 20,648 → 6,168 |
| Requests before usable                          | 251 → 95      | 251 → 95      | 251 → 95      | 251 → 95      | 251 → 94      | 251 → 94       |
| JS transferred before usable (KiB, gzip)        | 3,253 → 548   | 3,249 → 548   | from cache    | from cache    | 3,250 → 548   | 3,254 → 548    |
| JS before usable, uncompressed (KiB)            | 9,697 → 1,857 | 9,689 → 1,857 | 9,697 → 1,857 | 9,696 → 1,857 | 9,695 → 1,857 | 9,704 → 1,857  |
| Script compile and execution before usable (ms) | 177 → 191     | 224 → 231     | 228 → 222     | 224 → 223     | 179 → 185     | 1,512 → 1,038  |
| Blocking time before usable (ms, tasks > 50 ms) | 37 → 0        | 40 → 0        | 43 → 0        | 44 → 0        | 38 → 0        | 958 → 553      |
| Content loading and indexing (ms)               | 397 → 127     | 355 → 109     | 223 → 74      | 215 → 75      | 357 → 103     | 17,590 → 3,148 |
| Progress replay and mastery, total (ms)         | 3 → 3         | 22 → 21       | 22 → 23       | 21 → 22       | 3 → 3         | 133 → 130      |
| JS heap after start-up (MiB)                    | 16.6 → 17.9   | 18.4 → 19.7   | 18.4 → 19.7   | 18.4 → 19.7   | 16.7 → 17.9   | 18.5 → 10.2    |
| Then open a question (ms)                       | 47 → 47       | 46 → 48       | 39 → 49       | 46 → 48       | 57 → 61       | 635 → 13,442   |
| Then open a lesson (ms)                         | 43 → 42       | 40 → 43       | 40 → 43       | 40 → 40       | 44 → 44       | 384 → 481      |

Opening a question page directly (cold-question): usable at 838 → 861 ms, with the same
3.2 MiB transferred, since that page needs the full content.

Memory during study, with all content loaded: 18.7 MiB (empty storage) and 20.4 MiB (with
history) after P5.1.1, against 16.6 and 18.4 MiB before, when everything was loaded at
start-up. The metadata and the full content are both kept; that is about 2 MiB, 11%.

### What the numbers say

- **Measured:** compressed JavaScript before the dashboard is usable fell by 83% (3,253 to
  548 KiB) and uncompressed by 81%; requests by 62%. Under the slow mobile conditions the
  dashboard is usable in 6.2 s instead of 20.6 s, script time before it fell by 31% and
  blocking time by 42%. On the desktop the dashboard is usable 17–27% sooner and no task
  over 50 ms runs before it.
- **Not improved:** on an unthrottled desktop, script time before "usable" did not fall
  (177 to 191 ms); the main chunk grew by about 18 KiB raw, and parsing was never the main
  cost there; waiting for 249 files was. Opening a question page directly still needs the
  full content and takes as long as before.
- **Trade-off:** on a slow connection, an item opened in the first seconds after start-up
  waits for the background load: 13.4 s after the dashboard in the slow-mobile run, where it
  was 0.6 s before, but after a 20.6 s start-up. From launch, the question appears at about
  21 s instead of 23 s. Loading per module would remove the wait; it is not done because
  most pages read one index (see the plan's decisions).
- Replay and mastery cost the same as before: they always ran on the same fields.

## Part 6

Measured on 2026-12-11 with the same method (`docs/perf/part6-local.md`, `part6-local.json`,
`part6-deployed.json`):
- **Start-up.** 579 KiB of JavaScript before the dashboard is usable, against 559 KiB at
  `v2.0.0`, with 98 requests. Part 6 has a budget of 50 KiB.
- **Timings.** Desktop timings are within run-to-run variation. Under slow mobile conditions,
  the dashboard is usable at 6.4 s instead of 6.2 s, and an item opened in the first seconds
  waits 14.4 s instead of 13.5 s, because the background content now includes projects and
  specializations.
- **Project pages.** After start-up, the project catalogue opens in about 30 ms on desktop and
  320 ms under slow mobile conditions; a project page in about 30 ms and 530 ms.
- **Offline storage.** The precache is 406 files, 4.09 MiB with gzip. Project archives
  (317 KiB) are not precached.

## Part 7D

Measured on 2026-12-12 with the same method (`docs/perf/part7d-local.md`):

- **Start-up.** 590 KiB of compressed JavaScript before the dashboard is usable, against 557 KiB
  at Part 6.1, with 101 requests. Desktop timings are within run-to-run variation; under slow
  mobile conditions the dashboard is usable at 6.5 s instead of 6.4 s.
- **Background content.** Under slow mobile conditions, an item opened in the first seconds waits
  16.2 s instead of 14.4 s, because there is more content to load.

## Offline storage and start-up

Start-up and offline storage are separate downloads. Start-up needs about 548 KiB of
compressed JavaScript. The service worker then stores every file of the build except the
code engines: 377 files, 11.5 MiB uncompressed, 3.9 MiB with gzip (computed from `dist/sw.js`
and the built files on 2026-12-08; GitHub Pages compresses similarly, but the transfer was
not measured separately). It starts after the full content has loaded in idle time, so most
files come from the HTTP cache, and it never delays the first page. The engines (9 files,
28.7 MiB) are stored when first used.

| Kind of file                                                 | Offline after one visit | How                               |
| ------------------------------------------------------------ | ----------------------- | --------------------------------- |
| Application shell, start-up metadata                         | Yes                     | Precached at install              |
| Full content, search, visualizer, Studio and incident chunks | Yes                     | Precached at install              |
| SQL and Python engines (WASM, data, workers)                 | After first use         | Runtime cache, kept across builds |

Not done: an option to store only part of the content for offline use. Every build is about
4 MiB compressed, so a partial download was not worth a second caching scheme.

## Part 8.3: study plans, and a proposal for loading one item's content

Measured on 2026-12-14 with the local production build, as for Part 8.2 (`docs/perf/part8_3-after-local.md`,
raw samples in `part8_3-after-local.json`; before: `part8_2-after-local.md`). Medians of five runs.

| Metric                                          | Part 8.2     | Part 8.3     |
| ----------------------------------------------- | ------------ | ------------ |
| JS transferred before the dashboard (KiB, gzip) | 631          | 634          |
| JS before the dashboard, uncompressed (KiB)     | 2,167        | 2,176        |
| Requests before the dashboard                   | 103          | 103          |
| Dashboard usable, cold, empty (ms)              | 595          | 617          |
| Dashboard usable, slow mobile (ms)              | 6,773        | 6,695        |
| Home Continue usable, slow mobile (ms)          | 6,923        | 6,951        |
| Launch to first activity, slow mobile (ms)      | 26,132       | 26,238       |

- Start-up grew by 3 KiB compressed: the adopted plan's schema in the persisted settings and the planner's plan
  rules, which must run wherever Today is built. Times are within the run-to-run range.
- The Study plan page is its own chunk (`StudyPlanPage-*.js`, about 41 KiB uncompressed), loaded only when the page
  is opened; the proposal schema and validator are in it (an end-to-end test checks that Today does not load it).
- Checking a 60-activity proposal (9.7 KiB) takes about 3 ms, and the learner's facts for it about 13 ms with a
  history of 2,400 answers; planning a day takes about 21 ms with or without an adopted plan
  (`tests/unit/studyPlanPerf.test.ts`, which prints the numbers and bounds them generously).

### The full-content bottleneck, and a bounded proposal

**What happens.** Every page that shows an item's body (a question, a lesson, a session) waits for `loadContent()`,
which imports every content file: 94 question files (7.1 MiB of source, 77 KiB on average), 70 lesson files and the
rest, about 3.4 MiB compressed. On the slow-mobile profile that is the 17 s between the dashboard and the first
question, and 19 of the 26 s from launch to the first activity started from Continue.

**Proposal (not built; needs its own approval).** Load the file that holds the item, not all of them:

1. At build time, the content-metadata plugin (`vite.config.ts`, `virtual:content-meta`) already reads every item;
   it would also emit a map from item id to its source file (`questions`, `lessons`, `designs`, `incidents`,
   `exercises`, `primers`).
2. A new `loadItems(kind, ids)` in `src/content/repository.ts` imports only those files through the same
   `import.meta.glob` loaders, so the chunks stay the ones the build already makes.
3. The question page, the session player and the lesson page use it when the full content is not yet in; the full
   load keeps running in idle time as now, so every other page is unchanged.
4. Tests: an item opened through `loadItems` equals the same item from `loadContent`; the start-up budget is
   unchanged; `perf:startup` adds "first question from Continue" on slow mobile.

**Expected effect.** One chunk of roughly 15-60 KiB compressed instead of about 3.4 MiB before the first item, so on
the slow-mobile profile the first question should follow the dashboard in a few seconds rather than 17. Risks: a
session that mixes many modules loads several chunks; an id moved between files needs the map rebuilt (it is
generated, so it cannot drift). Recorded in `docs/BACKLOG.md`.

## Results: deployed site

https://kostasvam.github.io/senior-backend-academy/, measured from the same machine over a home
connection, five runs each: before at `e518fa5` (`baseline-deployed*.json`), after at
`847252b` (`after-deployed.json`). The build before P5.1.1 records no `sba:` timings, so the
like-for-like measure is the moment the dashboard's heading appears. Network variation between
runs is larger than locally; the ranges are in the raw files.

| Metric (median)                        | cold-empty  | cold-history | warm       | cold-question | slow-mobile    |
| -------------------------------------- | ----------- | ------------ | ---------- | ------------- | -------------- |
| Dashboard (or page) heading shown (ms) | 927 → 677   | 981 → 721    | 788 → 646  | 965 → 954     | 19,264 → 5,210 |
| Requests before it                     | 251 → 95    | 251 → 95     | 251 → 95   | 251 → 251     | 251 → 94       |
| JS transferred before it (KiB, gzip)   | 3,277 → 555 | 3,269 → 555  | from cache | 3,282 → 3,299 | 3,019 → 555    |
| Blocking time before it (ms)           | 32 → 0      | 38 → 0       | 45 → 0     | 29 → 57       | 956 → 661      |
| Then open a question (ms)              | 57 → 59     | 59 → 61      | 48 → 50    | –             | 583 → 13,075   |

The deployed site shows the same pattern as the local build: 83% less JavaScript before the
dashboard, a start-up about 3.7 times faster under slow mobile conditions, and the same
trade-off for an item opened in the first seconds on a slow connection.
