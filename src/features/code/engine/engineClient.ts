/**
 * Runs learner code in a Web Worker. A worker can be stopped from outside, which is
 * the only reliable way to end an endless loop or a runaway query: WebAssembly runs on
 * one thread and cannot be interrupted from inside.
 *
 * This module has no browser-only imports, so tests can drive it with a fake worker.
 */
import type { WorkerMessage, WorkerRequest } from './protocol'

export class EngineStopped extends Error {
  constructor(seconds: number) {
    super(`Stopped after ${seconds} seconds. The engine was restarted; check for an endless loop or a join that multiplies rows.`)
    this.name = 'EngineStopped'
  }
}

export type EngineStatus = 'idle' | 'loading' | 'ready' | 'failed'

/** The part of `Worker` the client uses. */
export interface WorkerLike {
  onmessage: ((event: MessageEvent<WorkerMessage>) => void) | null
  onerror: ((event: ErrorEvent) => void) | null
  postMessage(message: WorkerRequest): void
  terminate(): void
}

interface Pending {
  resolve(value: unknown): void
  reject(error: Error): void
}

/** How long an engine may take to start, online and offline. */
export const START_LIMIT_SECONDS = { online: 180, offline: 12 }

export class EngineClient<Requests extends { [K in keyof Requests]: { payload: unknown; result: unknown } }> {
  private worker: WorkerLike | undefined
  private ready: Promise<void> | undefined
  private pending = new Map<number, Pending>()
  private nextId = 1
  /** Calls run one at a time: the engines keep state between statements and are not re-entrant. */
  private queue: Promise<unknown> = Promise.resolve()
  private listeners = new Set<(status: EngineStatus) => void>()
  status: EngineStatus = 'idle'
  private readonly create: () => WorkerLike
  private readonly init: (() => unknown) | undefined

  constructor(create: () => WorkerLike, init?: () => unknown) {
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
    let started = false
    this.ready = new Promise<void>((resolve, reject) => {
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false
      const fail = (message: string) => {
        clearTimeout(startTimer)
        if (this.worker !== worker) return
        this.stop(message)
        this.setStatus('failed')
        reject(new Error(message))
      }
      // A worker whose script cannot be fetched may never report an error, so starting has its own limit.
      const startTimer = setTimeout(
        () => fail(offline ? 'The engine could not start: you are offline and this engine has not been used on this device before.' : 'The engine could not start: it did not load within three minutes. Check the connection and run again.'),
        (offline ? START_LIMIT_SECONDS.offline : START_LIMIT_SECONDS.online) * 1000,
      )
      worker.onmessage = (event) => {
        // A message from a worker that has been replaced is stale.
        if (this.worker !== worker) return
        const m = event.data
        if (m.type === 'ready') {
          started = true
          clearTimeout(startTimer)
          this.setStatus('ready')
          resolve()
        } else if (m.type === 'failed') {
          fail(started ? `The engine stopped working: ${m.error}` : `The engine could not start: ${m.error}`)
        } else {
          const p = this.pending.get(m.id)
          this.pending.delete(m.id)
          if (m.ok) p?.resolve(m.value)
          else p?.reject(new Error(m.error))
        }
      }
      worker.onerror = (event) => {
        if (started) {
          // A crash while running, for example when the code used up the engine's memory.
          this.stop('The engine crashed while running your code and was restarted. Check for a loop that keeps allocating memory.')
          return
        }
        fail(`The engine could not start: ${event.message || (offline ? 'you are offline and this engine has not been used on this device before' : 'its files could not be loaded')}`)
      }
    })
    this.ready.catch(() => undefined)
    if (this.init) worker.postMessage({ id: 0, op: 'init', payload: this.init() })
    return this.ready
  }

  /** Ends the worker and fails any request in flight. The next call starts a new one. */
  stop(reason = 'The engine was stopped.'): void {
    this.worker?.terminate()
    this.worker = undefined
    this.ready = undefined
    for (const p of this.pending.values()) p.reject(new Error(reason))
    this.pending.clear()
    this.setStatus('idle')
  }

  /** Queues a request. It is sent when the previous one has finished; its time limit starts when it is sent. */
  call<K extends keyof Requests & string>(op: K, payload: Requests[K]['payload'], timeoutSeconds = 10): Promise<Requests[K]['result']> {
    const result = this.queue.then(() => this.send(op, payload, timeoutSeconds))
    this.queue = result.catch(() => undefined)
    return result
  }

  private async send<K extends keyof Requests & string>(op: K, payload: Requests[K]['payload'], timeoutSeconds: number): Promise<Requests[K]['result']> {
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
      worker.postMessage({ id, op, payload })
    })
  }
}
