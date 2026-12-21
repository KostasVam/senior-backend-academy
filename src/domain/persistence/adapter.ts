/**
 * Storage abstraction. The application talks to this interface only, so the
 * IndexedDB implementation can be swapped for the in-memory one in tests and
 * when the browser refuses persistent storage (some private-browsing modes).
 */
import type { PartBody } from '@/domain/sync/history'
import type { Tombstone } from '@/domain/sync/merge'
import type { SyncPatch, SyncRecords } from '@/domain/sync/state'
import type {
  Attempt,
  DesignWorkspace,
  ItemState,
  LearningEvent,
  ProjectWorkspace,
  SessionRecord,
  Settings,
  Story,
} from '@/domain/types'

/** Version of the persisted data shape. Bump it together with a migration in migrations.ts. */
export const DATA_VERSION = 6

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
  /** Deletes; the tombstone (kept in the sync store, never exported) stops a stale device restoring it. */
  deleteSession(id: string, tombstone?: Tombstone): Promise<void>
  putItemState(state: ItemState): Promise<void>
  putDesign(workspace: DesignWorkspace): Promise<void>
  deleteDesign(id: string, tombstone?: Tombstone): Promise<void>
  putProject(workspace: ProjectWorkspace): Promise<void>
  deleteProject(id: string, tombstone?: Tombstone): Promise<void>
  /** Stories are few and small, so the whole list is written at once. */
  putStories(stories: readonly Story[], tombstones?: readonly Tombstone[]): Promise<void>
  putSettings(settings: Settings): Promise<void>
  /**
   * Applies a change to the stored settings in one transaction: the keys of `patch` replace the
   * stored ones (an `undefined` value removes the key) and the rest of what is stored is kept. A tab
   * whose settings on screen are older than what another tab stored therefore changes only what the
   * learner changed (Part 9B review).
   */
  patchSettings(patch: Readonly<Record<string, unknown>>): Promise<void>
  /** Replaces all data in one transaction. */
  replaceAll(snapshot: Snapshot): Promise<void>
  /** Keeps a copy of the data as it was before a migration (the last two are retained). */
  backup(raw: unknown): Promise<void>
  /**
   * Part 6.1. Reads learner data, the write generation and the sync state in one consistent
   * read. Every learner-data write above increments the generation in the same transaction.
   */
  readForSync(): Promise<{ snapshot: Snapshot; generation: number; sync: SyncRecords }>
  /** Part 9B.1. The write generation and the sync state, without the learner data (cheap). */
  readSyncState(): Promise<{ generation: number; sync: SyncRecords }>
  /**
   * Writes sync state and, when `snapshot` is given, replaces the learner data with it, all in one
   * transaction, and only if no learner write happened since `expectedGeneration` was read.
   * Returns false (writing nothing) when one did. Sync writes do not change the generation.
   */
  commitSync(expectedGeneration: number, sync: SyncPatch, snapshot?: Snapshot): Promise<boolean>
  /**
   * Part 9B.1. Sealed history parts of the cloud copy (src/domain/sync/history.ts), kept on the device
   * so that each is downloaded once. Stored in the profile's own sync store, so one account never
   * sees another's. A part is written only after it was checked against its id, or sealed here.
   */
  getParts(ids: readonly string[]): Promise<Map<string, PartBody>>
  putParts(parts: readonly { id: string; body: PartBody }[]): Promise<void>
  /** Removes the stored parts not in `keep`. */
  pruneParts(keep: ReadonlySet<string>): Promise<void>
}
