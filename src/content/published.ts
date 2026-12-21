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
  const path = new URL(entry.src, location.href).pathname
  try {
    // The directory URL, not index.html: the service worker answers only for the files it stored,
    // so this request reaches the site; `no-store` skips the browser's HTTP cache.
    const response = await fetch(new URL('./', location.href).href, { cache: 'no-store', credentials: 'same-origin' })
    if (!response.ok) return false
    const html = await response.text()
    return /<script[^>]+type="module"/.test(html) && !html.includes(path)
  } catch {
    return false
  }
}
