# Academy MCP server: local development (Part 8.1, P8.1.0)

The Academy MCP server lets an AI coach (Claude, or any MCP client) search the public curriculum, open
resources with spoilers kept apart, and read a coaching guide. It is a Supabase Edge Function (Deno) that
speaks MCP over Streamable HTTP, statelessly. The tools are described in [MCP_TOOLS.md](MCP_TOOLS.md).

This package covers **local development only**. The function has no authentication yet. It refuses every
request with `503 authorization not configured` unless both of these hold:

- `MCP_ALLOW_UNAUTHENTICATED` is exactly `local`;
- the runtime is a local stack. That means the host of `SUPABASE_URL` is `kong`, `localhost`, `127.0.0.1` or
  `host.docker.internal`, and neither `SB_REGION` nor `DENO_DEPLOYMENT_ID` is set.

The Supabase docs list `SB_REGION`, `SB_EXECUTION_ID` and `DENO_DEPLOYMENT_ID` as set only in the hosted
environment. The local edge runtime (v1.81.0) sets `SB_EXECUTION_ID` as well, so that variable is not used as a
signal. A deployment without authentication therefore cannot serve, even if the variable were set by mistake. It has no private learner data and no learner tools.

## How it fits together

| Path                                       | What it is                                                                              |
| ------------------------------------------ | --------------------------------------------------------------------------------------- |
| `supabase/functions/academy-mcp/index.ts`  | Deno entry: wires `createMcpHandler` and the Origin check into `app.ts`                 |
| `supabase/functions/academy-mcp/app.ts`    | The request pipeline, testable in Node: guard first, Origin, rate limit, capped body    |
| `supabase/functions/academy-mcp/tools.ts`  | The three tools as pure handlers, with their Zod schemas and the output cap             |
| `supabase/functions/academy-mcp/site.ts`   | Fetching and caching of the published `coach/` files from `ACADEMY_SITE_URL`            |
| `supabase/functions/academy-mcp/policy.ts` | The unauthenticated guard, rate limiter, `Cache-Control: no-store`, body cap            |
| `supabase/functions/academy-mcp/guide.ts`  | The text `get_coaching_guide` returns                                                   |
| `supabase/functions/academy-mcp/deno.json` | Exact versions: `npm:@modelcontextprotocol/server@2.5.0`, `npm:zod@4.6.7`               |
| `supabase/functions/academy-mcp/deno.lock` | Lockfile (v4) with integrity hashes of the npm packages, see "Lockfile" below           |
| `supabase/functions/_shared/catalogue.js`  | **Generated** by `npm run mcp:shared` from `src/domain/coach/mcpShared.ts`              |
| `supabase/config.jsonc`                    | `edge_runtime` enabled; `functions.academy-mcp.verify_jwt: false` (the function guards) |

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
- Rate limit: 120 requests a minute per client address, per isolate. This is a placeholder:
  - The key is the first `X-Forwarded-For` address, which a client can spoof. The limit slows a casual flood
    and does no more.
  - Isolates do not share it, and it is not per user. P8.1.1 keys it by the token subject.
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

3. Write an env file **outside the repository** (for example in a temp folder) with these variables:

   | Variable                    | Value                                                                                                           |
   | --------------------------- | --------------------------------------------------------------------------------------------------------------- |
   | `MCP_ALLOW_UNAUTHENTICATED` | `local`, and nothing else. Any other value or none gives 503 on every request, and so does a hosted runtime.    |
   | `ACADEMY_SITE_URL`          | The site to read `coach/` from: `https://…`, or `http://` on `localhost`, `127.0.0.1` or `host.docker.internal` |

   Neither is a secret. To use the published site, set `ACADEMY_SITE_URL` to its GitHub Pages address. To use a
   local build, run `npm run build` and serve `dist/` with any static server on the host. Then set
   `ACADEMY_SITE_URL=http://host.docker.internal:<port>/`, because the function runs in a container.

4. Serve the function with the env file:

   ```sh
   npx supabase functions serve academy-mcp --env-file <path to your env file>
   ```

   The MCP endpoint is `http://127.0.0.1:54321/functions/v1/academy-mcp`. A quick check:

   ```sh
   curl -s -X POST http://127.0.0.1:54321/functions/v1/academy-mcp \
     -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \
     -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"search_curriculum","arguments":{"q":"mvcc"}}}'
   ```

   Stopping `functions serve` with Ctrl+C ends the serve. If the process is killed instead, the edge-runtime
   container can keep serving with the env file until `npx supabase stop`.

5. Stop the stack when done: `npx supabase stop`.

## MCP Inspector (optional, manual)

```sh
npx @modelcontextprotocol/inspector
```

In the Inspector, choose the **Streamable HTTP** transport and enter
`http://127.0.0.1:54321/functions/v1/academy-mcp`. Then list the tools and call them. The Inspector is not a
dependency of this repository; `npx` fetches it on demand.

## Tests

| Command                                          | What it covers                                                                                                             |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| `npm test` (`tests/unit/mcpTools.test.ts`)       | The handlers in Node over a fake site: validation, caps, spoiler default, URLs, version mismatch, cache, guard, rate limit |
| `npm run test:cloud` (`tests/cloud/mcp.test.ts`) | The real function over Streamable HTTP with the official client SDK (`@modelcontextprotocol/client`)                       |

The protocol test needs the local stack (`npx supabase start`), like every test in `tests/cloud`, and refuses
any URL that is not local. It serves `tests/fixtures/coach-site`, a 47-entry subset of a real build's `coach/`
files, on port 54390. When the function is still guarded (as `supabase start` serves it), the test asserts the
503, then runs `functions serve academy-mcp` itself with a temporary env file and stops it afterwards. When a
serve with `ACADEMY_SITE_URL=http://host.docker.internal:54390/` is already running, the test uses that serve
and skips the guard check, which the unit tests also cover. `npm test` and `npm run check` never need Docker.

## Not implemented yet

- **Authentication (P8.1.1).** OAuth for MCP clients replaces the `MCP_ALLOW_UNAUTHENTICATED` guard. Until
  then, `verify_jwt` is off and the guard is the only protection.
- **Private learner tools.** There are no tools that read a learner's progress, attempts or plan. Nothing in
  this function reads the progress tables.
- **Production deployment.** Do not deploy this function or set its variables on a hosted project. A
  deployment without `MCP_ALLOW_UNAUTHENTICATED=local` answers 503 to every request by design.
- **Per-user rate limits.** The limit is per isolate and per client address.
