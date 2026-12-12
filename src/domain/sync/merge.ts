/**
 * Deterministic three-way merge of learner snapshots for cloud sync (docs/SYNC_ARCHITECTURE.md).
 *
 * - base: the last snapshot both sides acknowledged (undefined when the two histories have no
 *   common ancestor, as on a first link).
 * - local: this device's current snapshot.
 * - remote: the cloud's current snapshot.
 *
 * Pure: no React, network or storage. It never creates attempts or events, never changes their
 * timestamps, confidence or revisions, and never resolves a disagreement by comparing device
 * clocks. Disagreements it cannot settle by the rules below become conflicts; the merged snapshot
 * then keeps this device's copy (or the edited copy, for delete-versus-edit) and the conflict keeps
 * the other, so nothing is lost while the learner reviews it.
 */
import type { z } from 'zod'
import { DEFAULT_SETTINGS, type Settings } from '@/domain/types'
import { DATA_VERSION, type Snapshot } from '@/domain/persistence/adapter'
import {
  AttemptSchema,
  DesignWorkspaceSchema,
  ItemStateSchema,
  LearningEventSchema,
  ProjectWorkspaceSchema,
  SessionRecordSchema,
  SettingsSchema,
  StorySchema,
} from '@/domain/persistence/schema'
import { contentHash, extends_, sameValue } from './canonical'
import { splitSettings, type SharedSettings } from './settings'

export type RecordKind = 'attempt' | 'event' | 'session' | 'itemState' | 'design' | 'project' | 'story'
/** Records that the learner can delete; deletions travel as tombstones. */
export type DeletableKind = 'session' | 'design' | 'project' | 'story'
export const DELETABLE_KINDS: readonly DeletableKind[] = ['session', 'design', 'project', 'story']

type Collection = 'attempts' | 'events' | 'sessions' | 'itemState' | 'designs' | 'projects' | 'stories'
export const COLLECTION: Record<RecordKind, Collection> = {
  attempt: 'attempts',
  event: 'events',
  session: 'sessions',
  itemState: 'itemState',
  design: 'designs',
  project: 'projects',
  story: 'stories',
}
const IMMUTABLE: ReadonlySet<RecordKind> = new Set(['attempt', 'event'])
const SCHEMA: Record<RecordKind, z.ZodType> = {
  attempt: AttemptSchema,
  event: LearningEventSchema,
  session: SessionRecordSchema,
  itemState: ItemStateSchema,
  design: DesignWorkspaceSchema,
  project: ProjectWorkspaceSchema,
  story: StorySchema,
}

export function recordKey(kind: RecordKind, record: unknown): string {
  const r = record as { id?: string; itemId?: string }
  return (kind === 'itemState' ? r.itemId : r.id) ?? ''
}

/**
 * Records that a deleted record existed with this content. A record with the same id and the same
 * content hash, arriving from a device that has not seen the deletion, is the stale copy and is not
 * restored. A record with the same id and different content (a design started again after a reset)
 * is new work and is kept. Tombstones are never removed by age; only a new epoch clears them.
 */
export interface Tombstone {
  kind: DeletableKind
  id: string
  hash: string
  /** Device clock when it was deleted. Shown to the learner; never used to decide a merge. */
  at: number
}

export function tombstoneFor(kind: DeletableKind, record: unknown, at: number): Tombstone {
  return { kind, id: recordKey(kind, record), hash: contentHash(record), at }
}

/**
 * The local tombstones that still apply when merging with a base. With a base, a deletion made since
 * then is detected from the base itself; a tombstone for a record the base did not hold matters
 * only while the cloud still carries it. When the cloud no longer carries it, the cloud copy was
 * restored on purpose (a backup restore), and the local tombstone must not delete the record again.
 */
export function tombstonesStillApplying(
  local: readonly Tombstone[],
  remote: readonly Tombstone[],
  base: Snapshot,
): Tombstone[] {
  const inRemote = new Set(remote.map((t) => `${t.kind}\u0000${t.id}\u0000${t.hash}`))
  const inBase = new Set(
    (Object.keys(COLLECTION) as RecordKind[]).flatMap((kind) =>
      ((base[COLLECTION[kind]] ?? []) as unknown[]).map((r) => `${kind}\u0000${recordKey(kind, r)}`),
    ),
  )
  return local.filter(
    (t) => inRemote.has(`${t.kind}\u0000${t.id}\u0000${t.hash}`) || inBase.has(`${t.kind}\u0000${t.id}`),
  )
}

