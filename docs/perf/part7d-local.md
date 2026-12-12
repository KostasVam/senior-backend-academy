# Part 7D: start-up

## Setup

|             |                                                                                                                                |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Build       | Local production build of `065b73c` (the Part 7D content), without a sync configuration, the deployed default                  |
| Command     | `npm run build && npm run perf:startup`                                                                                        |
| Runs        | 5 per scenario, on the same machine and in the same way as `part6_1-local.md`                                                  |
| Raw results | the per-run "usable" times were printed to the console and are not kept as JSON; the medians below are the script's own output |

## Script output

Target: local production build, gzip static server. Browser: msedge 158.0.4370.61. 5 runs per scenario; median, with the range in brackets.

- cold-empty: Cold load, empty storage (desktop, unthrottled)
- cold-history: Cold load, synthetic history of 2,400 answers (desktop, unthrottled)
- warm: Warm load: repeat visit with the service worker installed, with history
- offline: Offline load after installation, with history
- cold-question: Cold load straight into a question page, empty storage (desktop, unthrottled)
- cold-mobile: Cold load, empty storage, mobile viewport (390×844, unthrottled)
- slow-mobile: Cold load with history, mobile viewport, 4× CPU slowdown, 1.6 Mbit/s and 150 ms latency

| Metric                                                    | cold-empty       | cold-history     | warm             | offline          | cold-question       | cold-mobile      | slow-mobile         |
| --------------------------------------------------------- | ---------------- | ---------------- | ---------------- | ---------------- | ------------------- | ---------------- | ------------------- |
| Dashboard (or page) usable (ms)                           | 554 (540–715)    | 656 (633–662)    | 617 (606–645)    | 618 (609–640)    | 864 (852–905)       | 558 (540–581)    | 6494 (6489–6552)    |
| Dashboard heading shown (ms)                              | 536 (518–696)    | 629 (606–634)    | 589 (579–614)    | 589 (582–593)    | 864 (852–905)       | 535 (517–554)    | 6316 (6312–6381)    |
| First Contentful Paint (ms)                               | 136 (112–276)    | 132 (108–156)    | 124 (120–148)    | 128 (120–152)    | 156 (132–172)       | 128 (120–164)    | 1944 (1912–2140)    |
| Largest Contentful Paint (ms)                             | 560 (276–604)    | 664 (156–684)    | 124 (120–148)    | 128 (120–152)    | 920 (888–936)       | 572 (552–596)    | 6504 (1944–6512)    |
| Requests before usable                                    | 101 (101–101)    | 101 (101–101)    | 101 (101–101)    | 101 (101–101)    | 251 (251–251)       | 100 (100–100)    | 100 (100–100)       |
| JS transferred before usable (KiB)                        | 617 (617–617)    | 617 (617–617)    | 0 (0–0)          | 0 (0–0)          | 3399 (3267–3412)    | 617 (617–617)    | 617 (617–617)       |
| JS compressed size before usable (KiB)                    | 590 (590–590)    | 590 (590–590)    | 2115 (2115–2115) | 2115 (2115–2115) | 3327 (3195–3340)    | 590 (590–590)    | 590 (590–590)       |
| JS uncompressed size before usable (KiB)                  | 2115 (2115–2115) | 2115 (2115–2115) | 2115 (2115–2115) | 2115 (2115–2115) | 10524 (10097–10569) | 2115 (2115–2115) | 2115 (2115–2115)    |
| Script compile and execution (ms)                         | 191 (178–209)    | 230 (228–248)    | 228 (224–232)    | 226 (225–233)    | 238 (221–253)       | 189 (185–207)    | 931 (920–982)       |
| Blocking time before usable (ms, tasks over 50 ms)        | 0 (0–0)          | 0 (0–0)          | 0 (0–0)          | 0 (0–0)          | 80 (73–94)          | 0 (0–0)          | 453 (449–580)       |
| Content loading and index (ms)                            | 96 (94–111)      | 102 (91–115)     | 72 (64–83)       | 67 (63–73)       | 95 (91–99)          | 94 (90–113)      | 3443 (3424–3451)    |
| Persistence open and load (ms)                            | 5 (5–6)          | 93 (92–93)       | 96 (92–101)      | 94 (91–101)      | 5 (5–6)             | 5 (5–6)          | 141 (129–152)       |
| Progress derivation, total (ms)                           | 3.4 (3.1–3.5)    | 20.3 (19.3–21.6) | 19.9 (19.1–20.4) | 19.3 (19.0–20.2) | 2.8 (2.6–4.0)       | 3.1 (3.1–3.3)    | 91.3 (84.1–128.4)   |
| attempt replay for reviews (ms)                           | 0.1 (0.0–0.1)    | 4.2 (3.1–4.6)    | 3.6 (3.1–4.3)    | 3.2 (3.0–4.3)    | 0.1 (0.0–0.2)       | 0.0 (0.0–0.1)    | 14.5 (14.0–21.5)    |
| mastery (ms)                                              | 1.0 (0.9–1.0)    | 4.2 (2.7–4.3)    | 4.2 (3.9–4.4)    | 4.2 (4.0–4.6)    | 0.9 (0.8–1.1)       | 0.9 (0.9–1.0)    | 16.6 (16.3–19.6)    |
| concept evidence (ms)                                     | 0.5 (0.4–0.6)    | 4.4 (3.7–4.6)    | 4.2 (3.9–4.5)    | 3.9 (3.8–4.3)    | 0.4 (0.4–1.5)       | 0.5 (0.5–0.5)    | 18.4 (17.2–36.2)    |
| JS heap after start-up and GC (MiB)                       | 20.9 (20.9–20.9) | 22.8 (22.8–22.8) | 22.8 (22.8–22.8) | 22.8 (22.8–22.8) | 21.1 (21.1–21.1)    | 20.9 (20.9–20.9) | 11.0 (10.8–11.0)    |
| Then open a question (ms)                                 | 45 (35–54)       | 44 (37–46)       | 37 (35–50)       | 47 (34–51)       | –                   | 58 (57–62)       | 16184 (16114–16259) |
| Then open a lesson (ms)                                   | 41 (40–43)       | 39 (38–44)       | 40 (39–44)       | 40 (37–45)       | –                   | 44 (23–49)       | 489 (462–603)       |
| Then open the project catalogue (ms)                      | 25 (24–35)       | 26 (17–27)       | 25 (18–27)       | 26 (17–27)       | –                   | 27 (17–34)       | 283 (239–335)       |
| Then open a project page (ms)                             | 30 (24–31)       | 29 (19–31)       | 30 (22–34)       | 30 (24–33)       | –                   | 29 (19–32)       | 518 (475–562)       |
| JS heap after opening them, with all content loaded (MiB) | 22.2 (22.2–22.2) | 24.0 (24.0–24.0) | 24.0 (24.0–24.0) | 24.0 (24.0–24.0) | –                   | 22.3 (22.3–22.3) | 24.0 (24.0–24.0)    |
| JS transferred in total by then (KiB)                     | 3336 (3319–3348) | 3338 (3286–3345) | 0 (0–0)          | 0 (0–0)          | –                   | 3344 (3329–3348) | 3340 (3338–3340)    |

