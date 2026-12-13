/**
 * The focus layout: lessons and practice sessions without the sidebar on wide screens.
 * A presentation preference in localStorage, never synced or exported (docs/PART8_2_PLAN.md, section 5.6).
 */
import { useSyncExternalStore } from 'react'

const KEY = 'sba-focus'
const listeners = new Set<() => void>()
let memory: boolean | undefined

export function focusLayout(): boolean {
  if (memory !== undefined) return memory
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(KEY) === 'on'
  } catch {
    return false
  }
}

export function setFocusLayout(on: boolean): void {
  memory = on
  try {
    if (on) localStorage.setItem(KEY, 'on')
    else localStorage.removeItem(KEY)
  } catch {
    // Without localStorage the choice lasts until the tab closes.
  }
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useFocusLayout(): boolean {
  return useSyncExternalStore(subscribe, focusLayout, () => false)
}

/** Pages where the focus layout applies: a lesson, and a practice session while it is answered. */
export function isFocusPage(pathname: string): boolean {
  return /^\/(lessons|session)\/[^/]+\/?$/.test(pathname)
}

/** For tests: forget the in-memory copy. */
export function resetFocusCache(): void {
  memory = undefined
}
