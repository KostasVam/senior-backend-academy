/**
 * Sharing the coach context with the learner's AI connector (Part 8.1, P8.1.2): what the Coach page
 * shows, and the small per-profile record of the last share. Plain state only: no Supabase client
 * and no context builder, so the sync code can ask `needsCoachWork` without loading either.
 *
 * The record lives in localStorage under `sba-coach-share:<profile>`: the last revision shared from
 * this device and when, and whether a deletion still has to reach the cloud.
 */
import { create } from 'zustand'
import { useApp } from '@/app/store'
import { useSyncStatus } from '@/app/sync/status'

export type ShareState =
  /** Nothing in progress. */
  | 'idle'
  /** Sharing is on; the summary is shared after the next successful sync. */
  | 'waiting'
  | 'sharing'
  | 'shared'
  /** The last share failed; the message says why and whether it is retried. */
  | 'failed'
  | 'removing'
  /** Turning sharing off could not delete the stored summary yet; retried after the next sync. */
  | 'remove-failed'

export interface ShareRecord {
  revision: number
  at: number
  bytes: number
}

export interface StoredShare {
  last?: ShareRecord
  /** Sharing was turned off but the stored summary was not deleted yet. */
  pendingDelete?: boolean
}

export interface ShareStatus {
  state: ShareState
  last?: ShareRecord
  message?: string
}

const key = (profile: string) => `sba-coach-share:${profile}`

export function readShareRecord(profile: string | undefined): StoredShare {
  if (!profile || typeof localStorage === 'undefined') return {}
  try {
    const value = JSON.parse(localStorage.getItem(key(profile)) ?? '{}') as StoredShare
    const last = value.last
    const valid = last && Number.isSafeInteger(last.revision) && Number.isFinite(last.at) && Number.isFinite(last.bytes)
    return {
      ...(valid ? { last } : {}),
      ...(value.pendingDelete === true ? { pendingDelete: true } : {}),
    }
  } catch {
    return {}
  }
}

export function writeShareRecord(profile: string, record: StoredShare): void {
  if (typeof localStorage === 'undefined') return
  try {
    if (!record.last && !record.pendingDelete) localStorage.removeItem(key(profile))
    else localStorage.setItem(key(profile), JSON.stringify(record))
  } catch {
    // Storage refused: the status line falls back to "not shared"; sharing itself is unaffected.
  }
}

export const useCoachShare = create<ShareStatus>(() => ({ state: 'idle' }))

export type ShareStatusPatch = { [K in keyof ShareStatus]?: ShareStatus[K] | undefined }

export function setCoachShare(patch: ShareStatusPatch): void {
  useCoachShare.setState(patch as Partial<ShareStatus>)
}

/** Shows the open profile's stored record (on opening the Coach page or switching profile). */
export function loadCoachShare(profile: string | undefined): void {
  const stored = readShareRecord(profile)
  const current = useCoachShare.getState()
  if (current.state === 'sharing' || current.state === 'removing') return
  setCoachShare({
    last: stored.last,
    state: stored.pendingDelete ? 'remove-failed' : current.state === 'remove-failed' ? 'idle' : current.state,
    ...(stored.pendingDelete
      ? { message: 'The shared summary has not been deleted from the cloud yet. It is deleted at the next sync.' }
      : {}),
  })
}

/** The learner switched sharing on (device setting). */
export function sharingChosen(): boolean {
  return useApp.getState().settings.coach?.shareWithConnector === true
}

/** Sharing applies: chosen, and cloud sync is configured and on for a signed-in profile. */
export function sharingActive(): boolean {
  const sync = useSyncStatus.getState()
  return sharingChosen() && sync.available && !!sync.account && sync.enabled === true
}

/** Whether a finished sync has anything to do for coach sharing: a share, or a deletion still owed. */
export function needsCoachWork(profile: string | undefined): boolean {
  return sharingChosen() || readShareRecord(profile).pendingDelete === true
}
