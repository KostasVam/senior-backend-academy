/**
 * The cloud payload: a portable snapshot plus the tombstones that keep deletions from being undone
 * by a device that has not seen them. Sync metadata (revisions, the common base, pending operation
 * ids) stays on the device and never enters the envelope or a portable export.
 */
import { z } from 'zod'
import { DATA_VERSION, type Snapshot } from '@/domain/persistence/adapter'
import { migrateSnapshot, MigrationError } from '@/domain/persistence/migrations'
import type { Tombstone } from './merge'
import { ManifestSchema, reconstruct, type Manifest, type PartBody } from './history'
import { jsonbTextBytes } from './size'

/**
 * Version of the envelope itself (the cloud transport format), separate from the learner data
 * version (DATA_VERSION). Bump it only with a reader for the old format.
 *
 * 1: the whole snapshot in one envelope (Part 6.1 to `v3.10.0`).
 * 2: a head with the records not yet sealed and a manifest of sealed history parts (Part 9B.1,
 *    src/domain/sync/history.ts). Written only when the cloud stores parts.
 */
export const SYNC_FORMAT = 1
export const SYNC_FORMAT_PARTS = 2
/** The newest format this application reads. A newer one stops it from writing. */
export const SYNC_FORMAT_READ = 2

export interface CloudEnvelope {
  syncFormat: number
  dataVersion: number
  data: Omit<Snapshot, 'dataVersion'>
  tombstones: Tombstone[]
  /** Format 2 only: the sealed parts the complete history also needs. */
  history?: Manifest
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
  history: ManifestSchema.optional(),
})

export function buildEnvelope(snapshot: Snapshot, tombstones: readonly Tombstone[]): CloudEnvelope {
  const { dataVersion, ...data } = snapshot
  return { syncFormat: SYNC_FORMAT, dataVersion, data, tombstones: [...tombstones] }
}

/** A format 2 head: the records not yet sealed and the manifest of the parts. */
export function buildHeadEnvelope(
  snapshot: Snapshot,
  tombstones: readonly Tombstone[],
  head: Pick<Snapshot, 'attempts' | 'events' | 'sessions'>,
  manifest: Manifest,
): CloudEnvelope {
  const { dataVersion, ...data } = snapshot
  return {
    syncFormat: SYNC_FORMAT_PARTS,
    dataVersion,
    data: { ...data, attempts: head.attempts, events: head.events, sessions: head.sessions },
    tombstones: [...tombstones],
    history: manifest,
  }
}

/** The parts a format 2 envelope names; none for format 1. */
export function partIds(raw: unknown): string[] {
  const parts = (raw as { history?: { parts?: { id?: unknown }[] } } | null)?.history?.parts
  return Array.isArray(parts) ? parts.map((p) => String(p?.id ?? '')) : []
}

/**
 * The list of parts of an envelope this device already read and acknowledged (format 1: none).
 * Checks the list's shape only; the records were checked when the envelope was first read.
 */
export function readManifest(raw: unknown): { ok: true; parts: Manifest['parts'] } | { ok: false; message: string } {
  const format = (raw as { syncFormat?: unknown } | null)?.syncFormat
  if (format === SYNC_FORMAT) return { ok: true, parts: [] }
  if (format !== SYNC_FORMAT_PARTS) return { ok: false, message: `unexpected sync format ${String(format)}` }
  const m = ManifestSchema.safeParse((raw as { history?: unknown }).history)
  return m.success ? { ok: true, parts: m.data.parts } : { ok: false, message: 'the list of history parts is malformed' }
}

export type EnvelopeRead =
  | { ok: true; snapshot: Snapshot; tombstones: Tombstone[]; migratedFrom?: number; manifest?: Manifest }
  /** Written by a newer application: this one must not write over it. */
  | { ok: false; reason: 'newer-format' | 'newer-data'; version: number }
  | { ok: false; reason: 'invalid'; message: string }
  /** A format 2 head whose parts are not all available here. */
  | { ok: false; reason: 'missing-parts'; ids: string[] }

/**
 * Reads a cloud payload. An older data version is migrated in memory (the cloud copy is never
 * downgraded, and is replaced only by a later successful push); a newer one is refused, so an old
 * client stops writing instead of dropping fields it does not know.
 */
export function readEnvelope(raw: unknown, parts: ReadonlyMap<string, PartBody> = new Map()): EnvelopeRead {
  const head = EnvelopeHeadSchema.safeParse(raw)
  if (!head.success)
    return { ok: false, reason: 'invalid', message: head.error.issues[0]?.message ?? 'Invalid cloud data.' }
  const env = head.data
  if (env.syncFormat > SYNC_FORMAT_READ) return { ok: false, reason: 'newer-format', version: env.syncFormat }
  if (env.dataVersion > DATA_VERSION) return { ok: false, reason: 'newer-data', version: env.dataVersion }
  let data = env.data as Record<string, unknown>
  if (env.syncFormat >= SYNC_FORMAT_PARTS) {
    if (!env.history) return { ok: false, reason: 'invalid', message: 'The cloud copy names no history parts.' }
    for (const kind of ['attempts', 'events', 'sessions'])
      if (data[kind] !== undefined && !Array.isArray(data[kind]))
        return { ok: false, reason: 'invalid', message: `The cloud copy's ${kind} are not a list.` }
    const whole = reconstruct(
      { ...data, attempts: (data.attempts as unknown[]) ?? [], events: (data.events as unknown[]) ?? [], sessions: (data.sessions as unknown[]) ?? [] },
      env.history,
      parts,
    )
    if (!whole.ok) return { ok: false, reason: 'missing-parts', ids: whole.missing }
    data = whole.data
  }
  try {
    // Every record is checked, sealed ones included: a part from another device is validated here.
    const snapshot = migrateSnapshot({ ...data, dataVersion: env.dataVersion })
    const read: EnvelopeRead = { ok: true, snapshot, tombstones: env.tombstones }
    if (env.history) read.manifest = env.history
    if (env.dataVersion < DATA_VERSION) read.migratedFrom = env.dataVersion
    return read
  } catch (error) {
    return { ok: false, reason: 'invalid', message: error instanceof MigrationError ? error.message : String(error) }
  }
}

/**
 * Size of the payload as the database checks it (`octet_length(payload::text)`), which is what the
 * 5 MiB limit applies to. Before Part 9B.1 this measured `JSON.stringify`, about 6% less.
 */
export function envelopeBytes(envelope: CloudEnvelope): number {
  return jsonbTextBytes(envelope)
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
