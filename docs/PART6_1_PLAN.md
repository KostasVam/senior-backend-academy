# Part 6.1 plan: local-first cloud sync and data protection

## Basis

| | |
| --- | --- |
| Baseline release | `v3.0.0`, tagged at `4620e81` |
| Part 6 closure commit | `9a4883a` |
| Data version | 5 |
| Design | `docs/SYNC_ARCHITECTURE.md` |
| Threat model | `docs/SYNC_THREAT_MODEL.md` |

## Owner decisions (2026-12-11)

- **Local Supabase in Docker.** Tests run against a local Supabase started with the Supabase
  CLI, on this machine and in a CI job. Production is never contacted by tests. Other Docker
  containers on the machine are never touched.
- **Pushes.** Each work package is pushed to `main` once its checks pass, and its CI run is
  confirmed.
- **Production deferred.** The production Supabase project and the GitHub OAuth app will be
  created by the owner later, following `docs/CLOUD_SYNC_SETUP.md`. Until then the deployed site
  has no sync configuration and stays local-only. Part 6.1 ends "ready for configuration", not
  "production sync working".
- **Release.** No release tag without the owner's approval. The proposed version is `v3.1.0`.

## Provider facts checked at P6.1.0 (2026-12-11)

| Topic | Fact | Source |
| --- | --- | --- |
| Keys | The publishable key (`sb_publishable_…`) acts as `anon`, and RLS applies. It is the only key for the frontend. Secret keys (`sb_secret_…`, the replacement for `service_role`) bypass RLS and are refused from browsers. Legacy `anon` and `service_role` keys are to be deprecated in early 2027. | supabase.com/docs/guides/api/api-keys |
| Client | `@supabase/supabase-js` is on major version 2 (2.120.0). PKCE uses `flowType: 'pkce'`, the code comes back as `?code=`, it is single use and valid for 5 minutes, and the verifier is kept in local storage. | npm registry; supabase.com/docs/guides/auth/sessions/pkce-flow |
| Redirects | The allow list takes exact URLs or globs, and the documentation recommends exact URLs in production. | supabase.com/docs/guides/auth/redirect-urls |
| GitHub scopes | The documentation does not state the default scopes. **Unconfirmed:** to be checked on the real consent screen when the owner configures the OAuth app. The Academy requests no extra scopes. | supabase.com/docs/guides/auth/social-login/auth-github |
| User deletion | The documented route is `auth.admin.deleteUser()` from trusted server code. Deleting a user removes their sessions and refresh tokens, but issued access tokens stay valid until they expire. A `security definer` SQL function that deletes from `auth.users` is **not** a documented pattern, so P6.1.7 must test it locally or fall back to an owner-assisted deletion. | supabase.com/docs/guides/auth/managing-user-data |
| Free plan | 500 MB database, 5 GB egress, 50,000 monthly active users, 2 active projects. A project pauses after 1 week of inactivity. No automatic backups or point-in-time recovery. | supabase.com/pricing |
| Auth rate limits | Per IP: token grants (refresh and PKCE) 150 per 5 minutes; sign-ins 30 per 5 minutes. No documented PostgREST rate limit. | supabase.com/docs/guides/auth/rate-limits |
| Default grants | New `public` tables are currently granted to `anon` and `authenticated` by default, and an opt-in change has been announced. Migrations therefore revoke the defaults and grant explicitly. | supabase.com/docs/guides/api/securing-your-api |
| EU regions | eu-central-1 (Frankfurt), eu-west-1 (Ireland), eu-west-3 (Paris) and eu-north-1 (Stockholm). The generic "Europe" choice may place the project in London or Zurich. | supabase.com/docs/guides/platform/regions |
| CI | `supabase/setup-cli@v3`. Local ports: API 54321, database 54322, Studio 54323. | github.com/supabase/setup-cli; supabase.com/docs/guides/local-development/cli/config |

These facts were gathered by a model from the provider's documentation on the date above. They
can change, and `docs/CLOUD_SYNC_SETUP.md` asks the owner to check them again.

## Work packages

