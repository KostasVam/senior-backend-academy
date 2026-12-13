import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { fileURLToPath } from 'node:url'

/**
 * Automated WCAG 2.2 A and AA checks (axe-core) on the Academy pages, in both themes, with
 * learner data loaded so that summaries, charts and states with content are checked too.
 *
 * Automated checks find only part of the accessibility problems a page can have; keyboard use,
 * reading order and screen reader output still need a manual pass (docs/ACCESSIBILITY.md).
 */
const FIXTURE = fileURLToPath(new URL('../fixtures/exports/v5.json', import.meta.url))

const ROUTES = [
  '/',
  '/today',
  '/foundations',
  '/concepts',
  '/concepts/java-hashmap',
  '/concepts/mvcc?view=mechanism',
  '/concepts/hash-table?view=interview',
  '/concepts/mvcc?view=connections',
  '/search?q=isr',
  '/compare/tcp-vs-udp',
  '/paths/bits-to-ledger',
  '/paths/dns-to-resilient-call',
  '/incidents',
  '/incidents/incident-retry-storm-cascade',
  '/incidents/incident-hikari-pool-exhaustion',
  '/visualizers',
  '/visualizers/kafka-consumer-groups',
  '/visualizers/kafka-delivery-semantics',
  '/visualizers/transactions-isolation',
  '/visualizers/locks-deadlocks',
  '/visualizers/java-thread-interleaving',
  '/visualizers/transactional-outbox',
  '/visualizers/binary-floating-point',
  '/visualizers/hash-tables',
  '/visualizers/search-trees',
  '/visualizers/graph-traversal',
  '/visualizers/process-memory',
  '/visualizers/request-lifecycle',
  '/lab',
  '/lab/design-bank-transfer',
  '/lab/design-bank-transfer?stage=assumptions',
  '/lab/design-bank-transfer?stage=functional',
  '/lab/design-bank-transfer?stage=capacity',
  '/lab/design-bank-transfer?stage=architecture',
  '/lab/design-bank-transfer?stage=workflows',
  '/lab/design-bank-transfer?stage=decisions',
  '/lab/design-bank-transfer?stage=injections',
  '/lab/design-bank-transfer?stage=results',
  '/lessons',
  '/lessons/hash-tables-and-hashmap?segment=how-it-works',
  '/lessons/hash-tables-and-hashmap?segment=bucket-picture',
  '/session/ses-1/report',
  '/analytics',
  '/bookmarks',
  '/question/collections-map-001',
  '/settings',
  // Part 5.1: the new concepts, their lessons and journeys, and pages not covered before.
  '/concepts/circuit-breakers',
  '/concepts/hot-partitions',
  '/lessons/resilience-circuit-breakers-and-cascading-failure?segment=breaker-states-diagram',
  '/lessons/concurrency-synchronization-and-thread-pools?segment=pool-submission-table',
  '/lessons/distributed-hot-partitions?segment=partition-load-picture',
  '/paths/process-to-saturated-pool',
  '/question/distsys-resilience-014',
  '/interviews',
  '/code',
  // Part 6: engineering projects (the fixture holds an LRU cache workspace).
  '/projects',
  '/projects/lru-cache',
  '/projects/lru-cache?view=setup',
  '/projects/lru-cache?stage=concurrency',
  '/projects/lru-cache?view=acceptance',
  '/projects/lru-cache?view=records',
  '/projects/lru-cache?view=review',
  '/projects/lru-cache?view=assessment',
  '/projects/rest-api',
  '/projects/rest-api?stage=update-and-retire',
  '/projects/rest-api?view=setup',
  '/projects/rate-limiter',
  '/projects/rate-limiter?stage=failure',
  '/projects/rate-limiter?view=acceptance',
  '/projects/event-pipeline',
  '/projects/event-pipeline?stage=failures',
  '/projects/ferry-reservation',
  '/projects/ferry-reservation?stage=concurrency',
  '/projects/satellite-telemetry',
  '/projects/satellite-telemetry?stage=load',
  '/specializations',
  '/specializations/space-telemetry',
  '/specializations/staff-engineering',
  // Part 8: the AI coach export.
  '/coach',
  // Part 8.3: the study-plan import page (no plan adopted in the fixture).
  '/study-plan',
]

async function loadFixture(page: Page) {
  await page.goto('./#/settings')
  await page.getByLabel('Choose a progress file').setInputFiles(FIXTURE)
  await page.getByRole('button', { name: 'Replace' }).click()
  await expect(page.getByRole('button', { name: 'Replace' })).toBeHidden()
}

for (const theme of ['light', 'dark'] as const) {
  test(`Accessibility: no WCAG A or AA violations on the Academy pages (${theme} theme)`, async ({ page }) => {
    test.setTimeout(180_000)
    await page.addInitScript((t) => localStorage.setItem('sba-theme', t), theme)
    // Colours are measured once settled: a button reused across routes otherwise animates its
    // colour for 150 ms, and axe can sample it halfway. The app honours reduced motion.
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await loadFixture(page)
    const found: string[] = []
    for (const route of ROUTES) {
      await page.goto(`./#${route}`)
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
      const result = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
      for (const v of result.violations)
        found.push(`${route}: ${v.id} (${v.impact}) ${v.help} at ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
    }
    expect(found).toEqual([])
  })
}

// Part 8.2: the guided menu, its Home, hubs and getting-started guide (the fixture has no plan).
const GUIDED_ROUTES = [
  '/',
  '/learn',
  '/practise',
  '/assess',
  '/progress',
  '/get-started',
  '/dashboard',
  '/search?group=intent&practical=1',
]

for (const theme of ['light', 'dark'] as const) {
  test(`Accessibility: no WCAG A or AA violations with the guided menu (${theme} theme)`, async ({ page }) => {
    test.setTimeout(120_000)
    await page.addInitScript((t) => {
      localStorage.setItem('sba-theme', t)
      localStorage.setItem('sba-nav-mode', 'guided')
    }, theme)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await loadFixture(page)
    const found: string[] = []
    for (const route of GUIDED_ROUTES) {
      await page.goto(`./#${route}`)
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
      await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Practise' })).toBeVisible()
      const result = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
      for (const v of result.violations)
        found.push(`${route}: ${v.id} (${v.impact}) ${v.help} at ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
    }
    expect(found).toEqual([])
  })
}

// Part 8.2 (P8.2.4): the focus layout of a lesson, with the menu hidden and a slim bar instead.
for (const theme of ['light', 'dark'] as const) {
  test(`Accessibility: no WCAG A or AA violations in the focus layout (${theme} theme)`, async ({ page }) => {
    test.setTimeout(60_000)
    await page.addInitScript((t) => {
      localStorage.setItem('sba-theme', t)
      localStorage.setItem('sba-focus', 'on')
    }, theme)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await loadFixture(page)
    await page.goto('./#/lessons/hash-tables-and-hashmap?from=today')
    await expect(page.getByRole('button', { name: 'Show menu' })).toBeVisible()
    await expect(page.getByRole('group', { name: 'Study controls' })).toBeVisible()
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
    expect(result.violations.map((v) => `${v.id} (${v.impact}) ${v.help}`)).toEqual([])
  })
}
