/**
 * Part 8.1, P8.1.0: the Academy MCP Edge Function over MCP Streamable HTTP, with the official MCP
 * client SDK, against the local stack only (globalSetup refuses anything that is not localhost).
 *
 * The test serves tests/fixtures/coach-site (a subset of a real build's coach/ files) on port
 * FIXTURE_PORT. When the function is still guarded, as `supabase start` serves it without
 * MCP_ALLOW_UNAUTHENTICATED, the test checks the 503 guard, then runs
 * `supabase functions serve academy-mcp --env-file <temp file>` itself and stops it afterwards.
 * When a serve with the local env file is already running (docs/MCP_SETUP.md), it uses that one, and the
 * guard is covered by tests/unit/mcpTools.test.ts only.
 */
import { spawn, execSync, type ChildProcess } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { stack } from './helpers'

const FIXTURE_PORT = 54390
const FIXTURE_ROOT = fileURLToPath(new URL('../fixtures/coach-site/', import.meta.url))
/** The address the edge runtime container reaches the host at. */
const SITE_URL = `http://host.docker.internal:${FIXTURE_PORT}/`
const QUESTION = 'question:leadership-collab-001'

const endpoint = () => `${stack().url}/functions/v1/academy-mcp`
const measurements: { what: string; bytes: number; ms: number }[] = []
let fixtureServer: Server | undefined
let serve: ChildProcess | undefined
let guardStatus: { status: number; body: string } | undefined

async function post(body: string, headers: Record<string, string> = {}) {
  const started = performance.now()
  const response = await fetch(endpoint(), {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...headers },
    body,
  })
  const text = await response.text()
  return { response, text, ms: performance.now() - started }
}

const initialize = JSON.stringify({
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'probe', version: '1' } },
})

async function probe(): Promise<{ status: number; body: string } | undefined> {
  try {
    const { response, text } = await post(initialize)
    return { status: response.status, body: text }
  } catch {
    return undefined
  }
}

function startFixtureServer(): Promise<Server> {
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname).slice(1)
    const file = join(FIXTURE_ROOT, path)
    if (path.includes('..') || path.includes('\\') || !path.startsWith('coach/') || !existsSync(file)) {
      res.writeHead(404).end('not found')
      return
    }
    res.writeHead(200, { 'content-type': 'application/json' }).end(readFileSync(file))
  })
  // Docker Desktop forwards host.docker.internal to the host's loopback; on Linux it is the bridge gateway.
  const host = process.platform === 'linux' ? '0.0.0.0' : '127.0.0.1'
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(FIXTURE_PORT, host, () => resolve(server))
  })
}

function stopServe() {
  if (!serve?.pid) return
  if (process.platform === 'win32') execSync(`taskkill /PID ${serve.pid} /T /F`, { stdio: 'ignore' })
  else process.kill(-serve.pid, 'SIGINT')
  serve = undefined
}

async function connect(mode?: 'modern') {
  const client = new Client(
    { name: 'sba-mcp-test', version: '1.0.0' },
    mode === 'modern' ? { versionNegotiation: { mode: { pin: '2026-07-28' } } } : {},
  )
  await client.connect(new StreamableHTTPClientTransport(new URL(endpoint())))
  return client
}

async function timedCall(client: Client, what: string, name: string, args: Record<string, unknown>) {
  const started = performance.now()
  const result = await client.callTool({ name, arguments: args })
  const ms = performance.now() - started
  measurements.push({ what, bytes: new TextEncoder().encode(JSON.stringify(result)).length, ms: Math.round(ms) })
  return result as { structuredContent?: any; isError?: boolean; content: { type: string; text?: string }[] }
}

beforeAll(async () => {
  fixtureServer = await startFixtureServer()
  const first = await probe()
  if (!first || first.status === 404)
    throw new Error('academy-mcp is not served: is edge_runtime enabled and the stack started?')
  if (first.status === 503) {
    guardStatus = first
    const dir = mkdtempSync(join(tmpdir(), 'sba-mcp-'))
    const envFile = join(dir, 'mcp.env')
    writeFileSync(envFile, `MCP_ALLOW_UNAUTHENTICATED=local\nACADEMY_SITE_URL=${SITE_URL}\n`)
    const args = ['supabase', 'functions', 'serve', 'academy-mcp', '--env-file', envFile]
    serve =
      process.platform === 'win32'
        ? spawn(`npx ${args.map((a) => `"${a}"`).join(' ')}`, { shell: true, stdio: 'ignore' })
        : spawn('npx', args, { detached: true, stdio: 'ignore' })
    const deadline = Date.now() + 150_000
    for (;;) {
      const now = await probe()
      if (now && now.status === 200) break
      if (Date.now() > deadline) throw new Error(`functions serve did not come up: ${now?.status}`)
      await new Promise((r) => setTimeout(r, 1000))
    }
  }
}, 180_000)

afterAll(async () => {
  stopServe()
  fixtureServer?.closeAllConnections()
  await new Promise<void>((resolve) => (fixtureServer ? fixtureServer.close(() => resolve()) : resolve()))
  if (measurements.length)
    console.log(
      'academy-mcp measurements (local):\n' +
        measurements.map((m) => `  ${m.what}: ${m.bytes} B, ${m.ms} ms`).join('\n'),
    )
}, 30_000)

