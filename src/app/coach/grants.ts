/**
 * The learner's own OAuth grants (Part 8.1 closure): which AI clients they authorized on this site's
 * consent page, and revoking one. Uses only Supabase Auth's user-facing OAuth server API
 * (`auth.oauth.listGrants` and `auth.oauth.revokeGrant`, `GET` and `DELETE /auth/v1/user/oauth/grants`)
 * with the Academy's own first-party session: the server derives the user from that session, so no
 * user id is passed, and nothing here can reach another account's grants.
 *
 * Only the client's display name, its id (to revoke it) and the time of the grant are kept. Tokens
 * and secrets are never read here: the API returns none. Errors become fixed messages; nothing is
 * logged.
 *
 * Revoking a grant deletes the client's refresh tokens, so it cannot renew its access. An access
 * token it already holds stays valid until it expires (at most an hour, the project's JWT expiry):
 * the database and the connector verify the token itself and do not look up the session. Turning
 * sharing off first makes the summary unavailable at once (docs/CLAUDE_COACH_SETUP.md, section 8).
 *
 * Loaded on demand from the Coach page, never at start-up.
 */
import { authClient } from '@/app/sync/auth'

export interface AuthorizedClient {
  clientId: string
  /** The client's registered name, or a placeholder when it has none. */
  name: string
  /** When the learner granted access (ISO 8601), when the server says. */
  grantedAt?: string
}

/** The part of supabase-js this module uses: the user-facing OAuth server methods. */
export interface GrantsApi {
  listGrants(): Promise<{ data: unknown; error: { status?: number; name?: string } | null }>
  revokeGrant(options: { clientId: string }): Promise<{ error: { status?: number; name?: string } | null }>
}

export type GrantsFailure = 'signed-out' | 'not-available' | 'failed'
export type ListResult = { ok: true; clients: AuthorizedClient[] } | { ok: false; reason: GrantsFailure }
export type RevokeResult = { ok: true } | { ok: false; reason: GrantsFailure }

export const GRANT_FAILURE_TEXT: Record<GrantsFailure, string> = {
  'signed-out': 'Sign in again: only your own signed-in session can manage its authorized clients.',
  'not-available': 'This site’s sign-in service does not offer authorized-client management.',
  failed: 'The sign-in service could not be reached or refused the request. Try again.',
}

const CLIENT_ID = /^[A-Za-z0-9._:-]{1,200}$/
const MAX_NAME = 80

function defaultApi(): GrantsApi {
  return authClient().auth.oauth as unknown as GrantsApi
}

function failure(error: { status?: number; name?: string }): GrantsFailure {
  if (error.name === 'AuthSessionMissingError' || error.status === 401 || error.status === 403) return 'signed-out'
  if (error.status === 404) return 'not-available'
  return 'failed'
}

/** One grant, cut to what the page shows; undefined for anything malformed. */
function toClient(value: unknown): AuthorizedClient | undefined {
  if (!value || typeof value !== 'object') return undefined
  const grant = value as { client?: unknown; granted_at?: unknown }
  // The Auth server answers `{ id, name }`, although supabase-js 2.120 types it as `{ client_id,
  // client_name }` (observed against the local stack, tests/cloud/coachAuth.test.ts); both are read.
  const client = (grant.client ?? {}) as { id?: unknown; name?: unknown; client_id?: unknown; client_name?: unknown }
  const id = typeof client.id === 'string' ? client.id : client.client_id
  if (typeof id !== 'string' || !CLIENT_ID.test(id)) return undefined
  const rawName = [client.name, client.client_name].find((n): n is string => typeof n === 'string')?.trim() ?? ''
  const name = rawName ? rawName.slice(0, MAX_NAME) : 'Unnamed client'
  const grantedAt =
    typeof grant.granted_at === 'string' && !Number.isNaN(Date.parse(grant.granted_at)) ? grant.granted_at : undefined
  return { clientId: id, name, ...(grantedAt ? { grantedAt } : {}) }
}

/** The clients the signed-in learner has authorized, by name. */
export async function listAuthorizedClients(api: GrantsApi = defaultApi()): Promise<ListResult> {
  try {
    const { data, error } = await api.listGrants()
    if (error) return { ok: false, reason: failure(error) }
    if (!Array.isArray(data)) return { ok: false, reason: 'failed' }
    const clients = data.map(toClient).filter((c): c is AuthorizedClient => !!c)
    return { ok: true, clients }
  } catch {
    return { ok: false, reason: 'failed' }
  }
}

/** Revokes the signed-in learner's grant to one client. */
export async function revokeAuthorizedClient(clientId: string, api: GrantsApi = defaultApi()): Promise<RevokeResult> {
  if (!CLIENT_ID.test(clientId)) return { ok: false, reason: 'failed' }
  try {
    const { error } = await api.revokeGrant({ clientId })
    return error ? { ok: false, reason: failure(error) } : { ok: true }
  } catch {
    return { ok: false, reason: 'failed' }
  }
}