| Package | Content | Status |
| --- | --- | --- |
| P6.1.0 | Baseline audit, architecture, threat model, this plan | Done |
| P6.1.1 | Pure sync domain: three-way merge, tombstones, settings split, envelope; unit and property tests | Done |
| P6.1.2 | Profiles, `sync` store (IndexedDB structure version 4), generation counter, tombstones on delete, export unchanged | Done |
| P6.1.3 | `supabase/` config, migrations, RLS, RPCs, pgTAP and integration tests, CI job | Done |
| P6.1.4 | Code Lab runner document, message validation, extended isolation probes (Chromium and Firefox). **Gate before authentication.** | Done |
| P6.1.5 | Lazy client, GitHub OAuth with PKCE, callback, first-sign-in profile choice, sign-out, expiry | Done |
| P6.1.6 | Sync engine: pull and push with compare-and-swap, scheduling, retry, locks, cross-tab reload, conflicts persisted | Done |
| P6.1.7 | Backups, restore, reset (epoch), deletion, import into a synced profile | Done |
| P6.1.8 | Cloud Sync settings, onboarding, indicator, conflict review, error states, accessibility | Done |
| P6.1.9 | Multi-device end-to-end scenarios A–L, security regression, performance, Firefox, storage measurements | Done |
| P6.1.10 | Setup guide, privacy notice, README, `SECURITY.md`, backlog, roadmap, `docs/PART6_1_REPORT.md`, release proposal | Done |

## P6.1.1 decisions

**Attempts and events.** These are treated as append-mostly, not strictly immutable. The baseline
audit found three paths that write an attempt again under the same id:
- adding a recall self-rating;
- re-scoring a design;
- incident scoring.

With a common base, the side that changed wins. Without one, a copy that only adds fields wins.
Any other difference is an integrity conflict that keeps both copies. An ordinary merge never
removes an attempt or an event.

**Tombstones.** A tombstone carries a content hash, so the merge never needs device clocks.
- A stale copy (same id, same content) is not restored.
- New work under a reused id (a design started again) is kept.

**Shared settings.** `plan`, `interviewDate`, `dailyReviewCap`, `activeTrackId` and `recallFirst`
are shared across devices. Everything else stays on the device, including settings added later
until they are listed.

**Conflicts.** The merge result keeps this device's copy, or the edited copy for delete against
edit. The conflict holds the other copy and a proposed combination of the compatible changes.

## P6.1.2 decisions

**The data version stays 5.** The portable snapshot is unchanged. The `sync` store, the `generation`
counter and the profile record are device-side state that exports never include. The golden
exports of versions 1 to 5 still import unchanged, and no new fixture is needed.

**Store changes**
- IndexedDB moves to structure version 4, adding the `sync` store. Older structures upgrade in
  place and keep every record (tested from structure versions 1, 2 and 3).
- Every learner-data write increments `kv.generation` in its own transaction.
- `readForSync` reads the data, the generation and the sync state in one read transaction.
- `commitSync` writes a sync result in one transaction. It aborts if the generation moved,
  because that means a learner write happened in between.

**Store behaviour (`src/app/store.ts`)**
- Deletions of sessions, designs, projects and stories record content-hash tombstones.
- `writesSettled()` waits for debounced and in-flight writes.
- `reloadFromStorage()` shows what is stored after a sync, whether that sync ran in this tab or
  another.

**Profiles**
- `src/app/profile.ts` reads `localStorage['sba-profile']`. A damaged or unknown record falls back
  to the anonymous profile.
- `bootstrap` opens `databaseName(activeProfile())`.

## P6.1.3 decisions

**Schema** (`supabase/migrations/20261211000000_progress_sync.sql`)
- Tables: `progress` (one row per user), `backups` and `sync_ops`.
- Every table has row-level security with the owner policy `user_id = (select auth.uid())`.
- The default privileges are revoked. `anon` has no privilege on any table or function.

**Functions**
- The public functions are all `security invoker`: `push_snapshot`, `pull_snapshot`,
  `list_backups`, `get_backup`, `restore_backup`, `reset_progress` and `delete_cloud_data`. Each
  sets `search_path = ''`.
- The only `security definer` function is `delete_my_account`. It takes no argument, deletes only
  `auth.uid()`, and only `authenticated` may execute it.
- Helpers live in a `private` schema that PostgREST does not expose.

**Rules that hold even for direct writes**
- Triggers stop any write that moves the revision back, changes the owner, lowers the epoch or
  downgrades the data version.
- Retention triggers keep at most 7 backups (and at most 30 days, though never the newest) and at
  most 50 operation ids.
- A `CHECK` constraint caps each snapshot and backup at 5 MiB.

**Verified on the local stack (Supabase CLI 3.6.0)**
- `npx supabase test db`: 58 pgTAP assertions.
- `npm run test:cloud`: 8 API tests, covering:
  - anonymous refusal;
  - cross-user reads, forged inserts, updates and deletes;
  - the private helpers not being exposed;
  - three concurrent writers, of which exactly one wins;
  - a retried operation with a lost response being applied once;
  - an epoch reset and a downgrade refused;
  - the size limit;
  - account deletion.
