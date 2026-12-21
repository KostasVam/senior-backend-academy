# Performance budgets (Part 9B, P9B.3)

Date: 2026-12-20. These are provisional targets from the Part 9B brief, checked against what was measured on
one machine:
- Intel i5-8600K, 6 cores, 32 GB, Windows 11, Node 24.14;
- Microsoft Edge for the browser runs.

Before means `0f2887f` (v3.9.0) and after means the tip of the Part 9B stack. Both ran with the same seeds,
profiles and commands. Findings are in [PERFORMANCE_AUDIT.md](PERFORMANCE_AUDIT.md).

**How to reproduce.**
- Engine: `npm run bench -- --profile real,medium,large --out <dir>`, and
  `npm run bench -- --profile medium --all-learners`.
- Browser: `npm run perf:startup`, 5 runs.
- Raw JSON and markdown go to the `--out` directory; generated data is not committed.

**What CI protects.** CI does not check wall-clock times, because runners vary too much. Instead:
- operation-count guards (`tests/unit/engine/operationCounts.test.ts`) fail if an all-concepts view reads the
  history once per concept again, or if the day plan stops reusing its derivation;
- differential tests keep the results identical to Part 9A.

## Budgets

| Budget | Target | Before | After | Status |
| --- | --- | --- | --- | --- |
| Usable after a cold start (desktop) | about 2 s | 687 ms | 724 ms | met; +5%, inside the run-to-run range (before 667–1,026 ms, after 679–1,115 ms) |
| Deep link to a question, cold | about 2 s | 1,399 ms | 470 ms | met |
| First useful activity (launch to first activity) | — | 1,517 ms | 870 ms | improved |
| Same, slow mobile profile | — | 28,839 ms | 7,367 ms | improved, still slow |
| Navigation between pages | 200 ms | question 70, lesson 50, project page 44 ms | question 89, lesson 51, project page 60 ms | met; slightly slower than when everything was preloaded (see below) |
| Feedback after an answer | 100 ms | the answer is shown before the progress is re-derived (`useDeferredValue`); the derivation that follows takes the time below | | met at real size; see below |
| Search, 5 queries | 200 ms | 2.4 ms (real); 30 ms (LARGE) | 3.6 ms (real); 33 ms (LARGE); 129 ms (STRESS) | met |
| Session generation (diagnostic of 40 items, Test Out of 8 concepts) | 300 ms | 0.5 / 4.2 ms (real); 47 / 63 ms (LARGE) | 0.5 / 4.5 ms (real); 59 / 74 ms (LARGE) | met |

**The derivation after an answer** (`derive` of the whole history):
- 57 ms at today's size (10,000 attempts) and 92 ms at MEDIUM;
- 1.24 s at LARGE (100,000 attempts) and 7.7 s at STRESS (500,000 attempts).

React renders the feedback first. The derivation then runs in a following render and occupies the main thread
for that long. At LARGE, a click right after an answer waits up to about a second. This is PERF-008, still open.

## Browser, before and after

Production build served with gzip, Microsoft Edge 159, 5 runs per scenario; median, with the range in brackets.
Synthetic history: 2,400 answers generated from the content's ids with a fixed seed.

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

**Regressions, stated.** Opening a page after start-up now fetches that page's file, where before the whole
curriculum had been loaded in the background: the question page is about 19 ms slower, the project catalogue and
a project page 14–16 ms (all under the 200 ms budget), and a project page on the slow mobile profile about 210 ms.
The cold start with a history is about 80 ms slower in the median, with overlapping ranges. A first measurement
showed a fixed ~300 ms more on every item page: React held back the reveal of the route's fallback. The loaded
items are now shown in a transition, which removed it.

**Measured before the merge (2026-12-21).** The pages that need the whole curriculum (the concept page, search,
coverage, the roadmap) load it when first opened, since it is no longer loaded in the background. Same script,
3 runs each, `v3.9.0` against the integrated pull requests:

| Then open, after start-up with history | Before (v3.9.0) | After |
| --- | ---: | ---: |
| A concept page, desktop | 72 ms (68–82) | 840 ms (806–948) |
| Search, after it, desktop | 50 ms (48–52) | 47 ms (45–53) |
| A concept page, slow mobile | 19.8 s (19.8–19.9) | 22.3 s (22.2–22.3) |

On the live site after the release, from a fresh browser over a real connection, the first concept page took about
1.0 to 2.0 s. This regression was not in the report the owner approved. It was found during the pre-merge verification,
recorded as high-priority follow-up work (`docs/BACKLOG.md`) and reported to the owner; it is not marked accepted.

**Part 9B.1 (2026-12-22, branch `part9b1-concept`).** The concept page loads its own items. Same script with the
journeys `concepts-desktop`, `concepts-slow-mobile` and `cold-concept`, 3 runs each, three builds measured the same
day (`docs/PART9B1_REPORT.md`, section 10):

