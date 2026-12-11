/**
 * The production Content Security Policies, set as meta tags because GitHub Pages cannot send
 * headers. Not settable from a meta tag: frame-ancestors, sandbox and reporting.
 *
 * - 'wasm-unsafe-eval' lets the engines compile WebAssembly; it does not allow eval().
 * - Styles allow 'unsafe-inline' for the style attributes and elements that React Flow
 *   and the charts set; scripts do not.
 * - blob: is needed for the engine workers, recorded audio and exported images.
 *
 * Two documents (Part 6.1, docs/SYNC_ARCHITECTURE.md section 12):
 * - index.html, the app. Its connect-src adds the one configured Supabase origin, and only when
 *   cloud sync is configured for the build.
 * - runner.html, the Code Lab runner, embedded by the app. It creates the engine workers from
 *   `blob:` URLs, so they inherit ITS policy, whose connect-src is always only 'self': learner
 *   code cannot reach the sync service even when the app can.
 */
export function contentSecurityPolicy(connect: readonly string[] = []): string {
  return [
    "default-src 'self'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    ["connect-src 'self'", ...connect].join(' '),
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    "frame-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'none'",
  ].join('; ')
}

/**
 * The origin of the configured Supabase project, checked so that a mistyped value cannot widen
 * the policy: a hosted project (https://<ref>.supabase.co) or a local development stack.
 */
export function cloudOrigin(url: string | undefined): string | undefined {
  if (!url) return undefined
  const parsed = new URL(url)
  const hosted = parsed.protocol === 'https:' && /^[a-z0-9]{20}\.supabase\.co$/.test(parsed.hostname)
  const local = parsed.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(parsed.hostname)
  if (!hosted && !local)
    throw new Error(`VITE_SUPABASE_URL must be https://<project-ref>.supabase.co or a local stack, not ${url}`)
  return parsed.origin
}
