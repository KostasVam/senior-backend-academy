// @vitest-environment node
/**
 * Part 8.1, P8.1.0: the Academy MCP tools as pure handlers over a fake site, in Node. The protocol
 * itself (MCP over Streamable HTTP in the Deno function) is tested in tests/cloud/mcp.test.ts.
 *
 * The site is tests/fixtures/coach-site/coach: a subset (47 entries) of a real build's coach/ files.
 */
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { createApp } from '../../supabase/functions/academy-mcp/app'
import {
  capRequestBody,
  clientKey,
  guardResponse,
  isLocalRuntime,
  MAX_REQUEST_BYTES,
  OVERFLOW_KEY,
  RateLimiter,
  withNoStore,
} from '../../supabase/functions/academy-mcp/policy'
import { createSite, parseSiteUrl, type Fetcher, type Site } from '../../supabase/functions/academy-mcp/site'
import {
  advertised,
  getCoachingGuide,
  getResource,
  OUTPUT_MAX_BYTES,
  searchCurriculum,
  TOOLS,
  type ToolResult,
} from '../../supabase/functions/academy-mcp/tools'
import { GUIDE_TEXT } from '../../supabase/functions/academy-mcp/guide'

const FIXTURE_ROOT = fileURLToPath(new URL('../fixtures/coach-site/', import.meta.url))
const BASE = 'https://example.test/sba/'
const VERSION = (JSON.parse(readFileSync(`${FIXTURE_ROOT}coach/version.json`, 'utf8')) as { curriculumVersion: string })
  .curriculumVersion
const QUESTION = 'question:leadership-collab-001'

