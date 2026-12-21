# Cloud sync architecture (Part 6.1)

Status: design recorded in P6.1.0. Each section names the work package that implements it. This
document describes the design; `docs/PART6_1_REPORT.md` records what was implemented and
verified.

Guiding rule: **local first by default, cloud sync by explicit choice, and progress is never lost
silently.**

## 1. Baseline (audited at `9a4883a`, data version 5)

**Storage**
- All storage goes through `PersistenceAdapter` (`src/domain/persistence/adapter.ts`), which has
  IndexedDB and in-memory implementations.
- The IndexedDB database is `senior-backend-academy`, structure version 3. It has these object
  stores:

  | Store | Holds |
  | --- | --- |
  | `attempts` | answers |
  | `events` | learning events |
  | `sessions` | study sessions |
  | `itemState` | bookmarks, notes, suspension, problem reports |
  | `designs` | design workspaces |
  | `projects` | project workspaces |
  | `kv` | settings, the story list, the data version |
  | `backups` | the last two pre-migration copies |

**Snapshot and export**
- The portable `Snapshot` is
  `{dataVersion, attempts, sessions, itemState, designs, stories, events, projects, settings}`.
  Export wraps it as `{format: 'sba-progress', dataVersion, appVersion, exportedAt, data}`.
- Import migrates the file (`migrateSnapshot`), validates it, and then replaces or merges.
- The existing merge (`mergeSnapshots`) is two-way:
  - it unites attempts and events by id;
  - for every other record, the larger `updatedAt` wins;
  - deletions do not propagate.

**The store** (`src/app/store.ts`)
- It updates memory first, then writes without waiting (`persist`), with 300 ms debounced writes
  for sessions, designs, projects and stories.
- Every write uses the module-level `adapter`.
- Derived progress is never stored: `derive()` replays attempts.

**Facts the design must respect**
- **Attempts are not strictly immutable.** These paths put an attempt again under the same id:
  - a recall self-rating (`src/features/session/engine.ts`)
  - re-scoring a design (`LabPage.tsx`)
  - incident scoring (`IncidentPage.tsx`)
- **Ids are not always unique to a device.** Design and project workspace ids are the scenario
  and project ids, so two devices create the same id independently.
