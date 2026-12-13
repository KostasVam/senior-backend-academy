# Part 8.1 report: External AI Coach and Academy MCP Server

Date: 2026-12-12.

**Baseline.** `v3.3.0` (`8244f6a`), plus Part 8.0 (`docs/PART8_0_REPORT.md`). The plan is `docs/PART8_PLAN.md`; the
gate is `docs/AUTHORIZATION_GATE.md`; the threat model is `docs/COACH_THREAT_MODEL.md`.

**Scope as directed.** P8.1.0 to P8.1.4. P8.1.5, the production change, needs the owner's approval and was not
started. **Nothing in Part 8.1 has been applied to the production Supabase project**: no migration, no Auth setting,
no OAuth client, no function, no secret. Every database, OAuth and connector test ran on a local Supabase stack. No
tag was created.

## Summary

- **Connector.** `academy-mcp`, a Supabase Edge Function serving MCP over stateless Streamable HTTP, with 11 read-only
  tools: 3 public curriculum tools and 8 private tools over the learner's own shared summary.
- **Authorization.** OAuth 2.1 from the project's own Supabase Auth (beta), a Custom Access Token Hook that sets the
  audience for allowlisted clients only, and database guards that give any third-party token nothing from the sync
  tables. Gate verdict: PASS on the local stack, with four owner decisions before production.
- **Sharing.** Opt-in per device, with consent. The Academy pushes the compact coach context after a sync; turning
  sharing off deletes it on the server and refuses later pushes.
- **Connection experience.** Honest statuses and setup steps on the Coach page, `docs/CLAUDE_COACH_SETUP.md` and
  `docs/COACHING_PROTOCOL.md`.
- **P8.1.4.** The full regression passed. The coaching-quality pack (10 scenarios) passed, and the rollback script was
  rehearsed. The production change set and the independent deployment guide are written. Performance is unchanged
  within noise.
- **Not done (when this report was written).** Production (P8.1.5) and Claude acceptance A to J were pending the
  owner, and no human has reviewed anything.

> **Update, 2026-12-13.** The owner applied the production change set (steps 1 to 8) and ran Claude acceptance:
> A, C, D, E, F, I and J pass, H passes with a corrected criterion, B and G are pending. The Part 8.1 closure fixes
> (concept-only search, re-query rules in the protocol, spoiler modes, the learner's grant management, the
> `client_secret_post` finding) are in [PART8_1_CLOSURE.md](PART8_1_CLOSURE.md); results in
> [CLAUDE_COACH_SETUP.md, section 9](CLAUDE_COACH_SETUP.md#9-production-acceptance-results). The sections below
> describe the state at P8.1.4 and are kept as written.

## Commits

| Commit    | Package                                                      | CI (check, cloud, projects, deploy)                                       |
| --------- | ------------------------------------------------------------ | ------------------------------------------------------------------------- |
| `36e7b9c` | P8.1.0 MCP foundation with public curriculum tools           | run 49003035493 green                                                     |
| `dd620dc` | P8.1.1 authorization gate                                    | run 49009617824 green                                                     |
| `be2f267` | P8.1.2 private coaching tools and connector sharing          | run 49017051978 green, deployed the site                                  |
| `a6e5c60` | P8.1.3 connection experience                                 | run 49019234308: check and cloud green; projects still running at writing |
| —         | P8.1.4 verification and deployment preparation (this report) | not committed                                                             |

The site deploy publishes the static Academy only. The connector exists only on the local stack.

## What was built

### P8.1.0 MCP foundation (`36e7b9c`)

- `supabase/functions/academy-mcp`: the official MCP SDK (`@modelcontextprotocol/server` 2.5.0, exact pins and a
  `deno.lock`).
- Three tools: `search_curriculum`, `get_resource` and `get_coaching_guide`.
- They read only the published catalogue from the configured `ACADEMY_SITE_URL`, through fixed paths with validated
  ids, without following redirects.
- Limits:
  - request bodies, documents and output are capped;
  - the cache is bounded at 32 MB;
  - `Cache-Control: no-store`;
  - logs carry fixed codes only.
- The catalogue logic is shared through a generated bundle, with a drift check (`npm run mcp:shared -- --check`).

### P8.1.1 Authorization gate (`dd620dc`)

- **Migration `20261212000000_coach_access.sql`:**
  - RESTRICTIVE first-party policies on `progress`, `backups` and `sync_ops`;
  - a first-party guard in every sync function, including `delete_my_account`;
  - `coach_context`, readable only by allowlisted clients for their own user;
  - `private.coach_access_token_hook`.
- **The function:**
  - every request needs a token, with RFC 9728 metadata and 401 otherwise;
  - tokens are verified with JWKS (ES256 or RS256), checking issuer, audience, expiry, role, `sub` and `client_id`;
  - client and user allowlists come from secrets;
  - first-party tokens are refused;
  - identity comes from `sub` only.
- **Consent page (`oauth/consent`):** its own strict CSP; it refuses to run in a frame; it names the client, what is
  shared, that the account record is readable, and that the AI provider processes the data.

### P8.1.2 Private tools and sharing (`be2f267`)

- Eight tools:
  - `get_learner_context`, `get_progress_summary`, `get_priority_gaps`, `get_due_reviews`;
  - `get_concept_evidence`, `get_daily_plan`, `get_recent_activity`, `get_project_progress`.
- They read only `rpc/get_coach_context` and `rpc/coach_status`, with the learner's own token, take no user id, and
  carry freshness metadata and stale flags. They report `sharing-off` or `no-context` instead of inventing a profile.
- Migration `20261213000000_coach_sharing.sql` keeps the sharing state on the server. Turning sharing off deletes the
  projection and refuses later pushes, from any device or lost request, until it is enabled again with fresh consent.

### P8.1.3 Connection experience (`a6e5c60`)

- **The Coach page's connection section:** the endpoint appears only when the build sets `VITE_MCP_URL` (https,
  checked at build time). The page never calls the endpoint and never claims "connected".
