/**
 * Part 8.1 (P8.1.2): the Coach page's "Share with my AI connector" toggle, end to end.
 *
 * - Without cloud configuration (the default build): the toggle is disabled and says why.
 * - With a build configured for the LOCAL Supabase stack only: a learner with sync on shares, the
 *   stored context appears for their own session, and turning sharing off deletes it.
 * - P8.1.3: the connection section, in both themes, has no WCAG A or AA violations with each
 *   preferred client, makes no request beyond the site, and never claims a linked AI client.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { readLocalStack } from '../cloud/globalSetup.ts'

const configured =
  /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(process.env.VITE_SUPABASE_URL ?? '') &&
  !!process.env.VITE_SUPABASE_PUBLISHABLE_KEY

const toggle = 'Share with my AI connector'

test('without cloud configuration, the sharing toggle is disabled and explains why', async ({ page }) => {
  test.skip(configured, 'Only for a build without cloud configuration.')
  const requests: string[] = []
  page.on('request', (r) => {
    if (!r.url().startsWith('http://127.0.0.1:4173')) requests.push(r.url())
  })
  await page.goto('./#/coach')
  await expect(page.getByRole('checkbox', { name: toggle })).toBeDisabled()
  await expect(page.getByText(/Cloud sync is not set up for this site/)).toBeVisible()
  await expect(page.getByTestId('coach-share-status')).toContainText('Not sharing from this device.')
  await expect(page.getByText(/does not know whether one has read the summary/)).toBeVisible()
  expect(requests).toEqual([])
})

test.describe('sharing with a configured local stack', () => {
  test.skip(!configured, 'Needs a build configured for the local Supabase stack.')

  test('share, then unshare: the stored context appears and is deleted', async ({ page }) => {
    const stack = readLocalStack()
    if (process.env.VITE_SUPABASE_URL !== stack.url) throw new Error('The build is not configured for the local stack.')
    const admin = createClient(stack.url, stack.secretKey, { auth: { persistSession: false } })
    const email = `e2e-coach-${crypto.randomUUID()}@example.test`
    const password = `pw-${crypto.randomUUID()}`
    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true })
    if (created.error) throw created.error
    const id = created.data.user.id
    const learner: SupabaseClient = createClient(stack.url, stack.publishableKey, { auth: { persistSession: false } })
    const { data, error } = await learner.auth.signInWithPassword({ email, password })
    if (error || !data.session) throw error ?? new Error('no session')

    await page.goto('./')
    await page.evaluate(
      ({ id, session }) => {
        localStorage.setItem('sba-auth', JSON.stringify(session))
        localStorage.setItem('sba-profile', JSON.stringify({ active: id, accounts: [{ id, label: 'e2e learner' }] }))
      },
      { id, session: data.session },
    )

    // Sync off: the toggle is disabled until sync is on.
    await page.goto('./#/coach')
    await expect(page.getByRole('checkbox', { name: toggle })).toBeDisabled()
    await expect(page.getByText(/Turn on cloud sync in Settings first/)).toBeVisible()

    await page.goto('./#/settings')
    await page.getByRole('button', { name: 'Upload and turn on sync' }).click()
    await expect(page.locator('aside [role="status"]')).toHaveText('Synced')

    const stored = async () => ((await learner.rpc('get_coach_context')).data ?? []) as { snapshot_revision: number }[]
    expect(await stored()).toEqual([])

    await page.goto('./#/coach')
    const box = page.getByRole('checkbox', { name: toggle })
    await expect(box).toBeEnabled()
    await box.check()
    await expect(page.getByText(/Sharing turned on/)).toBeVisible()
    await expect(page.getByTestId('coach-share-status')).toContainText('Last shared from this device', {
      timeout: 30_000,
    })
    await expect.poll(async () => (await stored()).length, { timeout: 30_000 }).toBe(1)
    const status = (await learner.rpc('coach_status')).data as { revision: number }[]
    expect((await stored())[0]!.snapshot_revision).toBe(status[0]!.revision)

    await box.uncheck()
    await expect(page.getByTestId('coach-share-status')).toContainText('Not sharing from this device.')
    await expect.poll(async () => (await stored()).length, { timeout: 30_000 }).toBe(0)
  })

  // Part 8.2, Journey J: the guided Home with sign-in, sync and sharing on.
  test('Journey J: the guided Home with sync and sharing on states both, never claims a connection, and keeps the menu choice on the device', async ({
    page,
  }) => {
    const stack = readLocalStack()
    if (process.env.VITE_SUPABASE_URL !== stack.url) throw new Error('The build is not configured for the local stack.')
    const admin = createClient(stack.url, stack.secretKey, { auth: { persistSession: false } })
    const email = `e2e-journey-j-${crypto.randomUUID()}@example.test`
    const password = `pw-${crypto.randomUUID()}`
    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true })
    if (created.error) throw created.error
    const id = created.data.user.id
    const learner: SupabaseClient = createClient(stack.url, stack.publishableKey, { auth: { persistSession: false } })
    const { data, error } = await learner.auth.signInWithPassword({ email, password })
    if (error || !data.session) throw error ?? new Error('no session')

    await page.goto('./')
    await page.evaluate(
      ({ id, session }) => {
        localStorage.setItem('sba-auth', JSON.stringify(session))
        localStorage.setItem('sba-profile', JSON.stringify({ active: id, accounts: [{ id, label: 'e2e learner' }] }))
        localStorage.setItem('sba-nav-mode', 'guided')
        localStorage.setItem('sba-focus', '1')
      },
      { id, session: data.session },
    )

    await page.goto('./#/settings')
    await page.getByRole('button', { name: 'Upload and turn on sync' }).click()
    await expect(page.locator('aside [role="status"]')).toHaveText('Synced')

    await page.goto('./#/coach')
    await page.getByRole('radio', { name: 'Claude', exact: true }).check()
    const box = page.getByRole('checkbox', { name: toggle })
    await box.check()
    await expect(page.getByTestId('coach-share-status')).toContainText('Last shared from this device', {
      timeout: 30_000,
    })

    await page.goto('./#/home')
    await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible()
    await expect(page.getByText('Continue learning', { exact: true })).toBeVisible()
    await expect(page.getByText(/^Cloud sync:/).locator('..')).toContainText('on')
    await expect(page.getByText(/^Sharing with the connector:/).locator('..')).toContainText('on (this device)')
    await expect(page.getByText('This page cannot see your AI client.', { exact: false })).toBeVisible()
    expect(await page.getByRole('main').innerText()).not.toMatch(/\bconnected\b/i)
    const axe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
    expect(axe.violations.map((v) => v.id)).toEqual([])

    // What reached the cloud: shared settings only, never the device's menu or focus choice.
    const pulled = await learner.rpc('pull_snapshot')
    const row = (pulled.data as { payload: { data: { settings: Record<string, unknown> } } }[] | null)?.[0]
    if (!row) throw new Error('nothing was pulled from the cloud')
    const settings = row.payload.data.settings
    // The envelope carries the shared settings plus the defaults of device settings, nothing else.
    const allowed = [
      'interviewDate',
      'dailyReviewCap',
      'activeTrackId',
      'recallFirst',
      'plan',
      'studyPlan',
      'theme',
      'lastExportAt',
    ]
    expect(Object.keys(settings).filter((k) => !allowed.includes(k))).toEqual([])
    const cloud = JSON.stringify(pulled.data)
    for (const local of ['sba-nav-mode', 'sba-focus', 'navMode']) expect(cloud).not.toContain(local)
    const shared = JSON.stringify((await learner.rpc('get_coach_context')).data)
    for (const local of ['sba-nav-mode', 'sba-focus', 'navMode']) expect(shared).not.toContain(local)
    // The device keeps its own choice after the sync.
    expect(await page.evaluate(() => localStorage.getItem('sba-nav-mode'))).toBe('guided')

    await page.goto('./#/coach')
    await box.uncheck()
    await expect(page.getByTestId('coach-share-status')).toContainText('Not sharing from this device.')
  })
})

for (const theme of ['light', 'dark'] as const) {
  test(`the connection section is accessible and honest (${theme} theme)`, async ({ page }) => {
    const external: string[] = []
    page.on('request', (r) => {
      if (!r.url().startsWith('http://127.0.0.1:4173')) external.push(r.url())
    })
    await page.addInitScript((t) => localStorage.setItem('sba-theme', t), theme)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('./#/coach')
    const section = page.getByRole('heading', { level: 2, name: 'Connect an AI client' })
    await expect(section).toBeVisible()
    await expect(
      page.getByText('Connection to an AI client is verified only by the owner; this page cannot see your AI client.'),
    ).toBeVisible()
    const found: string[] = []
    for (const client of ['Claude', 'ChatGPT', 'Manual export only'] as const) {
      await page.getByRole('radio', { name: client, exact: true }).check()
      if (client === 'Claude') await page.getByRole('button', { name: 'Copy Project instructions' }).click()
      const result = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
      for (const v of result.violations)
        found.push(`${client}: ${v.id} ${v.help} at ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
    }
    expect(found).toEqual([])
    await page.getByRole('button', { name: 'Go to the manual export' }).click()
    await expect(page.locator('#coach-export')).toBeFocused()
    expect(await page.locator('body').innerText()).not.toMatch(/\bconnected\b/i)
    if (!configured) expect(external).toEqual([])
  })
}
