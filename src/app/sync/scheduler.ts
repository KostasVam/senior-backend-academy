/**
 * When sync runs (docs/SYNC_ARCHITECTURE.md, section 8): after local changes (debounced and
 * coalesced), on start, when the connection returns, when the tab becomes visible, and on request.
 * Study never waits for it: every change is already saved on the device.
 *
 * One tab syncs a profile at a time (Web Locks). Without Web Locks, tabs may both sync; the
 * database's compare-and-swap keeps that safe, at the cost of a wasted round.
 */
import { currentAdapter, reloadFromStorage, showingOtherTabChange, useApp, writesSettled } from '@/app/store'
import { authClient, storedSession } from './auth'
import { afterSyncOutcome } from './coachHook'
import { syncOnce, type SyncOutcome } from './engine'
import { supabaseRemote } from './remote'
import { setSyncStatus } from './status'

/** Wait after the last change before syncing, so a study burst becomes one request. */
export const DEBOUNCE_MS = 30_000
/** Automatic retries after a failure, then the learner is asked. */
export const BACKOFF_MS = [2_000, 4_000, 8_000, 16_000, 32_000]
const CHANNEL = 'sba-sync'

let timer: ReturnType<typeof setTimeout> | undefined
let retries = 0
let started = false
let inTab = false
let stopListening: (() => void) | undefined
let channel: BroadcastChannel | undefined

function schedule(delay: number): void {
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => void syncNow(), delay)
}

/** ±20 % jitter, so devices that failed together do not retry together. */
function jitter(ms: number): number {
  return Math.round(ms * (0.8 + Math.random() * 0.4))
}

/** Starts automatic sync for the open account profile (sync already enabled by the learner). */
export function startScheduler(): void {
  if (started || typeof window === 'undefined') return
  started = true
  const unsubscribe = useApp.subscribe((s, prev) => {
    // Showing what this tab or another tab already stored is not a change to push.
    if (showingOtherTabChange()) return
    const changed =
      s.attempts !== prev.attempts ||
      s.events !== prev.events ||
      s.sessions !== prev.sessions ||
      s.itemState !== prev.itemState ||
      s.designs !== prev.designs ||
      s.projects !== prev.projects ||
      s.stories !== prev.stories ||
      s.settings !== prev.settings
    if (!changed) return
    setSyncStatus({ state: navigator.onLine ? 'pending' : 'offline' })
    schedule(DEBOUNCE_MS)
  })
  const online = () => schedule(0)
  const visible = () => {
    if (document.visibilityState === 'visible') schedule(0)
  }
  window.addEventListener('online', online)
  document.addEventListener('visibilitychange', visible)
  if (typeof BroadcastChannel === 'function') {
    channel = new BroadcastChannel(CHANNEL)
    channel.onmessage = (event: MessageEvent<{ profile?: string }>) => {
      // Another tab applied a sync to this profile: show what is stored now.
      if (event.data.profile && event.data.profile === currentAdapter().profile) void showStored()
    }
  }
  stopListening = () => {
    unsubscribe()
    window.removeEventListener('online', online)
    document.removeEventListener('visibilitychange', visible)
    channel?.close()
    channel = undefined
  }
  schedule(0)
}

/** Stops automatic sync (sign-out, profile switch, sync turned off). A running round finishes. */
export function stopScheduler(): void {
  if (timer) clearTimeout(timer)
  timer = undefined
  stopListening?.()
  stopListening = undefined
  started = false
  retries = 0
}

/**
 * Shows what a sync stored. Only the state change itself is marked as not this tab's own: learner
 * changes made while the stored data is read still schedule a push (Part 9B review).
 */
async function showStored(): Promise<void> {
  await reloadFromStorage({ otherTab: true })
}

/**
 * Runs one sync now. `consent` is the learner's explicit agreement to upload (enabling sync, or
 * continuing after a cloud reset). Returns undefined when another tab is syncing this profile.
 */
