# Part 7B: start-up

## Setup

|             |                                                                                                                 |
| ----------- | --------------------------------------------------------------------------------------------------------------- |
| Builds      | Local production builds of `e65c5e4` (`v3.2.0`) and `809f07a` (Part 7B), without a sync configuration           |
| Command     | `npm run build && npm run perf:startup`                                                                         |
| Browser     | msedge 158.0.4370.61                                                                                            |
| Runs        | 5 per scenario, on one machine, with emulated throttling for slow mobile                                        |
| Raw results | `part7b-before-local.json` (`v3.2.0`) and `part7b-after-local.json` (Part 7B), with every run of every scenario |

The scenarios are those of `part7d-local.md`. Slow mobile is a cold load with history, a mobile viewport, 4× CPU
slowdown, 1.6 Mbit/s and 150 ms latency.

## Medians

| Metric                                       | `v3.2.0`  | Part 7B   |
| -------------------------------------------- | --------- | --------- |
| Dashboard usable, cold-empty                 | 583 ms    | 593 ms    |
| Dashboard usable, slow-mobile                | 6,566 ms  | 6,679 ms  |
| Compressed JS before usable                  | 590 KiB   | 598 KiB   |
| Requests before usable                       | 101       | 101       |
| Question opened during the slow-mobile start | 15,982 ms | 17,195 ms |
| JS transferred in total, cold-empty          | 3,339 KiB | 3,496 KiB |

## Reading

- **Before usable.** The app loads 8 KiB more compressed JavaScript and the same number of requests. The growth is
  the larger metadata index: the incident metadata and the new lessons. Incident exhibits stay in lazy chunks; the
  metadata test asserts the exact set of keys loaded at start-up.
- **Desktop.** The cold-empty dashboard time is within run-to-run noise.
- **Slow mobile.** A question opened during start-up waits about 1.2 s longer for the background content load. This
  is the known trade-off of loading all content in the background, and it grows with the content. Loading per module
  would remove it; it is in `docs/BACKLOG.md` and was not attempted in Part 7B.
- **Total JavaScript.** About 157 KiB more is transferred in total once all content has loaded. This was not
  attributed chunk by chunk.
- **Limits.** One machine; throttling is emulated.
