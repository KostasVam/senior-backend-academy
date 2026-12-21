import type { PartBody } from '@/domain/sync/history'
import { openDB, type IDBPDatabase, type IDBPTransaction } from 'idb'
import { mergeTombstones, type Tombstone } from '@/domain/sync/merge'
import { EMPTY_SYNC, type SyncPatch, type SyncRecords } from '@/domain/sync/state'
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
import { DATA_VERSION, type PersistenceAdapter, type Snapshot } from './adapter'

const DB_NAME = 'senior-backend-academy'
/** Structure version: changes only when object stores or indexes change. Data shape changes use DATA_VERSION. */
const DB_STRUCTURE_VERSION = 4
const DATA_STORES = ['attempts', 'sessions', 'itemState', 'designs', 'events', 'projects', 'kv'] as const
type Tx = IDBPTransaction<unknown, string[], 'readwrite'>

/** Database name of a profile: the anonymous profile keeps the original name (docs/SYNC_ARCHITECTURE.md, section 4). */
export function databaseName(profile: string | undefined): string {
  return profile ? `${DB_NAME}@${profile}` : DB_NAME
}

/** Increments the write generation inside a learner-data transaction. */
async function bump(tx: Tx): Promise<void> {
  const kv = tx.objectStore('kv')
  const current = ((await kv.get('generation')) as number | undefined) ?? 0
  await kv.put(current + 1, 'generation')
}

async function addTombstones(tx: Tx, tombstones: readonly Tombstone[]): Promise<void> {
  if (!tombstones.length) return
  const store = tx.objectStore('sync')
  const existing = ((await store.get('tombstones')) as Tombstone[] | undefined) ?? []
  await store.put(mergeTombstones(existing, tombstones), 'tombstones')
}

export class IndexedDbAdapter implements PersistenceAdapter {
  readonly kind = 'indexeddb' as const
  private readonly db: IDBPDatabase
  private constructor(db: IDBPDatabase) {
    this.db = db
  }

