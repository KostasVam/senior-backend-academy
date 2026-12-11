# Part 6.1 report: local-first cloud synchronization and data protection

Baseline: `v3.0.0` (Part 6, `4620e81`; closing commit `9a4883a`). Work: commits `f515f6b` to the
commit that adds this report, one per package (P6.1.0 to P6.1.10), each pushed to `main`.

## Status

| | |
| --- | --- |
| Implemented | Yes: every package of the specification |
| Verified locally | Yes: unit, integration and end-to-end tests, database tests and API tests against a local Supabase stack in Docker |
| Verified in CI | Yes: the `cloud` job runs the local stack, the database and API tests, the multi-device end-to-end tests, and the isolation and policy checks in Chromium and Firefox, with sync configured in the build |
| Production configured | **No.** No Supabase project, GitHub OAuth app or repository variable has been created. The deployed site is local-only. |
| Production verified | **No.** `docs/CLOUD_SYNC_SETUP.md` lists the manual two-device check needed first. |
| Release | **`v3.1.0`, published 2026-12-11.** It was approved by the owner. The tag is at `10263dc` ("Release 3.1.0"), and CI run 48825098164 passed all four jobs, deploy included. On the live site, Settings > About shows "Version 3.1.0", the policy has `connect-src 'self'`, Cloud sync reads "Not available on this site", and no request goes to another origin. The release is at https://github.com/KostasVam/senior-backend-academy/releases/tag/v3.1.0 |

Production cloud sync must not be described as working until the owner has configured it and
completed the check in `docs/CLOUD_SYNC_SETUP.md`, step 6.

## What was built

**Architecture and threat model** (P6.1.0)
- `docs/SYNC_ARCHITECTURE.md`, `docs/SYNC_THREAT_MODEL.md` and `docs/PART6_1_PLAN.md`.
- The plan records the owner's decisions, the provider facts with their sources and date, and the
  decisions taken in each package.

**Merge** (P6.1.1, `src/domain/sync`)
- A pure, deterministic three-way merge.
- Attempts and events are append-only. A copy that only adds fields is taken. Any other
  difference is an integrity conflict.
- Editable records merge field by field, by kind. Deletions travel as content-hash tombstones.
- Settings are split into shared settings and device settings.
- The cloud envelope is versioned.
- Property tests check that history is never duplicated, independent additions survive, deleted
  records do not return, and replay is equivalent.

**Local storage** (P6.1.2)
- The IndexedDB structure moves to version 4 and adds a `sync` store. Data version 5 and the
  export format are unchanged.
- Each profile has a write generation. Applying a sync aborts if the learner wrote meanwhile.
- Every account has its own database. The anonymous profile is never merged automatically.

**Cloud schema** (P6.1.3, `supabase/`)
- Three tables, each with row-level security keyed to `auth.uid()`. The `anon` role has no
  privileges.
- Security-invoker functions: compare-and-swap push on (revision, epoch), idempotent operation
  ids, a 5 MiB limit, no data-version downgrade, bounded backups (7 versions, 30 days), restore,
  reset by epoch, and deletion.
- One documented security-definer function deletes the caller's own account.
- 58 pgTAP tests and the API tests in `tests/cloud`.

**Code Lab isolation** (P6.1.4)
- Learner code now runs in workers created inside a separate runner document. That document's
  policy keeps `connect-src 'self'`, whatever the main page allows.
- Messages are validated in both directions.
- When sync is configured, the main page's policy adds exactly one origin, and only a valid
  Supabase origin.
- A probe of 16 routes runs in Chromium and Firefox, with and without sync configured.

**Authentication** (P6.1.5)
- GitHub OAuth with PKCE, an exact redirect and no extra scopes. The code is exchanged
  explicitly and removed from the address.
- The client is loaded lazily.
- On a first sign-in the learner chooses: link, keep separate or cancel.
- Sign-out is local. A privileged key in the configuration is refused.

**Sync engine** (P6.1.6)
- One round: retry a pending push, pull, merge, apply under the generation check, push with
  compare-and-swap.
- A push is stored before it is sent and retried with the same id.
- Nothing is uploaded without consent. A new epoch stops automatic sync.
- Rounds are debounced, retried with bounded backoff, limited to one tab through Web Locks, and
  reported to other tabs.

