/**
 * Part 8.3: a study plan from paste to Today, on a desktop and a 390-pixel phone, with accessibility
 * checks on the preview and the adopted plan, and the page's code loaded only when it is opened.
 */
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

/** The tested example (tests/unit/studyPlan.test.ts keeps this copy equal to src/domain/studyPlan/examples.ts). */
const SEVEN_DAY_EXAMPLE = JSON.parse(
  readFileSync(new URL('../fixtures/studyPlan/seven-day.json', import.meta.url), 'utf8'),
) as { metadata: object; time: object; intent: { title: string } }

/** Tomorrow by the Academy's study day (which starts at 04:00 local time). */
function tomorrow(): string {
  const d = new Date(Date.now() - 4 * 3_600_000)
  d.setDate(d.getDate() + 1)
  const pad = (v: number) => String(v).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const proposal = () => ({
  ...SEVEN_DAY_EXAMPLE,
  metadata: { ...SEVEN_DAY_EXAMPLE.metadata, createdAt: new Date().toISOString() },
  time: { ...SEVEN_DAY_EXAMPLE.time, startDate: tomorrow() },
})

async function axe(page: Page): Promise<string[]> {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  return result.violations.map((v) => `${v.id}: ${v.help} at ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
}

async function noSideScroll(page: Page) {
  const overflow = await page.evaluate<number>('document.documentElement.scrollWidth - window.innerWidth')
  expect(overflow).toBeLessThanOrEqual(1)
}

for (const [name, viewport] of [
  ['desktop', { width: 1280, height: 900 }],
  ['390 px phone', { width: 390, height: 844 }],
] as const) {
  test(`Study plan: paste, check, adjust, adopt and see it in Today (${name})`, async ({ page }) => {
    test.setTimeout(120_000)
    await page.setViewportSize(viewport)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const chunks: string[] = []
    page.on('request', (r) => {
      if (/StudyPlanPage/.test(r.url())) chunks.push(r.url())
    })

    await page.goto('./#/plan')
    await page.getByRole('button', { name: 'Use these settings' }).click()
    // The set-up view has the same heading; wait for the plan itself.
    await expect(page.getByRole('button', { name: 'Plan settings' })).toBeVisible()
    expect(chunks, 'the study-plan page is not loaded with Today').toEqual([])

    await page.getByRole('link', { name: 'Study plan' }).click()
    // The page's code is loaded now, on first use; under a parallel test run that took over 5 s once.
    await expect(page.getByRole('heading', { name: 'Study plan', level: 1 })).toBeVisible({ timeout: 15_000 })
    await page.getByRole('textbox', { name: 'Proposal (JSON)' }).fill(JSON.stringify(proposal()))
    await page.getByRole('button', { name: 'Check proposal' }).click()
    await expect(page.getByRole('heading', { name: SEVEN_DAY_EXAMPLE.intent.title })).toBeVisible()
    await expect(page.getByRole('heading', { name: /Effect on Today/ })).toBeVisible()
    expect(await axe(page)).toEqual([])
    await noSideScroll(page)

    await page.getByRole('button', { name: 'Adopt this plan' }).click()
    await expect(page.getByText(/^Plan adopted\./)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Pause plan' })).toBeVisible()
    expect(await axe(page)).toEqual([])
    await noSideScroll(page)

    await page.getByRole('link', { name: 'Open Today' }).click()
    await expect(page.getByRole('heading', { name: 'Today', level: 1 })).toBeVisible()
    await expect(page.getByText(/Your study plan “.+” starts on \d{4}-\d{2}-\d{2}/)).toBeVisible()

    // The adopted plan survives a reload: it is stored with the other settings.
    await page.reload()
    await page.goto('./#/study-plan')
    await expect(page.getByRole('heading', { name: SEVEN_DAY_EXAMPLE.intent.title })).toBeVisible()
  })
}
