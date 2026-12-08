Target: local production build, gzip static server. Browser: msedge 158.0.4370.61. 5 runs per scenario; median, with the range in brackets.

- cold-empty: Cold load, empty storage (desktop, unthrottled)
- cold-history: Cold load, synthetic history of 2,400 answers (desktop, unthrottled)
- warm: Warm load: repeat visit with the service worker installed, with history
- offline: Offline load after installation, with history
- cold-mobile: Cold load, empty storage, mobile viewport (390×844, unthrottled)
- slow-mobile: Cold load with history, mobile viewport, 4× CPU slowdown, 1.6 Mbit/s and 150 ms latency

| Metric | cold-empty | cold-history | warm | offline | cold-mobile | slow-mobile |
| --- | --- | --- | --- | --- | --- | --- |
| Dashboard usable (ms) | 842 (833–1060) | 930 (908–947) | 790 (755–800) | 775 (761–796) | 840 (817–858) | 20631 (20533–20807) |
| Dashboard heading shown (ms) | 814 (800–1023) | 883 (879–920) | 746 (729–761) | 743 (732–770) | 808 (777–825) | 20428 (20333–20622) |
| First Contentful Paint (ms) | 220 (132–348) | 124 (108–224) | 216 (120–236) | 124 (112–216) | 128 (120–204) | 1908 (1884–2588) |
| Largest Contentful Paint (ms) | 852 (348–872) | 940 (924–960) | 800 (772–820) | 788 (776–820) | 856 (840–876) | 20648 (20540–20820) |
| Requests before usable | 251 (251–251) | 251 (251–251) | 251 (251–251) | 251 (251–251) | 251 (251–251) | 251 (251–251) |
| JS transferred before usable (KiB) | 3253 (3240–3254) | 3249 (3237–3251) | 0 (0–0) | 0 (0–0) | 3250 (3235–3254) | 3254 (3254–3254) |
| JS compressed size before usable (KiB) | 3180 (3167–3181) | 3176 (3164–3178) | 9697 (9675–9704) | 9696 (9675–9697) | 3178 (3163–3181) | 3181 (3181–3181) |
| JS uncompressed size before usable (KiB) | 9697 (9663–9704) | 9689 (9655–9697) | 9697 (9675–9704) | 9696 (9675–9697) | 9695 (9652–9703) | 9704 (9703–9704) |
| Script compile and execution (ms) | 177 (172–226) | 224 (218–232) | 228 (221–236) | 224 (216–224) | 179 (170–188) | 1512 (1307–1613) |
| Blocking time before usable (ms, tasks over 50 ms) | 37 (34–66) | 40 (37–42) | 43 (39–57) | 44 (37–47) | 38 (33–40) | 958 (791–1084) |
| Content loading and index (ms) | 397 (348–480) | 355 (345–395) | 223 (214–236) | 215 (212–225) | 357 (348–390) | 17590 (17510–17779) |
| Persistence open and load (ms) | 5 (5–7) | 99 (97–102) | 98 (98–99) | 100 (98–118) | 5 (5–7) | 156 (150–162) |
| Progress derivation, total (ms) | 3.3 (3.1–3.7) | 21.5 (19.7–22.8) | 21.5 (20.4–22.0) | 20.7 (20.3–22.2) | 3.1 (2.8–3.4) | 133.4 (122.4–173.2) |
|   attempt replay for reviews (ms) | 0.1 (0.1–0.2) | 4.2 (2.7–4.4) | 4.6 (4.2–5.3) | 4.2 (3.9–4.8) | 0.1 (0.1–0.1) | 16.6 (12.3–24.7) |
|   mastery (ms) | 1.0 (0.8–1.0) | 3.7 (3.1–4.7) | 3.0 (2.9–3.6) | 3.1 (2.9–3.5) | 0.9 (0.8–0.9) | 26.5 (17.4–36.8) |
|   concept evidence (ms) | 0.5 (0.4–0.8) | 4.4 (4.2–4.7) | 4.5 (4.2–4.9) | 4.3 (4.2–5.2) | 0.4 (0.4–0.6) | 45.7 (24.9–51.4) |
| JS heap after start-up and GC (MiB) | 16.6 (16.6–16.6) | 18.4 (18.4–18.4) | 18.4 (18.4–18.4) | 18.4 (18.4–18.4) | 16.7 (16.7–16.7) | 18.5 (18.5–18.5) |
| Then open a question (ms) | 47 (46–47) | 46 (40–48) | 39 (34–46) | 46 (34–47) | 57 (33–60) | 635 (609–851) |
| Then open a lesson (ms) | 43 (39–45) | 40 (38–47) | 40 (37–42) | 40 (37–40) | 44 (21–48) | 384 (379–499) |
