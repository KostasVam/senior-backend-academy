/// <reference lib="webworker" />
import { loadPyodide } from 'pyodide'
import { PYTHON_HARNESS } from '@/domain/exercise/grade'
import type { PythonRequests, WorkerMessage, WorkerRequest } from './protocol'

const send = (message: WorkerMessage) => self.postMessage(message)

type Runner = (source: string, testSetup: string, cases: string) => string
let runner: Promise<Runner> | undefined

/** CPython compiled to WebAssembly, loaded from this site's own files. */
function start(indexURL: string): Promise<Runner> {
  return loadPyodide({ indexURL }).then(
    (py) => {
      py.runPython(PYTHON_HARNESS)
      send({ type: 'ready' })
      return py.globals.get('__run') as Runner
    },
    (error: unknown) => {
      send({ type: 'failed', error: String(error) })
      throw error
    },
  )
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
