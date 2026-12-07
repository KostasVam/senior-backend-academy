/// <reference lib="webworker" />
import { PGlite } from '@electric-sql/pglite'
import { capRows, ResetFailed, runSql, submitSql, type SqlEngine } from '@/domain/exercise/sqlRun'
import { removeCapabilities } from './isolate'
import type { SqlRequests, WorkerMessage, WorkerRequest } from './protocol'

const send = (message: WorkerMessage) => self.postMessage(message)

/** Rows sent back to the page. Comparison happens here, on the full result. */
const MAX_ROWS_SHOWN = 500

// An in-memory PostgreSQL: nothing is written to disk. SQL cannot call JavaScript, but the
// worker gives up the network and storage anyway, as the Python worker does.
const engine: Promise<SqlEngine> = PGlite.create().then(
  (db) => {
    const left = removeCapabilities(self, self.navigator)
    if (left.length) throw new Error(`this browser would not let the engine give up ${left.join(', ')}, so it will not run code`)
    send({ type: 'ready' })
    return db as unknown as SqlEngine
  },
).catch((error: unknown) => {
  send({ type: 'failed', error: error instanceof Error ? error.message : String(error) })
  throw error
})

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const { id, op, payload } = event.data
  try {
    const db = await engine
    let value: unknown
    if (op === 'run') {
      const p = payload as SqlRequests['run']['payload']
      value = capRows(await runSql(db, p.setup, p.sql, p.check), MAX_ROWS_SHOWN)
    } else if (op === 'submit') {
      const p = payload as SqlRequests['submit']['payload']
      value = capRows(await submitSql(db, { setup: p.setup, solution: p.solution, ordered: p.ordered, datasets: p.datasets, ...(p.check ? { check: p.check } : {}) }, p.sql), MAX_ROWS_SHOWN)
    } else throw new Error(`unknown operation ${op}`)
    send({ type: 'result', id, ok: true, value })
  } catch (error) {
    send({ type: 'result', id, ok: false, error: error instanceof Error ? error.message : String(error) })
    // The database could not be cleaned, so this worker must not run anything else.
    if (error instanceof ResetFailed) send({ type: 'failed', error: error.message })
  }
}
