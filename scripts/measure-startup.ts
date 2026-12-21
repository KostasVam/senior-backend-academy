/**
 * Start-up measurements of the production build, repeated under fixed conditions.
 *
 *   npm run build && npm run perf:startup                      local build, 5 runs per scenario
 *   npm run perf:startup -- --runs 7 --out perf.json           more runs, raw results to a file
 *   npm run perf:startup -- --url https://<host>/<path>/       the deployed site instead
 *   npm run perf:startup -- --only cold-empty,slow-mobile      some scenarios only
 *
 * The local build is served by a small static server that compresses with gzip, as GitHub
 * Pages does, so transfer sizes are comparable with the deployed site. Each run uses a new
 * browser context: no shared cache or storage unless the scenario says so.
 *
 * Learner history is synthetic: generated here from the content's own ids with a fixed seed.
 * It contains no personal data. Timings come from the browser's performance timeline,
 * including the "sba:" entries that the app records (src/domain/perf.ts).
 */
import { createReadStream, existsSync, readFileSync, statSync, writeFileSync, mkdtempSync } from 'node:fs'
import { createServer as createHttpServer, type Server } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join, normalize, resolve } from 'node:path'
import { createGzip } from 'node:zlib'
import { chromium, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { createServer as createViteServer } from 'vite'

const args = process.argv.slice(2)
const opt = (name: string) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : undefined
}
const RUNS = Number(opt('runs') ?? 5)
const OUT = opt('out')
const URL_ARG = opt('url')
const ONLY = opt('only')?.split(',')
const CHANNEL = opt('channel') ?? (process.env.CI ? undefined : 'msedge')

// --- static server ----------------------------------------------------------

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
}
const COMPRESSIBLE = /^(text\/|application\/(json|manifest\+json|javascript)|image\/svg)/

function serve(root: string): Promise<{ server: Server; url: string }> {
  const server = createHttpServer((req, res) => {
    const path = decodeURIComponent((req.url ?? '/').split('?')[0]!)
    let file = normalize(join(root, path.endsWith('/') ? `${path}index.html` : path))
    if (!file.startsWith(root) || !existsSync(file) || statSync(file).isDirectory()) file = ''
    if (!file) {
      res.writeHead(404).end()
      return
    }
    const type = TYPES[extname(file)] ?? 'application/octet-stream'
    // GitHub Pages sends a ten-minute max-age.
    const headers: Record<string, string> = { 'Content-Type': type, 'Cache-Control': 'max-age=600' }
    if (COMPRESSIBLE.test(type) && /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''))) {
      res.writeHead(200, { ...headers, 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' })
      createReadStream(file).pipe(createGzip({ level: 6 })).pipe(res)
    } else {
      res.writeHead(200, headers)
      createReadStream(file).pipe(res)
    }
  })
  return new Promise((done) => server.listen(0, '127.0.0.1', () => done({ server, url: `http://127.0.0.1:${(server.address() as { port: number }).port}/` })))
}

// --- synthetic learner history ---------------------------------------------

interface QuestionLike {
  id: string
  rev: number
  module: string
  subtopic: string
  difficulty: string
  interaction: string
  options?: { id: string }[]
}