- CI job `cloud`: the same tests on a local stack in GitHub Actions. Deployment now also waits
  for this job.

**Deviation from the original plan.** The local stack disables Realtime, Storage, Studio, the
mail catcher and Edge Functions, because sync uses none of them.

## P6.1.4 decisions and results

**Runner document**
- `runner.html` is a second build entry with its own meta policy, built by `build/csp.ts`. That
  policy is always `connect-src 'self'`.
- The app's policy adds the configured sync origin only when `VITE_SUPABASE_URL` is set at build
  time.
- `cloudOrigin` accepts only `https://<20-character ref>.supabase.co` or a local stack.

**Engine workers**
- The engine workers are created by `src/runner/main.ts`, as before from `blob:` module wrappers,
  so they inherit the runner's policy.
- The app talks to the runner through `RunnerWorker` (`runnerBridge.ts`), over a
  `MessageChannel`.
- Both sides accept only the fixed request and message shapes (`isWorkerRequest`,
  `isWorkerMessage`). The runner accepts start requests only from its parent, on this origin.
  Python's runtime URL must be on this site.

**Service worker**
- It precaches `runner.html`.
- Offline, it serves a stored document as itself, and the app page for any other navigation.

**Verified locally (Edge/Chromium and Firefox, with and without a sync configuration pointing at
the local stack)**
- The runner's policy is `connect-src 'self'` only.
- **Browser enforcement on its own:** a `blob:` worker started in the runner, with every network
  API intact, cannot reach the sync service or another site. Both attempts raise `connect-src`
  violations.
- **Every route blocked:** the Python probe now tries 16 routes, adding `localStorage`, the sync
  service and the parent window. All 16 are blocked, with the service worker blocked and allowed.
- **Full end-to-end suite:** 84 of 85 tests passed in the full Chromium and Firefox run. The
  failure was the Firefox policy test, which timed out under load and passed when run again
  alone.

**Not covered**
- The runner is a same-origin frame, not an origin boundary. Code in the app's own context could
  still reach the runner and the sync session. The threat model records this.
- Safari was not tested.

## P6.1.5 decisions

**Configuration** (`src/app/sync/config.ts`)
- Sync is configured by `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`, both public.
- A key that is a secret key (`sb_secret_…`) or a `service_role` JWT is refused, and the build
  then stays local-only.

**Start-up** (`src/app/sync/index.ts`)
- Start-up loads the sync code only when the build is configured and either the open profile
  belongs to an account or the address carries an OAuth result.
- The Supabase client, about 217 KB uncompressed, is in its own lazy chunk and is not preloaded.
  It is precached like every other emitted file, so that a signed-in profile can start offline.

**Authentication** (`auth.ts`)
- GitHub OAuth with `flowType: 'pkce'`, returning to the exact site root. No extra scopes are
  requested.
- `detectSessionInUrl` is off: the code is exchanged explicitly, and the query is removed from the
  address first.
- The session is stored under `localStorage['sba-auth']`.
- Sign-out is local (`scope: 'local'`), so other devices stay signed in.
- An expired or revoked session sets "Sign in again" and never blocks study.

**Profiles** (`account.ts`, `session.ts`)
- On a first sign-in on a device, no profile opens until the learner chooses: link, separate or
  cancel.
- **Link** copies the anonymous progress into the account's own database. If that database
  already holds data, the progress is merged by the sync rules, without a base. Nothing is
  uploaded yet: upload needs consent (P6.1.6).
- **Sign-out** returns to the anonymous profile. It removes the account's local copy only when
  the learner asks.

**Tests**
- Unit tests cover configuration, callback detection, and the link, separate, leave and remove
  paths with the anonymous profile kept.
- The browser sign-in flow itself cannot be tested without a GitHub OAuth app. End-to-end tests
  (P6.1.9) therefore use local test identities, with sessions created through the local
  authentication API.

## P6.1.6 decisions

**The round** (`src/app/sync/engine.ts`, `syncOnce`)
- A sync round is: retry a pending push, pull, three-way merge against the stored base, apply
  locally under the generation check, then push with compare-and-swap.
- The engine has no React and no Supabase import. The cloud side is the `Remote` interface
  (`remote.ts`), so the same rules are tested against an in-memory model of the database
  functions and against the local stack.

