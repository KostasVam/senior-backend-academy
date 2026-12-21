/**
 * Cloud backups, restore, reset and deletion (docs/SYNC_ARCHITECTURE.md, section 10). Each
 * destructive step keeps a copy first: the database backs up the cloud snapshot, and the device
 * stores its own snapshot in the local backup store before anything local is replaced.
 *
 * Raw learning history is never discarded by a restore: attempts and events recorded after the
 * backup are kept (the merge rules treat them as append-only). Only a reset removes them, and
 * only with the learner's confirmation.
 *
 * No React and no Supabase import here: the adapter and the remote are passed in.
 */
import { DATA_VERSION, type PersistenceAdapter, type Snapshot } from '@/domain/persistence/adapter'
import { partIds, readEnvelope, type CloudEnvelope } from '@/domain/sync/envelope'
import { splitSettings } from '@/domain/sync/settings'
import type { SyncMeta } from '@/domain/sync/state'
import { RemoteError, type RecoveryRemote } from './remote'
import { fetchParts } from './parts'

export interface BackupContent {
  snapshot: Snapshot
  createdAt: string
  revision: number
}

/**
 * A backup's content, readable by this version of the app (or an explanation why not). A backup in
 * format 2 names history parts (Part 9B.1): they are read from this device or downloaded and checked.
 */
export async function readBackup(adapter: PersistenceAdapter, remote: RecoveryRemote, id: string): Promise<BackupContent> {
  const { info, payload } = await remote.getBackup(id)
  const parts = await fetchParts(adapter, remote, partIds(payload))
  const env = readEnvelope(payload, parts)
  if (!env.ok) {
    throw new RemoteError(
      'invalid_payload',
      env.reason === 'invalid'
        ? `The backup could not be read: ${env.message}`
        : env.reason === 'missing-parts'
          ? 'The backup names history parts that are not in the cloud any more.'
          : 'The backup was written by a newer version of the Academy.',
    )
  }
  return { snapshot: env.snapshot, createdAt: info.createdAt, revision: info.revision }
}

/** Keeps this device's own settings (theme, last export) when shared data comes from the cloud. */
function withDeviceSettings(incoming: Snapshot, local: Snapshot): Snapshot {
  const { device } = splitSettings(local.settings)
  const { shared } = splitSettings(incoming.settings)
  return { ...incoming, settings: { ...local.settings, ...device, ...shared } }
}

/** The backup's records, plus every attempt and event recorded here that the backup lacks. */
export function restoredSnapshot(backup: Snapshot, local: Snapshot): Snapshot {
  const ids = (list: readonly { id: string }[]) => new Set(list.map((r) => r.id))
  const attempts = ids(backup.attempts)
  const events = ids(backup.events)
  return withDeviceSettings(
    {
      ...backup,
      dataVersion: DATA_VERSION,
      attempts: [...backup.attempts, ...local.attempts.filter((a) => !attempts.has(a.id))],
      events: [...backup.events, ...local.events.filter((e) => !events.has(e.id))],
    },
    local,
  )
}

async function meta(adapter: PersistenceAdapter): Promise<SyncMeta> {
  const { sync } = await adapter.readForSync()
  if (!sync.meta) throw new Error('Cloud sync has not been set up for this profile.')
  return sync.meta
}

/** Applies a local change of sync state, retrying if the learner wrote meanwhile. */
async function commitLocal(
  adapter: PersistenceAdapter,
  build: (current: { snapshot: Snapshot; meta: SyncMeta }) => {
    patch: Parameters<PersistenceAdapter['commitSync']>[1]
    snapshot?: Snapshot
  },
): Promise<void> {
  for (;;) {
    const read = await adapter.readForSync()
    if (!read.sync.meta) throw new Error('Cloud sync has not been set up for this profile.')
    const { patch, snapshot } = build({ snapshot: read.snapshot, meta: read.sync.meta })
    if (await adapter.commitSync(read.generation, patch, snapshot)) return
  }
}

/**
 * Restores a cloud backup as a new revision. The cloud backs up its current snapshot first, and
 * this device keeps a local copy of its own. Other devices receive the restore on their next sync.
 */
