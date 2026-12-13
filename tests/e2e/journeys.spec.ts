/**
 * Part 8.2 acceptance journeys (docs/PART8_2_PLAN.md, section 7), on the production build with no
 * cloud configured. J and L need the local Supabase stack and run in the CI cloud job's sync and
 * coach specs; they are not repeated here.
 */
import { expect, test, type Page } from '@playwright/test'
import { readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const FIXTURE = fileURLToPath(new URL('../fixtures/exports/v5.json', import.meta.url))

/** A question with a known wrong option, assessed by java-hashmap and hash tables (content, not data). */
const QUESTION = 'collections-map-007'
const WRONG = /An array of exactly 1,000 buckets/

async function guided(page: Page) {
  await page.addInitScript(() => {
    if (!localStorage.getItem('sba-nav-mode')) localStorage.setItem('sba-nav-mode', 'guided')
  })
}

async function settings(page: Page): Promise<Record<string, unknown>> {
  // A string, as in smoke.spec.ts: the e2e project is typed without the DOM library.
  return page.evaluate(`new Promise((resolve) => {
    const open = indexedDB.open('senior-backend-academy')
    open.onsuccess = () => {
      const get = open.result.transaction('kv').objectStore('kv').get('settings')
      get.onsuccess = () => resolve(get.result ?? {})
    }
  })`)
}

async function importFile(page: Page, file: string) {
  await page.goto('./#/settings')
  await page.getByLabel('Choose a progress file').setInputFiles(file)
  await page.getByRole('button', { name: 'Replace' }).click()
  await expect(page.getByRole('button', { name: 'Replace' })).toBeHidden()
}

/** Answers the known question wrong while sure, from its own page. */
async function answerWrongWhileSure(page: Page) {
  await page.goto(`./#/question/${QUESTION}`)
  await page.getByRole('button', { name: 'Answer this question' }).click()
  await expect(page).toHaveURL(/#\/session\//)
  await page.getByRole('radio', { name: WRONG }).check()
  // The radio itself is visually hidden; its label (with the key hint) is what a learner clicks.
  await page
    .locator('label')
    .filter({ has: page.getByRole('radio', { name: /^Sure/ }) })
    .click()
  await page.getByRole('button', { name: 'Check answer' }).click()
}

async function journeyA(page: Page) {
  await guided(page)
  await page.goto('./#/')
  await page.getByRole('link', { name: 'Set up your plan' }).click()
  await expect(page).toHaveURL(/#\/get-started$/)
  await page.getByRole('button', { name: 'Next' }).click()
  await page.getByRole('button', { name: 'Next' }).click()
  await page.getByRole('button', { name: 'Skip this step' }).click()
  await page.getByRole('button', { name: /Just browse/ }).click()
  await expect(page).toHaveURL(/#\/$/)
  await page.getByRole('link', { name: 'Start' }).click()
  await expect(page).toHaveURL(/from=today/)
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
}

async function journeyC(page: Page) {
  await guided(page)
  await page.goto('./#/lessons/hash-tables-and-hashmap')
  await page.getByRole('button', { name: 'Done, next step' }).click()
  await expect(page.getByRole('heading', { level: 2, name: 'Quick check: membership tests at scale' })).toBeVisible()
  await page.waitForTimeout(800)
  await page.goto('./#/')
  await page.getByRole('link', { name: 'Resume' }).click()
  await expect(page).toHaveURL(/#\/lessons\/hash-tables-and-hashmap\?segment=/)
  await expect(page.getByRole('navigation', { name: 'Lesson steps' }).getByRole('button').first()).toContainText('✓')
  await expect(
    page
      .getByRole('button', { name: 'Done, next step' })
      .or(page.getByRole('button', { name: 'Next step' }))
      .first(),
  ).toBeVisible()
}

async function journeyD(page: Page) {
  await guided(page)
  await answerWrongWhileSure(page)
  const why = page.getByRole('heading', { name: 'Study why' })
  await expect(why).toBeVisible()
  await page.getByRole('link', { name: /study “Hash tables, from buckets to Java HashMap”/ }).click()
  await expect(page).toHaveURL(/#\/lessons\/hash-tables-and-hashmap\?segment=trace-put-and-resize/)
  // The retry: the weakness trainer puts the confident mistake first.
  await page.goto('./#/practise')
  await page.getByRole('link', { name: /Due reviews and weak spots/ }).click()
  await page.getByRole('button', { name: 'Start training' }).click()
  await expect(page).toHaveURL(/#\/session\//)
}

test.describe('Part 8.2 journeys (desktop)', () => {
  test('A: a new learner sets up a plan in the guide and starts a suitable activity', async ({ page }) => {
    await journeyA(page)
    const s = await settings(page)
    expect(s.plan).toBeTruthy()
    expect((s.plan as Record<string, unknown>).targetRole).toBeUndefined()
  })

  test('B: an experienced engineer revisits fundamentals without a changed identity', async ({ page }) => {
    await guided(page)
    await page.goto('./#/get-started')
    await page.getByRole('checkbox', { name: /Revisit fundamentals first/ }).check()
    // Next keeps this step's choice; skipping a step leaves its defaults.
    await page.getByRole('button', { name: 'Next' }).click()
    for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Skip this step' }).click()
    await page.getByRole('button', { name: /Just browse/ }).click()
    const plan = (await settings(page)).plan as Record<string, unknown>
    expect(plan.foundations).toBe('include')
    expect(plan.targetRole).toBeUndefined()
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Learn' }).click()
    await page.getByRole('link', { name: /Foundations/ }).click()
    await expect(page).toHaveURL(/#\/foundations$/)
  })

  test('C: a returning learner resumes a lesson at the step after the last one done', async ({ page }) => {
    await journeyC(page)
  })

  test('D: a confident mistake links to its worked example, and the trainer retries it', async ({ page }) => {
    await journeyD(page)
  })

  test('E: the end of a lesson leads to applying it', async ({ page }) => {
    await page.goto('./#/lessons/hash-tables-and-hashmap?from=today')
    const steps = page.getByRole('navigation', { name: 'Lesson steps' }).getByRole('button')
    await steps.last().click()
    await page.getByRole('button', { name: 'Done', exact: true }).click()
    const end = page.getByRole('heading', { name: 'End of the lesson' })
    await expect(end).toBeVisible()
    await expect(page.getByRole('link', { name: 'Back to Today' }).first()).toBeVisible()
    const next = page
      .locator('section, div')
      .filter({ has: end })
      .last()
      .getByRole('listitem')
      .getByRole('link')
      .first()
    await next.click()
    await expect(page).toHaveURL(/#\/(code|lab|incidents|lessons)\//)
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
  })

  test('F: Assess leads to a Test Out, its report and a next step', async ({ page }) => {
    await guided(page)
    await page.goto('./#/assess')
    await page.getByRole('link', { name: /Test Out/ }).click()
    await expect(page).toHaveURL(/#\/concepts$/)
    await page.getByRole('link', { name: 'Java HashMap internals' }).first().click()
    await page.getByRole('button', { name: 'Test out', exact: true }).first().click()
    await expect(page).toHaveURL(/#\/session\//)
    await page
      .getByRole('button', { name: /^(End session|Submit…)$/ })
      .first()
      .click()
    await page.getByRole('button', { name: /(End|Submit) and see the report/ }).click()
    await expect(page).toHaveURL(/#\/session\/[^/]+\/report/)
    await expect(page.getByRole('link', { name: 'Dashboard' }).first()).toBeVisible()
  })

  test('G: reviews due from earlier answers are one click from Practise', async ({ page }) => {
    await guided(page)
    await importFile(page, FIXTURE)
    await page.goto('./#/practise')
    await expect(page.getByText(/\d+ reviews? due now/)).toBeVisible()
    await page.getByRole('link', { name: /Due reviews and weak spots/ }).click()
    await page.getByRole('button', { name: 'Start training' }).click()
    await expect(page).toHaveURL(/#\/session\//)
  })

  test('H: links of the shapes the connector returns open, and a lesson offers the way to Today', async ({ page }) => {
    for (const route of [
      '/concepts/java-hashmap',
      `/question/${QUESTION}`,
      '/lab/design-url-shortener',
      '/visualizers',
      '/lessons/hash-tables-and-hashmap',
    ]) {
      await page.goto(`./#${route}`)
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
    }
    const controls = page.getByRole('group', { name: 'Study controls' })
    await expect(controls.getByRole('link', { name: 'Back to Today' })).toHaveCount(0)
    await controls.getByRole('button', { name: 'Exit' }).click()
    await expect(page).toHaveURL(/#\/concepts\/java-hashmap$|#\/visualizers$|#\/lessons$/)
    await page.goto('./#/lessons/hash-tables-and-hashmap?from=today')
    await page.getByRole('group', { name: 'Study controls' }).getByRole('link', { name: 'Back to Today' }).click()
    await expect(page).toHaveURL(/#\/plan$/)
  })

  test('I: without signing in, the Home and its Coach card say so truthfully', async ({ page }) => {
    await guided(page)
    await page.goto('./#/coach')
    await page
      .getByRole('radio', { name: /Claude/ })
      .first()
      .check()
    await page.goto('./#/')
    await expect(page.getByText('Cloud sync:')).toBeVisible()
    await expect(page.getByText('not available on this site')).toBeVisible()
    await expect(page.getByText(/connected/i)).toHaveCount(0)
  })

  test('K: guided and full menus switch both ways on the same page', async ({ page }) => {
    await guided(page)
    await page.goto('./#/lessons')
    await page.getByRole('button', { name: 'Explore everything' }).click()
    await expect(page).toHaveURL(/#\/lessons$/)
    await expect(page.getByRole('link', { name: 'Analytics' }).first()).toBeVisible()
    await page.getByRole('button', { name: 'Guided menu' }).click()
    await expect(page).toHaveURL(/#\/lessons$/)
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Practise' })).toBeVisible()
  })

  test('M: offline after a first visit, the Home still opens and says nothing about a connection', async ({
    page,
    context,
  }) => {
    await guided(page)
    await page.goto('./#/')
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
    await page.evaluate('navigator.serviceWorker && navigator.serviceWorker.ready.then(() => true)')
    await page.reload()
    await expect
      .poll(() => page.evaluate('Boolean(navigator.serviceWorker && navigator.serviceWorker.controller)'), {
        timeout: 20_000,
      })
      .toBe(true)
    await context.setOffline(true)
    await page.reload()
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Learn' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Learn' })).toBeVisible()
    await context.setOffline(false)
  })

  test('O: an existing learner keeps the full menu, the plan and the data; the guide is not forced', async ({
    page,
  }) => {
    const file = JSON.parse(await readFile(FIXTURE, 'utf8'))
    file.data.settings.plan = {
      minutes: 45,
      daysPerWeek: 4,
      priorities: [],
      foundations: 'as-needed',
      preferred: [],
      balance: 'balanced',
    }
    const withPlan = join(tmpdir(), `sba-o-${Date.now()}.json`)
    await writeFile(withPlan, JSON.stringify(file))
    await importFile(page, withPlan)
    await page.goto('./#/')
    // The full menu stays, with the guided menu offered, and the Dashboard is still the start page.
    await expect(page.getByRole('region', { name: 'Guided menu' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Analytics' }).first()).toBeVisible()
    const plan = (await settings(page)).plan as Record<string, unknown>
    expect(plan).toMatchObject({ minutes: 45, daysPerWeek: 4 })
    await page.getByRole('button', { name: 'Try the guided menu' }).click()
    await expect(page).toHaveURL(/#\/$/)
    await expect(page).not.toHaveURL(/get-started/)
    await expect(page.getByRole('link', { name: 'Set up your plan' })).toHaveCount(0)
  })
})

test.describe('N: the same journeys on a 390 px phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

  test('A on a phone', async ({ page }) => {
    await journeyA(page)
  })

  test('C on a phone', async ({ page }) => {
    await journeyC(page)
  })

  test('D on a phone', async ({ page }) => {
    await journeyD(page)
  })
})
