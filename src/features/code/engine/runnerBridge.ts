/**
 * The app's side of the Code Lab runner (src/runner/main.ts). Each engine worker lives in the
 * runner document, which has its own, stricter Content Security Policy; the app talks to it over
 * a MessageChannel and accepts only messages of the fixed shapes in protocol.ts.
 */
import type { WorkerLike } from './engineClient'
import {
  isWorkerMessage,
  type AppToRunner,
  type EngineName,
  type RunnerToApp,
  type WorkerMessage,
  type WorkerRequest,
} from './protocol'

let runner: Promise<Window> | undefined

/** Embeds the runner document once and resolves when it has said it is ready. */
function runnerWindow(): Promise<Window> {
  runner ??= new Promise<Window>((resolve) => {
    const frame = document.createElement('iframe')
    frame.src = new URL('runner.html', document.baseURI).href
    frame.title = 'Code Lab runner'
    frame.hidden = true
    frame.tabIndex = -1
    frame.setAttribute('aria-hidden', 'true')
    const onMessage = (event: MessageEvent<unknown>) => {
      const data = event.data as { type?: unknown } | null
      if (event.source !== frame.contentWindow || event.origin !== location.origin || data?.type !== 'sba-runner-ready')
        return
      window.removeEventListener('message', onMessage)
      resolve(frame.contentWindow as Window)
    }
    window.addEventListener('message', onMessage)
    document.body.append(frame)
  })
  return runner
}

/** A worker in the runner document. The engine client's start limit covers a runner that never answers. */
export class RunnerWorker implements WorkerLike {
  onmessage: ((event: MessageEvent<WorkerMessage>) => void) | null = null
  onerror: ((event: ErrorEvent) => void) | null = null
  private readonly port: MessagePort
  private stopped = false

  constructor(engine: EngineName) {
    const channel = new MessageChannel()
    this.port = channel.port1
    this.port.onmessage = (event: MessageEvent<unknown>) => {
      const data = event.data as Partial<RunnerToApp> | null
      if (data?.kind === 'message' && isWorkerMessage(data.message)) {
        this.onmessage?.(new MessageEvent('message', { data: data.message }))
      } else if (data?.kind === 'error') {
        this.onerror?.(
          new ErrorEvent('error', { message: typeof data.message === 'string' ? data.message : 'The engine failed.' }),
        )
      }
    }
    void runnerWindow().then((win) => {
      if (!this.stopped) win.postMessage({ type: 'sba-runner-start', engine }, location.origin, [channel.port2])
    })
  }

  postMessage(request: WorkerRequest): void {
    this.send({ kind: 'request', request })
  }

  terminate(): void {
    if (this.stopped) return
    this.stopped = true
    this.send({ kind: 'terminate' })
    this.port.onmessage = null
    // Let the terminate message leave before the channel closes.
    setTimeout(() => this.port.close(), 1000)
  }

  private send(message: AppToRunner): void {
    this.port.postMessage(message)
  }
}