| Then open, after start-up with history | v3.9.0 | v3.10.0 | Part 9B.1 | Budget |
| --- | ---: | ---: | ---: | --- |
| A concept page, desktop | 74 ms | 932 ms | 101 ms | under 250 ms (provisional): met |
| A second concept page, another module, desktop | 23 ms | 28 ms | 76 ms | – |
| A concept page, slow mobile | 20.0 s | 22.3 s | 1.79 s | – |
| Cold deep link into a concept page, desktop | 1,169 ms | 1,457 ms | 503 ms | – |

**Part 9B.1 sync (branch `part9b1-storage`).** One sync after one answer, Node, in-memory database model:
format 2 takes 43 ms at 1,000 mixed answers, 370 ms at 10,000 and 3.7 s at 100,000, and sends a head of 0.3 to
0.8 MB whatever the history's size; format 1 stopped at about 4,200 answers. No budget is set yet: the cost is
linear in the local history (PERF-015).

## Engine, before and after (median and p95, ms)

Each operation was measured 20 times per profile, after warm-up runs, in a child process per profile.
- **real:** today's curriculum, 10,000 attempts (consistent learner).
- **MEDIUM:** 500 concepts, 5,000 questions, 500 lessons, 200 exercises, 10,000 attempts.
- **LARGE:** 2,000 concepts, 25,000 questions, 2,000 lessons, 1,000 exercises, 100,000 attempts.

### real (208 concepts, 933 questions, 10,000 attempts)

Heap of the bench process after the suite: 595 → 659 MB

| Operation | Before median | After median | After p95 | Change |
| --- | ---: | ---: | ---: | ---: |
| derive (cold) | 52 | 62 | 75 | 1.18× slower |
| answer: derive after one new attempt | 48 | 57 | 75 | 1.18× slower |
| today: planForDay | 122 | 73 | 85 | 1.7× faster |
| today: planForDay again, same day | n/a | 12 | 15 | – |
| concepts page: state + next action, all concepts | 50 | 7.8 | 10 | 6.4× faster |
| foundations: foundationsOverview | 60 | 11 | 16 | 5.3× faster |
| analytics: conceptAnalytics | 5.5 | 5.2 | 8.2 | 1.1× faster |
| concept page: state + actions, one concept | 0.2 | 0.0 | 0.0 | 6.0× faster |
| test out: buildTestOut (8 concepts) | 4.2 | 4.5 | 8.9 | 1.07× slower |
| diagnostic: buildDiagnostic (40 items) | 0.5 | 0.5 | 1.5 | 1.01× slower |
| coach: buildCoachContext | 249 | 126 | 150 | 2.0× faster |
| study plan: learnerFacts | 43 | 56 | 84 | 1.31× slower |
| search: 5 queries | 2.4 | 3.6 | 6.2 | 1.51× slower |
| export: JSON.stringify(snapshot) | 14 | 17 | 19 | 1.24× slower |
| import: JSON.parse(snapshot) | 17 | 21 | 25 | 1.18× slower |
| startup: projectMeta + buildIndex | 1.5 | 1.3 | 4.4 | 1.2× faster |

### medium (500 concepts, 5,000 questions, 10,000 attempts)

Heap of the bench process after the suite: 383 → 1126 MB

| Operation | Before median | After median | After p95 | Change |
| --- | ---: | ---: | ---: | ---: |
| derive (cold) | 80 | 98 | 127 | 1.23× slower |
| answer: derive after one new attempt | 78 | 92 | 133 | 1.18× slower |
| today: planForDay | 288 | 115 | 130 | 2.5× faster |
| today: planForDay again, same day | n/a | 24 | 32 | – |
| concepts page: state + next action, all concepts | 152 | 18 | 23 | 8.5× faster |
| foundations: foundationsOverview | 208 | 22 | 27 | 9.3× faster |
| analytics: conceptAnalytics | 25 | 15 | 18 | 1.7× faster |
| concept page: state + actions, one concept | 0.2 | 0.0 | 0.0 | 10.7× faster |
| test out: buildTestOut (8 concepts) | 4.5 | 5.7 | 11 | 1.26× slower |
| diagnostic: buildDiagnostic (40 items) | 4.6 | 6.2 | 10 | 1.33× slower |
| coach: buildCoachContext | 675 | 203 | 223 | 3.3× faster |
| study plan: learnerFacts | 76 | 89 | 97 | 1.17× slower |
| search: 5 queries | 6.5 | 6.8 | 14 | 1.04× slower |
| export: JSON.stringify(snapshot) | 17 | 19 | 26 | 1.08× slower |
| import: JSON.parse(snapshot) | 18 | 21 | 26 | 1.16× slower |
| startup: projectMeta + buildIndex | 7.7 | 9.4 | 11 | 1.22× slower |

### large (2,000 concepts, 25,000 questions, 100,000 attempts) — before: quick mode (3 runs; the full-mode baseline did not finish)

