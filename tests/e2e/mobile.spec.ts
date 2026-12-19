/**
 * Part 9A (P9A.9): the pages that state learning evidence, on a phone-sized viewport. Each loads
 * without console errors, shows its main heading, and has no horizontal overflow, so the evidence
 * statements stay readable without sideways scrolling.
 */
import { expect, test } from '@playwright/test'

const PAGES = [
  '/',
  '/concepts/java-hashmap',
  '/paths',
  '/specializations',
  '/analytics/scoring',
  '/lab/design-url-shortener?stage=capacity',
]

for (const hash of PAGES) {
  test(`mobile: ${hash} loads and fits the screen`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    await page.goto(`./#${hash}`)
    // The Studio loads its scenario content on demand, which takes longer on a throttled profile.
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 20_000 })
    const overflow = await page.evaluate<number>('document.documentElement.scrollWidth - document.documentElement.clientWidth')
    expect(overflow).toBeLessThanOrEqual(1)
    expect(errors).toEqual([])
  })
}
