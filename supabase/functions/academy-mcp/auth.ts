/**
 * OAuth 2.1 resource-server checks of the Academy MCP function (Part 8.1, P8.1.1).
 * docs/AUTHORIZATION_GATE.md lists every check with the test that proves it.
 *
 * Every MCP request needs `Authorization: Bearer <access token>` issued by this project's Supabase
 * Auth (its OAuth 2.1 server) to an allowlisted client, for an allowlisted user. Checks, in order:
 *
 * 1. Signature against the project's JWKS (asymmetric keys only: ES256 or RS256), `iss`, `aud`
 *    (the MCP resource URL, set by the Custom Access Token Hook) and `exp`, with `jose`.
 * 2. Again here, independently of the library: `iss`, `aud`, `exp`, `role = authenticated`, a
 *    `sub`, a non-empty `client_id`, no anonymous user.
 * 3. `client_id` in MCP_ALLOWED_CLIENT_IDS and `sub` in MCP_ALLOWED_USER_IDS.
 *
 * A first-party session token has no `client_id` and is refused. The user id is always the
 * verified `sub`, never a tool argument. Missing or invalid tokens get 401 with an RFC 9728
 * `WWW-Authenticate` challenge; a valid token of a client or user that is not allowlisted gets 403
 * without a challenge (see refuse).
 * The function holds no service-role key.
 *
 * This file has no Deno or npm imports, so the unit tests run it in Node; index.ts passes `jose`.
 */

/** RFC 9728 metadata paths, below the function's own URL (Supabase's BYO-MCP layout, and the well-known form). */
export const METADATA_SUFFIXES = ['/oauth-protected-resource', '/.well-known/oauth-protected-resource'] as const
export const ALLOWED_ALGORITHMS = ['ES256', 'RS256']
const MAX_TOKEN_LENGTH = 8192
const TOKEN_PATTERN = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', 'kong', 'host.docker.internal'])

export type Env = (name: string) => string | undefined

export interface AuthConfig {
  /** The canonical URL of the MCP endpoint (RFC 8707 resource, RFC 9728 `resource`), required in `aud`. */
  resource: string
  /** The Auth issuer, `https://<ref>.supabase.co/auth/v1`; exact match on `iss`. */
  issuer: string
  /** Where the function fetches the JWKS (inside the platform network). */
  jwksUrl: string
  allowedClients: ReadonlySet<string>
  allowedUsers: ReadonlySet<string>
}

export interface Identity {
  /** The verified `sub`: the only source of the user id. */
  userId: string
  clientId: string
}

/** Verifies signature, `iss`, `aud`, `exp` and the algorithm; returns the payload or throws. */
export type TokenVerifier = (token: string) => Promise<Record<string, unknown>>

/** https anywhere; http only on a local host. No credentials, query or fragment. */
function parseUrl(value: string | undefined): URL | undefined {
  if (!value) return undefined
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return undefined
  }
  if (url.username || url.password || url.search || url.hash) return undefined
  if (url.protocol === 'https:') return url
  if (url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname)) return url
  return undefined
}