Heap of the bench process after the suite: 838 → 893 MB

| Operation | Before median | After median | After p95 | Change |
| --- | ---: | ---: | ---: | ---: |
| derive (cold) | 1,047 | 1,226 | – | 1.17× slower |
| answer: derive after one new attempt | 1,072 | 1,240 | – | 1.16× slower |
| today: planForDay | 10,677 | 1,425 | – | 7.5× faster |
| today: planForDay again, same day | 9,025 | 182 | 201 | 49.5× faster |
| concepts page: state + next action, all concepts | 9,556 | 118 | 137 | 81.2× faster |
| foundations: foundationsOverview | 9,911 | 152 | 178 | 65.3× faster |
| analytics: conceptAnalytics | 262 | 96 | 108 | 2.7× faster |
| concept page: state + actions, one concept | 4.1 | 0.0 | 0.0 | 188.6× faster |
| test out: buildTestOut (8 concepts) | 63 | 74 | 97 | 1.17× slower |
| diagnostic: buildDiagnostic (40 items) | 47 | 59 | 67 | 1.28× slower |
| coach: buildCoachContext | 28,869 | 2,265 | – | 12.7× faster |
| study plan: learnerFacts | 1,157 | 1,218 | – | 1.05× slower |
| search: 5 queries | 30 | 33 | 46 | 1.10× slower |
| export: JSON.stringify(snapshot) | 195 | 199 | 217 | 1.02× slower |
| import: JSON.parse(snapshot) | 213 | 220 | 264 | 1.03× slower |
| startup: projectMeta + buildIndex | 39 | 42 | 46 | 1.08× slower |

### The ten learner distributions at MEDIUM (median ms, before → after)

After: quick mode (3 runs per operation); before: 20 runs. Use these for the size of the change, not for small
differences.

| Learner | Attempts | derive (cold) | planForDay | state + next action, all concepts | buildCoachContext |
| --- | ---: | ---: | ---: | ---: | ---: |
| new | 10,000 | 71 → 72 | 297 → 63 | 506 → 10 | 832 → 161 |
| casual | 10,000 | 112 → 101 | 360 → 124 | 231 → 15 | 789 → 245 |
| consistent | 10,000 | 94 → 96 | 274 → 135 | 203 → 17 | 861 → 237 |
| returning-experienced | 10,000 | 89 → 97 | 323 → 129 | 210 → 18 | 815 → 248 |
| backlog | 10,000 | 100 → 117 | 299 → 130 | 199 → 19 | 837 → 239 |
| uneven | 10,000 | 70 → 84 | 290 → 111 | 325 → 17 | 822 → 195 |
| misconceptions | 10,000 | 81 → 103 | 287 → 125 | 183 → 16 | 756 → 229 |
| retries | 10,000 | 68 → 95 | 247 → 103 | 169 → 15 | 948 → 195 |
| guided-heavy | 10,000 | 94 → 95 | 568 → 124 | 232 → 16 | 842 → 217 |
| long-absence | 10,000 | 79 → 101 | 279 → 130 | 174 → 22 | 834 → 247 |

## Variability and conditions

- **Between sessions.** The before and after tables come from sessions hours apart. Operations whose code Part 9B
  did not change (export, import) moved by 1.0–1.25× between them, so differences of that size are not
  attributed to Part 9B.
- **Back to back.** For `derive`, an A/B was run (before, after, before again, at real size and MEDIUM), | Operation | Profile | Before | After | Before again |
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
- **Within a run.** The p95 is within 1.5× of the median for most operations. The first run of an operation in a
  fresh process is excluded (warm-up).
- **Browser.** Ranges are in the browser table. The cold start is the noisiest: one run in five took 1.0–1.1 s,
  both before and after.

## Not measured

- **The browser at synthetic sizes.** `perf:startup` runs on the real curriculum only. The synthetic profiles
  were measured in Node, not in a browser.
- **IndexedDB writes at large histories.** The persistence suite runs on `fake-indexeddb`, which does not time
  like a browser. Only serialisation (export and import) was measured.
- **Cloud sync timings.** These need a cloud project. CI's `cloud` job tests correctness against a local stack,
  not speed.
- **Devices other than this desktop.** The slow-mobile profile is Chrome DevTools throttling, not a phone.

## Practical scale

- **Tested:** the engine at LARGE (100,000 attempts) and the browser at today's size. STRESS (5,000 concepts, 100,000 questions, 500,000 attempts) was run once after the changes, in quick mode: the engine works, but a day plan takes 10 s and the Node heap reached 3.1 GB, so it is the measured failure boundary, not a supported size (`docs/PART9B_REPORT.md`, section 5).
- **Comfortable:** today's curriculum, with histories up to 10,000 attempts.
- **Usable at LARGE**, but with second-long pauses after answers, on the plan page (`learnerFacts`, 1.1 s) and
  when sharing with a coach (2.3 s).

These are measurements, not claims about larger sizes.
