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
  partIds,
  readEnvelope,
  SYNC_FORMAT_PARTS,
  type CloudEnvelope,
} from '@/domain/sync/envelope'
import { partition, verifyPart, type PartBody, type PartRef } from '@/domain/sync/history'
import { sameValue } from '@/domain/sync/canonical'
import { mergeSnapshots3, tombstonesStillApplying, type Conflict, type Tombstone } from '@/domain/sync/merge'
import { splitSettings } from '@/domain/sync/settings'
import { DEFAULT_SETTINGS } from '@/domain/types'
import type { PendingPush, SyncMeta, SyncRecords } from '@/domain/sync/state'
import { PARTS_PER_REQUEST, RemoteError, type Remote, type RemoteSnapshot } from './remote'
import { diagnose } from '@/domain/diagnostics'

/**
 * The largest envelope the database accepts (supabase/migrations: 5 MiB), measured as the database
 * measures it (src/domain/sync/size.ts). With history parts (Part 9B.1) it applies to the head only.
 */
export const MAX_SNAPSHOT_BYTES = 5 * 1024 * 1024
/** Above this share of the limit the head is reported as close to it (Settings, storage status). */
export const NEAR_LIMIT_SHARE = 0.7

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

/** What the last successful push wrote: shown as the storage status (Settings). */
export interface SyncStorage {
  format: number
  /** The head (format 2) or the whole envelope (format 1), as the database measures it. */
  headBytes: number
  parts: number
  partBytes: number
}

type PartsRead = { ok: true; parts: Map<string, PartBody> } | { ok: false; outcome: SyncOutcome }

/**
 * The bodies of the named parts: from the device, and what is missing from the cloud. Every part
 * downloaded is checked against its id before it is stored or used; one that fails stops the sync
 * without changing anything.
 */
async function loadParts(adapter: PersistenceAdapter, remote: Remote, ids: readonly string[]): Promise<PartsRead> {
  const parts = await adapter.getParts(ids)
  const missing = ids.filter((id) => !parts.has(id))
  if (!missing.length) return { ok: true, parts }
  if (!remote.parts) return { ok: false, outcome: { kind: 'invalid-remote', message: 'the cloud copy needs history parts this version cannot read' } }
  for (let i = 0; i < missing.length; i += PARTS_PER_REQUEST) {
    const batch = missing.slice(i, i + PARTS_PER_REQUEST)
    let rows: { id: string; body: unknown }[]
    try {
      rows = await remote.parts.get(batch)
    } catch (error) {
      return { ok: false, outcome: failure(error) }
    }
    const verified: { id: string; body: PartBody }[] = []
    for (const id of batch) {
      const row = rows.find((r) => r.id === id)
      if (!row) return { ok: false, outcome: { kind: 'invalid-remote', message: `history part ${id.slice(0, 12)} is missing in the cloud` } }
      const check = await verifyPart(id, row.body)
      if (!check.ok) {
        diagnose('sync-part-invalid', { reason: check.reason })
        return { ok: false, outcome: { kind: 'invalid-remote', message: check.reason } }
      }
      verified.push({ id, body: check.body })
      parts.set(id, check.body)
    }
    await adapter.putParts(verified)
  }
  return { ok: true, parts }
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
  // Parts the acknowledged head no longer names (or a format 1 head names none) leave the device.
  await adapter.pruneParts(new Set(partIds(envelope)))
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
          !['stale_revision', 'epoch_mismatch', 'invalid_payload', 'snapshot_too_large', 'missing_part'].includes(error.code)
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
    const cloudParts = cloud && cloud.payload !== null ? partIds(cloud.payload) : []
    const baseParts = read.sync.base ? partIds(read.sync.base) : []
    const loaded = await loadParts(adapter, remote, cloudParts)
    if (!loaded.ok) return loaded.outcome
    const parts = loaded.parts
    // The base's own parts are normally on the device; one that is not makes the merge run without a base.
    for (const [id, body] of await adapter.getParts(baseParts.filter((id) => !parts.has(id)))) parts.set(id, body)

    let remoteSnapshot: Snapshot
    let remoteTombstones: Tombstone[] = []
    let keptParts: PartRef[] = []
    if (!cloud || cloud.payload === null) {
      remoteSnapshot = { ...EMPTY, settings: read.snapshot.settings }
    } else {
      const env = readEnvelope(cloud.payload, parts)
      if (!env.ok) {
        if (env.reason === 'invalid') return { kind: 'invalid-remote', message: env.message }
        if (env.reason === 'missing-parts') return { kind: 'invalid-remote', message: `history parts are missing (${env.ids.length})` }
        return { kind: 'newer-version', version: env.version }
      }
      remoteSnapshot = env.snapshot
      remoteTombstones = env.tombstones
      keptParts = env.manifest?.parts ?? []
    }
    const epochChangedWithConsent = cloudReplaced
    // A reset cleared the cloud's tombstones; this device's old ones and its base no longer apply.
    const localTombstones = epochChangedWithConsent ? [] : read.sync.tombstones

    // 3. Merge. The base is the last acknowledged envelope, only if the cloud is still on its epoch.
    let base: Snapshot | undefined
    if (!firstSync && !epochChangedWithConsent && read.sync.base) {
      const b = readEnvelope(read.sync.base, parts)
      if (b.ok) base = b.snapshot
      else diagnose('sync-base-unreadable', { reason: b.reason })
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
    const full: Snapshot = { ...merged.snapshot, settings: shared, dataVersion: DATA_VERSION }
    let envelope: CloudEnvelope
    let sealed: { id: string; body: PartBody }[] = []
    if (partsOn) {
      // Part 9B.1: the parts the cloud holds are kept; settled records not in them are sealed.
      const split = await partition(full as unknown as Parameters<typeof partition>[0], keptParts, parts)
      sealed = split.sealed.map((p) => ({ id: p.ref.id, body: p.body }))
      envelope = buildHeadEnvelope(full, merged.tombstones, split.head as Pick<Snapshot, 'attempts' | 'events' | 'sessions'>, split.manifest)
    } else {
      envelope = buildEnvelope(full, merged.tombstones)
    }
    const bytes = envelopeBytes(envelope)

    // 4. Apply locally, only if no learner write happened meanwhile.
    const expectedRevision = cloud?.revision ?? 0
    const expectedEpoch = cloud?.epoch ?? 0
    const opId = newOpId()
    const pending: PendingPush = { opId, expectedRevision, expectedEpoch, generation: read.generation, envelope }
    const cloudFormat = (cloud?.payload as { syncFormat?: number } | null | undefined)?.syncFormat
    if (merged.conflicts.length) pending.backupReason = 'before-conflict'
    // The first head over a whole-snapshot copy: the database keeps that copy as a backup.
    else if (envelope.syncFormat === SYNC_FORMAT_PARTS && cloudFormat !== undefined && cloudFormat < SYNC_FORMAT_PARTS)
      pending.backupReason = 'before-format-change'
    const changesLocal = !unchangedCloud
    const patch: Partial<SyncRecords> = { tombstones: merged.tombstones, conflicts, meta }
    if (bytes <= MAX_SNAPSHOT_BYTES) patch.pending = pending
    // New parts are stored on the device before anything names them.
    if (sealed.length && bytes <= MAX_SNAPSHOT_BYTES) await adapter.putParts(sealed)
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
      // Parts first: the database refuses a head that names a part it does not hold.
      for (const p of sealed) await remote.parts!.put(p.id, p.body)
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
