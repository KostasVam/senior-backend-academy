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
const FILES = ['index.html', 'runner.html', 'assets/index-old.js', 'assets/LessonsPage-old.js']

type Handler = (event: Record<string, unknown>) => void

class FakeCache {
  readonly entries = new Map<string, Response>()
  private readonly net: (url: string) => Promise<Response>
  constructor(net: (url: string) => Promise<Response>) {
    this.net = net
  }
  /** Like the real one, all or nothing: one failed download stores nothing. */
  async addAll(urls: string[]) {
    const got = await Promise.all(
      urls.map(async (u) => [new URL(u, SCOPE).href, await this.net(new URL(u, SCOPE).href)] as const),
    )
    if (got.some(([, r]) => !r.ok)) throw new TypeError('Request failed')
    for (const [url, r] of got) this.entries.set(url, r)
  }
  async put(request: Request | string, response: Response) {
    this.entries.set(typeof request === 'string' ? request : request.url, response)
  }
}

function worker(network: Map<string, string>, version = 'build-1', stores = new Map<string, FakeCache>()) {
  const handlers = new Map<string, Handler>()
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
    .replace('__VERSION__', version)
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
    [at('runner.html'), 'runner of build 1'],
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

  it('serves the Code Lab runner document as itself offline, not the app page', async () => {
    const sw = worker(network())
    await sw.lifecycle('install')
    sw.setOnline(false)
    expect(await (await sw.request(at('runner.html'), { mode: 'navigate' }))!.text()).toBe('runner of build 1')
    expect(await (await sw.request(at(''), { mode: 'navigate' }))!.text()).toBe('page of build 1')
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

  it('a failed update leaves the working installation alone', async () => {
    const net = network()
    const sw = worker(net)
    await sw.lifecycle('install')
    // The next build cannot download one of its files: its install fails, so the browser
    // discards that worker (it never activates) and the installed build keeps serving.
    const broken = new Map([...net].filter(([url]) => !url.endsWith('LessonsPage-old.js')))
    const next = worker(broken, 'build-2', sw.stores)
    await expect(next.lifecycle('install')).rejects.toThrow()
    expect(sw.stores.get('sba-app-build-1')!.entries.size).toBe(FILES.length)
    sw.setOnline(false)
    expect(await (await sw.request(at(''), { mode: 'navigate' }))!.text()).toBe('page of build 1')
    expect(await (await sw.request(at('assets/LessonsPage-old.js')))!.text()).toBe('lessons 1')
  })

  it('does not handle requests to other origins or that change data', async () => {
    const sw = worker(network())
    await sw.lifecycle('install')
    expect(await sw.request('https://elsewhere.test/a.js')).toBeUndefined()
    expect(await sw.request(at('assets/index-old.js'), { method: 'POST' })).toBeUndefined()
  })

  it('leaves project archives to the network: never stored, never answered with the cached page', async () => {
    const sw = worker(network())
    await sw.lifecycle('install')
    const archive = at('projects/lru-cache/lru-cache-starter-1.0.0.zip')
    expect(await sw.request(archive)).toBeUndefined()
    // A download is a navigation; offline it must fail rather than save the page as the archive.
    sw.setOnline(false)
    expect(await sw.request(archive, { mode: 'navigate' })).toBeUndefined()
    expect([...sw.stores.values()].some((s) => [...s.entries.keys()].some((k) => k.includes('/projects/')))).toBe(false)
  })

  it('agrees with the build on which files are project artifacts', () => {
    const pattern = /export const PROJECT_ARTIFACT = \/(.+)\/$/m.exec(config)![1]!
    expect(workerSource).toContain(`const PROJECT_ARTIFACT = /${pattern}/`)
  })
})
