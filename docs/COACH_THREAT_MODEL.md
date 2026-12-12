# AI coach threat model (Part 8.0 and Part 8.1)

Date: 2026-12-12.

Scope: the manual coach export, the curriculum catalogue, and the planned `academy-mcp` Edge Function with its
authorization, as described in `docs/COACH_ARCHITECTURE.md`. It extends `docs/SYNC_THREAT_MODEL.md`, whose threats and
controls still apply.

The model was written by a model in P8.0.0. No independent human security review has taken place.

**Status words.** **Done** names the commit that holds the control and its test. **In progress** is being built and not
committed. **Planned** does not exist yet. A planned mitigation protects nothing until its test passes.

**The core gap before P8.1.1** (still the state of the production project until the owner applies the migrations). The migration `20261211000000_progress_sync.sql` grants `authenticated` direct DML on
`progress`, `backups` and `sync_ops`, and EXECUTE on every RPC, including the SECURITY DEFINER `delete_my_account`.
Nothing checks `client_id`. A Supabase OAuth 2.1 token has the role `authenticated` and `aud=authenticated`, so it would
inherit all of this. The OAuth server is not enabled anywhere, so the gap is not reachable today. P8.1.1 must close it
before the OAuth server is enabled, locally or in production.

**P8.1.1 status (2026-12-12).** `20261212000000_coach_access.sql` closes the gap; the OAuth server runs on the local
stack only, and every boundary passed with real OAuth tokens. The gate verdict is PASS (local stack); results, the
audience and `/auth/v1/user` outcomes and the residual risks are in `docs/AUTHORIZATION_GATE.md`. Committed in
`dd620dc`. Nothing is applied to production.

**P8.1.2 status (2026-12-12).** The eight private tools and the Academy's opt-in sharing are built and pass their unit,
integration and local-stack tests with real OAuth tokens (`docs/AUTHORIZATION_GATE.md`, "P8.1.2 results"). Reading
with the learner's token against the project's Data API remains **pending owner approval** (decision 2 there) and is
isolated in `supabase/functions/academy-mcp/learner.ts`. Committed in `be2f267`; nothing applied to production.

**P8.1.2 review fix.** The independent review found that a late push (another device, a tab with stale settings,
or a request whose response was lost) could recreate the projection after sharing was switched off, because
"sharing on" was only a device setting. `20261213000000_coach_sharing.sql` makes it the account's state in the
database: `push_coach_context` refuses unless sharing is on and refuses an older snapshot revision
(`stale_context_revision`); `delete_coach_context` switches sharing off and deletes in one transaction; only a
first-party session can switch it on (`enable_coach_sharing`). Tested in pgTAP and on the local stack.
A second review found that a switch-on deferred after a failure could undo a later switch-off; switching on is
now attempted once (a failure reverts the toggle), the database refuses a consent older than the last switch-off
(`stale_consent`), and a push older than the revision at switch-on is refused.

**Final status (P8.1.4, 2026-12-12).** Every control in the tables below is committed (`257d18a` to `a6e5c60`), except
the P8.1.4 additions (the MCP isolation probe, the coaching-quality pack and the rollback script), which are verified
locally and not yet committed. Every result is from the local stack or unit tests. **None has been verified on the
production project:** the migrations, the OAuth server, the hook, the client and the function are not applied there,
and Claude acceptance A to J has not been run. The full regression of P8.1.4 is in `docs/PART8_1_REPORT.md`. Four
items wait for the owner's decision (`docs/AUTHORIZATION_GATE.md`, "Decisions for the owner"). "Done" below means
"done and tested locally", not "in production".

## Assets

- **Learner records** in the cloud snapshot and backups: attempts, events, sessions, notes, stories, design and project
  text, settings. Personal study data, including free text.
- **The coach projection** (`coach_context`, planned): a minimized summary, and optionally learner-authored text marked
  untrusted.
- **Credentials:** first-party Supabase sessions; OAuth access and refresh tokens issued to Claude (planned); the PKCE
  verifier.
- **Account integrity:** the Auth user record and the ability to delete it.
- **Integrity of learning state:** mastery, attempts, evidence, completion, retention and assessments must be changed
  only by the learner's own study.
- **Code Lab isolation:** learner code must reach neither the network nor tokens.
- **The owner's quotas and money:** the free-tier quotas of the Supabase project; the owner pays for nothing.
- **The learner's trust in advice:** a coach acting on stale or invented data misleads the learner.

## Actors

