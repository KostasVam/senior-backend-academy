/**
 * Shared by the tests of the Academy MCP function (tests/cloud/mcp.test.ts, coachAuth.test.ts):
 * a static server for tests/fixtures/coach-site, and `supabase functions serve academy-mcp` with a
 * temporary env file. Local stack only.
 *
 * The env file holds no secret: the allowlists, the resource URL, the issuer and the site URL.
 */
import { execSync, spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { stack } from './helpers'
import { issuerUrl, resourceUrl } from './oauth'

export const FIXTURE_PORT = 54390
const FIXTURE_ROOT = fileURLToPath(new URL('../fixtures/coach-site/', import.meta.url))
/** The address the edge runtime container reaches the host at. */
export const SITE_URL = `http://host.docker.internal:${FIXTURE_PORT}/`

export const endpoint = () => `${stack().url}/functions/v1/academy-mcp`

export function startFixtureServer(): Promise<Server> {
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname).slice(1)
    const file = join(FIXTURE_ROOT, path)
    if (path.includes('..') || path.includes('\\') || !path.startsWith('coach/') || !existsSync(file)) {
      res.writeHead(404).end('not found')
      return
    }
    // The function must never send a token to the site.
    if (req.headers.authorization) siteRequestsWithAuthorization++
    res.writeHead(200, { 'content-type': 'application/json' }).end(readFileSync(file))
  })
  // Docker Desktop forwards host.docker.internal to the host's loopback; on Linux it is the bridge gateway.
  const host = process.platform === 'linux' ? '0.0.0.0' : '127.0.0.1'
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(FIXTURE_PORT, host, () => resolve(server))
  })
}

/** Requests that reached the fixture site with an Authorization header (must stay 0). */
export let siteRequestsWithAuthorization = 0

export async function stopFixtureServer(server: Server | undefined) {
  server?.closeAllConnections()
  await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()))
}

let serve: ChildProcess | undefined
let envDir: string | undefined

export interface ServeEnv {
  allowedClients: string[]
  allowedUsers: string[]
  issuer?: string
  resource?: string
}

/**
 * Starts `supabase functions serve academy-mcp` with the given allowlists, and waits until
 * `ready()` (a request only the new configuration accepts) succeeds.
 */
export async function serveFunction(env: ServeEnv, ready: () => Promise<boolean>) {
  stopServe()
  envDir = mkdtempSync(join(tmpdir(), 'sba-mcp-'))
  const envFile = join(envDir, 'mcp.env')
  writeFileSync(
    envFile,
    [
      `ACADEMY_SITE_URL=${SITE_URL}`,
      `MCP_RESOURCE_URL=${env.resource ?? resourceUrl()}`,
      `MCP_AUTH_ISSUER=${env.issuer ?? issuerUrl()}`,
      `MCP_ALLOWED_CLIENT_IDS=${env.allowedClients.join(',')}`,
      `MCP_ALLOWED_USER_IDS=${env.allowedUsers.join(',')}`,
      '',
    ].join('\n'),
  )
  const args = ['supabase', 'functions', 'serve', 'academy-mcp', '--env-file', envFile]
  serve =
    process.platform === 'win32'
      ? spawn(`npx ${args.map((a) => `"${a}"`).join(' ')}`, { shell: true, stdio: 'ignore' })
      : spawn('npx', args, { detached: true, stdio: 'ignore' })
  const deadline = Date.now() + 150_000
  for (;;) {
    if (await ready().catch(() => false)) return
    if (Date.now() > deadline) throw new Error('functions serve did not come up with the test configuration')
    await new Promise((r) => setTimeout(r, 1000))
  }
}

export function stopServe() {
  if (serve?.pid) {
    if (process.platform === 'win32') execSync(`taskkill /PID ${serve.pid} /T /F`, { stdio: 'ignore' })
    else process.kill(-serve.pid, 'SIGINT')
  }
  serve = undefined
  if (envDir) rmSync(envDir, { recursive: true, force: true })
  envDir = undefined
}