function parseList(value: string | undefined, pattern?: RegExp): Set<string> | undefined {
  const items = (value ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  if (!items.length || items.some((s) => s.length > 200 || (pattern && !pattern.test(s)))) return undefined
  return new Set(items)
}

/**
 * The configuration from the environment, or undefined when anything is missing or malformed. The
 * function then answers 503 to every request: it never serves without authorization.
 */
export function readAuthConfig(env: Env): AuthConfig | undefined {
  const resource = parseUrl(env('MCP_RESOURCE_URL'))
  const issuer = parseUrl(env('MCP_AUTH_ISSUER'))
  const supabase = parseUrl(env('SUPABASE_URL'))
  const jwks =
    parseUrl(env('MCP_JWKS_URL')) ??
    (supabase ? new URL('auth/v1/.well-known/jwks.json', supabase.href.replace(/\/?$/, '/')) : undefined)
  const allowedClients = parseList(env('MCP_ALLOWED_CLIENT_IDS'))
  const allowedUsers = parseList(env('MCP_ALLOWED_USER_IDS'), UUID_PATTERN)
  if (!resource || !issuer || !jwks || !allowedClients || !allowedUsers) return undefined
  return {
    resource: resource.href.replace(/\/$/, ''),
    issuer: issuer.href.replace(/\/$/, ''),
    jwksUrl: jwks.href,
    allowedClients,
    allowedUsers,
  }
}

export function metadataUrl(config: AuthConfig): string {
  return `${config.resource}${METADATA_SUFFIXES[0]}`
}

/** True for a GET of the RFC 9728 document under the function's path. */
export function isMetadataRequest(request: Request): boolean {
  const path = new URL(request.url).pathname.replace(/\/$/, '')
  return METADATA_SUFFIXES.some((suffix) => path.endsWith(suffix))
}

/** The RFC 9728 protected-resource metadata. Public: it names the resource and its issuer only. */
export function protectedResourceMetadata(config: AuthConfig) {
  return {
    resource: config.resource,
    authorization_servers: [config.issuer],
    bearer_methods_supported: ['header'],
    resource_name: 'Senior Backend Academy',
  }
}

function challenge(config: AuthConfig, error?: { code: string; description: string }): string {
  const params = [`resource_metadata="${metadataUrl(config)}"`]
  if (error) params.unshift(`error="${error.code}"`, `error_description="${error.description}"`)
  return `Bearer ${params.join(', ')}`
}

/**
 * 401 carries the RFC 6750 / RFC 9728 challenge (`invalid_token` unless the token is missing).
 * 403 (a valid token of a client or user that is not allowlisted) carries no challenge: the token
 * is not lacking a scope, so `insufficient_scope` would be wrong and would make an MCP client try
 * step-up re-authorization, and `invalid_token` belongs to 401. RFC 6750 section 3.1 makes the
 * challenge on 403 optional; the MCP authorization spec lists 403 for insufficient permissions.
 * No re-authorization can fix this, so the client is told only the fixed error code.
 */
function refuse(config: AuthConfig, status: 401 | 403, code: string, description: string): Response {
  const headers: Record<string, string> = { 'content-type': 'application/json', 'cache-control': 'no-store' }
  if (status === 401)
    headers['www-authenticate'] = challenge(
      config,
      code === 'missing-token' ? undefined : { code: 'invalid_token', description },
    )
  return new Response(JSON.stringify({ error: { code, message: description } }), { status, headers })
}

/** The bearer token from the Authorization header only (never the query string), or undefined. */
export function bearerToken(request: Request): string | undefined {
  const header = request.headers.get('authorization')
  if (!header) return undefined
  const match = /^Bearer ([^\s]+)$/i.exec(header.trim())
  const token = match?.[1]
  if (!token || token.length > MAX_TOKEN_LENGTH || !TOKEN_PATTERN.test(token)) return undefined
  return token
}

function audiences(payload: Record<string, unknown>): string[] {
  const aud = payload.aud
  if (typeof aud === 'string') return [aud]
  if (Array.isArray(aud)) return aud.filter((a): a is string => typeof a === 'string')
  return []
}

/**
 * Why a request was refused: a fixed code, safe to log. It never carries the token, a claim value,
 * an e-mail address or a user id; the `aud-*` codes say only whether `aud` was the default
 * `authenticated` and whether a `client_id` was present, which is what an operator needs to tell a
 * token hook that did not run from a token that is not for this resource.
 */
export type RefusalReason =
  | 'missing-token'
  | 'malformed-token'
  | 'expired'
  | 'bad-signature'
  | 'unknown-key'
  | 'alg-not-allowed'
  | 'iss-mismatch'
  | 'aud-authenticated-with-client-id'
  | 'aud-authenticated-no-client-id'
  | 'aud-mismatch'
  | 'role'
  | 'anonymous'
  | 'bad-sub'
  | 'no-client-id'
  | 'client-not-allowed'
  | 'user-not-allowed'
  | 'verify-failed'

function hasClientId(payload: Record<string, unknown>): boolean {
  return typeof payload.client_id === 'string' && payload.client_id !== ''
}

function audienceReason(payload: unknown): RefusalReason {
  if (!payload || typeof payload !== 'object') return 'aud-mismatch'
  const p = payload as Record<string, unknown>
  if (!audiences(p).includes('authenticated')) return 'aud-mismatch'
  return hasClientId(p) ? 'aud-authenticated-with-client-id' : 'aud-authenticated-no-client-id'
}

/**
 * The reason for a verifier error. `jose` checks the signature before the claims, so the payload a
 * claim error carries is signed; it is used only to choose the code, never for a decision.
 */
export function verifyErrorReason(error: unknown): RefusalReason {
  const e = (error ?? {}) as { code?: unknown; claim?: unknown; payload?: unknown }
  switch (e.code) {
    case 'ERR_JWT_EXPIRED':
      return 'expired'
    case 'ERR_JWS_SIGNATURE_VERIFICATION_FAILED':
      return 'bad-signature'
    case 'ERR_JWKS_NO_MATCHING_KEY':
      return 'unknown-key'
    case 'ERR_JOSE_ALG_NOT_ALLOWED':
      return 'alg-not-allowed'
    case 'ERR_JWT_CLAIM_VALIDATION_FAILED':
      if (e.claim === 'iss') return 'iss-mismatch'
      if (e.claim === 'aud') return audienceReason(e.payload)
      return 'verify-failed'
    default:
      return 'verify-failed'
  }
}

type Refused = { ok: false; response: Response; reason: RefusalReason }

/**
 * Authorizes one request. Returns the identity, or the 401/403 response to send with a fixed
 * reason code (RefusalReason) for the operator's log. Never throws and never logs itself.
 */
export async function authorize(
  request: Request,
  config: AuthConfig,
  verify: TokenVerifier,
  now: () => number = Date.now,
): Promise<{ ok: true; identity: Identity } | Refused> {
  const invalid = (reason: RefusalReason, description = 'The access token is invalid or expired.'): Refused => ({
    ok: false,
    response: refuse(config, 401, 'invalid-token', description),
    reason,
  })
  const raw = request.headers.get('authorization')
  const token = bearerToken(request)
  if (!raw)
    return {
      ok: false,
      response: refuse(config, 401, 'missing-token', 'An access token is required.'),
      reason: 'missing-token',
    }
  if (!token) return invalid('malformed-token', 'The access token is malformed.')
  let payload: Record<string, unknown>
  try {
    payload = await verify(token)
  } catch (error) {
    return invalid(verifyErrorReason(error))
  }
  // The library checked these; they are checked again so that a misconfigured verifier cannot pass.
  const exp = payload.exp
  const sub = payload.sub
  const clientId = payload.client_id
  if (payload.iss !== config.issuer) return invalid('iss-mismatch')
  if (!audiences(payload).includes(config.resource)) return invalid(audienceReason(payload))
  if (typeof exp !== 'number' || exp * 1000 <= now()) return invalid('expired')
  if (payload.role !== 'authenticated') return invalid('role')
  if (payload.is_anonymous === true) return invalid('anonymous')
  if (typeof sub !== 'string' || !UUID_PATTERN.test(sub)) return invalid('bad-sub')
  // A first-party session (no client_id) is not a token for this resource.
  if (typeof clientId !== 'string' || clientId === '')
    return invalid('no-client-id', 'Only OAuth client access tokens are accepted.')
  if (!config.allowedClients.has(clientId))
    return {
      ok: false,
      response: refuse(config, 403, 'client-not-allowed', 'This OAuth client is not allowed.'),
      reason: 'client-not-allowed',
    }
  if (!config.allowedUsers.has(sub))
    return {
      ok: false,
      response: refuse(config, 403, 'user-not-allowed', 'This user is not allowed.'),
      reason: 'user-not-allowed',
    }
  return { ok: true, identity: { userId: sub, clientId } }
}

/** The parts of `jose` the verifier needs, passed in so that this file has no imports. */
export interface JoseLike {
  jwtVerify: (
    token: string,
    key: never,
    options: {
      issuer: string
      audience: string
      algorithms: string[]
      requiredClaims: string[]
    },
  ) => Promise<{ payload: Record<string, unknown> }>
}

/** A verifier over a JWKS key set (`createRemoteJWKSet` in the function, a local set in tests). */
export function joseVerifier(jose: JoseLike, keySet: unknown, config: AuthConfig): TokenVerifier {
  return async (token) =>
    (
      await jose.jwtVerify(token, keySet as never, {
        issuer: config.issuer,
        audience: config.resource,
        algorithms: ALLOWED_ALGORITHMS,
        requiredClaims: ['iss', 'aud', 'exp', 'sub'],
      })
    ).payload
}
