/**
 * Part 5 verification against the production build: no requests to other origins from the
 * labs, offline use after one visit, reflow at 320 CSS pixels (400% zoom of a 1280-pixel
 * window), and visualizer controls by keyboard under forced colours and reduced motion.
 *
 * These are automated browser checks. They do not replace a person using a screen reader or a
 * real high-contrast theme; docs/PART5_REPORT.md says what was and was not checked by hand.
 */
import { expect, test, type Page } from '@playwright/test'

async function open(page: Page, hash: string) {
  await page.goto(`./#${hash}`)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
}

const LAB_PAGES = [
  // Part 6: projects and their views, and specializations, are same-origin only too.
  '/projects/rest-api?view=setup',
  '/projects/satellite-telemetry?view=review',
  '/projects/event-pipeline?view=assessment',
  '/specializations/java-backend',
  '/visualizers',
  '/visualizers/request-lifecycle',
  '/visualizers/transactions-isolation',
  '/visualizers/kafka-consumer-groups',
  '/incidents',
  '/incidents/incident-retry-storm-cascade',
  '/lab',
  '/lab/design-bank-transfer',
  '/paths/dns-to-resilient-call',
  '/concepts/deadlock',
]

test('the labs, visualizers and paths make no requests to other origins', async ({ page, baseURL }) => {
  const appOrigin = new URL(baseURL!).origin
  const external: string[] = []
  page.on('request', (r) => {
    const url = new URL(r.url())
    if (url.protocol.startsWith('http') && url.origin !== appOrigin) external.push(r.url())
  })
  for (const hash of LAB_PAGES) await open(page, hash)
  // Run a simulation step and start an investigation, which load further chunks.
  await open(page, '/visualizers/locks-deadlocks')
  await page.getByRole('button', { name: 'Step forward' }).click()
  await open(page, '/incidents/incident-postgres-deadlocks')
  await page.getByRole('button', { name: 'Start the investigation' }).click()
  await page.waitForTimeout(500)
  expect(external).toEqual([])
})

test('start-up loads metadata, not item bodies, before the dashboard is shown', async ({ page }) => {
  // Part 5.1: the dashboard needs about 1.9 MiB of uncompressed JavaScript instead of 9.7 MiB.
  // The budget leaves room for growth and fails if the full content is loaded at start-up again.
  await open(page, '/')
  const before = await page.evaluate<{ count: number; decoded: number }>(`(() => {
    const ready = performance.getEntriesByName('sba:dashboard-ready', 'mark')[0].startTime;
    const js = performance.getEntriesByType('resource').filter((r) => r.startTime < ready && /\\.m?js(\\?|$)/.test(r.name));
    return { count: js.length, decoded: js.reduce((s, r) => s + r.decodedBodySize, 0) };
  })()`)
  expect(before.decoded).toBeLessThan(3 * 1024 * 1024)
  expect(before.count).toBeLessThan(150)
  // The bodies follow in the background, and a question opens from them.
  await open(page, '/question/kafka-delivery-001')
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('Dashboard')
})

test('after one visit the labs open offline, from the service worker cache', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ serviceWorkers: 'allow', baseURL: baseURL! })
  const page = await context.newPage()
  await open(page, '/')
  // Page code runs in the browser; the strings keep the DOM types out of the Node test config.
  await page.evaluate('navigator.serviceWorker.ready.then(() => true)')
  // The worker takes control on the next load; caching runs during install.
  await page.reload()
  await expect.poll(() => page.evaluate('navigator.serviceWorker.controller !== null')).toBe(true)
  await context.setOffline(true)
  for (const hash of ['/visualizers/hash-tables', '/incidents/incident-jvm-memory-leak', '/paths/bits-to-ledger', '/question/kafka-delivery-001', '/projects/ferry-reservation?stage=reserve', '/specializations/maritime-software']) {
    await page.goto(`./#${hash}`)
    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  }
  await page.goto('./#/visualizers/hash-tables')
  await expect(page.getByRole('button', { name: 'Step forward' })).toBeVisible()
  await context.close()
})