| Actor                           | Can do                                                                                             |
| ------------------------------- | -------------------------------------------------------------------------------------------------- |
| The learner                     | Uses the Academy, syncs, exports, grants or revokes the connector                                  |
| The owner of the deployment     | Administers the Supabase project, sets secrets and allowlists, approves production changes         |
| Claude (the allowlisted client) | Calls the MCP endpoint from Anthropic's cloud with a token the learner granted                     |
| An anonymous internet visitor   | Knows the public site URL, the Supabase URL and the publishable key, and possibly the MCP endpoint |
| Another learner                 | Holds a valid session or OAuth token of their own                                                  |
| A malicious connector or client | Tries to obtain a token, or impersonates Claude on a consent screen                                |
| Content in the model's context  | Learner text, curriculum text or tool output that tries to steer the model                         |
| A compromised dependency        | Code in the MCP SDK or its transitive packages                                                     |

## Trust boundaries

1. The learner's browser versus the Supabase API. The publishable key is public, so the API is assumed to be called
   directly by anyone. (Existing.)
2. First-party sessions (no `client_id`) versus third-party OAuth tokens (with `client_id`). The database must tell
   them apart. (Planned, P8.1.1.)
3. The MCP function versus the MCP client. Every argument is untrusted, including any user id or URL.
4. The MCP function versus PostgREST. The function holds no service-role key and acts only with the caller's token.
5. The model's context versus instructions. Learner text, curriculum text and tool output are data.
6. The Code Lab runner versus the page. (Existing, `docs/SYNC_ARCHITECTURE.md` section 12.)
7. One learner versus another.

## Threats

Abbreviations: S spoofing, T tampering, R repudiation, I information disclosure, D denial of service, E elevation of
privilege.

### Authorization and the database

| #   | Threat                                                                                                                               | STRIDE | Mitigation                                                                                                                                                                                                                                                                        | Test that proves it                                                                                             | Status                                    |
| --- | ------------------------------------------------------------------------------------------------------------------------------------ | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| A1  | Claude's token replayed directly to PostgREST to read `progress` or `backups`                                                        | I, E   | RESTRICTIVE policies `auth.jwt()->>'client_id' IS NULL` on every command of `progress`, `backups`, `sync_ops`. `coach_context` is the only table an OAuth token can SELECT, and only its own row.                                                                                 | pgTAP `coach_access.test.sql` "client: select … returns nothing"; `coachAuth.test.ts` "(a) … select returns nothing; insert, update and delete change nothing" | Done (`dd620dc`): local stack; production pending owner approval (P8.1.5) |
| A2  | Claude's token used to mutate data: insert, update, delete, `push_snapshot`, `restore_backup`, `reset_progress`, `delete_cloud_data` | T, E   | The same RESTRICTIVE policies, plus a `client_id IS NULL` guard at the start of every RPC. `coach_context` grants SELECT only to OAuth clients; `push_coach_context` refuses tokens with `client_id`.                                                                             | `coachAuth.test.ts` (a), (b) "{rpc} is refused", (d); pgTAP "client: … is refused"; existing suites green | Done (`dd620dc`): local stack; production pending owner approval (P8.1.5) |
| A3  | `delete_my_account` (SECURITY DEFINER) reached with an OAuth token                                                                   | E      | A `client_id IS NULL` guard inside the function body, since a definer function bypasses RLS                                                                                                                                                                                       | `coachAuth.test.ts` "(b) delete_my_account is refused", "and nothing changed"; pgTAP "client: delete_my_account is refused" | Done (`dd620dc`): local stack; production pending owner approval (P8.1.5) |
| A4  | `/auth/v1/user` mutation (email, password, metadata) with an OAuth token                                                             | T, E   | Unknown whether Supabase Auth refuses it. If it is allowed, it is a **blocker**: private tools stop and the owner is told.                                                                                                                                                        | `coachAuth.test.ts` "(f) refuses metadata, email and password updates, MFA enrolment, logout and grant listing" | Done (`dd620dc`): Auth refuses with 403 `no_authorization`, not a blocker; `GET /auth/v1/user` is allowed (residual, owner decision 3); local stack; production pending owner approval (P8.1.5) |
| A5  | Cross-user read through a tool argument or a forged user id                                                                          | I, S   | No tool takes a user id. Identity is `auth.uid()` from the verified token; RLS on `coach_context` is `user_id = auth.uid()`. The function never accepts a user id from the client.                                                                                                | `coachAuth.test.ts` "(c)"; pgTAP "client for B reads B's projection, not A's"; `coachTools.test.ts` "user B's token never sees A's context" and "takes no user id"; `mcpPrivateTools.test.ts` strict schemas | Done: database and function `dd620dc`, tools `be2f267`; local stack; production pending owner approval (P8.1.5) |
| A6  | A visitor who knows only the MCP URL calls tools                                                                                     | I, D   | Every tool, public ones included, requires a valid token. An unauthenticated request gets 401 with RFC 9728 metadata. In P8.1.0 the function runs only locally, behind an unauthenticated-mode guard, and is never deployed.                                                      | `coachAuth.test.ts` "(g) answers 401 with the RFC 9728 challenge …", "needs a token for the public tools too …" | Done (`dd620dc`): 401 on every request without a token; local stack; production pending owner approval (P8.1.5) |
| A7  | A first-party session token presented to the MCP function                                                                            | E      | The function requires `client_id` in `MCP_ALLOWED_CLIENT_IDS`; a session has none                                                                                                                                                                                                 | `coachAuth.test.ts` "(h) refuses … with 401" (first-party session token) | Done (`dd620dc`): local stack; production pending owner approval (P8.1.5) |
| A8  | A token from a non-allowlisted client or user, a wrong issuer, or an expired token                                                   | S, E   | JWKS signature check with asymmetric keys; `iss`, `exp`, `role`; client and user allowlists held as deployment secrets                                                                                                                                                            | `coachAuth.test.ts` (h): wrong issuer, expired, tampered, client and user allowlists; unit tests in `mcpTools.test.ts` | Done (`dd620dc`): local stack; production pending owner approval (P8.1.5) |
| A9  | A token forwarded to a resource it was not issued for                                                                                | I, E   | The token is used only against the same project that issued it. Curriculum fetches to `ACADEMY_SITE_URL` carry no token. No other outbound request exists. Audience binding is attempted with a Custom Access Token Hook; if it is not possible, the deviation goes to the owner. | `coachAuth.test.ts` "needs a token … never sends it to the site"; audience via the hook: "carries client_id and the resource audience", (h) "default audience" | Done (`dd620dc`): audience binding through the hook works locally; using the token against the project's Data API (`be2f267`) is owner decision 2; local stack; production pending owner approval (P8.1.5) |
| A10 | Unrestricted SQL or raw snapshot access through a tool                                                                               | I, T   | No tool runs SQL text or reads `progress`. Tools read only `coach_context` and `coach_status()`.                                                                                                                                                                                  | `learner.ts` calls only `get_coach_context` and `coach_status` (unit test asserts the URLs); `coachTools.test.ts` sweep leaves progress, backups, operations and the projection unchanged; A1 tests | Done (`be2f267`): local stack; production pending owner approval (P8.1.5) |

