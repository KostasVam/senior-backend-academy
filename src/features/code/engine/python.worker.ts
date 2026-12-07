/// <reference lib="webworker" />
import { loadPyodide, type PyodideAPI } from 'pyodide'
import { PYTHON_HARNESS } from '@/domain/exercise/grade'
import { removeCapabilities } from './isolate'
import type { PythonRequests, WorkerMessage, WorkerRequest } from './protocol'

const send = (message: WorkerMessage) => self.postMessage(message)

type Runner = (source: string, testSetup: string, cases: string) => string
let runner: Promise<Runner> | undefined

const refuse = () => Promise.reject(new Error('Installing or loading packages is disabled in the Code Lab.'))

/** CPython compiled to WebAssembly, loaded from this site's own files, then cut off from the network and storage. */
async function start(indexURL: string): Promise<Runner> {
  try {
    const py: PyodideAPI = await loadPyodide({ indexURL })
    py.runPython(PYTHON_HARNESS)
    // Learner code can reach this object from Python as `pyodide_js`.
    Object.assign(py, { loadPackage: refuse, loadPackagesFromImports: refuse })
    const left = removeCapabilities(self, self.navigator)
    if (left.length) throw new Error(`this browser would not let the engine give up ${left.join(', ')}, so it will not run code`)
    send({ type: 'ready' })
    return py.globals.get('__run') as Runner
  } catch (error) {
    send({ type: 'failed', error: error instanceof Error ? error.message : String(error) })
    throw error
  }
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const { id, op, payload } = event.data
  if (op === 'init') {
    runner ??= start(payload as string)
    return
  }
  try {
    if (!runner) throw new Error('the Python engine was not initialised')
    const run = await runner
    const p = payload as PythonRequests['run']['payload']
    send({ type: 'result', id, ok: true, value: JSON.parse(run(p.source, p.testSetup, JSON.stringify(p.cases))) })
  } catch (error) {
    send({ type: 'result', id, ok: false, error: error instanceof Error ? error.message : String(error) })
  }
}
