import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

/**
 * Part 7B (P7B.2): the optional leadership rehearsal of the Incident Lab, walked end to end on the
 * pilot incident. It appears only in the debrief, after the attempt is recorded; the references stay
 * hidden until the learner submits an update of their own; the score does not change; the panel
 * passes axe and reflows at 320 CSS pixels.
 */

async function toDebrief(page: Page) {
  await page.goto('./#/incidents/incident-retry-storm-cascade')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.getByRole('button', { name: 'Start the investigation' }).click()
  await page
    .getByRole('button', { name: /, \d+ minutes$/ })
    .first()
    .click()
  await page
    .getByPlaceholder(/What do you think is happening/)
    .fill('Retries at every layer multiply load on a slow dependency.')
  await page.getByRole('button', { name: 'Commit and see the candidate causes' }).click()
  await page.getByRole('radio').first().check()
  await page.getByRole('checkbox').first().check()
  await page.getByLabel(/Side effects/).fill('Some users get errors while load is shed.')
  await page.getByRole('button', { name: 'Apply the mitigation' }).click()
  await expect(page.getByRole('heading', { name: 'Verify recovery' })).toBeVisible()
  // Not offered while the run can still change.
  await expect(page.getByText('Leadership rehearsal (optional)')).toHaveCount(0)
  await page.getByRole('group', { name: 'Has service recovered?' }).getByLabel('Yes').check()
  await page.getByRole('group', { name: 'Is the root cause eliminated?' }).getByLabel('No', { exact: true }).check()
  await page.getByRole('checkbox', { name: /^Retry in one layer only/ }).check()
  await page
    .getByRole('group', { name: /^How sure are you of your/ })
    .getByText('Uncertain', { exact: true })
    .click()
  await page.getByRole('button', { name: 'Submit and see the debrief' }).click()
  await expect(page.getByRole('heading', { name: 'Debrief' })).toBeVisible()
}

async function openPanel(page: Page) {
  await page.getByText('Leadership rehearsal (optional)').click()
  await expect(page.getByText('Rehearsal, not evidence')).toBeVisible()
}

const total = (page: Page) =>
  page
    .getByText(/^\d+(\.\d)?\/100$/)
    .first()
    .textContent()

test('Incident Lab: the leadership rehearsal reveals its references only after the learner submits', async ({
  page,
}) => {
  await toDebrief(page)
  const before = await total(page)
  await openPanel(page)
  await expect(page.getByRole('heading', { name: 'Reference updates' })).toHaveCount(0)
  const submit = page.getByRole('button', { name: 'Submit my leadership work' })
  await expect(submit).toBeDisabled()

  await page.getByLabel('Who (Incident commander)').fill('Me')
  await page.getByLabel('Audience of this update').selectOption('support')
  await page.getByLabel(/^What happened/).fill('Cart and checkout fail or hang since 14:02.')
  await page.getByLabel(/^Impact/).fill('About two thirds of shop requests fail.')
  await page.getByLabel(/^Current state/).fill('Stable, not recovering by itself.')
  await page.getByLabel(/^What we are doing/).fill('Rejecting most traffic briefly, then readmitting it in steps.')
  await page.getByLabel(/^Next update/).fill('14:40')
  await page.getByLabel(/^What we do not know yet/).fill('When every customer can check out again.')
  await page.getByRole('button', { name: 'Add a decision' }).click()
  await page.getByLabel('What was decided (decision 1)').fill('Shed load at the gateway')
  await submit.click()

  await expect(page.getByRole('heading', { name: 'Reference updates' })).toBeVisible()
  await expect(page.getByText('Posted at 14:24')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Reference impact estimate' })).toBeVisible()
  const criterion = page.getByRole('checkbox', { name: /Separates command from hands-on mitigation/ })
  await criterion.check()
  await expect(criterion).toBeChecked()
  // Self-assessment only: the score is the one recorded before.
  await expect(page.getByText(/^\d+(\.\d)?\/100$/).first()).toHaveText(before!)

  // The work survives a reload, and the references stay visible.
  await page.waitForTimeout(500)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Debrief' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Reference updates' })).toBeVisible()
  await expect(page.getByLabel(/^Next update/)).toHaveValue('14:40')
  await expect(page.getByText('How to analyse causes')).toBeVisible()
})

test('Incident Lab: the leadership panel passes axe and reflows at 320 CSS pixels', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await toDebrief(page)
  await openPanel(page)
  await page.getByText('How incident roles work').click()
  const result = await new AxeBuilder({ page })
    .include('details')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([])

  await page.setViewportSize({ width: 320, height: 720 })
  await page.getByRole('button', { name: 'Add a decision' }).click()
  await page.getByRole('button', { name: 'Add a follow-up action' }).click()
  const overflow = await page.evaluate<number>('document.documentElement.scrollWidth - window.innerWidth')
  expect(overflow).toBeLessThanOrEqual(1)

  // Keyboard: the controls are reachable and operable without a mouse.
  await page.getByLabel('What was decided (decision 1)').focus()
  await page.keyboard.type('Keyboard entry')
  await expect(page.getByLabel('What was decided (decision 1)')).toHaveValue('Keyboard entry')
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.type('14:30')
  await expect(page.getByLabel('Time (decision 1)')).toHaveValue('14:30')
})
