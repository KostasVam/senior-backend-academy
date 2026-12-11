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
| Release | `v3.1.0`, approved by the owner. The version is set to 3.1.0 in `package.json` and in Settings > About. The tag follows once CI has passed. |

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
| Multi-device end-to-end (`tests/e2e/sync.spec.ts`, local stack) | 6 of 6: scenarios A, B with K, C, F, G and H |
| Security, isolation and accessibility with sync configured | Pass in Chromium and Firefox. Accessibility runs in Chromium. |
| Full Playwright suite, local-only build | 85 passed. The 6 multi-device tests are skipped without a local stack; they run in the CI `cloud` job, which passed at `4325a51` (run of P6.1.9). |
| `npm run check:secrets` on the configured build | Passes. A planted secret key and remote connection string were detected, as they should be. |
| Project artifacts | Unchanged: `git diff 9a4883a -- projects build/projects.ts build/archive.ts scripts/projects.ts` is empty, and `content:projects` passes in CI |

How the specification's scenarios are covered:

| Scenarios | Coverage |
| --- | --- |
| A, B, C, F, G, H, K | End to end in a browser |
| A to G and I to K | `tests/unit/syncEngine.test.ts`, with an in-memory model of the database functions |
| Concurrency, lost response, restore, reset and deletion | `tests/cloud`, against the real functions |
| L (Code Lab isolation with sync configured) | The isolation probe in the CI `cloud` job |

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

## Known limits

**Snapshot size**
- The cloud snapshot is limited to 5 MiB. At the fixture's average record sizes, that is about
  6,500 answers.

  | History | Size |
  | --- | --- |
  | 2,400 answers | 1.9 MiB |
  | 10,000 answers | 8.1 MiB |

- Beyond the limit, progress stays on the device, the learner is told, and nothing is cut.
- A compressed envelope or incremental sync would lift the limit. Either changes the cloud format
  and the server checks, and needs an owner decision (BACKLOG).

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