**Recovery** (P6.1.7)
- Restore commits a backup as a new revision and keeps attempts recorded since.
- Reset advances the epoch.
- Cloud data or the whole account can be deleted.
- "Replace" and "Delete everything" in a synced profile become confirmed resets.

**Interface** (P6.1.8)
- A Cloud sync card in Settings, with the privacy explanation before sign-in.
- The profile choice, consent, backups, reset, deletion and sign-out.
- A state indicator in words.
- A conflict review page at `#/sync/conflicts`.

**Verification** (P6.1.9)
- Multi-device end-to-end tests with two browser contexts.
- A credential scan of the build.
- Start-up measurements and snapshot sizes.

**Documentation** (P6.1.10)
- `docs/CLOUD_SYNC_SETUP.md`, `docs/PRIVACY.md`, this report, and updates to README, SECURITY,
  BACKLOG and ROADMAP.

## Verification

| Check | Result |
| --- | --- |
| `npm run check` (lint, types, unit and integration tests) | Passes: 1,533 tests |
| `npx supabase test db` (pgTAP) | 58 of 58 |
| `npm run test:cloud` (API against the local stack) | 14 of 14 |
| Multi-device end-to-end (`tests/e2e/sync.spec.ts`, local stack) | 6 of 6. See the scenario table below for what each test covers. |
| Security, isolation and accessibility with sync configured | Pass in Chromium and Firefox. Accessibility runs in Chromium. |
| Full Playwright suite, local-only build | 85 passed. The 6 multi-device tests are skipped without a local stack; they run in the CI `cloud` job, which passed at `4325a51` (run of P6.1.9). |
| `npm run check:secrets` on the configured build | Passes. A planted secret key and remote connection string were detected, as they should be. |
| Project artifacts | Unchanged: `git diff 9a4883a -- projects build/projects.ts build/archive.ts scripts/projects.ts` is empty, and `content:projects` passes in CI |

How the specification's scenarios (section 51) are covered. This table was reconciled at
Part 6.2. An earlier version mislabelled scenarios G, H and L, and overstated B.

Three kinds of evidence:
- **Browser:** end to end in two browser contexts against the local stack.
- **Unit:** `tests/unit/syncEngine.test.ts`, the engine against an in-memory model of the
  database functions, plus `syncAccount` and `syncResolve` tests.
- **Database/API:** `supabase/tests` (pgTAP) and `tests/cloud`, against the real functions on the
  local stack.

| Scenario | Browser | Unit | Database/API |
| --- | --- | --- | --- |
| A, ordinary synchronization | Yes | Yes | Yes (two devices converge) |
| B, independent offline study | **Partly:** one device offline, the other online | Yes: both offline | Yes: concurrent pushes |
| C, concurrent note editing | Yes, including resolution | Yes | No |
| D, project workspace conflicts | No | Yes | No |
| E, stale device after deletion | No | Yes | No |
| F, cloud reset | Yes | Yes | Yes |
| G, account switching (user A out, user B in) | **Partly:** sign-out back to the local profile only, no second user | Yes: a profile of another account is never pushed; profiles stay separate | Yes: RLS keeps users apart |
| H, authentication expiration | **No** | **No** for re-authentication. Only the "Sign in again" state is rendered (`tests/integration/cloudSync.test.tsx`). | No |
| I, interrupted synchronization | No | Yes | Yes |
| J, incompatible versions | No | Yes | Yes: `data_version_downgrade` |
| K, cloud unavailable | Yes | Yes | No |
| L, backup recovery | **No** (preview and restore in the interface are not tested in a browser) | Yes: a restored record survives old tombstones | Yes: restore keeps later attempts and reaches the second device |

Code Lab isolation with sync configured is a separate requirement, not scenario L. It is covered
by the isolation probe and the policy checks in the CI `cloud` job, in Chromium and Firefox.

The browser suite also includes one additional test: another tab of the same device showing what a
sync applied.

**Remaining test gaps:** H (expiry and re-authentication), the browser parts of B, D, E, G and L,
and preview and restore in the interface. They are listed in `docs/BACKLOG.md`.

**Not automated**
- The real GitHub sign-in redirect needs a GitHub OAuth app. The tests create sessions through
  the local authentication API instead.
- Production behaviour.

## Defects found during the work

All were found and fixed before their package's commit, and each now has a test:
- defects 1 and 2 surfaced while writing the recovery tests;
- defect 3 surfaced while reviewing the resolution code;
- defect 4 surfaced on the first run of the scan.

