/**
 * Checks every reference URL in the content bank.
 *
 *   npm run content:links
 *   npm run content:links -- --only kafka
 *
 * Each URL is requested with HEAD and, when that fails, confirmed with GET, since
 * some servers mishandle HEAD. Redirects are followed. A URL fails on a 404 or 410 seen twice, or after two network
 * errors; other 4xx and 5xx answers (rate limits, bot protection) are reported
 * as warnings because they do not prove the page is gone.
 */
import { createServer } from 'vite'

interface Reference {
  title: string
  url?: string
}
interface WithRefs {
  id: string
  references?: Reference[]
}
interface Repository {
  loadRawContent(only?: string): Promise<{ questions: WithRefs[]; designs: WithRefs[]; incidents: WithRefs[] }>
}

const args = process.argv.slice(2)
const onlyIndex = args.indexOf('--only')
const only = onlyIndex >= 0 ? args[onlyIndex + 1] : undefined
const CONCURRENCY = 6
const TIMEOUT_MS = 15_000
// A generic client name; no personal or project details are sent.
const HEADERS = { 'user-agent': 'Mozilla/5.0 (compatible; link-checker/1.0)', accept: 'text/html,application/xhtml+xml,*/*;q=0.8' }

type Outcome = { url: string; status: 'ok' | 'warn' | 'fail'; detail: string }

async function request(url: string, method: 'HEAD' | 'GET'): Promise<Response> {
  return fetch(url, { method, headers: HEADERS, redirect: 'follow', signal: AbortSignal.timeout(TIMEOUT_MS) })
}

async function check(url: string): Promise<Outcome> {
  let lastError = ''
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      let res = await request(url, 'HEAD')
      await res.body?.cancel()
      // Some servers answer HEAD wrongly (405, 403, even 404 for pages that exist), so confirm with GET.
      if (!res.ok) {
        res = await request(url, 'GET')
        await res.body?.cancel()
      }
      if (res.ok) return { url, status: 'ok', detail: String(res.status) }
      if (res.status === 404 || res.status === 410) {
        // Documentation sites occasionally answer 404 during a redeploy, so ask once more.
        lastError = String(res.status)
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 2000))
          continue
        }
        return { url, status: 'fail', detail: String(res.status) }
      }
      return { url, status: 'warn', detail: String(res.status) }
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error)
    }
  }
  return { url, status: 'fail', detail: lastError }
}

const server = await createServer({
  configFile: false,
  root: process.cwd(),
  logLevel: 'error',
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, ws: false },
  optimizeDeps: { noDiscovery: true, include: [] },
  resolve: { alias: { '@': `${process.cwd().replace(/\\/g, '/')}/src` } },
})

let exitCode = 0
try {
  const repository = (await server.ssrLoadModule('/src/content/repository.ts')) as Repository
  const raw = await repository.loadRawContent(only)
  const usedBy = new Map<string, string[]>()
  for (const item of [...raw.questions, ...raw.designs, ...raw.incidents]) {
    for (const ref of item.references ?? []) {
      if (!ref.url) continue
      usedBy.set(ref.url, [...(usedBy.get(ref.url) ?? []), item.id])
    }
  }
  const urls = [...usedBy.keys()].sort()
  console.log(`Checking ${urls.length} distinct URLs…`)
  const outcomes: Outcome[] = []
  let next = 0
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (next < urls.length) {
        const url = urls[next++]!
        outcomes.push(await check(url))
      }
    }),
  )
  const problems = outcomes.filter((o) => o.status !== 'ok').sort((a, b) => a.url.localeCompare(b.url))
  for (const o of problems) {
    console.log(`${o.status === 'fail' ? 'FAIL' : 'warn'}  ${o.detail.padEnd(5)} ${o.url}\n      used by ${usedBy.get(o.url)!.join(', ')}`)
  }
  const failed = problems.filter((o) => o.status === 'fail').length
  console.log(`\n${outcomes.length - problems.length} ok, ${problems.length - failed} warning(s), ${failed} failed.`)
  if (failed) exitCode = 1
} finally {
  await server.close()
}
process.exit(exitCode)
