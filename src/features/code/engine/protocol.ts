import type { PythonRun } from '@/domain/exercise/grade'
import type { SqlRunOutput, SqlSubmitOutput } from '@/domain/exercise/sqlRun'

/** Requests the page sends to an engine worker, and what each returns. */
export interface SqlRequests {
  run: { payload: { setup: string; sql: string; check?: string | undefined }; result: SqlRunOutput }
  submit: { payload: { setup: string; solution: string; ordered: boolean; check?: string | undefined; datasets?: { label: string; setup: string }[] | undefined; sql: string }; result: SqlSubmitOutput }
}

export interface PythonRequests {
  run: { payload: { source: string; testSetup: string; cases: { call: string; expect: string; example?: boolean | undefined }[] }; result: PythonRun }
}

export interface WorkerRequest {
  id: number
  op: string
  payload: unknown
}

export type WorkerMessage = { type: 'ready' } | { type: 'failed'; error: string } | { type: 'result'; id: number; ok: true; value: unknown } | { type: 'result'; id: number; ok: false; error: string }