**Consent.** Nothing is uploaded until the learner enables sync. The first sync needs explicit
consent. A new epoch (a cloud reset from another device) stops automatic sync until the learner
consents again. A stale device therefore cannot restore reset history.

**A lost response.** The push is stored as a `pending` record before it is sent, with its
`op_id`, expected revision and payload. It is retried with the same id, and the database's
idempotency record returns the committed revision. `pending` replaces the planned
`pendingOpId` field.

**Contention.** On `stale_revision` the pending push is dropped, and the round pulls and merges
again (at most 4 rounds). The engine applies a cloud result only if no learner write happened
meanwhile (the generation check). Otherwise it starts the round again.

**Settings and pushes**
- Device settings (theme, last export) are never sent: the envelope carries shared settings only.
- A push is skipped when the merged envelope equals the cloud copy.

**Limits and errors**
- A snapshot above 5 MiB stays on the device, and the learner is told. Nothing is cut.
- Remote data from a newer app version is never written over.

**Scheduling** (`scheduler.ts`)
- Triggers: changes (debounced 30 s), start, `online`, tab visible, Sync now.
- Retries use backoff of 2, 4, 8, 16 and 32 s with ±20 % jitter, then the state becomes "failed".
- One tab per profile through Web Locks (`ifAvailable`). Without Web Locks, compare-and-swap
  keeps concurrent tabs safe.
- A BroadcastChannel tells other tabs of the same profile to reload what is stored.
- A round that finishes after a profile switch updates nothing on screen.

**Tests**
- Unit tests cover scenarios A–G and I–K with an in-memory cloud model, plus an edit during sync
  and the size limit.
- Against the local stack, the tests cover two devices racing and a lost response.

## P6.1.7 decisions

**Restore** (`src/app/sync/recovery.ts`)
- `restore_backup` commits the backup as a new revision. The database backs up the current
  snapshot first, and the device stores its own snapshot in its local backup store.
- Attempts and events recorded after the backup are kept, on this device and on the others. A
  restore brings back records; it never discards raw learning history.
- "Merge a backup" instead merges it into this device's progress with no base, and the next sync
  uploads the result.

**Reset** advances the epoch and turns sync off on this device. The learner can keep a final
cloud backup, and can also empty this device (settings are kept, after a local backup). Other
devices stop with "Action required".

**Deletion**
- Deleting cloud data removes progress, backups and operation records. The device keeps its copy
  and sync is off.
- Deleting the account removes everything the account owns in the cloud (foreign keys from
  `auth.users`), then returns to the anonymous profile. The local copy is removed only on request.

**Import in a synced profile.** "Replace" becomes `replaceEverywhere`: a confirmed reset that keeps
a backup, then upload of the imported file as the new history. "Merge" goes through ordinary
sync. "Delete all data" in a synced profile becomes a reset with `clearLocal`. The Settings
wiring is in P6.1.8.

**Two defects found and fixed in the engine**
- **A deleted cloud copy.** When the cloud row is missing (deleted from another device), a
  device that had synced would have merged against its old base. The merge would have read
  "everything was deleted" and removed its unchanged notes, designs and projects. Now this is
  treated like a new epoch: the device stops and asks.
- **Old tombstones after a restore.** A device's old tombstones would have deleted a restored
  record again. With a base, a local tombstone now applies only while the cloud still carries it,
  or when the base held the record (`tombstonesStillApplying`).

**Tests**
- Unit tests cover both defects.
- Against the local stack: restore keeps later attempts and reaches the second device; reset stops
  the stale device; cloud deletion; account deletion, checked with the admin client.

## P6.1.8 decisions

**Settings > Cloud sync** (`src/features/sync/CloudSyncCard.tsx`) sits between "Your data" and
Offline. It imports no Supabase code: every action loads the signed-in modules on demand. It shows:
- A site without a configuration says so, and points to export and import.
- Before sign-in: what is stored, what is not, who can read it (including the database
  operator), "not end-to-end encrypted", and the learner's controls (`SyncPrivacy.tsx`).
- A first sign-in shows the profile choice with a summary of the local data.
- An account profile shows its state in words, the last sync and the revision, a link to the
  conflicts, and consent before the first upload ("Upload and turn on sync").
- After a reset from another device: "Upload this device's progress" or "Keep it only here".
- Backups: list, download as a portable file, merge, restore (with an inline confirmation).
- Reset and deletion, each confirmed by typing a word; sign-out, optionally removing the local
  copy.