test.describe('at 320 CSS pixels wide (400% zoom)', () => {
  test.use({ viewport: { width: 320, height: 720 } })
  const VISUALIZERS = [
    'binary-floating-point',
    'consistent-hashing',
    'graph-traversal',
    'hash-tables',
    'java-thread-interleaving',
    'kafka-consumer-groups',
    'kafka-delivery-semantics',
    'locks-deadlocks',
    'process-memory',
    'request-lifecycle',
    'search-trees',
    'thread-pool-saturation',
    'transactional-outbox',
    'transactions-isolation',
  ]
  for (const hash of [
    '/',
    ...VISUALIZERS.map((v) => `/visualizers/${v}`),
    '/incidents',
    '/incidents/incident-retry-storm-cascade',
    '/lab',
    '/lab/design-bank-transfer',
    '/paths/dns-to-resilient-call',
    '/compare/tcp-vs-udp',
    '/concepts/deadlock',
    '/lessons/hash-tables-and-hashmap',
    '/projects',
    '/projects/lru-cache?stage=concurrency',
    '/projects/lru-cache?view=acceptance',
    '/projects/rest-api?stage=persistence',
    '/projects/rate-limiter?stage=concurrency',
    '/projects/event-pipeline?stage=relay',
    '/projects/ferry-reservation?stage=model',
    '/projects/satellite-telemetry?stage=failures',
    '/projects/rate-limiter?view=review',
    '/projects/lru-cache?view=assessment',
    '/specializations',
    '/specializations/production-engineering',
    '/plan',
  ]) {
    test(`${hash} reflows without horizontal page scrolling`, async ({ page }) => {
      await open(page, hash)
      const overflow = await page.evaluate<number>('document.documentElement.scrollWidth - window.innerWidth')
      expect(overflow).toBeLessThanOrEqual(1)
    })
  }
})

test('every page is titled after its main heading', async ({ page }) => {
  // Part 5.1: the document title used to be the same on every page (WCAG 2.4.2).
  for (const hash of ['/', '/today', '/concepts/circuit-breakers', '/question/distsys-resilience-014', '/paths/dns-to-resilient-call']) {
    await open(page, hash)
    const heading = (await page.getByRole('heading', { level: 1 }).first().textContent())!.trim()
    await expect(page).toHaveTitle(`${heading} · Senior Backend Academy`)
  }
})

/** Presses Tab until the focused element's label or text matches, as a keyboard user would. */
async function tabTo(page: Page, name: RegExp) {
  const seen: string[] = []
  for (let i = 0; i < 80; i++) {
    await page.keyboard.press('Tab')
    const focused = await page.evaluate<string>(`(() => {
      const el = document.activeElement;
      if (!el) return '';
      return (el.getAttribute('aria-label') || el.closest('label')?.textContent || el.textContent || '').replace(/\\s+/g, ' ').trim();
    })()`)
    if (name.test(focused)) return focused
    seen.push(focused.slice(0, 40))
  }
  throw new Error(`Tab never reached ${name}; focus went through: ${[...new Set(seen)].join(' | ')}`)
}

test('a question is answered from start to feedback with the keyboard alone', async ({ page }) => {
  await open(page, '/question/distsys-resilience-014')
  await tabTo(page, /^Answer this question$/)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('radiogroup', { name: 'Select one answer' })).toBeVisible()
  // Into the options, then the arrow keys choose one, as in any radio group.
  // An option's label starts with its letter. The configuration table above can take focus too
  // (a scrollable region, when it overflows) and mentions the same settings, so match the label.
  await tabTo(page, /^[A-D](Set|Lower|Shorten) /)
  // Each key waits for the choice to show, as a person would before pressing the next one.
  const chosen = page.getByRole('radiogroup', { name: 'Select one answer' }).getByRole('radio', { checked: true })
  await page.keyboard.press('ArrowDown')
  await expect(chosen).toHaveCount(1)
  await page.keyboard.press('ArrowUp')
  await expect(chosen).toHaveCount(1)
  await tabTo(page, /sure|uncertain|guess/i)
  await page.keyboard.press('Space')
  await expect(page.getByRole('group', { name: 'How sure are you?' }).getByRole('radio', { checked: true })).toHaveCount(1)
  await tabTo(page, /^Check answer$/)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: /Finish session|Next question/ })).toBeVisible()
})

test('visualizer controls work by keyboard under forced colours and reduced motion', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' })
  await open(page, '/visualizers/locks-deadlocks')
  const next = page.getByRole('button', { name: 'Step forward' })
  await expect(next).toBeVisible()
  const status = page.getByText(/^Step \d+ of \d+$/)
  const before = await status.textContent()
  await next.focus()
  await page.keyboard.press('Enter')
  await expect(status).not.toHaveText(before!)
  // Nothing moves on its own: playback starts only when asked for.
  const after = await status.textContent()
  await page.waitForTimeout(1500)
  await expect(status).toHaveText(after!)
})
