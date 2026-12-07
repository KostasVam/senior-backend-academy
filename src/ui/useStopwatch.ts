import { useCallback, useEffect, useRef } from 'react'

/**
 * Measures how long the current item has been on screen in a visible tab.
 * `take()` returns the milliseconds since the last call (or since `key` changed) and resets.
 */
export function useStopwatch(key: string): () => number {
  // Set for real by the effect below, when the item is on screen.
  const state = useRef({ accumulated: 0, since: 0, visible: true })
  useEffect(() => {
    state.current = { accumulated: 0, since: Date.now(), visible: typeof document === 'undefined' || document.visibilityState !== 'hidden' }
    const onVisibility = () => {
      const s = state.current
      const visible = document.visibilityState !== 'hidden'
      if (s.visible && !visible) s.accumulated += Date.now() - s.since
      if (!s.visible && visible) s.since = Date.now()
      s.visible = visible
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [key])
  return useCallback(() => {
    const s = state.current
    const total = s.accumulated + (s.visible ? Date.now() - s.since : 0)
    s.accumulated = 0
    s.since = Date.now()
    return Math.max(0, total)
  }, [])
}
