# Academy MCP server: local development (Part 8.1, P8.1.0 and P8.1.1)

The Academy MCP server lets an AI coach (Claude, or any MCP client) search the public curriculum, open
resources with spoilers kept apart, and read a coaching guide. It is a Supabase Edge Function (Deno) that
speaks MCP over Streamable HTTP, statelessly. The tools are described in [MCP_TOOLS.md](MCP_TOOLS.md).

This covers **local development only**. Nothing here is deployed or configured on a hosted project.

Since P8.1.1 every MCP request needs an OAuth 2.1 access token issued by the project's Supabase Auth to an
allowlisted client, for an allowlisted user (`auth.ts`). The checks, the tests that prove them and the gate
verdict are in [AUTHORIZATION_GATE.md](AUTHORIZATION_GATE.md). In short:

- No token or an invalid one: `401` with `WWW-Authenticate: Bearer resource_metadata="<function>/oauth-protected-resource"`.
  The RFC 9728 metadata at `<function>/oauth-protected-resource` (and `/.well-known/oauth-protected-resource`)
  is the only thing served without a token.
- The token is verified with `jose` (pinned 6.2.18) against the project's JWKS, ES256 or RS256 only, with exact
  `iss`, `aud` = `MCP_RESOURCE_URL`, `exp`, `role=authenticated`, a non-empty `client_id`. A first-party session
  (no `client_id`) is refused.
- `client_id` must be in `MCP_ALLOWED_CLIENT_IDS` and `sub` in `MCP_ALLOWED_USER_IDS`, else `403`.
- The user id comes only from the verified `sub`; no tool takes one.
- Without a complete configuration the function answers `503 authorization-not-configured` to everything. The
  P8.1.0 unauthenticated mode (`MCP_ALLOW_UNAUTHENTICATED`) is gone.

## How it fits together

| Path                                       | What it is                                                                              |
| ------------------------------------------ | --------------------------------------------------------------------------------------- |
| `supabase/functions/academy-mcp/index.ts`  | Deno entry: wires `createMcpHandler` and the Origin check into `app.ts`                 |
| `supabase/functions/academy-mcp/app.ts`    | The request pipeline, testable in Node: config, Origin, metadata, auth, limits, body    |
| `supabase/functions/academy-mcp/auth.ts`   | OAuth resource-server checks (P8.1.1): token, claims, allowlists, RFC 9728 metadata     |
| `supabase/functions/academy-mcp/tools.ts`  | The three tools as pure handlers, with their Zod schemas and the output cap             |
| `supabase/functions/academy-mcp/site.ts`   | Fetching and caching of the published `coach/` files from `ACADEMY_SITE_URL`            |
| `supabase/functions/academy-mcp/policy.ts` | The 503 response, rate limiters, `Cache-Control: no-store`, body cap                    |
| `supabase/functions/academy-mcp/guide.ts`  | The text `get_coaching_guide` returns                                                   |
| `supabase/functions/academy-mcp/deno.json` | Exact versions: `@modelcontextprotocol/server@2.5.0`, `zod@4.6.7`, `jose@6.2.18`        |
| `supabase/functions/academy-mcp/deno.lock` | Lockfile (v4) with integrity hashes of the npm packages, see "Lockfile" below           |
| `supabase/functions/_shared/catalogue.js`  | **Generated** by `npm run mcp:shared` from `src/domain/coach/mcpShared.ts`              |
| `supabase/config.jsonc`                    | `edge_runtime` enabled; `functions.academy-mcp.verify_jwt: false` (the function checks)  |

The function reuses the catalogue's own search and section code (`src/domain/coach/catalogue`,
[CURRICULUM_CATALOGUE.md](CURRICULUM_CATALOGUE.md)). `npm run mcp:shared` bundles that code with Vite's
library mode into `_shared/catalogue.js`, a single ES module whose only import is `zod`. The bundle holds code,
never content. At run time the function fetches `coach/version.json`, `coach/catalogue.json` and the section
files from `ACADEMY_SITE_URL`, which is the site the build publishes to GitHub Pages.

- Every URL is `ACADEMY_SITE_URL` plus a fixed path under `coach/`. A client never supplies a URL, and refs
  are checked against a pattern before they become a path. Redirects are refused.
- Each isolate caches the catalogue and section files, keyed by `curriculumVersion`. It re-reads `version.json`
  after 5 minutes, so a new site build is picked up within that time. The resource cache holds at most 200
  resources and 32 MB of section files, and evicts the least recently used first.
- Request bodies: at most 64 KB. The function reads every body through its own capped reader and answers 413
  as soon as the cap is passed. This applies whether or not a `Content-Length` is declared, so chunked bodies
  are covered too.
- Tool results: at most 32 KB, counting the whole result, which is the structured content plus its text copy
  (see [MCP_TOOLS.md](MCP_TOOLS.md)).
