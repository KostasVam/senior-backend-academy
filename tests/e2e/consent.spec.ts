/**
 * Part 8.1 (P8.1.1): the OAuth consent page (oauth/consent/index.html) in a real browser.
 *
 * - Always: the page carries its own strict Content Security Policy, and refuses to run in a frame.
 * - With a build configured for the LOCAL Supabase stack (as the CI cloud job sets it): a real
 *   authorization request from a pre-registered client, the learner's existing session (stored
 *   where the app keeps it, as after a GitHub sign-in), and Allow or Deny on the page, which
 *   returns to the client's redirect URL with a code or with access_denied.
 */
import { createClient } from '@supabase/supabase-js'
import { createHash, randomBytes } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { readLocalStack } from '../cloud/globalSetup.ts'

const configured =
  /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(process.env.VITE_SUPABASE_URL ?? '') &&
  !!process.env.VITE_SUPABASE_PUBLISHABLE_KEY
const SYNC_ORIGIN = process.env.VITE_SUPABASE_URL ? new URL(process.env.VITE_SUPABASE_URL).origin : undefined
const CALLBACK = 'http://localhost:4173/oauth-test-callback'

function directivesOf(policy: string) {
  return new Map(
    policy.split(';').map((d) => {
      const [name, ...values] = d.trim().split(/\s+/)
      return [name!, values] as const
    }),
  )
}

test('the consent page carries its own strict policy, which allows only this site and the sync service', async ({
  page,
}) => {
  await page.goto('./oauth/consent/')
  const policy = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content')
  const d = directivesOf(policy!)
  expect(d.get('default-src')).toEqual(["'none'"])
  expect(d.get('script-src')).toEqual(["'self'"])
  expect(d.get('style-src')).toEqual(["'self'"])
  expect(d.get('connect-src')).toEqual(SYNC_ORIGIN ? ["'self'", SYNC_ORIGIN] : ["'self'"])
  expect(d.get('base-uri')).toEqual(["'none'"])
  expect(d.get('form-action')).toEqual(["'none'"])
  expect(d.get('object-src')).toEqual(["'none'"])
  expect(policy!.replace(SYNC_ORIGIN ?? '', '')).not.toMatch(/unsafe|\*|https?:|blob:|data:/)
  // No request id: the page says so instead of calling anything.
  await expect(page.getByRole('alert')).toContainText(configured ? 'no valid authorization request' : 'not configured')
})

test('the consent page refuses to run inside a frame', async ({ page }) => {
  // The app's own page allows same-origin frames (frame-src 'self'), so the frame loads.
  await page.goto('./')
  await page.evaluate(`(() => {
    const frame = document.createElement('iframe')
    frame.title = 'framed'
    frame.src = './oauth/consent/?authorization_id=abc'
    document.body.append(frame)
  })()`)
  const frame = page.frameLocator('iframe[title="framed"]')
  await expect(frame.getByRole('alert')).toContainText('cannot be used inside another page')
  await expect(frame.getByRole('button')).toHaveCount(0)
})

test.describe('with the local stack', () => {
  test.skip(!configured, 'Needs a build configured for the local Supabase stack.')

  async function setup(page: Page) {
    const stack = readLocalStack()
    if (process.env.VITE_SUPABASE_URL !== stack.url) throw new Error('The build is not configured for the local stack.')
    const opts = { auth: { persistSession: false, autoRefreshToken: false } }
    const admin = createClient(stack.url, stack.secretKey, opts)
    const registered = await admin.auth.admin.oauth.createClient({
      client_name: 'Consent page test client',
      redirect_uris: [CALLBACK],
      token_endpoint_auth_method: 'client_secret_basic',
    })
    if (registered.error) throw new Error(`client registration failed: ${registered.error.code}`)
    const email = `consent-${crypto.randomUUID()}@example.test`
    const password = `pw-${crypto.randomUUID()}`
    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true })
    if (created.error) throw new Error('user creation failed')
    const signed = await createClient(stack.url, stack.publishableKey, opts).auth.signInWithPassword({
      email,
      password,
    })
    if (signed.error || !signed.data.session) throw new Error('sign-in failed')
    // The learner's existing Academy session, as the app stores it.
    await page.goto('./oauth/consent/')
    await page.evaluate((session) => localStorage.setItem('sba-auth', JSON.stringify(session)), signed.data.session)

    const verifier = randomBytes(32).toString('base64url')
    const query = new URLSearchParams({
      response_type: 'code',
      client_id: registered.data.client_id,
      redirect_uri: CALLBACK,
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 'S256',
      state: 'e2e-state',
      scope: 'email',
    })
    const start = await fetch(`${stack.url}/auth/v1/oauth/authorize?${query}`, { redirect: 'manual' })
    const location = new URL(start.headers.get('location')!)
    expect(location.pathname).toBe('/oauth/consent/')
    // The preview server listens on 127.0.0.1 (playwright.config.ts); the stack's site_url says localhost.
    return `./oauth/consent/${location.search}`
  }

  test('shows who asks and what is shared, and Allow returns a code to the client', async ({ page }) => {
    const consent = await setup(page)
    await page.goto(consent)
    await expect(page.getByText('Consent page test client wants to connect')).toBeVisible()
    await expect(page.getByText('email: your e-mail address')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'What is never shared' })).toBeVisible()
    await expect(page.getByText(/may retain it under its own terms/)).toBeVisible()
    const redirected = page.waitForRequest((r) => r.url().startsWith(CALLBACK))
    await page.getByRole('button', { name: 'Allow Consent page test client' }).click()
    const url = new URL((await redirected).url())
    expect(url.searchParams.get('code')).toBeTruthy()
    expect(url.searchParams.get('state')).toBe('e2e-state')
  })

  test('Deny returns access_denied to the client', async ({ page }) => {
    const consent = await setup(page)
    await page.goto(consent)
    const redirected = page.waitForRequest((r) => r.url().startsWith(CALLBACK))
    await page.getByRole('button', { name: 'Deny' }).click()
    const url = new URL((await redirected).url())
    expect(url.searchParams.get('error')).toBe('access_denied')
    expect(url.searchParams.get('code')).toBeNull()
  })

  test('without a session it offers GitHub sign-in and shows nothing of the request', async ({ page }) => {
    const consent = await setup(page)
    await page.evaluate(() => localStorage.removeItem('sba-auth'))
    await page.goto(consent)
    await expect(page.getByRole('button', { name: 'Sign in with GitHub' })).toBeVisible()
    await expect(page.getByText('wants to connect')).toHaveCount(0)
  })
})
