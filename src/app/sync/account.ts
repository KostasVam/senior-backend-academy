/**
 * Local profiles and accounts (docs/SYNC_ARCHITECTURE.md, section 4). Profiles are never merged
 * automatically: the learner chooses, on the first sign-in on a device, whether this device's
 * local progress joins the account. The anonymous profile is kept in every case.
 *
 * No Supabase import: this module works on identities the auth module has already verified.
 */
import { deleteDB } from 'idb'
import { currentAdapter, openProfile, writesSettled } from '@/app/store'
import { DATA_VERSION, type Snapshot } from '@/domain/persistence/adapter'
import { databaseName, IndexedDbAdapter } from '@/domain/persistence/idb'
import { mergeSnapshots3 } from '@/domain/sync/merge'
import { readProfiles, writeProfiles, type ProfileAccount } from '../profile'

export type FirstSignInChoice = 'link' | 'separate'

/** True when this account already has a local profile on this device. */
export function isKnownAccount(id: string): boolean {
  return readProfiles().accounts.some((a) => a.id === id)
}

function isEmpty(s: Snapshot): boolean {
  return (
    !s.attempts.length &&
    !s.events.length &&
    !s.sessions.length &&
    !s.itemState.length &&
    !s.designs.length &&
    !s.projects.length &&
    !s.stories.length
  )
}

/** What the anonymous profile holds, for the first sign-in summary. */
export async function anonymousSummary(): Promise<{
  attempts: number
  events: number
  workspaces: number
  empty: boolean
}> {
  const { snapshot } = await readProfile(undefined)
  return {
    attempts: snapshot.attempts.length,
    events: snapshot.events.length,
    workspaces: snapshot.designs.length + snapshot.projects.length,
    empty: isEmpty(snapshot),
  }
}

/** Reads a profile's data and sync state, from the open adapter when it is that profile. */
async function readProfile(profile: string | undefined) {
  const open = currentAdapter()
  if (open.profile === profile) {
    await writesSettled()
    return open.adapter.readForSync()
  }
  const db = await IndexedDbAdapter.open(databaseName(profile))
  try {
    return await db.readForSync()
  } finally {
    db.close()
  }
}

/**
 * Opens the account's profile on this device, remembering the account. With 'link', this device's
 * anonymous progress is copied into the account's profile first (merged by the sync rules if the
 * profile already holds data); it reaches the cloud only after the learner consents to upload.
 */
export async function adoptAccount(account: ProfileAccount, choice: FirstSignInChoice): Promise<void> {
  if (choice === 'link') {
    const from = await readProfile(undefined)
    const target = await IndexedDbAdapter.open(databaseName(account.id))
    try {
      const existing = await target.readForSync()
      if (isEmpty(existing.snapshot)) {
        await target.commitSync(
          existing.generation,
          { tombstones: from.sync.tombstones },
          { ...from.snapshot, dataVersion: DATA_VERSION },
        )
      } else {
        const merged = mergeSnapshots3({
          base: undefined,
          local: existing.snapshot,
          remote: from.snapshot,
          localTombstones: existing.sync.tombstones,
          remoteTombstones: from.sync.tombstones,
        })
        await target.commitSync(
          existing.generation,
          { tombstones: merged.tombstones, conflicts: [...existing.sync.conflicts, ...merged.conflicts] },
          merged.snapshot,
        )
      }
    } finally {
      target.close()
    }
  }
  const record = readProfiles()
  if (!record.accounts.some((a) => a.id === account.id)) record.accounts.push(account)
  record.active = account.id
  writeProfiles(record)
  await openProfile(account.id)
}

/** Opens a known account's profile (a returning sign-in on this device). */
export async function resumeAccount(id: string): Promise<void> {
  const record = readProfiles()
  if (!record.accounts.some((a) => a.id === id)) throw new Error('This account has no profile on this device.')
  record.active = id
  writeProfiles(record)
  await openProfile(id)
}

/**
 * Leaves the account's profile for the anonymous one. The account's local copy is kept unless the
 * learner chose to remove it; the cloud copy is never touched here.
 */
export async function leaveAccount(removeLocalCopy: boolean): Promise<void> {
  const record = readProfiles()
  const leaving = record.active ?? currentAdapter().profile
  delete record.active
  if (removeLocalCopy && leaving) record.accounts = record.accounts.filter((a) => a.id !== leaving)
  writeProfiles(record)
  await openProfile(undefined)
  if (removeLocalCopy && leaving) await deleteDB(databaseName(leaving))
}
