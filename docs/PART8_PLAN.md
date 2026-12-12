# Part 8 plan: Coach Context, Curriculum Discovery and the External AI Coach

Date: 2026-12-12.

**Baseline.** `v3.3.0`, released from the release commit `8244f6a`. The release, the new Part order and the production
cloud sync status were recorded in `e18504d`.

**Companion documents.** The architecture is in `docs/COACH_ARCHITECTURE.md` and the threat model in
`docs/COACH_THREAT_MODEL.md`. The context format is in `docs/COACH_CONTEXT_CONTRACT.md` and the catalogue format in
`docs/CURRICULUM_CATALOGUE.md`.

**Status words used here.**

- **Done:** committed, with the commit given.
- **In progress:** being built now, not committed.
- **Planned:** not started.
- **Requires owner approval:** will not start until the owner approves it explicitly.

Nothing in this document is done unless it names a commit.

## Goal

The Academy has a large curriculum but gives little personal guidance. The goal is that the owner can ask Claude, from
the owner's own Claude Project, a question such as "I have 45 minutes, what should I study?", and get one concrete
next step with a valid link. To answer, Claude reads a sanitized summary of the owner's synchronized progress and
searches the real curriculum through a read-only MCP connector.

The owner uploads no export, loads no content directory into the Project, and needs no API billing. The manual export
stays available as a fallback that needs no cloud and no connector.

## Owner constraints

These apply to every package of Part 8.0 and Part 8.1.

**Cost and hosting**

- The Academy pays for no model inference. There are no API keys, no hosted embeddings or vector search, no autonomous
  agent, no paid infrastructure and no plan upgrades.
- The learner brings their own AI client and pays for it, or not, under their own plan.

**Authorization**

- An MCP tool being described as read-only is not an authorization boundary. The boundary is the database and the
  function's own checks.
- Third-party tokens must not inherit learner-session privileges.
- There is no unrestricted SQL and no raw snapshot access.
- A token is never forwarded to a resource it was not issued for.
- Audience validation is not weakened.
- Dynamic client registration (DCR) stays off unless the owner approves it.
- A user id supplied by the AI client is never accepted as identity.
- If secure, resource-specific authorization cannot be established, private tools stop at that boundary and the blocker
  is reported.

**What the AI may do**

- Part 8.1 is strictly read-only. The AI never modifies mastery, attempts, evidence, completion, retention or
  assessments, and never deletes anything.

**Data handling**

- Data is minimized. Learner-authored text is treated as untrusted, including the opt-in background field.
- The coach export is not a progress import.
- The Code Lab runner never gains access to MCP, tokens or coach context. The CSP is not weakened.
- Snapshots and tokens are never logged. Private data is never cached in a CDN.

**Claims and production**

- No client compatibility is claimed until it has been tested.
- Claude acceptance tests A to J are run by the owner. Only results the owner reports are recorded.
- Production changes need the owner's approval after local verification. This covers migrations, OAuth settings,
  policies and the MCP deployment.

## Order of the Parts

As recorded in `docs/ROADMAP.md` (`e18504d`):

1. Part 8.0, Coach Context and Curriculum Discovery: authorised.
2. Part 8.1, External AI Coach and Academy MCP Server: authorised, up to P8.1.4.
3. Part 8.2, Guided Learning Experience: planned, not authorised.
4. Part 8.3, AI-assisted Study Plans: planned, not authorised.
5. Part 7A, Advanced System Designs: postponed.
6. Part 7C, Staff Engineering Lab: postponed.

## Summary of status

| Package | Content                                                   | Status                                                                          |
| ------- | --------------------------------------------------------- | ------------------------------------------------------------------------------- |
| P8.0.0  | Release v3.3.0, baseline, production reconciliation, docs | Release done (`8244f6a`, `e18504d`). These three design documents: in progress. |
| P8.0.1  | Coach Context Builder                                     | Done (`257d18a`)                                                                |
| P8.0.2  | Coach Context Export (`/coach`)                           | Done (`257d18a`)                                                                |
| P8.0.3  | Curriculum discovery (catalogue, search, sections)        | Done (`8ca8305`)                                                                |
| P8.1.0  | MCP foundation, public curriculum tools only              | In progress. Local only, with an unauthenticated-mode guard. Never deployed.    |
| P8.1.1  | Authorization gate                                        | Planned. Mandatory before any private tool.                                     |
| P8.1.2  | Private coaching tools                                    | Planned. Starts only if P8.1.1 passes.                                          |
| P8.1.3  | Connection experience                                     | Planned                                                                         |
| P8.1.4  | Local verification and production preparation             | Planned. Ends with a change set for the owner; work stops there.                |
| P8.1.5  | Production changes and Claude acceptance                  | Requires explicit owner approval after the P8.1.4 report.                       |

