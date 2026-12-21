/**
 * Part 9B (P9B.4): item pages load only the files of the items they show. A deep link works on
 * a fresh load, a session survives a reload, and a file that cannot be loaded is reported with
 * a way out instead of a blank page.
 */
import { expect, test, type Page } from '@playwright/test'

const QUESTION = 'concurrency-jmm-001'

/** Ready: the shell is up and no part of the page is still loading content. */
async function ready(page: Page) {
  await expect(page.locator('[data-loading]')).toHaveCount(0, { timeout: 20_000 })
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
}

/** JavaScript files requested by the page, by URL. */
function scripts(page: Page): Set<string> {
  const urls = new Set<string>()
  page.on('request', (r) => {
    if (r.resourceType() === 'script' || r.url().endsWith('.js')) urls.add(r.url())
  })
  return urls
}

test('a question opened by a deep link loads its own file, not the whole curriculum', async ({ page }) => {
  const loaded = scripts(page)
  await page.goto(`./#/question/${QUESTION}`)
  await ready(page)
  await expect(page.getByRole('button', { name: 'Answer this question' })).toBeVisible()
  // Wait for idle work (the service worker is not involved in counting page requests).
  await page.waitForTimeout(1500)
  const count = loaded.size
  // Before Part 9B a cold question page requested about 251 scripts, every content file among them.
  expect(count).toBeLessThan(120)
})

test('a session survives a reload of the page', async ({ page }) => {
  await page.goto(`./#/question/${QUESTION}`)
  await page.getByRole('button', { name: 'Answer this question' }).click()
  await expect(page).toHaveURL(/#\/session\//)
  await ready(page)
  const url = page.url()
  // At once: before Part 9B a session reloaded within 300 ms of being started was lost.
  await page.reload()
  await expect(page).toHaveURL(url)
  await ready(page)
  await expect(page.getByRole('button', { name: 'Check answer' })).toBeVisible()
})

test('a content file that cannot be loaded is reported, with a retry and a reload', async ({ page }) => {
  // The map of which file holds which item is fetched only by item pages; make it fail twice
  // (the loader retries once), then let the retry from the page succeed.
  let failures = 0
  await page.route(/content-bodies-[\w-]+\.js$/, (route) => {
    if (failures < 2) {
      failures++
      return route.fulfill({ status: 404, body: '' })
    }
    return route.continue()
  })
  await page.goto(`./#/lab/design-url-shortener`)
  const alert = page.getByText('This content could not be loaded')
  const done = page.getByRole('heading', { level: 1 })
  await expect(alert.or(done)).toBeVisible({ timeout: 20_000 })
  if (await alert.isVisible()) {
    await expect(page.getByRole('button', { name: 'Reload the page' })).toBeVisible()
    await page.getByRole('button', { name: 'Try again' }).click()
    await ready(page)
  }
  expect(failures).toBe(2)
})

// Part 9B.1: the concept page loads its own lessons, primers and items, not the whole curriculum.
const CONCEPT = 'hash-table'

test('a concept page opened by a deep link loads its own files, not the whole curriculum', async ({ page }) => {
  const loaded = scripts(page)
  await page.goto(`./#/concepts/${CONCEPT}`)
  await ready(page)
  await expect(page.getByRole('button', { name: 'Test out' }).first()).toBeVisible()
  await page.waitForTimeout(1500)
  // v3.10.0 requested every content file for a concept page: 251 scripts in all, against 122 to
  // 130 now (the start-up files, the concept's own files and what the dashboard prefetches).
  expect(loaded.size).toBeLessThan(160)
})

test.describe('without the service worker', () => {
  // With it, a retry is answered from the files it stored meanwhile, which page.route cannot fail.
  test.use({ serviceWorkers: 'block' })

  test('a concept page whose files cannot be loaded says so, retries a bounded number of times, and never reloads by itself', async ({ page }) => {
    let bodyMapRequests = 0
    await page.route(/content-bodies-[\w-]+\.js$/, (route) => {
      bodyMapRequests++
      return route.fulfill({ status: 404, body: '' })
    })
    let navigations = 0
    page.on('framenavigated', (f) => {
      if (f === page.mainFrame()) navigations++
    })
    await page.goto(`./#/concepts/${CONCEPT}`)
    const failed = page.getByText('This content could not be loaded')
    await expect(failed).toBeVisible({ timeout: 20_000 })
    await page.waitForTimeout(2000)
    // One load and its one retry; nothing more until the learner asks.
    expect(bodyMapRequests).toBe(2)
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(failed).toBeVisible({ timeout: 20_000 })
    await page.waitForTimeout(2000)
    // A retry the learner asks for tries again at most twice (the browser may answer from its own record of the failure).
    expect(bodyMapRequests).toBeLessThanOrEqual(4)
    const navigationsBefore = navigations
    // Never a reload by itself.
    await page.waitForTimeout(2000)
    expect(navigations).toBe(navigationsBefore)
    // Once the files can be fetched again, reloading opens the page; nothing was cleared.
    await page.unroute(/content-bodies-[\w-]+\.js$/)
    await page.getByRole('button', { name: 'Reload the page' }).click()
    await ready(page)
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Hash tables')
  })
})
