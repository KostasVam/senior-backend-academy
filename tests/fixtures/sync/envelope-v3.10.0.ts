// Frozen copy of src/domain/sync/envelope.ts as released in v3.10.0 (release commit f5075fb), so that tests can
// check what an older client does with what this version writes. Do not edit; it is not used by the app.
/**
 * The cloud payload: a portable snapshot plus the tombstones that keep deletions from being undone
 * by a device that has not seen them. Sync metadata (revisions, the common base, pending operation
 * ids) stays on the device and never enters the envelope or a portable export.
 */
import { z } from 'zod'
import { DATA_VERSION, type Snapshot } from '@/domain/persistence/adapter'
import { migrateSnapshot, MigrationError } from '@/domain/persistence/migrations'
import type { Tombstone } from '@/domain/sync/merge'

/** Version of the envelope itself. Bump it only with a reader for the old format. */
export const SYNC_FORMAT = 1

export interface CloudEnvelope {
  syncFormat: number
  dataVersion: number
  data: Omit<Snapshot, 'dataVersion'>
  tombstones: Tombstone[]
}

const TombstoneSchema = z.object({
  kind: z.enum(['session', 'design', 'project', 'story']),
  id: z.string().min(1),
  hash: z.string().regex(/^[0-9a-f]{14}$/),
  at: z.number(),
})

const EnvelopeHeadSchema = z.object({
  syncFormat: z.number().int().positive(),
  dataVersion: z.number().int().positive(),
  data: z.record(z.string(), z.unknown()),
  tombstones: z.array(TombstoneSchema),
})

export function buildEnvelope(snapshot: Snapshot, tombstones: readonly Tombstone[]): CloudEnvelope {
  const { dataVersion, ...data } = snapshot
  return { syncFormat: SYNC_FORMAT, dataVersion, data, tombstones: [...tombstones] }
}

export type EnvelopeRead =
  | { ok: true; snapshot: Snapshot; tombstones: Tombstone[]; migratedFrom?: number }
  /** Written by a newer application: this one must not write over it. */
  | { ok: false; reason: 'newer-format' | 'newer-data'; version: number }
  | { ok: false; reason: 'invalid'; message: string }

/**
 * Reads a cloud payload. An older data version is migrated in memory (the cloud copy is never
 * downgraded, and is replaced only by a later successful push); a newer one is refused, so an old
 * client stops writing instead of dropping fields it does not know.
 */
export function readEnvelope(raw: unknown): EnvelopeRead {
  const head = EnvelopeHeadSchema.safeParse(raw)
  if (!head.success)
    return { ok: false, reason: 'invalid', message: head.error.issues[0]?.message ?? 'Invalid cloud data.' }
  const env = head.data
  if (env.syncFormat > SYNC_FORMAT) return { ok: false, reason: 'newer-format', version: env.syncFormat }
  if (env.dataVersion > DATA_VERSION) return { ok: false, reason: 'newer-data', version: env.dataVersion }
  try {
    const snapshot = migrateSnapshot({ ...env.data, dataVersion: env.dataVersion })
    const read: EnvelopeRead = { ok: true, snapshot, tombstones: env.tombstones }
    if (env.dataVersion < DATA_VERSION) read.migratedFrom = env.dataVersion
    return read
  } catch (error) {
    return { ok: false, reason: 'invalid', message: error instanceof MigrationError ? error.message : String(error) }
  }
}

/** Size in bytes of the payload as sent (UTF-8 JSON). */
export function envelopeBytes(envelope: CloudEnvelope): number {
  return new TextEncoder().encode(JSON.stringify(envelope)).length
}

export function snapshotCounts(snapshot: Snapshot) {
  return {
    attempts: snapshot.attempts.length,
    events: snapshot.events.length,
    sessions: snapshot.sessions.length,
    notes: snapshot.itemState.filter((s) => s.note).length,
    bookmarks: snapshot.itemState.filter((s) => s.bookmarked).length,
    designs: snapshot.designs.length,
    projects: snapshot.projects.length,
    stories: snapshot.stories.length,
  }
}
