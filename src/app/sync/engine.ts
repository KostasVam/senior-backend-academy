/**
 * One sync round (docs/SYNC_ARCHITECTURE.md, section 8): pull, three-way merge against the last
 * acknowledged base, apply locally under the generation check, then a compare-and-swap push.
 *
 * Correctness does not depend on a lock: two tabs or devices pushing at once cannot overwrite each
 * other, because the database accepts a write only from the revision it expects; the loser pulls
 * and merges again. Locks (scheduler.ts) only avoid wasted work.
 *
 * No React and no Supabase import: the adapter and the remote are passed in.
 */
import { DATA_VERSION, type PersistenceAdapter, type Snapshot } from '@/domain/persistence/adapter'
import { buildEnvelope, envelopeBytes, readEnvelope, type CloudEnvelope } from '@/domain/sync/envelope'
import { sameValue } from '@/domain/sync/canonical'
import { mergeSnapshots3, tombstonesStillApplying, type Conflict, type Tombstone } from '@/domain/sync/merge'
import { splitSettings } from '@/domain/sync/settings'
import { DEFAULT_SETTINGS } from '@/domain/types'
import type { PendingPush, SyncMeta, SyncRecords } from '@/domain/sync/state'
import { RemoteError, type Remote, type RemoteSnapshot } from './remote'
import { diagnose } from '@/domain/diagnostics'

/** The largest envelope the database accepts (supabase/migrations: 5 MiB). */
export const MAX_SNAPSHOT_BYTES = 5 * 1024 * 1024

export type SyncOutcome =
  | { kind: 'up-to-date'; revision: number; epoch: number; applied: boolean }
  | { kind: 'conflicts'; count: number; revision: number; applied: boolean }
  /** Sync has never run for this profile and the learner has not agreed to upload. */
  | { kind: 'needs-consent' }
  /** The cloud was reset (new epoch) after this device last synced: automatic sync stops. */
  | { kind: 'epoch-changed'; remoteEpoch: number }
  /** The cloud holds data from a newer version of the app: this one must not write. */
  | { kind: 'newer-version'; version: number }
  | { kind: 'invalid-remote'; message: string }
  | { kind: 'too-large'; bytes: number }
  | { kind: 'auth-required' }
  /** The service did not answer; pending changes stay on the device. */
  | { kind: 'retry-later'; message: string }

export interface SyncOptions {
  /** The signed-in user. A profile that belongs to someone else is never pushed. */
  userId: string
  /** The learner agreed to upload this profile (first sync, or after an epoch change). */
  consent?: boolean
  newOpId?: () => string
  now?: () => number
  /** Rounds before giving up on a contended revision. */
  maxRounds?: number
}

const EMPTY: Omit<Snapshot, 'settings'> = {
  dataVersion: DATA_VERSION,
  attempts: [],
  sessions: [],
  itemState: [],
  designs: [],
  stories: [],
  events: [],
  projects: [],
}

function failure(error: unknown): SyncOutcome {
  if (error instanceof RemoteError) {
    if (error.code === 'auth') return { kind: 'auth-required' }
    if (error.code === 'network') return { kind: 'retry-later', message: error.message }
    if (error.code === 'data_version_downgrade') return { kind: 'newer-version', version: DATA_VERSION + 1 }
  }
  return { kind: 'retry-later', message: error instanceof Error ? error.message : String(error) }
}

/** Open conflicts by key: a new conflict about the same record replaces the older one. */
function combineConflicts(open: readonly Conflict[], found: readonly Conflict[]): Conflict[] {
  const byKey = new Map(open.map((c) => [c.key, c]))
  for (const c of found) byKey.set(c.key, c)
  return [...byKey.values()]
}

/** Records the outcome of a push that the database committed. */
async function acknowledge(
  adapter: PersistenceAdapter,
  meta: SyncMeta,
  committed: { revision: number; epoch: number },
  envelope: CloudEnvelope,
  generation: number,
  at: number,
): Promise<void> {
  for (;;) {
    const { generation: current } = await adapter.readForSync()
    const next: SyncMeta = {
      ...meta,
      revision: committed.revision,
      epoch: committed.epoch,
      syncedGeneration: generation,
      lastSyncAt: at,
    }
    delete next.epochMismatch
    if (await adapter.commitSync(current, { meta: next, base: envelope, pending: undefined })) return
  }
}

