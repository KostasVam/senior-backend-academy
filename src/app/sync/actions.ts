/**
 * Recovery and deletion as the Settings page calls them (docs/SYNC_ARCHITECTURE.md, section 10).
 * Loaded on demand with the rest of the signed-in code.
 */
import { currentAdapter, emptySnapshot, replaceAllData } from '@/app/store'
import type { Snapshot } from '@/domain/persistence/adapter'
import { mergeSnapshots } from '@/domain/persistence/exportImport'
import { authClient } from './auth'
import * as recovery from './recovery'
import { supabaseRemote, type BackupInfo } from './remote'
import { resolveConflict, type Resolution } from './resolve'
import { exclusive, startScheduler, stopScheduler, syncNow } from './scheduler'
import { signOut } from './session'
import { setSyncStatus } from './status'

function profile(): string {
  const id = currentAdapter().profile
  if (!id) throw new Error('No account profile is open.')
  return id
}

const remote = () => supabaseRemote(authClient())
const empty = (settings: Snapshot['settings']): Snapshot => ({ ...emptySnapshot(), settings: { ...settings } })

export function listBackups(): Promise<BackupInfo[]> {
  return remote().listBackups()
}

export function readBackup(id: string): Promise<recovery.BackupContent> {
  return recovery.readBackup(currentAdapter().adapter, remote(), id)
}

/** Restores a backup as a new cloud revision; this device and then the others follow. */
export async function restoreBackup(id: string): Promise<void> {
  const p = profile()
  await exclusive(p, () => recovery.restoreBackup(currentAdapter().adapter, remote(), id))
  await syncNow()
}

/** Merges a backup into this device's progress; the next sync uploads the result. */
export async function mergeBackup(id: string): Promise<void> {
  const p = profile()
  await exclusive(p, () => recovery.mergeBackup(currentAdapter().adapter, remote(), id, mergeSnapshots))
  await syncNow()
}

/** Resets cloud progress (a new epoch). Sync is off afterwards until the learner turns it on. */
export async function resetCloud(options: { keepBackup: boolean; clearLocal: boolean }): Promise<void> {
  const p = profile()
  stopScheduler()
  await exclusive(p, () => recovery.resetCloud(currentAdapter().adapter, remote(), { ...options, empty }))
  setSyncStatus({ enabled: false, state: 'disabled', conflicts: 0, revision: undefined, message: undefined })
}

/**
 * "Replace" with an imported file in a synced profile: a confirmed cloud reset (keeping a backup),
 * then the file becomes this profile's progress and is uploaded as the new history.
 */
export async function replaceEverywhere(snapshot: Snapshot): Promise<void> {
  await resetCloud({ keepBackup: true, clearLocal: false })
  await replaceAllData(snapshot)
  const outcome = await syncNow({ consent: true })
  if (outcome?.kind === 'up-to-date' || outcome?.kind === 'conflicts') startScheduler()
}

/** Deletes cloud progress and all cloud backups. This device keeps its progress. */
export async function deleteCloudData(): Promise<void> {
  const p = profile()
  stopScheduler()
  await exclusive(p, () => recovery.deleteCloudData(currentAdapter().adapter, remote()))
  setSyncStatus({
    enabled: false,
    state: 'disabled',
    conflicts: 0,
    revision: undefined,
    lastSyncAt: undefined,
    usage: undefined,
    message: undefined,
  })
}

/** Applies the learner's choice for one conflict; the next sync uploads it. */
export async function resolve(key: string, choice: Resolution): Promise<void> {
  const p = profile()
  await exclusive(p, () => resolveConflict(currentAdapter().adapter, key, choice))
  const { sync } = await currentAdapter().adapter.readForSync()
  setSyncStatus({ conflicts: sync.conflicts.length, state: sync.conflicts.length ? 'conflict' : 'pending' })
  if (!sync.conflicts.length) void syncNow()
}

/**
 * Deletes the account with its cloud progress and backups, then returns to the anonymous profile.
 * This device's copy of the account's progress is removed only if the learner asks.
 */
export async function deleteAccount(removeLocalCopy: boolean): Promise<void> {
  stopScheduler()
  await remote().deleteAccount()
  await signOut(removeLocalCopy).catch(async () => {
    // The session ended with the account; leaving the profile is what remains.
    const { leaveAccount } = await import('./account')
    await leaveAccount(removeLocalCopy)
    setSyncStatus({ account: undefined, state: 'local-only', conflicts: 0 })
  })
}
