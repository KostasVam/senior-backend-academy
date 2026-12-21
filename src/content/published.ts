/**
 * Part 9B.1: after a content file failed to load (and its one retry), whether the site now serves
 * another build than the one running: then the page says the Academy was updated and offers a
 * reload, instead of a generic failure. Asked once per failure, never in a loop, and it changes
 * nothing (no reload, no cache or storage is cleared). Best effort: false when it cannot tell.
 */
export async function anotherBuildPublished(): Promise<boolean> {
  if (typeof document === 'undefined' || typeof fetch === 'undefined' || typeof location === 'undefined') return false
  const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]')
  if (!entry) return false
  // Compared as absolute URLs: the build writes relative sources (`./assets/…`, base './'), and the
  // site is served under a path (`/<repository>/` on GitHub Pages).
  const running = new URL(entry.src, location.href).href
  try {
    // The directory URL, not index.html: the service worker answers only for the files it stored,
    // so this request reaches the site; `no-store` skips the browser's HTTP cache.
    const page = new URL('./', location.href).href
    const response = await fetch(page, { cache: 'no-store', credentials: 'same-origin' })
    if (!response.ok) return false
    const html = await response.text()
    const base = response.url || page
    const published = [...html.matchAll(/<script\b[^>]*\btype=["']module["'][^>]*>/gi)]
      .map((m) => /\bsrc=["']([^"']+)["']/i.exec(m[0])?.[1])
      .filter((src): src is string => !!src)
      .map((src) => new URL(src, base).href)
    // A page that is not the app (a captive portal, an error page) has no module script: not a new version.
    return published.length > 0 && !published.includes(running)
  } catch {
    return false
  }
}
