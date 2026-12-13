/**
 * Whether the learner closed the getting-started guide on this device. A presentation
 * preference in localStorage, never synced or exported (docs/PART8_2_PLAN.md, section 4).
 */
import { useSyncExternalStore } from 'react'

const KEY = 'sba-onboarding'
const listeners = new Set<() => void>()
let memory: boolean | undefined

export function onboardingClosed(): boolean {
  if (memory !== undefined) return memory
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(KEY) === 'closed'
  } catch {
    return false
  }
}

export function closeOnboarding(): void {
  memory = true
  try {
    localStorage.setItem(KEY, 'closed')
  } catch {
    // Without localStorage the choice lasts until the tab closes.
  }
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useOnboardingClosed(): boolean {
  return useSyncExternalStore(subscribe, onboardingClosed, () => true)
}

/** For tests: forget the in-memory copy. */
export function resetOnboardingCache(): void {
  memory = undefined
}
