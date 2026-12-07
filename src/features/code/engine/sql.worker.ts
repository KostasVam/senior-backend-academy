/// <reference lib="webworker" />
import { PGlite } from '@electric-sql/pglite'
import { runSql, submitSql, type SqlEngine } from '@/domain/exercise/sqlRun'
import type { SqlRequests, WorkerMessage, WorkerRequest } from './protocol'

const send = (message: WorkerMessage) => self.postMessage(message)

// An in-memory PostgreSQL: nothing is written to disk and nothing leaves the browser.
const engine: Promise<SqlEngine> = PGlite.create().then(
  (db) => {
    send({ type: 'ready' })
    return db as unknown as SqlEngine
  },
  (error: unknown) => {
    send({ type: 'failed', error: String(error) })
    throw error
  },
)

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const { id, op, payload } = event.data
  try {
    const db = await engine
    let value: unknown
    if (op === 'run') {
      const p = payload as SqlRequests['run']['payload']
      value = await runSql(db, p.setup, p.sql, p.check)
    } else if (op === 'submit') {
      const p = payload as SqlRequests['submit']['payload']
      value = await submitSql(db, { setup: p.setup, solution: p.solution, ordered: p.ordered, ...(p.check ? { check: p.check } : {}) }, p.sql)
    } else throw new Error(`unknown operation ${op}`)
    send({ type: 'result', id, ok: true, value })
  } catch (error) {
    send({ type: 'result', id, ok: false, error: error instanceof Error ? error.message : String(error) })
  }
}
