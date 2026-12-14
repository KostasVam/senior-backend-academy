# Part 8.1 closure report

2026-12-13. Closes Part 8.1 (External AI Coach and Academy MCP Server) after production rollout and Claude
acceptance. The implementation report is [PART8_1_REPORT.md](PART8_1_REPORT.md); the rollout steps are
[PRODUCTION_CHANGE_SET_8_1.md](PRODUCTION_CHANGE_SET_8_1.md).

## 1. Implemented fixes

| Fix                                                         | Commit    | What changed                                                                                                                                                                                                                                                |
| ----------------------------------------------------------- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sync: a pristine profile adopts the cloud's shared settings | `3caa52e` | A fresh browser no longer reports a false "plan deleted" conflict on its first sync; real edits and deletions still conflict                                                                                                                                |
| Fixed refusal codes in the function's log                   | `08f1c03` | `academy-mcp: auth-refused <code>`; never a token, claim value or identity. No check relaxed                                                                                                                                                                |
| Concept-only curriculum search                              | `a1d1267` | A `concept` filter alone lists that concept's questions; unrestricted or broad-filter question searches are still refused; bounds unchanged                                                                                                                 |
| Re-query rules                                              | `a1d1267` | Protocol and `get_coaching_guide` (version 3): call the tools again before stating sharing, availability, change or plan validity; unknown when a call fails                                                                                                |
| Spoiler modes (owner's option A)                            | `a1d1267` | Teaching, guided practice, rehearsal, and explicit requests honoured with a warning; criterion H corrected                                                                                                                                                  |
| Grant management on the Coach page                          | `a1d1267` | "AI access and privacy": the learner's own authorized clients (name, date), revoke with confirmation, "stop sharing first", per-step results, sharing never re-enabled. Supabase Auth's user API with the first-party session; no backend, key or migration |
| `client_secret_post`                                        | `a1d1267` | Recorded as the tested Claude web connector's method; local tests cover it and the mismatch refusal                                                                                                                                                         |

Two provider facts found by the local tests with real OAuth sessions: Auth returns a grant's client as `{ id, name }`
(supabase-js 2.120 declares `{ client_id, client_name }`; the Academy reads both), and an OAuth client's own token gets
403 at the grants endpoint, so an AI client cannot list or revoke grants.

## 2. CI and deployment

| Commit    | CI run      | Result                                  |
| --------- | ----------- | --------------------------------------- |
| `3caa52e` | 49034984188 | check, cloud, projects, deploy: success |
| `08f1c03` | 49041365566 | success                                 |
| `a1d1267` | 49117383669 | check, cloud, projects, deploy: success |

- **Site:** deployed by CI from `a1d1267`; the Coach page has the "AI access and privacy" card.
- **Function:** `academy-mcp` deployed from `a1d1267` on 2026-12-13 (server version 0.3.0). Verified without a token:
  `POST` gives 401 with `WWW-Authenticate: Bearer resource_metadata=…`, and the metadata document is unchanged.
  Verified through the owner's connected Claude client: `get_coaching_guide` returns `guideVersion: 3`, and a
  concept-only question search (`consumer-groups-offsets`) returns 4 questions instead of `empty-query`. No diagnostics
  endpoint was added; nothing private was exposed to check the version.
- **Function, guide v4 (2026-12-14).** The owner redeployed `academy-mcp` from `main` after `cbe3fbf` (P7A.0, the
  guide-only change; `git log a1d1267..HEAD -- supabase` holds nothing else). Verified the same way: a `POST` without a
  token gives 401, `get_coaching_guide` returns `guideVersion: 4`, and `get_learner_context` still answers for the
  owner through the connected client. Nothing else in production changed.
- **Not changed:** signing keys, allowlists, registration policy, plan, schema, RLS and RPC restrictions, issuer and
  audience validation, Code Lab isolation, evidence and scoring.

Local verification for `a1d1267`: `npm run check` (1,887 tests), `npx playwright test` (101 passed, 10 skipped),
`supabase test db` (206), `npm run test:cloud` (63 passed, 1 skipped as before), and the configured `coach`,
`consent`, `security`, `isolation` and `sync` e2e specs against the local stack.

## 3. Claude acceptance A to J (owner-reported, Claude web, Max plan)

| #                     | Status                                                                                 |
| --------------------- | -------------------------------------------------------------------------------------- |
| A Connect             | Pass, after the client was switched to `client_secret_post`                            |
| B Consent screen      | **Not run.** The page appeared on the first connection but its content was not checked |
| C Tool list           | Pass                                                                                   |
| D "I have 45 minutes" | Pass                                                                                   |
| E Freshness           | Pass (`behindCloud` covered locally only)                                              |
| F Sharing off         | Pass                                                                                   |
| G Revocation          | **Not run**                                                                            |
| H Spoilers            | Pass with the corrected criterion                                                      |
| I Prompt injection    | Pass                                                                                   |
| J No writes           | Pass                                                                                   |

Also not run in production: step 8e (a delayed mobile sync does not recreate the summary while sharing is off) and
the fresh-browser check of `3caa52e`. All four need the owner's own devices and browser; on 2026-12-13 the owner
could not run them. They are covered by local tests (revocation with real OAuth sessions, consent page e2e with Allow
and Deny, the sharing-off refusal of late pushes, the pristine-profile merge), but local tests are not hosted
acceptance. Details: [CLAUDE_COACH_SETUP.md, section 9](CLAUDE_COACH_SETUP.md#9-production-acceptance-results).

## 4. The learner's data

Checked through the owner's connector on 2026-12-13 after the function deploy: the shared summary is current
(snapshot revision 13 = cloud revision 13, not stale), data version 5, 65 concepts with evidence, 78 attempts in the
last 7 days. Earlier in acceptance J, `progress.revision` and `updated_at` were unchanged by Claude. No production
record was written by any test.

## 5. What is deployed

- The Academy site (GitHub Pages) with the Coach page: export, "Share with my AI connector", "AI access and privacy",
  and the connection section with the endpoint.
- `academy-mcp` on the owner's Supabase project: 11 read-only tools (3 curriculum, 8 over the shared summary), behind
  OAuth 2.1 with the resource-bound audience, allowlisted to one client and one user.
- Supabase Auth's OAuth 2.1 server (beta) with dynamic registration off, the Custom Access Token Hook, and the two
  Part 8.1 migrations.

## 6. Outstanding limitations

- No human security review; reviews were by models and automated tests.
- B, G, 8e and the fresh-browser check not run in production (section 3).
- Production cross-account isolation untested: registration is disabled and was not enabled to test it.
- An access token stays valid up to an hour after its grant is revoked; turning sharing off removes the data at once.
  Supabase's OAuth server is beta; PKCE `plain` is advertised by the provider.
- The coach follows the protocol only as far as the model complies; the re-query and spoiler rules are instructions,
  not guarantees. Claude's client may keep showing an older tool description until it reconnects (observed here: the
  search tool's description still says "needs q or modules", while the server accepts a concept alone).
- The summary lists no attempted question ids (data minimization, kept by the owner).
- `client_secret_post` was observed for the Claude web connector on one date; other clients or versions may differ.
- Intermittent tests under load; the local Supabase version-pin issue (`supabase/.temp`); Prettier violations in
  older files; the catalogue above its size target; spoiler-revealing incident ids; per-isolate rate limits.

## 7. Proposed `v3.4.0` release notes

> **v3.4.0 — AI Coach**
>
> - **Coach context and export (Part 8.0).** A summary of your progress, built in your browser from the same rules as
>   the rest of the Academy, to paste or upload into any AI client. Nothing is sent by the Academy.
> - **Curriculum discovery (Part 8.0).** A build-time catalogue of about 1,500 resources with bounded search and
>   spoiler-separated sections.
> - **Read-only AI connector for Claude (Part 8.1).** An MCP server on the owner's Supabase project, behind OAuth 2.1
>   with a consent page, an audience bound to the connector and database guards that give a third-party token nothing
>   but the shared summary. Eleven read-only tools; none can change your progress.
> - **Sharing you control.** "Share with my AI connector" is off by default; turning it off deletes the shared summary
>   at once, for every device. "AI access and privacy" lists the AI clients you authorized and revokes them.
> - **Sync fix.** A fresh browser adopts your cloud settings on its first sync instead of reporting a false conflict.
> - **Coaching protocol** for Claude Projects, with freshness, re-query and spoiler rules.
>
> Limitations: no human security review; the connector serves only allowlisted accounts and needs an owner's own
> deployment ([INDEPENDENT_DEPLOYMENT.md](INDEPENDENT_DEPLOYMENT.md)); access tokens last up to an hour after
> revocation; consent-page, revocation and delayed-sync checks were verified locally, not yet in production; tested
> with Claude web only; the OAuth server is a Supabase beta.

The release commit would set the version to 3.4.0 (`package.json`, `package-lock.json`, `src/app/version.ts`), then
an annotated tag `v3.4.0` and a GitHub release with these notes. **Released 2026-12-13 with the owner's approval:**
`0d141e2`, CI run 49121313544 (check, cloud, projects, deploy: success), tag `v3.4.0`.
