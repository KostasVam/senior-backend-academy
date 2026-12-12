/**
 * Part 8.1 (P8.1.2): the Coach page's "Share with my AI connector" toggle, end to end.
 *
 * - Without cloud configuration (the default build): the toggle is disabled and says why.
 * - With a build configured for the LOCAL Supabase stack only: a learner with sync on shares, the
 *   stored context appears for their own session, and turning sharing off deletes it.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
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
  await expect(page.getByText(/does not know whether an AI client has connected/)).toBeVisible()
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
})