export async function restoreBackup(
  adapter: PersistenceAdapter,
  remote: RecoveryRemote,
  id: string,
  opId: string = crypto.randomUUID(),
): Promise<{ revision: number }> {
  const before = await adapter.readForSync()
  await meta(adapter)
  const backup = await readBackup(adapter, remote, id)
  await adapter.backup(before.snapshot)
  const current = await remote.pull()
  const committed = await remote.restoreBackup(id, current?.revision ?? 0, opId).catch((error: unknown) => {
    // Part 9B.1 review: the database keeps a copy in history parts from going back to one snapshot,
    // which a v3.10.0 device could then overwrite. Merging that backup into this device still works.
    if (error instanceof RemoteError && error.code === 'sync_format_downgrade')
      throw new RemoteError(
        'sync_format_downgrade',
        'This backup was made before your history was stored in parts, so it cannot replace the cloud copy. Use “Merge into this device” to bring back anything it holds.',
      )
    throw error
  })
  const restoredCloud = await remote.pull()
  const env = readEnvelope(restoredCloud?.payload, await fetchParts(adapter, remote, partIds(restoredCloud?.payload)))
  await commitLocal(adapter, ({ snapshot, meta: m }) => {
    const next: SyncMeta = { ...m, revision: committed.revision, epoch: committed.epoch, syncedGeneration: -1 }
    delete next.epochMismatch
    return {
      // syncedGeneration -1: the attempts kept from this device are pushed on the next round.
      patch: {
        meta: next,
        base: restoredCloud?.payload as CloudEnvelope,
        tombstones: env.ok ? env.tombstones : [],
        conflicts: [],
        pending: undefined,
      },
      snapshot: restoredSnapshot(backup.snapshot, snapshot),
    }
  })
  return { revision: committed.revision }
}

/**
 * Merges a backup into this device's progress, without replacing anything: the backup is a third
 * history, merged by the usual rules with no common base. The next sync uploads the result.
 */
export async function mergeBackup(
  adapter: PersistenceAdapter,
  remote: RecoveryRemote,
  id: string,
  merge: (local: Snapshot, backup: Snapshot) => Snapshot,
): Promise<void> {
  const backup = await readBackup(adapter, remote, id)
  await adapter.backup((await adapter.readForSync()).snapshot)
  await commitLocal(adapter, ({ snapshot, meta: m }) => ({
    patch: { meta: { ...m, syncedGeneration: -1 } },
    snapshot: withDeviceSettings(merge(snapshot, backup.snapshot), snapshot),
  }))
}

/**
 * Resets the cloud progress: a new epoch, so every other device stops syncing automatically
 * instead of uploading the old history again. Sync is turned off on this device; the learner
 * turns it on again to upload what this device keeps. With `clearLocal`, this device's progress
 * is emptied too (settings are kept), after a local backup.
 */
export async function resetCloud(
  adapter: PersistenceAdapter,
  remote: RecoveryRemote,
  options: { keepBackup: boolean; clearLocal: boolean; empty: (settings: Snapshot['settings']) => Snapshot },
): Promise<{ epoch: number }> {
  await meta(adapter)
  const current = await remote.pull()
  if (!current) throw new RemoteError('nothing_to_reset', 'There is no cloud progress to reset.')
  const before = await adapter.readForSync()
  if (options.clearLocal) await adapter.backup(before.snapshot)
  const committed = await remote.resetProgress(current.epoch, options.keepBackup)
  await commitLocal(adapter, ({ snapshot, meta: m }) => {
    const next: SyncMeta = {
      ...m,
      enabled: false,
      revision: committed.revision,
      epoch: committed.epoch,
      syncedGeneration: -1,
    }
    delete next.epochMismatch
    const result: { patch: Parameters<PersistenceAdapter['commitSync']>[1]; snapshot?: Snapshot } = {
      patch: { meta: next, base: undefined, tombstones: [], conflicts: [], pending: undefined },
    }
    if (options.clearLocal) result.snapshot = options.empty(snapshot.settings)
    return result
  })
  return { epoch: committed.epoch }
}

/** Deletes the cloud progress and every cloud backup. This device's progress is kept. */
export async function deleteCloudData(adapter: PersistenceAdapter, remote: RecoveryRemote): Promise<void> {
  await remote.deleteCloudData()
  await commitLocal(adapter, ({ meta: m }) => ({
    patch: {
      meta: { userId: m.userId, enabled: false, revision: 0, epoch: 0, syncedGeneration: -1 },
      base: undefined,
      conflicts: [],
      pending: undefined,
    },
  }))
}
