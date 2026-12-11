/**
 * The two Code Lab engines. Each runs in its own worker inside the runner document
 * (src/runner/main.ts, runner.html), whose Content Security Policy allows requests to this site
 * only. See `engineClient.ts` for the request lifecycle and `isolate.ts` for what the workers
 * give up before running code.
 */
import { EngineClient } from './engineClient'
import type { PythonRequests, SqlRequests } from './protocol'
import { RunnerWorker } from './runnerBridge'

export { EngineStopped, type EngineStatus } from './engineClient'

export const sqlEngine = new EngineClient<SqlRequests>(() => new RunnerWorker('sql'))

export const pythonEngine = new EngineClient<PythonRequests>(
  () => new RunnerWorker('python'),
  // The Python runtime files are copied to "pyodide/" next to index.html at build time.
  () => new URL('pyodide/', document.baseURI).href,
)
