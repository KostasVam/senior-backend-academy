/**
 * Part 9B.1: the cloud copy as a small head plus sealed history parts (cloud format 2).
 *
 * Attempts, lesson events and finished sessions only grow. Sending all of them with every sync made
 * the cloud copy hit the 5 MiB limit at about 4,000 answers and made one answer cost the whole
 * history in both directions (docs/PART9B1_REPORT.md). In format 2 the oldest of them are sealed into
 * parts of at most 1,000 records and about 1 MiB. A part is immutable and named by the SHA-256 of its
 * canonical JSON, so it is uploaded once, can be checked on download, and two devices that seal the
 * same records produce the same part. The head carries everything else, the records not yet sealed,
 * and a manifest of the parts. The head is written with the same compare-and-swap as before, and the
 * database refuses a head that names a part it does not hold, so an incomplete history is never
 * published.
 *
 * Reconstruction: the records of the parts in manifest order, then the head's own records, which win
 * for the same id (a sealed attempt that later gained a self-rating travels in the head again), minus
 * the records the manifest lists as removed (a finished session deleted after it was sealed). The
 * result is the same snapshot that format 1 carried, so the three-way merge is unchanged.
 *
 * Pure apart from hashing (Web Crypto); no storage or network.
 */
import { z } from 'zod'
import { DATA_VERSION } from '@/domain/persistence/adapter'
import { canonical, sameValue } from './canonical'
import { jsonbTextBytes } from './size'

/** Kinds of records that are sealed into parts. Everything else stays in the head. */
export const SEALED_KINDS = ['attempts', 'events', 'sessions'] as const
export type SealedKind = (typeof SEALED_KINDS)[number]

/** At most this many records in one part. */
export const PART_MAX_RECORDS = 1000
/** At most this many bytes (as the database measures them) in one part, unless one record is larger. */
export const PART_MAX_BYTES = 1024 * 1024
/** The database refuses a part above this size (supabase/migrations: 4 MiB). */
export const PART_LIMIT_BYTES = 4 * 1024 * 1024
/**
 * Records are sealed only when they are at least this much older than the newest record of the
 * history, so that what is still being answered (a recall self-rating, a session in progress) stays in
 * the head. Measured against the history's own times, never the device clock, so every device decides
 * the same.
 */
export const SETTLE_MS = 24 * 60 * 60 * 1000

export interface PartRef {
  /** SHA-256 of the part's canonical JSON, 64 hex digits. */
  id: string
  attempts: number
  events: number
  sessions: number
  /** Size as the database measures it. */
  bytes: number
}

export interface PartBody {
  partFormat: 1
  dataVersion: number
  attempts: unknown[]
  events: unknown[]
  sessions: unknown[]
}

export interface Manifest {
  parts: PartRef[]
  /** Sealed records no longer in the history, as `kind:id`. */
  removed: string[]
}

export const PartRefSchema = z.object({
  id: z.string().regex(/^[0-9a-f]{64}$/),
  attempts: z.number().int().nonnegative(),
  events: z.number().int().nonnegative(),
  sessions: z.number().int().nonnegative(),
  bytes: z.number().int().nonnegative(),
})
export const ManifestSchema = z.object({ parts: z.array(PartRefSchema), removed: z.array(z.string()) })
const PartBodySchema = z.object({
  partFormat: z.literal(1),
  dataVersion: z.number().int().positive(),
  attempts: z.array(z.record(z.string(), z.unknown())),
  events: z.array(z.record(z.string(), z.unknown())),
  sessions: z.array(z.record(z.string(), z.unknown())),
})

type Data = Record<SealedKind, unknown[]> & Record<string, unknown>
const keyOf = (record: unknown) => String((record as { id?: unknown }).id ?? '')

function timeOf(kind: SealedKind, record: unknown): number {
  const r = record as { answeredAt?: number; at?: number; updatedAt?: number }
  const t = kind === 'attempts' ? r.answeredAt : kind === 'events' ? r.at : r.updatedAt
  return typeof t === 'number' && Number.isFinite(t) ? t : 0
}