  /** Opens the database and proves that it can be written and read. Throws if it cannot. */
  static async open(name = DB_NAME, timeoutMs = 3000): Promise<IndexedDbAdapter> {
    if (typeof indexedDB === 'undefined') throw new Error('IndexedDB is not available')
    const opening = openDB(name, DB_STRUCTURE_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('attempts')) {
          const attempts = db.createObjectStore('attempts', { keyPath: 'id' })
          attempts.createIndex('byItem', ['itemId', 'answeredAt'])
          attempts.createIndex('bySession', 'sessionId')
        }
        if (!db.objectStoreNames.contains('sessions')) db.createObjectStore('sessions', { keyPath: 'id' })
        if (!db.objectStoreNames.contains('itemState')) db.createObjectStore('itemState', { keyPath: 'itemId' })
        if (!db.objectStoreNames.contains('designs')) db.createObjectStore('designs', { keyPath: 'id' })
        // Structure version 2: learning events.
        if (!db.objectStoreNames.contains('events')) db.createObjectStore('events', { keyPath: 'id' })
        // Structure version 3: engineering project workspaces.
        if (!db.objectStoreNames.contains('projects')) db.createObjectStore('projects', { keyPath: 'id' })
        if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv')
        if (!db.objectStoreNames.contains('backups')) db.createObjectStore('backups', { autoIncrement: true })
        // Structure version 4 (Part 6.1): sync state, kept out of exports.
        if (!db.objectStoreNames.contains('sync')) db.createObjectStore('sync')
      },
    })
    const timeout = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Opening IndexedDB timed out')), timeoutMs),
    )
    const db = await Promise.race([opening, timeout])
    // Another tab upgrading the structure must not be blocked by this one.
    db.addEventListener('versionchange', () => db.close())
    await db.put('kv', Date.now(), 'probe')
    if ((await db.get('kv', 'probe')) === undefined) throw new Error('IndexedDB write could not be read back')
    return new IndexedDbAdapter(db)
  }

  async load(): Promise<Snapshot> {
    const [attempts, sessions, itemState, designs, settings, dataVersion, stories, events, projects] =
      await Promise.all([
        this.db.getAll('attempts') as Promise<Attempt[]>,
        this.db.getAll('sessions') as Promise<SessionRecord[]>,
        this.db.getAll('itemState') as Promise<ItemState[]>,
        this.db.getAll('designs') as Promise<DesignWorkspace[]>,
        this.db.get('kv', 'settings') as Promise<Settings | undefined>,
        this.db.get('kv', 'dataVersion') as Promise<number | undefined>,
        this.db.get('kv', 'stories') as Promise<Story[] | undefined>,
        this.db.getAll('events') as Promise<LearningEvent[]>,
        this.db.getAll('projects') as Promise<ProjectWorkspace[]>,
      ])
    return {
      dataVersion: dataVersion ?? DATA_VERSION,
      attempts,
      sessions,
      itemState,
      designs,
      stories: stories ?? [],
      events,
      projects,
      settings: { ...DEFAULT_SETTINGS, ...settings },
    }
  }

  /** One learner-data write: the stores it touches plus `kv` for the generation (and `sync` for tombstones). */
  private async write(stores: string[], run: (tx: Tx) => Promise<void> | void, withSync = false): Promise<void> {
    const names = [...new Set([...stores, 'kv', ...(withSync ? ['sync'] : [])])]
    const tx = this.db.transaction(names, 'readwrite') as unknown as Tx
    await run(tx)
    await bump(tx)
    await tx.done
  }

  async putAttempts(attempts: readonly Attempt[]) {
    await this.write(['attempts'], async (tx) => {
      for (const a of attempts) void tx.objectStore('attempts').put(a)
      await tx.objectStore('kv').put(DATA_VERSION, 'dataVersion')
    })
  }
  async putEvents(events: readonly LearningEvent[]) {
    await this.write(['events'], async (tx) => {
      for (const e of events) void tx.objectStore('events').put(e)
      await tx.objectStore('kv').put(DATA_VERSION, 'dataVersion')
    })
  }
  async putSession(session: SessionRecord) {
    await this.write(['sessions'], (tx) =>
      tx
        .objectStore('sessions')
        .put(session)
        .then(() => undefined),
    )
  }
  async deleteSession(id: string, tombstone?: Tombstone) {
    await this.remove('sessions', id, tombstone)
  }
  async putItemState(state: ItemState) {
    await this.write(['itemState'], (tx) =>
      tx
        .objectStore('itemState')
        .put(state)
        .then(() => undefined),
    )
  }
  async putDesign(workspace: DesignWorkspace) {
    await this.write(['designs'], (tx) =>
      tx
        .objectStore('designs')
        .put(workspace)
        .then(() => undefined),
    )
  }
  async deleteDesign(id: string, tombstone?: Tombstone) {
    await this.remove('designs', id, tombstone)
  }
  async putProject(workspace: ProjectWorkspace) {
    await this.write(['projects'], (tx) =>
      tx
        .objectStore('projects')
        .put(workspace)
        .then(() => undefined),
    )
  }
  async deleteProject(id: string, tombstone?: Tombstone) {
    await this.remove('projects', id, tombstone)
  }
  private async remove(store: string, id: string, tombstone: Tombstone | undefined) {
    await this.write(
      [store],
      async (tx) => {
        await tx.objectStore(store).delete(id)
        if (tombstone) await addTombstones(tx, [tombstone])
      },
      !!tombstone,
    )
  }
  async putStories(stories: readonly Story[], tombstones: readonly Tombstone[] = []) {
    await this.write(
      [],
      async (tx) => {
        await tx.objectStore('kv').put([...stories], 'stories')
        await addTombstones(tx, tombstones)
      },
      tombstones.length > 0,
    )
  }
  async patchSettings(patch: Readonly<Record<string, unknown>>) {
    await this.write([], async (tx) => {
      const store = tx.objectStore('kv')
      const merged: Record<string, unknown> = { ...DEFAULT_SETTINGS, ...((await store.get('settings')) as Settings | undefined), ...patch }
      for (const key of Object.keys(merged)) if (merged[key] === undefined) delete merged[key]
      await store.put(merged, 'settings')
    })
  }

  async putSettings(settings: Settings) {
    await this.write([], (tx) =>
      tx
        .objectStore('kv')
        .put(settings, 'settings')
        .then(() => undefined),
    )
  }

  async replaceAll(snapshot: Snapshot) {
    await this.write([...DATA_STORES], (tx) => writeSnapshot(tx, snapshot))
  }

  async readForSync() {
    const tx = this.db.transaction([...DATA_STORES, 'sync'], 'readonly')
    const get = (store: string) => tx.objectStore(store).getAll()
    const kv = tx.objectStore('kv')
    const sync = tx.objectStore('sync')
    const [
      attempts,
      sessions,
      itemState,
      designs,
      events,
      projects,
      settings,
      dataVersion,
      stories,
      generation,
      meta,
      base,
      tombstones,
      conflicts,
      pending,
    ] = await Promise.all([
      get('attempts'),
      get('sessions'),
      get('itemState'),
      get('designs'),
      get('events'),
      get('projects'),
      kv.get('settings'),
      kv.get('dataVersion'),
      kv.get('stories'),
      kv.get('generation'),
      sync.get('meta'),
      sync.get('base'),
      sync.get('tombstones'),
      sync.get('conflicts'),
      sync.get('pending'),
    ])
    await tx.done
    const snapshot: Snapshot = {
      dataVersion: (dataVersion as number | undefined) ?? DATA_VERSION,
      attempts: attempts as Attempt[],
      sessions: sessions as SessionRecord[],
      itemState: itemState as ItemState[],
      designs: designs as DesignWorkspace[],
      stories: (stories as Story[] | undefined) ?? [],
      events: events as LearningEvent[],
      projects: projects as ProjectWorkspace[],
      settings: { ...DEFAULT_SETTINGS, ...(settings as Settings | undefined) },
    }
    const records: SyncRecords = {
      ...EMPTY_SYNC,
      tombstones: (tombstones as Tombstone[] | undefined) ?? [],
      conflicts: (conflicts as SyncRecords['conflicts'] | undefined) ?? [],
    }
    if (meta) records.meta = meta as NonNullable<SyncRecords['meta']>
    if (base) records.base = base as NonNullable<SyncRecords['base']>
    if (pending) records.pending = pending as NonNullable<SyncRecords['pending']>
    return { snapshot, generation: (generation as number | undefined) ?? 0, sync: records }
  }

  async readSyncState() {
    const tx = this.db.transaction(['kv', 'sync'], 'readonly')
    const [generation, meta, base, tombstones, conflicts, pending] = await Promise.all([
      tx.objectStore('kv').get('generation'),
      tx.objectStore('sync').get('meta'),
      tx.objectStore('sync').get('base'),
      tx.objectStore('sync').get('tombstones'),
      tx.objectStore('sync').get('conflicts'),
      tx.objectStore('sync').get('pending'),
    ])
    await tx.done
    const records: SyncRecords = {
      ...EMPTY_SYNC,
      tombstones: (tombstones as Tombstone[] | undefined) ?? [],
      conflicts: (conflicts as SyncRecords['conflicts'] | undefined) ?? [],
    }
    if (meta) records.meta = meta as NonNullable<SyncRecords['meta']>
    if (base) records.base = base as NonNullable<SyncRecords['base']>
    if (pending) records.pending = pending as NonNullable<SyncRecords['pending']>
    return { generation: (generation as number | undefined) ?? 0, sync: records }
  }

  async commitSync(expectedGeneration: number, sync: SyncPatch, snapshot?: Snapshot) {
    const tx = this.db.transaction([...DATA_STORES, 'sync'], 'readwrite') as unknown as Tx
    const generation = ((await tx.objectStore('kv').get('generation')) as number | undefined) ?? 0
    if (generation !== expectedGeneration) {
      tx.abort()
      await tx.done.catch(() => undefined)
      return false
    }
    if (snapshot) await writeSnapshot(tx, snapshot)
    for (const [key, value] of Object.entries(sync)) {
      if (value === undefined) await tx.objectStore('sync').delete(key)
      else await tx.objectStore('sync').put(value, key)
    }
    await tx.done
    return true
  }

  async backup(raw: unknown) {
    const tx = this.db.transaction('backups', 'readwrite')
    await tx.store.add({ at: Date.now(), data: raw })
    const keys = await tx.store.getAllKeys()
    for (const key of keys.slice(0, Math.max(0, keys.length - 2))) void tx.store.delete(key)
    await tx.done
  }

  /** Part 9B.1: sealed history parts, in the sync store under `part:<id>`. */
  async getParts(ids: readonly string[]) {
    const tx = this.db.transaction('sync', 'readonly')
    const bodies = await Promise.all(ids.map((id) => tx.store.get(`${PART_KEY}${id}`) as Promise<PartBody | undefined>))
    await tx.done
    const out = new Map<string, PartBody>()
    ids.forEach((id, i) => {
      if (bodies[i]) out.set(id, bodies[i]!)
    })
    return out
  }

  async putParts(parts: readonly { id: string; body: PartBody }[]) {
    if (!parts.length) return
    const tx = this.db.transaction('sync', 'readwrite')
    for (const p of parts) void tx.store.put(p.body, `${PART_KEY}${p.id}`)
    await tx.done
  }

  async pruneParts(keep: ReadonlySet<string>) {
    const tx = this.db.transaction('sync', 'readwrite')
    const keys = (await tx.store.getAllKeys()) as string[]
    for (const key of keys)
      if (typeof key === 'string' && key.startsWith(PART_KEY) && !keep.has(key.slice(PART_KEY.length))) void tx.store.delete(key)
    await tx.done
  }

  close() {
    this.db.close()
  }
}

const PART_KEY = 'part:'

async function writeSnapshot(tx: Tx, snapshot: Snapshot): Promise<void> {
  for (const store of ['attempts', 'sessions', 'itemState', 'designs', 'events', 'projects'] as const) {
    void tx.objectStore(store).clear()
    for (const record of snapshot[store]) void tx.objectStore(store).put(record)
  }
  const kv = tx.objectStore('kv')
  void kv.put(snapshot.stories, 'stories')
  void kv.put(snapshot.settings, 'settings')
  await kv.put(snapshot.dataVersion, 'dataVersion')
}