export async function syncOnce(
  adapter: PersistenceAdapter,
  remote: Remote,
  options: SyncOptions,
): Promise<SyncOutcome> {
  const newOpId = options.newOpId ?? (() => crypto.randomUUID())
  const now = options.now ?? Date.now
  const maxRounds = options.maxRounds ?? 4
  let applied = false

  for (let round = 0; round < maxRounds; round++) {
    const read = await adapter.readForSync()
    let meta = read.sync.meta
    if (meta && meta.userId !== options.userId) return { kind: 'auth-required' }
    if (!meta?.enabled) {
      if (!options.consent) return { kind: 'needs-consent' }
      meta = { userId: options.userId, enabled: true, revision: 0, epoch: 0, syncedGeneration: -1 }
    }
    if (meta.epochMismatch !== undefined && !options.consent)
      return { kind: 'epoch-changed', remoteEpoch: meta.epochMismatch }

    // 1. A push whose response was lost: retry it with the same id and payload.
    if (read.sync.pending) {
      const p: PendingPush = read.sync.pending
      try {
        const committed = await remote.push({
          expectedRevision: p.expectedRevision,
          expectedEpoch: p.expectedEpoch,
          opId: p.opId,
          envelope: p.envelope,
          backupReason: p.backupReason,
        })
        await acknowledge(adapter, meta, committed, p.envelope, p.generation, now())
        continue
      } catch (error) {
        if (
          !(error instanceof RemoteError) ||
          !['stale_revision', 'epoch_mismatch', 'invalid_payload', 'snapshot_too_large'].includes(error.code)
        )
          return failure(error)
        // Not committed: drop it; this round merges and pushes afresh.
        await adapter.commitSync(read.generation, { pending: undefined })
        continue
      }
    }

    // 2. Pull.
    let cloud: RemoteSnapshot | null
    try {
      cloud = await remote.pull()
    } catch (error) {
      return failure(error)
    }
    const firstSync = meta.revision === 0
    // The cloud copy was reset (a new epoch) or deleted (no row) after this device last synced.
    // Merging against the old base would read that as "everything was deleted there", so stop.
    const cloudReplaced = !firstSync && (cloud ? cloud.epoch !== meta.epoch : true)
    if (cloudReplaced && !options.consent) {
      const remoteEpoch = cloud?.epoch ?? 0
      await adapter.commitSync(read.generation, { meta: { ...meta, epochMismatch: remoteEpoch } })
      return { kind: 'epoch-changed', remoteEpoch }
    }
    let remoteSnapshot: Snapshot
    let remoteTombstones: Tombstone[] = []
    if (!cloud || cloud.payload === null) {
      remoteSnapshot = { ...EMPTY, settings: read.snapshot.settings }
    } else {
      const env = readEnvelope(cloud.payload)
      if (!env.ok) {
        if (env.reason === 'invalid') return { kind: 'invalid-remote', message: env.message }
        return { kind: 'newer-version', version: env.version }
      }
      remoteSnapshot = env.snapshot
      remoteTombstones = env.tombstones
    }
    const epochChangedWithConsent = cloudReplaced
    // A reset cleared the cloud's tombstones; this device's old ones and its base no longer apply.
    const localTombstones = epochChangedWithConsent ? [] : read.sync.tombstones

    // 3. Merge. The base is the last acknowledged envelope, only if the cloud is still on its epoch.
    let base: Snapshot | undefined
    if (!firstSync && !epochChangedWithConsent && read.sync.base) {
      const b = readEnvelope(read.sync.base)
      if (b.ok) base = b.snapshot
    }
    const applying = base ? tombstonesStillApplying(localTombstones, remoteTombstones, base) : localTombstones
    const unchangedCloud = !!cloud && !firstSync && cloud.revision === meta.revision && cloud.epoch === meta.epoch
    const localChanged = read.generation !== meta.syncedGeneration
    if (unchangedCloud && !localChanged) {
      const open = read.sync.conflicts.length
      return open
        ? { kind: 'conflicts', count: open, revision: meta.revision, applied }
        : { kind: 'up-to-date', revision: meta.revision, epoch: meta.epoch, applied }
    }
    const merged = unchangedCloud
      ? { snapshot: read.snapshot, tombstones: read.sync.tombstones, conflicts: [] as Conflict[] }
      : mergeSnapshots3({
          base,
          local: read.snapshot,
          remote: remoteSnapshot,
          localTombstones: applying,
          remoteTombstones,
        })
    const conflicts = combineConflicts(read.sync.conflicts, merged.conflicts)
    // Device settings (theme, last export) stay on the device: the cloud copy carries shared ones only.
    const shared = { ...DEFAULT_SETTINGS, ...splitSettings(merged.snapshot.settings).shared }
    const envelope = buildEnvelope(
      { ...merged.snapshot, settings: shared, dataVersion: DATA_VERSION },
      merged.tombstones,
    )
    const bytes = envelopeBytes(envelope)

    // 4. Apply locally, only if no learner write happened meanwhile.
    const expectedRevision = cloud?.revision ?? 0
    const expectedEpoch = cloud?.epoch ?? 0
    const opId = newOpId()
    const pending: PendingPush = { opId, expectedRevision, expectedEpoch, generation: read.generation, envelope }
    if (merged.conflicts.length) pending.backupReason = 'before-conflict'
    const changesLocal = !unchangedCloud
    const patch: Partial<SyncRecords> = { tombstones: merged.tombstones, conflicts, meta }
    if (bytes <= MAX_SNAPSHOT_BYTES) patch.pending = pending
    const ok = await adapter.commitSync(read.generation, patch, changesLocal ? merged.snapshot : undefined)
    if (!ok) continue
    applied = applied || changesLocal
    if (bytes > MAX_SNAPSHOT_BYTES) {
      diagnose('sync-too-large', { bytes, limit: MAX_SNAPSHOT_BYTES })
      return { kind: 'too-large', bytes }
    }

    // 5. Push with compare-and-swap, unless the cloud already holds exactly this.
    if (cloud && sameValue(envelope, cloud.payload)) {
      await adapter.commitSync((await adapter.readForSync()).generation, { pending: undefined })
      await acknowledge(
        adapter,
        meta,
        { revision: cloud.revision, epoch: cloud.epoch },
        envelope,
        read.generation,
        now(),
      )
      return conflicts.length
        ? { kind: 'conflicts', count: conflicts.length, revision: cloud.revision, applied }
        : { kind: 'up-to-date', revision: cloud.revision, epoch: cloud.epoch, applied }
    }
    try {
      const committed = await remote.push({
        expectedRevision,
        expectedEpoch,
        opId,
        envelope,
        backupReason: pending.backupReason,
      })
      await acknowledge(adapter, meta, committed, envelope, read.generation, now())
      return conflicts.length
        ? { kind: 'conflicts', count: conflicts.length, revision: committed.revision, applied }
        : { kind: 'up-to-date', revision: committed.revision, epoch: committed.epoch, applied }
    } catch (error) {
      if (error instanceof RemoteError && error.code === 'stale_revision') {
        // Another device wrote first: not committed, so drop the pending push and merge again.
        const again = await adapter.readForSync()
        await adapter.commitSync(again.generation, { pending: undefined })
        continue
      }
      if (error instanceof RemoteError && error.code === 'epoch_mismatch') {
        const again = await adapter.readForSync()
        await adapter.commitSync(again.generation, {
          pending: undefined,
          meta: { ...meta, epochMismatch: expectedEpoch + 1 },
        })
        return { kind: 'epoch-changed', remoteEpoch: expectedEpoch + 1 }
      }
      if (error instanceof RemoteError && error.code === 'snapshot_too_large') {
        const again = await adapter.readForSync()
        await adapter.commitSync(again.generation, { pending: undefined })
        return { kind: 'too-large', bytes }
      }
      // Unknown outcome (network): the pending push stays and is retried with the same id.
      return failure(error)
    }
  }
  return { kind: 'retry-later', message: 'Other devices kept changing the cloud copy; trying again later.' }
}