1. **A deleted cloud copy (P6.1.7).** A device that had synced, merging against an empty cloud
   after another device deleted the cloud data, would have read the merge as "everything was
   deleted". It would have removed its unchanged notes, designs and projects. Now a missing
   cloud row is treated like a new epoch: the device stops and asks.
2. **A restore undone by old tombstones (P6.1.7).** Another device's tombstones would have
   deleted restored records again. With a base, a local tombstone now applies only while the
   cloud still carries it, or when the base held the record.
3. **Delete versus edit (P6.1.8).** "Keep this device's version" did not delete the edited copy
   that the device kept while the conflict was open. Fixed and tested.
4. **Content in the credential scan (P6.1.9).** Teaching material contains an example local
   connection string. The scan now flags only non-local hosts, and checks the CI stack's real
   values literally.

## Production acceptance requirements

None of these has been verified, because production is not configured. Each must pass on the real
project before production sync may be described as operational (`docs/CLOUD_SYNC_SETUP.md`,
step 6):

1. **Real GitHub sign-in.** The PKCE redirect, the code exchange and the scopes requested on the
   real consent screen.
2. **Real two-device synchronization**, including a conflict and a reset seen from the other
   device.
3. **Backup recovery in production:** list, preview (download), restore and merge.
4. **Account deletion in production.** It uses the undocumented security-definer pattern noted
   below.
5. **Authentication expiry and re-authentication** on a real session (scenario H, untested).

## Known limits

**Snapshot size**
- The cloud snapshot is limited to 5 MiB. At the fixture's average record sizes, that is about
  6,500 answers.

  | History | Size |
  | --- | --- |
  | 2,400 answers | 1.9 MiB |
  | 10,000 answers | 8.1 MiB |

- Beyond the limit, progress stays on the device, the learner is told, and nothing is cut.
- **The owner accepted this limit for the initial release (Part 6.2).** Compression and
  incremental sync are deferred. A proactive warning as the snapshot nears the limit is recorded
  as a targeted improvement (BACKLOG).

**Sessions and policy**
- **The session is in `localStorage`.** A static site cannot use HttpOnly cookies. Script
  running on this origin could read the session. The Content Security Policy is the main control.
- **The policy is a `<meta>` tag**, as before: no `frame-ancestors`, no reporting.
- **The runner is a same-origin frame.** The network restriction comes from the policy the
  workers inherit. The storage restriction comes from deleting APIs inside the worker. Neither is
  an origin boundary.

**Data protection**
- **Backups are in the same database.** They protect against mistakes, not against losing the
  project or the account. The free plan has no automatic database backups.
- **No end-to-end encryption.** The database operator can read synced progress.
- **Account deletion** uses a security-definer function that deletes from `auth.users`. The
  provider does not document this pattern. It is tested locally, but should be checked once in
  production.
- **Default GitHub scopes are unconfirmed.** Confirm them on the real consent screen.

**Coverage and review**
- **Firefox** runs the isolation and policy checks. The multi-device end-to-end tests run in
  Chromium only.
- **Review:** the implementation was reviewed by AI models and automated tests only, not by an
  independent human security reviewer.

## What is not claimed

The Academy makes no claim of:
- compliance with any data-protection law;
- end-to-end encryption;
- complete protection against malicious script on the same origin;
- guaranteed recovery of all data.

It also does not claim that production sync works, because it has not been configured.

## Performance

`docs/perf/part6_1-local.md` compares the local-only build with Part 6 (`part6-local.md`):
- Start-up times are within run-to-run noise.
- Start-up adds one request and 5 KiB of compressed JavaScript.
- Opening storage with history takes about 10 ms longer.
- A cold load fetches no sync or Supabase code and contacts no other origin.
- A three-way merge of a 2,400-answer history takes about 50 ms.

## Proposed release: v3.1.0

A minor version: optional new capability, data version unchanged, existing local data and
exports fully compatible.

**For the owner to approve**
1. A release commit that sets the version to 3.1.0. The version appears in `package.json` and in
   Settings > About (`APP_VERSION`, now 3.0.0). Then the tag `v3.1.0`, after CI passes.
2. Separately, and only when wanted: production configuration (`docs/CLOUD_SYNC_SETUP.md`).

The release is complete without it, and the site stays local-only.

Part 6.2 has not been started. It awaits its own specification.