/** Serves the fixture files for URLs under BASE; records every URL asked for. */
function fixtureSite(options: { now?: () => number; override?: (path: string) => string | undefined } = {}) {
  const urls: string[] = []
  const fetch: Fetcher = async (url) => {
    urls.push(url)
    if (!url.startsWith(BASE)) return new Response('outside', { status: 500 })
    const path = url.slice(BASE.length)
    const override = options.override?.(path)
    if (override !== undefined) return new Response(override, { status: 200 })
    const file = `${FIXTURE_ROOT}${decodeURIComponent(path)}`
    if (!existsSync(file)) return new Response('not found', { status: 404 })
    return new Response(readFileSync(file), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  const site = createSite({ baseUrl: new URL(BASE), fetch, ...(options.now ? { now: options.now } : {}) })
  return { site, urls, fetch }
}

const data = (r: ToolResult) => r.structuredContent as Record<string, any>
const errorCode = (r: ToolResult) => (r.isError ? (data(r).error as { code: string }).code : undefined)
/** The whole tool result as JSON, structured content and text copy: what the output cap counts. */
const bytes = (r: ToolResult) => new TextEncoder().encode(JSON.stringify(r)).length

describe('parseSiteUrl', () => {
  it('accepts https and local http, and adds the trailing slash', () => {
    expect(parseSiteUrl('https://kostasvam.github.io/senior-backend-academy')?.href).toBe(
      'https://kostasvam.github.io/senior-backend-academy/',
    )
    expect(parseSiteUrl('http://host.docker.internal:54390/')?.href).toBe('http://host.docker.internal:54390/')
    expect(parseSiteUrl('http://127.0.0.1:8080')?.href).toBe('http://127.0.0.1:8080/')
  })
  it('refuses missing, remote http, credentials, query, fragment and garbage', () => {
    for (const bad of [
      undefined,
      '',
      'http://example.com/',
      'https://u:p@example.com/',
      'https://e.com/?x=1',
      'https://e.com/#a',
      'not a url',
      'file:///etc/',
    ])
      expect(parseSiteUrl(bad)).toBeUndefined()
  })
})

describe('search_curriculum', () => {
  it('finds resources, with a full app url per result and the default limit of 10', async () => {
    const { site } = fixtureSite()
    const r = await searchCurriculum(site, { q: 'leadership' })
    expect(r.isError).toBeUndefined()
    const page = data(r)
    expect(page.curriculumVersion).toBe(VERSION)
    expect(page.results.length).toBe(10)
    expect(page.total).toBeGreaterThan(10)
    expect(typeof page.nextCursor).toBe('string')
    for (const result of page.results) expect(result.url).toBe(`${BASE}#${result.route}`)
    expect(r.content[0]!.text).toBe(JSON.stringify(page))
  })

  it('pages with the cursor', async () => {
    const { site } = fixtureSite()
    const first = data(await searchCurriculum(site, { q: 'leadership', limit: 5 }))
    const second = data(await searchCurriculum(site, { q: 'leadership', limit: 5, cursor: first.nextCursor }))
    const refs = (p: any) => p.results.map((x: any) => x.ref)
    expect(refs(second)).toHaveLength(5)
    expect(refs(second).some((ref: string) => refs(first).includes(ref))).toBe(false)
  })

  it('rejects invalid input with invalid-input', async () => {
    const { site } = fixtureSite()
    for (const args of [
      { q: 'x', limit: 26 },
      { q: 'x', limit: 0 },
      { q: 'x'.repeat(201) },
      { q: 'x', unknown: true },
      { kinds: ['nope'] },
      { modules: ['Bad Module'] },
      { modules: Array.from({ length: 26 }, (_, i) => `m${i}`) },
      { concept: '../etc' },
      { q: 'x', expectedCurriculumVersion: 'abc' },
      'not an object',
    ])
      expect(errorCode(await searchCurriculum(site, args)), JSON.stringify(args)).toBe('invalid-input')
  })

  it('needs query text or a filter, and text or a module for questions', async () => {
    const { site } = fixtureSite()
    expect(errorCode(await searchCurriculum(site, {}))).toBe('empty-query')
    expect(errorCode(await searchCurriculum(site, { kinds: ['question'] }))).toBe('empty-query')
    const byModule = data(await searchCurriculum(site, { kinds: ['question'], modules: ['leadership'] }))
    expect(byModule.results.length).toBeGreaterThan(0)
    const byDifficulty = data(await searchCurriculum(site, { difficulty: 'advanced' }))
    expect(byDifficulty.questionsExcluded).toBe(true)
  })

  it('reports a version mismatch and an invalid cursor', async () => {
    const { site } = fixtureSite()
    const r = await searchCurriculum(site, { q: 'leadership', expectedCurriculumVersion: '0000000000000000' })
    expect(errorCode(r)).toBe('version-mismatch')
    expect(data(r).error).toMatchObject({ expected: '0000000000000000', actual: VERSION })
    expect(
      data(await searchCurriculum(site, { q: 'leadership', expectedCurriculumVersion: VERSION })).results.length,
    ).toBe(10)
    expect(errorCode(await searchCurriculum(site, { q: 'leadership', cursor: 'garbage' }))).toBe('invalid-cursor')
  })
})

describe('get_resource', () => {
  it('returns public sections and spoiler stubs by default, with the full url', async () => {
    const { site } = fixtureSite()
    const r = await getResource(site, { ref: QUESTION })
    expect(r.isError).toBeUndefined()
    const v = data(r)
    expect(v.url).toBe(`${BASE}#/question/leadership-collab-001`)
    expect(v.public.map((s: any) => s.id)).toEqual(['prompt', 'options'])
    expect(v.public[0].text.length).toBeGreaterThan(0)
    expect(v.spoiler.length).toBeGreaterThan(0)
    for (const s of v.spoiler) {
      expect(s.withheld).toBe(true)
      expect(s).not.toHaveProperty('text')
    }
    expect(v.spoilerPolicy).toMatch(/attempted/)
  })

  it('returns spoiler text only for one spoiler section with includeSpoilers', async () => {
    const { site } = fixtureSite()
    const all = data(await getResource(site, { ref: QUESTION, includeSpoilers: true }))
    expect(all.spoiler.every((s: any) => s.withheld === true)).toBe(true)
    expect(all.notice).toMatch(/only together with section/)

    const asked = data(await getResource(site, { ref: QUESTION, section: 'model-answer' }))
    expect(asked.spoiler).toEqual([expect.objectContaining({ id: 'model-answer', withheld: true })])
    expect(asked.notice).toMatch(/includeSpoilers: true/)

    const shown = data(await getResource(site, { ref: QUESTION, section: 'model-answer', includeSpoilers: true }))
    expect(shown.spoiler).toHaveLength(1)
    expect(shown.spoiler[0].text.length).toBeGreaterThan(100)
    expect(shown.public).toEqual([])
  })

  it('continues a long section by offset and bounds it by maxChars', async () => {
    const { site } = fixtureSite()
    const part = data(
      await getResource(site, { ref: QUESTION, section: 'follow-ups', includeSpoilers: true, maxChars: 1000 }),
    )
    expect(part.spoiler[0]).toMatchObject({ offset: 0, truncated: true, nextOffset: 1000 })
    const next = data(
      await getResource(site, {
        ref: QUESTION,
        section: 'follow-ups',
        includeSpoilers: true,
        maxChars: 1000,
        offset: 1000,
      }),
    )
    expect(next.spoiler[0].offset).toBe(1000)
  })

  it('reports unknown refs and sections as not-found, and malformed ones as invalid-input', async () => {
    const { site, urls } = fixtureSite()
    expect(errorCode(await getResource(site, { ref: 'question:no-such-question' }))).toBe('not-found')
    expect(errorCode(await getResource(site, { ref: QUESTION, section: 'no-such-section' }))).toBe('not-found')
    for (const args of [
      {},
      { ref: 'Question:X' },
      { ref: 'question:../../etc/passwd' },
      { ref: 'https://evil.example/x' },
      { ref: QUESTION, section: '../x' },
      { ref: QUESTION, maxChars: 4001 },
      { ref: QUESTION, includeSpoilers: 'yes' },
      { ref: QUESTION, url: 'https://evil.example/' },
    ])
      expect(errorCode(await getResource(site, args)), JSON.stringify(args)).toBe('invalid-input')
    // Only fixed paths under the configured site were fetched.
    for (const url of urls) expect(url.startsWith(`${BASE}coach/`)).toBe(true)
  })

  it('reports a version mismatch', async () => {
    const { site } = fixtureSite()
    const r = await getResource(site, { ref: QUESTION, expectedCurriculumVersion: 'ffffffffffffffff' })
    expect(errorCode(r)).toBe('version-mismatch')
    expect(data(r).error.actual).toBe(VERSION)
  })

  it('keeps every result under the output cap, turning later sections into stubs', async () => {
    // Control characters cost six bytes each in JSON: four 4,000-character sections are about 96 KB.
    const heavy = '\u0001'.repeat(4000)
    const sections = ['a', 'b', 'c', 'd'].map((id) => ({ id, title: id, kind: 'teaching', text: heavy }))
    const { site } = fixtureSite({
      override: (path) =>
        path === 'coach/sections/question/leadership-collab-001.json'
          ? JSON.stringify({ curriculumVersion: VERSION, ref: QUESTION, public: sections })
          : undefined,
    })
    const r = await getResource(site, { ref: QUESTION })
    expect(r.isError).toBeUndefined()
    expect(bytes(r)).toBeLessThanOrEqual(OUTPUT_MAX_BYTES)
    const v = data(r)
    expect(v.truncation).toMatchObject({ truncated: true, limitBytes: OUTPUT_MAX_BYTES })
    expect(v.truncation.shortenedSections.length).toBeGreaterThan(0)
    const stub = v.public.find((s: any) => s.id === v.truncation.shortenedSections[0])
    expect(stub).toMatchObject({ text: '', truncated: true, nextOffset: 0 })
  })
})

describe('the site', () => {
  it('caches per isolate, keyed by curriculumVersion, with a TTL on version.json', async () => {
    let t = 0
    const { site, urls } = fixtureSite({ now: () => t })
    await searchCurriculum(site, { q: 'leadership' })
    await searchCurriculum(site, { q: 'mvcc' })
    await getResource(site, { ref: QUESTION })
    await getResource(site, { ref: QUESTION })
    const count = (suffix: string) => urls.filter((u) => u.endsWith(suffix)).length
    expect(count('coach/version.json')).toBe(1)
    expect(count('coach/catalogue.json')).toBe(1)
    expect(count('coach/sections/question/leadership-collab-001.json')).toBe(1)
    t += 5 * 60_000
    await searchCurriculum(site, { q: 'leadership' })
    expect(count('coach/version.json')).toBe(2)
    expect(count('coach/catalogue.json')).toBe(1)
  })

  it('refetches the catalogue when the version changes', async () => {
    let t = 0
    let version = VERSION
    const catalogue = JSON.parse(readFileSync(`${FIXTURE_ROOT}coach/catalogue.json`, 'utf8'))
    const { site, urls } = fixtureSite({
      now: () => t,
      override: (path) =>
        path === 'coach/version.json'
          ? JSON.stringify({ curriculumVersion: version })
          : path === 'coach/catalogue.json'
            ? JSON.stringify({ ...catalogue, curriculumVersion: version })
            : undefined,
    })
    await searchCurriculum(site, { q: 'leadership' })
    version = '1234567890abcdef'
    t += 6 * 60_000
    const r = await searchCurriculum(site, { q: 'leadership', expectedCurriculumVersion: VERSION })
    expect(errorCode(r)).toBe('version-mismatch')
    expect(urls.filter((u) => u.endsWith('coach/catalogue.json'))).toHaveLength(2)
  })

  it('turns site failures into upstream-error', async () => {
    const failing: Site = createSite({
      baseUrl: new URL(BASE),
      fetch: async () => {
        throw new TypeError('network down')
      },
    })
    const broken = createSite({ baseUrl: new URL(BASE), fetch: async () => new Response('x', { status: 500 }) })
    const search = TOOLS.find((t) => t.name === 'search_curriculum')!
    expect(errorCode(await search.run(failing, { q: 'x' }))).toBe('upstream-error')
    expect(errorCode(await search.run(broken, { q: 'x' }))).toBe('upstream-error')
  })
})

describe('get_coaching_guide', () => {
  it('is compact, static, and says private learner tools are not available', () => {
    const r = getCoachingGuide({})
    const v = data(r)
    expect(v.text).toBe(GUIDE_TEXT)
    expect(v.privateLearnerToolsAvailable).toBe(false)
    expect(GUIDE_TEXT.split(/\s+/).filter(Boolean).length).toBeLessThanOrEqual(1500)
    for (const topic of [
      /Missing evidence is not weakness/,
      /Independent vs assisted/,
      /Self-assessed/,
      /Test Out/,
      /Spoiler etiquette/,
      /no private learner tools/,
    ])
      expect(GUIDE_TEXT).toMatch(topic)
    expect(errorCode(getCoachingGuide({ extra: 1 }))).toBe('invalid-input')
  })
})

describe('tool definitions', () => {
  it('are read-only, closed-world, with strict bounded schemas the SDK only advertises', () => {
    expect(TOOLS.map((t) => t.name)).toEqual(['search_curriculum', 'get_resource', 'get_coaching_guide'])
    for (const tool of TOOLS) {
      expect(tool.annotations).toMatchObject({ readOnlyHint: true, openWorldHint: false })
      const std = advertised(tool.input)['~standard']
      expect(std.validate({ anything: 1 })).toEqual({ value: { anything: 1 } })
      const schema = (std.jsonSchema as { input: (o: object) => any }).input({ target: 'draft-2020-12' })
      expect(schema).toMatchObject({ type: 'object', additionalProperties: false })
    }
    const search = (advertised(TOOLS[0]!.input)['~standard'].jsonSchema as { input: (o: object) => any }).input({
      target: 'draft-2020-12',
    })
    expect(search.properties.limit).toMatchObject({ maximum: 25, minimum: 1 })
    expect(search.properties.q).toMatchObject({ maxLength: 200 })
  })
})

describe('output cap on the whole result', () => {
  it('shortens a search page whose result would pass the cap, with a cursor that continues it', async () => {
    // Long titles full of quotes: escaped twice in the text copy.
    const catalogue = JSON.parse(readFileSync(`${FIXTURE_ROOT}coach/catalogue.json`, 'utf8'))
    catalogue.entries = Array.from({ length: 30 }, (_, i) => ({
      ref: `concept:big-${String(i).padStart(2, '0')}`,
      kind: 'concept',
      title: `big ${'"q" '.repeat(120)}`,
      summary: '"'.repeat(160),
      route: `/concepts/big-${i}`,
      assessment: 'none',
      producesEvidence: false,
    }))
    const { site } = fixtureSite({
      override: (path) => (path === 'coach/catalogue.json' ? JSON.stringify(catalogue) : undefined),
    })
    const r = await searchCurriculum(site, { q: 'big', limit: 25 })
    expect(r.isError).toBeUndefined()
    expect(bytes(r)).toBeLessThanOrEqual(OUTPUT_MAX_BYTES)
    const page = data(r)
    expect(page.results.length).toBeLessThan(25)
    expect(page.truncated).toBe(true)
    const next = data(await searchCurriculum(site, { q: 'big', limit: 25, cursor: page.nextCursor }))
    expect(next.results[0].ref).not.toBe(page.results[0].ref)
    expect(next.results.some((x: any) => page.results.some((y: any) => y.ref === x.ref))).toBe(false)
  })
})

describe('resource cache', () => {
  it('is bounded by total bytes, evicting the least recently used', async () => {
    const files = (ref: string) => {
      const [kind, id] = ref.split(':') as [string, string]
      const at = (part: string) => `${FIXTURE_ROOT}coach/${part}/${kind}/${id.replace('/', '~')}.json`
      return [at('sections'), at('spoilers')].filter(existsSync).reduce((n, f) => n + readFileSync(f).length, 0)
    }
    const refs = ['question:leadership-collab-001', 'question:leadership-collab-002', 'question:leadership-collab-003']
    const limit = files(refs[0]!) + files(refs[1]!) + 10
    const { fetch, urls } = fixtureSite()
    const site = createSite({ baseUrl: new URL(BASE), maxCachedResourceBytes: limit, fetch })
    for (const ref of refs) await site.resource(ref)
    expect(site.cachedResourceBytes()).toBeLessThanOrEqual(limit)
    const sectionFetches = (ref: string) =>
      urls.filter((u) => u.includes(`/sections/question/${ref.split(':')[1]}.json`)).length
    await site.resource(refs[2]!) // most recent: still cached
    expect(sectionFetches(refs[2]!)).toBe(1)
    await site.resource(refs[0]!) // least recent: evicted, fetched again
    expect(sectionFetches(refs[0]!)).toBe(2)
  })
})

describe('HTTP policy', () => {
  const localEnv = (extra: Record<string, string | undefined> = {}) => {
    const values: Record<string, string | undefined> = {
      MCP_ALLOW_UNAUTHENTICATED: 'local',
      SUPABASE_URL: 'http://kong:8000',
      ...extra,
    }
    return (name: string) => values[name]
  }

  it('serves unauthenticated only with MCP_ALLOW_UNAUTHENTICATED=local on a local runtime', async () => {
    expect(guardResponse(localEnv())).toBeUndefined()
    // The local edge runtime sets SB_EXECUTION_ID too, so it is not a hosted signal.
    expect(guardResponse(localEnv({ SB_EXECUTION_ID: '00000000-0000-0000-0000-000000000000' }))).toBeUndefined()
    for (const url of [
      'http://kong:8000',
      'http://127.0.0.1:54321',
      'http://localhost:54321',
      'http://host.docker.internal:54321',
    ])
      expect(isLocalRuntime(localEnv({ SUPABASE_URL: url })), url).toBe(true)
    const refused = [
      localEnv({ MCP_ALLOW_UNAUTHENTICATED: undefined }),
      localEnv({ MCP_ALLOW_UNAUTHENTICATED: 'true' }),
      localEnv({ MCP_ALLOW_UNAUTHENTICATED: 'LOCAL' }),
      localEnv({ SUPABASE_URL: 'https://abcdefghijklmnop.supabase.co' }),
      localEnv({ SUPABASE_URL: undefined }),
      localEnv({ SUPABASE_URL: 'not a url' }),
      localEnv({ SB_REGION: 'eu-central-1' }),
      localEnv({ DENO_DEPLOYMENT_ID: 'ref_fn_1' }),
    ]
    for (const env of refused) {
      const r = guardResponse(env)!
      expect(r.status).toBe(503)
      expect(r.headers.get('cache-control')).toBe('no-store')
      expect(await r.json()).toMatchObject({ error: { code: 'authorization-not-configured' } })
    }
  })

  it('applies the guard first, for every method, before reading the request', async () => {
    let called = 0
    const app = createApp({
      env: localEnv({ MCP_ALLOW_UNAUTHENTICATED: undefined }),
      mcp: async () => {
        called++
        return new Response('{}')
      },
      checkOrigin: () => {
        called++
        return undefined
      },
    })
    for (const method of ['GET', 'DELETE', 'OPTIONS', 'POST', 'PUT', 'HEAD']) {
      const body =
        method === 'POST' || method === 'PUT'
          ? new ReadableStream(
              {
                pull: () => {
                  called++
                },
              },
              { highWaterMark: 0 },
            )
          : null
      const r = await app(
        new Request('http://x/academy-mcp', { method, body, ...(body ? { duplex: 'half' } : {}) } as RequestInit),
      )
      expect(r.status, method).toBe(503)
    }
    expect(called).toBe(0)
  })

  it('refuses bodies over the cap, declared or chunked, and passes the rest through with no-store', async () => {
    const seen: number[] = []
    const app = createApp({
      env: localEnv(),
      mcp: async (request) => {
        seen.push((await request.arrayBuffer()).byteLength)
        return new Response('{}', { headers: { 'cache-control': 'max-age=60' } })
      },
      checkOrigin: () => undefined,
    })
    const chunked = (total: number) => {
      let sent = 0
      return new ReadableStream<Uint8Array>({
        pull(controller) {
          if (sent >= total) return controller.close()
          const n = Math.min(8192, total - sent)
          sent += n
          controller.enqueue(new Uint8Array(n).fill(32))
        },
      })
    }
    const post = (body: BodyInit, headers: Record<string, string> = {}) =>
      app(new Request('http://x/', { method: 'POST', body, headers, duplex: 'half' } as RequestInit))
    expect((await post(chunked(MAX_REQUEST_BYTES + 1))).status).toBe(413)
    expect((await post('{}', { 'content-length': String(MAX_REQUEST_BYTES + 1) })).status).toBe(413)
    const okResponse = await post(chunked(MAX_REQUEST_BYTES))
    expect(okResponse.status).toBe(200)
    expect(okResponse.headers.get('cache-control')).toBe('no-store')
    expect(seen).toEqual([MAX_REQUEST_BYTES])
    expect(await capRequestBody(new Request('http://x/'))).toBeInstanceOf(Request)
  })

  it('rate-limits per key and window, and new keys beyond the cap share one overflow bucket', () => {
    let t = 0
    const limiter = new RateLimiter(2, 60_000, () => t, 3)
    expect(limiter.take('a').ok).toBe(true)
    expect(limiter.take('a').ok).toBe(true)
    expect(limiter.take('a')).toEqual({ ok: false, retryAfterSeconds: 60 })
    expect(limiter.take('b').ok).toBe(true)
    expect(limiter.take('c').ok).toBe(true)
    // A flood of invented addresses: they share the overflow bucket, and 'a' keeps its count.
    expect(limiter.take('d').ok).toBe(true)
    expect(limiter.take('e').ok).toBe(true)
    expect(limiter.take('f').ok).toBe(false)
    expect(limiter.take('a').ok).toBe(false)
    expect(limiter.size).toBe(4)
    t = 60_000
    expect(limiter.take('a').ok).toBe(true)
    expect(OVERFLOW_KEY).toBe('(overflow)')
  })

  it('keys by the first forwarded address and marks responses no-store', () => {
    const req = (headers: Record<string, string>) => new Request('http://x/', { method: 'POST', headers })
    expect(clientKey(req({ 'x-forwarded-for': '203.0.113.9, 10.0.0.1' }))).toBe('203.0.113.9')
    expect(clientKey(req({}))).toBe('unknown')
    const r = withNoStore(new Response('{}', { status: 200, headers: { 'cache-control': 'max-age=60' } }))
    expect(r.headers.get('cache-control')).toBe('no-store')
  })
})

describe('logging', () => {
  it('function code never logs messages, bodies or headers', () => {
    const dir = fileURLToPath(new URL('../../supabase/functions/academy-mcp/', import.meta.url))
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.ts'))) {
      const source = readFileSync(dir + file, 'utf8')
      const calls = source.match(/console\.\w+\([^)]*\)/g) ?? []
      for (const call of calls)
        expect(call, `${file}: ${call}`).not.toMatch(/message|body|header|text|String\(|JSON|\.\.\.|args|request/i)
      // Every logged value is a fixed string or an error name.
      for (const call of calls)
        expect(call, `${file}: ${call}`).toMatch(/^console\.\w+\('academy-mcp: [a-z-]+'(, error\.name)?\)$/)
    }
  })
})
