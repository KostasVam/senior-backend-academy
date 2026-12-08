/**
 * Part 5.1 (P5.1.6): the offline worker (build/service-worker.js), run against an in-memory
 * Cache Storage and network. It must serve one complete build offline, keep only engine files
 * in the runtime cache, remove old builds on activation and leave other origins alone.
 */
import { describe, expect, it } from 'vitest'
import config from '../../vite.config.ts?raw'
import workerSource from '../../build/service-worker.js?raw'

// The build's engine-file pattern, read from vite.config.ts, which cannot be imported here.
const ENGINE_FILE = new RegExp(/export const ENGINE_FILE = \/(.+)\/$/m.exec(config)![1]!)

const SCOPE = 'https://academy.test/app/'
const FILES = ['index.html', 'assets/index-old.js', 'assets/LessonsPage-old.js']

type Handler = (event: Record<string, unknown>) => void

class FakeCache {
  readonly entries = new Map<string, Response>()
  private readonly net: (url: string) => Promise<Response>
  constructor(net: (url: string) => Promise<Response>) {
    this.net = net
  }
  async addAll(urls: string[]) {
    for (const u of urls) this.entries.set(new URL(u, SCOPE).href, await this.net(new URL(u, SCOPE).href))
  }
  async put(request: Request | string, response: Response) {
    this.entries.set(typeof request === 'string' ? request : request.url, response)
  }
}

function worker(network: Map<string, string>) {
  const handlers = new Map<string, Handler>()
  const stores = new Map<string, FakeCache>()
  let online = true
  const fetchFn = async (input: Request | string) => {
    const url = typeof input === 'string' ? input : input.url
    if (!online) throw new TypeError('Failed to fetch')
    const body = network.get(url)
    return body === undefined ? new Response('missing', { status: 404 }) : new Response(body, { status: 200 })
  }
  const caches = {
    open: async (name: string) => stores.get(name) ?? stores.set(name, new FakeCache(fetchFn)).get(name)!,
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
    match: async (request: Request | string) => {
      const url = typeof request === 'string' ? request : request.url
      for (const store of stores.values()) {
        const hit = store.entries.get(url)
        if (hit) return hit.clone()
      }
      return undefined
    },
  }
  const self = {
    registration: { scope: SCOPE },
    location: { origin: new URL(SCOPE).origin },
    clients: { claim: async () => undefined },
    addEventListener: (type: string, handler: Handler) => handlers.set(type, handler),
  }
  const source = workerSource
    .replace('__VERSION__', 'build-1')
    .replace('__ENGINES__', 'engines-1')
    .replace('__FILES__', JSON.stringify(FILES))
    .replace('__ENGINE_PATTERN__', JSON.stringify(ENGINE_FILE.source))
  new Function('self', 'caches', 'fetch', source)(self, caches, fetchFn)

  const lifecycle = async (type: 'install' | 'activate') => {
    let done: Promise<unknown> = Promise.resolve()
    handlers.get(type)!({ waitUntil: (p: Promise<unknown>) => (done = p) })
    await done
  }
  /** Returns the worker's response, or undefined when it lets the browser handle the request. */
  const request = async (url: string, init: { mode?: string; method?: string } = {}) => {
    let answer: Promise<Response> | undefined
    const req = { url, method: init.method ?? 'GET', mode: init.mode ?? 'cors' }
    handlers.get('fetch')!({ request: req, respondWith: (p: Promise<Response>) => (answer = p) })
    return answer && (await answer)
  }
  return { stores, lifecycle, request, setOnline: (v: boolean) => (online = v) }
}

const at = (path: string) => new URL(path, SCOPE).href

function network() {
  return new Map([
    [at('index.html'), 'page of build 1'],
    [at(''), 'page of build 1'],
    [at('assets/index-old.js'), 'code 1'],
    [at('assets/LessonsPage-old.js'), 'lessons 1'],
    [at('assets/pglite-abc.wasm'), 'engine'],
  ])
}

describe('offline worker', () => {
  it('stores the whole build when it installs', async () => {
    const sw = worker(network())
    await sw.lifecycle('install')
    expect([...sw.stores.get('sba-app-build-1')!.entries.keys()].sort()).toEqual(FILES.map(at).sort())
  })

  it('serves the installed page offline, even after a newer page was seen online', async () => {
    const net = network()
    const sw = worker(net)
    await sw.lifecycle('install')
    // A new build is published: the next navigation gets its page from the network.
    net.set(at(''), 'page of build 2')
    net.set(at('assets/index-new.js'), 'code 2')
    expect(await (await sw.request(at(''), { mode: 'navigate' }))!.text()).toBe('page of build 2')
    expect(await (await sw.request(at('assets/index-new.js')))!.text()).toBe('code 2')
    // Offline, the cache still holds one complete build: the page of build 1 and its files.
    sw.setOnline(false)
    expect(await (await sw.request(at(''), { mode: 'navigate' }))!.text()).toBe('page of build 1')
    expect(await (await sw.request(at('assets/LessonsPage-old.js')))!.text()).toBe('lessons 1')
    // The newer build's files were not kept, so caches do not accumulate builds.
    expect([...(sw.stores.get('sba-engines-engines-1')?.entries.keys() ?? [])]).toEqual([])
  })

  it('keeps engine files the first time they are used', async () => {
    const sw = worker(network())
    await sw.lifecycle('install')
    await sw.request(at('assets/pglite-abc.wasm'))
    sw.setOnline(false)
    expect(await (await sw.request(at('assets/pglite-abc.wasm')))!.text()).toBe('engine')
  })

  it('removes caches of older builds when it activates, and only its own caches', async () => {
    const sw = worker(network())
    for (const name of ['sba-app-build-0', 'sba-engines-engines-0', 'someone-else'])
      sw.stores.set(name, new FakeCache(async () => new Response('')))
    await sw.lifecycle('install')
    await sw.lifecycle('activate')
    expect([...sw.stores.keys()].sort()).toEqual(['sba-app-build-1', 'someone-else'])
  })

  it('does not handle requests to other origins or that change data', async () => {
    const sw = worker(network())
    await sw.lifecycle('install')
    expect(await sw.request('https://elsewhere.test/a.js')).toBeUndefined()
    expect(await sw.request(at('assets/index-old.js'), { method: 'POST' })).toBeUndefined()
  })
})
