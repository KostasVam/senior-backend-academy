/**
 * The cloud side of sync as the engine sees it: pull and a compare-and-swap push
 * (supabase/migrations, docs/SYNC_ARCHITECTURE.md section 8). The engine depends only on this
 * interface, so it is tested against an in-memory model and against a local Supabase stack.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { CloudEnvelope } from '@/domain/sync/envelope'
import type { PartBody } from '@/domain/sync/history'

export interface RemoteSnapshot {
  revision: number
  epoch: number
  dataVersion: number
  /** null after a reset: the cloud profile exists but is empty. */
  payload: unknown
}

export interface PushRequest {
  expectedRevision: number
  expectedEpoch: number
  opId: string
  envelope: CloudEnvelope
  backupReason?: 'before-conflict' | 'before-format-change' | undefined
}

export type RemoteErrorCode =
  | 'stale_revision'
  | 'epoch_mismatch'
  | 'snapshot_too_large'
  | 'data_version_downgrade'
  | 'sync_format_downgrade'
  | 'invalid_payload'
  /** Part 9B.1: a head named a history part the cloud does not hold; nothing was written. */
  | 'missing_part'
  | 'part_too_large'
  | 'backup_not_found'
  | 'nothing_to_reset'
  | 'auth'
  | 'network'
  | 'unknown'

export class RemoteError extends Error {
  readonly code: RemoteErrorCode
  constructor(code: RemoteErrorCode, message?: string) {
    super(message ?? code)
    this.code = code
    this.name = 'RemoteError'
  }
}

export interface Remote {
  pull(): Promise<RemoteSnapshot | null>
  push(request: PushRequest): Promise<{ revision: number; epoch: number }>
  /** Part 9B.1: sealed history parts. Absent, or `supported()` false, where the cloud has no part store. */
  parts?: PartsRemote
}

/** The cloud's store of sealed history parts (supabase/migrations/20261222000000_history_parts.sql). */
export interface PartsRemote {
  /** Whether the database has the part store; false for a database without the Part 9B.1 migration. */
  supported(): Promise<boolean>
  /** Stores a part; storing one that is already there changes nothing. */
  put(id: string, body: PartBody): Promise<void>
  /** The named parts this account holds; a part it does not hold is simply not returned. */
  get(ids: readonly string[]): Promise<{ id: string; body: unknown }[]>
  /** Which of the named parts (at most `PART_IDS_PER_REQUEST`) the cloud already holds. */
  held(ids: readonly string[]): Promise<Set<string>>
}

/** Part ids asked about in one `held` request. */
export const PART_IDS_PER_REQUEST = 1000

/** Parts asked for in one request: at most this many (each is about 1 MiB). */
export const PARTS_PER_REQUEST = 4

/** One cloud backup, as listed (without its payload). */
export interface BackupInfo {
  id: string
  revision: number
  epoch: number
  dataVersion: number
  reason: string
  counts: Record<string, number>
  sizeBytes: number
  createdAt: string
}

/** The recovery and deletion functions (docs/SYNC_ARCHITECTURE.md, section 10). */
export interface RecoveryRemote extends Remote {
  listBackups(): Promise<BackupInfo[]>
  getBackup(
    id: string,
  ): Promise<{ info: Pick<BackupInfo, 'id' | 'revision' | 'epoch' | 'dataVersion' | 'createdAt'>; payload: unknown }>
  restoreBackup(id: string, expectedRevision: number, opId: string): Promise<{ revision: number; epoch: number }>
  resetProgress(expectedEpoch: number, keepBackup: boolean): Promise<{ revision: number; epoch: number }>
  deleteCloudData(): Promise<void>
  deleteAccount(): Promise<void>
}

const SERVER_CODES: readonly RemoteErrorCode[] = [
  'stale_revision',
  'epoch_mismatch',
  'snapshot_too_large',
  'data_version_downgrade',
  'sync_format_downgrade',
  'invalid_payload',
  'missing_part',
  'part_too_large',
]

/** Maps a PostgREST or network error to what the engine needs to decide. Never includes tokens. */
export function classify(error: { message?: string; code?: string; status?: number } | null | undefined): RemoteError {
  const message = error?.message ?? ''
  const known = SERVER_CODES.find((c) => message === c)
  if (known) return new RemoteError(known)
  if (
    message === 'not_authenticated' ||
    error?.code === 'PGRST301' ||
    error?.code === 'PGRST303' ||
    error?.status === 401 ||
    /JWT/i.test(message)
  )
    return new RemoteError('auth', 'The sign-in is no longer valid.')
  if (
    /fetch|network|timeout|Load failed|NetworkError/i.test(message) ||
    error?.status === undefined ||
    (error.status ?? 0) >= 500
  )
    return new RemoteError('network', 'The sync service did not answer.')
  return new RemoteError('unknown', 'The sync service refused the request.')
}