/** A deterministic history: 2,400 answers to 480 questions over 120 days, and 200 study events. */
async function syntheticHistory(): Promise<string> {
  const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } })
  try {
    await vite.ssrLoadModule('/src/zodConfig.ts')
    const repo = (await vite.ssrLoadModule('/src/content/repository.ts')) as { loadRawContent(): Promise<{ questions: QuestionLike[]; lessons: { id: string }[] }> }
    const raw = await repo.loadRawContent()
    let seed = 20261208
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648)
    const pool = raw.questions.filter((q) => q.interaction === 'single' && q.options?.length).slice(0, 480)
    const start = Date.parse('2026-08-01T08:00:00Z')
    const attempts = []
    const sessions = []
    for (let day = 0; day < 120; day++) {
      const sessionId = `syn-ses-${day}`
      const itemIds: string[] = []
      for (let k = 0; k < 20; k++) {
        const q = pool[Math.floor(rnd() * pool.length)]!
        const at = start + day * 86_400_000 + k * 95_000
        const correct = rnd() < 0.68
        itemIds.push(q.id)
        attempts.push({
          id: `syn-att-${day}-${k}`,
          itemId: q.id,
          itemKind: 'question',
          itemRev: q.rev,
          module: q.module,
          subtopic: q.subtopic,
          difficulty: q.difficulty,
          sessionId,
          mode: 'practice',
          startedAt: at,
          answeredAt: at + 80_000,
          feedbackAt: at + 80_000,
          activeMs: 80_000,
          response: { interaction: 'single', choice: q.options![0]!.id },
          grading: { kind: 'auto', raw: correct ? 1 : 0, correct },
          confidence: (['knew', 'uncertain', 'guessed'] as const)[Math.floor(rnd() * 3)],
          hintsUsed: 0,
          revealed: false,
        })
      }
      sessions.push({
        id: sessionId,
        mode: 'practice',
        status: 'submitted',
        seed: 'synthetic',
        title: 'Practice',
        config: { feedback: 'immediate', shuffleOptions: true, hintsAllowed: true, summary: '20 questions', params: {} },
        itemIds,
        cursor: itemIds.length - 1,
        answers: {},
        startedAt: start + day * 86_400_000,
        submittedAt: start + day * 86_400_000 + 20 * 95_000,
        updatedAt: start + day * 86_400_000 + 20 * 95_000,
      })
    }
    const events = Array.from({ length: 200 }, (_, i) => ({ id: `syn-evt-${i}`, type: 'lesson-started', at: start + i * 50_000_000, lessonId: raw.lessons[i % raw.lessons.length]!.id }))
    const file = {
      format: 'sba-progress',
      dataVersion: 4,
      appVersion: 'synthetic',
      exportedAt: '2026-12-01T00:00:00.000Z',
      data: { attempts, sessions, itemState: [], designs: [], stories: [], events, settings: { theme: 'light', dailyReviewCap: 30 } },
    }
    const path = join(mkdtempSync(join(tmpdir(), 'sba-perf-')), 'synthetic-history.json')
    writeFileSync(path, JSON.stringify(file))
    return path
  } finally {
    await vite.close()
  }
}

// --- one measured load -------------------------------------------------------

interface Conditions {
  viewport?: { width: number; height: number }
  mobile?: boolean
  cpu?: number
  network?: { latency: number; down: number; up: number }
}

interface Sample {
  [metric: string]: number
}

const INIT = `
  window.__sba = { longTasks: [], lcp: 0, h1: NaN };
  // The first page heading inside main: the dashboard's, since the loading screen has none.
  // Used when the build has no "sba:dashboard-ready" mark (builds before Part 5.1).
  new MutationObserver((_, obs) => { if (document.querySelector('main h1')) { window.__sba.h1 = performance.now(); obs.disconnect() } }).observe(document, { subtree: true, childList: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__sba.longTasks.push([e.startTime, e.duration]) }).observe({ type: 'longtask', buffered: true });
  new PerformanceObserver((l) => { const e = l.getEntries().at(-1); if (e) window.__sba.lcp = e.startTime }).observe({ type: 'largest-contentful-paint', buffered: true });
`

const COLLECT = `(() => {
  const ready = performance.getEntriesByName('sba:dashboard-ready', 'mark')[0]?.startTime ?? window.__sba.h1;
  const res = performance.getEntriesByType('resource');
  const nav = performance.getEntriesByType('navigation')[0];
  const before = res.filter((r) => r.responseEnd <= ready);
  const js = (list) => list.filter((r) => /\\.m?js(\\?|$)/.test(r.name));
  const sum = (list, f) => list.reduce((s, r) => s + r[f], 0);
  const out = {
    ready,
    headingAt: window.__sba.h1,
    fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? NaN,
    lcp: window.__sba.lcp,
    requests: before.length + 1,
    jsRequests: js(before).length,
    jsTransfer: sum(js(before), 'transferSize'),
    jsEncoded: sum(js(before), 'encodedBodySize'),
    jsDecoded: sum(js(before), 'decodedBodySize'),
    allTransfer: sum(before, 'transferSize') + (nav?.transferSize ?? 0),
    tbt: window.__sba.longTasks.filter(([s]) => s < ready).reduce((t, [, d]) => t + Math.max(0, d - 50), 0),
    longTaskMs: window.__sba.longTasks.filter(([s]) => s < ready).reduce((t, [, d]) => t + d, 0),
  };
  for (const m of performance.getEntriesByType('measure')) if (m.name.startsWith('sba:') && !(m.name in out)) out[m.name] = m.duration;
  return out;
})()`