## Packages

### P8.0.0 Release v3.3.0, baseline and architecture

**Done**

- Version 3.3.0 in `package.json`, `package-lock.json` and Settings, as a dedicated release commit (`8244f6a`).
- ROADMAP updated to the new order, the Part 7B report's release section added with every limitation kept, and
  `CLOUD_SYNC_SETUP.md` corrected: the CLI 3.x production push needs `db push --remote` (`e18504d`).
- The owner's first production sign-in and upload, checked by the owner and recorded in `CLOUD_SYNC_SETUP.md`
  (`e18504d`).

**In progress**

- This plan, `docs/COACH_ARCHITECTURE.md` and `docs/COACH_THREAT_MODEL.md`. Written, not committed.

**Still pending, owner-operated**

- The rest of the production acceptance checklist in `CLOUD_SYNC_SETUP.md`: sync across devices, local-profile
  reconciliation, isolation from another account, and the Code Lab with sync on. Until it passes, production sync is
  not described as operational.

### P8.0.1 Coach Context Builder: done (`257d18a`)

- `src/domain/coach/context.ts`, `schema.ts`, `presets.ts`, `markdown.ts`.
- A pure function of the snapshot, the content, `now` and the options. It calls `derive`, `conceptState`,
  `conceptActions`, `foundationsOverview`, `conceptAnalytics`, `learningEvaluation` and `planForDay`, and recomputes
  nothing.
- The output is the versioned `sba-coach-context`, schema version 1, strict Zod at every level.
- Authoritative records, derived state, preferences and suggestions are kept apart. Learner-authored text is opt-in and
  sits in a separate `untrusted` section with a warning.

**Acceptance, as met in the commit**

- Agreement tests: the builder's concept states and plan equal what the engine returns for the same input and `now`.
- Minimization test: unique markers are seeded into notes, stories, design and project text, leadership drafts,
  postmortems and the background, and none appears in any preset or detail.
- Byte budgets: compact at most 16,000 bytes of JSON, detailed at most 64,000. Token counts are estimates.
- `DATA_VERSION` stays 5. `settings.coach` is an optional key.

### P8.0.2 Coach Context Export: done (`257d18a`)

- The lazily loaded AI Coach page, `src/features/coach/CoachPage.tsx`, at `/coach`.
- Presets, preview, privacy text, opt-in extras, JSON download and copy as Markdown.
- A preferred-client choice that is stored on the device and sends nothing.

**Acceptance, as met in the commit**

- Integration test (`tests/integration/coachPage.test.tsx`): the page renders and previews, and `fetch` is never
  called.
- Unit test (`tests/unit/persistence.test.ts`): the full-backup import rejects a coach file with an error that says
  what it is.

### P8.0.3 Curriculum discovery: done (`8ca8305`)

- `src/domain/coach/catalogue/{build,search,sections,emit}.ts` and a client-only Vite plugin that emits `dist/coach/`.
- `sba-curriculum-catalogue`, schema version 1, 1,499 entries. `curriculumVersion` is a fingerprint over every item.
- Bounded keyword search (default 10, at most 25, 16 KB a page) and bounded sections with spoilers separated by an
  explicit per-kind `SPOILER_FIELDS` list.
- `coach/` is excluded from the service-worker precache and from the start-up chunk.

**Acceptance, as met in the commit**

- Every route resolves against the router table. Removed ids give `not-found`. A version mismatch is reported.
- Planted-marker tests find no spoiler value in public sections or the catalogue.
- Cursors are bound to the query and the curriculum version.

**Not yet recorded:** the `perf:startup` comparison with `v3.3.0`. It is part of the P8.1.4 regression.

### P8.1.0 MCP foundation, public curriculum tools only: in progress

**Scope**

- `supabase/functions/academy-mcp/`, with the shared domain code bundled from `src/domain/coach/mcpShared.ts` into
  `supabase/functions/_shared/catalogue.js` by `npm run mcp:shared`.
- The local Edge runtime enabled in `supabase/config.jsonc`.
- Tools: `search_curriculum`, `get_resource` (spoiler sections only with an explicit request) and
  `get_coaching_guide`. All are annotated read-only and bounded.