- **Deletes are hard deletes, with no tombstones:**
  - a session
  - a design (also the Lab's "start again")
  - a project
  - a story

  Notes are cleared by saving an empty string. Item state is never deleted.
- **Tabs are not coordinated.** There is no multi-tab coordination: no BroadcastChannel and no
  Web Locks.
- **Code Lab workers inherit the page's policy.** They start from `blob:` URLs, so they inherit
  the page's Content Security Policy (`src/features/code/engine/client.ts`). The policy is one
  meta tag injected at build time (`vite.config.ts`, `connect-src 'self'`).

## 2. Components

```
 Browser (GitHub Pages origin)                                   Supabase project (one)
 ┌──────────────────────────────────────────────────────────┐    ┌──────────────────────────┐
 │ App page (CSP: connect-src 'self' [+ the one project URL]) │    │ Auth (GitHub OAuth, PKCE)│
 │  store.ts ─► PersistenceAdapter ─► IndexedDB (per profile)  │    │ PostgREST RPC            │
 │      │                               └ sync store (meta)    │◄──►│  push_snapshot, pull, …  │
 │      └► sync engine (lazy) ─► supabase-js (lazy)            │    │ Postgres + RLS           │
 │  runner iframe (CSP: connect-src 'self', no Supabase)       │    │  progress, backups,      │
 │      └► Code Lab workers (blob:, inherit runner policy)     │    │  sync_ops                │
 └──────────────────────────────────────────────────────────┘    └──────────────────────────┘
```

- IndexedDB remains the immediate store. A cloud outage never blocks a save.
- The sync engine and `@supabase/supabase-js` are loaded by dynamic import, only when needed:
  - the learner opens Cloud Sync;
  - the active profile is an account profile;
  - the URL carries an OAuth `?code=`.

  A local-only learner downloads neither and makes no request to Supabase.
- The server runs no learning algorithms. It stores opaque, validated envelopes and enforces
  ownership, revision order, size limits and backup retention.

## 3. Configuration and feature states (P6.1.5)

Two build-time values configure sync. Both are public: anything in a Vite build can be read by
anyone.

| Value | Public? | Where |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Public | Build environment (GitHub Actions variable) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_…`) | Public. It acts as the `anon` role, and RLS applies. | Build environment |
| Secret or `service_role` key | **Private.** It bypasses RLS. | Never in the frontend, the repository or CI for the frontend |
| GitHub OAuth client secret | **Private** | Supabase dashboard (Auth → Providers) only |
| Database password | **Private** | Supabase dashboard, and the owner's password manager |

The feature has three states:
- **Unavailable:** no configuration was built in. The deployed site stays local-only and the
  Cloud Sync card says so.
- **Available, off:** the default for every learner.
- **On:** the learner chose it.

The configuration never bypasses authentication or ownership checks. Those are enforced by the
database.

## 4. Local profiles (P6.1.2)

- **The anonymous profile is the existing database**, `senior-backend-academy`. Its name does
  not change and it needs no migration.
- **Account profiles** each use a separate database, `senior-backend-academy@<user id>`.
- **The active profile** is named in `localStorage['sba-profile']`, which is read synchronously
  at start-up, before the adapter opens. The value is `{active: 'local' | <user id>, accounts:
  [{id, label}]}`. It holds no token.
- **Profiles never merge automatically.** On the first sign-in on a device, the learner chooses
  one of:
  1. link and merge this device's local progress into the account;
  2. keep it separate and open the account's profile;
  3. cancel.

  The anonymous database is kept in every case.
- **Signing out:**
  - stops all cloud work;
  - clears account state held in memory;
  - switches to the anonymous profile;
  - keeps the account's local copy unless the learner explicitly removes it.
- **Switching accounts:**
  - waits for, or abandons, the in-flight operation under the profile lock;
  - discards the old client;
  - opens the other database.

  Uploads always read from the database of the account they are signed in as.
- Local storage does not protect progress from other people who use the same unlocked browser
  profile. The interface says so.

## 5. Sync metadata and the data version (P6.1.2)

A new `sync` object store in each profile database (structure version 4) holds:

| Key | Content |
| --- | --- |
| `meta` | `{userId, enabled, revision, epoch, syncedGeneration, lastSyncAt?, epochMismatch?, cloud?}` (`cloud`, Part 9B.1: the size of the acknowledged copy, for the storage status) |
| `pending` | A push whose outcome is unknown: `{opId, expectedRevision, expectedEpoch, generation, envelope}` |
| `base` | the last envelope both sides acknowledged (the common ancestor) |
| `tombstones` | local deletions not yet known to be in the cloud, plus those received |
| `conflicts` | open conflicts awaiting review |
| `generation` | a counter that every learner-data write increments in the same transaction |
| `part:<id>` | Part 9B.1: a sealed history part of the cloud copy (section 6a), kept so that each is downloaded once. Only parts the acknowledged copy names are kept; a cache, rebuilt from the cloud when missing. |

**The portable snapshot does not change, so the data version stays 5.**
- Profile ownership, sync metadata and tombstones are device-side sync state, not learner
  records.
- Exports never include them, and an older application ignores the extra object store.
- The golden exports v1–v5 still import unchanged.

**Local generation.** Every adapter write increments `generation` in its own transaction. A sync
proceeds in five steps:
1. It reads the snapshot and the generation.
2. It merges.
3. It talks to the cloud.
4. It applies the result in one transaction.
5. If the generation changed meanwhile, that transaction is aborted and the merge is repeated.

A network response is therefore never applied over a newer local edit.

**Tombstones.** Deleting a session, design, project or story records
`{kind, id, hash, at}`. The hash is a content hash of the deleted record (`src/domain/sync/canonical.ts`).

## 6. Cloud envelope (P6.1.1)

```
{ syncFormat: 1, dataVersion: 5, data: <snapshot without dataVersion>, tombstones: [...] }
```

`readEnvelope` (`src/domain/sync/envelope.ts`) handles versions:
- An **older data version** is migrated in memory with the same pipeline as imports.
- A **newer data version or newer sync format** is refused. A client that cannot read the cloud
  copy stops writing to it and asks for an update. It never drops fields it does not know and
  never downgrades.
- An **invalid** payload is refused, with a message.

## 6a. Cloud format 2: head and history parts (Part 9B.1)

Format 1 kept the whole history in one envelope of at most 5 MiB, measured as the database measures
it (`octet_length(payload::text)` of jsonb, about 6% more than `JSON.stringify`;
`src/domain/sync/size.ts`). Realistic histories reach it at about 4,200 answers
(docs/PART9B1_REPORT.md). Format 2 (`src/domain/sync/history.ts`):

```
{ syncFormat: 2, dataVersion: 6, data: <snapshot, attempts/events/sessions reduced to the head's>,
  tombstones: [...], history: { parts: [{id, attempts, events, sessions, bytes}], removed: [...] } }
```

- **Parts.** At most 1,000 records or about 1 MiB of attempts, events and finished sessions, sorted by
  (time, kind, id). A part is immutable; its id is the SHA-256 of its canonical JSON, checked on
  every download. Records are sealed once settled: older by a day than the newest record of the
  history (never the device clock). Only full parts are sealed; the rest stays in the head.
- **Head.** Everything else, plus any sealed record changed later (for example a recall
  self-rating added to an attempt). The whole history is the parts in order, then the head's
  records by id (minus `removed`, which current clients always write empty and still read).
- **Deletion and compaction.** A part one of whose records the learner deleted is released: its
  other records are sealed again, so a deleted record leaves the cloud copy (the old part is removed
  by the database once no backup names it, as a format 1 copy ages out). When more sealed records
  were changed than one part holds (for example after a data version change), the parts with
  changes are sealed again, so the head stays small.
- **Determinism.** The same history and the same kept parts give the same parts on every device.
  Parts the cloud holds are kept by the next head unless released as above.
- **Writing.** New parts are stored on the device, uploaded (`put_history_part`, idempotent; parts
  the cloud already holds, from an interrupted upload, are skipped after `held_history_parts`), then
  the head is pushed with the usual compare-and-swap. The database refuses a head that names a
  part it does not hold (`missing_part`), so an incomplete history is never published.
- **When.** A client writes format 2 only when the database supports it (`sync_capabilities`) and
  at least one part exists, or the cloud is already in format 2; the database refuses going back
  (`sync_format_downgrade`). The first head over a format 1 copy keeps that copy as a backup
  (`before-format-change`). A client of `v3.10.0` reading a head stops writing (newer format).
  `restore_backup` also refuses a format 1 backup over a format 2 copy; such a backup can still be
  merged into a device. A client that cannot confirm the part store while the copy is in format 2
  waits (retry later) instead of writing format 1.
- **Base.** Base parts a device could not keep are downloaded again; only a part the cloud no longer
  holds at all makes a merge run without its base.
- **Data versions.** A part keeps the data version it was sealed at; a head of a later version
  migrates its parts with the snapshot migration steps before combining them.
- **Cleanup.** Parts that neither the copy nor any backup names are removed by the database after
  two days; on the device, parts the acknowledged head does not name are removed.

## 7. Three-way merge (P6.1.1, `src/domain/sync/merge.ts`)

The merge has three inputs:
- **Base:** the last acknowledged common snapshot. It is absent when two histories meet for the
  first time.
- **Local:** this device.
- **Remote:** the cloud.

It is deterministic and pure, with no React, network or storage code. It never compares device
clocks to decide anything: timestamps are kept as data and shown to the learner.

| Record | Rule |
| --- | --- |
| Attempts, events | United by id and never removed by an ordinary merge. If only one side changed relative to the base, that side wins. If one copy only adds fields to the other (a recall self-rating added later), the fuller copy wins. If the same id carries incompatible content, the result is an **integrity conflict**: this device's copy stays in the snapshot and the other copy is kept in the conflict. |
| Sessions | Three-way per record. Draft answers in `answers` combine per item. |
| Item state | Bookmark, suspension and report are compared field by field. A note edited differently on both sides is a conflict. |
| Design workspaces | `sectionAnswers` and `selfAssessment` combine per key. Studio `notes` and `challenges` combine per key. Studio `register`, `calcs`, `workflows` and `decisions` combine per id. The graph, injections, capacity answers and phase are atomic: two different changes are a conflict. |
| Project workspaces | `stages`, `acceptance` and `interview` combine per key, with each stage compared as a whole. `testReports`, `decisions`, `observations` and `review` combine per id. Everything else is atomic. |
| Stories | Text fields are atomic. Rehearsals are united. |
| Settings | Shared settings are merged field by field, plan fields included. Device settings stay local (§10). |

**Field-level rules.** A field changed on one side only takes that change. A field changed
identically on both sides is kept once. `updatedAt` is bookkeeping: it is ignored in comparisons
and the larger value is kept.

**Validation.** Every combined record is validated with the persistence schemas. An invalid
result becomes an `invalid-merge` conflict, and this device's copy stays in the snapshot.

**Deletions.**

| Situation | Result |
| --- | --- |
| In the base, deleted on one side, unchanged on the other | Deleted |
| In the base, deleted on one side, edited on the other | `deleted-and-edited` conflict; the edited copy is kept |
| No base, present on one side, and a tombstone from the other side with the same id and content hash | Recognised as a stale copy and not restored |
| A different hash under the same id (a design started again after a reset) | New work, kept |

**Conflicts.** Each conflict records the base, local and remote copies, the conflicting field
paths, and a proposed merge of the compatible changes. The learner resolves it in the conflict
review (P6.1.8). Until then:
- the snapshot keeps this device's copy;
- the conflict keeps the other copy;
- the cloud keeps a backup taken before the push that carried the merge (§9).

## 8. Protocol (P6.1.3, P6.1.6)

1. **Pull.** `pull_snapshot()` returns `{revision, epoch, data_version, payload}`, or nothing for
   a new account.
2. **Merge.** Merge locally against the stored base. Then apply the result locally under the
   generation check.
3. **Push.** Call
   `push_snapshot(expected_revision, expected_epoch, op_id, data_version, payload, backup_reason)`.
   - The database authenticates the caller through `auth.uid()`.
   - It checks the size and the data version.
   - If `op_id` was already committed, it returns that revision. This makes a retry safe.
   - It updates the row only `WHERE revision = expected AND epoch = expected`, takes a bounded
     backup when one is due, and returns the new revision.

   A stale revision raises `stale_revision`. The client then pulls, merges again and retries,
   with a bounded number of attempts.
4. **Acknowledge.** Store the pushed envelope as the new base, with its revision, and clear
   a `pending` record.

**A lost response.** The client stores the push (its `op_id`, expected revision and payload) as `pending` before sending. After a timeout or
a reload, it retries with the same `op_id`. If the earlier request committed, the database
returns the committed revision instead of applying the change twice.

**One writer per profile.** The client takes `navigator.locks.request('sba-sync:<profile>')`.
Where Web Locks are missing, the fallback is a lease in the `sync` store with a 30 s expiry.
After applying a sync, the client posts a `BroadcastChannel('sba-sync')` message so that other
tabs reload their state from IndexedDB.

**Triggers.**
- enabling sync
- after the first-link reconciliation
- start-up, if sync was on
- 30 s after the last local write, coalesced
- the `online` event
- the tab becoming visible
- "Sync now"

**Retries.** At most 5 automatic retries, with exponential backoff (2 s, 4 s, …, at most 5 min)
and ±20 % jitter. After that the state is "Sync failed" and the learner can retry. Nothing relies
on unload events: pending changes are already in IndexedDB.

**Sync states.** The interface keeps a local save separate from cloud success.

| State | Meaning |
| --- | --- |
| Local only | Not configured, or no account |
| Disabled | Signed in, sync turned off |
| Connecting | |
| Initial reconciliation required | |
| Up to date | |
| Local changes pending | |
| Synchronising | |
| Offline | |
| Authentication required | |
| Conflict requires review | |
| Cloud temporarily unavailable | |
| Synchronisation failed | |

## 9. Epochs, resets and backups (P6.1.7)

**Epochs and resets.**
- Every cloud row has an `epoch`.
- **Reset cloud progress** runs `reset_progress(expected_epoch)`. It takes a final backup unless
  the learner asked to delete everything, then empties the payload and increments the epoch in
  one transaction.
- **A device that meets a newer epoch** stops automatic sync and offers three choices:
  - download its local copy as an export;
  - adopt the reset cloud profile;
  - after confirming, merge its local history in as new data.

  Tombstones are cleared only when the epoch advances.
- **Reset is not an upload of an empty snapshot.**

**Backups.**
- A backup is taken before a reset, before a backup restore, before a push that carries an
  unresolved conflict, and at most once every 24 hours on an ordinary push that changes data.
- Retention is at most 7 backups and at most 30 days. The newest backup is never pruned.
- Backups are application-managed copies in the same database. They are not an independent
  off-site recovery system, and the free plan includes no provider backups.

**Restoring a backup.** A restore is previewed, can be downloaded as a portable file, and either
merges its records in or is committed as a new revision. A backup is taken first. A restore never
brings back data that the learner removed with a privacy deletion: those operations delete the
backups too.

**Deletion operations.**

| Operation | Effect |
| --- | --- |
| Remove from this device | Deletes the account's local database only |
| Delete selected records | Ordinary tombstones; in format 2 the part holding a deleted record is sealed again without it (section 6a) |
| Reset cloud learning progress | Epoch advance, with a backup |
| Delete cloud progress and backups | Deletes the user's rows |
| Delete account | Deletes the auth user; cascades remove all rows (§11 of the threat model) |

## 10. Settings policy (P6.1.1, `src/domain/sync/settings.ts`)

| Shared across devices | Device-specific |
| --- | --- |
| `plan` (goal, minutes, days, target role, priorities, foundations, preferred kinds, balance, paused, project block) | `theme` |
| `interviewDate` | `lastExportAt` |
| `dailyReviewCap` | anything not listed: new settings start device-specific |
| `activeTrackId` | the offline download choice (not a setting; it lives in the browser) |
| `recallFirst` | Code Lab drafts (`localStorage`) |
| `studyPlan`: the adopted study plan (Part 8.3, data version 6), one atomic value | `coach` (the AI client choice and sharing consent of this device) |

**Data version 6 (Part 8.3).** Every persisted schema drops keys it does not know. An app version without
`studyPlan` would therefore pull a snapshot that has one, drop it, and push the result, deleting the plan on every
device with no conflict. With data version 6 such a build stops instead. It refuses the newer cloud copy
(`newer-data`), and the server refuses its push (`data_version_downgrade`), until that device updates. The
migration from 5 changes no data (`docs/AI_STUDY_PLAN_ARCHITECTURE.md`, "Persistence").

**First sync of a pristine profile.** Without a common base, a shared setting that is missing on one side cannot be
told apart from one that was never set, and settings have no tombstones. When this device's profile has no records
of any kind (a fresh browser meeting an existing cloud profile), a shared setting it lacks, or still holds at its
default, is taken from the cloud instead of being reported as a conflict (`adoptIntoPristine` in
`src/domain/sync/merge.ts`). A value the learner set on that device still competes with the cloud's and is reported;
with a common base the usual three-way rules apply, so deleting the plan on one device while another edits it is
still a conflict. Records are unaffected. Found in production on 2026-12-13 ("Both devices changed: plan" on a fresh
Firefox profile); tests: `tests/unit/syncMerge.test.ts` and Scenario A2 in `tests/unit/syncEngine.test.ts`.

## 11. Limits (initial; measured in P6.1.9)

| Limit | Value |
| --- | --- |
| Snapshot (format 1) or head (format 2) | 5 MiB as the database measures it, enforced in `push_snapshot` and checked before sending |
| History part (format 2) | 4 MiB, enforced in `put_history_part`; parts are cut at about 1 MiB |
| Backups | 7 per user, 30 days |
| Storage per account | format 1: at most about 40 MiB (8 × 5 MiB). Format 2: the history once in parts (about 1.2 KB of database text per realistic answer, docs/PART9B1_REPORT.md), plus 8 heads; parts are shared by the copy and its backups |
| Debounce | 30 s after the last write |
| Automatic retries | 5 |
| Requests in ordinary study | one pull and one push per study burst, plus one each per tab activation |

A history above the size limit keeps working locally. The learner is offered an export, and the
history is never truncated.

## 12. Code Lab isolation (P6.1.4)

Adding the Supabase origin to the page's `connect-src` would reach the Code Lab workers, because
`blob:` workers inherit their creator's policy. The workers therefore move into a runner document:
- `runner.html` is a separate build entry with its own meta policy: `connect-src 'self'`, no
  Supabase origin, and the same script and WASM directives.
- It is embedded as a hidden same-origin iframe, and creates the workers itself.
- The page and the runner exchange only the existing `WorkerRequest` and result messages,
  validated on both sides, with an origin and source check.
- No token, snapshot or client object is ever sent to the runner.
- The in-worker capability removal (`isolate.ts`) stays as a second layer.

A same-origin iframe is **not** an origin boundary. The browser enforces exactly one control: the
worker's inherited policy, which blocks the network. The application enforces three: API
removal, which blocks storage; message validation; and keeping tokens out of the runner. The
threat model lists what this does not cover. The Supabase origin is added to the page's policy
only when sync is configured at build time, and only after the probes in P6.1.4 pass.

## 13. Authentication (P6.1.5)

- Provider: GitHub OAuth through Supabase Auth, with `flowType: 'pkce'`.
- **Redirect.** The redirect is the exact site root (`https://kostasvam.github.io/senior-backend-academy/`).
  - The code returns as `?code=`, before the `#`, so the hash router does not see it.
  - The client exchanges the code and removes the query with `history.replaceState`.
  - The PKCE verifier is kept in `localStorage` by supabase-js, so the flow must finish in the
    same browser.
- **Scopes.** No extra scopes are requested, only the defaults for identity and email. The
  actual consent screen is checked when the owner configures the GitHub OAuth app. The Academy
  never requests repository or organisation access.
- **Session storage.** Sessions are stored by supabase-js in `localStorage`. A static site has
  no HttpOnly session cookie, so script running on the origin can read the token. See the threat
  model.
- **Expiry.** An expired or revoked session changes the state to "Authentication required". It
  never blocks study, and pending changes wait.
- **Offline start.** A signed-in profile opens offline from its local database.