describe('academy-mcp over Streamable HTTP', () => {
  it('refuses every request with 503 without MCP_ALLOW_UNAUTHENTICATED=local', (ctx) => {
    if (!guardStatus) ctx.skip(true, 'a serve with the local env file was already running; the guard is unit-tested')
    expect(guardStatus!.status).toBe(503)
    expect(JSON.parse(guardStatus!.body)).toMatchObject({ error: { code: 'authorization-not-configured' } })
  })

  it('initializes (2025 handshake) and negotiates the 2026-07-28 revision', async () => {
    const legacy = await connect()
    expect(legacy.getServerVersion()).toMatchObject({ name: 'senior-backend-academy' })
    expect(legacy.getServerCapabilities()?.tools).toBeDefined()
    expect(legacy.getInstructions()).toMatch(/get_coaching_guide/)
    await legacy.close()

    const modern = await connect('modern')
    expect(modern.getNegotiatedProtocolVersion()).toBe('2026-07-28')
    await modern.close()
  })

  it('lists the three read-only, closed-world tools with strict schemas', async () => {
    const client = await connect()
    const { tools } = await client.listTools()
    expect(tools.map((t) => t.name).sort()).toEqual(['get_coaching_guide', 'get_resource', 'search_curriculum'])
    for (const tool of tools) {
      expect(tool.annotations).toMatchObject({ readOnlyHint: true, openWorldHint: false })
      expect(tool.inputSchema).toMatchObject({ type: 'object', additionalProperties: false })
      expect(tool.outputSchema).toBeDefined()
    }
    const search = tools.find((t) => t.name === 'search_curriculum')!
    expect((search.inputSchema.properties as any).limit).toMatchObject({ maximum: 25 })
    await client.close()
  })

  it('searches, with full app urls', async () => {
    const client = await connect()
    await timedCall(client, 'search_curriculum (cold cache)', 'search_curriculum', { q: 'leadership' })
    const r = await timedCall(client, 'search_curriculum q=leadership', 'search_curriculum', { q: 'leadership' })
    expect(r.isError).toBeFalsy()
    expect(r.structuredContent.results).toHaveLength(10)
    expect(r.structuredContent.results[0].url).toBe(`${SITE_URL}#${r.structuredContent.results[0].route}`)
    expect(JSON.parse(r.content[0]!.text!)).toEqual(r.structuredContent)
    const max = await timedCall(client, 'search_curriculum limit=25', 'search_curriculum', {
      q: 'leadership',
      limit: 25,
    })
    expect(max.structuredContent.results.length).toBeGreaterThan(10)
    await client.close()
  })

  it('opens a resource with spoiler stubs, and one spoiler section on request', async () => {
    const client = await connect('modern')
    const r = await timedCall(client, 'get_resource (default)', 'get_resource', { ref: QUESTION })
    expect(r.isError).toBeFalsy()
    expect(r.structuredContent.url).toBe(`${SITE_URL}#/question/leadership-collab-001`)
    expect(r.structuredContent.public.length).toBeGreaterThan(0)
    expect(r.structuredContent.spoiler.length).toBeGreaterThan(0)
    for (const s of r.structuredContent.spoiler) expect(s).toMatchObject({ withheld: true })
    const shown = await timedCall(client, 'get_resource (one spoiler)', 'get_resource', {
      ref: QUESTION,
      section: 'model-answer',
      includeSpoilers: true,
    })
    expect(shown.structuredContent.spoiler[0].text.length).toBeGreaterThan(100)
    const guide = await timedCall(client, 'get_coaching_guide', 'get_coaching_guide', {})
    expect(guide.structuredContent.privateLearnerToolsAvailable).toBe(false)
    await client.close()
  })

  it('reports invalid input and version mismatches with stable codes', async () => {
    const client = await connect()
    const bad = await timedCall(client, 'search_curriculum (invalid)', 'search_curriculum', { q: 'x', limit: 500 })
    expect(bad.isError).toBe(true)
    expect(bad.structuredContent?.error?.code ?? JSON.parse(bad.content[0]!.text!).error.code).toBe('invalid-input')
    const ref = await client.callTool({ name: 'get_resource', arguments: { ref: '../../etc/passwd' } })
    expect(JSON.parse((ref.content as { text: string }[])[0]!.text).error.code).toBe('invalid-input')
    const mismatch = await client.callTool({
      name: 'search_curriculum',
      arguments: { q: 'leadership', expectedCurriculumVersion: '0000000000000000' },
    })
    expect(JSON.parse((mismatch.content as { text: string }[])[0]!.text).error.code).toBe('version-mismatch')
    await client.close()
  })

  it('refuses oversized requests, answers no-store, and has no GET stream', async () => {
    const big = JSON.stringify({
      jsonrpc: '2.0',
      id: 9,
      method: 'tools/call',
      params: { name: 'search_curriculum', arguments: { q: 'x'.repeat(70 * 1024) } },
    })
    const oversized = await post(big)
    expect(oversized.response.status).toBe(413)
    // The same without Content-Length: a chunked body, cut off by the function's capped reader.
    const bytes = new TextEncoder().encode(big)
    const chunked = new ReadableStream<Uint8Array>({
      start(controller) {
        for (let at = 0; at < bytes.length; at += 8192) controller.enqueue(bytes.slice(at, at + 8192))
        controller.close()
      },
    })
    const streamed = await fetch(endpoint(), {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: chunked,
      duplex: 'half',
    } as RequestInit)
    expect(streamed.status).toBe(413)
    expect(await streamed.json()).toMatchObject({ error: { code: 'request-too-large' } })
    const ok = await post(initialize)
    expect(ok.response.status).toBe(200)
    expect(ok.response.headers.get('cache-control')).toBe('no-store')
    const get = await fetch(endpoint(), { headers: { accept: 'text/event-stream' } })
    expect(get.status).toBe(405)
    await get.text()
  })
})
