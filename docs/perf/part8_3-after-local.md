Target: local production build, gzip static server. Browser: msedge 159.0.4402.55. 5 runs per scenario; median, with the range in brackets.

- cold-empty: Cold load, empty storage (desktop, unthrottled)
- cold-history: Cold load, synthetic history of 2,400 answers (desktop, unthrottled)
- warm: Warm load: repeat visit with the service worker installed, with history
- offline: Offline load after installation, with history
- cold-question: Cold load straight into a question page, empty storage (desktop, unthrottled)
- cold-mobile: Cold load, empty storage, mobile viewport (390×844, unthrottled)
- slow-mobile: Cold load with history, mobile viewport, 4× CPU slowdown, 1.6 Mbit/s and 150 ms latency
- first-activity: Part 8.2: guided Home with a plan and history to the first activity (desktop, unthrottled)
- first-activity-slow-mobile: Part 8.2: the same on a slow phone (390×844, 4× CPU, 1.6 Mbit/s, 150 ms)

| Metric | cold-empty | cold-history | warm | offline | cold-question | cold-mobile | slow-mobile | first-activity | first-activity-slow-mobile |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Dashboard (or page) usable (ms) | 617 (570–897) | 689 (662–720) | 601 (592–691) | 614 (604–928) | 1073 (997–1401) | 579 (557–689) | 6695 (6683–6716) | – | – |
| Dashboard heading shown (ms) | 600 (555–873) | 665 (653–696) | 577 (569–666) | 591 (580–897) | 1073 (997–1401) | 562 (541–673) | 6533 (6517–6550) | – | – |
| First Contentful Paint (ms) | 168 (140–384) | 144 (136–172) | 124 (112–140) | 124 (96–336) | 168 (136–192) | 164 (132–184) | 1980 (1896–2020) | – | – |
| Largest Contentful Paint (ms) | 640 (584–764) | 692 (388–744) | 312 (308–700) | 316 (308–952) | 1108 (1032–1436) | 288 (264–400) | 5768 (5756–5840) | – | – |
| Requests before usable | 103 (103–103) | 103 (103–103) | 103 (103–103) | 103 (103–103) | 251 (251–251) | 102 (102–102) | 102 (102–102) | – | – |
| JS transferred before usable (KiB) | 634 (634–634) | 634 (634–634) | 0 (0–0) | 0 (0–0) | 3554 (3544–3568) | 634 (634–634) | 634 (634–634) | – | – |
| JS compressed size before usable (KiB) | 606 (606–606) | 606 (606–606) | 2176 (2176–2176) | 2176 (2176–2176) | 3482 (3472–3495) | 606 (606–606) | 606 (606–606) | – | – |
| JS uncompressed size before usable (KiB) | 2176 (2176–2176) | 2176 (2176–2176) | 2176 (2176–2176) | 2176 (2176–2176) | 11097 (11057–11132) | 2176 (2176–2176) | 2176 (2176–2176) | – | – |
| Script compile and execution (ms) | 216 (152–225) | 253 (236–257) | 199 (189–222) | 204 (189–264) | 269 (259–293) | 210 (195–225) | 1116 (1075–1159) | – | – |
| Blocking time before usable (ms, tasks over 50 ms) | 0 (0–18) | 0 (0–0) | 0 (0–0) | 0 (0–0) | 102 (89–111) | 0 (0–0) | 679 (637–708) | – | – |
| Content loading and index (ms) | 145 (113–227) | 124 (111–139) | 88 (84–135) | 91 (84–165) | 129 (114–328) | 112 (110–186) | 3431 (3412–3488) | – | – |
| Persistence open and load (ms) | 6 (6–11) | 103 (102–119) | 110 (101–135) | 105 (101–154) | 6 (5–9) | 6 (5–8) | 163 (146–172) | – | – |
| Progress derivation, total (ms) | 3.2 (3.0–3.8) | 23.0 (20.3–27.6) | 18.4 (17.3–21.8) | 18.5 (17.6–24.8) | 2.9 (2.7–3.4) | 3.4 (2.9–3.8) | 121.5 (109.6–137.0) | – | – |
|   attempt replay for reviews (ms) | 0.1 (0.0–0.1) | 4.4 (4.2–5.1) | 3.9 (3.4–4.3) | 4.0 (3.5–7.1) | 0.1 (0.0–0.2) | 0.0 (0.0–0.1) | 14.7 (12.6–17.5) | – | – |
|   mastery (ms) | 1.0 (0.9–1.0) | 3.5 (2.9–4.1) | 2.7 (2.3–3.4) | 2.6 (2.3–4.4) | 0.8 (0.8–1.0) | 1.1 (1.0–1.4) | 20.4 (16.2–27.5) | – | – |
|   concept evidence (ms) | 0.5 (0.5–0.6) | 4.6 (4.1–6.2) | 4.1 (3.6–5.5) | 4.3 (3.8–5.3) | 0.5 (0.4–0.5) | 0.5 (0.4–0.6) | 32.4 (31.5–34.6) | – | – |
| JS heap after start-up and GC (MiB) | 22.3 (22.3–22.3) | 24.2 (24.2–24.3) | 24.2 (24.2–24.3) | 24.2 (24.2–24.3) | 22.6 (22.6–22.6) | 22.4 (22.4–22.4) | 11.4 (11.4–11.6) | – | – |
| Then open a question (ms) | 55 (54–70) | 60 (53–65) | 54 (39–81) | 48 (38–105) | – | 46 (41–79) | 17324 (17204–17391) | – | – |
| Then open a lesson (ms) | 42 (28–55) | 43 (26–52) | 41 (39–53) | 40 (38–54) | – | 43 (33–45) | 517 (492–616) | – | – |
| Then open the project catalogue (ms) | 31 (30–69) | 33 (29–36) | 30 (28–36) | 28 (27–45) | – | 29 (27–30) | 344 (245–371) | – | – |
| Then open a project page (ms) | 32 (25–35) | 35 (28–36) | 28 (25–32) | 33 (28–46) | – | 28 (24–66) | 543 (499–572) | – | – |
| JS heap after opening them, with all content loaded (MiB) | 23.7 (23.7–23.7) | 25.5 (25.5–25.5) | 25.5 (25.5–25.5) | 25.5 (25.5–25.5) | – | 23.7 (23.7–23.7) | 25.4 (25.4–25.4) | – | – |
| JS transferred in total by then (KiB) | 3493 (3491–3493) | 3493 (3474–3493) | 0 (0–0) | 0 (0–0) | – | 3499 (3469–3499) | 3493 (3493–3493) | – | – |
| Part 8.2: Home Continue button usable (ms) | – | – | – | – | – | – | – | 695 (675–720) | 6951 (6873–7056) |
| Part 8.2: then its activity usable (ms after the click) | – | – | – | – | – | – | – | 494 (467–876) | 19213 (1160–19325) |
| Part 8.2: launch to first useful activity (ms) | – | – | – | – | – | – | – | 1188 (1160–1551) | 26238 (8033–26269) |