async function measuredLoad(context: BrowserContext, base: string, c: Conditions, hash = '/', keepOpen = false): Promise<Sample> {
  const page = await context.newPage()
  const cdp = await context.newCDPSession(page)
  await cdp.send('Performance.enable')
  if (c.cpu) await cdp.send('Emulation.setCPUThrottlingRate', { rate: c.cpu })
  if (c.network) {
    await cdp.send('Network.enable')
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: c.network.latency, downloadThroughput: (c.network.down * 1024 * 1024) / 8, uploadThroughput: (c.network.up * 1024 * 1024) / 8 })
  }
  await page.addInitScript(INIT)
  await page.goto(`${base}#${hash}`, { waitUntil: 'commit' })
  await page.waitForFunction(
    () => performance.getEntriesByName('sba:dashboard-ready', 'mark').length > 0 || Number.isFinite((globalThis as unknown as { __sba?: { h1: number } }).__sba?.h1),
    undefined,
    { timeout: 180_000, polling: 50 },
  )
  // A build with the mark sets it in an effect right after the heading renders; wait briefly for it.
  await page.waitForTimeout(100)
  const metrics = Object.fromEntries(((await cdp.send('Performance.getMetrics')) as { metrics: { name: string; value: number }[] }).metrics.map((m) => [m.name, m.value]))
  const sample = (await page.evaluate(COLLECT)) as Sample
  sample.scriptMs = (metrics.ScriptDuration ?? 0) * 1000
  sample.taskMs = (metrics.TaskDuration ?? 0) * 1000
  // Let late work finish, then measure the heap after a full collection.
  await page.waitForTimeout(1500)
  await cdp.send('HeapProfiler.collectGarbage')
  const after = Object.fromEntries(((await cdp.send('Performance.getMetrics')) as { metrics: { name: string; value: number }[] }).metrics.map((m) => [m.name, m.value]))
  sample.heapMiB = (after.JSHeapUsedSize ?? 0) / 1048576
  // Opening study activities from the dashboard, as a learner would next.
  if (hash !== '/') {
    if (!keepOpen) await page.close()
    return sample
  }
  await openPages(page, sample, [
    ['openQuestionMs', '/question/kafka-delivery-001'],
    ['openLessonMs', '/lessons/hash-tables-and-hashmap'],
    // Part 6: the project catalogue and a project page.
    ['openProjectsMs', '/projects'],
    ['openProjectMs', '/projects/lru-cache'],
  ])
  // Steady state: the full content is in memory now, as it is during normal study.
  await cdp.send('HeapProfiler.collectGarbage')
  const study = Object.fromEntries(((await cdp.send('Performance.getMetrics')) as { metrics: { name: string; value: number }[] }).metrics.map((m) => [m.name, m.value]))
  sample.heapStudyMiB = (study.JSHeapUsedSize ?? 0) / 1048576
  sample.totalJsTransfer = (await page.evaluate(
    `performance.getEntriesByType('resource').filter((r) => /\\.m?js(\\?|$)/.test(r.name)).reduce((s, r) => s + r.transferSize, 0)`,
  )) as number
  await page.close()
  return sample
}

/**
 * Opens pages one after another in the running app, as a learner would, and records how long each
 * took. Ready means the new page's heading has replaced the previous one and nothing is still loading.
 */
async function openPages(page: Page, sample: Sample, steps: readonly (readonly [string, string])[]): Promise<void> {
  for (const [name, hash] of steps) {
    const previous = (await page.evaluate(`document.querySelector('main h1')?.textContent ?? ''`)) as string
    const t0 = Date.now()
    await page.evaluate(`location.hash = '#${hash}'`)
    await page.waitForFunction(
      (before) => {
        const doc = (globalThis as unknown as { document: { querySelector(s: string): { textContent: string | null } | null } }).document
        const h = doc.querySelector('main h1')
        return Boolean(h && h.textContent !== before && !doc.querySelector('main [data-loading]') && !/^Loading/.test(doc.querySelector('main')?.textContent ?? ''))
      },
      previous,
      { timeout: 180_000, polling: 'raf' },
    )
    sample[name] = Date.now() - t0
  }
}

