# Part 7A start-up measurement

`npm run perf:startup`, 5 runs per scenario, on local production builds of the v3.6.0 closure (`3394827`) and of Part 7A content at `1ef9d59`, measured one after the other on the same machine on 2026-12-14. Raw runs: `part7a-before-local.json`, `part7a-after-local.json`.

## Before (`3394827`)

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
| Dashboard (or page) usable (ms) | 586 (568–831) | 685 (667–706) | 596 (584–620) | 580 (573–582) | 993 (964–1046) | 577 (559–590) | 6706 (6567–6760) | – | – |
| Dashboard heading shown (ms) | 568 (552–814) | 662 (644–683) | 570 (561–596) | 557 (550–558) | 993 (964–1046) | 561 (542–574) | 6542 (6410–6586) | – | – |
| First Contentful Paint (ms) | 176 (140–332) | 144 (144–192) | 120 (104–128) | 112 (88–128) | 140 (124–188) | 176 (152–192) | 2016 (1944–2044) | – | – |
| Largest Contentful Paint (ms) | 604 (588–716) | 416 (372–720) | 316 (288–608) | 288 (280–592) | 1028 (1000–1084) | 280 (260–300) | 5812 (5676–5856) | – | – |
| Requests before usable | 103 (103–103) | 103 (103–103) | 103 (103–103) | 103 (103–103) | 251 (251–251) | 102 (102–102) | 102 (102–102) | – | – |
| JS transferred before usable (KiB) | 634 (634–634) | 634 (634–634) | 0 (0–0) | 0 (0–0) | 3547 (3547–3554) | 634 (634–634) | 634 (634–634) | – | – |
| JS compressed size before usable (KiB) | 606 (606–606) | 606 (606–606) | 2176 (2176–2176) | 2176 (2176–2176) | 3475 (3475–3482) | 606 (606–606) | 606 (606–606) | – | – |
| JS uncompressed size before usable (KiB) | 2176 (2176–2176) | 2176 (2176–2176) | 2176 (2176–2176) | 2176 (2176–2176) | 11066 (11066–11097) | 2176 (2176–2176) | 2176 (2176–2176) | – | – |
| Script compile and execution (ms) | 234 (205–264) | 251 (249–277) | 202 (181–222) | 212 (186–220) | 275 (259–291) | 206 (198–207) | 1096 (1082–1123) | – | – |
| Blocking time before usable (ms, tasks over 50 ms) | 0 (0–18) | 0 (0–0) | 0 (0–0) | 0 (0–0) | 102 (97–125) | 0 (0–0) | 658 (640–661) | – | – |
| Content loading and index (ms) | 117 (107–270) | 126 (106–142) | 87 (84–99) | 80 (76–83) | 125 (104–145) | 118 (103–121) | 3454 (3393–3456) | – | – |
| Persistence open and load (ms) | 5 (5–12) | 94 (93–96) | 94 (93–98) | 93 (92–95) | 5 (5–7) | 5 (5–6) | 143 (131–166) | – | – |
| Progress derivation, total (ms) | 3.4 (3.0–6.1) | 20.2 (19.8–21.0) | 17.3 (16.6–21.2) | 17.7 (17.2–20.6) | 2.9 (2.7–3.0) | 3.0 (3.0–3.2) | 107.8 (100.7–124.7) | – | – |
|   attempt replay for reviews (ms) | 0.1 (0.0–0.1) | 4.2 (4.0–4.4) | 3.5 (3.4–4.3) | 3.6 (3.5–4.0) | 0.1 (0.0–0.1) | 0.1 (0.0–0.1) | 17.1 (14.6–20.5) | – | – |
|   mastery (ms) | 1.0 (0.9–3.4) | 3.0 (3.0–3.3) | 2.4 (2.3–3.2) | 2.5 (2.5–3.3) | 0.9 (0.8–1.0) | 0.9 (0.9–1.0) | 20.2 (15.4–22.9) | – | – |
|   concept evidence (ms) | 0.5 (0.4–0.5) | 4.0 (3.9–4.2) | 3.7 (3.5–4.5) | 3.8 (3.6–3.9) | 0.4 (0.4–0.5) | 0.4 (0.4–0.5) | 26.4 (19.9–34.6) | – | – |
| JS heap after start-up and GC (MiB) | 22.3 (22.3–22.3) | 24.2 (24.2–24.2) | 24.2 (24.2–24.3) | 24.3 (24.2–24.3) | 22.6 (22.6–22.6) | 22.4 (22.4–22.4) | 11.4 (11.3–11.7) | – | – |
| Then open a question (ms) | 56 (42–61) | 55 (40–62) | 40 (40–57) | 46 (39–56) | – | 59 (41–64) | 17351 (17269–17473) | – | – |
| Then open a lesson (ms) | 43 (40–45) | 40 (39–44) | 26 (24–38) | 40 (26–51) | – | 44 (42–45) | 504 (453–617) | – | – |
| Then open the project catalogue (ms) | 28 (19–66) | 25 (19–34) | 27 (19–29) | 28 (20–37) | – | 27 (26–34) | 366 (344–389) | – | – |
| Then open a project page (ms) | 30 (22–36) | 33 (23–51) | 28 (24–37) | 29 (23–51) | – | 31 (29–35) | 565 (486–572) | – | – |
| JS heap after opening them, with all content loaded (MiB) | 23.7 (23.7–23.7) | 25.5 (25.5–25.5) | 25.5 (25.5–25.5) | 25.5 (25.5–25.5) | – | 23.7 (23.7–23.7) | 25.4 (25.4–25.4) | – | – |
| JS transferred in total by then (KiB) | 3493 (3491–3493) | 3493 (3482–3493) | 0 (0–0) | 0 (0–0) | – | 3496 (3476–3499) | 3493 (3493–3493) | – | – |
| Part 8.2: Home Continue button usable (ms) | – | – | – | – | – | – | – | 658 (643–683) | 6813 (6719–6862) |
| Part 8.2: then its activity usable (ms after the click) | – | – | – | – | – | – | – | 417 (410–474) | 19185 (910–19250) |
| Part 8.2: launch to first useful activity (ms) | – | – | – | – | – | – | – | 1075 (1073–1137) | 25941 (7684–26112) |