## Medians, Part 6.1 against Part 7D

| Metric                              | Scenario     | Part 6.1 | Part 7D |
| ----------------------------------- | ------------ | -------- | ------- |
| Dashboard usable (ms)               | cold-empty   | 564      | 554     |
|                                     | cold-history | 669      | 656     |
|                                     | slow-mobile  | 6,398    | 6,494   |
| Requests before usable              | cold         | 99       | 101     |
| JS compressed before usable (KiB)   | cold         | 557      | 590     |
| JS uncompressed before usable (KiB) | cold         | 1,976    | 2,115   |
| Content loading and index (ms)      | slow-mobile  | 3,169    | 3,443   |
| Then open a question (ms)           | slow-mobile  | 14,371   | 16,184  |

## Reading

- Desktop start-up times are within run-to-run noise.
- Before the dashboard is usable, the app loads 33 KiB more compressed JavaScript (+6%) and two more requests. The new visualizer models and their views are not in the main chunk. The growth is consistent with the larger content index loaded at start-up (31 questions, 17 lessons, 12 exercises, 2 visualizers and the track changes). It was not attributed chunk by chunk.
- Under slow mobile conditions, the dashboard is usable 96 ms later, which is within about 1.5%. An item opened in the first seconds waits 1.8 s longer for the background content load (16.2 s against 14.4 s), because there is more content. This is the known trade-off of loading the full content in the background (`docs/PERFORMANCE.md`). Loading per module would remove it, and it was not attempted in Part 7D.
