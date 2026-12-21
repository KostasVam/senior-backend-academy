import {
  DEFAULT_SETTINGS,
  type Attempt,
  type DesignWorkspace,
  type ItemState,
  type LearningEvent,
  type ProjectWorkspace,
  type SessionRecord,
  type Settings,
  type Story,
} from '@/domain/types'
import { mergeTombstones, type Tombstone } from '@/domain/sync/merge'
import { EMPTY_SYNC, type SyncPatch, type SyncRecords } from '@/domain/sync/state'
import { DATA_VERSION, type PersistenceAdapter, type Snapshot } from './adapter'
import type { PartBody } from '@/domain/sync/history'

/** Keeps everything in memory. Used in tests and as a fallback when IndexedDB is unavailable. */
export class MemoryAdapter implements PersistenceAdapter {
  readonly kind = 'memory' as const
  private attempts = new Map<string, Attempt>()
  private sessions = new Map<string, SessionRecord>()
  private itemState = new Map<string, ItemState>()
  private designs = new Map<string, DesignWorkspace>()
  private projects = new Map<string, ProjectWorkspace>()
  private stories: Story[] = []
  private events = new Map<string, LearningEvent>()
  private settings: Settings = { ...DEFAULT_SETTINGS }
  private dataVersion = DATA_VERSION
  backups: unknown[] = []
  /** Incremented by every learner-data write, as in IndexedDB. */
  generation = 0
  private sync: SyncRecords = structuredClone(EMPTY_SYNC)

  constructor(initial?: Partial<Snapshot>) {
    if (initial)
      this.assign({
        dataVersion: DATA_VERSION,
        attempts: [],
        sessions: [],
        itemState: [],
        designs: [],
        stories: [],
        events: [],
        projects: [],
        settings: { ...DEFAULT_SETTINGS },
        ...initial,
      })
  }

  private assign(snapshot: Snapshot) {
    this.dataVersion = snapshot.dataVersion
    this.attempts = new Map(snapshot.attempts.map((a) => [a.id, a]))
    this.sessions = new Map(snapshot.sessions.map((s) => [s.id, s]))
    this.itemState = new Map(snapshot.itemState.map((s) => [s.itemId, s]))
    this.designs = new Map(snapshot.designs.map((d) => [d.id, d]))
    this.stories = [...snapshot.stories]
    this.events = new Map((snapshot.events ?? []).map((e) => [e.id, e]))
    this.projects = new Map((snapshot.projects ?? []).map((p) => [p.id, p]))
    this.settings = { ...snapshot.settings }
  }

  async load(): Promise<Snapshot> {
    return structuredClone({
      dataVersion: this.dataVersion,
      attempts: [...this.attempts.values()],
      sessions: [...this.sessions.values()],
      itemState: [...this.itemState.values()],
      designs: [...this.designs.values()],
      stories: this.stories,
      events: [...this.events.values()],
      projects: [...this.projects.values()],
      settings: this.settings,
    })
  }
  async putAttempts(attempts: readonly Attempt[]) {
    for (const a of attempts) this.attempts.set(a.id, structuredClone(a))
    this.generation++
  }
  async putEvents(events: readonly LearningEvent[]) {
    for (const e of events) this.events.set(e.id, structuredClone(e))
    this.generation++
  }
  async putSession(session: SessionRecord) {
    this.sessions.set(session.id, structuredClone(session))
    this.generation++
  }
  async deleteSession(id: string, tombstone?: Tombstone) {
    this.sessions.delete(id)
    if (tombstone) this.sync.tombstones = mergeTombstones(this.sync.tombstones, [tombstone])
    this.generation++
  }
  async putItemState(state: ItemState) {
    this.itemState.set(state.itemId, structuredClone(state))
    this.generation++
  }
  async putDesign(workspace: DesignWorkspace) {
    this.designs.set(workspace.id, structuredClone(workspace))
    this.generation++
  }
  async deleteDesign(id: string, tombstone?: Tombstone) {
    this.designs.delete(id)
    if (tombstone) this.sync.tombstones = mergeTombstones(this.sync.tombstones, [tombstone])
    this.generation++
  }
  async putProject(workspace: ProjectWorkspace) {
    this.projects.set(workspace.id, structuredClone(workspace))
    this.generation++
  }
  async deleteProject(id: string, tombstone?: Tombstone) {
    this.projects.delete(id)
    if (tombstone) this.sync.tombstones = mergeTombstones(this.sync.tombstones, [tombstone])
    this.generation++
  }
  async putStories(stories: readonly Story[], tombstones: readonly Tombstone[] = []) {
    this.stories = structuredClone([...stories])
    if (tombstones.length) this.sync.tombstones = mergeTombstones(this.sync.tombstones, tombstones)
    this.generation++
  }
  async patchSettings(patch: Readonly<Record<string, unknown>>) {
    const merged: Record<string, unknown> = { ...this.settings, ...structuredClone(patch) }
    for (const key of Object.keys(merged)) if (merged[key] === undefined) delete merged[key]
    this.settings = merged as unknown as Settings
    this.generation++
  }
  async putSettings(settings: Settings) {
    this.settings = structuredClone(settings)
    this.generation++
  }
  async replaceAll(snapshot: Snapshot) {
    this.assign(structuredClone(snapshot))
    this.generation++
  }
  async readForSync() {
    return { snapshot: await this.load(), generation: this.generation, sync: structuredClone(this.sync) }
  }
  async readSyncState() {
    return { generation: this.generation, sync: structuredClone(this.sync) }
  }
  async commitSync(expectedGeneration: number, sync: SyncPatch, snapshot?: Snapshot) {
    if (this.generation !== expectedGeneration) return false
    if (snapshot) this.assign(structuredClone(snapshot))
    const next: Record<string, unknown> = { ...this.sync }
    for (const [key, value] of Object.entries(sync)) {
      if (value === undefined) delete next[key]
      else next[key] = structuredClone(value)
    }
    this.sync = { ...structuredClone(EMPTY_SYNC), ...(next as Partial<SyncRecords>) }
    return true
  }
  async backup(raw: unknown) {
    this.backups = [...this.backups, structuredClone(raw)].slice(-2)
  }
  /** Part 9B.1: sealed history parts kept on the device. */
  parts = new Map<string, PartBody>()
  async getParts(ids: readonly string[]) {
    const out = new Map<string, PartBody>()
    for (const id of ids) {
      const body = this.parts.get(id)
      if (body) out.set(id, structuredClone(body))
    }
    return out
  }
  async putParts(parts: readonly { id: string; body: PartBody }[]) {
    for (const p of parts) this.parts.set(p.id, structuredClone(p.body))
  }
  async pruneParts(keep: ReadonlySet<string>) {
    for (const id of [...this.parts.keys()]) if (!keep.has(id)) this.parts.delete(id)
  }
}