- Fetches: an 8 s timeout per fetch, 4 MB for the catalogue file and 1 MB per section file.
- Rate limits, per isolate (isolates do not share them):
  - 120 requests a minute per verified token subject and `client_id` (P8.1.1).
  - Before authorization, 600 a minute per first `X-Forwarded-For` address, which a client can spoof. It slows
    a flood of unauthenticated requests and does no more.
  - At most 10,000 buckets are kept. New addresses beyond that share one overflow bucket rather than evicting
    existing buckets, so a flood of invented addresses cannot reset everyone else's limit.
- Every response carries `Cache-Control: no-store`.
- Logging: the function logs only fixed codes and error names (`academy-mcp: handler-error TypeError`). It
  never logs error messages, because a JSON parse error quotes the body. It never logs request bodies or
  headers either. A unit test checks every `console` call in the function.
- A browser `Origin` must be a localhost origin (403 otherwise), which defends against DNS rebinding as the MCP
  specification requires. Non-browser clients send no `Origin` and are unaffected.

## Lockfile

`deno.lock` was generated with Deno 2.1.4, the version the local edge runtime reports. Deno 2.1.4 was installed
from the npm package `deno@2.1.4` into a scratch folder (it is not a dependency), and the lock was produced by
running `deno install --entrypoint index.ts` in the function folder. That command fetches only from the public
npm registry. To regenerate it after changing `deno.json`, do the same:

```sh
npx --yes deno@2.1.4 install --entrypoint index.ts   # in supabase/functions/academy-mcp
```

A lockfile from a newer Deno (version 5 format) may not be readable by the edge runtime, so keep to the
runtime's version.

## Prerequisites

- Docker (Docker Desktop on Windows and macOS).
- Node 24 and `npm ci`. The Supabase CLI is a dev dependency (`supabase` 3.6.0), so use `npx supabase`.
- No Deno install is needed: the CLI runs the function in its edge-runtime container (Deno 2).

## Run it

1. Regenerate the shared bundle after any change to `src/domain/coach/catalogue` or `mcpShared.ts`:

   ```sh
   npm run mcp:shared             # writes supabase/functions/_shared/catalogue.js (+ .d.ts)
   npm run mcp:shared -- --check  # fails when the committed bundle is stale (part of npm run check and CI)
   ```

2. Start the local stack. With `edge_runtime` enabled it already serves `academy-mcp`, but without the env file
   the function answers 503:

   ```sh
   npx supabase start
   ```

3. Write an env file **outside the repository** (for example in a temp folder) with these variables. None is a
   secret.

   | Variable                 | Value                                                                                                              |
   | ------------------------ | ------------------------------------------------------------------------------------------------------------------ |
   | `ACADEMY_SITE_URL`       | The site to read `coach/` from: `https://…`, or `http://` on `localhost`, `127.0.0.1` or `host.docker.internal`    |
   | `MCP_RESOURCE_URL`       | `http://127.0.0.1:54321/functions/v1/academy-mcp`: the URL clients use, required in the token's `aud`               |
   | `MCP_AUTH_ISSUER`        | `http://127.0.0.1:54321/auth/v1`                                                                                   |
   | `MCP_ALLOWED_CLIENT_IDS` | Comma-separated OAuth client ids (see "Local OAuth server" below)                                                  |
   | `MCP_ALLOWED_USER_IDS`   | Comma-separated user ids (UUIDs)                                                                                   |
   | `MCP_JWKS_URL`           | Optional. Defaults to `SUPABASE_URL` + `/auth/v1/.well-known/jwks.json` (inside the container, `http://kong:8000`) |

   To use the published site, set `ACADEMY_SITE_URL` to its GitHub Pages address. To use a local build, run
   `npm run build` and serve `dist/` with any static server on the host. Then set
   `ACADEMY_SITE_URL=http://host.docker.internal:<port>/`, because the function runs in a container.

4. Serve the function with the env file:

   ```sh
   npx supabase functions serve academy-mcp --env-file <path to your env file>
   ```

   The MCP endpoint is `http://127.0.0.1:54321/functions/v1/academy-mcp`. A quick check without a token, which
   must answer 401 with the challenge, and of the metadata:

   ```sh
   curl -si -X POST http://127.0.0.1:54321/functions/v1/academy-mcp -H 'content-type: application/json' -d '{}'
   curl -s http://127.0.0.1:54321/functions/v1/academy-mcp/oauth-protected-resource
   ```

   Stopping `functions serve` with Ctrl+C ends the serve. If the process is killed instead, the edge-runtime
   container can keep serving with the env file until `npx supabase stop`.

5. Stop the stack when done: `npx supabase stop`.

## Local OAuth server (P8.1.1)

> **Never run `supabase config push` against the production project.** It would enable the OAuth server, the
> custom access token hook and the localhost redirect URLs there. These settings are for the local stack only.

`supabase/config.jsonc` enables, for the local stack only:

- `auth.oauth_server`: `enabled: true`, `authorization_url_path: "/oauth/consent/"`,
  `allow_dynamic_registration: false`. The consent page is the static entry `oauth/consent/index.html`
  (`dist/oauth/consent/index.html`), at site URL + that path.
