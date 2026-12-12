/**
 * Academy MCP server (Part 8.1, P8.1.0): public curriculum tools over MCP Streamable HTTP,
 * stateless, as a Supabase Edge Function (Deno). docs/MCP_SETUP.md and docs/MCP_TOOLS.md.
 *
 * Local development only so far. Every MCP request needs an OAuth 2.1 access token from this
 * project's Supabase Auth, for an allowlisted client and user (auth.ts, P8.1.1). Without a complete
 * configuration every request gets 503.
 *
 * Environment (none is a secret; docs/MCP_SETUP.md):
 * - ACADEMY_SITE_URL: the published site, for example https://<user>.github.io/<repo>/. The only
 *   place data is fetched from (site.ts). No token is ever sent there.
 * - MCP_RESOURCE_URL: the canonical public URL of this function, required in the token's `aud`.
 * - MCP_AUTH_ISSUER: the Auth issuer, `https://<ref>.supabase.co/auth/v1`.
 * - MCP_ALLOWED_CLIENT_IDS, MCP_ALLOWED_USER_IDS: comma-separated allowlists.
 * - MCP_JWKS_URL (optional): defaults to SUPABASE_URL + /auth/v1/.well-known/jwks.json.
 *
 * Logging: only error names and fixed codes. Never `message` (a JSON parse error quotes the body),
 * request bodies or headers. tests/unit/mcpTools.test.ts checks this file.
 */
import {
  createMcpHandler,
  localhostAllowedOrigins,
  McpServer,
  originValidationResponse,
} from '@modelcontextprotocol/server'
import { createRemoteJWKSet, jwtVerify } from 'jose'
import { createApp } from './app.ts'
import { joseVerifier, readAuthConfig, type JoseLike } from './auth.ts'
import { MAX_REQUEST_BYTES } from './policy.ts'
import { createSite, parseSiteUrl, type Site } from './site.ts'
import { advertised, SERVER_INSTRUCTIONS, TOOLS } from './tools.ts'

const SERVER_VERSION = '0.1.0'

const env = (name: string) => Deno.env.get(name)
const siteUrl = parseSiteUrl(env('ACADEMY_SITE_URL'))
const auth = readAuthConfig(env)
if (!auth) console.warn('academy-mcp: authorization-not-configured')
if (!siteUrl) console.warn('academy-mcp: site-not-configured')

// One key set per isolate; jose caches the keys and refetches on an unknown `kid` (with a cooldown).
const verify = auth
  ? joseVerifier(
      { jwtVerify } as unknown as JoseLike,
      createRemoteJWKSet(new URL(auth.jwksUrl), { timeoutDuration: 5000, cooldownDuration: 30_000, cacheMaxAge: 600_000 }),
      auth,
    )
  : undefined

// One per isolate, so the catalogue cache and the rate limit last across requests.
const site: Site | undefined = siteUrl
  ? createSite({ baseUrl: siteUrl, fetch: (url, init) => fetch(url, init) })
  : undefined

/** SDK diagnostics: a fixed code only, never their text. */
const logger = {
  debug: () => {},
  info: () => {},
  warn: () => console.warn('academy-mcp: sdk-warning'),
  error: () => console.error('academy-mcp: sdk-error'),
}

function buildServer(s: Site): McpServer {
  const server = new McpServer(
    { name: 'senior-backend-academy', version: SERVER_VERSION },
    { instructions: SERVER_INSTRUCTIONS },
  )
  for (const tool of TOOLS) {
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: advertised(tool.input),
        outputSchema: tool.output,
        annotations: tool.annotations,
      },
      // deno-lint-ignore no-explicit-any
      ((args: unknown) => tool.run(s, args)) as any,
    )
  }
  return server
}

const handler = site
  ? createMcpHandler(() => buildServer(site), {
      // Stateless: a fresh server per request, and plain JSON answers (no streaming is needed).
      responseMode: 'json',
      maxRequestBodySize: MAX_REQUEST_BYTES,
      logger,
      onerror: (error) => console.error('academy-mcp: handler-error', error.name),
    })
  : undefined

Deno.serve(
  createApp({
    auth,
    verify,
    // The identity is verified, but the public tools need none yet; no tool takes a user id.
    mcp: handler ? (request) => handler.fetch(request) : undefined,
    // DNS-rebinding defence from the spec: a browser Origin must be local; non-browser clients send none.
    checkOrigin: (request) => originValidationResponse(request, localhostAllowedOrigins()),
  }),
)
