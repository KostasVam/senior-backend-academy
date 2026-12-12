# AI coach architecture (Part 8.0 and Part 8.1)

Date: 2026-12-12.

This document describes how an external AI coach gets a learner's progress and the curriculum. The plan and package
statuses are in `docs/PART8_PLAN.md`. The threats are in `docs/COACH_THREAT_MODEL.md`.

Each component below is marked **done** (with its commit), **in progress** or **planned**. A planned component does
not exist yet, and nothing here claims that it works.

## Principles

1. **Bring your own AI.** The Academy runs no model and pays for no inference. The learner uses their own AI client
   under their own plan. The Academy supplies data and tools, not answers.
2. **One derivation.** Every state, plan and link comes from the engine the Academy pages already use
   (`docs/COACH_CONTEXT_CONTRACT.md`). Nothing re-derives learning state on a server.
3. **Least privilege at the database.** A third-party token is restricted by the database itself, not by what an MCP
   tool promises to do. A tool annotated read-only is not an authorization boundary.
4. **Minimized and labelled.** The coach sees a bounded summary, never the raw snapshot. Learner-authored text is
   opt-in and marked untrusted.
5. **Read-only.** In Part 8.1 the AI changes nothing and deletes nothing.

## Components

| Component                                         | Where                                                           | Status                                                |
| ------------------------------------------------- | --------------------------------------------------------------- | ----------------------------------------------------- |
| Academy (static site, GitHub Pages)               | `src/`                                                          | Done (existing)                                       |
| Local store (IndexedDB, per profile)              | `src/domain/persistence/`                                       | Done (existing)                                       |
| Cloud sync (Supabase Auth, PostgREST, PostgreSQL) | `src/domain/sync/`, `supabase/migrations/20261211000000_…sql`   | Done (Part 6.1); production acceptance partly pending |
| Coach Context Builder                             | `src/domain/coach/context.ts`, `schema.ts`, `presets.ts`        | Done (`257d18a`)                                      |
| AI Coach page and manual export                   | `src/features/coach/CoachPage.tsx`, route `/coach`              | Done (`257d18a`)                                      |
| Curriculum catalogue, search and sections         | `src/domain/coach/catalogue/`, build output `dist/coach/`       | Done (`8ca8305`)                                      |
| Shared bundle for the Edge Function               | `src/domain/coach/mcpShared.ts` → `supabase/functions/_shared/` | In progress (P8.1.0)                                  |
| `academy-mcp` Edge Function, public tools         | `supabase/functions/academy-mcp/`                               | In progress (P8.1.0); local only, never deployed      |
| `coach_access` migration, `coach_context` table   | `supabase/migrations/2026121xxxxxxx_coach_access.sql`           | Planned (P8.1.1)                                      |
| OAuth 2.1 server and consent page                 | Supabase Auth; `dist/oauth/consent/index.html`                  | Planned (P8.1.1)                                      |
| Function-side token verification and allowlists   | `academy-mcp`                                                   | Planned (P8.1.1)                                      |
| Private coaching tools                            | `academy-mcp`                                                   | Planned (P8.1.2), only if P8.1.1 passes               |
| Projection upload after sync                      | Academy sync path                                               | Planned (P8.1.2)                                      |
| Connection status, endpoint and setup docs        | Coach page, `COACHING_PROTOCOL.md`, `CLAUDE_COACH_SETUP.md`     | Planned (P8.1.3)                                      |
| Production deployment and Claude acceptance       | Owner's Supabase project                                        | Requires explicit owner approval (P8.1.5)             |

## Data flow

```text
 Learner's browser                                    Owner's Supabase project
 +---------------------------------------+            +-----------------------------------------+
 | Academy page (CSP: self + Supabase)   |            |  Auth (GitHub sign-in; OAuth 2.1 server |
 |                                       |   HTTPS    |        [planned, beta])                 |
 |  Local store (IndexedDB)              |----------->|                                         |
 |    |                                  |  sync      |  PostgREST + PostgreSQL                 |
 |    v                                  |  (done)    |    progress, backups, sync_ops          |
 |  Coach Context Builder (done)         |            |      first-party only [planned P8.1.1]  |
 |    |            |                     |            |    coach_context  (SELECT for allow-    |
 |    |            +--------------------------------->|      listed OAuth clients) [planned]    |
 |    |              push_coach_context  |            |    coach_status()           [planned]   |
 |    |              [planned P8.1.2]    |            |                  ^                      |
 |    v                                  |            |                  | user's OAuth token,  |
 |  Manual export: JSON / Markdown (done)|            |                  | same project only    |
 |    |                                  |            |  Edge Function academy-mcp              |
 |  Code Lab runner (connect-src 'self') |            |    public tools   [in progress, local]  |
 |    no MCP, no token, no context       |            |    private tools  [planned P8.1.2]      |
 +----|----------------------------------+            +------^-------------------|--------------+
      | learner downloads or copies                          | Streamable HTTP   | fetch catalogue
      v                                                      | + bearer token    | and sections from
 +-------------------------+                         +-------+---------+         | ACADEMY_SITE_URL
 | Any AI chat (manual)    |                         | Claude (custom  |         v  (no token)
 +-------------------------+                         | connector, from |  +------------------------+
                                                     | Anthropic cloud)|  | GitHub Pages: dist/    |
                                                     +-----------------+  |   coach/catalogue.json |
                                                                          |   coach/sections/...   |
                                                                          |   coach/spoilers/...   |
                                                                          +------------------------+
```

