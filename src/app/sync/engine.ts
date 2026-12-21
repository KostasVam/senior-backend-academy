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
import {
  buildEnvelope,
  buildHeadEnvelope,
  envelopeBytes,
  newerVersion,
  partIds,
  readEnvelope,
  readManifest,
  migratePart,
  SYNC_FORMAT_PARTS,
  type CloudEnvelope,
} from '@/domain/sync/envelope'
import { partition, type PartBody, type PartRef } from '@/domain/sync/history'
import { sameValue } from '@/domain/sync/canonical'
import { mergeSnapshots3, tombstonesStillApplying, type Conflict, type Tombstone } from '@/domain/sync/merge'
import { splitSettings } from '@/domain/sync/settings'
import { DEFAULT_SETTINGS } from '@/domain/types'
import type { CloudUsage, PendingPush, SyncMeta, SyncRecords } from '@/domain/sync/state'
import { PART_IDS_PER_REQUEST, RemoteError, type Remote, type RemoteSnapshot } from './remote'
import { cacheParts, fetchParts } from './parts'
import { diagnose } from '@/domain/diagnostics'
import { CLOUD_HEAD_LIMIT_BYTES } from '@/domain/sync/size'

/**
 * The largest envelope the database accepts (supabase/migrations: 5 MiB), measured as the database
 * measures it (src/domain/sync/size.ts). With history parts (Part 9B.1) it applies to the head only.
 */
