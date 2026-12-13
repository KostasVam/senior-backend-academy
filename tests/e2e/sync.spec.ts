/**
 * Part 6.1 (P6.1.9): multi-device cloud sync, end to end. Two browser contexts are two devices of
 * one learner, against a LOCAL Supabase stack only (tests/cloud/globalSetup.ts refuses any other).
 *
 * Runs only when the build is configured for the local stack (VITE_SUPABASE_URL and
 * VITE_SUPABASE_PUBLISHABLE_KEY, as the CI cloud job sets them). Users are synthetic; data comes
 * from the golden fixture. GitHub sign-in itself cannot run here: each device gets a session
 * created through the local authentication API, stored where the app keeps it.
 */
import { createClient } from '@supabase/supabase-js'
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readLocalStack } from '../cloud/globalSetup.ts'

// Never against a hosted project: only a stack on this machine.
const configured =
  /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(process.env.VITE_SUPABASE_URL ?? '') &&
  !!process.env.VITE_SUPABASE_PUBLISHABLE_KEY
test.skip(!configured, 'Needs a build configured for the local Supabase stack.')
test.describe.configure({ mode: 'serial' })

interface Export {
  data: { attempts: { id: string }[]; itemState: { note?: string; updatedAt: number }[] } & Record<string, unknown>
}
const v5 = JSON.parse(readFileSync(new URL('../fixtures/exports/v5.json', import.meta.url), 'utf8')) as Export
const sevenDay = JSON.parse(readFileSync(new URL('../fixtures/studyPlan/seven-day.json', import.meta.url), 'utf8')) as {
  metadata: object
  time: object
  intent: { title: string }
}
const dir = configured ? mkdtempSync(join(tmpdir(), 'sba-sync-')) : ''

/** Writes a variant of the golden export and returns its path. */
function exportFile(name: string, change: (file: Export) => void = () => undefined): string {
  const file = structuredClone(v5)
  change(file)
  const path = join(dir, `${name}.json`)
  writeFileSync(path, JSON.stringify(file))
  return path
}

function extraAttempt(file: Export, id: string) {
  file.data.attempts.push({ ...structuredClone(file.data.attempts[0]!), id })
}

async function newUser() {
  const stack = readLocalStack()
  if (process.env.VITE_SUPABASE_URL !== stack.url) throw new Error('The build is not configured for the local stack.')
  const admin = createClient(stack.url, stack.secretKey, { auth: { persistSession: false } })
  const email = `e2e-${crypto.randomUUID()}@example.test`
  const password = `pw-${crypto.randomUUID()}`
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true })
  if (created.error) throw created.error
  return { id: created.data.user.id, email, password, stack }
}

type User = Awaited<ReturnType<typeof newUser>>

/** A device: a browser context holding its own session for the user (as after a GitHub sign-in). */
async function device(browser: Browser, user: User): Promise<{ context: BrowserContext; page: Page }> {
  const client = createClient(user.stack.url, user.stack.publishableKey, { auth: { persistSession: false } })
  const { data, error } = await client.auth.signInWithPassword({ email: user.email, password: user.password })
  if (error || !data.session) throw error ?? new Error('no session')
  const context = await browser.newContext()
  const page = await context.newPage()
  await page.goto('./')
  await page.evaluate(
    ({ id, session }) => {
      localStorage.setItem('sba-auth', JSON.stringify(session))
      localStorage.setItem('sba-profile', JSON.stringify({ active: id, accounts: [{ id, label: 'e2e learner' }] }))
    },
    { id: user.id, session: data.session },
  )
  await page.goto('./#/settings')
  await expect(page.getByRole('heading', { name: 'Cloud sync' })).toBeVisible()
  return { context, page }
}

const indicator = (page: Page) => page.locator('aside [role="status"]')

async function importFile(page: Page, path: string) {
  await page.getByLabel('Choose a progress file').setInputFiles(path)
  await page.getByRole('button', { name: 'Merge', exact: true }).click()
  await expect(page.getByText('Imported progress merged')).toBeVisible()
}

async function attempts(page: Page): Promise<number> {
  const text = await page.getByText(/\d+ attempts recorded\./).innerText()
  return Number(/(\d+) attempts/.exec(text)![1])
}

async function syncNow(page: Page) {
  await page.getByRole('button', { name: 'Sync now' }).click()
}

