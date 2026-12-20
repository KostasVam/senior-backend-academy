/**
 * Part 9B (P9B.10): tabs of the same profile tell each other when they changed stored progress,
 * whether or not cloud sync is on. Before, a second tab kept showing what it had loaded until a
 * sync ran (and with sync off, until it was reloaded): after an import or "delete all data" in one
 * tab, the other kept the old progress on screen, and its next settings change wrote its stale
 * settings back over the imported ones.
 *
 * Messages carry the profile and the kind of change only, never data: the other tab reads what
 * is stored. A hidden tab reloads when it is shown again; a visible one shortly after the message.
 */
const CHANNEL = 'sba-store'
const RELOAD_DELAY_MS = 300
const ANNOUNCE_EVERY_MS = 250

export type ChangeKind = 'write' | 'replace'
interface Message {
  profile: string
  kind: ChangeKind
}

let channel: BroadcastChannel | undefined
let announceTimer: ReturnType<typeof setTimeout> | undefined
/** The strongest pending kind per profile: a switch of profile within the interval announces both. */
const pending = new Map<string, ChangeKind>()

const key = (profile: string | undefined) => profile ?? 'local'

/** Tells other tabs that this tab stored a change for the profile. Coalesced: one message per short interval. */
export function announceChange(profile: string | undefined, kind: ChangeKind): void {
  if (!channel) return
  const k = key(profile)
  pending.set(k, pending.get(k) === 'replace' || kind === 'replace' ? 'replace' : 'write')
  if (announceTimer) return
  announceTimer = setTimeout(() => {
    announceTimer = undefined
    for (const [p, kind] of pending) channel?.postMessage({ profile: p, kind } satisfies Message)
    pending.clear()
  }, ANNOUNCE_EVERY_MS)
}

/**
 * Listens for other tabs' changes to the open profile and reloads from storage when they come.
 * Returns a function that stops listening.
 */
export function listenForChanges(options: { profile: () => string | undefined; reload: () => Promise<void> }): () => void {
  if (typeof BroadcastChannel !== 'function' || typeof document === 'undefined') return () => {}
  channel = new BroadcastChannel(CHANNEL)
  let stale = false
  let timer: ReturnType<typeof setTimeout> | undefined
  const reloadSoon = () => {
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      timer = undefined
      stale = false
      void options.reload()
    }, RELOAD_DELAY_MS)
  }
  channel.onmessage = (event: MessageEvent<Message>) => {
    if (event.data?.profile !== key(options.profile())) return
    if (document.visibilityState === 'visible') reloadSoon()
    else stale = true
  }
  // A tab that was hidden reloads as soon as it is shown, without the delay: until then it would
  // write its old settings or stories over the other tab's change (Part 9B review).
  const visible = () => {
    if (stale && document.visibilityState === 'visible') {
      stale = false
      if (timer) clearTimeout(timer)
      timer = undefined
      void options.reload()
    }
  }
  document.addEventListener('visibilitychange', visible)
  return () => {
    document.removeEventListener('visibilitychange', visible)
    channel?.close()
    channel = undefined
    if (timer) clearTimeout(timer)
  }
}
