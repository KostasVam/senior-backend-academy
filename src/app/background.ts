/**
 * Work that waits until the first page has rendered, so that it never delays it:
 *
 * 1. Load the full content in the background, so that opening a question or a lesson next is
 *    immediate. Skipped when the browser asks to save data; pages then load it when opened.
 * 2. Then register the service worker. It stores every file for offline use; registering it
 *    after step 1 lets it take most files from the HTTP cache instead of downloading them a
 *    second time while the first page is still loading. When the browser asks to save data,
 *    this download (about 4 MiB compressed) waits until the learner asks for it in Settings.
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
  if (saveDataRequested()) return
  whenIdle(() => {
    void ensureContent().finally(registerServiceWorker)
  })
}

/** The browser asks sites to use less data (the Save-Data preference). */
export function saveDataRequested(): boolean {
  return (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true
}

/**
 * Offline support, in production builds only. If registration fails the app simply stays
 * online-only. Settings calls this when the learner asks to store the app despite Save-Data.
 */
export function registerServiceWorker(): Promise<boolean> {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return Promise.resolve(false)
  return navigator.serviceWorker.register('./sw.js').then(
    () => true,
    () => false,
  )
}
