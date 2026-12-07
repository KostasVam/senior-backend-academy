/**
 * The two Code Lab engines. Each runs in its own worker; see `engineClient.ts` for the
 * request lifecycle and `isolate.ts` for what the workers give up before running code.
 */
import { EngineClient } from './engineClient'
import type { PythonRequests, SqlRequests } from './protocol'
import pythonWorkerUrl from './python.worker.ts?worker&url'
import sqlWorkerUrl from './sql.worker.ts?worker&url'

export { EngineStopped, type EngineStatus } from './engineClient'

/**
 * Starts a module worker through a `blob:` wrapper that imports the real script.
 *
 * A worker loaded from its own URL takes its Content Security Policy from that script's
 * HTTP headers, which GitHub Pages cannot set. A worker started from a `blob:` URL
 * inherits the page's policy instead, so the page's `connect-src 'self'` applies to
 * learner code too.
 */
function startIsolatedWorker(url: string, name: string): Worker {
  const script = new URL(url, import.meta.url).href
  const wrapper = URL.createObjectURL(new Blob([`import ${JSON.stringify(script)};`], { type: 'text/javascript' }))
  const worker = new Worker(wrapper, { type: 'module', name })
  // The browser fetches the wrapper when the worker starts; give it time before revoking.
  setTimeout(() => URL.revokeObjectURL(wrapper), 60_000)
  return worker
}

export const sqlEngine = new EngineClient<SqlRequests>(() => startIsolatedWorker(sqlWorkerUrl, 'sql-engine'))

export const pythonEngine = new EngineClient<PythonRequests>(
  () => startIsolatedWorker(pythonWorkerUrl, 'python-engine'),
  // The Python runtime files are copied to "pyodide/" next to index.html at build time.
  () => new URL('pyodide/', document.baseURI).href,
)