function settled(kind: SealedKind, record: unknown, before: number): boolean {
  if (kind === 'sessions' && (record as { status?: string }).status === 'active') return false
  return timeOf(kind, record) <= before
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** The id a part must have: the SHA-256 of its canonical JSON. */
export function partId(body: PartBody): Promise<string> {
  return sha256Hex(canonical(body))
}

export type PartCheck = { ok: true; body: PartBody } | { ok: false; reason: string }

/**
 * Checks a part read from the cloud or the device: its shape, a data version this application can
 * read, and that its content hashes to its id. A part that fails is never used.
 */
export async function verifyPart(id: string, raw: unknown): Promise<PartCheck> {
  const parsed = PartBodySchema.safeParse(raw)
  if (!parsed.success) return { ok: false, reason: `part ${id.slice(0, 12)} has an invalid shape` }
  if (parsed.data.dataVersion > DATA_VERSION) return { ok: false, reason: `part ${id.slice(0, 12)} was written by a newer version` }
  const body = parsed.data as PartBody
  if ((await partId(body)) !== id) return { ok: false, reason: `part ${id.slice(0, 12)} does not match its id` }
  return { ok: true, body }
}

export type Reconstructed = { ok: true; data: Data } | { ok: false; missing: string[] }

/** The complete history from a head's records and its parts. */
export function reconstruct(head: Data, manifest: Manifest, parts: ReadonlyMap<string, PartBody>): Reconstructed {
  const missing = manifest.parts.filter((p) => !parts.has(p.id)).map((p) => p.id)
  if (missing.length) return { ok: false, missing }
  const removed = new Set(manifest.removed)
  const out: Data = { ...head }
  for (const kind of SEALED_KINDS) {
    const byId = new Map<string, unknown>()
    for (const ref of manifest.parts) for (const r of parts.get(ref.id)![kind]) if (!byId.has(keyOf(r))) byId.set(keyOf(r), r)
    for (const r of head[kind] ?? []) byId.set(keyOf(r), r)
    for (const key of removed) if (key.startsWith(`${kind}:`)) byId.delete(key.slice(kind.length + 1))
    out[kind] = [...byId.values()]
  }
  return { ok: true, data: out }
}

export interface Partitioned {
  /** The head's records of the sealed kinds: not yet sealed, or different from their sealed copy. */
  head: Record<SealedKind, unknown[]>
  manifest: Manifest
  /** Parts to upload before the head. */
  sealed: { ref: PartRef; body: PartBody }[]
}

/**
 * Splits a complete history into a head and parts. `kept` are the parts the cloud already holds
 * (its manifest), with their bodies. Records that are not in a kept part and have settled are sealed
 * into new parts, oldest first, in full parts only; the rest stay in the head. Deterministic: the
 * same history and the same kept parts give the same result on every device.
 *
 * A kept part is kept, so a head never drops a part another device relies on, except when it is
 * released (Part 9B.1 review):
 *   - one of its records is no longer in the history (the learner deleted it): its other records are
 *     sealed again without it, so a deleted record does not stay in the cloud copy (the old part is
 *     removed by the database once no backup names it, as a format 1 copy ages out);
 *   - more sealed records were changed since they were sealed than one part holds (compaction, also
 *     after a data version change): the parts with changes are sealed again, so the head stays small.
 * Every record is still in the history either way: a released part's records go back to sealing.
 */
export async function partition(
  data: Data,
  kept: readonly PartRef[],
  bodies: ReadonlyMap<string, PartBody>,
  dataVersion = DATA_VERSION,
): Promise<Partitioned> {
  const inHistory = new Map<string, unknown>()
  let newest = -Infinity
  for (const kind of SEALED_KINDS) {
    for (const r of data[kind] ?? []) {
      inHistory.set(`${kind}:${keyOf(r)}`, r)
      const t = timeOf(kind, r)
      if (t > newest) newest = t
    }
  }
  // Which kept parts lost a record, and how many of their records changed (first copy wins).
  const owner = new Map<string, unknown>()
  const vanished = new Set<string>()
  const changed = new Map<string, number>()
  let changedTotal = 0
  for (const ref of kept) {
    const body = bodies.get(ref.id)
    if (!body) throw new Error(`part ${ref.id} is not available on this device`)
    for (const kind of SEALED_KINDS) for (const r of body[kind]) {
      const k = `${kind}:${keyOf(r)}`
      const now = inHistory.get(k)
      if (now === undefined) {
        vanished.add(ref.id)
        continue
      }
      if (owner.has(k)) continue
      owner.set(k, r)
      if (now !== r && !sameValue(r, now)) {
        changed.set(ref.id, (changed.get(ref.id) ?? 0) + 1)
        changedTotal++
      }
    }
  }
  const compact = changedTotal > PART_MAX_RECORDS
  const retained = kept.filter((ref) => !vanished.has(ref.id) && !(compact && changed.has(ref.id)))
  const sealedCopy = new Map<string, unknown>()
  for (const ref of retained) {
    for (const kind of SEALED_KINDS) for (const r of bodies.get(ref.id)![kind]) {
      const k = `${kind}:${keyOf(r)}`
      if (!sealedCopy.has(k)) sealedCopy.set(k, r)
    }
  }
  const head: Record<SealedKind, unknown[]> = { attempts: [], events: [], sessions: [] }
  const unsealed: { kind: SealedKind; record: unknown; t: number; key: string }[] = []
  for (const kind of SEALED_KINDS) {
    for (const r of data[kind] ?? []) {
      const copy = sealedCopy.get(`${kind}:${keyOf(r)}`)
      if (copy === undefined) unsealed.push({ kind, record: r, t: timeOf(kind, r), key: keyOf(r) })
      else if (copy !== r && !sameValue(copy, r)) head[kind].push(r)
    }
  }
  // Empty by construction (a part that lost a record is released); kept for heads that list removals.
  const removed = [...sealedCopy.keys()].filter((k) => !inHistory.has(k)).sort()

  const before = newest - SETTLE_MS
  const order: Record<SealedKind, number> = { attempts: 0, events: 1, sessions: 2 }
  const eligible = unsealed
    .filter((u) => settled(u.kind, u.record, before))
    .sort((a, b) => a.t - b.t || order[a.kind] - order[b.kind] || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
  const sealedNow = new Set<unknown>()
  const sealed: Partitioned['sealed'] = []
  let current: PartBody = { partFormat: 1, dataVersion, attempts: [], events: [], sessions: [] }
  let count = 0
  let bytes = 0
  const close = async () => {
    const id = await partId(current)
    sealed.push({
      ref: { id, attempts: current.attempts.length, events: current.events.length, sessions: current.sessions.length, bytes: jsonbTextBytes(current) },
      body: current,
    })
    current = { partFormat: 1, dataVersion, attempts: [], events: [], sessions: [] }
    count = 0
    bytes = 0
  }
  const pending: unknown[] = []
  for (const u of eligible) {
    const size = jsonbTextBytes(u.record) + 2
    if (size > PART_LIMIT_BYTES - 200) continue // too large to seal: it stays in the head
    if (count > 0 && bytes + size > PART_MAX_BYTES) {
      for (const r of pending) sealedNow.add(r)
      pending.length = 0
      await close()
    }
    current[u.kind].push(u.record)
    pending.push(u.record)
    count++
    bytes += size
    if (count >= PART_MAX_RECORDS) {
      for (const r of pending) sealedNow.add(r)
      pending.length = 0
      await close()
    }
  }
  // The last, partial part is not sealed: its records stay in the head until it fills.
  for (const u of unsealed) if (!sealedNow.has(u.record)) head[u.kind].push(u.record)
  return { head, manifest: { parts: [...retained, ...sealed.map((s) => s.ref)], removed }, sealed }
}