- `auth.signing_keys_path: "./signing_keys.json"`: asymmetric (ES256) token signing, so the function can verify
  tokens through JWKS. The file is **gitignored** and holds a private key. Generate it once per machine, before
  `supabase start`; the command writes the file and prints nothing secret:

  ```sh
  npx supabase gen signing-key --algorithm ES256
  ```

  CI generates a fresh one per run. The local stack signs every token, first-party sessions included, with it.
- `auth.hook.custom_access_token`: `private.coach_access_token_hook`, which sets `aud` to the client's resource URL
  for clients in `private.coach_allowed_clients`.
- `additional_redirect_urls` includes `http://localhost:4173/oauth/consent/**`, so the consent page can sign in with
  GitHub and come back to itself.

Register a client and allow it (local admin API with the local stack's demo secret key; the client secret is shown
once and is never committed):

```ts
const { data } = await admin.auth.admin.oauth.createClient({
  client_name: 'Claude',
  redirect_uris: ['https://claude.ai/api/mcp/auth_callback', 'http://localhost:4173/oauth-test-callback'],
  token_endpoint_auth_method: 'client_secret_basic', // confidential; PKCE is always required
})
```

For Claude in production use `client_secret_post`: the Claude web custom connector sent it in the owner's acceptance
(2026-12-13), and a `client_secret_basic` client was refused at the token exchange. The local suite tests both
(`tests/cloud/coachAuth.test.ts`, (j)).

```sql
-- As postgres (local: docker exec supabase_db_senior-backend-academy psql -U postgres)
insert into private.coach_allowed_clients (client_id, resource, note)
values ('<client id>', 'http://127.0.0.1:54321/functions/v1/academy-mcp', 'Claude (local)');
```

Then put the client id and your user id into the env file's allowlists. Endpoints of the local stack:
authorize `/auth/v1/oauth/authorize`, token `/auth/v1/oauth/token`, JWKS `/auth/v1/.well-known/jwks.json`,
metadata `/auth/v1/.well-known/oauth-authorization-server`. `tests/cloud/oauth.ts` runs the whole flow.

The consent page reuses the Academy session (`sba-auth` in localStorage). It shows the client name and scopes,
what is shared (the `coach_context` projection and the sync revision only) and what never is, and that the AI
provider processes and may retain what it reads. It uses `auth.oauth.getAuthorizationDetails`,
`approveAuthorization` and `denyAuthorization`, refuses to run in a frame, and has its own strict CSP
(`consentSecurityPolicy` in `build/csp.ts`); the app's and the runner's policies are unchanged.

## MCP Inspector (optional, manual)

```sh
npx @modelcontextprotocol/inspector
```

In the Inspector, choose the **Streamable HTTP** transport, enter
`http://127.0.0.1:54321/functions/v1/academy-mcp`, and supply an access token as a bearer header. The Inspector is
not a dependency of this repository; `npx` fetches it on demand.

## Tests

| Command                                                   | What it covers                                                                                                   |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `npm test` (`tests/unit/mcpTools.test.ts`)                | The handlers in Node over a fake site; the authorization checks with `jose` and a test key pair; rate limits      |
| `npm run test:cloud` (`tests/cloud/mcp.test.ts`)          | The real function over Streamable HTTP with the official client SDK and a real OAuth token                       |
| `npm run test:cloud` (`tests/cloud/coachAuth.test.ts`)    | The authorization gate with real OAuth tokens: database, Auth API and function (AUTHORIZATION_GATE.md)           |
| `npx supabase test db` (`coach_access.test.sql`)          | Every table command and RPC with OAuth-client claims, the hook, the cascades                                      |
| `npx playwright test tests/e2e/consent.spec.ts`           | The consent page: CSP, no framing, and with a local-stack build, Allow, Deny and the sign-in prompt              |

The cloud tests need the local stack, refuse any URL that is not local, and serve `tests/fixtures/coach-site` on
a port the system chooses (port 0). They register clients, get tokens, put the clients on the allowlist (psql in the db container) and run
`functions serve academy-mcp` with a temporary env file of their own (`tests/cloud/mcpServe.ts`), stopping it
afterwards. Set `SUPABASE_WORKDIR` when the stack runs from another `--workdir`. `npm test` and `npm run check`
never need Docker.

## Not implemented yet

- **Private learner tools:** built in P8.1.2 (`be2f267`), see [MCP_TOOLS.md](MCP_TOOLS.md). Reading with the
  learner's token against the Data API is pending the owner's approval (AUTHORIZATION_GATE.md, decision 2).
- **Production deployment (P8.1.5).** Do not deploy this function, enable the OAuth server, the hook or the
  signing keys, or set these variables on a hosted project without the owner's approval. The ordered steps, checks
  and rollbacks are in [PRODUCTION_CHANGE_SET_8_1.md](PRODUCTION_CHANGE_SET_8_1.md); for another owner's own
  deployment, see [INDEPENDENT_DEPLOYMENT.md](INDEPENDENT_DEPLOYMENT.md).
- **Global rate limits.** Limits are per isolate: per token subject and client, and per address before
  authorization.
