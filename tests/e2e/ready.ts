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

/** The route the shell has rendered (`<main data-route>`), or null before the shell is on screen. */
const shownRoute = (page: Page) =>
  page.evaluate(`document.querySelector('main#main')?.getAttribute('data-route') ?? null`) as Promise<string | null>

/**
 * Opens a route and waits for the app to be ready and the page's heading to show.
 *
 * A hash change in an open page returns at once, and the router renders the new page in a
 * transition that keeps the old one on screen until it is ready. So "nothing is loading" alone
 * could be the old page: first wait until the shell shows the route asked for (or, after a
 * redirect, another route than before). Part 9B review.
 *
 * `anyHeading`: the page may have more than one level 1 heading (the accessibility sweep only);
 * otherwise exactly one is expected, as before.
 */
export async function openRoute(page: Page, hash: string, options: { anyHeading?: boolean } = {}): Promise<void> {
  const want = hash.split('?')[0]
  const before = await shownRoute(page).catch(() => null)
  await page.goto(`./#${hash}`)
  await expect
    .poll(async () => {
      const now = await shownRoute(page)
      return now === want || (now !== null && now !== before)
    }, { timeout: 30_000 })
    .toBe(true)
  await appReady(page)
  const heading = page.getByRole('heading', { level: 1 })
  await expect(options.anyHeading ? heading.first() : heading).toBeVisible()
}
