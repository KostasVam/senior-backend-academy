# Part 9B.1 progress

Resumable checkpoints. Each line says what was done and where it is recorded.

| # | Date | Checkpoint | Commit |
| --- | --- | --- | --- |
| 1 | 2026-12-22 | Baseline verified (`main` = `05454a8`, `v3.10.0`, DATA_VERSION 6). Plan written. Storage benchmark suite and synthetic snapshot generator added (`bench/suites/storage.ts`, `bench/synthetic/snapshots.ts`); the database size measure reproduced in `src/domain/sync/size.ts`. | `cb7e20a` |
| 2 | 2026-12-22 | PERF-014 measured (format 1 limit reached at about 4,200 mixed answers). Strategy E chosen: cloud format 2, head plus immutable content-addressed parts. Engine, envelope, part store (memory, IndexedDB), migration `20261222000000_history_parts.sql`, unit and engine tests. | `cb7e20a` |
| 3 | 2026-12-22 | Review of the migration against Part 8.1: first-party guard and coach deletions restored in the replaced functions, restrictive `client_id` policy on `history_parts`. Backups in format 2 read with their parts. Format 2 written only once a part exists. pgTAP and local-stack tests. | `f08a03b` |
| 4 | 2026-12-22 | Storage status in Settings. Sync round cost halved (structural comparison, no rebuild when the cloud is unchanged, cheap generation read). Rollback SQL with a format 2 guard. | `57c4f56` |
| 5 | 2026-12-22 | Older-data-version parts migrated; newer copies refused before fetching parts; best-effort part cache; failure tests (storage full, interrupted download, concurrent rounds, export and re-import). | `e6d862e` |
| 6 | 2026-12-22 | Concept loading (branch `part9b1-concept`, from `05454a8`): the concept page loads its own items (`src/content/conceptItems.ts`, primer bodies); equivalence test over every concept; a failed content load asks once whether another build is published; e2e for the deep link and the bounded failure; concept journeys in `scripts/measure-startup.ts`. | `3b495f5` (concept branch) |
| 7 | 2026-12-22 | Production change set and report draft; v3.9.0 and v3.10.0 built in temporary worktrees for the concept measurement. | `d6be795` |
| 8 | 2026-12-22 | Concept measurement (101 ms against 932 ms). Five AI reviews; confirmed findings fixed with tests (re-seal on deletion, compaction, base parts, held parts, restore downgrade, manifest check, rollback lock, published-build check). 250,000 answers measured. Report, roadmap, backlog, budgets. Concept PR #12 opened. | `674e2f4`, `a9c42e5` |

## Phase status

| Phase | Status |
| --- | --- |
| 1 Investigate PERF-014 | done |
| 2 Strategy comparison | done |
| 3 Implementation | done (storage) |
| 4 Integrity tests | done (unit, engine, pgTAP and cloud tests written; pgTAP and cloud run in CI only) |
| 5 Storage status | done |
| 6 Concept loading | done |
| 7 Performance acceptance | done (concept target met; sync limits recorded) |
| 8 Review | done (AI review, five areas) |
| 9 Documents, PRs, CI | documents done; PRs open; CI in progress |