## After (`1ef9d59`)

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
| Dashboard (or page) usable (ms) | 569 (560–750) | 667 (649–677) | 587 (571–646) | 601 (586–677) | 983 (942–1075) | 573 (552–591) | 6662 (6613–6726) | – | – |
| Dashboard heading shown (ms) | 553 (545–733) | 642 (625–651) | 564 (547–622) | 576 (562–652) | 983 (942–1075) | 557 (535–575) | 6522 (6451–6570) | – | – |
| First Contentful Paint (ms) | 156 (140–332) | 156 (144–164) | 124 (112–136) | 120 (104–156) | 164 (140–188) | 140 (124–168) | 2004 (1996–2016) | – | – |
| Largest Contentful Paint (ms) | 592 (580–620) | 680 (664–688) | 360 (288–592) | 296 (284–636) | 1020 (980–1112) | 276 (264–296) | 5820 (5704–5832) | – | – |
| Requests before usable | 103 (103–103) | 103 (103–103) | 103 (103–103) | 103 (103–103) | 251 (251–251) | 102 (102–102) | 102 (102–102) | – | – |
| JS transferred before usable (KiB) | 641 (641–641) | 641 (641–641) | 0 (0–0) | 0 (0–0) | 3679 (3661–3699) | 641 (641–641) | 641 (641–641) | – | – |
| JS compressed size before usable (KiB) | 612 (612–612) | 612 (612–612) | 2207 (2207–2207) | 2207 (2207–2207) | 3607 (3589–3627) | 612 (612–612) | 612 (612–612) | – | – |
| JS uncompressed size before usable (KiB) | 2207 (2207–2207) | 2207 (2207–2207) | 2207 (2207–2207) | 2207 (2207–2207) | 11515 (11455–11569) | 2207 (2207–2207) | 2207 (2207–2207) | – | – |
| Script compile and execution (ms) | 201 (197–257) | 244 (242–259) | 197 (183–203) | 196 (181–206) | 256 (254–275) | 202 (200–205) | 1090 (1010–1119) | – | – |
| Blocking time before usable (ms, tasks over 50 ms) | 0 (0–30) | 0 (0–0) | 0 (0–0) | 0 (0–0) | 93 (90–98) | 0 (0–0) | 665 (577–683) | – | – |
| Content loading and index (ms) | 114 (106–200) | 108 (101–116) | 82 (75–99) | 85 (74–98) | 106 (101–125) | 116 (100–121) | 3481 (3365–3514) | – | – |
| Persistence open and load (ms) | 6 (5–8) | 95 (93–97) | 96 (91–152) | 105 (94–109) | 5 (5–6) | 5 (5–6) | 144 (132–156) | – | – |
| Progress derivation, total (ms) | 3.5 (3.0–3.7) | 20.3 (19.1–31.3) | 17.2 (17.0–22.4) | 20.0 (17.6–24.3) | 2.8 (2.8–3.5) | 3.1 (2.9–3.4) | 103.0 (91.4–122.2) | – | – |
|   attempt replay for reviews (ms) | 0.0 (0.0–0.1) | 4.0 (3.0–13.6) | 3.6 (3.5–5.0) | 3.9 (3.4–6.1) | 0.1 (0.0–0.1) | 0.1 (0.0–0.1) | 16.2 (14.4–18.9) | – | – |
|   mastery (ms) | 1.0 (1.0–1.2) | 3.2 (3.0–3.8) | 2.4 (2.2–3.2) | 2.6 (2.4–2.8) | 0.9 (0.9–1.1) | 0.9 (0.9–1.0) | 17.1 (12.5–27.5) | – | – |
|   concept evidence (ms) | 0.6 (0.4–0.6) | 4.2 (4.0–4.6) | 3.8 (3.6–4.4) | 4.6 (4.0–4.9) | 0.4 (0.4–0.5) | 0.5 (0.4–0.5) | 25.3 (23.1–26.3) | – | – |
| JS heap after start-up and GC (MiB) | 23.1 (23.1–23.1) | 25.0 (25.0–25.0) | 25.0 (25.0–25.0) | 25.0 (25.0–25.0) | 23.3 (23.3–23.3) | 23.1 (23.1–23.1) | 11.5 (11.4–11.6) | – | – |
| Then open a question (ms) | 56 (56–58) | 56 (43–62) | 41 (39–62) | 40 (38–57) | – | 60 (40–63) | 18299 (18251–18360) | – | – |
| Then open a lesson (ms) | 40 (38–43) | 42 (39–44) | 38 (26–51) | 41 (26–56) | – | 43 (43–50) | 615 (522–628) | – | – |
| Then open the project catalogue (ms) | 27 (26–65) | 28 (18–35) | 30 (27–37) | 29 (26–33) | – | 28 (25–29) | 370 (346–398) | – | – |
| Then open a project page (ms) | 31 (21–32) | 33 (24–38) | 32 (28–33) | 29 (23–34) | – | 31 (26–32) | 544 (509–559) | – | – |
| JS heap after opening them, with all content loaded (MiB) | 24.5 (24.5–24.5) | 26.2 (26.2–26.2) | 26.2 (26.2–26.2) | 26.2 (26.2–26.2) | – | 24.5 (24.5–24.5) | 26.2 (26.2–26.2) | – | – |
| JS transferred in total by then (KiB) | 3624 (3591–3634) | 3625 (3604–3634) | 0 (0–0) | 0 (0–0) | – | 3629 (3558–3640) | 3632 (3632–3632) | – | – |
| Part 8.2: Home Continue button usable (ms) | – | – | – | – | – | – | – | 666 (643–687) | 6810 (6761–6932) |
| Part 8.2: then its activity usable (ms after the click) | – | – | – | – | – | – | – | 481 (445–500) | 20129 (20102–20293) |
| Part 8.2: launch to first useful activity (ms) | – | – | – | – | – | – | – | 1142 (1118–1176) | 26938 (26930–27156) |
