/**
 * Work that waits until the first page has rendered, so that it never delays it.
 *
 * Part 9B (P9B.4): the full content is no longer loaded in the background. Item pages load only
 * the files of the items they show, and pages that list everything load it when opened; at the
 * curriculum sizes Parts 9C to 9E plan, loading and parsing every body on every visit would cost
 * more than it saves. The service worker is registered when the browser is idle: it stores
 * every file for offline use (about 4 MiB compressed today). When the browser asks to save
 * data, that download waits until the learner asks for it in Settings.
 */
import { prefetchItems } from '@/content/repository'
import { useApp } from './store'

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
    // The files of unfinished sessions, and the map of where items are: the next item opened is
    // usually one of those, and then it opens without a round trip.
    const sessions = Object.values(useApp.getState().sessions).filter((s) => s.status === 'active')
    void prefetchItems(sessions.flatMap((s) => s.itemIds.slice(0, 50).map((id) => ({ kind: 'question' as const, id })))).finally(registerServiceWorker)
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