**Settings import and deletion**
- In a synced profile, "Replace" uses `replaceEverywhere`, and "Delete everything" resets the
  cloud with `clearLocal`.
- Without this, the next sync would bring the old history back.
- The About text no longer says "no accounts". The Code Lab text no longer says the app has no
  server; it still says code is never sent to one.

**Indicator** (`SyncIndicator.tsx`)
- It appears in the sidebar footer and in the mobile header, for a signed-in profile only.
- It shows an icon with text (never colour alone) and is announced politely.
- It links to the conflicts or to Settings.

**Conflict review** (`#/sync/conflicts`, `ConflictsPage.tsx`, `src/app/sync/resolve.ts`)
- Each conflict shows both versions of the fields in conflict.
- Choices: keep this device's version, keep the other device's, use the combined version (when
  the merge proposed one), keep both (stories, and notes combined into one), or decide later.
- A choice that discards this device's version stores a local backup first.
- A delete-versus-edit choice of "delete" writes a tombstone.

**Tests**
- Resolution unit tests, and an integration test of every screen state and of the conflicts route.
- The accessibility (axe) and smoke e2e suites pass on Chromium.

## P6.1.9 decisions and results

**Multi-device end-to-end** (`tests/e2e/sync.spec.ts`)
- Two browser contexts act as two devices of one learner, against the local stack. The spec runs
  only when the build is configured for it, as in the CI cloud job.
- Each device gets its own session from the local authentication API, stored where the app keeps
  it. GitHub sign-in itself needs a real OAuth app and is not automated.

Where each scenario is covered:

| Scenario | Where |
| --- | --- |
| A (second device), B and K (offline on both), C (note conflict, resolved), F (reset elsewhere), G (sign-out keeps the local profile), H (another tab) | End to end |
| D (project merge), E (deletion), I (lost response), J (newer version) | Engine unit tests (`syncEngine.test.ts`) and tests against the local database (`tests/cloud`) |
| L (Code Lab isolation with sync configured) | `security.spec.ts` and `isolation.spec.ts`, which the cloud job runs with the configured build in Chromium and Firefox |

**Credentials in the build** (`scripts/check-dist-secrets.ts`, `npm run check:secrets`)
- Fails on secret keys, non-`anon` JWTs, connection strings with a password for a non-local host,
  and any value given in `FORBIDDEN_VALUES`.
- The CI cloud job passes the local stack's secret key, service-role key, JWT secret and database
  URL in `FORBIDDEN_VALUES`.
- Checked against a planted leak: the check fails as it should.

**Performance** (`docs/perf/part6_1-local.md`)
- Local-only start-up matches Part 6 within noise: one more request and 5 KiB of compressed JS.
- No sync or Supabase code loads, and no other origin is contacted.

**Storage** (`tests/unit/syncSize.test.ts`, synthetic histories)

| History | Size |
| --- | --- |
| New learner (golden fixture) | 10 KiB |
| 2,400 answers, 200 notes, 10 designs, 3 projects | 1.9 MiB |
| 10,000 answers, 1,000 notes, 40 designs, 10 projects | 8.1 MiB |

A three-way merge of 2,400 answers takes about 50 ms.

**Known limit: snapshot size**
- The 5 MiB limit is reached at about 6,500 answers, at the fixture's average of about 540 bytes
  per answer plus two events.
- Beyond it the progress stays on the device, the learner is told, and nothing is cut.
- A remedy is a compressed envelope (a new `syncFormat`) or incremental sync. It needs an owner
  decision, because it changes the cloud format and the server-side checks.

**Free tier**
- The cloud copy plus up to 7 backups means about 8 full copies per learner: about 16 MB for the
  2,400-answer history, against 500 MB.

## P6.1.10 decisions

**New documents**
- `docs/CLOUD_SYNC_SETUP.md`: the owner's steps, the public and private values, and the manual
  two-device check required before production may be called working.
- `docs/PRIVACY.md`: the privacy notice.
- `docs/PART6_1_REPORT.md`: the report.

**Updated documents**
- README, SECURITY, BACKLOG and ROADMAP now describe optional sync. They no longer say
  "no accounts".

**Deployment**
- CI gains a "Build for deployment" step. It builds with the repository variables when they are
  set, refuses any URL other than a hosted Supabase project, and scans the result for
  credentials.
- The tests always run local-only.
- The multi-device spec runs only against a stack on the machine running it.

## Continuation point

Part 6.1 is complete. Waiting on the owner:
- approval of the `v3.1.0` release (version bump, then tag);
- the separate production configuration.

Part 6.2 is not started.
