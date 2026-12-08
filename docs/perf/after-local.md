Target: local production build, gzip static server. Browser: msedge 158.0.4370.61. 5 runs per scenario; median, with the range in brackets.

- cold-empty: Cold load, empty storage (desktop, unthrottled)
- cold-history: Cold load, synthetic history of 2,400 answers (desktop, unthrottled)
- warm: Warm load: repeat visit with the service worker installed, with history
- offline: Offline load after installation, with history
- cold-question: Cold load straight into a question page, empty storage (desktop, unthrottled)
- cold-mobile: Cold load, empty storage, mobile viewport (390×844, unthrottled)
- slow-mobile: Cold load with history, mobile viewport, 4× CPU slowdown, 1.6 Mbit/s and 150 ms latency

| Metric | cold-empty | cold-history | warm | offline | cold-question | cold-mobile | slow-mobile |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Dashboard (or page) usable (ms) | 649 (563–667) | 697 (665–857) | 658 (629–673) | 664 (627–691) | 861 (828–913) | 615 (569–691) | 6216 (6164–6321) |
| Dashboard heading shown (ms) | 567 (535–648) | 648 (636–729) | 612 (603–630) | 622 (600–626) | 861 (828–913) | 552 (532–566) | 5984 (5938–6087) |
| First Contentful Paint (ms) | 168 (128–204) | 156 (132–172) | 132 (124–156) | 136 (128–156) | 156 (136–188) | 164 (116–176) | 1904 (1884–1960) |
| Largest Contentful Paint (ms) | 612 (204–672) | 716 (676–868) | 132 (124–648) | 688 (128–704) | 952 (856–1020) | 604 (116–644) | 6168 (1884–6296) |
| Requests before usable | 95 (95–95) | 95 (95–95) | 95 (95–95) | 95 (95–95) | 251 (251–251) | 94 (94–94) | 94 (94–94) |
| JS transferred before usable (KiB) | 548 (548–548) | 548 (548–548) | 0 (0–0) | 0 (0–0) | 3267 (3258–3269) | 548 (548–548) | 548 (548–548) |
| JS compressed size before usable (KiB) | 522 (522–522) | 522 (522–522) | 1857 (1857–1857) | 1857 (1857–1857) | 3195 (3186–3197) | 522 (522–522) | 522 (522–522) |
| JS uncompressed size before usable (KiB) | 1857 (1857–1857) | 1857 (1857–1857) | 1857 (1857–1857) | 1857 (1857–1857) | 9949 (9930–9956) | 1857 (1857–1857) | 1857 (1857–1857) |
| Script compile and execution (ms) | 191 (184–212) | 231 (229–239) | 222 (215–227) | 223 (218–226) | 213 (206–230) | 185 (180–220) | 1038 (979–1123) |
| Blocking time before usable (ms, tasks over 50 ms) | 0 (0–0) | 0 (0–0) | 0 (0–0) | 0 (0–0) | 63 (61–69) | 0 (0–0) | 553 (484–623) |
| Content loading and index (ms) | 127 (99–141) | 109 (105–142) | 74 (70–77) | 75 (71–76) | 115 (104–140) | 103 (99–113) | 3148 (3129–3202) |
| Persistence open and load (ms) | 7 (6–8) | 106 (102–187) | 105 (103–120) | 109 (106–114) | 7 (5–7) | 6 (5–8) | 168 (153–178) |
| Progress derivation, total (ms) | 2.9 (2.7–3.8) | 21.3 (21.0–22.3) | 22.5 (21.3–23.4) | 22.3 (20.9–23.4) | 2.8 (2.6–3.9) | 2.9 (2.8–3.8) | 130.1 (96.0–132.3) |
|   attempt replay for reviews (ms) | 0.1 (0.0–0.1) | 4.1 (4.1–4.4) | 4.3 (3.9–5.6) | 4.6 (4.0–5.2) | 0.1 (0.0–0.1) | 0.1 (0.0–0.1) | 18.8 (13.8–23.8) |
|   mastery (ms) | 0.8 (0.8–1.0) | 3.4 (2.9–5.3) | 3.2 (3.1–4.7) | 3.4 (3.1–4.2) | 0.9 (0.9–1.0) | 0.8 (0.8–1.1) | 24.3 (16.0–29.3) |
|   concept evidence (ms) | 0.5 (0.4–0.5) | 3.9 (3.6–4.1) | 3.9 (3.6–5.1) | 4.3 (3.5–4.8) | 0.4 (0.3–0.7) | 0.5 (0.5–0.8) | 29.1 (14.1–35.2) |
| JS heap after start-up and GC (MiB) | 17.9 (17.9–17.9) | 19.7 (19.7–19.7) | 19.7 (19.7–19.7) | 19.7 (19.7–19.7) | 18.2 (18.2–18.2) | 17.9 (17.9–17.9) | 10.2 (10.1–10.2) |
| Then open a question (ms) | 47 (41–53) | 48 (39–50) | 49 (35–53) | 48 (39–50) | – | 61 (36–65) | 13442 (13390–13492) |
| Then open a lesson (ms) | 42 (41–45) | 43 (39–47) | 43 (42–44) | 40 (24–44) | – | 44 (44–47) | 481 (425–551) |
| JS heap after opening them, with all content loaded (MiB) | 18.7 (18.7–18.7) | 20.4 (20.4–20.4) | 20.4 (20.4–20.4) | 20.4 (20.4–20.4) | – | 18.7 (18.7–18.7) | 20.4 (20.4–20.4) |
| JS transferred in total by then (KiB) | 3181 (3176–3185) | 3188 (3174–3193) | 0 (0–0) | 0 (0–0) | – | 3187 (3187–3207) | 3181 (3181–3181) |
