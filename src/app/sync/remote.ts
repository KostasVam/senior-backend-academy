/**
 * The cloud side of sync as the engine sees it: pull and a compare-and-swap push
 * (supabase/migrations, docs/SYNC_ARCHITECTURE.md section 8). The engine depends only on this
 * interface, so it is tested against an in-memory model and against a local Supabase stack.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { CloudEnvelope } from '@/domain/sync/envelope'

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
  backupReason?: 'before-conflict' | undefined
}

export type RemoteErrorCode =
  | 'stale_revision'
  | 'epoch_mismatch'
  | 'snapshot_too_large'
  | 'data_version_downgrade'
  | 'invalid_payload'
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
}

const SERVER_CODES: readonly RemoteErrorCode[] = [
  'stale_revision',
  'epoch_mismatch',
  'snapshot_too_large',
  'data_version_downgrade',
  'invalid_payload',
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

export function supabaseRemote(client: SupabaseClient): Remote {
  return {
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