test.describe('cloud sync across devices', () => {
  let user: User
  let a: { context: BrowserContext; page: Page }
  let b: { context: BrowserContext; page: Page }

  test.beforeAll(async ({ browser }) => {
    user = await newUser()
    a = await device(browser, user)
    b = await device(browser, user)
  })
  test.afterAll(async () => {
    await a?.context.close()
    await b?.context.close()
  })

  test('A: nothing is uploaded before consent; then a second device receives the history', async () => {
    await expect(a.page.getByRole('button', { name: 'Upload and turn on sync' })).toBeVisible()
    await importFile(a.page, exportFile('golden'))
    await expect(indicator(a.page)).toHaveText('Sync off')
    await a.page.getByRole('button', { name: 'Upload and turn on sync' }).click()
    await expect(indicator(a.page)).toHaveText('Synced')

    await b.page.getByRole('button', { name: 'Upload and turn on sync' }).click()
    await expect(indicator(b.page)).toHaveText('Synced')
    await expect.poll(() => attempts(b.page)).toBe(v5.data.attempts.length)
  })

  test('K, and B in part: answers made while one device is offline and the other online all arrive, once each', async () => {
    await a.context.setOffline(true)
    await importFile(
      a.page,
      exportFile('offline-a', (f) => extraAttempt(f, 'offline-a')),
    )
    await syncNow(a.page)
    await expect(indicator(a.page)).toHaveText(/Offline|Cloud unavailable/)
    expect(await attempts(a.page)).toBe(v5.data.attempts.length + 1)

    await importFile(
      b.page,
      exportFile('offline-b', (f) => extraAttempt(f, 'offline-b')),
    )
    await syncNow(b.page)
    await expect(indicator(b.page)).toHaveText('Synced')

    await a.context.setOffline(false)
    await syncNow(a.page)
    await expect(indicator(a.page)).toHaveText('Synced')
    await syncNow(b.page)
    await expect(indicator(b.page)).toHaveText('Synced')
    await expect.poll(() => attempts(a.page)).toBe(v5.data.attempts.length + 2)
    await expect.poll(() => attempts(b.page)).toBe(v5.data.attempts.length + 2)
  })

  test('Additional: another tab of the same device shows what a sync applied', async () => {
    const second = await a.context.newPage()
    await second.goto('./#/settings')
    await expect(second.getByText(/\d+ attempts recorded\./)).toBeVisible()
    await importFile(
      b.page,
      exportFile('tab', (f) => extraAttempt(f, 'from-b-for-tabs')),
    )
    await syncNow(b.page)
    await expect(indicator(b.page)).toHaveText('Synced')
    await syncNow(a.page)
    await expect.poll(() => attempts(second)).toBe(v5.data.attempts.length + 3)
    await second.close()
  })

  test('C: one note edited on both devices is a conflict that the learner resolves', async () => {
    const note = (text: string) => (f: Export) => {
      f.data.itemState[0] = { ...f.data.itemState[0]!, note: text, updatedAt: Date.now() }
    }
    await importFile(a.page, exportFile('note-a', note('written on the laptop')))
    await syncNow(a.page)
    await expect(indicator(a.page)).toHaveText('Synced')
    await importFile(b.page, exportFile('note-b', note('written on the desktop')))
    await syncNow(b.page)
    await expect(indicator(b.page)).toHaveText('Action required')

    await b.page.getByRole('link', { name: /Review 1 conflict/ }).click()
    await expect(b.page.getByText('written on the laptop')).toBeVisible()
    await expect(b.page.getByText('written on the desktop')).toBeVisible()
    await b.page.getByRole('button', { name: 'Keep both notes' }).click()
    await expect(b.page.getByText('No conflicts')).toBeVisible()

    await b.page.goto('./#/settings')
    await syncNow(b.page)
    await expect(indicator(b.page)).toHaveText('Synced')
    await syncNow(a.page)
    await expect(indicator(a.page)).toHaveText('Synced')
  })

  // Part 8.2, Journey L: the plan is a shared setting and follows the learner; the menu choice and
  // the focus layout are preferences of one device and never travel.
  test('Journey L: a plan set on one device reaches the other; the menu and focus choices stay on their device', async () => {
    await a.page.evaluate(() => {
      localStorage.setItem('sba-nav-mode', 'guided')
      localStorage.setItem('sba-focus', '1')
    })
    await a.page.goto('./#/plan')
    await a.page.getByRole('radiogroup', { name: 'Minutes on a study day' }).getByRole('radio', { name: '45' }).click()
    await a.page.getByRole('button', { name: 'Use these settings' }).click()
    await expect(a.page.getByRole('button', { name: 'Use these settings' })).toHaveCount(0)
    await a.page.goto('./#/settings')
    await syncNow(a.page)
    await expect(indicator(a.page)).toHaveText('Synced')

    await syncNow(b.page)
    await expect(indicator(b.page)).toHaveText('Synced')
    await b.page.goto('./#/plan')
    await expect(b.page.getByRole('button', { name: 'Use these settings' })).toHaveCount(0)
    await b.page.getByRole('button', { name: 'Plan settings' }).click()
    await expect(
      b.page.getByRole('radiogroup', { name: 'Minutes on a study day' }).getByRole('radio', { name: '45' }),
    ).toHaveAttribute('aria-checked', 'true')
    expect(
      await b.page.evaluate(() => [localStorage.getItem('sba-nav-mode'), localStorage.getItem('sba-focus')]),
    ).toEqual([null, null])
    expect(await a.page.evaluate(() => localStorage.getItem('sba-nav-mode'))).toBe('guided')
    await b.page.goto('./#/settings')
  })

  // Part 8.3, scenario T: an adopted study plan is a shared setting (data version 6) and follows
  // the learner; pausing it on the other device comes back too.
  test('T: a study plan adopted on one device appears on the other, and a pause there comes back', async () => {
    const d = new Date(Date.now() - 4 * 3_600_000)
    d.setDate(d.getDate() + 1)
    const pad = (v: number) => String(v).padStart(2, '0')
    const proposal = {
      ...sevenDay,
      metadata: { ...sevenDay.metadata, createdAt: new Date().toISOString() },
      time: { ...sevenDay.time, startDate: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` },
    }
    await a.page.goto('./#/study-plan')
    await a.page.getByRole('textbox', { name: 'Proposal (JSON)' }).fill(JSON.stringify(proposal))
    await a.page.getByRole('button', { name: 'Check proposal' }).click()
    await a.page.getByRole('button', { name: /^Adopt/ }).click()
    await expect(a.page.getByText(/^Plan adopted\./)).toBeVisible()
    await a.page.goto('./#/settings')
    await syncNow(a.page)
    await expect(indicator(a.page)).toHaveText('Synced')

    await syncNow(b.page)
    await expect(indicator(b.page)).toHaveText('Synced')
    await b.page.goto('./#/study-plan')
    await expect(b.page.getByRole('heading', { name: sevenDay.intent.title })).toBeVisible()
    await b.page.getByRole('button', { name: 'Pause plan' }).click()
    await expect(b.page.getByRole('button', { name: 'Resume plan' })).toBeVisible()
    await b.page.goto('./#/settings')
    await syncNow(b.page)
    await expect(indicator(b.page)).toHaveText('Synced')

    await syncNow(a.page)
    await expect(indicator(a.page)).toHaveText('Synced')
    await a.page.goto('./#/study-plan')
    await expect(a.page.getByRole('button', { name: 'Resume plan' })).toBeVisible()
    await a.page.goto('./#/settings')
    await b.page.goto('./#/settings')
  })

  test('F: after a reset on one device, the other stops instead of restoring the history', async () => {
    await a.page.getByText('Reset or delete cloud data').click()
    await a.page.getByLabel('Type RESET to confirm').fill('RESET')
    await a.page.getByRole('button', { name: 'Reset cloud progress' }).click()
    await expect(a.page.getByText('Cloud progress was reset.')).toBeVisible()
    await expect(indicator(a.page)).toHaveText('Sync off')

    await syncNow(b.page)
    await expect(indicator(b.page)).toHaveText('Action required')
    await expect(b.page.getByText('The cloud copy was reset or deleted from another device')).toBeVisible()
    // This device keeps its progress meanwhile.
    expect(await attempts(b.page)).toBe(v5.data.attempts.length + 3)
  })

  test('Part of G: signing out returns to the device’s own local profile, which was never uploaded', async () => {
    await b.page.getByRole('button', { name: 'Sign out' }).click()
    await expect(b.page.getByText('Signed out.')).toBeVisible()
    await expect(indicator(b.page)).toHaveCount(0)
    expect(await attempts(b.page)).toBe(0)
    await expect(b.page.getByRole('button', { name: 'Sign in with GitHub' })).toBeVisible()
  })
})
