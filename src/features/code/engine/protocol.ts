import type { PythonRun } from '@/domain/exercise/grade'
import type { SqlRunOutput, SqlSubmitOutput } from '@/domain/exercise/sqlRun'

/** Requests the page sends to an engine worker, and what each returns. */
export interface SqlRequests {
  run: { payload: { setup: string; sql: string; check?: string | undefined }; result: SqlRunOutput }
  submit: {
    payload: {
      setup: string
      solution: string
      ordered: boolean
      check?: string | undefined
      datasets?: { label: string; setup: string }[] | undefined
      sql: string
    }
    result: SqlSubmitOutput
  }
}

export interface PythonRequests {
  run: {
    payload: {
      source: string
      testSetup: string
      cases: { call: string; expect: string; example?: boolean | undefined }[]
    }
    result: PythonRun
  }
}

export interface WorkerRequest {
  id: number
  op: string
  payload: unknown
}

export type WorkerMessage =
  | { type: 'ready' }
  | { type: 'failed'; error: string }
  | { type: 'result'; id: number; ok: true; value: unknown }
  | { type: 'result'; id: number; ok: false; error: string }

export type EngineName = 'python' | 'sql'

/** Operations each engine accepts; anything else is dropped by the runner. */
const OPERATIONS: Record<EngineName, readonly string[]> = { python: ['init', 'run'], sql: ['run', 'submit'] }

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/**
 * A request from the app to an engine, as the runner document checks it before passing it on
 * (docs/SYNC_ARCHITECTURE.md, section 12). Python's `init` carries the runtime's base URL, which
 * must be on this site.
 */
export function isWorkerRequest(engine: EngineName, value: unknown, origin: string): value is WorkerRequest {
  if (!isObject(value) || !Number.isInteger(value.id) || typeof value.op !== 'string') return false
  if (!OPERATIONS[engine].includes(value.op)) return false
  if (engine === 'python' && value.op === 'init')
    return typeof value.payload === 'string' && new URL(value.payload, origin).origin === origin
  return isObject(value.payload)
}

/** A message from an engine, as the runner and the app check it: one of four fixed shapes. */
export function isWorkerMessage(value: unknown): value is WorkerMessage {
  if (!isObject(value)) return false
  if (value.type === 'ready') return true
  if (value.type === 'failed') return typeof value.error === 'string'
  if (value.type !== 'result' || !Number.isInteger(value.id)) return false
  return value.ok === true ? 'value' in value : value.ok === false && typeof value.error === 'string'
}

/** Messages on the channel between the app and the runner document. */
export type RunnerToApp = { kind: 'message'; message: WorkerMessage } | { kind: 'error'; message: string }
export type AppToRunner = { kind: 'request'; request: WorkerRequest } | { kind: 'terminate' }
