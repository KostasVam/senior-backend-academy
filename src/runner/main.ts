/**
 * The Code Lab runner document (runner.html). The app embeds it in a hidden frame and asks it to
 * start engine workers. The workers are created here, from `blob:` URLs, so they inherit this
 * document's Content Security Policy, whose connect-src is only this site, even when the app's
 * policy also allows the cloud sync service (docs/SYNC_ARCHITECTURE.md, section 12).
 *
 * This page never receives credentials or learner data other than the code and exercise data of
 * a run. It accepts messages only from the page that embeds it, on this origin, and passes on only
 * requests and results of the fixed shapes in protocol.ts.
 */
import pythonWorkerUrl from '@/features/code/engine/python.worker.ts?worker&url'
import sqlWorkerUrl from '@/features/code/engine/sql.worker.ts?worker&url'
import {
  isWorkerMessage,
  isWorkerRequest,
  type AppToRunner,
  type EngineName,
  type RunnerToApp,
} from '@/features/code/engine/protocol'

const URLS: Record<EngineName, string> = { python: pythonWorkerUrl, sql: sqlWorkerUrl }

/** Starts a module worker through a `blob:` wrapper that imports the real script, so it inherits this document's policy. */
function startIsolatedWorker(url: string, name: string): Worker {
  const script = new URL(url, import.meta.url).href
  const wrapper = URL.createObjectURL(new Blob([`import ${JSON.stringify(script)};`], { type: 'text/javascript' }))
  const worker = new Worker(wrapper, { type: 'module', name })
  // The browser fetches the wrapper when the worker starts; give it time before revoking.
  setTimeout(() => URL.revokeObjectURL(wrapper), 60_000)
  return worker
}

function connect(engine: EngineName, port: MessagePort): void {
  const worker = startIsolatedWorker(URLS[engine], `${engine}-engine`)
  const send = (message: RunnerToApp) => port.postMessage(message)
  worker.onmessage = (event: MessageEvent<unknown>) => {
    if (isWorkerMessage(event.data)) send({ kind: 'message', message: event.data })
  }
  worker.onerror = (event) => {
    event.preventDefault()
    send({ kind: 'error', message: typeof event.message === 'string' ? event.message : 'The engine failed.' })
  }
  port.onmessage = (event: MessageEvent<AppToRunner>) => {
    const data = event.data as Partial<AppToRunner> | null
    if (data?.kind === 'terminate') {
      worker.terminate()
      port.close()
    } else if (data?.kind === 'request' && isWorkerRequest(engine, data.request, location.origin)) {
      worker.postMessage(data.request)
    }
  }
}

window.addEventListener('message', (event: MessageEvent<unknown>) => {
  if (event.source !== window.parent || event.origin !== location.origin) return
  const data = event.data as { type?: unknown; engine?: unknown } | null
  const port = event.ports[0]
  if (data?.type !== 'sba-runner-start' || (data.engine !== 'python' && data.engine !== 'sql') || !port) return
  connect(data.engine, port)
})

if (window.parent !== window) window.parent.postMessage({ type: 'sba-runner-ready' }, location.origin)