The Academy page never calls the MCP endpoint. Claude calls it from Anthropic's cloud. The page therefore needs no new
`connect-src` entry, and the Code Lab runner keeps `connect-src 'self'`.

## Path 1: manual export (done, `257d18a`)

1. The learner opens `/coach`, chooses a preset (daily, weekly, interview, curriculum) and a detail (compact, detailed),
   and optionally opts in to the specialization and background.
2. The builder runs in the browser on the local snapshot with an explicit `now`.
3. The learner previews the result and downloads JSON or copies Markdown.
4. The learner gives it to any AI client. The Academy sends nothing; a test checks that `fetch` is never called.

Properties:

- Works without cloud sync, without an account and without a connector.
- The format is `sba-coach-context`, not `sba-progress`. The full-backup import rejects it with an error that says what
  it is (`tests/unit/persistence.test.ts`). **The coach export is not a progress import**, and no path turns an AI
  answer back into progress.
- Compact output is at most 16,000 bytes of JSON; the contract lists measured sizes.

## Path 2: curriculum catalogue (built: `8ca8305`; served through MCP: in progress)

1. At build time a client-only Vite plugin writes `dist/coach/catalogue.json`, `version.json`, and one file per
   resource under `coach/sections/` and, where there are any, `coach/spoilers/`.
2. GitHub Pages serves them as public static files. They hold content only, no learner data.
3. In P8.1.0 the `academy-mcp` function fetches these files from `ACADEMY_SITE_URL`, a deployment setting, and never
   from a URL in a tool argument. It caches them per isolate, keyed by curriculum version.
4. `search_curriculum` and `get_resource` run the same pure functions the tests cover (`searchCatalogue`,
   `boundSections`), bundled from `src/domain/coach/mcpShared.ts`. A drift check is planned to fail when the bundle and
   the source differ.
5. Spoiler sections come back as stubs unless a single one is requested explicitly. Spoiler protection is educational,
   not secrecy: the content is public.

Search is deterministic keyword scoring ported from `src/app/search.ts`. There are no embeddings.

## Path 3: private tools (planned, P8.1.1 and P8.1.2)

1. **Projection write.** After a successful sync, and only while the learner has switched on coach sharing
   (`settings.coach.shareWithConnector`, default off), the Academy builds the context and calls `push_coach_context`.
   The call is first-party: it carries the learner's own session, which has no `client_id` claim. The row in
   `coach_context` holds `snapshot_revision`, `curriculum_version`, `schema_version`, `generated_at` and a payload of
   at most 256 KiB.
2. **Authorization.** The learner adds the connector in Claude. Claude, as a pre-registered OAuth client, sends the
   learner to the Supabase OAuth 2.1 server. The consent page on the Academy site reuses the learner's GitHub session
   and says what is shared, what is excluded, and that the AI provider keeps what it reads under its own terms. The
   learner approves; Claude receives an access token with `role=authenticated`, `aud=authenticated` and a `client_id`
   claim.
3. **Call.** Claude calls a tool over Streamable HTTP with the bearer token. The function:
   - verifies the signature through JWKS, and `iss`, `exp` and `role`;
   - requires `client_id` in `MCP_ALLOWED_CLIENT_IDS` and the user in `MCP_ALLOWED_USER_IDS`;
   - takes the user id only from the verified token, never from a tool argument;
   - reads `coach_context` and `coach_status()` through PostgREST of the same project with the same token, so RLS
     applies. It holds no service-role key.
4. **Database restriction.** RESTRICTIVE policies on `progress`, `backups` and `sync_ops` require `client_id IS NULL`,
   and every existing RPC starts with the same check. An OAuth token can therefore read only its own `coach_context`
   row and call only `coach_status()`. If Claude's token were sent straight to PostgREST, it would reach the same
   sanitized projection the tools return and nothing else.
5. **Deletion.** Switching sharing off, a reset, `delete_cloud_data` and account deletion delete the `coach_context`
   row.

If P8.1.1 cannot enforce every boundary in its acceptance list, Path 3 stops and the blocker is reported. Paths 1 and 2
stay.

## Freshness (planned for private tools)

Every private response is planned to carry:

- `snapshotRevision`, the revision the projection was built from, and the current cloud revision from `coach_status()`;
- `generatedAt` (when the projection was built) and `evaluatedAt` (the request time);
- `curriculumVersion` of the projection and of the catalogue the function holds;
- `stale` flags: projection behind the cloud revision, curriculum version mismatch, evidence older than 21 days, and a
  daily plan whose study day has passed.

Time-dependent parts are recomputed from stored timestamps relative to the request time. Due reviews come from `dueAt`.
A plan built for a previous study day is flagged, not presented as today's. With no projection, the tool returns an
explicit status (for example: sharing off, never synced, or no projection yet; the names are set in P8.1.2) and
invents no profile.