/**
 * Part 9B.1: after start-up with history, open a concept page, a second one in another module, and
 * search, as in docs/PERFORMANCE_BUDGETS.md ("Then open, after start-up with history").
 */
async function conceptJourney(context: BrowserContext, base: string, c: Conditions): Promise<Sample> {
  const sample = await measuredLoad(context, base, c, '/dashboard', true)
  const page = context.pages().at(-1)!
  await openPages(page, sample, [
    ['openConceptMs', '/concepts/hash-table'],
    ['openConcept2Ms', '/concepts/idempotency'],
    ['openSearchMs', '/search'],
  ])
  await page.close()
  return sample
}

/**
 * Part 8.2: launch to first useful activity. The guided Home of a learner with a plan, from a cold
 * start: when its Continue button can be used, and when the activity it opens is usable.
 */
async function firstActivity(context: BrowserContext, base: string, c: Conditions): Promise<Sample> {
  const page = await context.newPage()
  const cdp = await context.newCDPSession(page)
  if (c.cpu) await cdp.send('Emulation.setCPUThrottlingRate', { rate: c.cpu })
  if (c.network) {
    await cdp.send('Network.enable')
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: c.network.latency, downloadThroughput: (c.network.down * 1024 * 1024) / 8, uploadThroughput: (c.network.up * 1024 * 1024) / 8 })
  }
  await page.addInitScript(`localStorage.setItem('sba-nav-mode', 'guided')`)
  await page.goto(`${base}#/`, { waitUntil: 'commit' })
  // Functions, not strings: the site's CSP forbids evaluating strings in the page.
  type Doc = { querySelectorAll(s: string): ArrayLike<{ textContent: string | null; click(): void }>; querySelector(s: string): { textContent: string | null; querySelector(s: string): unknown } | null }
  const continueAt = (await (
    await page.waitForFunction(
      () => {
        const w = (globalThis as unknown as { document: Doc; performance: { now(): number } })
        const a = Array.from(w.document.querySelectorAll('main a')).find((x) => /^(Start|Continue|Resume)$/.test((x.textContent ?? '').trim()))
        return a ? w.performance.now() : 0
      },
      undefined,
      { timeout: 180_000, polling: 50 },
    )
  ).jsonValue()) as number
  const label = await page.evaluate(() => {
    const w = globalThis as unknown as { document: Doc }
    const a = Array.from(w.document.querySelectorAll('main a')).find((x) => /^(Start|Continue|Resume)$/.test((x.textContent ?? '').trim()))!
    a.click()
    return (a.textContent ?? '').trim()
  })
  const activityAt = (await (
    await page.waitForFunction(
      () => {
        const w = globalThis as unknown as { document: Doc; location: { hash: string }; performance: { now(): number } }
        const h = w.location.hash
        if (h === '#/' || h.startsWith('#/plan')) return 0
        const main = w.document.querySelector('main')
        if (!main || !main.querySelector('h1') || main.querySelector('[data-loading]') || /^Loading/.test(main.textContent ?? '')) return 0
        return w.performance.now()
      },
      undefined,
      { timeout: 180_000, polling: 'raf' },
    )
  ).jsonValue()) as number
  const sample: Sample = { continueUsableMs: continueAt, firstActivityMs: activityAt, openActivityMs: activityAt - continueAt }
  process.stderr.write(`  Continue button: ${label}; activity: ${(await page.evaluate('location.hash')) as string}\n`)
  await page.close()
  return sample
}

// --- scenarios ----------------------------------------------------------------

const MOBILE = { width: 390, height: 844 }
const SLOW_4G = { latency: 150, down: 1.6, up: 0.75 }

