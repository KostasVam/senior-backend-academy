import { openDB, type IDBPDatabase } from 'idb'
import { DEFAULT_SETTINGS, type Attempt, type DesignWorkspace, type ItemState, type LearningEvent, type ProjectWorkspace, type SessionRecord, type Settings, type Story } from '@/domain/types'
import { DATA_VERSION, type PersistenceAdapter, type Snapshot } from './adapter'

const DB_NAME = 'senior-backend-academy'
/** Structure version: changes only when object stores or indexes change. Data shape changes use DATA_VERSION. */
const DB_STRUCTURE_VERSION = 3
const STORES = ['attempts', 'sessions', 'itemState', 'designs', 'events', 'projects', 'kv', 'backups'] as const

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
      },
    })
    const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Opening IndexedDB timed out')), timeoutMs))
    const db = await Promise.race([opening, timeout])
    // Another tab upgrading the structure must not be blocked by this one.
    db.addEventListener('versionchange', () => db.close())
    await db.put('kv', Date.now(), 'probe')
    if ((await db.get('kv', 'probe')) === undefined) throw new Error('IndexedDB write could not be read back')
    return new IndexedDbAdapter(db)
  }

  async load(): Promise<Snapshot> {
    const [attempts, sessions, itemState, designs, settings, dataVersion, stories, events, projects] = await Promise.all([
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

  async putAttempts(attempts: readonly Attempt[]) {
    const tx = this.db.transaction(['attempts', 'kv'], 'readwrite')
    for (const a of attempts) void tx.objectStore('attempts').put(a)
    void tx.objectStore('kv').put(DATA_VERSION, 'dataVersion')
    await tx.done
  }
  async putEvents(events: readonly LearningEvent[]) {
    const tx = this.db.transaction(['events', 'kv'], 'readwrite')
    for (const e of events) void tx.objectStore('events').put(e)
    void tx.objectStore('kv').put(DATA_VERSION, 'dataVersion')
    await tx.done
  }
  async putSession(session: SessionRecord) {
    await this.db.put('sessions', session)
  }
  async deleteSession(id: string) {
    await this.db.delete('sessions', id)
  }
  async putItemState(state: ItemState) {
    await this.db.put('itemState', state)
  }
  async putDesign(workspace: DesignWorkspace) {
    await this.db.put('designs', workspace)
  }
  async deleteDesign(id: string) {
    await this.db.delete('designs', id)
  }
  async putProject(workspace: ProjectWorkspace) {
    await this.db.put('projects', workspace)
  }
  async deleteProject(id: string) {
    await this.db.delete('projects', id)
  }
  async putStories(stories: readonly Story[]) {
    await this.db.put('kv', [...stories], 'stories')
  }
  async putSettings(settings: Settings) {
    await this.db.put('kv', settings, 'settings')
  }

  async replaceAll(snapshot: Snapshot) {
    const tx = this.db.transaction([...STORES].filter((s) => s !== 'backups'), 'readwrite')
    for (const store of ['attempts', 'sessions', 'itemState', 'designs', 'events', 'projects'] as const) {
      void tx.objectStore(store).clear()
      for (const record of snapshot[store]) void tx.objectStore(store).put(record)
    }
    void tx.objectStore('kv').put(snapshot.stories, 'stories')
    void tx.objectStore('kv').put(snapshot.settings, 'settings')
    void tx.objectStore('kv').put(snapshot.dataVersion, 'dataVersion')
    await tx.done
  }

  async backup(raw: unknown) {
    const tx = this.db.transaction('backups', 'readwrite')
    await tx.store.add({ at: Date.now(), data: raw })
    const keys = await tx.store.getAllKeys()
    for (const key of keys.slice(0, Math.max(0, keys.length - 2))) void tx.store.delete(key)
    await tx.done
  }

  close() {
    this.db.close()
  }
}
