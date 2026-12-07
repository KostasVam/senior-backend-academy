import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { capRows, type SqlRunOutput } from '@/domain/exercise/sqlRun'
import { EngineClient, EngineStopped, type WorkerLike } from '@/features/code/engine/engineClient'
import { BLOCKED_GLOBALS, removeCapabilities } from '@/features/code/engine/isolate'
import type { WorkerMessage, WorkerRequest } from '@/features/code/engine/protocol'

describe('removeCapabilities', () => {
  it('removes blocked globals from the object and its prototype chain', () => {
    const proto = { indexedDB: {}, caches: {} }
    const scope = Object.assign(Object.create(proto) as Record<string, unknown>, { fetch: () => undefined, XMLHttpRequest: class {}, Worker: class {}, keep: 1 })
    const nav = Object.assign(Object.create({ storage: {} }) as Record<string, unknown>, { serviceWorker: {} })
    expect(removeCapabilities(scope, nav)).toEqual([])
    for (const name of ['fetch', 'XMLHttpRequest', 'Worker', 'indexedDB', 'caches']) expect(scope[name]).toBeUndefined()
    expect(nav.storage).toBeUndefined()
    expect(nav.serviceWorker).toBeUndefined()
    expect(scope.keep).toBe(1)
  })

  it('reports a capability it cannot remove, so the engine refuses to run', () => {
    const scope = {} as Record<string, unknown>
    Object.defineProperty(scope, 'fetch', { value: () => undefined, configurable: false, writable: false })
    expect(removeCapabilities(scope, undefined)).toEqual(['fetch'])
  })

  it('covers the network, storage and new-scope routes found when the finding was reproduced', () => {
    for (const name of ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'indexedDB', 'caches', 'Worker', 'BroadcastChannel']) {
      expect(BLOCKED_GLOBALS).toContain(name)
    }
  })
})

class FakeWorker implements WorkerLike {
  onmessage: ((event: MessageEvent<WorkerMessage>) => void) | null = null
  onerror: ((event: ErrorEvent) => void) | null = null
  posted: WorkerRequest[] = []
  terminated = false
  postMessage(message: WorkerRequest) {
    this.posted.push(message)
  }
  terminate() {
    this.terminated = true
  }
  reply(message: WorkerMessage) {
    this.onmessage?.({ data: message } as MessageEvent<WorkerMessage>)
  }
  crash() {
    this.onerror?.({ message: '' } as ErrorEvent)
  }
}

type Requests = { run: { payload: string; result: string } }

describe('EngineClient', () => {
  let workers: FakeWorker[]
  let client: EngineClient<Requests>
  const flush = async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve()
  }

  beforeEach(() => {
    vi.useFakeTimers()
    workers = []
    client = new EngineClient<Requests>(() => {
      const w = new FakeWorker()
      workers.push(w)
      return w
    })
  })
  afterEach(() => vi.useRealTimers())

  it('sends one request at a time, in order', async () => {
    const first = client.call('run', 'a')
    const second = client.call('run', 'b')
    await flush()
    const w = workers[0]!
    w.reply({ type: 'ready' })
    await flush()
    expect(w.posted.map((m) => m.payload)).toEqual(['a'])
    w.reply({ type: 'result', id: w.posted[0]!.id, ok: true, value: 'A' })
    await expect(first).resolves.toBe('A')
    await flush()
    expect(w.posted.map((m) => m.payload)).toEqual(['a', 'b'])
    w.reply({ type: 'result', id: w.posted[1]!.id, ok: true, value: 'B' })
    await expect(second).resolves.toBe('B')
  })

  it('stops a request that runs too long, then starts a fresh worker for the next one', async () => {
    const slow = client.call('run', 'loop', 10)
    await flush()
    workers[0]!.reply({ type: 'ready' })
    await flush()
    vi.advanceTimersByTime(10_000)
    await expect(slow).rejects.toBeInstanceOf(EngineStopped)
    expect(workers[0]!.terminated).toBe(true)
    expect(client.status).toBe('idle')

    const next = client.call('run', 'ok')
    await flush()
    expect(workers).toHaveLength(2)
    workers[1]!.reply({ type: 'ready' })
    await flush()
    workers[1]!.reply({ type: 'result', id: workers[1]!.posted[0]!.id, ok: true, value: 'fine' })
    await expect(next).resolves.toBe('fine')
  })

  it('a request queued behind a stopped one still runs, with its own time limit', async () => {
    const slow = client.call('run', 'loop', 10)
    const queued = client.call('run', 'after', 10)
    await flush()
    workers[0]!.reply({ type: 'ready' })
    await flush()
    vi.advanceTimersByTime(10_000)
    await expect(slow).rejects.toBeInstanceOf(EngineStopped)
    await flush()
    workers[1]!.reply({ type: 'ready' })
    await flush()
    expect(workers[1]!.posted.map((m) => m.payload)).toEqual(['after'])
    workers[1]!.reply({ type: 'result', id: workers[1]!.posted[0]!.id, ok: true, value: 'ran' })
    await expect(queued).resolves.toBe('ran')
  })

  it('fails the request in flight when the worker crashes, and recovers', async () => {
    const running = client.call('run', 'alloc')
    await flush()
    workers[0]!.reply({ type: 'ready' })
    await flush()
    workers[0]!.crash()
    await expect(running).rejects.toThrow(/crashed/)
    const next = client.call('run', 'again')
    await flush()
    workers[1]!.reply({ type: 'ready' })
    await flush()
    workers[1]!.reply({ type: 'result', id: workers[1]!.posted[0]!.id, ok: true, value: 'ok' })
    await expect(next).resolves.toBe('ok')
  })

  it('ignores results for unknown requests and messages from a replaced worker', async () => {
    const running = client.call('run', 'x', 10)
    await flush()
    const old = workers[0]!
    old.reply({ type: 'ready' })
    await flush()
    old.reply({ type: 'result', id: 999, ok: true, value: 'stray' })
    vi.advanceTimersByTime(10_000)
    await expect(running).rejects.toBeInstanceOf(EngineStopped)
    const next = client.call('run', 'y')
    await flush()
    // The old worker is terminated; even if a message arrived, it must not settle the new request.
    old.reply({ type: 'result', id: workers[1]!.posted.length + 1, ok: true, value: 'stale' })
    workers[1]!.reply({ type: 'ready' })
    await flush()
    workers[1]!.reply({ type: 'result', id: workers[1]!.posted[0]!.id, ok: true, value: 'fresh' })
    await expect(next).resolves.toBe('fresh')
  })

  it('reports a start failure and does not leave the engine half started', async () => {
    const running = client.call('run', 'x')
    await flush()
    workers[0]!.reply({ type: 'failed', error: 'this browser would not let the engine give up fetch, so it will not run code' })
    await expect(running).rejects.toThrow(/could not start: this browser would not let the engine give up fetch/)
    expect(client.status).toBe('failed')
    expect(workers[0]!.terminated).toBe(true)
  })
})

describe('capRows', () => {
  it('keeps the first rows for display and records the full count', () => {
    const output: SqlRunOutput = { table: { columns: ['n'], rows: Array.from({ length: 1200 }, (_, i) => [String(i)]) } }
    const capped = capRows(output, 500)
    expect(capped.table?.rows).toHaveLength(500)
    expect(capped.totalRows).toBe(1200)
    const small: SqlRunOutput = { table: { columns: ['n'], rows: [['1']] } }
    expect(capRows(small, 500).totalRows).toBeUndefined()
  })
})
