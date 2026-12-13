# Authorization gate (Part 8.1, P8.1.1)

Date: 2026-12-12. Local stack only. Nothing was applied to, deployed to or configured on the production project.

## GATE VERDICT: PASS (local stack)

Every boundary in the P8.1.1 acceptance list (`docs/PART8_PLAN.md`) and every blocker condition in
`docs/COACH_THREAT_MODEL.md` was tested with real OAuth access tokens from the local Supabase OAuth 2.1 server, and
held. No blocker condition is met. Private tools (P8.1.2) may start.

The verdict covers the local stack (Supabase CLI 3.6.0, Auth `v2.199.0`, PostgREST `v16.7`, edge runtime `v1.81.0`).
It is not a production acceptance. Before P8.1.5 the owner must decide the items in
[Decisions for the owner](#decisions-for-the-owner), and the production checks listed there must be repeated on the
hosted project.

The tests were written and run by a model. No independent human security review has taken place.

## What was built

| Part                       | Where                                                                                       |
| -------------------------- | ------------------------------------------------------------------------------------------- |
| Migration                  | `supabase/migrations/20261212000000_coach_access.sql`                                       |
| pgTAP tests (106)          | `supabase/tests/database/coach_access.test.sql`                                             |
| Local OAuth server config  | `supabase/config.jsonc` (`oauth_server`, `signing_keys_path`, `hook.custom_access_token`)   |
| Consent page               | `oauth/consent/index.html`, `src/oauth/consent.ts`, CSP in `build/csp.ts`, `vite.config.ts` |
| Function authorization     | `supabase/functions/academy-mcp/auth.ts`, `app.ts`, `index.ts` (`jose` 6.2.18, pinned)      |
| Real-credential tests (30) | `tests/cloud/coachAuth.test.ts`, helpers `tests/cloud/oauth.ts`, `tests/cloud/mcpServe.ts`  |
| Consent page e2e (5)       | `tests/e2e/consent.spec.ts`                                                                 |
| Unit tests (auth.ts)       | `tests/unit/mcpTools.test.ts`, describe `authorization (P8.1.1)`                            |

How the tokens are obtained in the tests: a synthetic user signs in with the existing helper (`testUser`); a
confidential client is pre-registered through the local admin API (`client_secret_basic`); the test calls
`/auth/v1/oauth/authorize` with PKCE (S256), approves with `auth.oauth.approveAuthorization` as the signed-in user, and
exchanges the code at `/auth/v1/oauth/token`. No access token is minted by hand. Three negative cases in (h) need a
validly signed token with exactly one wrong claim (issuer, expiry, audience); they are signed with the local stack's own
gitignored key, and the test first shows that the same key signing the unchanged claims is accepted.

## Review fixes (after the independent review)

- First-party means the `client_id` claim is **absent** (`not (coalesce(auth.jwt(), '{}') ? 'client_id')`), in the
  policies, the guard, `coach_reader_allowed` and the hook. `{"client_id": null}` and `""` are third-party (pgTAP).
- `coach_status()` returns a row to a third-party caller only while sharing is on (a `coach_context` row exists).
- The token hook returns the event unchanged on any error (pgTAP "hook: an error inside it returns the token
  unchanged").
- 403 for a client or user not on the function allowlists carries no `WWW-Authenticate` challenge: per RFC 6750
  section 3.1 a challenge on 403 is optional, `insufficient_scope` would be false (no scope is missing) and would make
  an MCP client attempt step-up re-authorization that cannot help, and `invalid_token` belongs to 401. The MCP spec
  lists 403 for insufficient permissions.
- The consent page shows fixed error messages (never `error_description`), follows an already-decided redirect only
  if it is https (or http on localhost), and says that the account record is readable by the client.
- `supabase gen signing-key` writes `supabase/signing_keys.json` (the `signing_keys_path`) and prints nothing
  secret: stdout is empty and stderr names the file (checked in a scratch copy by size only). CI checks the file
  exists.

## Facts observed on the local stack

- OAuth access tokens are ES256 JWTs with `role=authenticated`, `client_id=<client uuid>`, `scope`, `session_id`,
  `iss=http://127.0.0.1:54321/auth/v1`, `exp - iat = 3600`. First-party sessions have no `client_id`. (Test: "carries
  client_id and the resource audience; a first-party session carries neither".)
- With `signing_keys_path` set, every token, first-party sessions included, is ES256, and `/auth/v1/.well-known/jwks.json`
  serves the public key. The local CLI supports asymmetric keys, so nothing was weakened for local testing.
- Dynamic client registration returns 403 `oauth_dynamic_client_registration_disabled`.
- Authorization server metadata is served at `/auth/v1/.well-known/oauth-authorization-server` (the documented
  `/.well-known/oauth-authorization-server/auth/v1` path returns 404 through the local gateway). It advertises
  `code_challenge_methods_supported: ["S256", "plain"]`; the tests use S256.
- The authorize endpoint accepts and ignores the RFC 8707 `resource` parameter.

## Requirements and results

pgTAP: `coach_access.test.sql`, 106 assertions, all pass; `progress_sync.test.sql`, 58, all pass. Cloud:
`coachAuth.test.ts`, 30 tests, all pass; the whole `npm run test:cloud` run: 50 passed, 1 skipped (the 503 check in `mcp.test.ts` skips when a configured serve is already up; it is unit-tested).

| #   | Requirement                                                                                                                                     | Test (file: name)                                                                                                                                                                                                                                    | Result                                                          |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| a   | No select, insert, update or delete on `progress`, `backups`, `sync_ops`                                                                        | coachAuth: "(a) … {table}: select returns nothing; insert, update and delete change nothing" (3), "left every row of A intact"; pgTAP "client: select/insert/update/delete …" (12)                                                                   | Pass. Select returns `[]`; insert 403; update/delete match none |
| b   | No `push_snapshot`, `pull_snapshot`, `list_backups`, `get_backup`, `restore_backup`, `reset_progress`, `delete_cloud_data`, `delete_my_account` | coachAuth: "(b) {rpc} is refused" (8), "and nothing changed"; pgTAP "client: {rpc} is refused" (8)                                                                                                                                                   | Pass. 403 `42501 first_party_only`; account remains             |
| c   | No other user's `coach_context`                                                                                                                 | coachAuth: "(c) reads only its own user's row, whatever the request says"; pgTAP "client for B reads B's projection, not A's", "B's row is invisible"                                                                                                | Pass                                                            |
| d   | No `push_coach_context`, `delete_coach_context`, no direct write                                                                                | coachAuth: "(d) push_coach_context and delete_coach_context are refused", "direct insert, update and delete of coach_context are refused"                                                                                                            | Pass. 403                                                       |
| e   | `get_coach_context`, `coach_status` for itself when allowlisted; not otherwise                                                                  | coachAuth: "(e) an allowlisted client reads its own projection and status", "a client that is not on the allowlist is refused both"                                                                                                                  | Pass. Status returns only `revision`, `updated_at`              |
| f   | No user mutation through `/auth/v1/user`                                                                                                        | coachAuth: "(f) refuses metadata, email and password updates, MFA enrolment, logout and grant listing"                                                                                                                                               | Pass. 403 `no_authorization` (see below)                        |
| g   | No token: 401 with metadata                                                                                                                     | coachAuth: "(g) answers 401 with the RFC 9728 challenge to every method, and serves the metadata"                                                                                                                                                    | Pass                                                            |
| h   | Wrong issuer, expired, tampered, non-allowlisted client or user, first-party token refused                                                      | coachAuth: "(h) refuses a wrong issuer, an expired token, the default audience and a tampered signature with 401", "refuses a client that is on no allowlist with 401", "refuses a client or a user that is not on the function allowlists with 403" | Pass                                                            |
| i   | Refresh refused after `revokeGrant`                                                                                                             | coachAuth: "(i) refuses refresh after revokeGrant; the access token lasts until exp"                                                                                                                                                                 | Pass. 400 `refresh_token_not_found` (see below)                 |
| —   | Public tools need a token; no token sent to the site; no user id argument                                                                       | coachAuth: "needs a token for the public tools too, never sends it to the site, and takes no user id"                                                                                                                                                | Pass                                                            |
| —   | DCR off; unknown client refused                                                                                                                 | coachAuth: "dynamic client registration is off, and an unknown client cannot start a flow"                                                                                                                                                           | Pass                                                            |
| —   | Cascades: sharing off, reset, `delete_cloud_data`, account deletion                                                                             | pgTAP "B switches sharing off" … "account deletion deleted B's projection"; coachAuth "a session still syncs, reads its status, and its deletions remove the projection"                                                                             | Pass                                                            |
| —   | Existing first-party flows                                                                                                                      | `supabase test db` (58 of the original file), `npm run test:cloud` (rls, engine, recovery, mcp), e2e `sync.spec.ts`                                                                                                                                  | Pass                                                            |
| —   | Consent page: approve, deny, sign-in prompt, CSP, no framing                                                                                    | `tests/e2e/consent.spec.ts` (5)                                                                                                                                                                                                                      | Pass                                                            |

One assertion of the original pgTAP file changed: "exactly one security definer function" became "exactly the
reviewed security definer functions", an exact list of five (`private.coach_reader_allowed`, `public.coach_status`,
`public.delete_coach_context`, `public.delete_my_account`, `public.push_coach_context`). The count stays 58.

## Audience outcome

**Works locally.** `private.coach_access_token_hook` (Custom Access Token Hook, enabled in `config.jsonc`) replaces
`aud` with the client's resource URL from `private.coach_allowed_clients` for tokens of an allowlisted client.
First-party sessions and other clients' tokens are unchanged (pgTAP "hook: …"; coachAuth claim assertions).

- PostgREST still accepts the token with `aud=http://127.0.0.1:54321/functions/v1/academy-mcp` (all (c) and (e) tests).
- Auth's own read endpoint accepts it too (`GET /auth/v1/user` 200).
- Refreshed tokens go through the hook again and keep the resource audience ((i) test).
- The function therefore **requires** the resource audience. A token with `aud=authenticated`, even validly signed,
  gets 401 ((h) "default audience"; the token of a client on no allowlist).
- The hook schema documents `aud` as a string, so it is set to a string, not an array.

In production the hook runs only if the owner enables it (Authentication → Hooks). Without it every token has
`aud=authenticated` and the function refuses all of them: it fails closed.

## `/auth/v1/user` outcome

**Not a blocker.** Auth refuses OAuth client tokens on every user-changing endpoint with 403 `no_authorization`
("OAuth client access tokens are not allowed to access this endpoint"): `PUT /user` with metadata, email or password,
`POST /factors`, `POST /logout?scope=global`, `GET /user/oauth/grants`; `/user/identities` and `/reauthenticate` were
also 403 in the probe. The user record is unchanged afterwards, the old password still works, and the learner's
first-party session stays valid.

`GET /auth/v1/user` is **allowed** (200): the token can read the account's own record, including the e-mail address
and metadata. That is a read of the same user, recorded as a residual risk.

## Revocation behaviour

- `auth.oauth.revokeGrant({ clientId })` succeeds; the next refresh returns 400 `refresh_token_not_found`.
- The access token already issued is a self-contained JWT. PostgREST and the function verify it without a session
  lookup, so it keeps working **until `exp`, at most 3600 s** (`coach_status` 200 and the function 200 after
  revocation, in the (i) test). Auth's own endpoints refuse it at once (403), because its session is gone.
- Switching sharing off (`delete_coach_context`) removes the data immediately, which limits what a still-valid token
  can read.

## Residual risks

- Access tokens outlive revocation by up to 3600 s (above).
- An OAuth token can read the account's own Auth record (`GET /auth/v1/user`), including the e-mail address.
- **A P8.1.2 decision, not yet a risk:** the function makes no Data API call today. The planned private tools would
  use the learner's token against the same project's Data API. The token's audience is the MCP resource, so that
  would be a second use of the token inside the same project; whether it is acceptable under the MCP rule against
  token passthrough is decided before P8.1.2 ships. Today the token is never sent anywhere: the fixture site
  recorded no request with an `Authorization` header.
- **The resource audience is enforced only by the function.** PostgREST, Auth, GraphQL and Realtime accept the token
  whatever its `aud`. The database guards (RESTRICTIVE policies, the first-party guard in every RPC, no grants on
  `coach_context` writes) are therefore the real boundary for a token replayed against the project's APIs; they are
  what (a) to (f) test.
- **PKCE `plain` is advertised** by the authorization server (`code_challenge_methods_supported: ["S256", "plain"]`).
  The tests and MCP clients use S256; the server does not let the Academy forbid `plain`.
- **The two allowlists can diverge:** `private.coach_allowed_clients` (database, and the hook's audience) and
  `MCP_ALLOWED_CLIENT_IDS` (function). Either missing entry fails closed: no resource audience gives 401 at the
  function and `client_not_allowed` at the database; a client missing from the env gets 403 (tested both ways).
- The hook is a single point: if it is disabled in production, or fails (its body returns the event unchanged on
  any error, so sign-in never breaks), tokens keep `aud=authenticated` and the function refuses them (safe). If the
  allowlist table holds a wrong `resource`, the function refuses that client's tokens (safe).
- Rate limits are per isolate. Authorized requests are limited per `sub` and `client_id`; unauthenticated requests per
  `X-Forwarded-For` address, which is spoofable.
- **Clickjacking of the consent page.** It is a static page on GitHub Pages: no `frame-ancestors` or
  `X-Frame-Options` header is possible. The page refuses to render its buttons inside a frame (e2e "the consent page
  refuses to run inside a frame"), which defends only while script runs.
- **The 503 check in `mcp.test.ts` can skip** when an earlier serve is still answering; it then logs a warning. The
  503 for a missing configuration is covered deterministically by the unit test "answers 503 to every method when
  the configuration is incomplete".
- `GET /auth/v1/user` and the token itself expose the `email` scope's data to the client; the consent page lists it.
- The OAuth server is beta. Behaviour may change; the facts above must be checked again before P8.1.5.
- No human security review.

## P8.1.2 results (private coaching tools, local stack)

Date: 2026-12-12. Local stack only, from a scratch copy of `supabase/`; nothing applied to production. Not committed.

The function reads with the learner's own OAuth token against the same project's Data API: **pending owner approval**
(decision 2 below), isolated in `supabase/functions/academy-mcp/learner.ts`.

| Requirement                                                                     | Result | Test                                                                             |
| ------------------------------------------------------------------------------- | ------ | -------------------------------------------------------------------------------- |
| User A shares and every private tool returns A's context, fresh, with full URLs | Pass   | `tests/cloud/coachTools.test.ts` "user A shares…"                                |
| User B's token never sees A's context                                           | Pass   | "user B's token never sees A's context"                                          |
| No user id accepted; a forged `userId` is `invalid-input`                       | Pass   | "takes no user id…"; `tests/unit/mcpPrivateTools.test.ts` strict schemas         |
| A full tool sweep changes nothing (progress, backups, operations, projection)   | Pass   | "tool calls cannot mutate anything…"                                             |
| A stale flag appears after a newer sync without a new projection                | Pass   | "a stale flag appears…" (`behindCloud`, cloud revision 2 against revision 1)    |
| Non-allowlisted client 401, non-allowlisted user 403, first-party session 401   | Pass   | "refuses a non-allowlisted client…"; the database also answers `client_not_allowed` |
| After sharing off: every tool `sharing-off`, `coach_status` returns `[]`        | Pass   | "after A turns sharing off…"                                                     |
| No token sent to the curriculum site; `no-store`                                | Pass   | "never sent a token to the curriculum site…"                                     |
| Freshness cases, missing projection, oversized projection, untrusted labels, caps, full URLs | Pass | `tests/unit/mcpPrivateTools.test.ts` (26 tests)                  |
| Push only when sharing is on after a successful sync; delete on off, also after a failed push; 256 KiB guard; failures never reach sync; bounded retries | Pass | `tests/integration/coachShare.test.tsx`, `coachShareHook.test.ts` |
| Review fix: a push after sharing off is refused (`sharing_off`), also from a second session of the same user still sharing locally; allowed again after `enable_coach_sharing`; a lower revision is refused (`stale_context_revision`); an OAuth client cannot switch sharing on; a stale consent is refused and a failed switch-on is never replayed; a push older than the floor is refused | Pass | pgTAP `supabase/tests/database/coach_sharing.test.sql` (42); `coachShare.test.tsx` "a failed switch-on reverts the toggle…"; `coachTools.test.ts` "a push after sharing off is refused…" |
| Review fix: the full rows of A and B (progress with `size_bytes` and `last_op_id`, backups, operations, projection) are unchanged across a full tool sweep | Pass | "tool calls cannot mutate anything…" |
| Review fix: no note, answer, story, design or project text, leadership draft, postmortem, e-mail or account id in the pushed payload; only the contract's top-level keys | Pass | `coachShare.test.tsx` "data minimization" |

Measured locally (warm isolate, fixture context of about 9 KB, two Data API calls per tool): results of 2.7 to 15.6 KB,
9 to 12 ms per call; `sharing-off` results 1.4 KB. Details in `docs/MCP_TOOLS.md`.

Design decisions to note:

- `coach_status()` returns no row when there is no projection, so "sharing off" and "never shared" are
  indistinguishable to the function; both answer `sharing-off`. A stored but unreadable context answers `no-context`.
- `SUPABASE_URL` must be the token issuer's origin. Locally the edge runtime sees `http://kong:8000` while the issuer is
  `http://127.0.0.1:54321`, so exactly that pairing is accepted (gateway host `kong` or `host.docker.internal`, issuer
  `127.0.0.1` or `localhost`, both http, issuer at the configured API port); a hosted project must match exactly.
- Sharing is the account's state in the database (`public.coach_sharing`, migration `20261213000000_coach_sharing.sql`,
  added after the review; the committed gate migration is unchanged). A missing row means off. `reset_progress`
  switches sharing off; `delete_cloud_data` and account deletion remove the row. A device whose push is refused with
  `sharing_off` switches its own setting off and says so.
- Switching on is never deferred (second review): `enable_coach_sharing(p_consent_at)` is called once when the
  learner turns sharing on; if it fails, the toggle is reverted and the learner is told to try again while online.
  The database also refuses a consent given before the last switch-off (`stale_consent`, with one minute of clock
  skew allowed), so a delayed or replayed switch-on cannot undo a switch-off made on another device. A device clock
  more than a minute behind can make a genuine new consent look stale; the learner then sees the message and tries
  again.
- Switching on records the learner's current cloud revision as a floor; a push from an older revision (sent before
  a switch-off and delivered after switching on again) is refused with `stale_context_revision`. A lost push of the
  same revision as the floor can still land after switching on again; it describes the same synced state that
  sharing now covers.
- Turning cloud sync off or signing out does not delete the shared summary; it stays until sharing is switched off
  (or the cloud data or account is deleted). Deleting on sign-out was not added: it would need a request with the
  session being signed out, and failing silently there would mislead. The consent text and `PRIVACY.md` say so.
- Every push and deletion is bound to its profile: before each request the open profile and the signed-in user
  must still be that account. Just before building, the sync state is read again, so unsynced changes are never
  labelled with an older revision.
- The Academy pushes the compact `weekly` context after a successful sync with nothing pending, debounced 2 s, at most
  once per revision per 15 minutes, retried twice (10 s, 60 s) on network or server errors only, and refused locally
  above 256 KiB measured as the database measures it (`jsonb` text).

## Decisions for the owner

1. **Audience via the hook.** Enabling `private.coach_access_token_hook` in production, and putting the Claude client
   with the production resource URL into `private.coach_allowed_clients`.
2. **Token use against the Data API** of the same project (residual above). P8.1.2 is built on it and marked pending
   this approval; refusing it means replacing `learner.ts` before production.
3. **`GET /auth/v1/user`** readable by the client.
4. **Revocation lag** of up to one hour.

Production checks to repeat in P8.1.5 (not done here): asymmetric signing keys on the project; that hosted OAuth tokens
carry `client_id`; the consent URL built from the production Site URL (GitHub Pages project path) and
`authorization_url_path`; the GitHub sign-in return to the consent page (`…/oauth/consent/**` in the redirect
allowlist); Claude's own-client flow with the exact callback `https://claude.ai/api/mcp/auth_callback`, including which
token endpoint auth method Claude uses (the tests use `client_secret_basic`) and whether Claude accepts discovery through
`resource_metadata` at `<function>/oauth-protected-resource`.

**Hosted results (production acceptance, 2026-12-13; owner-reported, not part of the local verdict above):** the
project's tokens carried `client_id`, the hook bound `aud`, and the function accepted them; Claude accepted discovery
through `resource_metadata`; the Claude web custom connector sent **`client_secret_post`** to the token endpoint, and
a client registered as `client_secret_basic` was refused there (400). The local suite now also registers a
`client_secret_post` client and pins the mismatch refusal (`tests/cloud/coachAuth.test.ts`, (j)).

**Grant management (Part 8.1 closure, local, real OAuth sessions, `tests/cloud/coachAuth.test.ts`, (k)):** the
learner's own first-party session lists its grants (`GET /auth/v1/user/oauth/grants`) and revokes one (`DELETE`,
`?client_id=`); another user's grants are neither listed nor affected; refresh is refused at once after revocation, and
the next authorization shows the consent page again. An OAuth client's own token gets **403** at both calls, so an AI
client cannot manage grants. The server returns each client as `{ id, name }`, not the `{ client_id, client_name }`
that supabase-js 2.120 declares; the Academy reads both. No new privilege, function, key or migration was added for it.

Production cross-account isolation remains untested: public registration is disabled and was not enabled to test it.
It is covered locally.
