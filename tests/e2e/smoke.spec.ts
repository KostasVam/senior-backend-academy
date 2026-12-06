import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

async function open(page: Page, hash: string) {
  await page.goto(`./#${hash}`)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
}

test('the dashboard loads with no console errors', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await open(page, '/')
  await expect(page.getByRole('navigation').first()).toBeVisible()
  expect(errors).toEqual([])
})

test('System Design Lab: place and connect components on the canvas, then submit', async ({ page }) => {
  await open(page, '/lab/design-url-shortener')
  await page.getByRole('button', { name: /Architecture diagram/ }).click()

  const kind = page.getByRole('combobox', { name: 'Component to add' })
  await kind.selectOption('client')
  await page.getByRole('button', { name: 'Add component' }).first().click()
  await kind.selectOption('service')
  await page.getByRole('button', { name: 'Add component' }).first().click()

  const nodes = page.locator('.react-flow__node')
  await expect(nodes).toHaveCount(2)

  // Drag from a handle of the first node to the second node to connect them.
  const handle = nodes.nth(0).locator('.react-flow__handle-right')
  const target = nodes.nth(1).locator('.react-flow__handle-left')
  const from = (await handle.boundingBox())!
  const to = (await target.boundingBox())!
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 })
  await page.mouse.up()
  await expect(page.locator('.react-flow__edge')).toHaveCount(1)

  // The work survives a reload (autosave to IndexedDB).
  await page.waitForTimeout(500)
  await page.reload()
  await page.getByRole('button', { name: /Architecture diagram/ }).click()
  await expect(page.locator('.react-flow__node')).toHaveCount(2)
  await expect(page.locator('.react-flow__edge')).toHaveCount(1)

  await page.getByRole('button', { name: 'Lock baseline design' }).last().click()
  await page.getByRole('button', { name: 'Reveal the reference' }).last().click()
  await page.getByRole('button', { name: 'Save this result' }).click()
  await expect(page.getByText(/^Saved .* at \d+%\.$/)).toBeVisible()
})

test('Incident Simulator: investigate, diagnose and read the debrief', async ({ page }) => {
  await open(page, '/incidents/incident-redis-cache-stampede')
  await page.getByRole('button', { name: 'Start the investigation' }).click()

  const steps = page.getByRole('button', { name: /, \d+ minutes$/ })
  await steps.first().click()
  await steps.nth(1).click()
  await page.getByPlaceholder(/What do you think is happening/).fill('Many requests rebuild the same expired cache entry at once.')
  await page.getByRole('button', { name: 'Commit and see the candidate causes' }).click()

  await page.getByRole('radio').first().check()
  await page.getByRole('checkbox').first().check()
  const fixes = page.getByRole('checkbox')
  await fixes.last().check()
  await page.getByRole('button', { name: 'Submit and see the debrief' }).click()
  await expect(page.getByRole('heading', { name: 'Debrief' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'What happened' })).toBeVisible()
})

test('Settings: export progress and import it again', async ({ page }) => {
  // Create some progress first: bookmark a question.
  await open(page, '/question/concurrency-jmm-001')
  await page.getByRole('button', { name: /bookmark/i }).first().click()

  await open(page, '/settings')
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export progress' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/\.json$/)
  const file = JSON.parse(await readFile((await download.path())!, 'utf8')) as { format: string; data: { itemState: { itemId: string; bookmarked: boolean }[] } }
  expect(file.format).toBe('sba-progress')
  expect(file.data.itemState.some((s) => s.itemId === 'concurrency-jmm-001' && s.bookmarked)).toBe(true)

  await page.getByLabel('Choose a progress file').setInputFiles((await download.path())!)
  await expect(page.getByRole('button', { name: 'Merge' })).toBeVisible()
  await page.getByRole('button', { name: 'Merge' }).click()
  await open(page, '/bookmarks')
  await expect(page.getByText('Lazy initialisation with double-checked locking')).toBeVisible()
})
