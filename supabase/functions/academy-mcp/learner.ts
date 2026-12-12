/**
 * The private tools' only access to learner data (Part 8.1, P8.1.2; docs/MCP_TOOLS.md).
 *
 * PENDING OWNER APPROVAL. This module sends the learner's verified OAuth access token to the Data
 * API (PostgREST) of the same Supabase project that issued it, to call two RPCs from the gate
 * migration (supabase/migrations/20261212000000_coach_access.sql): `get_coach_context` and
 * `coach_status`. The token's audience is this MCP resource, so this is a second use of it inside
 * the issuing project. Whether that is acceptable under the MCP rule against token passthrough is an
 * open owner decision ("Decisions for the owner", item 2, docs/AUTHORIZATION_GATE.md). Everything
 * that depends on the decision is in this file, so an alternative (for example a token exchange,
 * or a function-side read with a narrowly scoped key) replaces this file only.
 *
 * Rules:
 * - The token goes to one place only: `${SUPABASE_URL}/rest/v1/rpc/get_coach_context` and
 *   `.../coach_status`, where SUPABASE_URL is the issuer's own project (readDataApiConfig checks
 *   that its origin equals the token issuer's). Never to ACADEMY_SITE_URL, never to anyone else.
 * - Identity is the verified token itself: the RPCs read `auth.uid()` from it. No user id is sent,
 *   and none is accepted from the MCP client. The database's RLS and guards are the boundary.
 * - Two fixed RPC names, an empty JSON body, no SQL, no table read, no raw snapshot.
 * - Bounded: a timeout, a byte cap on the response, no redirects, and a per-user rate limit.
 * - Nothing is logged, and no error carries the token, a header or a body.
 *
 * No Deno or Node API: `fetch` is a parameter, so the unit tests run this in Node.
 */
import { RateLimiter, readCapped } from './policy.ts'

export type Env = (name: string) => string | undefined
export type Fetcher = (url: string, init: RequestInit) => Promise<Response>

export const DATA_API_TIMEOUT_MS = 5_000
/** The projection is at most 256 KiB in the database; PostgREST's JSON of the row adds little. */
export const MAX_DATA_API_RESPONSE_BYTES = 320 * 1024
/** Private tool calls per user (token `sub`) and minute, in one isolate. Each call makes two RPCs. */
export const PRIVATE_RATE_LIMIT = 60

/** The only RPCs this module calls. */
export const LEARNER_RPCS = ['get_coach_context', 'coach_status'] as const

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', 'kong', 'host.docker.internal'])
/** On a local stack the function reaches the API gateway by one of these Docker names… */
const LOCAL_GATEWAY_HOSTS = new Set(['kong', 'host.docker.internal'])
/** …while tokens name the API on the loopback address, at the configured API port. */
const LOCAL_ISSUER_HOSTS = new Set(['127.0.0.1', 'localhost'])
/** The local API port (supabase/config.jsonc `api.port`); SUPABASE_LOCAL_API_PORT overrides it. */
export const DEFAULT_LOCAL_API_PORT = '54321'

export interface DataApiConfig {
  /** The issuing project's base URL (SUPABASE_URL), without a trailing slash. */
  baseUrl: string
  /** The project's public (anon or publishable) key, sent as `apikey`. Never a secret key. */
  apikey: string
}

export type LearnerErrorCode = 'access-denied' | 'unavailable' | 'too-large' | 'rate-limited'

/** A failure to read learner data. The message is fixed text; it never holds the token or a body. */
export class LearnerDataError extends Error {
  readonly code: LearnerErrorCode
  constructor(code: LearnerErrorCode, message: string) {
    super(message)
    this.code = code
    this.name = 'LearnerDataError'
  }
}

export interface ProjectionRow {
  snapshotRevision: number
  curriculumVersion: string
  schemaVersion: number
  generatedAt: string
  updatedAt: string
  payload: unknown
  /** UTF-8 bytes of the payload as JSON. */
  payloadBytes: number
}

export interface CloudStatus {
  revision: number
  updatedAt: string
}

export interface LearnerData {
  /** The caller's own projection, or null when there is none (sharing off, or not shared yet). */
  projection: ProjectionRow | null
  /** The caller's cloud revision; null while there is no projection (the RPC then returns no row). */
  status: CloudStatus | null
}

/** One request's view of the learner: bound to the verified token, with no way to name a user. */
export interface LearnerSource {
  load(): Promise<LearnerData>
}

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

/** True for a secret or service-role key, which must never be used here. */
function isPrivilegedKey(key: string): boolean {
  if (/^sb_secret_/.test(key)) return true
  const part = key.split('.')[1]
  if (!part) return false
  try {
    return /service_role/.test(atob(part.replace(/-/g, '+').replace(/_/g, '/')))
  } catch {
    return false
  }
}

/**
 * The Data API configuration, or undefined when it is missing or does not belong to the issuer:
 * then the private tools answer `not-configured` and the public tools keep working.
 *
 * SUPABASE_URL (set by the platform) must be the token issuer's own project: its origin must equal
 * the origin of MCP_AUTH_ISSUER. The one exception is a local stack, where the function reaches the
 * gateway as `kong` (or `host.docker.internal`) over http while tokens name `127.0.0.1` (or
 * `localhost`) over http at the configured API port. Every other mismatch is refused.
 */
