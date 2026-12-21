# Production change set for Part 9B.1

Date: 2026-12-22. **A proposal: nothing here has been applied.** No migration was run against production, no
function was deployed and nothing was merged. Each step needs the owner's approval.

Part 9B.1 has two pull requests:

- **Storage** (`part9b1-storage`): cloud format 2 (a small head and immutable history parts), one database
  migration, the client changes and the storage status in Settings. It needs the production change below.
- **Concept loading** (`part9b1-concept`): the concept page loads its own items, and a failed content load is told
  apart from a new deployment. Client only, no production change beyond the Pages deploy that merging triggers.

**Merging is a client release.** The CI workflow deploys GitHub Pages on every push to `main`
(`.github/workflows/ci.yml`), so merging either pull request ships its client at once.

## What changes

| Layer | Change | File |
| --- | --- | --- |
| Database | New table `history_parts` (owner-only RLS, the restrictive first-party policy of Part 8.1, no update grant, 4 MiB per part). New functions `sync_capabilities`, `put_history_part`, `get_history_parts` (at most 16 a call), `held_history_parts` (which of up to 1,000 ids are stored). `push_snapshot` refuses a head naming a part the account does not hold (`missing_part`), a malformed manifest entry (`invalid_payload`) and a format 1 envelope over a format 2 copy (`sync_format_downgrade`), accepts the backup reason `before-format-change`, and removes unnamed parts older than two days when it takes a backup. `restore_backup` refuses a backup whose parts are gone and a format 1 backup over a format 2 copy; `reset_progress` without a kept backup and `delete_cloud_data` remove the parts. Backup counts include the parts' records. | `supabase/migrations/20261222000000_history_parts.sql` |
| Function | None. `academy-mcp` reads only the coach projection, never the progress payload or the parts. | – |
| Client | Writes format 2 when the database offers parts and at least one part exists (or the copy is already format 2); otherwise format 1, as `v3.10.0`. Reads formats 1 and 2. Storage status in Settings. | `src/domain/sync/*`, `src/app/sync/*`, `src/domain/persistence/*`, `src/features/sync/CloudSyncCard.tsx` |

Unchanged: `DATA_VERSION` 6, the export format, the coach context (schema 2), auth, RLS of the existing tables,
the 5 MiB limit (now on the head), backup retention (7 per user, 30 days).

## Versions involved

| Version | Before | After |
| --- | --- | --- |
| Data version (snapshot shape) | 6 | 6 |
| Cloud sync format (transport) | 1 | 1 or 2 (2 once a history has one part) |
| History part format | – | 1 |
| Database migrations | up to `20261220000000` | adds `20261222000000_history_parts` |
| Coach context schema | 2 | 2 |
| Application | 3.10.0 | recommended 3.11.0 (`docs/PART9B1_REPORT.md`) |

## Order

The migration and the client can go in either order; each leaves production working. **Recommended: the migration
first**, then the merge, so that the new client uses parts from its first sync.

1. **Database migration**, from a checkout of the reviewed `part9b1-storage` tip.
2. **Client: merge the storage pull request.** The push to `main` deploys Pages.
3. **Concept loading:** merge its pull request, before or after; it is independent.

## Behaviour during a partial deployment and with mixed versions

| Database | Client(s) | What happens |
| --- | --- | --- |
| old | new | `sync_capabilities` does not exist (PostgREST `PGRST202`); the client writes format 1 exactly as `v3.10.0`, including "too large" past 5 MiB. |
| new | `v3.10.0` only | Format 1 as today; the new functions are unused. |
| new | new | The first sync of a history large enough for one part writes a head; the database keeps the format 1 copy as a `before-format-change` backup. Smaller histories stay in format 1. |
| new | new and `v3.10.0` (another device, or an old open tab) | Once the copy is in format 2, a `v3.10.0` client reads `syncFormat: 2`, says "written by a newer version of the Academy: reload", and **never writes**. If it tried, the database refuses (`sync_format_downgrade`). Its own data stays on its device; after a reload it syncs with the new client. |
| new | `v3.10.0` restoring a backup | A format 1 backup over a format 2 copy is refused (`sync_format_downgrade`); `v3.10.0` reports the restore as failed and nothing changes. |
| new, then rolled back | – | Refused by the rollback script while any format 2 data exists (below). |

An older client never overwrites history it cannot read: `v3.10.0` refuses any format above 1 (tested with a frozen
copy of its reader, `tests/fixtures/sync/envelope-v3.10.0.ts`).

## Steps, for the owner to run or watch

Before step 1:

- `git log part9b1-storage..origin/main -- supabase` must print nothing; otherwise merge `main` into the branch and
  let CI pass first.
- `npx supabase migration list --remote` should show `20261220000000` as the last applied migration.

