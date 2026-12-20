import { expect, type Page } from '@playwright/test'

/**
 * Part 9B (P9B.11 F): waits until the app has finished loading what the page needs: the start-up screen, the
 * page's code (the route's Suspense fallback) and the content it shows (WithContent's placeholder) are all marked
 * `data-loading`. A cold CI runner can take longer than an assertion's default 5 s for these; once they are gone,
 * the page's own assertions keep the default timeout, so a page that renders wrongly still fails quickly.
 */
export async function appReady(page: Page, timeout = 30_000): Promise<void> {
  await expect(page.locator('[data-loading]')).toHaveCount(0, { timeout })
}

/** Opens a route and waits for the app to be ready and the page's heading to show. */
export async function openRoute(page: Page, hash: string): Promise<void> {
  await page.goto(`./#${hash}`)
  await appReady(page)
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
}
