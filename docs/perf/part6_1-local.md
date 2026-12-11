# Part 6.1: start-up in local-only mode

## Setup

| | |
| --- | --- |
| Build | Local production build without a sync configuration, the deployed default |
| Command | `npm run build && npm run perf:startup -- --out docs/perf/part6_1-local.json` |
| Runs | 5 per scenario, in the same environment as `part6-local.md` |
| Raw results | `part6_1-local.json` |

## Medians, Part 6 against Part 6.1

| Metric | Scenario | Part 6 | Part 6.1 |
| --- | --- | --- | --- |
| Dashboard usable (ms) | cold-empty | 614 | 564 |
| | cold-history | 656 | 669 |
| | warm | 616 | 643 |
| | slow-mobile | 6425 | 6398 |
| Requests before usable | most scenarios | 98 | 99 |
| JS compressed before usable (KiB) | cold | 552 | 557 |
| Persistence open and load (ms) | cold-history | 93 | 103 |
| | slow-mobile | 139 | 158 |

## Reading

- Start-up times are within run-to-run noise.
- Local-only start-up adds one request and 5 KiB of compressed JavaScript: the sync status store
  and the Settings indicator.
- Opening storage with history takes about 10 ms longer. The database now has a `sync` store,
  and each write updates a generation counter.
- A request listing of a cold load confirmed the following:
  - No sync or Supabase chunk is loaded.
  - No request goes to any origin other than the site.
  - The Supabase client (about 217 KB uncompressed) loads only for an account profile or an
    OAuth callback.