export type ConflictReason =
  /** The same attempt or event id carries different, incompatible content on the two sides. */
  | 'integrity'
  /** Both sides changed the record, and the changes overlap. */
  | 'both-changed'
  /** One side deleted the record and the other edited it. */
  | 'deleted-and-edited'
  /** The automatic merge produced a record that fails validation. */
  | 'invalid-merge'

export interface Conflict {
  /** `${kind}:${id}`; for settings, `settings:shared`. */
  key: string
  kind: RecordKind | 'settings'
  id: string
  reason: ConflictReason
  /** Field paths changed differently on both sides (for 'both-changed'). */
  fields: string[]
  /** undefined means absent: never existed there, or deleted. */
  base?: unknown
  local?: unknown
  remote?: unknown
  /** The compatible changes merged, with this device's value for each conflicting field. */
  proposed?: unknown
}

export interface MergeInput {
  base: Snapshot | undefined
  local: Snapshot
  remote: Snapshot
  localTombstones?: readonly Tombstone[]
  remoteTombstones?: readonly Tombstone[]
}

export interface MergeStats {
  /** Records whose merged copy came from the cloud (added or changed there). */
  fromRemote: number
  /** Records the cloud does not have yet, or has older. */
  fromLocal: number
  /** Records combined field by field. */
  combined: number
  /** Records removed because one side deleted them. */
  deleted: number
}

export interface MergeResult {
  snapshot: Snapshot
  tombstones: Tombstone[]
  conflicts: Conflict[]
  stats: MergeStats
}

/** How an editable record may be combined field by field when both sides changed it. */
interface FieldRules {
  /** Bookkeeping fields: ignored when comparing, and the larger value kept. */
  stamp?: string[]
  /** Objects keyed by a stable key; each entry is compared as a whole. */
  maps?: string[]
  /** Arrays of records with a stable `id`; each record is compared as a whole. */
  lists?: string[]
  /** Arrays of plain facts (rehearsals) united by value. */
  union?: string[]
  /** Nested objects merged by their own rules. */
  nested?: Record<string, FieldRules>
}

/**
 * Only fields whose meaning is clear are combined. Graphs, injections, capacity answers, stage
 * states as wholes and free text are atomic: two different edits to them are a conflict.
 */
const RULES: Partial<Record<RecordKind, FieldRules>> = {
  session: { stamp: ['updatedAt'], maps: ['answers'] },
  itemState: { stamp: ['updatedAt'] },
  design: {
    stamp: ['updatedAt'],
    maps: ['sectionAnswers', 'selfAssessment'],
    nested: { studio: { maps: ['notes', 'challenges'], lists: ['register', 'calcs', 'workflows', 'decisions'] } },
  },
  project: {
    stamp: ['updatedAt'],
    maps: ['stages', 'acceptance', 'interview'],
    lists: ['testReports', 'decisions', 'observations', 'review'],
  },
  story: { stamp: ['updatedAt'], union: ['rehearsals'] },
}
const SETTINGS_RULES: FieldRules = { nested: { plan: {} } }

interface FieldMerge {
  value: unknown
  conflicts: string[]
}

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)

/** Three-way merge of one value that is compared as a whole. */
function atomic(b: unknown, l: unknown, r: unknown, path: string, hasBase: boolean): FieldMerge {
  if (sameValue(l, r)) return { value: l, conflicts: [] }
  if (hasBase && sameValue(b, l)) return { value: r, conflicts: [] }
  if (hasBase && sameValue(b, r)) return { value: l, conflicts: [] }
  return { value: l, conflicts: [path] }
}

