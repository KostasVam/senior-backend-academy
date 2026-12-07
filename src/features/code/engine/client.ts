/**
 * Runs learner code in a Web Worker. A worker can be stopped from outside, which is
 * the only reliable way to end an endless loop or a runaway query.
 */
import type { PythonRequests, SqlRequests, WorkerMessage, WorkerRequest } from './protocol'

export class EngineStopped extends Error {
  constructor(seconds: number) {
    super(`Stopped after ${seconds} seconds. The engine was restarted; check for an endless loop or a join that multiplies rows.`)
    this.name = 'EngineStopped'
  }
}

export type EngineStatus = 'idle' | 'loading' | 'ready' | 'failed'

interface Pending {
  resolve(value: unknown): void
  reject(error: Error): void
}

class EngineClient<Requests extends { [K in keyof Requests]: { payload: unknown; result: unknown } }> {
  private worker: Worker | undefined
  private ready: Promise<void> | undefined
  private pending = new Map<number, Pending>()
  private nextId = 1
  private listeners = new Set<(status: EngineStatus) => void>()
  status: EngineStatus = 'idle'
  private readonly create: () => Worker
  private readonly init: (() => unknown) | undefined

  constructor(create: () => Worker, init?: () => unknown) {
    this.create = create
    this.init = init
  }

  subscribe(listener: (status: EngineStatus) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private setStatus(status: EngineStatus) {
    this.status = status
    for (const l of this.listeners) l(status)
  }

  /** Starts the worker and resolves once the engine has downloaded and initialised. */
  load(): Promise<void> {
    if (this.ready) return this.ready
    this.setStatus('loading')
    const worker = this.create()
    this.worker = worker
    this.ready = new Promise<void>((resolve, reject) => {
      const fail = (message: string) => {
        clearTimeout(startTimer)
        this.stop()
        this.setStatus('failed')
        reject(new Error(message))
      }
      // A worker whose script cannot be fetched may never report an error, so starting has its own limit.
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false
      const startTimer = setTimeout(
        () => fail(offline ? 'The engine could not start: you are offline and this engine has not been used on this device before.' : 'The engine could not start: it did not load within three minutes. Check the connection and run again.'),
        (offline ? 12 : 180) * 1000,
      )
      worker.onmessage = (event: MessageEvent<WorkerMessage>) => {
        const m = event.data
        if (m.type === 'ready') {
          clearTimeout(startTimer)
          this.setStatus('ready')
          resolve()
        } else if (m.type === 'failed') fail(`The engine could not start: ${m.error}`)
        else {
          const p = this.pending.get(m.id)
          this.pending.delete(m.id)
          if (m.ok) p?.resolve(m.value)
          else p?.reject(new Error(m.error))
        }
      }
      worker.onerror = (event) => fail(`The engine could not start: ${event.message || (offline ? 'you are offline and this engine has not been used on this device before' : 'its files could not be loaded')}`)
    })
    this.ready.catch(() => undefined)
    if (this.init) worker.postMessage({ id: 0, op: 'init', payload: this.init() } satisfies WorkerRequest)
    return this.ready
  }

  /** Ends the worker. The next call starts a new one. */
  stop(): void {
    this.worker?.terminate()
    this.worker = undefined
    this.ready = undefined
    for (const p of this.pending.values()) p.reject(new Error('The engine was stopped.'))
    this.pending.clear()
    this.setStatus('idle')
  }

  async call<K extends keyof Requests & string>(op: K, payload: Requests[K]['payload'], timeoutSeconds = 10): Promise<Requests[K]['result']> {
    await this.load()
    const worker = this.worker
    if (!worker) throw new Error('The engine is not running.')
    const id = this.nextId++
    return new Promise<Requests[K]['result']>((resolve, reject) => {
      // The clock starts only now, after the engine is ready, so a slow first download is not counted.
      const timer = setTimeout(() => {
        this.pending.delete(id)
        this.stop()
        reject(new EngineStopped(timeoutSeconds))
      }, timeoutSeconds * 1000)
      this.pending.set(id, {
        resolve: (value) => {
          clearTimeout(timer)
          resolve(value as Requests[K]['result'])
        },
        reject: (error) => {
          clearTimeout(timer)
          reject(error)
        },
      })
      worker.postMessage({ id, op, payload } satisfies WorkerRequest)
    })
  }
}

export const sqlEngine = new EngineClient<SqlRequests>(() => new Worker(new URL('./sql.worker.ts', import.meta.url), { type: 'module' }))

export const pythonEngine = new EngineClient<PythonRequests>(
  () => new Worker(new URL('./python.worker.ts', import.meta.url), { type: 'module' }),
  // The Python runtime files are copied to "pyodide/" next to index.html at build time.
  () => new URL('pyodide/', document.baseURI).href,
)
