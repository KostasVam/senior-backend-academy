import { useEffect, useLayoutEffect, useRef } from 'react'

export type Hotkeys = Record<string, (event: KeyboardEvent) => void>

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true
  if (target instanceof HTMLInputElement) return !['radio', 'checkbox', 'button', 'submit'].includes(target.type)
  return false
}

/**
 * Page-level keyboard shortcuts. Keys are matched case-insensitively
 * ("n", "enter", "arrowright", "?"); prefix with "mod+" for Ctrl or Cmd.
 * Plain keys are ignored while the user is typing in a field.
 */
export function useHotkeys(hotkeys: Hotkeys, enabled = true): void {
  const ref = useRef(hotkeys)
  // The handlers change every render; keep the latest without re-subscribing.
  useLayoutEffect(() => {
    ref.current = hotkeys
  })
  useEffect(() => {
    if (!enabled) return
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey) return
      const mod = event.ctrlKey || event.metaKey
      const key = event.key.toLowerCase()
      const handler = mod ? ref.current[`mod+${key}`] : isTyping(event.target) ? undefined : ref.current[key]
      if (handler) {
        handler(event)
        event.preventDefault()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [enabled])
}