1. **Migration.** From a checkout of `part9b1-storage`: `npx supabase db push --remote --dry-run` (it must list only
   `20261222000000_history_parts.sql`; stop if it lists anything else), then `npx supabase db push --remote`. As for
   Part 9B, `db push` without `--remote` targets the local database, and the CLI reads the local configuration even
   for a remote command (a throwaway signing key in a clean checkout, deleted afterwards).
   *Verify* in the SQL editor:
   - `select to_regclass('public.history_parts') is not null, (select count(*) from pg_policies where tablename = 'history_parts') = 2;`
     returns `true, true` (the owner policy and the restrictive first-party policy);
   - `select pg_get_functiondef('public.push_snapshot(bigint,integer,uuid,integer,jsonb,text)'::regprocedure) like '%require_first_party%missing_part%';`
     returns `true` (the Part 8.1 guard is kept);
   - in your Academy (still `v3.10.0`), answer a question and sync: it still syncs (format 1 is accepted).
2. **Client.** Merge the storage pull request; wait for the CI `deploy` job on `main`.
   *Verify:* reload the Academy; Settings > Cloud sync shows "Storage" with the cloud copy against 5 MiB. With
   `localStorage['sba:diagnostics'] = '1'` the console shows no `sync-part-invalid`. If your history is above about
   1,000 records, the status lists sealed parts after the next sync, and in the SQL editor
   `select count(*), sum(size_bytes) from public.history_parts;` is not zero. Your other devices: reload them.
3. **Concept loading.** Merge its pull request; wait for the deploy.
   *Verify:* from a fresh browser, open a concept page by a link; it opens without "Loading the content…" lasting
   for the whole curriculum.

## Rollback

**Client.** Revert the merge on `main` through a pull request. For learners still in format 1 nothing changes.
For a learner whose copy is already in format 2, `v3.10.0` stops syncing ("newer version") and keeps its local
data; their history in the cloud stays complete. So, once any copy is in format 2, a client rollback stops sync
for that learner until the client is restored: **it is a forward-only change for them.** No data is lost either
way.

**Database.** First close or reload every open tab of the new client (after the client rollback), so
that none commits a head in the meantime. Then `supabase/rollback/part9b1_history_parts_down.sql`, as
`postgres`, in one transaction. It locks `progress`, `backups` and `history_parts`, and **refuses to run** while any progress row or backup is in format 2, or any `before-format-change` backup exists,
because dropping `history_parts` would delete learner history. With no such data it restores the five functions
to their previous bodies (copied verbatim by a script), drops the new functions and the table, restores the backup
reasons and removes the migration from the history.

To go back after format 2 was written, a learner's history would first have to fit into one format 1 envelope
again (below 5 MiB); there is no tool for that, and none is proposed: it could only be done by dropping history.

## Data preservation

- Every record is kept: parts hold attempts, events and finished sessions in full; the head holds the rest and any
  sealed record changed later; nothing is aggregated or truncated.
- A part is never changed (no update grant; content-addressed id, checked on every download). A head is refused
  if it names a part the account does not hold, so an incomplete history is never published.
- Parts named by the copy or by any backup are kept; unnamed parts are removed only after two days, so a part
  uploaded by a device that has not pushed its head yet is not removed under it.
- A record the learner deletes leaves the cloud copy: its part is sealed again without it, and the old part
  is removed once no backup names it (as a format 1 copy ages out).
- The first head over a format 1 copy keeps that copy as a backup.
- On the device, the part cache is a cache: missing parts are downloaded again; a device that cannot store them
  (storage full) syncs from memory.

## Failure handling

| Failure | Result |
| --- | --- |
| Part upload interrupted | Nothing published; the next sync uploads the missing parts (idempotent) and the head. |
| Head response lost | Retried with the same operation id; applied once. |
| Missing or corrupted part in the cloud | `invalid-remote`: "could not be read; nothing was changed". The device keeps everything. |
| Part from a newer version | The device stops ("newer version") before fetching any part. |
| Head over 5 MiB (data that is never sealed: settings, notes, designs, open sessions) | "Too large" as in `v3.10.0`; the last valid copy and the device's data are kept. Not reached by any measured history. |
| Device storage full | Sync continues; parts are downloaded again next time. |

## Tests

- Unit (local and CI): `tests/unit/syncHistoryParts.test.ts`, `tests/unit/syncEngineParts.test.ts` (21 scenarios,
  each comparing every record and the derived views), `tests/unit/syncPartsStore.test.ts`,
  `tests/unit/syncCanonical.test.ts`, the existing sync suites (including the Part 9B PERF-014 tests).
- Database (CI only): `supabase/tests/database/history_parts.test.sql` (52 pgTAP tests: privileges, RLS between
  users, OAuth tokens refused, missing parts, malformed manifests, downgrade by push and by restore, which
  parts are held, backups, pruning (a fresh unnamed part is kept), restore, reset, deletion), with the
  existing suites, which now run against the replaced functions.
- Local stack (CI only): `tests/cloud/parts.test.ts` (a history past 5 MiB through the real database; one answer
  sends only the head; the database's size equals the client's measure; another account cannot read a part).
- Not tested: the rollback script against a real stack. Test it on a local or preview stack before relying on it.

## Owner approvals needed

1. Apply the migration to production (step 1).
2. Merge the storage pull request (step 2) and accept that, once a copy is in format 2, `v3.10.0` clients stop
   syncing for that learner until reloaded, and a client rollback is forward-only for them.
3. Merge the concept loading pull request.
4. The release tag and version (recommended `v3.11.0`).
