# Part 9B.1 plan: long-term learner data storage, sync and selective concept loading

Authorised by the owner on 2026-12-22. Baseline: `main` at `05454a8` (`v3.10.0`, release commit `f5075fb`;
`APP_VERSION` 3.10.0, `DATA_VERSION` 6; coach context schema 2 and guide 6 in production).

Scope, and nothing else:
1. PERF-014: keep the complete learner history in the cloud copy past the 5 MiB limit.
2. The first concept page load measured before the Part 9B merge (72 → 840 ms on the desktop).
3. Correctness, compatibility, diagnostics and tests directly related to the two.

Not in scope: Part 9C, 9D, 9E, 7C, content work, private hosting, PWA, CI refactoring, an engine rewrite, a UI
redesign, PERF-008 and PERF-013 (unless a confirmed problem here needs them).

## Delivery

Two independent pull requests from `main`, so that each can be deployed on its own:

| PR | Branch | Contains | Production |
| --- | --- | --- | --- |
| Storage | `part9b1-storage` | Measurements, the cloud history format, the database migration, the client, storage status in Settings, tests, this plan, progress, report, runbook | Migration before the client (`docs/PRODUCTION_CHANGE_SET_9B1.md`) |
| Concept loading | `part9b1-concept` | Selective concept loading, content load recovery, their tests | None: merging deploys Pages |

The plan, progress and report live on the storage branch. The concept branch changes no document those files
are in, so the two merge in either order.

## Phases (checkpoints in `PART9B1_PROGRESS.md`)

1. **Investigate PERF-014.** Read the client, database and provider limits; measure every representation (export
   file, request body, the database's own measure, gzip, device copies, backups) on deterministic synthetic
   snapshots with real response shapes, 1,000 to 100,000 attempts, larger where the machine allows.
2. **Compare strategies A to E** with measured numbers: raise the limit, compress the snapshot, incremental events,
   chunked history, hybrid. Choose the simplest one that keeps every record and does not resend the whole history
   for one answer.
3. **Implement** the chosen design end to end: client, database migration (not applied), rollback, pgTAP and
   cloud tests, compatibility with `v3.10.0` clients and stored data.
4. **Integrity tests**: the Part 9B PERF-014 tests kept; failure modes (interrupted, duplicated and stale writes,
   divergent devices, account switch, corrupted data, missing parts); differential checks of the complete records
   and of every derived view before and after.
5. **Storage status** in Settings: local and cloud state, last sync, how close a limit is, how to export.
6. **Concept page loading**: trace, measure, load only what a concept page needs; content load failure recovery.
7. **Performance acceptance**: before and after tables, `v3.9.0`, `v3.10.0` and the branch.
8. **Independent AI review** in five areas, findings verified, fixed or rejected with reasons.
9. **Documents, runbook, pull requests, CI.** No merge, deploy, migration, tag or release.

## Rules kept

- Synthetic data only; no production data, no production change, no secret touched.
- `DATA_VERSION` stays 6 unless the learner data format itself changes (it does not in this plan).
- Separate version numbers: learner data (`DATA_VERSION`), cloud transport (`syncFormat`), coach context schema,
  application version.
- An older client never writes over data it cannot read.
- No AI attribution in commits. Bounded resource use on the owner's machine; no change to PATH or Docker.