### Tokens and grants

| #   | Threat                                          | STRIDE | Mitigation                                                                                                                                                                                          | Test that proves it                                                                | Status                   |
| --- | ----------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ------------------------ |
| T1  | A stolen OAuth access token                     | I      | What it can reach is limited by A1 to A3 to the learner's own projection and `coach_status()`. Lifetime is 3600 s. Switching sharing off on any device deletes the projection and switches sharing off for the account in one transaction (`20261213000000_coach_sharing.sql`); the database then refuses every later push (`sharing_off`), from any device, tab or retried request, until the learner switches it on again. Turning cloud sync off or signing out does not delete the projection.        | A1 to A3 tests; `coachTools.test.ts` "after A turns sharing off … coach_status returns nothing"; `coachShare.test.tsx` delete on turning off and `sharing_off` handling; pgTAP `coach_sharing.test.sql`; `coachTools.test.ts` "a push after sharing off is refused, from this device or another" | Done: database `dd620dc`, account-level sharing off `be2f267`; local stack; production pending owner approval (P8.1.5) |
| T2  | A revoked grant keeps working                   | I      | `revokeGrant` deletes refresh tokens. Access tokens stay valid until `exp`, at most 3600 s; this is documented, not hidden. Switching sharing off removes the data immediately.                     | `coachAuth.test.ts` "(i) refuses refresh after revokeGrant; the access token lasts until exp" | Done (`dd620dc`): refresh refused; the access token stays valid until `exp` (documented; owner decision 4); local stack; production pending owner approval (P8.1.5) |
| T3  | A malicious connector or an impersonated client | S      | DCR off. One pre-registered client with the exact redirect `https://claude.ai/api/mcp/auth_callback`. The client allowlist in the function. The consent page names the client and what it receives. | `coachAuth.test.ts` "dynamic client registration is off, and an unknown client cannot start a flow"; consent e2e `tests/e2e/consent.spec.ts` | Done (`dd620dc`): local stack; production pending owner approval (P8.1.5) |

