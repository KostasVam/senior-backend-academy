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
| Dashboard (or page) usable (ms) | 614 (570–747) | 656 (647–727) | 616 (586–667) | 690 (606–815) | 974 (963–1117) | 586 (567–627) | 6425 (6274–6537) |
| Dashboard heading shown (ms) | 570 (545–728) | 620 (613–669) | 590 (586–601) | 663 (577–782) | 974 (963–1117) | 559 (539–601) | 6232 (6086–6292) |
| First Contentful Paint (ms) | 136 (128–320) | 120 (112–180) | 132 (124–152) | 148 (120–172) | 168 (152–208) | 168 (156–172) | 1936 (1868–2088) |
| Largest Contentful Paint (ms) | 608 (320–636) | 664 (128–688) | 132 (124–152) | 708 (120–828) | 1016 (1000–1156) | 600 (588–640) | 6368 (1936–6448) |
| Requests before usable | 98 (98–98) | 98 (98–98) | 98 (98–98) | 98 (98–98) | 251 (251–251) | 97 (97–97) | 97 (97–97) |
| JS transferred before usable (KiB) | 579 (579–579) | 579 (579–579) | 0 (0–0) | 0 (0–0) | 3292 (3286–3294) | 579 (579–579) | 579 (579–579) |
| JS compressed size before usable (KiB) | 552 (552–552) | 552 (552–552) | 1962 (1962–1962) | 1962 (1962–1962) | 3220 (3214–3222) | 552 (552–552) | 552 (552–552) |
| JS uncompressed size before usable (KiB) | 1962 (1962–1962) | 1962 (1962–1962) | 1962 (1962–1962) | 1962 (1962–1962) | 10041 (10025–10045) | 1962 (1962–1962) | 1962 (1962–1962) |
| Script compile and execution (ms) | 187 (183–219) | 227 (221–250) | 236 (221–249) | 251 (221–257) | 256 (245–257) | 198 (192–210) | 1011 (914–1055) |
| Blocking time before usable (ms, tasks over 50 ms) | 0 (0–4) | 0 (0–0) | 0 (0–0) | 0 (0–1) | 88 (80–95) | 0 (0–0) | 528 (486–587) |
| Content loading and index (ms) | 126 (105–137) | 92 (87–122) | 69 (65–80) | 85 (63–116) | 135 (106–175) | 106 (93–128) | 3229 (3210–3275) |
| Persistence open and load (ms) | 6 (5–7) | 93 (92–99) | 95 (93–99) | 110 (95–200) | 7 (7–11) | 8 (6–8) | 139 (133–156) |
| Progress derivation, total (ms) | 3.1 (2.9–4.0) | 21.1 (20.1–27.4) | 20.5 (20.0–25.8) | 22.5 (20.9–28.5) | 3.4 (3.2–3.7) | 3.8 (3.7–6.5) | 107.7 (96.9–144.2) |
|   attempt replay for reviews (ms) | 0.1 (0.0–0.2) | 5.0 (4.3–8.8) | 4.2 (4.2–4.7) | 4.5 (4.4–7.5) | 0.1 (0.1–0.2) | 0.1 (0.1–0.1) | 18.7 (14.0–33.0) |
|   mastery (ms) | 1.0 (0.9–1.1) | 4.3 (4.1–5.7) | 3.4 (3.2–6.1) | 4.5 (3.3–4.9) | 1.1 (1.0–1.6) | 1.2 (1.1–1.8) | 18.6 (18.5–24.1) |
|   concept evidence (ms) | 0.5 (0.4–0.7) | 3.8 (3.5–4.3) | 3.8 (3.6–4.5) | 4.6 (3.8–5.3) | 0.5 (0.5–0.7) | 0.6 (0.5–0.6) | 24.1 (19.8–36.7) |
| JS heap after start-up and GC (MiB) | 19.2 (19.2–19.2) | 21.0 (21.0–21.0) | 21.0 (21.0–21.0) | 21.0 (21.0–21.0) | 19.4 (19.4–19.4) | 19.2 (19.2–19.2) | 10.6 (10.5–10.7) |
| Then open a question (ms) | 48 (45–48) | 46 (44–48) | 45 (35–50) | 51 (48–62) | – | 68 (41–70) | 14362 (14207–14427) |
| Then open a lesson (ms) | 43 (41–47) | 41 (40–42) | 25 (23–44) | 42 (31–48) | – | 53 (51–57) | 496 (491–612) |
| Then open the project catalogue (ms) | 30 (26–68) | 27 (24–30) | 28 (16–30) | 30 (18–36) | – | 34 (32–36) | 322 (276–345) |
| Then open a project page (ms) | 29 (28–32) | 30 (23–34) | 32 (23–33) | 39 (22–52) | – | 36 (33–42) | 531 (490–556) |
| JS heap after opening them, with all content loaded (MiB) | 20.5 (20.5–20.5) | 22.2 (22.2–22.2) | 22.2 (22.2–22.2) | 22.2 (22.2–22.2) | – | 20.5 (20.5–20.5) | 22.2 (22.2–22.2) |
| JS transferred in total by then (KiB) | 3201 (3192–3203) | 3201 (3173–3203) | 0 (0–0) | 0 (0–0) | – | 3207 (3200–3220) | 3201 (3194–3201) |