async function seedHistory(context: BrowserContext, base: string, file: string): Promise<void> {
  const page = await context.newPage()
  await page.goto(`${base}#/settings`)
  await page.getByLabel('Choose a progress file').setInputFiles(file)
  await page.getByRole('button', { name: 'Replace' }).click()
  await page.getByRole('button', { name: 'Replace' }).waitFor({ state: 'hidden' })
  // Keep the stored history; drop the cached files so the next load is cold.
  const cdp = await context.newCDPSession(page)
  await cdp.send('Network.clearBrowserCache')
  await page.close()
}

async function installOffline(context: BrowserContext, base: string): Promise<void> {
  const page = await context.newPage()
  await page.goto(`${base}#/`)
  await page.evaluate('navigator.serviceWorker.ready.then(() => true)')
  await page.reload()
  for (let i = 0; i < 240 && !(await page.evaluate('navigator.serviceWorker.controller !== null')); i++) await page.waitForTimeout(500)
  // The worker stores the file list during install; wait until it has, before measuring.
  const stored = `caches.keys().then(async (keys) => { let n = 0; for (const k of keys) n += (await (await caches.open(k)).keys()).length; return n })`
  for (let i = 0; i < 240 && ((await page.evaluate(stored)) as number) < 100; i++) await page.waitForTimeout(500)
  await page.close()
}

interface Scenario {
  id: string
  title: string
  run(browser: Browser, base: string, history: string, historyWithPlan: string): Promise<Sample>
}

const fresh = (browser: Browser, c: Conditions, sw: 'allow' | 'block' = 'block') =>
  browser.newContext({ serviceWorkers: sw, ...(c.viewport && { viewport: c.viewport }), ...(c.mobile && { isMobile: true, hasTouch: true, deviceScaleFactor: 3 }) })

const SCENARIOS: Scenario[] = [
  {
    id: 'cold-empty',
    title: 'Cold load, empty storage (desktop, unthrottled)',
    async run(browser, base) {
      const ctx = await fresh(browser, {})
      try {
        return await measuredLoad(ctx, base, {})
      } finally {
        await ctx.close()
      }
    },
  },
  {
    id: 'cold-history',
    title: 'Cold load, synthetic history of 2,400 answers (desktop, unthrottled)',
    async run(browser, base, history) {
      const ctx = await fresh(browser, {})
      try {
        await seedHistory(ctx, base, history)
        return await measuredLoad(ctx, base, {})
      } finally {
        await ctx.close()
      }
    },
  },
  {
    id: 'warm',
    title: 'Warm load: repeat visit with the service worker installed, with history',
    async run(browser, base, history) {
      const ctx = await fresh(browser, {}, 'allow')
      try {
        await seedHistory(ctx, base, history)
        await installOffline(ctx, base)
        return await measuredLoad(ctx, base, {})
      } finally {
        await ctx.close()
      }
    },
  },
  {
    id: 'offline',
    title: 'Offline load after installation, with history',
    async run(browser, base, history) {
      const ctx = await fresh(browser, {}, 'allow')
      try {
        await seedHistory(ctx, base, history)
        await installOffline(ctx, base)
        await ctx.setOffline(true)
        return await measuredLoad(ctx, base, {})
      } finally {
        await ctx.close()
      }
    },
  },
  {
    id: 'cold-question',
    title: 'Cold load straight into a question page, empty storage (desktop, unthrottled)',
    async run(browser, base) {
      const ctx = await fresh(browser, {})
      try {
        return await measuredLoad(ctx, base, {}, '/question/kafka-delivery-001')
      } finally {
        await ctx.close()
      }
    },
  },
  {
    id: 'cold-concept',
    title: 'Part 9B.1: cold load straight into a concept page, empty storage (desktop, unthrottled)',
    async run(browser, base) {
      const ctx = await fresh(browser, {})
      try {
        return await measuredLoad(ctx, base, {}, '/concepts/hash-table')
      } finally {
        await ctx.close()
      }
    },
  },
  {
    id: 'concepts-desktop',
    title: 'Part 9B.1: start-up with history, then two concept pages and search (desktop, unthrottled)',
    async run(browser, base, history) {
      const ctx = await fresh(browser, {})
      try {
        await seedHistory(ctx, base, history)
        return await conceptJourney(ctx, base, {})
      } finally {
        await ctx.close()
      }
    },
  },
  {
    id: 'concepts-slow-mobile',
    title: 'Part 9B.1: the same on a slow phone (390×844, 4× CPU, 1.6 Mbit/s, 150 ms)',
    async run(browser, base, history) {
      const c: Conditions = { viewport: MOBILE, mobile: true, cpu: 4, network: SLOW_4G }
      const ctx = await fresh(browser, c)
      try {
        await seedHistory(ctx, base, history)
        return await conceptJourney(ctx, base, c)
      } finally {
        await ctx.close()
      }
    },
  },
  {
    id: 'cold-mobile',
    title: 'Cold load, empty storage, mobile viewport (390×844, unthrottled)',
    async run(browser, base) {
      const ctx = await fresh(browser, { viewport: MOBILE, mobile: true })
      try {
        return await measuredLoad(ctx, base, {})
      } finally {
        await ctx.close()
      }
    },
  },
  {
    id: 'slow-mobile',
    title: 'Cold load with history, mobile viewport, 4× CPU slowdown, 1.6 Mbit/s and 150 ms latency',
    async run(browser, base, history) {
      const c: Conditions = { viewport: MOBILE, mobile: true, cpu: 4, network: SLOW_4G }
      const ctx = await fresh(browser, c)
      try {
        await seedHistory(ctx, base, history)
        return await measuredLoad(ctx, base, c)
      } finally {
        await ctx.close()
      }
    },
  },
  {
    id: 'first-activity',
    title: 'Part 8.2: guided Home with a plan and history to the first activity (desktop, unthrottled)',
    async run(browser, base, _history, historyWithPlan) {
      const ctx = await fresh(browser, {})
      try {
        await seedHistory(ctx, base, historyWithPlan)
        return await firstActivity(ctx, base, {})
      } finally {
        await ctx.close()
      }
    },
  },
  {
    id: 'first-activity-slow-mobile',
    title: 'Part 8.2: the same on a slow phone (390×844, 4× CPU, 1.6 Mbit/s, 150 ms)',
    async run(browser, base, _history, historyWithPlan) {
      const c: Conditions = { viewport: MOBILE, mobile: true, cpu: 4, network: SLOW_4G }
      const ctx = await fresh(browser, c)
      try {
        await seedHistory(ctx, base, historyWithPlan)
        return await firstActivity(ctx, base, c)
      } finally {
        await ctx.close()
      }
    },
  },
]

