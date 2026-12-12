/**
 * The request pipeline of the Academy MCP function, without the MCP SDK or Deno, so the unit tests
 * run it in process (tests/unit/mcpTools.test.ts). index.ts supplies the SDK's handler.
 *
 * Order matters: the guard runs first, for every method (GET, DELETE, OPTIONS included), before
 * anything reads the request. Then the Origin check, the rate limit and the capped body read.
 *
 * Nothing here logs. index.ts logs only error names and fixed codes, never messages, bodies or
 * headers.
 */
import {
  capRequestBody,
  clientKey,
  guardResponse,
  jsonError,
  MAX_REQUEST_BYTES,
  RateLimiter,
  withNoStore,
  type Env,
} from './policy.ts'

export interface AppOptions {
  env: Env
  /** The MCP handler (the SDK's `createMcpHandler(...).fetch`), or undefined when the site is not configured. */
  mcp: ((request: Request) => Promise<Response>) | undefined
  /** The Origin check (the SDK's `originValidationResponse`); a response refuses the request. */
  checkOrigin: (request: Request) => Response | undefined
  limiter?: RateLimiter
}

export function createApp(options: AppOptions): (request: Request) => Promise<Response> {
  const limiter = options.limiter ?? new RateLimiter()
  return async (request) => {
    const refused = guardResponse(options.env)
    if (refused) return refused
    if (!options.mcp) return jsonError(503, 'site-not-configured', 'ACADEMY_SITE_URL is missing or invalid.')
    const badOrigin = options.checkOrigin(request)
    if (badOrigin) return withNoStore(badOrigin)
    const limited = limiter.take(clientKey(request))
    if (!limited.ok)
      return jsonError(429, 'rate-limited', 'Too many requests; try again shortly.', {
        'retry-after': String(limited.retryAfterSeconds),
      })
    const capped = await capRequestBody(request)
    if (!capped) return jsonError(413, 'request-too-large', `Request bodies are at most ${MAX_REQUEST_BYTES} bytes.`)
    return withNoStore(await options.mcp(capped))
  }
}
