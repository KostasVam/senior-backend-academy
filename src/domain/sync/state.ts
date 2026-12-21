/**
 * Sync state kept on the device, in the profile's `sync` store. Never exported, never sent to the
 * cloud except as the envelope itself (docs/SYNC_ARCHITECTURE.md, section 5).
 */
import type { CloudEnvelope } from './envelope'
import type { Conflict, Tombstone } from './merge'

export interface SyncMeta {
  /** The account this profile belongs to. A push is refused unless the signed-in user matches. */
  userId: string
  /** Learner chose to sync this profile. */
  enabled: boolean
  /** Cloud revision and epoch of `base`. 0/0 before the first successful sync. */
  revision: number
  epoch: number
  /** The local write generation that `base` reflects; a larger current generation means changes are pending. */
  syncedGeneration: number
  lastSyncAt?: number
  /** Set when the cloud epoch moved past ours: automatic sync stops until the learner chooses. */
  epochMismatch?: number
  /** Part 9B.1: the size of the cloud copy this device last acknowledged, for the storage status. */
  cloud?: CloudUsage
}

/** What the acknowledged cloud copy occupies: the head (measured as the database does) and its parts. */
export interface CloudUsage {
  format: number
  /** The head (format 2) or the whole snapshot (format 1); limited to MAX_SNAPSHOT_BYTES. */
  headBytes: number
  parts: number
  partBytes: number
}

/** A push whose outcome is unknown (the response may have been lost): retried with the same id and payload. */
export interface PendingPush {
  opId: string
  expectedRevision: number
  expectedEpoch: number
  /** The local generation the envelope reflects. */
  generation: number
  envelope: CloudEnvelope
  backupReason?: 'before-conflict' | 'before-format-change'
}

export interface SyncRecords {
  meta?: SyncMeta
  pending?: PendingPush
  /** The last envelope both sides acknowledged: the common ancestor of the next merge. */
  base?: CloudEnvelope
  /** Deletions on this device, and those received; cleared only by a new epoch. */
  tombstones: Tombstone[]
  /** Open conflicts awaiting the learner's review. */
  conflicts: Conflict[]
}

export const EMPTY_SYNC: SyncRecords = { tombstones: [], conflicts: [] }

/** Sync records to write; an explicit `undefined` removes one. */
export type SyncPatch = { [K in keyof SyncRecords]?: SyncRecords[K] | undefined }
