/**
 * What the interface shows about cloud sync (docs/SYNC_ARCHITECTURE.md, section 8). Imported at
 * start-up by the shell, so it holds plain state only and never loads the Supabase client.
 *
 * A local save and a cloud sync are different things: the store reports local saves
 * (`saveError`); this reports only whether the cloud has the latest local changes.
 */
import type { CloudUsage } from '@/domain/sync/state'
import { create } from 'zustand'
import type { ProfileAccount } from '../profile'

export type SyncState =
  /** Not configured, or no account on this device's open profile. */
  | 'local-only'
  /** Signed in, but the learner has not turned sync on (or turned it off). */
  | 'disabled'
  | 'connecting'
  /** Local and cloud histories met for the first time: the learner must review before upload. */
  | 'reconcile-required'
  | 'up-to-date'
  | 'pending'
  | 'syncing'
  | 'offline'
  | 'auth-required'
  | 'conflict'
  /** The service did not answer (or the project is paused); local study continues. */
  | 'cloud-unavailable'
  | 'failed'

export interface SyncStatus {
  /** Whether this build has a cloud configuration at all. */
  available: boolean
  state: SyncState
  /** The signed-in account of the open profile. */
  account?: ProfileAccount
  /** A first sign-in on this device, waiting for the learner's choice of profile. */
  firstSignIn?: ProfileAccount
  /** The learner turned sync on for the open account profile. */
  enabled?: boolean
  lastSyncAt?: number
  revision?: number
  conflicts: number
  /** A plain-language explanation of the last problem, when there is one. */
  message?: string
  /** Part 9B.1: what the cloud copy this device last acknowledged occupies. */
  usage?: CloudUsage
}

export const useSyncStatus = create<SyncStatus>(() => ({ available: false, state: 'local-only', conflicts: 0 }))

/** A patch; an explicit `undefined` clears an optional field. */
export type SyncStatusPatch = { [K in keyof SyncStatus]?: SyncStatus[K] | undefined }

export function setSyncStatus(patch: SyncStatusPatch): void {
  useSyncStatus.setState(patch as Partial<SyncStatus>)
}

/** Short labels for the indicator; never a colour alone. */
export const STATE_LABEL: Record<SyncState, string> = {
  'local-only': 'Local only',
  disabled: 'Sync off',
  connecting: 'Connecting',
  'reconcile-required': 'Action required',
  'up-to-date': 'Synced',
  pending: 'Changes pending',
  syncing: 'Syncing',
  offline: 'Offline — changes saved locally',
  'auth-required': 'Sign in again',
  conflict: 'Action required',
  'cloud-unavailable': 'Cloud unavailable — saved locally',
  failed: 'Sync failed — saved locally',
}
