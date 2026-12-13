/**
 * Guided or full ("explore") navigation: a presentation preference of this device, like the
 * theme's start-up copy. Kept in localStorage, never synced, exported or part of the learning
 * record (docs/PART8_2_PLAN.md, section 4). Both show the same pages and data.
 *
 * Until the learner chooses, the full menu stays and the guided one is offered once.
 */
import { useSyncExternalStore } from 'react'

export type NavMode = 'guided' | 'explore'

const MODE_KEY = 'sba-nav-mode'
const OFFER_KEY = 'sba-guided-offer'
/** The mode before the learner has chosen. */
export const DEFAULT_NAV_MODE: NavMode = 'explore'

const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

function read(key: string): string | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Without localStorage the choice lasts until the tab closes.
  }
}

let memory: { mode?: NavMode; offerClosed?: boolean } = {}

export function navMode(): NavMode {
  const stored = memory.mode ?? read(MODE_KEY)
  return stored === 'guided' || stored === 'explore' ? stored : DEFAULT_NAV_MODE
}

/** Whether the one-time offer of the guided menu was answered or dismissed. */
export function guidedOfferClosed(): boolean {
  return memory.offerClosed ?? (read(OFFER_KEY) === 'closed' || read(MODE_KEY) !== null)
}

export function setNavMode(mode: NavMode): void {
  memory = { ...memory, mode, offerClosed: true }
  write(MODE_KEY, mode)
  write(OFFER_KEY, 'closed')
  notify()
}

export function closeGuidedOffer(): void {
  memory = { ...memory, offerClosed: true }
  write(OFFER_KEY, 'closed')
  notify()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  const onStorage = (e: StorageEvent) => {
    if (e.key === MODE_KEY || e.key === OFFER_KEY) {
      memory = {}
      listener()
    }
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

export function useNavMode(): NavMode {
  return useSyncExternalStore(subscribe, navMode, () => DEFAULT_NAV_MODE)
}

export function useGuidedOfferClosed(): boolean {
  return useSyncExternalStore(subscribe, guidedOfferClosed, () => true)
}

/** For tests: forget the in-memory copy, so the next read comes from localStorage. */
export function resetNavModeCache(): void {
  memory = {}
}
