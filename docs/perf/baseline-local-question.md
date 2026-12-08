Target: local production build, gzip static server. Browser: msedge 158.0.4370.61. 5 runs per scenario; median, with the range in brackets.

- cold-question: Cold load straight into a question page, empty storage (desktop, unthrottled)

| Metric | cold-question |
| --- | --- |
| Dashboard (or page) usable (ms) | 838 (806–903) |
| Dashboard heading shown (ms) | 838 (806–903) |
| First Contentful Paint (ms) | 236 (176–240) |
| Largest Contentful Paint (ms) | 940 (840–980) |
| Requests before usable | 251 (251–251) |
| JS transferred before usable (KiB) | 3254 (3234–3254) |
| JS compressed size before usable (KiB) | 3181 (3162–3181) |
| JS uncompressed size before usable (KiB) | 9704 (9648–9704) |
| Script compile and execution (ms) | 212 (195–219) |
| Blocking time before usable (ms, tasks over 50 ms) | 49 (42–51) |
| Content loading and index (ms) | 399 (371–414) |
| Persistence open and load (ms) | 6 (5–7) |
| Progress derivation, total (ms) | 3.6 (3.2–4.5) |
|   attempt replay for reviews (ms) | 0.1 (0.0–0.1) |
|   mastery (ms) | 1.0 (0.9–1.9) |
|   concept evidence (ms) | 0.5 (0.5–0.6) |
| JS heap after start-up and GC (MiB) | 16.9 (16.9–16.9) |
| Then open a question (ms) | – |
| Then open a lesson (ms) | – |
