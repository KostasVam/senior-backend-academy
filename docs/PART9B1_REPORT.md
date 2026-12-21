# Part 9B.1 report: long-term learner data storage, synchronization and selective concept loading

Date: 2026-12-22. Baseline: `main` = `05454a8` (`v3.10.0`, data version 6). Plan: `docs/PART9B1_PLAN.md`;
checkpoints: `docs/PART9B1_PROGRESS.md`; production steps: `docs/PRODUCTION_CHANGE_SET_9B1.md`.

Nothing was merged, deployed, migrated or tagged. Reviews were done by AI agents, not by a human (section 11).

## 1. Pull requests

| Pull request | Branch | Content |
| --- | --- | --- |
| [#12](https://github.com/KostasVam/senior-backend-academy/pull/12) | `part9b1-concept` | Concept page loading (client only) |
| #13 (storage; link in the final message) | `part9b1-storage` | Cloud format 2, migration, storage status, this report |

Independent: either can be merged first. Commit ids are in the final message of the session and on the pull
requests.

## 2. CI

Local, before pushing: `npm run check` passed on both branches (storage: 150 files, 2,484 tests; concept:
147 files, 2,444 tests; build and the synthetic-content check included); the loading e2e passed on Chromium.
pgTAP (`npm run test:db`) and the local-stack tests (`npm run test:cloud`) run only in CI. The CI runs and any
retries are recorded on the pull requests.

## 3. PERF-014: the exact cause

**The limit is the application's own**, not the provider's. 5 MiB is enforced three times:

1. the client constant `MAX_SNAPSHOT_BYTES` (`src/app/sync/engine.ts`);
2. `push_snapshot`: `octet_length(p_payload::text) > 5242880` → `snapshot_too_large`;
3. a check constraint on `size_bytes` of `progress` and `backups`.

Supabase documents a statement timeout (8 s for `authenticated`), a 500 MB database on the free plan and 8 GB on
Pro, and PostgreSQL fields up to 1 GB. It does not document a request body limit or response compression for
PostgREST, so neither was assumed. No provider limit was reached by any measured history.

**What the database measures** is the text form of the stored jsonb, which PostgreSQL writes with a space after
every `:` and `,`. That is about 6% more than `JSON.stringify`, which the client measured before. A payload the
client thought fitted could be refused. The client now measures as the database does (`src/domain/sync/size.ts`);
the local-stack test checks that the two agree byte for byte.

**When realistic histories reach it.** With synthetic learners whose answers carry text, code and sessions (each
answer is stored twice, as an attempt and in its session), the limit is reached at about **4,200 answers** of the
mixed profile, not 10,000 as the Part 9B estimate said. That estimate used answers without responses and no
sessions.

| Size of one history, mixed profile | 1k | 5k | 10k | 25k | 50k | 100k |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Export file (indented JSON), MB | 1.6 | 7.5 | 14.8 | 37.1 | 74.2 | 148.1 |
| Cloud request body (JSON), MB | 1.22 | 5.80 | 11.44 | 28.66 | 57.25 | 114.39 |
| Database measure (jsonb text), MB | 1.30 | 6.18 | 12.20 | 30.55 | 61.04 | 121.96 |
| gzip level 6, MB | 0.32 | 1.49 | 2.93 | 7.37 | 14.73 | 29.45 |

The export file is not the cloud size (it is indented), and compression does not change what the database
measures. At 100k answers, attempts are 68.2 MB and sessions 43.9 MB of JSON; events 2.2 MB; notes and designs are
small.

At 10,000 answers the other profiles measure, in the database: multiple choice only 9.4 MB, code 11.0, retries 11.8,
workspace 13.8, incident 15.1, free text 21.0 MB (gzip 1.7 to 6.5 MB).

## 4. Strategy and why

| Option | Result |
| --- | --- |
| A. Raise the limit | 120 MB per sync at 100k answers, sent and received on every sync, and 8 full copies kept (7 backups). Statement timeouts and egress make it fail before 100k. Rejected. |
| B. Compress | 29 MB at 100k, still over any sensible single-request limit, and the whole history is still sent on every sync; gzip of 114 MB takes 3.1 s of CPU. Rejected. |
| C. Incremental (an event log of changes) | Sends only changes, but needs ordering, compaction and replay rules: a new distributed protocol, which the brief asks to avoid. Rejected. |
| D. Chunked snapshot | Splits the size but rewrites every chunk on every change unless chunks are stable. |
| **E. Hybrid: a small mutable head plus immutable, content-addressed history parts** | **Chosen.** |

E is D with stable chunks: settled history is sealed once into parts that never change, and only the head travels
on each sync. It keeps the existing protocol (pull, three-way merge, compare-and-swap push with operation ids,
backups) and adds one rule: the database refuses a head that names a part it does not hold.

Design (`docs/SYNC_ARCHITECTURE.md`, section 6a; `src/domain/sync/history.ts`):

- A part holds at most 1,000 attempts, events or finished sessions, about 1 MiB (4 MiB hard limit). Its id is
  the SHA-256 of its canonical JSON and is checked on every download.
- A record is sealed once it is settled: older by a day than the newest record of the same history. The device
  clock is never used. Only full parts are sealed, oldest first, in a fixed order, so every device seals the same
  history into the same parts (tested by re-importing an export on another device).
- The head carries everything else, plus any sealed record changed later (a recall self-rating added to an
  attempt) and the ids of sealed records deleted since. The complete history is the parts, then the head by id,
  minus the deletions.
- Parts the cloud holds are always kept by the next head. The database removes parts that neither the copy nor a
  backup names, after two days.

## 5. Verified capacity

Measured with the real engine, an in-memory adapter and an in-memory database model that counts bytes (Node 24,
i5-8600K), deterministic synthetic histories (`bench/synthetic/snapshots.ts`), `npm run bench -- --suite storage`.

| Mixed profile | 1k | 4k | 5k | 10k | 25k | 50k | 100k |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Format 1: one sync after one answer | 72 ms | 303 ms | refused | refused | refused | refused | refused |
| Format 1: bytes sent per answer | 1.23 MB | 4.67 MB | – | – | – | – | – |
| **Format 2: one sync after one answer** | 43 ms | 125 ms | 199 ms | 370 ms | 965 ms | 1.77 s | 3.74 s |
| Format 2: bytes sent per answer (head) | 0.35 MB | 0.17 MB | 0.41 MB | 0.73 MB | 0.70 MB | 0.33 MB | 0.52 MB |
| Format 2: head (database measure) | 0.37 MB | – | 0.43 MB | 0.77 MB | 0.74 MB | 0.35 MB | 0.55 MB |
| Format 2: parts | 1 | – | 6 | 12 | 31 | 63 | 126 |
| Format 2: first upload of the whole history | 71 ms | 262 ms | 360 ms | 651 ms | 1.8 s | 3.6 s | 7.8 s |
| Format 2: a new device downloads everything | 85 ms | 302 ms | 450 ms | 0.94 s | 2.1 s | 4.2 s | 8.6 s |

At 10,000 answers of every profile the head stays between 0.42 and 1.35 MB (free text 1.16, workspace 1.35) and one
answer sends 0.40 to 1.29 MB.

**Verified:** histories up to **100,000 answers** of the mixed profile sync completely, with a head under 0.8 MB, a
new device receives every record, and one answer sends the head only. **Not verified:** 250,000 and 500,000 answers
beyond what is said here; a real browser's IndexedDB at these sizes; production Supabase.

**250,000 answers** (one run, same harness, after the review fixes): the history syncs completely: 316 parts,
305 MB in the database, a head of 0.32 MB, one answer sends 0.31 MB, a new device receives all 250,000 answers.
But one sync after one answer took **25 s** and the first upload 18.6 s, with 3.8 GB of heap in use: the
per-round cost grows faster than the history there (memory pressure), so 250,000 answers is **functionally
complete but not usable on a phone**. **500,000 answers were not run**: the projected heap exceeds the 6 GB the
storage profile allows on this machine.

**Cost per sync stays linear in the history on the device**, as before: the engine reads the whole local history,
compares settled records with the parts, and (when another device wrote) merges. It is lower than format 1 at the
same size (125 against 303 ms at 4,000 answers) and the network and database work no longer grows with the
history. At 100,000 answers one sync takes about 3.7 s of CPU in Node; a browser is expected to be slower. This is
a limitation, not a solved problem (section 12).

**Storage and cost.** The database holds the history once in parts (121 MB at 100k answers of the mixed profile,
about 1.2 KB per answer), plus up to 8 heads. On the free plan (500 MB) that is room for a few such histories; Pro
includes 8 GB and then $0.125 per GB-month (Supabase pricing, read 2026-12-22). One answer moves about 0.5 MB each
way; egress for a new device is the whole history once.

## 6. Benchmark tables

Section 3 (sizes before), section 5 (format 1 against format 2). CPU of single operations on a 100k mixed history
(format 1, before): `JSON.stringify` 552 ms, `JSON.parse` 605 ms, size measure 526 ms, read and validate 1,023 ms,
structured clone 1,085 ms, gzip 3,137 ms, gunzip 460 ms, three-way merge with no change 2,138 ms.

Profiling a format 2 sync at 50,000 answers found most time in comparing settled records by writing sorted JSON
and in rebuilding and validating the whole history when the cloud had not changed. Comparing structurally
(checked against the canonical comparison with property tests, `tests/unit/syncCanonical.test.ts`), skipping the
rebuild when the cloud still holds this device's last copy, and reading only the sync state where only the write
generation was needed took one sync from 3.2 to 1.6 s at 50,000 answers.

## 7. Preservation evidence

- **Differential tests** (`tests/unit/syncEngineParts.test.ts`, 21 scenarios). Each compares every record, by
  kind and id in canonical form, and the views derived from them with a fixed clock: mastery, item history,
  reviews, weaknesses, concept evidence, the state of every concept, the day plan and the coach context. Scenarios:
  a history past 5 MiB to a second device; one answer sends the head only; the format 1 to 2 transition with its
  backup; a `v3.10.0` reader refusing format 2; a database without the migration; an interrupted part upload; a
  lost response; two devices that both answered offline; a corrupted and a missing part; local part pruning; a
  reset with consent; an idempotent second sync; a head that cannot fit; a head exactly at the limit and one byte
  over; device storage full; an interrupted download; two rounds at once on one device; export and re-import of a
  history received in parts; a part of an earlier data version; a copy of a newer version.
- A mutation check: dropping one attempt from the reconstruction makes 9 of these tests fail.
- **Part store** (`tests/unit/syncPartsStore.test.ts`): parts survive a reload, one profile never sees another's,
  pruning keeps exactly the named parts, the learner data and the write generation are untouched.
- **Database** (`supabase/tests/database/history_parts.test.sql`, 45 tests, CI): see the change set.
- The Part 9B PERF-014 tests still pass unchanged (`tests/unit/syncEngine.test.ts`).
- **No silent loss found.** A head over the limit keeps the last cloud copy and everything on the device, as in
  `v3.10.0`.

## 8. Compatibility and migration

| Version | Value |
| --- | --- |
| Data version (snapshot shape, exports) | 6, unchanged |
| Cloud sync format | 1, or 2 once a history has one part |
| History part format | 1 |
| Coach context schema | 2, unchanged |
| Application | 3.10.0 → recommended 3.11.0 |

| Database | Client | Result (tested) |
| --- | --- | --- |
| old | old (`v3.10.0`) | as today |
| old | new | format 1 as today (`sync_capabilities` missing) |
| new | old | format 1 accepted |
| new | new | format 2 once a part exists; format 1 copy kept as a backup |
| new | new and old | the old client stops ("newer version") and never writes; the database also refuses the downgrade |

Small histories stay in format 1, so most devices on `v3.10.0` keep syncing until the history grows past one
part. Backups in format 2 are read and restored with their parts; restoring one whose parts are gone is refused.
A part of an earlier data version is migrated with the snapshot migration steps (ready for data version 7).
Migration `20261222000000_history_parts.sql` is in the repository and has not been applied anywhere but CI.
Rollback: `supabase/rollback/part9b1_history_parts_down.sql`, refused while format 2 data exists.

**Reviewed against Part 8.1.** The first version of the migration replaced four functions with their Part 6.1
bodies, which would have removed the first-party guard and the deletion of the coach projection and sharing state.
Found before any commit left the machine, fixed, and covered by explicit tests (an OAuth token gets no part and
cannot call the new functions; a restrictive `client_id` policy on the new table). The existing coach suites run
against the replaced functions in CI.

## 9. Concept loading: root cause

Branch `part9b1-concept` (independent of the storage branch).

**Cause.** In `v3.10.0` the route `concepts/:id` was wrapped in `full()` (`src/app/router.tsx`), which
waits for `ensureContent()`: every content body file, the whole curriculum. `v3.9.0` had the same
route, but it also loaded the whole curriculum in the background after start-up, so on a fast desktop
the first concept page found it already loaded (74 ms) and on a slow phone it still waited (20 s).
Part 9B removed the background load, which was right for start-up, and exposed the wait: 932 ms on
the desktop, 22.3 s on the slow-mobile profile.

**Fix (no eager loading restored, nothing preloaded after start-up).**
- `src/content/conceptItems.ts`: the bodies a concept page shows: its assessment items, its primers
  (a new body kind, `primer`, so their key points load per subtopic), the lessons whose objectives
  include the concept, and the lessons of its handbook entries.
- The route is scoped like the question and lesson routes (`scoped(conceptScope, …)`).
- `ConceptPage` reads lists that must be complete (lessons, paths, comparisons, projects) from the
  start-up metadata, and specialization tracks from their own small files.
- Nothing else changed: coverage, explanations, prerequisites, evidence, activities, Code Lab links,
  anti-spoiler sections, Test Out (the session route loads its own items), coach links, deep links and
  navigation read the same data. A test computes, for **every** concept, the page's content from only
  its scoped items and from the whole curriculum, and requires them to be equal
  (`tests/unit/conceptLoading.test.ts`; mutation checks: removing the primer or the lesson references
  fails it). An integration test opens a concept page with the curriculum never loaded.

**"This content could not be loaded".** Not reproduced. The bounded recovery already in `v3.10.0`
(one automatic retry, then "Try again" and "Reload the page", no automatic reload, nothing cleared)
is kept and tested end to end for the concept page (`tests/e2e/loading.spec.ts`: a 404 on a content
file gives exactly two requests, then waits for the learner). Added: after a failed load, the page
asks the site once whether it now serves another build, and if so says "The Academy was updated"
with a reload button; otherwise the generic message with Try again. **The root cause of the live
occurrence stays unknown**; a deploy propagating through the Pages CDN remains a hypothesis, not
shown. With the concept page no longer loading 250 files, the window for such a failure is smaller.

## 10. Concept loading: before and after

Production builds of `v3.9.0`, `v3.10.0` and the branch, measured the same day with the same script
(`npm run perf:startup -- --only cold-concept,concepts-desktop,concepts-slow-mobile --runs 3`, Edge 159,
local gzip server; median of 3, range in brackets). Throttled profile: 390×844, 4× CPU, 1.6 Mbit/s,
150 ms. History: the synthetic 2,400 answers of the start-up measurement.

| Scenario | `v3.9.0` | `v3.10.0` | Part 9B.1 |
| --- | ---: | ---: | ---: |
| After start-up, open a concept page (desktop) | 74 ms (73–80) | 932 ms (892–949) | **101 ms (94–118)** |
| Then a second concept page, another module (desktop) | 23 ms | 28 ms | 76 ms (71–78) |
| Then search (desktop) | 51 ms | 50 ms | 46 ms |
| After start-up, open a concept page (slow mobile) | 20.0 s | 22.3 s | **1.79 s (1.70–1.86)** |
| Then a second concept page (slow mobile) | 107 ms | 141 ms | 2.16 s (2.15–2.38) |
| Then search (slow mobile) | 501 ms | 560 ms | 479 ms |
| Cold deep link into a concept page: usable (desktop) | 1,169 ms | 1,457 ms | **503 ms** |
| Cold deep link: requests / JS transferred | 251 / 3.8 MB | 251 / 3.8 MB | **122 / 0.83 MB** |
| Start-up with history: dashboard usable (desktop) | 725 ms | 769 ms | 824 ms (773–857) |
| Start-up with history: dashboard usable (slow mobile) | 7.06 s | 7.10 s | 6.98 s |

- The provisional target, a concept page under 250 ms after start-up on the desktop, is **met**
  (101 ms). On the slow profile a concept page takes about 1.8 to 2.2 s, because each page now loads
  its own files over the slow network; in `v3.9.0` and `v3.10.0` the first one took 20 to 22 s and
  the next ones were instant. Not preloading the curriculum is the brief's constraint, so this is
  the trade-off, recorded.
- A second concept page in another module (76 ms) is slower than in `v3.10.0` (28 ms), where the
  whole curriculum was already loaded by the first.
- Start-up is unchanged within the noise of three runs (the desktop dashboard ranges overlap only
  partly: 773–857 against 714–814 ms; the branch does not change the start-up path).

## 11. Review

Five independent **AI reviews** (Claude agents, each given the code and the requirements, not my
conclusions; read-only). **No human review was done.** Every finding was checked against the code
before it was acted on.

| # | Area | Finding | Verdict | Action |
| --- | --- | --- | --- | --- |
| 1 | Data preservation | The rollback check runs without a lock: a head committed between the check and `drop table` would lose its parts | Confirmed (race) | `lock table … in exclusive mode` before the check; runbook: close or reload tabs of the new client first |
| 1 | Data preservation | Manifest entries were not checked by the database; a non-integer count would break every later backup | Confirmed | `private.manifest_valid` in `push_snapshot`; pgTAP |
| 1 | Data preservation | `restore_backup` could put a format 1 copy over a format 2 copy (also found by review 5) | Confirmed | Refused with `sync_format_downgrade`; clear message in the client; pgTAP |
| 1 | Data preservation | The owner can delete their own parts directly (table grant) | Confirmed, not changed | Same model as `progress` and `backups` (functions run as the caller under RLS); only the caller's own copy is affected and every part is hash-checked on download, so nothing wrong is accepted |
| 1 | Data preservation | Test gaps: fresh unnamed parts kept by pruning; pruned part between upload and push | Partly | Fresh part now tested (pgTAP); the second is covered by the protocol (`missing_part` → new round), not separately tested |
| 2 | Sync | The base's parts were read only from the device cache; if missing, the merge ran without a base | Confirmed | Downloaded like the cloud's parts; only a part the cloud no longer holds leaves the merge without a base; test with a mutation check |
| 2 | Sync | A reset by another device during part download reported "unreadable cloud copy" | Confirmed | Re-pull; a changed copy is "retry later"; test |
| 2 | Sync | A capability probe that fails briefly made the client write format 1 over format 2 and show "newer version" (also review 5) | Confirmed | Never format 1 over a format 2 copy: retry later; a pending push refused with `sync_format_downgrade` is dropped; test |
| 2 | Sync | `restoreBackup` sets the base from a pull made after the restore | Pre-existing (`v3.10.0`), not changed | Recorded in the backlog |
| 3 | Architecture | **A record the learner deleted stayed in the immutable parts in the cloud** (format 1 dropped it) | Confirmed, important | A part that loses a record is sealed again without it (deterministic); the old part ages out like a format 1 copy; `removed` stays empty; tests at partition and engine level |
| 3 | Architecture | No compaction: after a data version change that alters sealed records, they would all move into the head and exceed 5 MiB | Confirmed (future risk) | Compaction: once changed sealed records exceed one part, their parts are sealed again; test |
| 3 | Architecture | An interrupted upload sent every part again | Confirmed | `held_history_parts`; only missing parts are sent; test with a mutation check |
| 3 | Architecture | The prune query read each payload once per part | Confirmed (cost) | Named ids collected once |
| 3 | Architecture | Every sync reads all part bodies from the device; a device that cannot store parts downloads them every round | Confirmed, not changed | Recorded as a limitation (section 12); a per-record fingerprint index is the follow-up |
| 3 | Architecture | The benchmark measures the unchanged-cloud path; a round after another device wrote also rebuilds and merges; byte counts assume ASCII text | Confirmed | Recorded in sections 5 and 12 |
| 4 | Concept loading | The "another build published" check compared an absolute path with the relative source the build writes: on GitHub Pages (served under a path) every failed load would have said "updated" and hidden Try again | Confirmed, important | Sources resolved against the fetched page; test under a path with relative sources (fails with the old code) |
| 4 | Concept loading | Specialization tracks silently absent if their file fails to load | Confirmed, accepted | The page stays usable; the tracks are a link list; recorded |
| 4 | Concept loading | The equivalence test simulates per-item loading; one concept goes through the real loader | Confirmed | Recorded; the reviewer verified the real index is a superset in the same order |
| 5 | Compatibility | `add constraint` on `backups` scans the table under a lock | Confirmed, accepted | The table is small (at most 7 rows per user) |

Rejected: none of the findings was wrong on the code; four were accepted as recorded trade-offs (above).


## 12. Limitations

- One sync is linear in the local history (about 3.7 s of CPU at 100,000 answers in Node): the whole snapshot and
  every cached part body are read and compared. A device that cannot store parts (storage full) downloads them
  every round. Making it proportional to the change needs a per-record fingerprint index and change tracking in
  the device store; recorded as PERF-015, not done.
- The per-sync benchmark measures the round where the cloud did not change since this device's last sync. When
  another device wrote, the round also rebuilds and validates the cloud copy and merges (at 100,000 answers in
  format 1 terms: about 1 s to validate and 2.1 s to merge).
- Byte counts use synthetic text in ASCII; text in other scripts takes up to twice the bytes per character.
- A deleted record now leaves the cloud copy by re-sealing its part (about 1 MiB uploaded per deletion of a
  sealed record).
- Measured in Node with an in-memory adapter; IndexedDB in a browser at 100,000 answers was not measured.
- 250,000 answers: complete but 25 s per sync in Node (section 5); 500,000 not run (memory).
- The head is limited to 5 MiB. Data that is never sealed (settings, notes, design workspaces, project workspaces,
  open sessions) counts against it; no measured history came near (the largest head: 1.35 MB).
- The rollback script was not run against a real stack.
- Manual owner checks (Part 8.3 X and cross-device, Part 8.1 B, G, 8e and fresh browser, Part 6.1 production
  acceptance) remain open; automated tests do not replace them.

## 13. Production changes

`docs/PRODUCTION_CHANGE_SET_9B1.md`: one migration, no function change, the client by merging. None applied.

## 14. Owner decisions

1. Apply migration `20261222000000_history_parts` to production.
2. Merge the storage pull request, accepting that once a learner's copy is in format 2, `v3.10.0` clients stop
   syncing for that learner until reloaded, and a client rollback is forward-only for them.
3. Merge the concept loading pull request.
4. Release version and tag.
5. Whether to schedule the follow-up for sync cost proportional to the change (section 12).

## 15. Recommended release

**3.11.0**: a new cloud format and a database migration, backward compatible with `v3.10.0` data and exports.

## 16. Readiness for Part 9C

Part 9C (external curriculum benchmarking and gap analysis) works on the curriculum, not on learner data or
sync, so nothing here blocks it. Before it starts, the owner decides on the items in section 14; the open items
that stay open either way are PERF-015 (sync cost linear in the history), PERF-008 and PERF-013, and the manual
acceptance checks listed in section 12. The concept page no longer loads the whole curriculum, which also keeps a
larger curriculum from 9C to 9E off that page's path; search, coverage and the roadmap still load all of it.
