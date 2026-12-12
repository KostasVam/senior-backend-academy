/**
 * The request pipeline of the Academy MCP function, without the MCP SDK or Deno, so the unit tests
 * run it in process (tests/unit/mcpTools.test.ts). index.ts supplies the SDK's handler and `jose`.
 *
 * Order matters (P8.1.1, docs/AUTHORIZATION_GATE.md):
 * 1. No complete authorization configuration: 503 for every request, before anything is read.
 * 2. The Origin check (DNS-rebinding defence) and a per-address limit on unauthenticated traffic.
 * 3. The RFC 9728 protected-resource metadata, the only thing served without a token.
 * 4. Authorization (auth.ts): 401 with a `WWW-Authenticate` challenge for a missing or invalid
 *    token, 403 for a client or user not on the allowlists. Every MCP request, every method, every
 *    tool, public ones included.
 * 5. The per-subject rate limit (token `sub` plus `client_id`), then the capped body read.
 *
 * Nothing here logs. index.ts logs only error names and fixed codes, never messages, bodies,
 * headers or tokens.
 */
import {
  authorize,
  isMetadataRequest,
  protectedResourceMetadata,
  type AuthConfig,
  type Identity,
  type RefusalReason,
  type TokenVerifier,
} from './auth.ts'
import {
  capRequestBody,
  clientKey,
  jsonError,
  MAX_REQUEST_BYTES,
  notConfiguredResponse,
  RATE_LIMIT_UNAUTHENTICATED_REQUESTS,
  RateLimiter,
  subjectKey,
  withNoStore,
} from './policy.ts'

export interface AppOptions {
  /** The authorization configuration (readAuthConfig), or undefined when it is incomplete. */
  auth: AuthConfig | undefined
  verify: TokenVerifier | undefined
  /**
   * The MCP handler (the SDK's `createMcpHandler(...).fetch`), or undefined when the site is not
   * configured. It gets the verified identity; no tool takes a user id as an argument.
   */
  mcp: ((request: Request, identity: Identity) => Promise<Response>) | undefined
  /** The Origin check (the SDK's `originValidationResponse`); a response refuses the request. */
  checkOrigin: (request: Request) => Response | undefined
  /** Told the fixed reason code of each refused token (never for a request without one). */
  onRefused?: (reason: RefusalReason) => void
  /** Per token subject and client. */
  limiter?: RateLimiter
  /** Per address, before authorization. */
  addressLimiter?: RateLimiter
  now?: () => number
}

function tooMany(retryAfterSeconds: number): Response {
  return jsonError(429, 'rate-limited', 'Too many requests; try again shortly.', {
    'retry-after': String(retryAfterSeconds),
  })
}

export function createApp(options: AppOptions): (request: Request) => Promise<Response> {
  const limiter = options.limiter ?? new RateLimiter()
  const addressLimiter = options.addressLimiter ?? new RateLimiter(RATE_LIMIT_UNAUTHENTICATED_REQUESTS)
  return async (request) => {
    const { auth, verify } = options
    if (!auth || !verify) return notConfiguredResponse()
    const badOrigin = options.checkOrigin(request)
    if (badOrigin) return withNoStore(badOrigin)
    const byAddress = addressLimiter.take(clientKey(request))
    if (!byAddress.ok) return tooMany(byAddress.retryAfterSeconds)
    if (isMetadataRequest(request)) {
      if (request.method !== 'GET' && request.method !== 'HEAD')
        return jsonError(405, 'method-not-allowed', 'Use GET.', { allow: 'GET, HEAD' })
      return new Response(request.method === 'HEAD' ? null : JSON.stringify(protectedResourceMetadata(auth)), {
        status: 200,
        headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
      })
    }
    const result = await authorize(request, auth, verify, options.now)
    if (!result.ok) {
      if (result.reason !== 'missing-token') options.onRefused?.(result.reason)
      return result.response
    }
    const bySubject = limiter.take(subjectKey(result.identity))
    if (!bySubject.ok) return tooMany(bySubject.retryAfterSeconds)
    if (!options.mcp) return jsonError(503, 'site-not-configured', 'ACADEMY_SITE_URL is missing or invalid.')
    const capped = await capRequestBody(request)
    if (!capped) return jsonError(413, 'request-too-large', `Request bodies are at most ${MAX_REQUEST_BYTES} bytes.`)
    return withNoStore(await options.mcp(capped, result.identity))
  }
}
