cold-empty 1/5: usable at 2219 ms
cold-empty 2/5: usable at 728 ms
cold-empty 3/5: usable at 689 ms
cold-empty 4/5: usable at 694 ms
cold-empty 5/5: usable at 683 ms
cold-history 1/5: usable at 716 ms
cold-history 2/5: usable at 780 ms
cold-history 3/5: usable at 723 ms
cold-history 4/5: usable at 790 ms
cold-history 5/5: usable at 830 ms
warm 1/5: usable at 717 ms
warm 2/5: usable at 711 ms
warm 3/5: usable at 677 ms
warm 4/5: usable at 709 ms
warm 5/5: usable at 689 ms
cold-question 1/5: usable at 882 ms
cold-question 2/5: usable at 1005 ms
cold-question 3/5: usable at 954 ms
cold-question 4/5: usable at 961 ms
cold-question 5/5: usable at 918 ms
slow-mobile 1/5: usable at 5388 ms
slow-mobile 2/5: usable at 5418 ms
slow-mobile 3/5: usable at 5529 ms
slow-mobile 4/5: usable at 5548 ms
slow-mobile 5/5: usable at 5411 ms
Target: deployed site. Browser: msedge 158.0.4370.61. 5 runs per scenario; median, with the range in brackets.

- cold-empty: Cold load, empty storage (desktop, unthrottled)
- cold-history: Cold load, synthetic history of 2,400 answers (desktop, unthrottled)
- warm: Warm load: repeat visit with the service worker installed, with history
- cold-question: Cold load straight into a question page, empty storage (desktop, unthrottled)
- slow-mobile: Cold load with history, mobile viewport, 4× CPU slowdown, 1.6 Mbit/s and 150 ms latency

| Metric | cold-empty | cold-history | warm | cold-question | slow-mobile |
| --- | --- | --- | --- | --- | --- |
| Dashboard (or page) usable (ms) | 694 (683–2219) | 780 (716–830) | 709 (677–717) | 954 (882–1005) | 5418 (5388–5548) |
| Dashboard heading shown (ms) | 677 (622–2191) | 721 (682–759) | 646 (632–651) | 954 (882–1005) | 5210 (5144–5300) |
| First Contentful Paint (ms) | 272 (236–724) | 220 (192–244) | 160 (140–172) | 240 (240–312) | 1972 (1920–2008) |
| Largest Contentful Paint (ms) | 724 (704–756) | 732 (232–856) | 172 (140–728) | 1008 (956–1080) | 5396 (1972–5556) |
| Requests before usable | 95 (95–95) | 95 (95–95) | 95 (95–95) | 251 (251–251) | 94 (94–94) |
| JS transferred before usable (KiB) | 555 (555–555) | 555 (555–555) | 0 (0–0) | 3299 (3295–3304) | 555 (555–555) |
| JS compressed size before usable (KiB) | 529 (529–529) | 529 (529–529) | 1857 (1857–1857) | 3227 (3224–3232) | 529 (529–529) |
| JS uncompressed size before usable (KiB) | 1857 (1857–1857) | 1857 (1857–1857) | 1857 (1857–1857) | 9943 (9933–9957) | 1857 (1857–1857) |
| Script compile and execution (ms) | 193 (181–230) | 241 (216–248) | 238 (232–259) | 212 (207–220) | 1127 (1003–1188) |
| Blocking time before usable (ms, tasks over 50 ms) | 0 (0–13) | 0 (0–4) | 0 (0–0) | 57 (54–75) | 661 (556–742) |
| Content loading and index (ms) | 108 (96–457) | 107 (101–120) | 80 (79–99) | 105 (97–115) | 2436 (2398–2459) |
| Persistence open and load (ms) | 6 (5–10) | 111 (109–114) | 114 (111–119) | 7 (5–11) | 160 (150–179) |
| Progress derivation, total (ms) | 3.5 (2.9–9.8) | 26.8 (22.7–28.1) | 25.4 (22.8–27.1) | 4.0 (2.7–4.8) | 129.1 (113.3–164.4) |
|   attempt replay for reviews (ms) | 0.2 (0.1–0.6) | 5.2 (4.3–8.7) | 4.5 (4.3–7.1) | 0.1 (0.1–0.2) | 24.1 (15.7–34.7) |
|   mastery (ms) | 0.9 (0.8–3.6) | 3.4 (3.3–5.9) | 3.3 (3.0–3.6) | 1.3 (0.9–1.8) | 20.3 (9.4–26.2) |
|   concept evidence (ms) | 0.5 (0.4–1.2) | 3.7 (3.6–6.5) | 4.0 (3.8–6.1) | 0.5 (0.4–0.6) | 43.0 (22.7–45.0) |
| JS heap after start-up and GC (MiB) | 17.9 (17.9–17.9) | 19.7 (19.7–19.8) | 19.7 (19.7–19.7) | 18.2 (18.2–18.2) | 9.1 (9.0–11.1) |
| Then open a question (ms) | 59 (48–464) | 61 (48–304) | 50 (39–51) | – | 13075 (13035–13337) |
| Then open a lesson (ms) | 55 (45–202) | 50 (50–222) | 45 (39–46) | – | 418 (348–542) |
| JS heap after opening them, with all content loaded (MiB) | 18.7 (18.7–18.7) | 20.4 (20.4–20.5) | 20.4 (20.4–20.4) | – | 20.4 (20.4–20.4) |
| JS transferred in total by then (KiB) | 3222 (3214–3227) | 3219 (3214–3227) | 0 (0–0) | – | 2691 (2689–2692) |