- Catalogue and section files are fetched only from the configured `ACADEMY_SITE_URL`.
- No private data and no database access.
- Runs locally only. Without authorization it is protected by an unauthenticated-mode guard. It is never deployed in
  this package.

**Acceptance criteria**

- A vitest protocol suite, using the official MCP client against `supabase functions serve`, covers initialization,
  tool discovery, invalid input and caps.
- A drift check fails when `_shared` no longer matches `src/domain/coach/**`.
- Manual checks with the MCP Inspector.

### P8.1.1 Authorization gate: planned, mandatory

This package closes the core gap. The current migration (`20261211000000_progress_sync.sql`) grants `authenticated`
direct `select`, `insert`, `update` and `delete` on `progress`, and `select`, `insert` and `delete` on `backups` and
`sync_ops`. It grants EXECUTE on every RPC: `push_snapshot`, `pull_snapshot`, `list_backups`, `get_backup`,
`restore_backup`, `reset_progress`, `delete_cloud_data` and the SECURITY DEFINER `delete_my_account`. Nothing checks
`client_id`. A token from the Supabase OAuth 2.1 server has the role `authenticated` and `aud=authenticated`, so today it
would inherit every one of those privileges.

**Scope**

- A new migration, `supabase/migrations/2026121xxxxxxx_coach_access.sql`:
  - RESTRICTIVE policies requiring `auth.jwt()->>'client_id' IS NULL` on every command of `progress`, `backups` and
    `sync_ops`;
  - a `client_id IS NULL` guard at the start of every existing RPC, including `delete_my_account`;
  - the `coach_context` projection table: written only by first-party sessions through `push_coach_context`,
    readable (SELECT only) by allowlisted OAuth clients for their own `auth.uid()`, payload at most 256 KiB, deleted
    on sharing off, reset, `delete_cloud_data` and account deletion;
  - `coach_status()`, which returns only the current snapshot revision and time.
- The local `oauth_server` enabled with asymmetric signing keys and DCR off.
- The consent page as a second static entry, `dist/oauth/consent/index.html`.
- Function-side verification: signature through JWKS, `iss`, `exp`, `role`, `client_id` in `MCP_ALLOWED_CLIENT_IDS`,
  user in `MCP_ALLOWED_USER_IDS`. The allowlists are deployment secrets, not code.
- The audience experiment: a Custom Access Token Hook that adds the MCP resource URI to `aud` for OAuth-client tokens,
  required if PostgREST still works with it.

**Acceptance criteria**

Real-credential tests on the local stack, as pgTAP and `tests/cloud/coachAuth.test.ts`. The tests obtain a real OAuth
token through authorize, programmatic consent as a synthetic user and a PKCE token exchange. They prove that the token
cannot:

- read another user's data or choose an account;
- push, restore or reset;
- delete backups;
- delete the account;
- change settings or raw data;
- read `progress` or `backups` directly through PostgREST;
- call any mutation RPC;
- pass after `revokeGrant` (refresh refused; the access token lives until `exp`, documented);
- get through with a wrong issuer, an expired token, a client or user not on the allowlist, or a first-party session
  token presented to the MCP function.

Also:

- `/auth/v1/user` mutation with an OAuth token is tested. If it is allowed, that is a blocker and work stops.
- The existing sync tests (`test:cloud`, the 58 pgTAP tests, the sync e2e) stay green with ordinary sessions.

**Stop condition.** If any boundary above cannot be enforced, private tools stop here and the blocker is reported. The
manual export and the public curriculum tools stay.

### P8.1.2 Private coaching tools: planned, only after P8.1.1 passes

- Tools: `get_learner_context`, `get_progress_summary`, `get_priority_gaps` (confirmed weakness, missing evidence,
  misconception and retention kept apart), `get_due_reviews`, `get_concept_evidence`, `get_daily_plan` (from the stored
  plan, so there is no second planner), `get_recent_activity`, `get_project_progress` (labelled self-reported).
- All read only `coach_context` and `coach_status`. None writes.
- Every response carries freshness metadata (see `docs/COACH_ARCHITECTURE.md`).
- Academy side: the projection is uploaded after a successful sync while sharing is on, and deleted when sharing is
  switched off.

**Acceptance criteria**

- Tests for a stale projection, a missing one, sharing disabled, and isolation between two users.
- Tests that upload happens only with sharing on, and that switching it off deletes the row.
- With no projection, a tool returns an explicit status and invents no profile.

### P8.1.3 Connection experience: planned

