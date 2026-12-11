# Cloud sync threat model (Part 6.1)

Scope: the optional sync described in `docs/SYNC_ARCHITECTURE.md`. It has three parts:
- a static site on GitHub Pages;
- one Supabase project, with Auth plus PostgreSQL behind PostgREST;
- learners' browsers.

The model was written by a model in P6.1.0 and revised as the work packages landed. No
independent human security review has taken place.

## Assets

- **Learner records.** The data is attempts, learning events, sessions, notes and bookmarks, stories,
  design and project workspaces, and shared settings. These are personal study data. They may
  include free text the learner typed: notes, stories, project observations and repository URLs.
- **Credentials.** Supabase access and refresh tokens, and the PKCE verifier.
- **Cloud backups.**
- **Code Lab isolation.** Learner code must not reach the network or the site's storage.
- **Availability of local study,** which must not depend on the cloud.

## Trust boundaries

1. Learner-supplied code (Python and SQL) running in the Code Lab workers, versus the app.
2. The app page versus the Supabase API. The publishable key is public, so the API must be
   assumed to be called directly by anyone.
3. One authenticated user versus another.
4. One local profile versus another on the same browser.
5. Imported files and cloud payloads, versus the app's schemas.

## Threats and controls

The tables below separate **security** controls (who can read or change what) from **recovery**
controls (getting data back after a mistake or failure). Authentication alone protects nothing.
The ownership checks in the database do.

### Access control

| Threat | Control | Kind | Verified by |
| --- | --- | --- | --- |
| Anonymous read or write of learner data | RLS on every table. `anon` has no table or function privileges. All functions use `auth.uid()`. | Security, database | pgTAP `supabase/tests/` (P6.1.3) |
| User A reads, changes or deletes B's progress or backups | Policies `user_id = (select auth.uid())`. Writes go only through functions that never take a user id argument. | Security, database | pgTAP plus node integration tests |
| A forged `user_id` in a request body | Functions ignore client identity. A direct insert or update with another `user_id` fails the policy check. | Security, database | pgTAP |
| A privileged function abused | One `security definer` function, `delete_my_account`. It sets `search_path = ''`, uses schema-qualified names, deletes only `auth.uid()`, and is executable only by `authenticated`. All other functions are `security invoker`. | Security, database | pgTAP |
| Exposure through default privileges | The migration revokes the defaults from `anon` and `public`, and grants explicitly. | Security, database | pgTAP privilege checks |
| A service-role or secret key in the browser | Never built in. Only `VITE_SUPABASE_URL` and the publishable key are read. Supabase also rejects secret keys from browsers. | Security, configuration | Build check that no `sb_secret_` or `service_role` string is in `dist/` (P6.1.9) |

### Client and session

| Threat | Control | Kind | Verified by |
| --- | --- | --- | --- |
| XSS steals tokens | Strict CSP: no inline script, no `unsafe-eval`, no third-party scripts. Learner notes and reports are rendered as text, never as HTML. Tokens are stored in `localStorage`. **Not covered:** any script that does run on the origin can read the token and call the API as the learner. A static site has no HttpOnly cookie. | Security, partial | Existing CSP and XSS tests, extended |
| OAuth redirect manipulation | PKCE. Only exact redirect URLs are in the Supabase allow list for production. The client accepts the `?code=` only at the site root and removes it. | Security, configuration plus browser | Owner setup checklist. Local auth tests with the CLI's GitHub provider are possible only with an OAuth app, so local tests use test identities. |
| Account confusion: B's session uploads A's data | Per-account databases. The sync engine reads from the database of the user id in the current session, and checks them again before every push. The profile lock is released and in-memory state cleared on sign-out. | Security, application | Unit tests plus e2e Scenario G |
| A shared computer | Sign-out keeps or removes the local copy, as the learner chooses. The interface states that local data is not protected from people who use the same unlocked browser profile. | Disclosure | UI text |
| A malicious or malformed import or cloud payload | Size limits (50 MB import, 5 MiB cloud). Validation with zod schemas after migration. A newer version is refused. Text is rendered as text. | Security plus integrity | Existing import tests, `readEnvelope` tests |
| Replayed requests | Retrying the same `op_id` returns the committed revision. A replay with a stale revision is refused. Requests need a valid, unexpired JWT. | Integrity | Integration tests |
| Excessive requests | Client debounce, coalescing and bounded backoff. Supabase Auth has per-IP rate limits. PostgREST has no documented per-user rate limit, which is a limitation, so abuse is bounded only by the free plan's quotas. | Availability, partial | Documented |
| Oversized snapshots | `push_snapshot` rejects payloads over 5 MiB, and a column `CHECK` constraint backs this up. The client checks before sending and keeps working locally. | Availability | pgTAP plus unit tests |
| Compromised dependency | Lockfile, `npm ci` in CI, and few dependencies (`@supabase/supabase-js`, loaded lazily). The CSP limits where a compromised script can send data: to this site and to the one Supabase project, which it could still misuse with the learner's token. | Security, partial | Not tested beyond the CSP |