export function supabaseRemote(client: SupabaseClient): RecoveryRemote {
  const call = async <T>(fn: string, args?: Record<string, unknown>): Promise<T> => {
    const { data, error, status } = await client.rpc(fn, args)
    if (error) throw classify({ ...error, status })
    return data as T
  }
  type Rev = { revision: number; epoch: number }[]
  const first = (rows: Rev | null) => {
    const row = rows?.[0]
    if (!row) throw new RemoteError('unknown', 'The sync service returned no revision.')
    return { revision: Number(row.revision), epoch: row.epoch }
  }
  return {
    async listBackups() {
      const rows = await call<
        | {
            id: string
            revision: number
            epoch: number
            data_version: number
            reason: string
            counts: Record<string, number> | null
            size_bytes: number
            created_at: string
          }[]
        | null
      >('list_backups')
      return (rows ?? []).map((r) => ({
        id: r.id,
        revision: Number(r.revision),
        epoch: r.epoch,
        dataVersion: r.data_version,
        reason: r.reason,
        counts: r.counts ?? {},
        sizeBytes: r.size_bytes,
        createdAt: r.created_at,
      }))
    },
    async getBackup(id) {
      const rows = await call<
        | { id: string; revision: number; epoch: number; data_version: number; payload: unknown; created_at: string }[]
        | null
      >('get_backup', { p_id: id })
      const r = rows?.[0]
      if (!r) throw new RemoteError('backup_not_found')
      return {
        info: {
          id: r.id,
          revision: Number(r.revision),
          epoch: r.epoch,
          dataVersion: r.data_version,
          createdAt: r.created_at,
        },
        payload: r.payload,
      }
    },
    async restoreBackup(id, expectedRevision, opId) {
      return first(
        await call<Rev>('restore_backup', { p_id: id, p_expected_revision: expectedRevision, p_op_id: opId }),
      )
    },
    async resetProgress(expectedEpoch, keepBackup) {
      return first(await call<Rev>('reset_progress', { p_expected_epoch: expectedEpoch, p_keep_backup: keepBackup }))
    },
    async deleteCloudData() {
      await call('delete_cloud_data')
    },
    async deleteAccount() {
      await call('delete_my_account')
    },
    parts: (() => {
      let known: boolean | undefined
      return {
        async supported() {
          if (known !== undefined) return known
          const { data, error, status } = await client.rpc('sync_capabilities')
          if (error) {
            // PostgREST answers PGRST202 (404) when the function does not exist: an older database.
            if (error.code === 'PGRST202' || status === 404) return (known = false)
            throw classify({ ...error, status })
          }
          return (known = (data as { parts?: unknown } | null)?.parts === true)
        },
        async put(id: string, body: PartBody) {
          await call('put_history_part', { p_id: id, p_payload: body })
        },
        async get(ids: readonly string[]) {
          const rows = await call<{ id: string; payload: unknown }[] | null>('get_history_parts', { p_ids: ids })
          return (rows ?? []).map((r) => ({ id: r.id, body: r.payload }))
        },
        async held(ids: readonly string[]) {
          const rows = await call<string[] | null>('held_history_parts', { p_ids: ids })
          return new Set(rows ?? [])
        },
      } satisfies PartsRemote
    })(),
    async pull() {
      const { data, error, status } = await client.rpc('pull_snapshot')
      if (error) throw classify({ ...error, status })
      const row = (data as { revision: number; epoch: number; data_version: number; payload: unknown }[] | null)?.[0]
      return row
        ? { revision: Number(row.revision), epoch: row.epoch, dataVersion: row.data_version, payload: row.payload }
        : null
    },
    async push(request) {
      const { data, error, status } = await client.rpc('push_snapshot', {
        p_expected_revision: request.expectedRevision,
        p_expected_epoch: request.expectedEpoch,
        p_op_id: request.opId,
        p_data_version: request.envelope.dataVersion,
        p_payload: request.envelope,
        ...(request.backupReason ? { p_backup_reason: request.backupReason } : {}),
      })
      if (error) throw classify({ ...error, status })
      const row = (data as { revision: number; epoch: number }[] | null)?.[0]
      if (!row) throw new RemoteError('unknown', 'The sync service returned no revision.')
      return { revision: Number(row.revision), epoch: row.epoch }
    },
  }
}
