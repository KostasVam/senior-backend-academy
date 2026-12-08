Target: deployed site. Browser: msedge 158.0.4370.61. 5 runs per scenario; median, with the range in brackets.

- cold-empty: Cold load, empty storage (desktop, unthrottled)
- cold-history: Cold load, synthetic history of 2,400 answers (desktop, unthrottled)
- warm: Warm load: repeat visit with the service worker installed, with history
- slow-mobile: Cold load with history, mobile viewport, 4× CPU slowdown, 1.6 Mbit/s and 150 ms latency

| Metric | cold-empty | cold-history | warm | slow-mobile |
| --- | --- | --- | --- | --- |
| Dashboard (or page) usable (ms) | 927 (910–2134) | 981 (922–1068) | 788 (770–803) | 19264 (19242–19306) |
| Dashboard heading shown (ms) | 927 (910–2134) | 981 (922–1068) | 788 (770–803) | 19264 (19242–19306) |
| First Contentful Paint (ms) | 304 (252–872) | 176 (172–300) | 224 (140–228) | 2488 (1892–2568) |
| Largest Contentful Paint (ms) | 1008 (872–1036) | 1052 (960–1140) | 844 (824–876) | 19452 (19424–19572) |
| Requests before usable | 251 (251–251) | 251 (251–251) | 251 (251–251) | 251 (251–251) |
| JS transferred before usable (KiB) | 3277 (3232–3285) | 3269 (3196–3285) | 0 (0–0) | 3019 (2984–3019) |
| JS compressed size before usable (KiB) | 3205 (3159–3213) | 3196 (3124–3213) | 9686 (9590–9703) | 2947 (2912–2947) |
| JS uncompressed size before usable (KiB) | 9680 (9546–9703) | 9649 (9435–9703) | 9686 (9590–9703) | 8858 (8755–8858) |
| Script compile and execution (ms) | 181 (177–233) | 236 (217–252) | 235 (227–246) | 1443 (1324–1546) |
| Blocking time before usable (ms, tasks over 50 ms) | 32 (29–55) | 38 (35–60) | 45 (42–51) | 956 (803–1025) |
| Content loading and index (ms) | – | – | – | – |
| Persistence open and load (ms) | – | – | – | – |
| Progress derivation, total (ms) | – | – | – | – |
|   attempt replay for reviews (ms) | – | – | – | – |
|   mastery (ms) | – | – | – | – |
|   concept evidence (ms) | – | – | – | – |
| JS heap after start-up and GC (MiB) | 16.6 (16.6–16.6) | 18.4 (18.4–18.4) | 18.4 (18.4–18.4) | 18.6 (18.5–18.6) |
| Then open a question (ms) | 57 (56–210) | 59 (50–238) | 48 (35–58) | 583 (557–727) |
| Then open a lesson (ms) | 91 (50–189) | 54 (51–208) | 43 (41–51) | 468 (320–474) |
