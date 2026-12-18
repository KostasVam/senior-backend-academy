/**
 * Part 8.1, P8.1.0 and P8.1.1: the Academy MCP Edge Function over MCP Streamable HTTP, with the
 * official MCP client SDK, against the local stack only (globalSetup refuses anything that is not
 * localhost).
 *
 * The test serves tests/fixtures/coach-site (a subset of a real build's coach/ files) on a port
 * the system chooses (siteUrl()). Since P8.1.1 every request needs an OAuth access token: the test registers a client,
 * gets a real token for a synthetic user (tests/cloud/oauth.ts), and runs
 * `supabase functions serve academy-mcp --env-file <temp file>` with both on the allowlists
 * (tests/cloud/mcpServe.ts). As `supabase start` serves the function without that configuration,
 * the first request is refused with 503, which the first test checks when it sees it.
 * The authorization checks themselves are in coachAuth.test.ts.
 */
import type { Server } from 'node:http'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { testUser } from './helpers'
import { GUIDE_VERSION } from '../../supabase/functions/academy-mcp/guide.ts'
import { endpoint, serveFunction, siteUrl, startFixtureServer, stopFixtureServer, stopServe } from './mcpServe'
import { allowClient, authorizeAndExchange, registerClient } from './oauth'

const QUESTION = 'question:leadership-collab-001'

const measurements: { what: string; bytes: number; ms: number }[] = []
let fixtureServer: Server | undefined
let guardStatus: { status: number; body: string } | undefined
let accessToken = ''

async function post(body: string, headers: Record<string, string> = {}) {
  const started = performance.now()
  const response = await fetch(endpoint(), {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      ...(accessToken ? { authorization: `Bearer ${accessToken}` } : {}),
      ...headers,
    },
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

async function connect(mode?: 'modern') {
  const client = new Client(
    { name: 'sba-mcp-test', version: '1.0.0' },
    mode === 'modern' ? { versionNegotiation: { mode: { pin: '2026-07-28' } } } : {},
  )
  await client.connect(
    new StreamableHTTPClientTransport(new URL(endpoint()), { authProvider: { token: async () => accessToken } }),
  )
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
  // 503 when the stack serves the function without configuration; 401 when an earlier serve is up.
  if (first.status === 503) guardStatus = first
  const user = await testUser('mcp')
  const client = await registerClient('MCP protocol test')
  allowClient(client.clientId)
  accessToken = (await authorizeAndExchange(user.client, client)).accessToken
  await serveFunction({ allowedClients: [client.clientId], allowedUsers: [user.id] }, async () => {
    const now = await probe()
    return now?.status === 200
  })
}, 240_000)

afterAll(async () => {
  stopServe()
  await stopFixtureServer(fixtureServer)
  if (measurements.length)
    console.log(
      'academy-mcp measurements (local):\n' +
        measurements.map((m) => `  ${m.what}: ${m.bytes} B, ${m.ms} ms`).join('\n'),
    )
}, 30_000)

describe('academy-mcp over Streamable HTTP', () => {
  it('refuses every request with 503 without an authorization configuration', (ctx) => {
    if (!guardStatus) {
      // Not deterministic: an earlier test file's serve may still answer. The 503 is unit-tested.
      console.warn('mcp.test: 503 check skipped, a configured serve was already running (unit-tested instead)')
      ctx.skip(true, 'a configured serve was already running; the 503 is unit-tested')
    }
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

  it('lists the read-only, closed-world tools (three public, eight private since P8.1.2) with strict schemas', async () => {
    const client = await connect()
    const { tools } = await client.listTools()
    expect(tools.map((t) => t.name).sort()).toEqual([
      'get_coaching_guide',
      'get_concept_evidence',
      'get_daily_plan',
      'get_due_reviews',
      'get_learner_context',
      'get_priority_gaps',
      'get_progress_summary',
      'get_project_progress',
      'get_recent_activity',
      'get_resource',
      'search_curriculum',
    ])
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
    expect(r.structuredContent.results[0].url).toBe(`${siteUrl()}#${r.structuredContent.results[0].route}`)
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
    expect(r.structuredContent.url).toBe(`${siteUrl()}#/question/leadership-collab-001`)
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
    // The local serve has SUPABASE_URL and the anon key, so learner data access is configured (P8.1.2).
    expect(guide.structuredContent.privateLearnerToolsAvailable).toBe(true)
    // The served function is the one in this checkout (guide version 4, Part 7A.0).
    expect(guide.structuredContent.guideVersion).toBe(GUIDE_VERSION)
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
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        authorization: `Bearer ${accessToken}`,
      },
      body: chunked,
      duplex: 'half',
    } as RequestInit)
    expect(streamed.status).toBe(413)
    expect(await streamed.json()).toMatchObject({ error: { code: 'request-too-large' } })
    const ok = await post(initialize)
    expect(ok.response.status).toBe(200)
    expect(ok.response.headers.get('cache-control')).toBe('no-store')
    const get = await fetch(endpoint(), {
      headers: { accept: 'text/event-stream', authorization: `Bearer ${accessToken}` },
    })
    expect(get.status).toBe(405)
    await get.text()
  })
})
