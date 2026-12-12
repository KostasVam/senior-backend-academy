/**
 * Academy MCP server (Part 8.1, P8.1.0): public curriculum tools over MCP Streamable HTTP,
 * stateless, as a Supabase Edge Function (Deno). docs/MCP_SETUP.md and docs/MCP_TOOLS.md.
 *
 * Local development only in this package. There is no authentication yet, so the function refuses
 * every request with 503 unless MCP_ALLOW_UNAUTHENTICATED is `local` and the runtime is a local
 * stack (policy.ts). P8.1.1 adds OAuth.
 *
 * Environment:
 * - ACADEMY_SITE_URL: the published site, for example https://<user>.github.io/<repo>/. The only
 *   place data is fetched from (site.ts).
 * - MCP_ALLOW_UNAUTHENTICATED: `local` to serve without authentication (local development only).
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
import { createApp } from './app.ts'
import { MAX_REQUEST_BYTES } from './policy.ts'
import { createSite, parseSiteUrl, type Site } from './site.ts'
import { advertised, SERVER_INSTRUCTIONS, TOOLS } from './tools.ts'

const SERVER_VERSION = '0.1.0'

const env = (name: string) => Deno.env.get(name)
const siteUrl = parseSiteUrl(env('ACADEMY_SITE_URL'))
if (env('MCP_ALLOW_UNAUTHENTICATED') !== 'local') console.warn('academy-mcp: guard-closed')
if (!siteUrl) console.warn('academy-mcp: site-not-configured')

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
    env,
    mcp: handler ? (request) => handler.fetch(request) : undefined,
    // DNS-rebinding defence from the spec: a browser Origin must be local; non-browser clients send none.
    checkOrigin: (request) => originValidationResponse(request, localhostAllowedOrigins()),
  }),
)