### Model context and content

| #   | Threat                                                               | STRIDE | Mitigation                                                                                                                                                                                                                                                          | Test that proves it                                                                                        | Status                                                         |
| --- | -------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| M1  | Prompt injection through learner text (background, specialization)   | T      | Opt-in only. Kept in `untrusted` with a fixed warning; in Markdown inside a fence longer than any backtick run. Background is at most 1,000 characters. The tools cannot write, so an injected instruction has nothing to change.                                   | `tests/unit/coachContext.test.ts`; `mcpPrivateTools.test.ts` and `coachTools.test.ts`: background only in `get_learner_context`, labelled `UNTRUSTED LEARNER-AUTHORED TEXT`, `trusted: false`; absent from the push unless opted in (`coachShare.test.tsx`) | Done: export `257d18a`, tools `be2f267`; P8.1.4 quality pack scenario 10 (`tests/unit/coachQuality.test.ts`) |
| M2  | Prompt injection through curriculum text                             | T      | Content is authored in this repository and reviewed. Tool output is structured JSON. The tools are read-only.                                                                                                                                                       | None beyond content review; residual                                                                       | Partial; accepted residual |
| M3  | Prompt injection through tool output in general                      | T      | No tool can mutate anything (A2), so a manipulated model can at most give bad advice. `get_coaching_guide` and `COACHING_PROTOCOL.md` tell the model to treat tool output as data.                                                                                  | A2 tests; `coachTools.test.ts` mutation sweep; guide v2 tells the model to treat output as data | Done: public tools `36e7b9c`, private tools `be2f267`, protocol `a6e5c60`; whether Claude follows it is acceptance step I (owner) |
| M4  | Spoiler leakage: the coach gives answers before the learner attempts | I      | Explicit per-kind `SPOILER_FIELDS`; spoiler sections returned as stubs unless one is requested by id; no item tags or diagnostic concepts in the catalogue; neutral choice labels. This is educational protection, not secrecy: the content is public.              | Planted-marker tests in `tests/unit/coachCatalogue.test.ts` (45,116 values, zero leaks); MCP tests planned | Done: catalogue and sections `8ca8305`; tools `36e7b9c` (`tests/unit/mcpTools.test.ts` spoiler stubs); whether Claude follows it is acceptance step H (owner) |
| M5  | A stale context misleads the learner                                 | I      | Freshness metadata on every private response: snapshot and cloud revisions, `generatedAt`, `evaluatedAt`, curriculum versions, stale flags. Due reviews recomputed from `dueAt`. A past day's plan is flagged. The export already carries `isStale` and timestamps. | `mcpPrivateTools.test.ts`: fresh, behind cloud, past plan day, old `generatedAt`; `coachTools.test.ts`: stale after a newer sync without a new projection | Done: export `257d18a`; tools `be2f267`; P8.1.4 quality pack scenario 7 |
| M6  | The AI fabricates progress, or claims to have recorded it            | T, R   | There is no write tool and no import path for coach output (the import rejects `sba-coach-context`). With no projection, tools return an explicit status and invent no profile. Only learner attempts change state.                                                 | `persistence.test.ts`; `mcpPrivateTools.test.ts` and `coachTools.test.ts`: `sharing-off` and `no-context` invent nothing; no write tool | Done: import `257d18a`; tools `be2f267`; P8.1.4 quality pack scenario 8; acceptance step J (owner) |
| M7  | Excess data in the context                                           | I      | The builder never reads notes, stories, design or project text, leadership drafts, postmortems, answers, email or ids.                                                                                                                                              | Seeded-marker minimization test, every preset and detail (`257d18a`)                                       | Done (`257d18a`) |

### Function, infrastructure and browser