function mergeFields(
  b: unknown,
  l: unknown,
  r: unknown,
  rules: FieldRules,
  path: string,
  hasBase: boolean,
): FieldMerge {
  const bo = isObj(b) ? b : {}
  const lo = isObj(l) ? l : {}
  const ro = isObj(r) ? r : {}
  const keys = [...new Set([...Object.keys(lo), ...Object.keys(ro), ...Object.keys(bo)])]
  const out: Obj = {}
  const conflicts: string[] = []
  for (const key of keys) {
    const at = path ? `${path}.${key}` : key
    const [bv, lv, rv] = [bo[key], lo[key], ro[key]]
    let merged: FieldMerge
    if (rules.stamp?.includes(key)) {
      merged = { value: Math.max(Number(lv ?? 0), Number(rv ?? 0)) || (lv ?? rv), conflicts: [] }
    } else if (sameValue(lv, rv) || (hasBase && (sameValue(bv, lv) || sameValue(bv, rv)))) {
      merged = atomic(bv, lv, rv, at, hasBase)
    } else if (rules.maps?.includes(key) && (isObj(lv) || lv === undefined) && (isObj(rv) || rv === undefined)) {
      merged = mergeMap(bv, lv, rv, at, hasBase)
    } else if (rules.lists?.includes(key) && Array.isArray(lv ?? []) && Array.isArray(rv ?? [])) {
      merged = mergeList(bv, lv, rv, at, hasBase)
    } else if (rules.union?.includes(key) && Array.isArray(lv ?? []) && Array.isArray(rv ?? [])) {
      merged = mergeUnion(bv, lv, rv, hasBase)
    } else if (
      rules.nested?.[key] &&
      (isObj(lv) || lv === undefined) &&
      (isObj(rv) || rv === undefined) &&
      lv !== undefined &&
      rv !== undefined
    ) {
      merged = mergeFields(bv, lv, rv, rules.nested[key], at, hasBase)
    } else {
      merged = { value: lv, conflicts: [at] }
    }
    if (merged.value !== undefined) out[key] = merged.value
    conflicts.push(...merged.conflicts)
  }
  return { value: out, conflicts }
}

/** Entries of a keyed object, three-way per entry. */
function mergeMap(b: unknown, l: unknown, r: unknown, path: string, hasBase: boolean): FieldMerge {
  const bo = isObj(b) ? b : {}
  const lo = isObj(l) ? l : {}
  const ro = isObj(r) ? r : {}
  const out: Obj = {}
  const conflicts: string[] = []
  for (const key of [...new Set([...Object.keys(lo), ...Object.keys(ro), ...Object.keys(bo)])]) {
    const entry = mergeEntry(bo[key], lo[key], ro[key], `${path}.${key}`, hasBase)
    if (entry.value !== undefined) out[key] = entry.value
    conflicts.push(...entry.conflicts)
  }
  return { value: out, conflicts }
}

/** Records in an array by `id`, three-way per record; the order is this device's, then the cloud's additions. */
function mergeList(b: unknown, l: unknown, r: unknown, path: string, hasBase: boolean): FieldMerge {
  const byId = (v: unknown) => new Map((Array.isArray(v) ? v : []).map((x: { id: string }) => [x.id, x as unknown]))
  const [bm, lm, rm] = [byId(b), byId(l), byId(r)]
  const out: unknown[] = []
  const conflicts: string[] = []
  for (const id of [...new Set([...lm.keys(), ...rm.keys(), ...bm.keys()])]) {
    const entry = mergeEntry(bm.get(id), lm.get(id), rm.get(id), `${path}[${id}]`, hasBase)
    if (entry.value !== undefined) out.push(entry.value)
    conflicts.push(...entry.conflicts)
  }
  return { value: out, conflicts }
}

/** One entry of a map or list: added, removed, changed on one side, or a conflict. */
function mergeEntry(bv: unknown, lv: unknown, rv: unknown, path: string, hasBase: boolean): FieldMerge {
  if (lv !== undefined && rv !== undefined) return atomic(bv, lv, rv, path, hasBase)
  const present = lv ?? rv
  if (present === undefined) return { value: undefined, conflicts: [] }
  // Present on one side only.
  if (!hasBase || bv === undefined) return { value: present, conflicts: [] }
  // Removed on the other side: the removal stands only if this side did not change it.
  if (sameValue(bv, present)) return { value: undefined, conflicts: [] }
  return { value: present, conflicts: [path] }
}

