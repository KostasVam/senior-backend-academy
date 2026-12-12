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
 *
 * And a third (Part 8.1, P8.1.1): oauth/consent/index.html, the OAuth consent page, with
 * consentSecurityPolicy below.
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
 * The OAuth consent page's policy (oauth/consent/index.html): stricter than the app's. It runs one
 * script and one stylesheet from this site and talks only to the configured Supabase origin: no
 * WebAssembly, workers, frames, media, inline styles or data: images. Leaving the page for the
 * client's redirect URL is a navigation, which a CSP does not govern. A meta tag cannot set
 * frame-ancestors, so the page itself refuses to run inside a frame (src/oauth/consent.ts).
 */
export function consentSecurityPolicy(connect: readonly string[] = []): string {
  return [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self'",
    ["connect-src 'self'", ...connect].join(' '),
    "base-uri 'none'",
    "form-action 'none'",
    "object-src 'none'",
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