- **`docs/CLAUDE_COACH_SETUP.md`:** marked not yet verified end to end with Claude.
- **`docs/COACHING_PROTOCOL.md`:** consistent with the server's coaching guide, which a test checks.

### P8.1.4 Verification and deployment preparation (this package, not committed)

- **Tests:**
  - `tests/unit/coachQuality.test.ts`, the coaching-quality pack, with ten scenarios;
  - a test in `tests/e2e/isolation.spec.ts` showing that the Code Lab runner and its workers cannot reach the MCP
    connector origin.
- **Docs and scripts:**
  - `docs/PRODUCTION_CHANGE_SET_8_1.md`, the ordered production steps with checks and rollbacks;
  - `docs/INDEPENDENT_DEPLOYMENT.md`, for an owner's own fork and project;
  - `supabase/rollback/part8_1_coach_down.sql`, the rehearsed rollback.
- **Performance:** `docs/perf/part8-local.md` and the two JSON files.
- Status updates in `ROADMAP`, `BACKLOG`, `README`, `PRIVACY`, `SECURITY`, `COACH_THREAT_MODEL`, `MCP_SETUP` and
  `CLAUDE_COACH_SETUP`.

## Verification (P8.1.4, on `a6e5c60` plus this package's files)

| Check                                                                                   | Result                                                                                                                                                          |
| --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run check` on `a6e5c60`                                                            | Passed: 99 test files and 1,856 tests; validation 0 errors and 0 warnings; competency audit 0 errors; MCP bundle check clean; the build                         |
| `npm run check` with this package                                                       | Passed: 100 test files and 1,866 tests (the 10 new ones included)                                                                                               |
| `content:exercises`                                                                     | 18 SQL and 24 Python, 0 failures                                                                                                                                |
| `content:snippets -- --no-skip`                                                         | 83 passed, 0 failed, 0 skipped                                                                                                                                  |
| `content:report -- --check`                                                             | Up to date                                                                                                                                                      |
| `content:projects`                                                                      | 6 projects, 0 problems                                                                                                                                          |
| `audit:competencies -- --check`                                                         | 168 competencies, 2,027 mappings, 115 gaps, 0 errors                                                                                                            |
| `supabase test db` (local stack, scratch `--workdir`)                                   | 3 files, 206 tests, PASS                                                                                                                                        |
| `npm run test:cloud` (local stack, real OAuth tokens)                                   | 6 files, 59 passed, 1 skipped                                                                                                                                   |
| Configured e2e: `security`, `isolation`, `sync`, `consent`, `coach` (local stack build) | 36 passed, 1 skipped (the unconfigured-only coach test); `check:secrets` found no privileged credential in 3,131 files of `dist/` (4 configured values checked) |
| Full Playwright suite on an unconfigured build                                          | 101 passed, 10 skipped (configured-only tests), Chromium and Firefox                                                                                            |

- **The skipped cloud test** is the 503 check in `tests/cloud/mcp.test.ts`. It skips when an earlier file's
  `functions serve` still answers, and the 503 is unit-tested (backlog).
- **First configured e2e run:** five configured tests failed. The e2e helper runs `supabase status` in the checkout,
  and the script had not exported `SUPABASE_WORKDIR`. With it exported, all passed. No test was changed.
- **The MCP probe.** It runs in the runner document and in a blob worker, against the function URL and its
  protected-resource metadata URL, and against `VITE_MCP_URL` when that is set. Every MCP `initialize` request was
  blocked, with one `connect-src` violation per target and no external request. It ran in Chromium and Firefox, on the
  configured build.

### Rollback rehearsal (local stack)

Run as the change set orders it:

1. The token hook and the OAuth server were disabled in the scratch configuration, and the stack was restarted.
2. `part8_1_coach_down.sql` was applied (rc 0). Afterwards:
   - only `20261211000000` remained in the migration history;
   - no coach relation, coach function or RESTRICTIVE policy was left.
3. The `v3.3.0` pgTAP suite (`progress_sync.test.sql` at `v3.3.0`) passed: 58 tests.
4. The sync API tests passed: `rls`, `engine` and `recovery`, 14 tests, unchanged since `v3.3.0`.
5. The configuration was restored and the stack restarted. `supabase migration up` applied both migrations again.
   Then pgTAP passed 206 tests, and `test:cloud` passed 59, with 1 skipped.

Two findings, both recorded in the script header and in the change set:

- **With the hook still enabled, every sign-in failed** ("Error running hook URI"), and 13 of the 14 API tests failed.
  This confirms why the hook must be disabled before the rollback.
- **The script is not idempotent.** A second run stops at the first missing object, and its transaction changes
  nothing.

## MCP latency and response sizes (local stack, from `test:cloud`)

Bytes are the size of the tool response the test received. Times are single calls on a warm local `functions serve`,
one machine, and are not production figures.

| Tool                   | Case                 | Bytes  | ms  |
| ---------------------- | -------------------- | ------ | --- |
| `search_curriculum`    | cold cache           | 10,036 | 34  |
| `search_curriculum`    | warm, `q=leadership` | 10,036 | 9   |
| `search_curriculum`    | `limit=25`           | 23,156 | 10  |
| `get_resource`         | default              | 3,299  | 20  |
| `get_resource`         | one spoiler          | 4,965  | 9   |
| `get_coaching_guide`   |                      | 18,709 | 9   |
| `get_learner_context`  | learner A, warm      | 15,594 | 13  |
| `get_progress_summary` | learner A, warm      | 4,844  | 12  |
| `get_progress_summary` | stale                | 5,154  | 15  |
| `get_priority_gaps`    | learner A, warm      | 8,126  | 11  |
| `get_due_reviews`      | learner A, warm      | 3,924  | 10  |
| `get_concept_evidence` | learner A, warm      | 4,410  | 11  |
| `get_daily_plan`       | learner A, warm      | 3,392  | 10  |
| `get_recent_activity`  | learner A, warm      | 3,790  | 10  |
| `get_project_progress` | learner A, warm      | 2,746  | 10  |
| any private tool       | sharing off (all 8)  | 1,442  | 8–9 |

Every response is under the 32 KiB output cap (`OUTPUT_MAX_BYTES`). The largest are `search_curriculum` with
`limit=25` (23,156 bytes) and `get_coaching_guide` (18,709); `get_learner_context` stays under its own 64 KiB cap.

## Coaching-quality pack (`tests/unit/coachQuality.test.ts`)

Ten synthetic learners. Each one's context is built with the real builder (weekly preset, compact) and read through
all eight private tool handlers. **10 of 10 passed.**

**The scenarios:**

1. A new learner.
2. A reading-only learner.
3. Confident misconceptions.
4. Overdue reviews.
5. An interview in 10 days, contrasted with one in 3 days.
6. A 45-minute session.
7. A stale context.
8. Sharing off.
9. Self-reported projects only.
10. A prompt injection in the background text.

**Checked for every scenario:**

- every link resolves to a real route and id;
- missing evidence is never called weak;
- the plan fits the budget;
- freshness is explicit;
- learner text appears only where it is labelled untrusted.

**Findings that led me to adjust assertions** (the contract was not weakened):

- **A misconception's question can serve more than one concept.** The first weakness and the first repair activity
  are now checked against the set of concepts of the mistaken questions.
- **The plan's interview horizon can be one day more than the calendar count.** The tool says 10 days, the plan "About
  11 days". The plan counts from the start of the study day to 09:00 on the interview day, rounded up. This is a
  wording inconsistency the learner may see; backlog.
- **At 3 calendar days the plan says "About 4 days to the interview: essential and expected topics only"**, and does
  not yet include the rehearsal activity. The rehearsal threshold was not reached on this fixture.

**Limits.** These are deterministic checks of what the tools return. They are **not evidence of educational
effectiveness and not Claude acceptance**. The optional model-assisted review of three scenarios was **not run** in
this package.

## Performance

`docs/perf/part8-local.md`, measured on `v3.3.0` and on `a6e5c60`, 5 runs each, msedge 159:

- **Before the dashboard is usable:** 599 KiB of compressed JavaScript against 598, and 102 requests against 101.
- **Usable times:** cold-empty 571 ms against 580; slow-mobile 6,632 ms against 6,624. Both are within noise.
- **Not loaded at start-up:** the coach chunks and the catalogue.

## The four owner decisions (before any production change)

The full text is in `docs/PRODUCTION_CHANGE_SET_8_1.md` and `docs/AUTHORIZATION_GATE.md`:

1. **The audience hook in production,** and adding the Claude client to the allowlist.
2. **Token use against the Data API:** the function reads the summary with the learner's own token.
3. **The account record:** a connected client can read the learner's own Auth record (e-mail, GitHub metadata).
4. **Revocation lag:** an access token keeps working for up to one hour after revocation.

There is also a fifth input: the allowlists (client id and user ids).

## Limitations and deviations

- **Supabase's OAuth 2.1 server is in beta.**
- **Residual risks:** the revocation lag, the readable account record, and per-isolate rate limits.
- **`.temp` version pins.** `supabase link` had written the hosted project's service versions to `supabase/.temp/`,
  and `supabase start` from the main checkout failed with them. Every local run in Part 8 used a scratch `--workdir`
  copy without `.temp`; `.temp` was never read. Documented in `docs/INDEPENDENT_DEPLOYMENT.md`; backlog.
- **The CI cloud job** runs the configured `security`, `isolation` and `sync` specs only. The configured `consent` and
  `coach` tests ran locally (above).
- **Denied Prettier writes.** Prettier writes were denied on some files during the Part 8 packages, and Prettier was
  run on new files only. A read-only `prettier --check` reports 106 of the 174 text files changed since `v3.3.0` as not
  formatted. CI does not check formatting; backlog.
- **Intermittent tests:** see `docs/PART8_0_REPORT.md`. None failed in the P8.1.4 runs.
- **Catalogue size and cause-revealing incident ids:** see `docs/PART8_0_REPORT.md`.
- **Model reviews are not human reviews.** No human has reviewed Part 8.1.
- **Production cross-account isolation is untested:** public registration is disabled and was not enabled to test
  it; it is covered by the local tests.
- **OAuth token expiry and revocation:** an access token stays valid until it expires (up to an hour) after its grant
  is revoked; turning sharing off is what removes the data at once.

## Not done

- **P8.1.5, production:** steps 1 to 9 of `docs/PRODUCTION_CHANGE_SET_8_1.md`. None was run.
- **Claude acceptance A to J:** owner-operated, pending.
- **The production cloud sync acceptance checklist:** the owner verified sign-in and the first upload on 2026-12-12.
  The rest is pending.
- **The optional model-assisted review** of three quality scenarios.
- **Nothing is committed or tagged.**

## Proposed release: `v3.4.0` (not tagged)

**Proposed contents:**

- Part 8.0: the coach context, its export and curriculum discovery.
- Part 8.1: the connector code, migrations, consent page, sharing and connection section, verified locally.

**Release notes should say** that the connector is not deployed on the public site, and that sharing needs the
migrations in production.

**Before tagging:**

- the P8.1.4 commit with a green CI;
- the owner's decision whether to release before or after P8.1.5;
- no tag until the owner says so.

Until step 2 of the change set runs, the "Share with my AI connector" switch on the public site fails to store the
summary, because the production database lacks the tables. It must be hidden or explained in the release notes if
`v3.4.0` ships first.
