/**
 * HTTP policy of the Academy MCP function, kept free of Deno APIs so the unit tests run it in Node.
 *
 * - The unauthenticated guard (P8.1.0): the function serves only when MCP_ALLOW_UNAUTHENTICATED is
 *   exactly `local` **and** the runtime is a local stack: SUPABASE_URL names a local host, and none
 *   of the variables only the hosted platform sets is present. Anything else answers every request
 *   503 "authorization not configured". P8.1.1 replaces this with OAuth.
 * - Request bodies are read through a capped reader, so a body over MAX_REQUEST_BYTES is refused
 *   with 413 whether or not it declares a Content-Length (chunked bodies included).
 * - A per-isolate rate limit and `Cache-Control: no-store` on every response. The rate limit is a
 *   placeholder keyed by the X-Forwarded-For address, which a client can spoof: it slows a casual
 *   flood, nothing more. P8.1.1 keys it by the token subject.
 */
export const MAX_REQUEST_BYTES = 64 * 1024
export const RATE_LIMIT_REQUESTS = 120
export const RATE_LIMIT_WINDOW_MS = 60_000
/** Buckets kept per isolate; new keys beyond this share one overflow bucket. */
export const RATE_LIMIT_MAX_KEYS = 10_000
export const OVERFLOW_KEY = '(overflow)'

/** Hosts SUPABASE_URL has in a local stack: the gateway container name and the host's loopback. */
export const LOCAL_SUPABASE_HOSTS = new Set(['kong', 'localhost', '127.0.0.1', '[::1]', 'host.docker.internal'])
/**
 * Set by the hosted Edge Functions platform only (Supabase docs, "Default secrets"). The docs also
 * list SB_EXECUTION_ID as hosted-only, but the local edge runtime (v1.81.0) sets it too, so it is
 * not a signal; SB_REGION and DENO_DEPLOYMENT_ID are absent locally (checked).
 */
export const HOSTED_ONLY_VARIABLES = ['SB_REGION', 'DENO_DEPLOYMENT_ID'] as const

export type Env = (name: string) => string | undefined

const NO_STORE = 'no-store'

export function jsonError(
  status: number,
  code: string,
  message: string,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify({ error: { code, message } }), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': NO_STORE, ...headers },
  })
}

/** True only for a local stack: SUPABASE_URL on a local host, and no hosted-only variable. */
export function isLocalRuntime(env: Env): boolean {
  if (HOSTED_ONLY_VARIABLES.some((name) => env(name) !== undefined)) return false
  try {
    return LOCAL_SUPABASE_HOSTS.has(new URL(env('SUPABASE_URL') ?? '').hostname)
  } catch {
    return false
  }
}

/** The 503 every request gets unless unauthenticated serving is explicitly allowed, on a local stack. */
export function guardResponse(env: Env): Response | undefined {
  if (env('MCP_ALLOW_UNAUTHENTICATED') === 'local' && isLocalRuntime(env)) return undefined
  return jsonError(
    503,
    'authorization-not-configured',
    'authorization not configured: this server has no authentication yet and serves only a local stack with MCP_ALLOW_UNAUTHENTICATED=local.',
  )
}

/** A copy of the response with `Cache-Control: no-store` (streams pass through unchanged). */
export function withNoStore(response: Response): Response {
  const headers = new Headers(response.headers)
  headers.set('cache-control', NO_STORE)
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
}

/** Reads a stream to the end, or stops and returns undefined as soon as it passes `maxBytes`. */
export async function readCapped(
  stream: ReadableStream<Uint8Array> | null,
  maxBytes: number,
): Promise<Uint8Array<ArrayBuffer> | undefined> {
  if (!stream) return new Uint8Array(new ArrayBuffer(0))
  const reader = stream.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > maxBytes) {
      await reader.cancel().catch(() => {})
      return undefined
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(new ArrayBuffer(total))
  let at = 0
  for (const c of chunks) {
    bytes.set(c, at)
    at += c.byteLength
  }
  return bytes
}

/**
 * The request with its body read through the cap, or undefined when the body is too large. The
 * declared Content-Length is checked first, then the bytes actually received.
 */
export async function capRequestBody(request: Request, max = MAX_REQUEST_BYTES): Promise<Request | undefined> {
  const declared = Number(request.headers.get('content-length') ?? '0')
  if (Number.isFinite(declared) && declared > max) return undefined
  if (!request.body) return request
  const bytes = await readCapped(request.body, max)
  if (!bytes) return undefined
  const headers = new Headers(request.headers)
  headers.delete('transfer-encoding')
  headers.set('content-length', String(bytes.byteLength))
  return new Request(request.url, { method: request.method, headers, body: bytes, signal: request.signal })
}

/** The rate-limit key: the first X-Forwarded-For address (spoofable; see above), or one shared bucket. */
export function clientKey(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  return (forwarded || request.headers.get('x-real-ip') || 'unknown').slice(0, 64)
}

/**
 * A fixed-window counter per key, in this isolate's memory only. When RATE_LIMIT_MAX_KEYS live
 * buckets exist, new keys share the overflow bucket instead of evicting existing ones, so a flood
 * of invented addresses cannot reset everyone else's limit.
 */
export class RateLimiter {
  private readonly windows = new Map<string, { start: number; count: number }>()
  private readonly limit: number
  private readonly windowMs: number
  private readonly now: () => number
  private readonly maxKeys: number

  constructor(
    limit = RATE_LIMIT_REQUESTS,
    windowMs = RATE_LIMIT_WINDOW_MS,
    now: () => number = Date.now,
    maxKeys = RATE_LIMIT_MAX_KEYS,
  ) {
    this.limit = limit
    this.windowMs = windowMs
    this.now = now
    this.maxKeys = maxKeys
  }

  get size(): number {
    return this.windows.size
  }

  take(requested: string): { ok: true } | { ok: false; retryAfterSeconds: number } {
    const t = this.now()
    let key = requested
    if (!this.windows.has(key) && this.windows.size >= this.maxKeys) {
      for (const [k, v] of this.windows) if (t - v.start >= this.windowMs) this.windows.delete(k)
      if (this.windows.size >= this.maxKeys) key = OVERFLOW_KEY
    }
    let w = this.windows.get(key)
    if (!w || t - w.start >= this.windowMs) {
      w = { start: t, count: 0 }
      this.windows.set(key, w)
    }
    if (w.count >= this.limit)
      return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((w.start + this.windowMs - t) / 1000)) }
    w.count++
    return { ok: true }
  }
}
