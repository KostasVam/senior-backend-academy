/**
 * Part 9B (P9B.10): two tabs of the same profile, with no cloud configured. A change stored in one
 * tab (an import, which replaces the data) makes the other read what is stored again instead of
 * keeping what it had; answers given in both tabs are all kept.
 */
import { expect, test, type Page } from '@playwright/test'
import { fileURLToPath } from 'node:url'

const FIXTURE = fileURLToPath(new URL('../fixtures/exports/v5.json', import.meta.url))

/** The number of stored attempts, read from IndexedDB. A string: the e2e project has no DOM types. */
function storedAttempts(page: Page): Promise<number> {
  return page.evaluate(`new Promise((resolve) => {
    const open = indexedDB.open('senior-backend-academy')
    open.onsuccess = () => {
      const count = open.result.transaction('attempts').objectStore('attempts').count()
      count.onsuccess = () => resolve(count.result)
    }
  })`)
}

/** A single-choice question and one of its options (content, not learner data). */
const QUESTION = 'collections-map-007'

/** The stored settings record. */
function storedSettings(page: Page): Promise<Record<string, unknown>> {
  return page.evaluate(`new Promise((resolve) => {
    const open = indexedDB.open('senior-backend-academy')
    open.onsuccess = () => {
      const get = open.result.transaction('kv').objectStore('kv').get('settings')
      get.onsuccess = () => resolve(get.result ?? {})
    }
  })`)
}
const OPTION = /An array of exactly 1,000 buckets/

async function answer(page: Page) {
  await page.goto(`./#/question/${QUESTION}`)
  await page.getByRole('button', { name: 'Answer this question' }).click()
  await expect(page).toHaveURL(/#\/session\//)
  await page.getByRole('radio', { name: OPTION }).check()
  await page
    .locator('label')
    .filter({ has: page.getByRole('radio', { name: /^Sure/ }) })
    .click()
  await page.getByRole('button', { name: 'Check answer' }).click()
  await expect(page.getByRole('button', { name: 'Check answer' })).toBeHidden()
}

test('an import in one tab shows in the other tab, which does not write its old state back', async ({ context }) => {
  const a = await context.newPage()
  const b = await context.newPage()
  await b.goto('./#/settings')
  await expect(b.getByText('0 attempts recorded.')).toBeVisible()
  await a.goto('./#/settings')
  await a.getByLabel('Choose a progress file').setInputFiles(FIXTURE)
  await a.getByRole('button', { name: 'Replace' }).click()
  await expect(a.getByRole('button', { name: 'Replace' })).toBeHidden()
  await expect(a.getByText('4 attempts recorded.')).toBeVisible()
  // The other tab reads what is stored (a hidden tab does so when it is shown again).
  await b.bringToFront()
  await expect(b.getByText('4 attempts recorded.')).toBeVisible({ timeout: 15_000 })
  // A settings change in the other tab now starts from the imported data, not from its old view.
  await b.reload()
  await expect(b.getByText('4 attempts recorded.')).toBeVisible()
  expect(await storedAttempts(b)).toBe(4)
})

test('answers given in two tabs are all kept', async ({ context }) => {
  const a = await context.newPage()
  const b = await context.newPage()
  await answer(a)
  await answer(b)
  await expect.poll(() => storedAttempts(a), { timeout: 15_000 }).toBe(2)
})

test('a settings change in the other tab after an import keeps the imported settings', async ({ context }) => {
  const a = await context.newPage()
  const b = await context.newPage()
  await b.goto('./#/settings')
  await expect(b.getByText('0 attempts recorded.')).toBeVisible()
  await a.goto('./#/settings')
  await a.getByLabel('Choose a progress file').setInputFiles(FIXTURE)
  await a.getByRole('button', { name: 'Replace' }).click()
  await expect(a.getByText('4 attempts recorded.')).toBeVisible()
  // The imported file sets an interview date; the other tab had none. It changes the theme at once.
  await b.bringToFront()
  await b.getByRole('radio', { name: 'Light' }).click()
  await expect.poll(async () => (await storedSettings(b)).theme, { timeout: 15_000 }).toBe('light')
  expect((await storedSettings(b)).interviewDate).toBe('2026-04-15')
})