- The Coach page gains:
  - status of cloud sync and of the connector configuration, shown as "configured" or "not verified", never as
    "connected";
  - the preferred-client choice (already present, `257d18a`);
  - the endpoint, shown only when `VITE_MCP_URL` is set. It is a public URL, not a secret;
  - copy buttons for the endpoint and the instructions;
  - steps to revoke access;
  - the export fallback.
- Docs: `COACHING_PROTOCOL.md` (compact, for the Project instructions) and `CLAUDE_COACH_SETUP.md`.

**Acceptance criteria**

- Integration tests: the endpoint is hidden without `VITE_MCP_URL`; no state claims a verified connection; selecting a
  client sends nothing.

### P8.1.4 Local verification and production preparation: planned

- **Full regression:** the established commands, plus `test:db` and `test:cloud`; the sync, isolation and security e2e
  with cloud on and off, including a probe that the Code Lab runner cannot reach the MCP origin; the contract,
  catalogue, MCP and authorization suites; `perf:startup` before and after; MCP latency and response sizes measured
  locally.
- **Coaching-quality pack:** ten synthetic scenarios as deterministic contract tests, plus a bounded model-assisted
  review. It is labelled as not evidence of educational effectiveness.
- **Docs:** `MCP_TOOLS.md`, `MCP_SETUP.md`, `INDEPENDENT_DEPLOYMENT.md`, `PART8_0_REPORT.md`, `PART8_1_REPORT.md`, and
  updates to PRIVACY, CLOUD_SYNC_SETUP, README, ROADMAP, BACKLOG, HOW_TO_USE and SECURITY. `PRIVACY.md` currently says
  data is "not sent to any AI service"; that sentence must become accurate and conditional on the learner's choice.
- **Production change set** for the owner (next section), with a rollback plan.
- Propose `v3.4.0` without tagging it. **Work stops here.**

### P8.1.5 Production and Claude acceptance: requires explicit owner approval

- Apply only the changes the owner approved.
- Verify that an unauthenticated request gets 401 with RFC 9728 protected-resource metadata.
- Guide the owner through acceptance steps A to J. The list is written in P8.1.4. Only the results the owner reports
  are recorded; none is assumed.

## Production authorization gate

No production change is made before the owner approves it, and the owner is asked only after the P8.1.4 local
verification report. Production database tests are never run.

The owner will be asked to approve, item by item:

| Item                                   | What changes                                                                                                         | Rollback                                                                   |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| The `coach_access` migration           | RESTRICTIVE `client_id` policies, RPC guards, `coach_context`, `push_coach_context`, `coach_status`                  | A reverse migration, written and tested locally in P8.1.4                  |
| OAuth 2.1 server                       | Enabled (beta), asymmetric signing keys, DCR off                                                                     | Disable the OAuth server; existing access tokens remain valid up to 3600 s |
| Client registration                    | One pre-registered client for Claude, exact redirect `https://claude.ai/api/mcp/auth_callback`                       | Delete the client; revoke grants                                           |
| Custom Access Token Hook, if used      | Adds the MCP resource URI to `aud` for OAuth-client tokens only                                                      | Remove the hook                                                            |
| The `academy-mcp` function and secrets | Deployment, `ACADEMY_SITE_URL`, `MCP_ALLOWED_CLIENT_IDS`, `MCP_ALLOWED_USER_IDS`                                     | Delete the function                                                        |
| The site variable `VITE_MCP_URL`       | Shows the endpoint on the Coach page                                                                                 | Remove the variable and redeploy                                           |
| Any documented deviation               | For example: audience binding not achievable, so tokens are bound by allowlisted `client_id` and RLS limits a replay | The owner may reject it. Private tools then stop; the manual export stays. |

The report will state, for each item, what was verified locally, what could not be verified locally, and what remains
a provider claim that was not tested.

## Out of scope

- Parts 8.2, 8.3, 7A and 7C.
- Any write tool, and any tool that changes mastery, attempts, evidence, completion, retention or assessments, or
  deletes anything.
- Model inference paid for by the Academy, hosted embeddings, vector search, an autonomous agent, paid infrastructure
  and plan upgrades.
- Dynamic client registration, unless the owner approves it.
- Claims of compatibility with any AI client other than the one the owner tests. ChatGPT and other clients are a
  stored preference only.
- Production changes before the owner's approval.
- Renaming incident ids that name their cause (a known residual of the catalogue).

## Discipline

- Commits are independently buildable.
- No co-author lines, no history rewrite, no secrets in commits or output.
- Reviews are by separate models. No human review is claimed.
- No production writes and no production database tests before approval.
