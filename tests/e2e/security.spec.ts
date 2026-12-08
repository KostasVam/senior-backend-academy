/**
 * Part 5.1 (P5.1.6): security regression checks against the production build.
 *
 * - The page carries the Content Security Policy, and the browser enforces it: an injected
 *   inline script does not run, and a request to another origin is refused.
 * - No page in the navigation, and no page of the newest content, requests another origin.
 * - Nothing the app stores leaves the browser: every request goes to this site.
 *
 * Learner code in the Code Lab is checked separately in smoke.spec.ts. GitHub Pages cannot send
 * headers, so frame-ancestors and reporting are out of reach (SECURITY.md).
 */
import { expect, test, type Page } from '@playwright/test'

async function open(page: Page, hash: string) {
  await page.goto(`./#${hash}`)
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
}

const NAVIGATION = [
  '/',
  '/plan',
  '/foundations',
  '/concepts',
  '/lessons',
  '/modules',
  '/roadmap',
  '/flashcards',
  '/code',
  '/lab',
  '/incidents',
  '/visualizers',
  '/drills',
  '/diagnostic',
  '/interviews',
  '/exam',
  '/trainer',
  '/stories',
  '/analytics',
  '/bookmarks',
  '/settings',
  '/track',
  '/coverage',
  '/analytics/scoring',
  '/search',
  // Content added in Part 5.1.
  '/concepts/circuit-breakers',
  '/lessons/resilience-circuit-breakers-and-cascading-failure',
  '/question/distsys-resilience-014',
]

test('the production page carries a strict Content Security Policy', async ({ page }) => {
  await open(page, '/')
  const policy = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content')
  const directives = new Map(
    policy!.split(';').map((d) => {
      const [name, ...values] = d.trim().split(/\s+/)
      return [name!, values] as const
    }),
  )
  expect(directives.get('default-src')).toEqual(["'self'"])
  expect(directives.get('script-src')).toEqual(["'self'", "'wasm-unsafe-eval'"])
  expect(directives.get('connect-src')).toEqual(["'self'"])
  expect(directives.get('object-src')).toEqual(["'none'"])
  expect(directives.get('base-uri')).toEqual(["'self'"])
  expect(directives.get('form-action')).toEqual(["'none'"])
  expect(policy).not.toMatch(/'unsafe-eval'|\*|https?:/)
})

test('the browser enforces it: no inline script, no request to another origin', async ({ page }) => {
  await open(page, '/')
  const violations: string[] = []
  await page.exposeFunction('reportViolation', (d: string) => violations.push(d))
  await page.evaluate(
    `document.addEventListener('securitypolicyviolation', (e) => reportViolation(e.violatedDirective))`,
  )
  const outcome = await page.evaluate<{ inline: boolean; fetch: string }>(`(async () => {
    const s = document.createElement('script');
    s.textContent = 'window.__injected = true';
    document.body.appendChild(s);
    let fetchOutcome = 'allowed';
    try { await fetch('https://example.com/collect', { method: 'POST', body: 'x' }); } catch { fetchOutcome = 'refused'; }
    return { inline: window.__injected === true, fetch: fetchOutcome };
  })()`)
  expect(outcome).toEqual({ inline: false, fetch: 'refused' })
  await expect.poll(() => violations.sort()).toEqual(expect.arrayContaining(['connect-src', 'script-src-elem']))
})

test('no page in the navigation requests another origin', async ({ page, baseURL }) => {
  test.setTimeout(120_000)
  const appOrigin = new URL(baseURL!).origin
  const external: string[] = []
  page.on('request', (r) => {
    const url = new URL(r.url())
    if (url.protocol.startsWith('http') && url.origin !== appOrigin) external.push(r.url())
  })
  for (const hash of NAVIGATION) await open(page, hash)
  expect(external).toEqual([])
})

test('links to other sites open only when followed, in a new tab, without a referrer', async ({ page, baseURL }) => {
  const appOrigin = new URL(baseURL!).origin
  let checked = 0
  for (const hash of [
    '/settings',
    '/concepts/circuit-breakers',
    '/visualizers/kafka-consumer-groups',
    '/lessons/resilience-circuit-breakers-and-cascading-failure',
  ]) {
    await open(page, hash)
    const links = await page.evaluate<{ href: string; target: string | null; rel: string | null }[]>(`(() =>
      [...document.querySelectorAll('a[href]')].map((a) => ({ href: a.href, target: a.getAttribute('target'), rel: a.getAttribute('rel') }))
    )()`)
    const external = links.filter((l) => l.href.startsWith('http') && new URL(l.href).origin !== appOrigin)
    for (const l of external) {
      expect(l.target, l.href).toBe('_blank')
      expect(l.rel ?? '', l.href).toContain('noreferrer')
    }
    checked += external.length
  }
  expect(checked).toBeGreaterThan(3)
})