/** Plain facts: everything on either side, minus what one side removed from the base. */
function mergeUnion(b: unknown, l: unknown, r: unknown, hasBase: boolean): FieldMerge {
  const list = (v: unknown) => (Array.isArray(v) ? v : [])
  const key = (v: unknown) => JSON.stringify(v)
  const base = new Set(list(b).map(key))
  const left = new Set(list(l).map(key))
  const right = new Set(list(r).map(key))
  const out: unknown[] = []
  const seen = new Set<string>()
  for (const v of [...list(l), ...list(r)]) {
    const k = key(v)
    if (seen.has(k)) continue
    seen.add(k)
    const removed = hasBase && base.has(k) && (!left.has(k) || !right.has(k))
    if (!removed) out.push(v)
  }
  return { value: out, conflicts: [] }
}

function validates(kind: RecordKind, record: unknown): boolean {
  return SCHEMA[kind].safeParse(record).success
}

interface KindMerge {
  records: unknown[]
  conflicts: Conflict[]
  stats: MergeStats
}

function mergeKind(kind: RecordKind, input: MergeInput): KindMerge {
  const col = COLLECTION[kind]
  const hasBase = input.base !== undefined
  const index = (s: Snapshot | undefined) =>
    new Map(((s?.[col] ?? []) as unknown[]).map((r) => [recordKey(kind, r), r]))
  const [bm, lm, rm] = [index(input.base), index(input.local), index(input.remote)]
  const stones = (list: readonly Tombstone[] | undefined) =>
    new Set((list ?? []).filter((t) => t.kind === kind).map((t) => `${t.id}\u0000${t.hash}`))
  const localStones = stones(input.localTombstones)
  const remoteStones = stones(input.remoteTombstones)
  const records: unknown[] = []
  const conflicts: Conflict[] = []
  const stats: MergeStats = { fromRemote: 0, fromLocal: 0, combined: 0, deleted: 0 }
  const conflict = (
    id: string,
    reason: ConflictReason,
    fields: string[],
    b: unknown,
    l: unknown,
    r: unknown,
    proposed?: unknown,
  ) => {
    const c: Conflict = { key: `${kind}:${id}`, kind, id, reason, fields }
    if (b !== undefined) c.base = b
    if (l !== undefined) c.local = l
    if (r !== undefined) c.remote = r
    if (proposed !== undefined) c.proposed = proposed
    conflicts.push(c)
  }

  for (const id of [...new Set([...lm.keys(), ...rm.keys(), ...bm.keys()])]) {
    const [b, l, r] = [bm.get(id), lm.get(id), rm.get(id)]
    if (l !== undefined && r !== undefined) {
      if (sameValue(l, r)) {
        records.push(l)
      } else if (b !== undefined && sameValue(b, l)) {
        records.push(r)
        stats.fromRemote++
      } else if (b !== undefined && sameValue(b, r)) {
        records.push(l)
        stats.fromLocal++
      } else if (IMMUTABLE.has(kind)) {
        // A field added after the first write (a recall self-rating) makes one copy extend the other.
        if (extends_(l, r)) {
          records.push(l)
          stats.fromLocal++
        } else if (extends_(r, l)) {
          records.push(r)
          stats.fromRemote++
        } else {
          records.push(l)
          conflict(id, 'integrity', [], b, l, r)
        }
      } else {
        const merged = mergeFields(b, l, r, RULES[kind] ?? {}, '', hasBase && b !== undefined)
        if (merged.conflicts.length > 0) {
          records.push(l)
          conflict(id, 'both-changed', merged.conflicts, b, l, r, merged.value)
        } else if (!validates(kind, merged.value)) {
          records.push(l)
          conflict(id, 'invalid-merge', [], b, l, r, merged.value)
        } else {
          records.push(merged.value)
          stats.combined++
        }
      }
      continue
    }
    const present = l ?? r
    if (present === undefined) continue
    const fromLocal = l !== undefined
    if (IMMUTABLE.has(kind)) {
      // Attempts and events are never removed by an ordinary merge; only a reset (a new epoch) removes them.
      records.push(present)
      if (fromLocal) stats.fromLocal++
      else stats.fromRemote++
      continue
    }
    const otherStones = fromLocal ? remoteStones : localStones
    if (b !== undefined && hasBase) {
      if (sameValue(b, present)) {
        // Unchanged here, deleted on the other side.
        stats.deleted++
      } else {
        records.push(present)
        conflict(id, 'deleted-and-edited', [], b, l, r)
      }
      continue
    }
    if (otherStones.has(`${id}\u0000${contentHash(present)}`)) {
      // A stale copy of a record the other side deleted.
      stats.deleted++
      continue
    }
    records.push(present)
    if (fromLocal) stats.fromLocal++
    else stats.fromRemote++
  }
  return { records, conflicts, stats }
}