| #   | Threat                                                | STRIDE | Mitigation                                                                                                                                                                                                                                                                                                                                     | Test that proves it                                                                                                    | Status                                             |
| --- | ----------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| F1  | SSRF through a URL supplied by the client             | I, E   | No tool argument is a URL. Files are fetched only from `ACADEMY_SITE_URL` (a deployment setting), with paths built from validated ids (`ID_PATTERN`, `REF_PATTERN`) by `sectionsPath`.                                                                                                                                                         | Protocol tests: URL-like or traversal ids rejected; fetch target always the configured site                            | Done (`36e7b9c`) |
| F2  | Denial of service and cost                            | D      | Input and output size caps; search at most 25 results and 16 KB a page; sections at most 4,000 characters each and 16,000 per array; per-isolate token buckets per user and per client; catalogue cached per isolate. The project stays on the free plan and the owner does not upgrade, so excess use is an availability problem, not a bill. | Cap tests (`8ca8305`); `mcpPrivateTools.test.ts` output caps, oversized projection, rate limit; protocol cap tests | Done: caps `8ca8305`, function limits `36e7b9c` and `dd620dc`, private caps and the 60/min per-learner limit `be2f267`. Limits are per isolate (residual) |
| F3  | Logging of snapshots, projections or tokens           | I      | The function logs no payload, token or `Authorization` header; errors are logged as codes.                                                                                                                                                                                                                                                     | `tests/unit/mcpTools.test.ts`: every `console` call in the function files, `learner.ts` and `private.ts` included, logs a fixed `academy-mcp: <code>` string; no payload or token | Done (`dd620dc`, `be2f267`) |
| F4  | Private data cached in a CDN or proxy                 | I      | `Cache-Control: no-store` on every private response. Only public catalogue files are served from GitHub Pages; they hold no learner data.                                                                                                                                                                                                      | `coachTools.test.ts` asserts `Cache-Control: no-store`; protocol tests | Done (`be2f267`) |
| F5  | Code Lab exfiltration of tokens or coach context      | I      | The runner keeps `connect-src 'self'`; network and storage APIs are deleted in the worker; no token, snapshot or context is sent to the runner. The Academy page never calls the MCP endpoint, so no CSP change is needed and the CSP is not weakened.                                                                                         | Existing `tests/e2e/isolation.spec.ts` and `security.spec.ts`; a new probe that the runner cannot reach the MCP origin | Done: existing controls; the MCP probe added in P8.1.4 (`tests/e2e/isolation.spec.ts`, runner, worker and learner code), passed with and without a configured build; not yet committed |
| F6  | Supply-chain risk in the MCP SDK and its dependencies | T, E   | Versions pinned after reading the docs; lockfile; few dependencies; the function holds no service-role key, so a compromised dependency can act only with the caller's token, which A1 to A3 restrict.                                                                                                                                         | Dependency review at pin time; A1 to A3 tests                                                                          | Done for the pins and lockfile (`36e7b9c`, `dd620dc`); no independent dependency audit |
| F7  | The shared bundle drifts from the tested domain code  | T      | `_shared/catalogue.js` is generated from `src/domain/coach/mcpShared.ts`; a CI drift check fails on a difference.                                                                                                                                                                                                                              | Drift check                                                                                                            | Done (`36e7b9c`): `npm run mcp:shared -- --check` in `npm run check` and CI |

## Residual risks

These remain even if every planned control passes.

- **Access tokens outlive revocation** by up to 3600 s. Switching sharing off deletes the data at once, which limits the
  effect.
- **No RFC 8707 audience binding** unless the Custom Access Token Hook works. Without it, a token is bound only by the
  allowlisted `client_id`, and RLS limits a replay to the learner's own projection.
- **The OAuth server is beta.** Its behaviour may change. Facts are checked again at implementation time and before the
  production gate.
- **What Claude reads leaves the owner's control.** The AI provider stores and processes it under its own terms. The
  consent page and `PRIVACY.md` must say so.
- **Rate limiting is per isolate, not global.** Many isolates can multiply the allowance.
- **Prompt injection cannot be prevented, only contained.** A manipulated model can give bad advice; it cannot change
  data.
- **Spoiler protection is educational.** The content and its answers are public.
- **No end-to-end encryption, no protection against malicious same-origin script, no human security review,** as in the
  sync threat model.

## Blocker conditions

Private tools (Path 3) stop, and the blocker is reported to the owner, if any of the following holds on the local
stack. The manual export and the public curriculum tools stay available.

1. An OAuth token can read `progress` or `backups`, directly or through an RPC.
2. An OAuth token can insert, update or delete any row in any table, `coach_context` included, or can call any
   mutation RPC.
3. An OAuth token can call `delete_my_account` successfully.
4. An OAuth token can change the user through `/auth/v1/user`.
5. An OAuth token can read another user's projection.
6. The function cannot verify signature, issuer, expiry, role, client and user without a service-role key.
7. Refresh still works after `revokeGrant`.
8. The existing sync suites fail with ordinary sessions after the migration.
9. The owner rejects a documented deviation, such as the absence of audience binding or the use of the token against
   the project's Data API.

No production change is made in any case until the owner approves it after the P8.1.4 report.