### Sync integrity

| Threat | Control | Kind | Verified by |
| --- | --- | --- | --- |
| Concurrent writes from two devices | Compare-and-swap on `(revision, epoch)` in one `UPDATE … WHERE`. A stale writer must pull and merge. | Integrity | pgTAP plus concurrency integration test |
| A lost response | A persisted `pending` push with its `op_id`. Idempotent retry. | Integrity | Integration test plus Scenario I |
| A stale offline device resurrects deleted data | Three-way merge with the base, plus content-hash tombstones. An epoch check stops automatic sync after a reset. | Integrity | Unit tests plus Scenarios E and F |
| An old client overwrites newer-format data | `readEnvelope` refuses a newer data version or sync format, and the client stops writing. The database refuses a `data_version` lower than the stored one. | Integrity | Unit tests plus pgTAP plus Scenario J |

### Recovery

| Threat | Control | Kind | Verified by |
| --- | --- | --- | --- |
| Accidental deletion or a bad sync | Bounded cloud backups (7, 30 days). Local backups before a migration and before a destructive resolution. Export is always available. | Recovery | Scenario L |
| Cloud outage or paused project | Local study never waits for the cloud. Pending changes stay in IndexedDB. The state shows "Cloud temporarily unavailable". | Availability | Scenario K |

### Code Lab isolation

| Threat | Control | Kind | Verified by |
| --- | --- | --- | --- |
| Learner code reaches Supabase or another host | Workers are created in `runner.html`, whose own policy has `connect-src 'self'`, so the workers inherit it. Network APIs are deleted in the worker. | Security, browser plus application | Probes in P6.1.4 (Chromium, Firefox) |
| Learner code reads tokens or sync metadata | Workers have no `localStorage`. `indexedDB`, `caches` and `navigator.storage` are deleted before learner code runs. No token or snapshot is ever sent to the runner. | Security, application | Probes |
| Learner code triggers authenticated requests through messages | Messages from the runner are accepted only from the runner frame. They are parsed against the result schema and never interpreted as commands. The page holds no message handler that calls Supabase. | Security, application | Unit tests plus probe |

## What is not claimed

- **No end-to-end encryption.** HTTPS and the provider's storage encryption are not end-to-end
  encryption. The provider and the project owner can read synced data.
- **No protection against malicious same-origin JavaScript.** Such code can read tokens and act
  as the learner.
- **No guarantee that all data can be recovered.** Backups are bounded and stored in the same
  database.
- **No GDPR compliance claim.** Choosing an EU region does not make the service compliant.
- **No independent human security review.**

## Remaining risks, accepted for now

- A meta-delivered CSP cannot set `frame-ancestors`, and it has no violation reporting.
- GitHub Pages does not allow custom headers.
- PostgREST requests are not rate-limited per user, beyond the free plan's quotas.
- An inactive free project pauses after a week. Sync then fails until the owner resumes it, while
  local study continues.