// --- statistics and output ------------------------------------------------------

const median = (xs: number[]) => {
  const s = xs.filter(Number.isFinite).sort((a, b) => a - b)
  if (!s.length) return NaN
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2
}

const ROWS: [string, string, (v: number) => string][] = [
  ['ready', 'Dashboard (or page) usable (ms)', (v) => v.toFixed(0)],
  ['headingAt', 'Dashboard heading shown (ms)', (v) => v.toFixed(0)],
  ['fcp', 'First Contentful Paint (ms)', (v) => v.toFixed(0)],
  ['lcp', 'Largest Contentful Paint (ms)', (v) => v.toFixed(0)],
  ['requests', 'Requests before usable', (v) => v.toFixed(0)],
  ['jsTransfer', 'JS transferred before usable (KiB)', (v) => (v / 1024).toFixed(0)],
  ['jsEncoded', 'JS compressed size before usable (KiB)', (v) => (v / 1024).toFixed(0)],
  ['jsDecoded', 'JS uncompressed size before usable (KiB)', (v) => (v / 1024).toFixed(0)],
  ['scriptMs', 'Script compile and execution (ms)', (v) => v.toFixed(0)],
  ['tbt', 'Blocking time before usable (ms, tasks over 50 ms)', (v) => v.toFixed(0)],
  ['sba:content', 'Content loading and index (ms)', (v) => v.toFixed(0)],
  ['sba:persistence', 'Persistence open and load (ms)', (v) => v.toFixed(0)],
  ['sba:derive', 'Progress derivation, total (ms)', (v) => v.toFixed(1)],
  ['sba:replay-reviews', '  attempt replay for reviews (ms)', (v) => v.toFixed(1)],
  ['sba:mastery', '  mastery (ms)', (v) => v.toFixed(1)],
  ['sba:concept-evidence', '  concept evidence (ms)', (v) => v.toFixed(1)],
  ['heapMiB', 'JS heap after start-up and GC (MiB)', (v) => v.toFixed(1)],
  ['openQuestionMs', 'Then open a question (ms)', (v) => v.toFixed(0)],
  ['openLessonMs', 'Then open a lesson (ms)', (v) => v.toFixed(0)],
  ['openProjectsMs', 'Then open the project catalogue (ms)', (v) => v.toFixed(0)],
  ['openProjectMs', 'Then open a project page (ms)', (v) => v.toFixed(0)],
  ['openConceptMs', 'Part 9B.1: then open a concept page (ms)', (v) => v.toFixed(0)],
  ['openConcept2Ms', 'Part 9B.1: then a second concept page, another module (ms)', (v) => v.toFixed(0)],
  ['openSearchMs', 'Part 9B.1: then search (ms)', (v) => v.toFixed(0)],
  ['heapStudyMiB', 'JS heap after opening them, with all content loaded (MiB)', (v) => v.toFixed(1)],
  ['totalJsTransfer', 'JS transferred in total by then (KiB)', (v) => (v / 1024).toFixed(0)],
  ['continueUsableMs', 'Part 8.2: Home Continue button usable (ms)', (v) => v.toFixed(0)],
  ['openActivityMs', 'Part 8.2: then its activity usable (ms after the click)', (v) => v.toFixed(0)],
  ['firstActivityMs', 'Part 8.2: launch to first useful activity (ms)', (v) => v.toFixed(0)],
]