export const MAX_SNAPSHOT_BYTES = CLOUD_HEAD_LIMIT_BYTES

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
    if (error.code === 'data_version_downgrade' || error.code === 'sync_format_downgrade')
      return { kind: 'newer-version', version: DATA_VERSION + 1 }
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
  // Parts the acknowledged head no longer names (or a format 1 head names none) leave the device.
  await adapter.pruneParts(new Set(partIds(envelope)))
  const refs = envelope.history?.parts ?? []
  const usage: CloudUsage = {
    format: envelope.syncFormat,
    headBytes: envelopeBytes(envelope),
    parts: refs.length,
    partBytes: refs.reduce((sum, r) => sum + r.bytes, 0),
  }
  for (;;) {
    const { generation: current } = await adapter.readSyncState()
    const next: SyncMeta = {
      ...meta,
      revision: committed.revision,
      epoch: committed.epoch,
      syncedGeneration: generation,
      lastSyncAt: at,
      cloud: usage,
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
          ![
            'stale_revision',
            'epoch_mismatch',
            'invalid_payload',
            'snapshot_too_large',
            'missing_part',
            'sync_format_downgrade',
          ].includes(
            error.code,
          )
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
    // Part 9B.1: whether the cloud stores history parts. A database without the migration does not,
    // and the client then writes the whole snapshot as before.
    let partsOn = false
    if (remote.parts) {
      try {
        partsOn = await remote.parts.supported()
      } catch (error) {
        return failure(error)
      }
    }
    const epochChangedWithConsent = cloudReplaced
    // A reset cleared the cloud's tombstones; this device's old ones and its base no longer apply.
    const localTombstones = epochChangedWithConsent ? [] : read.sync.tombstones
    // The cloud still holds what this device last acknowledged (its base): nothing to merge.
    const unchangedCloud = !!cloud && !firstSync && cloud.revision === meta.revision && cloud.epoch === meta.epoch
    const localChanged = read.generation !== meta.syncedGeneration
    if (unchangedCloud && !localChanged) {
      const open = read.sync.conflicts.length
      return open
        ? { kind: 'conflicts', count: open, revision: meta.revision, applied }
        : { kind: 'up-to-date', revision: meta.revision, epoch: meta.epoch, applied }
    }

    // A copy from a newer version is refused before any of its parts is fetched or checked.
    const newer = cloud && cloud.payload !== null ? newerVersion(cloud.payload) : undefined
    if (newer !== undefined) return { kind: 'newer-version', version: newer }
    const cloudFormat = (cloud?.payload as { syncFormat?: number } | null | undefined)?.syncFormat
    // Part 9B.1 review: a copy in format 2 is never answered with format 1. When this round could not
    // tell that the database stores parts (its schema cache not yet reloaded, a proxy's 404), it waits.
    if (!partsOn && (cloudFormat ?? 1) >= SYNC_FORMAT_PARTS)
      return { kind: 'retry-later', message: 'The cloud did not confirm that it stores history parts.' }
    const cloudParts = cloud && cloud.payload !== null ? partIds(cloud.payload) : []
    let parts: Map<string, PartBody>
    try {
      parts = await fetchParts(adapter, remote, cloudParts)
    } catch (error) {
      if (error instanceof RemoteError && error.code === 'invalid_payload') {
        // A part the copy named is gone when another device reset or deleted the cloud data after the
        // pull: that is a changed copy, not an unreadable one. The next round finds the new epoch.
        const again = await remote.pull().catch(() => undefined)
        if (again !== undefined && (again?.revision !== cloud?.revision || again?.epoch !== cloud?.epoch))
          return { kind: 'retry-later', message: 'The cloud copy changed while it was read.' }
        return { kind: 'invalid-remote', message: error.message }
      }
      return failure(error)
    }

    let remoteSnapshot: Snapshot | undefined
    let remoteTombstones: Tombstone[] = []
    let keptParts: PartRef[] = []
    if (!cloud || cloud.payload === null) {
      remoteSnapshot = { ...EMPTY, settings: read.snapshot.settings }
    } else if (unchangedCloud) {
      // Part 9B.1: the cloud copy was read and checked when it was acknowledged; only its list of
      // parts is needed now, not the whole history rebuilt and validated again.
      const manifest = readManifest(cloud.payload)
      if (!manifest.ok) return { kind: 'invalid-remote', message: manifest.message }
      keptParts = manifest.parts
    } else {
      const env = readEnvelope(cloud.payload, parts)
      if (!env.ok) {
        if (env.reason === 'invalid') return { kind: 'invalid-remote', message: env.message }
        if (env.reason === 'missing-parts')
          return { kind: 'invalid-remote', message: `history parts are missing (${env.ids.length})` }
        return { kind: 'newer-version', version: env.version }
      }
      remoteSnapshot = env.snapshot
      remoteTombstones = env.tombstones
      keptParts = env.manifest?.parts ?? []
    }

    // 3. Merge. The base is the last acknowledged envelope, only if the cloud is still on its epoch.
    let base: Snapshot | undefined
    if (!unchangedCloud && !firstSync && !epochChangedWithConsent && read.sync.base) {
      // The base's own parts are normally on the device; one that is not (it could not be stored) is
      // downloaded again (Part 9B.1 review). Only one the cloud no longer holds at all makes the merge
      // run without a base; a network failure waits for the next round.
      const baseParts = partIds(read.sync.base).filter((id) => !parts.has(id))
      try {
        for (const [id, body] of await fetchParts(adapter, remote, baseParts)) parts.set(id, body)
      } catch (error) {
        if (!(error instanceof RemoteError && error.code === 'invalid_payload')) return failure(error)
        diagnose('sync-base-part-missing', { parts: baseParts.length })
      }
      const b = readEnvelope(read.sync.base, parts)
      if (b.ok) base = b.snapshot
      else diagnose('sync-base-unreadable', { reason: b.reason })
    }
    const applying = base ? tombstonesStillApplying(localTombstones, remoteTombstones, base) : localTombstones
    const merged =
      unchangedCloud || !remoteSnapshot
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
    const full: Snapshot = { ...merged.snapshot, settings: shared, dataVersion: DATA_VERSION }
    let envelope: CloudEnvelope = buildEnvelope(full, merged.tombstones)
    let sealed: { id: string; body: PartBody }[] = []
    if (partsOn) {
      // Part 9B.1: the parts the cloud holds are kept; settled records not in them are sealed. A history
      // too small for a single part stays in format 1, which v3.10.0 clients still read and write; once
      // the cloud holds a head it stays in format 2 (the database refuses going back).
      // Kept parts sealed at an earlier data version are compared as this version reads them.
      const keptBodies = new Map(parts)
      for (const r of keptParts) {
        const b = parts.get(r.id)
        if (b && b.dataVersion < DATA_VERSION) keptBodies.set(r.id, migratePart(b, DATA_VERSION))
      }
      const split = await partition(full as unknown as Parameters<typeof partition>[0], keptParts, keptBodies)
      if (split.manifest.parts.length || (cloudFormat ?? 1) >= SYNC_FORMAT_PARTS) {
        sealed = split.sealed.map((p) => ({ id: p.ref.id, body: p.body }))
        envelope = buildHeadEnvelope(
          full,
          merged.tombstones,
          split.head as Pick<Snapshot, 'attempts' | 'events' | 'sessions'>,
          split.manifest,
        )
      }
    }
    const bytes = envelopeBytes(envelope)

    // 4. Apply locally, only if no learner write happened meanwhile.
    const expectedRevision = cloud?.revision ?? 0
    const expectedEpoch = cloud?.epoch ?? 0
    const opId = newOpId()
    const pending: PendingPush = { opId, expectedRevision, expectedEpoch, generation: read.generation, envelope }
    if (merged.conflicts.length) pending.backupReason = 'before-conflict'
    // The first head over a whole-snapshot copy: the database keeps that copy as a backup.
    else if (envelope.syncFormat === SYNC_FORMAT_PARTS && cloudFormat !== undefined && cloudFormat < SYNC_FORMAT_PARTS)
      pending.backupReason = 'before-format-change'
    const changesLocal = !unchangedCloud
    const patch: Partial<SyncRecords> = { tombstones: merged.tombstones, conflicts, meta }
    if (bytes <= MAX_SNAPSHOT_BYTES) patch.pending = pending
    // New parts are stored on the device before anything names them.
    if (sealed.length && bytes <= MAX_SNAPSHOT_BYTES) await cacheParts(adapter, sealed)
    const ok = await adapter.commitSync(read.generation, patch, changesLocal ? merged.snapshot : undefined)
    if (!ok) continue
    applied = applied || changesLocal
    if (bytes > MAX_SNAPSHOT_BYTES) {
      diagnose('sync-too-large', { bytes, limit: MAX_SNAPSHOT_BYTES })
      return { kind: 'too-large', bytes }
    }

    // 5. Push with compare-and-swap, unless the cloud already holds exactly this.
    if (cloud && sameValue(envelope, cloud.payload)) {
      await adapter.commitSync((await adapter.readSyncState()).generation, { pending: undefined })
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
      // Parts first: the database refuses a head that names a part it does not hold.
      // Parts already in the cloud (an earlier upload of this round was interrupted) are not sent again.
      const held = new Set<string>()
      for (let i = 0; i < sealed.length; i += PART_IDS_PER_REQUEST)
        for (const id of await remote.parts!.held(sealed.slice(i, i + PART_IDS_PER_REQUEST).map((p) => p.id))) held.add(id)
      for (const p of sealed) if (!held.has(p.id)) await remote.parts!.put(p.id, p.body)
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
      if (error instanceof RemoteError && (error.code === 'stale_revision' || error.code === 'missing_part')) {
        // Another device wrote first: not committed, so drop the pending push and merge again.
        const again = await adapter.readSyncState()
        await adapter.commitSync(again.generation, { pending: undefined })
        continue
      }
      if (error instanceof RemoteError && error.code === 'epoch_mismatch') {
        const again = await adapter.readSyncState()
        await adapter.commitSync(again.generation, {
          pending: undefined,
          meta: { ...meta, epochMismatch: expectedEpoch + 1 },
        })
        return { kind: 'epoch-changed', remoteEpoch: expectedEpoch + 1 }
      }
      if (error instanceof RemoteError && error.code === 'snapshot_too_large') {
        const again = await adapter.readSyncState()
        await adapter.commitSync(again.generation, { pending: undefined })
        return { kind: 'too-large', bytes }
      }
      // Unknown outcome (network): the pending push stays and is retried with the same id.
      return failure(error)
    }
  }
  return { kind: 'retry-later', message: 'Other devices kept changing the cloud copy; trying again later.' }
}
