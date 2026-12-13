/**
 * Part 8.1 (P8.1.1): real OAuth 2.1 access tokens from the local stack's Supabase Auth, obtained
 * the way a client such as Claude obtains them: a pre-registered client, the authorization
 * endpoint with PKCE, consent approved by the signed-in user through the documented supabase-js
 * API, and the code exchanged at the token endpoint. No token is minted by hand.
 *
 * Local stack only (globalSetup refuses anything else). Tokens and client secrets are never
 * printed: assertions compare them, and failures report status codes and error codes only.
 */
import { execFileSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { admin, stack } from './helpers'

/** Claude's documented callback, registered next to a local test redirect (never followed). */
export const CLAUDE_CALLBACK = 'https://claude.ai/api/mcp/auth_callback'
export const LOCAL_CALLBACK = 'http://localhost:4173/oauth-test-callback'
/** The MCP function as clients address it, and the issuer of the local stack. */
export const resourceUrl = () => `${stack().url}/functions/v1/academy-mcp`
export const issuerUrl = () => `${stack().url}/auth/v1`

export interface OAuthClient {
  clientId: string
  clientSecret: string
  /**
   * How the client authenticates at the token endpoint. Production acceptance found that Claude's web
   * custom connector, with a pre-registered confidential client, sends `client_secret_post`.
   */
  authMethod: 'client_secret_basic' | 'client_secret_post'
}

export interface OAuthTokens {
  accessToken: string
  refreshToken: string
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/** A pre-registered confidential client (client_secret_basic) that must also use PKCE. */
export async function registerClient(
  name: string,
  authMethod: OAuthClient['authMethod'] = 'client_secret_basic',
): Promise<OAuthClient> {
  const created = await admin().auth.admin.oauth.createClient({
    client_name: name,
    redirect_uris: [CLAUDE_CALLBACK, LOCAL_CALLBACK],
    token_endpoint_auth_method: authMethod,
  })
  if (created.error || !created.data?.client_secret)
    throw new Error(`client registration failed: ${created.error?.code}`)
  return { clientId: created.data.client_id, clientSecret: created.data.client_secret, authMethod }
}

function dbContainer(): string {
  return `supabase_db_${'senior-backend-academy'}`
}

/**
 * Puts a client on the database allowlist (private.coach_allowed_clients), as the owner would with
 * SQL. The table is not reachable through the API, so this runs psql in the local db container.
 */
export function allowClient(clientId: string, resource: string = resourceUrl()) {
  if (!UUID.test(clientId) || !/^http:\/\/127\.0\.0\.1:\d+\/functions\/v1\/academy-mcp$/.test(resource))
    throw new Error('refusing an unexpected allowlist value')
  execFileSync(
    'docker',
    [
      'exec',
      dbContainer(),
      'psql',
      '-U',
      'postgres',
      '-v',
      'ON_ERROR_STOP=1',
      '-c',
      `insert into private.coach_allowed_clients (client_id, resource, note) values ('${clientId}', '${resource}', 'tests/cloud') on conflict (client_id) do nothing`,
    ],
    { stdio: 'ignore' },
  )
}

const basic = (c: OAuthClient) => `Basic ${Buffer.from(`${c.clientId}:${c.clientSecret}`).toString('base64')}`

/** `as` overrides the client's registered method, to test a mismatch. */
export async function tokenRequest(
  client: OAuthClient,
  form: Record<string, string>,
  as: OAuthClient['authMethod'] = client.authMethod,
) {
  const post = as === 'client_secret_post'
  const response = await fetch(`${issuerUrl()}/oauth/token`, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      ...(post ? {} : { authorization: basic(client) }),
    },
    body: new URLSearchParams(
      post ? { ...form, client_id: client.clientId, client_secret: client.clientSecret } : form,
    ),
  })
  const body = (await response.json()) as Record<string, unknown>
  return { status: response.status, body }
}

/**
 * The authorization code flow with PKCE (S256), as `user` (a signed-in first-party client).
 * `decide` approves by default; the test of a denial passes 'deny'.
 */
export async function authorizeAndExchange(
  user: SupabaseClient,
  client: OAuthClient,
  options: { scope?: string; decide?: 'approve' | 'deny' } = {},
): Promise<OAuthTokens> {
  const verifier = randomBytes(32).toString('base64url')
  const challenge = createHash('sha256').update(verifier).digest('base64url')
  const state = randomBytes(16).toString('base64url')
  const query = new URLSearchParams({
    response_type: 'code',
    client_id: client.clientId,
    redirect_uri: LOCAL_CALLBACK,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    state,
    scope: options.scope ?? 'email',
    // RFC 8707, as MCP clients must send it. Supabase does not use it; the audience comes from the hook.
    resource: resourceUrl(),
  })
  const start = await fetch(`${issuerUrl()}/oauth/authorize?${query}`, { redirect: 'manual' })
  const consentUrl = start.headers.get('location')
  if (start.status !== 302 || !consentUrl) throw new Error(`authorize did not redirect to consent: ${start.status}`)
  const authorizationId = new URL(consentUrl).searchParams.get('authorization_id')
  if (!authorizationId) throw new Error('no authorization_id')
  const details = await user.auth.oauth.getAuthorizationDetails(authorizationId)
  if (details.error) throw new Error(`consent details failed: ${details.error.code}`)
  let redirectUrl: string
  if ('authorization_id' in details.data) {
    const decided =
      options.decide === 'deny'
        ? await user.auth.oauth.denyAuthorization(authorizationId, { skipBrowserRedirect: true })
        : await user.auth.oauth.approveAuthorization(authorizationId, { skipBrowserRedirect: true })
    if (decided.error) throw new Error(`consent failed: ${decided.error.code}`)
    redirectUrl = decided.data.redirect_url
  } else {
    // The user already consented to this client and these scopes: Auth answers with the redirect.
    redirectUrl = details.data.redirect_url
  }
  const back = new URL(redirectUrl)
  if (back.origin + back.pathname !== LOCAL_CALLBACK) throw new Error('consent redirected elsewhere')
  if (back.searchParams.get('state') !== state) throw new Error('state mismatch')
  const code = back.searchParams.get('code')
  if (!code) throw new Error(`no code: ${back.searchParams.get('error') ?? 'unknown'}`)
  const { status, body } = await tokenRequest(client, {
    grant_type: 'authorization_code',
    code,
    redirect_uri: LOCAL_CALLBACK,
    code_verifier: verifier,
    resource: resourceUrl(),
  })
  if (status !== 200 || typeof body.access_token !== 'string' || typeof body.refresh_token !== 'string')
    throw new Error(`token exchange failed: ${status} ${String(body.error ?? '')}`)
  return { accessToken: body.access_token, refreshToken: body.refresh_token }
}

export function refresh(client: OAuthClient, refreshToken: string) {
  return tokenRequest(client, { grant_type: 'refresh_token', refresh_token: refreshToken })
}

/** The claims of a JWT, decoded without verification, for assertions only. */
export function claimsOf(jwt: string): Record<string, unknown> {
  return JSON.parse(Buffer.from(jwt.split('.')[1]!, 'base64url').toString('utf8')) as Record<string, unknown>
}

/** PostgREST with a bearer token, the way a client holding it would call it directly. */
export function rest(token: string, path: string, init: { method?: string; body?: unknown; prefer?: string } = {}) {
  return fetch(`${stack().url}/rest/v1/${path}`, {
    method: init.method ?? 'GET',
    headers: {
      apikey: stack().publishableKey,
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      ...(init.prefer ? { prefer: init.prefer } : {}),
    },
    ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
  })
}