async function main() {
  let server: Server | undefined
  let base = URL_ARG
  if (!base) {
    const root = resolve('dist')
    if (!existsSync(join(root, 'index.html'))) throw new Error('No build found: run npm run build first.')
    ;({ server, url: base } = await serve(root))
  }
  const history = await syntheticHistory()
  // The same history with the default study plan (Part 8.2's first-activity scenarios).
  const withPlan = JSON.parse(readFileSync(history, 'utf8'))
  withPlan.data.settings.plan = { minutes: 30, daysPerWeek: 5, priorities: [], foundations: 'as-needed', preferred: [], balance: 'balanced' }
  const historyWithPlan = history.replace(/\.json$/, '-plan.json')
  writeFileSync(historyWithPlan, JSON.stringify(withPlan))
  const browser = await chromium.launch(CHANNEL ? { channel: CHANNEL } : {})
  const results: Record<string, { title: string; samples: Sample[] }> = {}
  try {
    for (const s of SCENARIOS.filter((x) => !ONLY || ONLY.includes(x.id))) {
      const samples: Sample[] = []
      for (let i = 0; i < RUNS; i++) {
        samples.push(await s.run(browser, base, history, historyWithPlan))
        const last = samples.at(-1)!
        process.stderr.write(`${s.id} ${i + 1}/${RUNS}: usable at ${(last.ready ?? last.firstActivityMs)!.toFixed(0)} ms\n`)
      }
      results[s.id] = { title: s.title, samples }
    }
  } finally {
    await browser.close()
    server?.close()
  }
  const env = { target: URL_ARG ? 'deployed site' : 'local production build, gzip static server', browser: `${CHANNEL ?? 'chromium'} ${browser.version()}`, runs: RUNS, at: new Date().toISOString(), node: process.version, platform: process.platform }
  if (OUT) writeFileSync(OUT, JSON.stringify({ env, results }, null, 2))
  const ids = Object.keys(results)
  const lines = [`Target: ${env.target}. Browser: ${env.browser}. ${RUNS} runs per scenario; median, with the range in brackets.`, '']
  for (const id of ids) lines.push(`- ${id}: ${results[id]!.title}`)
  lines.push('', `| Metric | ${ids.join(' | ')} |`, `| --- | ${ids.map(() => '---').join(' | ')} |`)
  for (const [key, label, f] of ROWS) {
    const cells = ids.map((id) => {
      const xs = results[id]!.samples.map((s) => s[key]).filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
      if (!xs.length) return '–'
      return xs.length > 1 ? `${f(median(xs))} (${f(Math.min(...xs))}–${f(Math.max(...xs))})` : f(xs[0]!)
    })
    lines.push(`| ${label} | ${cells.join(' | ')} |`)
  }
  console.log(lines.join('\n'))
}

await main()