export async function syncNow(options: { consent?: boolean } = {}): Promise<SyncOutcome | undefined> {
  const { adapter, profile } = currentAdapter()
  if (!profile) return undefined
  const run = async (): Promise<SyncOutcome> => {
    setSyncStatus({ state: 'syncing' })
    await writesSettled()
    // The request runs as whoever the session belongs to: it must be this profile's account.
    const session = await storedSession()
    if (!session || session.user.id !== profile) return { kind: 'auth-required' }
    const outcome = await syncOnce(adapter, supabaseRemote(authClient()), {
      userId: profile,
      consent: options.consent ?? false,
    })
    // The profile may have been switched while the request ran; then nothing is shown here.
    if (currentAdapter().profile !== profile) return outcome
    if ('applied' in outcome && outcome.applied) {
      await showStored()
      channel?.postMessage({ profile })
    }
    return outcome
  }
  let outcome: SyncOutcome | undefined
  if (typeof navigator !== 'undefined' && navigator.locks) {
    outcome = await navigator.locks.request(`sba-sync:${profile}`, { ifAvailable: true }, async (lock) =>
      lock ? run() : undefined,
    )
  } else if (!inTab) {
    inTab = true
    try {
      outcome = await run()
    } finally {
      inTab = false
    }
  }
  if (outcome && currentAdapter().profile === profile) await report(outcome)
  return outcome
}

/**
 * Runs a recovery step (restore, reset, deletion) while no sync round runs for this profile:
 * waits for the profile's lock, then shows what is stored afterwards.
 */
export async function exclusive<T>(profile: string, step: () => Promise<T>): Promise<T> {
  if (timer) clearTimeout(timer)
  timer = undefined
  const run = async () => {
    await writesSettled()
    try {
      return await step()
    } finally {
      if (currentAdapter().profile === profile) {
        await showStored()
        channel?.postMessage({ profile })
      }
    }
  }
  if (typeof navigator !== 'undefined' && navigator.locks) return navigator.locks.request(`sba-sync:${profile}`, run)
  return run()
}

/** Shows the outcome, and schedules a bounded retry when the service did not answer. */
async function report(outcome: SyncOutcome): Promise<void> {
  if (outcome.kind !== 'retry-later') retries = 0
  switch (outcome.kind) {
    case 'up-to-date': {
      const { generation, sync } = await currentAdapter().adapter.readForSync()
      const pending = sync.meta ? generation !== sync.meta.syncedGeneration : false
      setSyncStatus({
        enabled: true,
        state: pending ? 'pending' : 'up-to-date',
        revision: outcome.revision,
        lastSyncAt: sync.meta?.lastSyncAt,
        usage: sync.meta?.cloud,
        conflicts: 0,
        message: undefined,
      })
      if (pending) schedule(DEBOUNCE_MS)
      // P8.1.2: coach sharing follows a successful sync; it never affects the sync itself.
      const profile = currentAdapter().profile
      if (profile) afterSyncOutcome(outcome, { profile, pending, lastSyncAt: sync.meta?.lastSyncAt })
      return
    }
    case 'conflicts':
      setSyncStatus({
        state: 'conflict',
        conflicts: outcome.count,
        revision: outcome.revision,
        lastSyncAt: Date.now(),
        message: 'Some changes made on different devices need your review. Both versions are kept until you choose.',
      })
      return
    case 'needs-consent':
      setSyncStatus({ state: 'disabled', message: undefined })
      return
    case 'epoch-changed':
      setSyncStatus({
        state: 'reconcile-required',
        message:
          'The cloud progress was reset from another device. Automatic sync has stopped so that this device does not restore what was deleted. Choose what to do in Settings.',
      })
      return
    case 'newer-version':
      setSyncStatus({
        state: 'failed',
        message:
          'The cloud copy was written by a newer version of the Academy. Reload the page to update; until then, this device does not write to the cloud.',
      })
      return
    case 'invalid-remote':
      setSyncStatus({
        state: 'failed',
        message: `The cloud copy could not be read (${outcome.message}). Nothing was changed; your progress is saved on this device.`,
      })
      return
    case 'too-large':
      setSyncStatus({
        state: 'failed',
        message: `The part of your progress the cloud copy keeps in one piece (${Math.round(outcome.bytes / 1024)} KiB) is larger than its limit of 5 MiB, so this device stopped uploading. Nothing was cut: everything stays on this device, and you can export it from Settings.`,
      })
      return
    case 'auth-required':
      setSyncStatus({
        state: 'auth-required',
        message: 'Sign in again to resume syncing. Your progress keeps being saved on this device.',
      })
      return
    case 'retry-later': {
      const offline = typeof navigator !== 'undefined' && !navigator.onLine
      if (retries < BACKOFF_MS.length) {
        schedule(jitter(BACKOFF_MS[retries]!))
        retries++
        setSyncStatus({ state: offline ? 'offline' : 'cloud-unavailable', message: undefined })
      } else {
        setSyncStatus({
          state: 'failed',
          message:
            'Sync did not succeed after several attempts. Your changes are saved on this device; try "Sync now" later.',
        })
      }
      return
    }
  }
}
