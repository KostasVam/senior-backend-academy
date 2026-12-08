/**
 * Work that waits until the first page has rendered, so that it never delays it:
 *
 * 1. Load the full content in the background, so that opening a question or a lesson next is
 *    immediate. Skipped when the browser asks to save data; pages then load it when opened.
 * 2. Then register the service worker. It stores every file for offline use; registering it
 *    after step 1 lets it take most files from the HTTP cache instead of downloading them a
 *    second time while the first page is still loading.
 */
import { ensureContent } from './store'

let started = false

function whenIdle(run: () => void): void {
  if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 2000 })
  else setTimeout(run, 200)
}

export function startBackgroundWork(): void {
  if (started || typeof window === 'undefined') return
  started = true
  const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true
  whenIdle(() => {
    void (saveData ? Promise.resolve(null) : ensureContent()).finally(registerServiceWorker)
  })
}

function registerServiceWorker(): void {
  // Offline support, in production builds only. If registration fails the app simply stays online-only.
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  navigator.serviceWorker.register('./sw.js').catch(() => undefined)
}
