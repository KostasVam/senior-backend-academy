# Part 8: start-up

## Setup

|             |                                                                                                                                           |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Builds      | Local production builds of `8244f6a` (`v3.3.0`, from a temporary worktree) and `a6e5c60` (Part 8.0 and 8.1), without a sync configuration |
| Command     | `npm run build && npm run perf:startup -- --out <file>`                                                                                   |
| Browser     | msedge 159.0.4402.55                                                                                                                      |
| Runs        | 5 per scenario, on one machine, with emulated throttling for slow mobile; the two builds were measured one after the other                |
| Raw results | `part8-before-local.json` (`v3.3.0`) and `part8-after-local.json` (Part 8), with every run of every scenario                              |

The scenarios are those of `part7d-local.md`. Slow mobile is a cold load with history, a mobile viewport, 4× CPU
slowdown, 1.6 Mbit/s and 150 ms latency.

## Medians

| Metric                                       | `v3.3.0`  | Part 8    |
| -------------------------------------------- | --------- | --------- |
| Dashboard usable, cold-empty                 | 580 ms    | 571 ms    |
| Dashboard usable, slow-mobile                | 6,624 ms  | 6,632 ms  |
| Compressed JS before usable                  | 598 KiB   | 599 KiB   |
| Requests before usable, cold-empty           | 101       | 102       |
| Question opened during the slow-mobile start | 17,293 ms | 17,316 ms |
| JS transferred in total, cold-empty          | 3,496 KiB | 3,492 KiB |

## Reading

- **Before usable.** Part 8 adds about 1 KiB of compressed JavaScript and one request before the dashboard is usable.
  The extra request was not attributed chunk by chunk. The Coach page, the catalogue (`coach/`, excluded from the
  service-worker precache) and the sharing code are lazy, and `VITE_MCP_URL` is kept out of the start-up chunk
  (`a6e5c60`).
- **Desktop and slow mobile.** Every difference is within run-to-run noise on this machine (the ranges overlap).
- **Total JavaScript.** Unchanged within 4 KiB once all content has loaded; the coach chunks are not loaded by these
  scenarios.
- **The slow-network question delay** (17.3 s) is the known backlog item and is unchanged by Part 8.
- **Limits.** One machine; throttling is emulated. The Edge version differs from the Part 7B record (158), so compare
  these two columns with each other, not with `part7b-local.md`.