export function readDataApiConfig(env: Env, issuer: string): DataApiConfig | undefined {
  const supabase = parseUrl(env('SUPABASE_URL'))
  const iss = parseUrl(issuer)
  const apikey = (env('SUPABASE_ANON_KEY') ?? env('SUPABASE_PUBLISHABLE_KEY') ?? '').trim()
  if (!supabase || !iss || !apikey || apikey.length > 2000 || isPrivilegedKey(apikey)) return undefined
  const sameProject = supabase.origin === iss.origin
  const localStack =
    supabase.protocol === 'http:' &&
    iss.protocol === 'http:' &&
    LOCAL_GATEWAY_HOSTS.has(supabase.hostname) &&
    LOCAL_ISSUER_HOSTS.has(iss.hostname) &&
    iss.port === (env('SUPABASE_LOCAL_API_PORT') ?? DEFAULT_LOCAL_API_PORT)
  if (!sameProject && !localStack) return undefined
  return { baseUrl: supabase.origin, apikey }
}

async function rpc(
  config: DataApiConfig,
  fetcher: Fetcher,
  token: string,
  name: (typeof LEARNER_RPCS)[number],
): Promise<unknown[]> {
  let response: Response
  try {
    response = await fetcher(`${config.baseUrl}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: {
        apikey: config.apikey,
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: '{}',
      redirect: 'error',
      signal: AbortSignal.timeout(DATA_API_TIMEOUT_MS),
    })
  } catch {
    throw new LearnerDataError('unavailable', 'The learner data service did not answer.')
  }
  if (response.status === 401 || response.status === 403) {
    await response.body?.cancel()
    throw new LearnerDataError('access-denied', 'The learner data service refused this token.')
  }
  if (!response.ok) {
    await response.body?.cancel()
    throw new LearnerDataError('unavailable', `The learner data service answered ${response.status}.`)
  }
  const declared = Number(response.headers.get('content-length') ?? '0')
  const bytes =
    declared > MAX_DATA_API_RESPONSE_BYTES ? undefined : await readCapped(response.body, MAX_DATA_API_RESPONSE_BYTES)
  if (!bytes) throw new LearnerDataError('too-large', 'The stored coach context is larger than allowed.')
  let value: unknown
  try {
    value = JSON.parse(new TextDecoder().decode(bytes))
  } catch {
    throw new LearnerDataError('unavailable', 'The learner data service answered malformed JSON.')
  }
  if (!Array.isArray(value)) throw new LearnerDataError('unavailable', 'The learner data service answered no rows.')
  return value
}

const utf8Length = (text: string) => new TextEncoder().encode(text).length

function toProjection(row: unknown): ProjectionRow | null {
  if (!row || typeof row !== 'object') return null
  const r = row as Record<string, unknown>
  const revision = Number(r.snapshot_revision)
  if (
    !Number.isSafeInteger(revision) ||
    revision < 0 ||
    typeof r.curriculum_version !== 'string' ||
    typeof r.schema_version !== 'number' ||
    typeof r.generated_at !== 'string' ||
    typeof r.updated_at !== 'string'
  )
    throw new LearnerDataError('unavailable', 'The learner data service answered an unexpected row.')
  return {
    snapshotRevision: revision,
    curriculumVersion: r.curriculum_version.slice(0, 80),
    schemaVersion: r.schema_version,
    generatedAt: r.generated_at,
    updatedAt: r.updated_at,
    payload: r.payload,
    payloadBytes: utf8Length(JSON.stringify(r.payload ?? null)),
  }
}

function toStatus(row: unknown): CloudStatus | null {
  if (!row || typeof row !== 'object') return null
  const r = row as Record<string, unknown>
  const revision = Number(r.revision)
  if (!Number.isSafeInteger(revision) || revision < 0 || typeof r.updated_at !== 'string') return null
  return { revision, updatedAt: r.updated_at }
}

export interface LearnerAccessOptions {
  config: DataApiConfig
  fetch: Fetcher
  limiter?: RateLimiter
}

/** One per isolate. `forToken` binds a source to one request's verified token and its `sub`. */
export function createLearnerAccess(options: LearnerAccessOptions) {
  const limiter = options.limiter ?? new RateLimiter(PRIVATE_RATE_LIMIT)
  return {
    /**
     * `userId` is the verified token's `sub`; it is used only as the rate-limit key and never sent:
     * the database derives the user from the token.
     */
    forToken(token: string, userId: string): LearnerSource {
      return {
        async load() {
          if (!limiter.take(`private|${userId}`).ok)
            throw new LearnerDataError('rate-limited', 'Too many private tool calls; try again in a minute.')
          const [contextRows, statusRows] = await Promise.all([
            rpc(options.config, options.fetch, token, 'get_coach_context'),
            rpc(options.config, options.fetch, token, 'coach_status'),
          ])
          return { projection: toProjection(contextRows[0]), status: toStatus(statusRows[0]) }
        },
      }
    },
  }
}
