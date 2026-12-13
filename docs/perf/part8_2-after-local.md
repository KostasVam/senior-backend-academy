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
| Dashboard (or page) usable (ms) | 595 (581–727) | 670 (662–693) | 597 (570–711) | 589 (582–646) | 1057 (957–1057) | 596 (566–603) | 6773 (6659–6834) | – | – |
| Dashboard heading shown (ms) | 580 (565–709) | 644 (638–669) | 574 (545–685) | 565 (558–621) | 1057 (957–1057) | 580 (549–588) | 6603 (6494–6672) | – | – |
| First Contentful Paint (ms) | 180 (136–252) | 144 (140–168) | 116 (96–176) | 116 (100–132) | 152 (144–168) | 152 (128–168) | 2020 (1964–2220) | – | – |
| Largest Contentful Paint (ms) | 604 (592–640) | 688 (376–700) | 620 (584–724) | 300 (284–348) | 1080 (984–1088) | 300 (264–308) | 5836 (5724–5924) | – | – |
| Requests before usable | 103 (103–103) | 103 (103–103) | 103 (103–103) | 103 (103–103) | 251 (251–251) | 102 (102–102) | 102 (102–102) | – | – |
| JS transferred before usable (KiB) | 631 (631–631) | 631 (631–631) | 0 (0–0) | 0 (0–0) | 3553 (3536–3553) | 631 (631–631) | 631 (631–631) | – | – |
| JS compressed size before usable (KiB) | 603 (603–603) | 603 (603–603) | 2167 (2167–2167) | 2167 (2167–2167) | 3482 (3464–3482) | 603 (603–603) | 603 (603–603) | – | – |
| JS uncompressed size before usable (KiB) | 2167 (2167–2167) | 2167 (2167–2167) | 2167 (2167–2167) | 2167 (2167–2167) | 11095 (11036–11095) | 2167 (2167–2167) | 2167 (2167–2167) | – | – |
| Script compile and execution (ms) | 221 (205–231) | 251 (237–263) | 215 (177–242) | 193 (175–205) | 275 (260–280) | 216 (212–219) | 1079 (917–1189) | – | – |
| Blocking time before usable (ms, tasks over 50 ms) | 0 (0–0) | 0 (0–0) | 0 (0–0) | 0 (0–0) | 102 (98–108) | 0 (0–0) | 638 (506–737) | – | – |
| Content loading and index (ms) | 135 (114–189) | 112 (109–137) | 91 (77–124) | 86 (81–127) | 124 (114–159) | 132 (111–142) | 3467 (3435–3522) | – | – |
| Persistence open and load (ms) | 6 (5–7) | 95 (94–96) | 96 (93–98) | 100 (97–104) | 6 (5–6) | 5 (5–5) | 148 (135–164) | – | – |
| Progress derivation, total (ms) | 3.0 (2.9–4.0) | 22.2 (21.0–23.0) | 17.2 (17.1–18.4) | 17.9 (17.3–19.0) | 3.1 (2.8–3.8) | 2.9 (2.8–3.2) | 118.3 (112.0–132.4) | – | – |
|   attempt replay for reviews (ms) | 0.1 (0.0–0.2) | 4.5 (4.0–5.5) | 3.5 (3.5–4.1) | 3.6 (3.3–4.4) | 0.1 (0.1–0.1) | 0.0 (0.0–0.0) | 19.4 (15.2–32.1) | – | – |
|   mastery (ms) | 1.0 (0.8–1.2) | 3.6 (2.8–3.8) | 2.4 (2.3–2.5) | 2.6 (2.3–2.8) | 0.9 (0.8–1.0) | 0.9 (0.8–1.0) | 19.4 (17.9–22.5) | – | – |
|   concept evidence (ms) | 0.5 (0.4–0.6) | 4.3 (4.1–4.8) | 4.0 (3.7–4.8) | 4.0 (3.6–4.9) | 0.5 (0.3–0.9) | 0.5 (0.5–0.5) | 26.0 (22.9–26.6) | – | – |
| JS heap after start-up and GC (MiB) | 22.2 (22.2–22.2) | 24.1 (24.1–24.1) | 24.1 (24.1–24.1) | 24.1 (24.1–24.1) | 22.5 (22.5–22.5) | 22.3 (22.2–22.3) | 11.3 (11.2–11.6) | – | – |
| Then open a question (ms) | 53 (42–72) | 54 (51–60) | 48 (39–51) | 45 (37–57) | – | 59 (58–67) | 17307 (17242–17420) | – | – |
| Then open a lesson (ms) | 43 (40–43) | 39 (39–41) | 38 (38–43) | 40 (38–45) | – | 45 (43–48) | 536 (485–651) | – | – |
| Then open the project catalogue (ms) | 30 (22–33) | 28 (27–37) | 30 (27–31) | 28 (28–35) | – | 27 (27–29) | 348 (298–361) | – | – |
| Then open a project page (ms) | 33 (23–39) | 35 (33–38) | 31 (30–33) | 35 (29–37) | – | 29 (29–35) | 568 (498–579) | – | – |
| JS heap after opening them, with all content loaded (MiB) | 23.6 (23.6–23.6) | 25.3 (25.3–25.3) | 25.3 (25.3–25.3) | 25.3 (25.3–25.3) | – | 23.6 (23.6–23.6) | 25.3 (25.3–25.3) | – | – |
| JS transferred in total by then (KiB) | 3490 (3490–3491) | 3490 (3489–3491) | 0 (0–0) | 0 (0–0) | – | 3496 (3486–3496) | 3490 (3490–3490) | – | – |
| Part 8.2: Home Continue button usable (ms) | – | – | – | – | – | – | – | 671 (660–685) | 6923 (6871–6964) |
| Part 8.2: then its activity usable (ms after the click) | – | – | – | – | – | – | – | 459 (430–520) | 19239 (19136–19261) |
| Part 8.2: launch to first useful activity (ms) | – | – | – | – | – | – | – | 1137 (1094–1191) | 26132 (26083–26203) |
