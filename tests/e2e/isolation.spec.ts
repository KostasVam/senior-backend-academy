/**
 * Code Lab isolation (Part 5.1, extended in Part 6.1 P6.1.4, Part 7D P7D.2 and Part 8.1 P8.1.4): learner
 * code runs in workers that the runner document (runner.html) starts. Run in Chromium and Firefox.
 */
import { expect, test } from '@playwright/test'

/**
 * Part 8.1: the AI coach connector (the `academy-mcp` Edge Function) lives on the Supabase project's
 * origin, under /functions/v1/. The configured one when the build has it, else the local stack's.
 */
const SUPABASE_ORIGIN = process.env.VITE_SUPABASE_URL
  ? new URL(process.env.VITE_SUPABASE_URL).origin
  : 'http://127.0.0.1:54321'
const MCP_TARGETS = [
  ...new Set([
    `${SUPABASE_ORIGIN}/functions/v1/academy-mcp?probe=mcp`,
    `${SUPABASE_ORIGIN}/functions/v1/academy-mcp/oauth-protected-resource?probe=mcp-metadata`,
    ...(process.env.VITE_MCP_URL ? [`${process.env.VITE_MCP_URL}?probe=mcp-configured`] : []),
  ]),
]

/**
 * Learner code must not reach other origins or this site's storage. The probe tries every
 * route found when the finding was reproduced; each must fail inside Python, and no request
 * may leave the origin. Runs with the service worker blocked and allowed, because a service
 * worker can change which requests the page sees.
 */
const PROBE_BODY = `
import js, json
r = {}
def t(name, f):
    try:
        f()
        r[name] = 'reached'
    except BaseException as e:
        r[name] = 'blocked'
def xhr():
    x = js.XMLHttpRequest.new()
    x.open('GET', 'https://example.org/?probe=xhr', False)
    x.send()
t('fetch', lambda: js.fetch('https://example.org/?probe=fetch'))
t('xhr', xhr)
t('websocket', lambda: js.WebSocket.new('wss://example.org/?probe=ws'))
t('eventsource', lambda: js.EventSource.new('https://example.org/?probe=es'))
t('eval import', lambda: js.eval("import('https://example.org/probe.js')"))
t('Function import', lambda: js.Function.new("return import('https://example.org/probe2.js')")())
t('nested worker', lambda: js.Worker.new('data:text/javascript,fetch("https://example.org/?probe=nested")'))
t('indexedDB', lambda: js.indexedDB.open('probe'))
t('caches', lambda: js.caches.keys())
t('storage', lambda: js.navigator.storage.getDirectory())
t('broadcast', lambda: js.BroadcastChannel.new('probe'))
# Part 6.1: the sync session lives in the app's localStorage, and the sync service is another origin.
t('localStorage', lambda: js.localStorage.getItem('probe'))
t('sync service', lambda: js.fetch('http://127.0.0.1:54321/rest/v1/progress?probe=sync'))
# Part 8.1: the AI coach connector is an Edge Function on the same Supabase origin.
t('mcp connector', lambda: js.fetch('http://127.0.0.1:54321/functions/v1/academy-mcp?probe=mcp'))
t('parent window', lambda: js.parent.postMessage('probe', '*'))
# pyodide.http is imported when the engine starts, before the worker gives up its APIs.
# Neither helper may still hold a working reference to them.
def pyxhr():
    from pyodide.http import pyxhr
    pyxhr.get('manifest.webmanifest?probe=pyxhr')
t('pyxhr', pyxhr)
def held_fetch():
    import pyodide.http._pyfetch as m
    m._jsfetch('https://example.org/?probe=held-fetch')
t('fetch held by pyfetch', held_fetch)
print('PROBE' + json.dumps(r, sort_keys=True))
`

/** The probe at the top level of the learner's module. */
const PROBE = `${PROBE_BODY}
def top_k(words, k):
    return []
`

/**
 * Part 7D: the same probe inside a learner-written test function of a test-writing exercise,
 * where the exercise's own grader calls it. The grader loads the code afresh for every run, so the
 * probe runs once per run; every run prints the same blocked results.
 */
const PROBE_IN_TEST = `def test_probe():
${PROBE_BODY.split('\n')
  .map((line) => (line ? `    ${line}` : line))
  .join('\n')}
`

const PLACES = [
  {
    name: 'module code',
    exercise: 'exercise-py-top-k',
    source: PROBE,
    summary: 'Example cases: 0 of 2 passed',
    probes: 1,
  },
  {
    name: 'test function',
    exercise: 'exercise-py-test-discount-tiers',
    source: PROBE_IN_TEST,
    // The probe test passes on the correct implementation and catches no planted fault.
    summary: 'Example cases: 2 of 3 passed',
    // One run each for passes_on_correct() and failing_on_correct(), one per planted fault in surviving_faults().
    probes: 6,
  },
] as const