The manual export already carries `generatedAt`, `evaluatedAt`, `freshness.isStale` and the time-zone offset
(`257d18a`).

## Versioning

| Version             | Where                                   | Changes when                                                          |
| ------------------- | --------------------------------------- | --------------------------------------------------------------------- |
| `schemaVersion`     | `sba-coach-context`, currently 1        | A field is removed, renamed, retyped or made required                 |
| `schemaVersion`     | `sba-curriculum-catalogue`, currently 1 | The catalogue shape changes incompatibly                              |
| `curriculumVersion` | Catalogue, sections, coach context      | Any catalogued item or its review status changes                      |
| `DATA_VERSION`      | Snapshot, currently 5                   | Unchanged by Part 8; `settings.coach` is optional                     |
| Tool contract       | `MCP_TOOLS.md` (planned)                | Documented per tool in P8.1.4; a breaking change gets a new tool name |

A coach that saved a catalogue cursor or a curriculum version gets `version-mismatch` when the site has changed, not a
silently different answer.

## Preferred client (done, `257d18a`)

`settings.coach.preferredClient` is one of `claude`, `chatgpt`, `other` or `manual`. It is remembered on the device
only and is not a shared sync setting. Choosing one sends nothing, signs in to nothing and makes no network request. It
only changes which instructions the Coach page shows. Only Claude is planned as a connector target; the other values
are a preference, not a claim of compatibility.

## Alternatives considered and rejected

| Alternative                                                | Why it was rejected                                                                                                                                                                                                                                                                                                 |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A shared model API key, with the Academy calling the model | The Academy would pay for inference, which the owner excludes. A static site cannot keep a key secret, so it would need a server holding a secret. Every learner's data would pass through one account.                                                                                                             |
| An Edge Function using the service-role key                | The service role bypasses RLS. Isolation between users would then depend on the function's code alone, and one bug would allow a cross-user read or a write. The key would be a high-value secret in the function. The chosen design keeps RLS in force with the learner's own token.                               |
| Tools that read the raw snapshot                           | The snapshot holds notes, stories, design and project text and repository URLs, up to 5 MiB. Minimization would have to be re-implemented on the server, and the token would need read access to `progress`, which is exactly what P8.1.1 removes. The projection is minimized on the device by the tested builder. |
| Dynamic client registration                                | Any party could register a client and present a consent screen under a name of its choosing. With one known client, a pre-registered client with an exact redirect URI is enough. DCR stays off unless the owner approves it.                                                                                       |
| A vector database or hosted embeddings                     | Paid or hosted inference, which the owner excludes. Results would not be deterministic or easily testable. Keyword search over 1,499 entries with filters is enough for finding a next step.                                                                                                                        |
| A VPS or other self-managed server                         | Paid infrastructure, plus patching, TLS and monitoring by the owner. The Supabase project already exists, and Edge Functions run on its free tier (500,000 invocations, 2 s CPU per request).                                                                                                                       |
| Uploading the content into a Claude Project                | About 14 MB of content; it would go stale with every release and would not know the learner's progress. The catalogue and the projection replace it.                                                                                                                                                                |

## Open compatibility questions

None of these has been tested. No compatibility is claimed until it has been.

1. **Claude with "your own OAuth client" against the Supabase OAuth 2.1 server (beta).** Whether discovery through RFC
   9728 protected-resource metadata and the authorization server's metadata works end to end, with PKCE and the exact
   callback.
2. **Resource indicators.** Whether Claude sends an RFC 8707 `resource` parameter, and whether Supabase, which does not
   support it, ignores it or rejects the request.
3. **Audience binding.** Whether a Custom Access Token Hook can add the MCP resource URI to `aud` for OAuth-client
   tokens while PostgREST still accepts the token. If not, the deviation is documented for the owner's decision.
4. **Token use against PostgREST.** The function uses the learner's token against the same project's Data API, which is
   the audience the token was issued for. Whether the owner accepts this as not being token passthrough under the MCP
   authorization rules is a gate decision. The token is never sent to any other host, including `ACADEMY_SITE_URL`.
5. **The `client_id` claim.** Whether access tokens from the OAuth server always carry `client_id`, and first-party
   sessions never do, on the local stack and in production.
6. **`/auth/v1/user`.** Whether an OAuth-client token can change the user through the Auth API. If it can, that is a
   blocker.
7. **Refresh and revocation.** How Claude behaves when refresh is refused after `revokeGrant`, while the access token
   stays valid for up to 3600 s.
8. **Consent page.** Whether the consent flow works as a static second entry on GitHub Pages with the hash router and
   the existing PKCE session handling.
9. **Stateless Streamable HTTP.** Whether Claude works with a stateless server that keeps no session between requests.
10. **Client Instance Metadata Documents (CIMD).** Claude supports them; whether Supabase does is unknown. Not planned.
11. **Other clients.** ChatGPT and others are not tested and not claimed.
12. **Provider facts.** The Supabase OAuth server is in beta. The facts above were read from the providers' documents
    and are to be checked again at implementation time.
