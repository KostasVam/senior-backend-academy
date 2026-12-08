/**
 * Storage abstraction. The application talks to this interface only, so the
 * IndexedDB implementation can be swapped for the in-memory one in tests and
 * when the browser refuses persistent storage (some private-browsing modes).
 */
import type { Attempt, DesignWorkspace, ItemState, LearningEvent, ProjectWorkspace, SessionRecord, Settings, Story } from '@/domain/types'

/** Version of the persisted data shape. Bump it together with a migration in migrations.ts. */
export const DATA_VERSION = 5

export interface Snapshot {
  dataVersion: number
  attempts: Attempt[]
  sessions: SessionRecord[]
  itemState: ItemState[]
  designs: DesignWorkspace[]
  /** Behavioural stories. Absent in files written before the story bank existed; read as empty. */
  stories: Story[]
  /** Study activity that is not a graded answer (lessons, skips, overrides). Added in data version 2. */
  events: LearningEvent[]
  /** Engineering project workspaces: reported by the learner, never evidence. Added in data version 5. */
  projects: ProjectWorkspace[]
  settings: Settings
}

export interface PersistenceAdapter {
  readonly kind: 'indexeddb' | 'memory'
  /** Reads everything. `dataVersion` is what was last written, or the current version for an empty store. */
  load(): Promise<Snapshot>
  putAttempts(attempts: readonly Attempt[]): Promise<void>
  /** Events are immutable, like attempts. */
  putEvents(events: readonly LearningEvent[]): Promise<void>
  putSession(session: SessionRecord): Promise<void>
  deleteSession(id: string): Promise<void>
  putItemState(state: ItemState): Promise<void>
  putDesign(workspace: DesignWorkspace): Promise<void>
  deleteDesign(id: string): Promise<void>
  putProject(workspace: ProjectWorkspace): Promise<void>
  deleteProject(id: string): Promise<void>
  /** Stories are few and small, so the whole list is written at once. */
  putStories(stories: readonly Story[]): Promise<void>
  putSettings(settings: Settings): Promise<void>
  /** Replaces all data in one transaction. */
  replaceAll(snapshot: Snapshot): Promise<void>
  /** Keeps a copy of the data as it was before a migration (the last two are retained). */
  backup(raw: unknown): Promise<void>
}