/** No record of any kind: nothing has been studied or written on this side yet. */
function pristine(s: Snapshot): boolean {
  return (
    !s.attempts.length &&
    !s.events.length &&
    !s.sessions.length &&
    !s.itemState.length &&
    !s.designs.length &&
    !s.projects.length &&
    !(s.stories ?? []).length
  )
}

/**
 * Without a common base, a shared setting missing on one side cannot be told apart from one that was
 * never set, and settings have no tombstones. When this device's profile is pristine (a fresh
 * browser meeting an existing cloud profile), a shared setting it lacks, or still holds at its
 * default, is not a competing edit: the cloud's value is adopted. A value set here still competes
 * with the cloud's and conflicts as before; with a base, the normal three-way rules apply.
 */
function adoptIntoPristine(local: SharedSettings, remote: SharedSettings): SharedSettings {
  const out: Record<string, unknown> = { ...local }
  const defaults = DEFAULT_SETTINGS as unknown as Record<string, unknown>
  for (const [key, value] of Object.entries(remote)) {
    const mine = out[key]
    if (mine === undefined || sameValue(mine, defaults[key])) out[key] = value
  }
  return out as SharedSettings
}

function mergeSettings(input: MergeInput): { settings: Settings; conflict?: Conflict } {
  const local = splitSettings(input.local.settings)
  const remote = splitSettings(input.remote.settings)
  const base = input.base ? splitSettings(input.base.settings).shared : undefined
  if (base === undefined && pristine(input.local)) local.shared = adoptIntoPristine(local.shared, remote.shared)
  const merged = mergeFields(base, local.shared, remote.shared, SETTINGS_RULES, '', base !== undefined)
  const candidate = { ...DEFAULT_SETTINGS, ...(merged.value as SharedSettings), ...local.device } as Settings
  if (merged.conflicts.length === 0 && SettingsSchema.safeParse(candidate).success) return { settings: candidate }
  const keep = { ...DEFAULT_SETTINGS, ...local.shared, ...local.device } as Settings
  const c: Conflict = {
    key: 'settings:shared',
    kind: 'settings',
    id: 'shared',
    reason: merged.conflicts.length > 0 ? 'both-changed' : 'invalid-merge',
    fields: merged.conflicts,
    local: local.shared,
    remote: remote.shared,
    proposed: merged.value,
  }
  if (base !== undefined) c.base = base
  return { settings: keep, conflict: c }
}

export function mergeTombstones(...lists: readonly (readonly Tombstone[] | undefined)[]): Tombstone[] {
  const out = new Map<string, Tombstone>()
  for (const list of lists)
    for (const t of list ?? []) {
      const key = `${t.kind}\u0000${t.id}\u0000${t.hash}`
      const existing = out.get(key)
      if (!existing || t.at < existing.at) out.set(key, t)
    }
  return [...out.values()].sort((a, b) => (a.kind + a.id + a.hash).localeCompare(b.kind + b.id + b.hash))
}

const KINDS: readonly RecordKind[] = ['attempt', 'event', 'session', 'itemState', 'design', 'project', 'story']

export function mergeSnapshots3(input: MergeInput): MergeResult {
  const conflicts: Conflict[] = []
  const stats: MergeStats = { fromRemote: 0, fromLocal: 0, combined: 0, deleted: 0 }
  const parts = {} as Record<Collection, unknown[]>
  for (const kind of KINDS) {
    const m = mergeKind(kind, input)
    parts[COLLECTION[kind]] = m.records
    conflicts.push(...m.conflicts)
    for (const k of Object.keys(stats) as (keyof MergeStats)[]) stats[k] += m.stats[k]
  }
  const settings = mergeSettings(input)
  if (settings.conflict) conflicts.push(settings.conflict)
  const snapshot = {
    dataVersion: DATA_VERSION,
    attempts: parts.attempts,
    sessions: parts.sessions,
    itemState: parts.itemState,
    designs: parts.designs,
    stories: parts.stories,
    events: parts.events,
    projects: parts.projects,
    settings: settings.settings,
  } as Snapshot
  return { snapshot, tombstones: mergeTombstones(input.localTombstones, input.remoteTombstones), conflicts, stats }
}