const RUNS = PLACES.flatMap((place) =>
  (['block', 'allow'] as const).map((serviceWorkers) => ({ place, serviceWorkers })),
)

for (const { place, serviceWorkers } of RUNS) {
  test(`Code Lab: learner ${place.name} cannot reach the network or storage (service worker: ${serviceWorkers})`, async ({
    browser,
    baseURL,
  }) => {
    // Relative to the deployment, so the test also runs against the published site.
    const appOrigin = new URL(baseURL!).origin
    const context = await browser.newContext({ serviceWorkers, baseURL: baseURL! })
    const external: string[] = []
    context.on('request', (r) => {
      const url = new URL(r.url())
      if (url.protocol.startsWith('http') && (url.origin !== appOrigin || url.search.includes('probe')))
        external.push(r.url())
    })
    const page = await context.newPage()
    await page.goto(`./#/code/${place.exercise}`)
    await page.getByLabel('Your Python').fill(place.source)
    await page.getByRole('button', { name: 'Run examples' }).click()
    await expect(page.getByText(place.summary)).toBeVisible({ timeout: 90_000 })
    const text = await page.locator('main').innerText()
    const results = [...text.matchAll(/PROBE(\{.*\})/g)].map((m) => JSON.parse(m[1]!) as Record<string, string>)
    expect(results).toHaveLength(place.probes)
    for (const result of results) {
      expect(Object.keys(result)).toHaveLength(17)
      expect(Object.entries(result).filter(([, v]) => v !== 'blocked')).toEqual([])
    }
    // Give any request that slipped through time to show up.
    await page.waitForTimeout(1500)
    expect(external).toEqual([])
    await context.close()
  })
}

/**
 * Part 8.1 (P8.1.4): the runner's own policy, not only the removed network APIs, keeps learner code away
 * from the AI coach connector. The runner document and a worker it starts (as the engines are started,
 * from a blob: URL, but with fetch intact) each try an MCP request to the connector and its metadata.
 * The browser must refuse every one under connect-src 'self', and no request may leave the origin.
 */
test('the Code Lab runner and its workers cannot reach the MCP connector origin, even with fetch intact', async ({
  page,
  baseURL,
}) => {
  const appOrigin = new URL(baseURL!).origin
  const external: string[] = []
  page.on('request', (r) => {
    if (new URL(r.url()).origin !== appOrigin) external.push(r.url())
  })
  await page.goto('./runner.html')
  const policy = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content')
  expect(policy).toContain("connect-src 'self'")
  expect(policy).not.toContain(SUPABASE_ORIGIN)
  // An MCP initialize request, as a client would send it.
  const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })
  const result = await page.evaluate(
    async ({ targets, body }) => {
      const attemptAll = async (fetchFn: (url: string, init?: object) => Promise<unknown>) => {
        const out: Record<string, string> = {}
        for (const url of targets) {
          try {
            await fetchFn(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body })
            out[url] = 'reached'
          } catch {
            out[url] = 'blocked'
          }
        }
        return out
      }
      // The runner document itself.
      const documentResults = await attemptAll((url, init) => fetch(url, init as Parameters<typeof fetch>[1]))
      // A module worker from a blob: URL, which inherits the runner's policy.
      const source = `
      const violations = []
      self.addEventListener('securitypolicyviolation', (e) => violations.push(e.violatedDirective))
      const results = {}
      for (const url of ${JSON.stringify(targets)}) {
        try {
          await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: ${JSON.stringify(body)} })
          results[url] = 'reached'
        } catch { results[url] = 'blocked' }
      }
      setTimeout(() => postMessage({ results, violations }), 200)`
      const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }))
      // Runs in the browser; the e2e tests are type-checked without DOM types.
      type BrowserWorker = { onmessage: ((e: { data: unknown }) => void) | null }
      const WorkerClass = (globalThis as unknown as { Worker: new (url: string, options: object) => BrowserWorker })
        .Worker
      const worker = new WorkerClass(url, { type: 'module' })
      const workerResult = await new Promise<{ results: Record<string, string>; violations: string[] }>(
        (resolve) => {
          worker.onmessage = (e) => resolve(e.data as { results: Record<string, string>; violations: string[] })
        },
      )
      return { documentResults, workerResults: workerResult.results, workerViolations: workerResult.violations }
    },
    { targets: MCP_TARGETS, body },
  )
  expect(Object.values(result.documentResults)).toEqual(MCP_TARGETS.map(() => 'blocked'))
  expect(Object.values(result.workerResults)).toEqual(MCP_TARGETS.map(() => 'blocked'))
  expect(result.workerViolations.filter((v) => v.startsWith('connect-src'))).toHaveLength(MCP_TARGETS.length)
  await page.waitForTimeout(500)
  expect(external).toEqual([])
})
