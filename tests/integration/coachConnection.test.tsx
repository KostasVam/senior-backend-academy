/**
 * Part 8.1 (P8.1.3): the Coach page's connection section. It shows honest statuses, shows the
 * endpoint only when `VITE_MCP_URL` is set, copies the endpoint, the steps and the Project
 * instructions, never requests the endpoint, and never claims that an AI client is linked.
 */
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { updateSettings } from '@/app/store'
import { useSyncStatus } from '@/app/sync/status'
import { COACHING_PROTOCOL, mcpEndpoint } from '@/features/coach/connection'
import { GUIDE_TEXT } from '../../supabase/functions/academy-mcp/guide.ts'
import { bootApp, renderAt } from './harness'

const ENDPOINT = 'https://abcdefghijklmnopqrst.supabase.co/functions/v1/academy-mcp'

async function section() {
  const heading = await screen.findByRole('heading', { level: 2, name: 'Connect an AI client' }, { timeout: 5000 })
  return heading.closest('.rounded-lg') as HTMLElement
}

/** Whatever the page says, it never claims an AI client is linked. */
function expectNoConnectedClaim() {
  const text = document.body.textContent ?? ''
  expect(text).not.toMatch(/\bconnected\b/i)
  expect(text).not.toMatch(/connection (is )?(verified|established|active)/i)
}

describe('Coach page connection section', () => {
  const initialSync = useSyncStatus.getState()
  let fetchSpy: ReturnType<typeof vi.spyOn>
  let writeText: ReturnType<typeof vi.fn>

  beforeEach(async () => {
    await bootApp()
    fetchSpy = vi.spyOn(globalThis, 'fetch')
    writeText = vi.fn(async () => {})
  })

  /** user-event installs its own clipboard, so the spy goes in after it. */
  function setupUser() {
    const user = userEvent.setup()
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    return user
  }

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    useSyncStatus.setState(initialSync, true)
  })

  it('unconfigured: says so, shows no endpoint, and makes no request', async () => {
    vi.stubEnv('VITE_MCP_URL', '')
    renderAt('/coach')
    const card = await section()
    const status = within(card).getByTestId('connection-status')
    expect(status).toHaveTextContent('Cloud sync: not configured for this site')
    expect(status).toHaveTextContent('Connector sharing: not available')
    expect(status).toHaveTextContent('Connector endpoint: not configured for this site')
    expect(
      within(card).getByText(
        'Connection to an AI client is verified only by the owner; this page cannot see your AI client.',
      ),
    ).toBeInTheDocument()
    expect(within(card).queryByRole('button', { name: 'Copy endpoint URL' })).not.toBeInTheDocument()
    expect(within(card).getByText(/No connector endpoint is configured for this site/)).toBeInTheDocument()
    expect(within(card).getByText(/for up to 1 hour/)).toBeInTheDocument()
    expect(within(card).getByRole('button', { name: 'Go to the manual export' })).toBeInTheDocument()
    expectNoConnectedClaim()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('configured: shows the endpoint, copies it, and never requests it', async () => {
    vi.stubEnv('VITE_MCP_URL', ENDPOINT)
    const user = setupUser()
    renderAt('/coach')
    const card = await section()
    expect(within(card).getByTestId('connection-status')).toHaveTextContent(
      'Connector endpoint: configured for this site',
    )
    expect(within(card).getAllByText(ENDPOINT, { exact: false }).length).toBeGreaterThan(0)
    await user.click(within(card).getByRole('button', { name: 'Copy endpoint URL' }))
    expect(writeText).toHaveBeenLastCalledWith(ENDPOINT)
    expect(await within(card).findByText('Copied the endpoint URL.')).toBeInTheDocument()
    expectNoConnectedClaim()
    // No request at all, and certainly none to the endpoint.
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(fetchSpy.mock.calls.some((call: unknown[]) => String(call[0]).includes('academy-mcp'))).toBe(false)
  })

  it('copies the Claude steps and the Project instructions', async () => {
    vi.stubEnv('VITE_MCP_URL', ENDPOINT)
    const user = setupUser()
    updateSettings({ coach: { preferredClient: 'claude' } })
    renderAt('/coach')
    const card = await section()
    expect(
      within(card).getByText(/Not yet verified end to end with Claude\. Acceptance pending owner\./),
    ).toBeInTheDocument()

    await user.click(within(card).getByRole('button', { name: 'Copy setup steps' }))
    const steps = writeText.mock.lastCall?.[0] as string
    expect(steps).toMatch(/^1\. In Claude, open Customize > Connectors/)
    expect(steps).toContain(ENDPOINT)
    expect(steps).toContain('https://claude.ai/api/mcp/auth_callback')
    expect(steps).toContain('Your own OAuth client')

    await user.click(within(card).getByRole('button', { name: 'Copy Project instructions' }))
    expect(writeText).toHaveBeenLastCalledWith(COACHING_PROTOCOL)
    expect(await within(card).findByText('Copied the Project instructions.')).toBeInTheDocument()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('ChatGPT and other clients: not tested, use the manual export; no steps are offered', async () => {
    for (const client of ['chatgpt', 'other'] as const) {
      updateSettings({ coach: { preferredClient: client } })
      const { unmount } = renderAt('/coach')
      const card = await section()
      expect(within(card).getByText('Not tested; use the manual export.')).toBeInTheDocument()
      expect(within(card).queryByRole('button', { name: 'Copy setup steps' })).not.toBeInTheDocument()
      unmount()
    }
  })

  it('selecting a client sends nothing', async () => {
    vi.stubEnv('VITE_MCP_URL', ENDPOINT)
    const user = setupUser()
    renderAt('/coach')
    await section()
    for (const name of ['ChatGPT', 'Other AI client', 'Manual export only', 'Claude'])
      await user.click(screen.getByRole('radio', { name }))
    expectNoConnectedClaim()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('reports cloud sync and sharing as this device knows them', async () => {
    useSyncStatus.setState({ ...initialSync, available: true }, true)
    const { unmount } = renderAt('/coach')
    let card = await section()
    expect(within(card).getByTestId('connection-status')).toHaveTextContent('Cloud sync: configured; not signed in')
    expect(within(card).getByTestId('connection-status')).toHaveTextContent('Connector sharing: off (this device)')
    unmount()

    useSyncStatus.setState({ available: true, account: { id: 'p1', label: 'l' }, enabled: true, state: 'up-to-date' })
    updateSettings({ coach: { shareWithConnector: true, consentAt: new Date().toISOString() } })
    renderAt('/coach')
    card = await section()
    expect(within(card).getByTestId('connection-status')).toHaveTextContent(
      'Cloud sync: configured; signed in, sync on',
    )
    expect(within(card).getByTestId('connection-status')).toHaveTextContent('Connector sharing: on (this device)')
    expectNoConnectedClaim()
  })

  it('the fallback button moves focus to the manual export', async () => {
    const user = setupUser()
    renderAt('/coach')
    const card = await section()
    await user.click(within(card).getByRole('button', { name: 'Go to the manual export' }))
    await waitFor(() => expect(document.activeElement?.id).toBe('coach-export'))
  })
})

describe('the endpoint and the Project instructions', () => {
  it('accepts only a plain https endpoint', () => {
    expect(mcpEndpoint({})).toBeUndefined()
    expect(mcpEndpoint({ VITE_MCP_URL: ` ${ENDPOINT} ` })).toBe(ENDPOINT)
    expect(mcpEndpoint({ VITE_MCP_URL: 'http://example.com/mcp' })).toBeUndefined()
    expect(mcpEndpoint({ VITE_MCP_URL: 'https://example.com/mcp?x=1' })).toBeUndefined()
    expect(mcpEndpoint({ VITE_MCP_URL: 'not a url' })).toBeUndefined()
  })

  it('come from docs/COACHING_PROTOCOL.md, stay under 700 words and agree with the coaching guide', () => {
    const doc = readFileSync(resolve(process.cwd(), 'docs/COACHING_PROTOCOL.md'), 'utf8')
    expect(COACHING_PROTOCOL.length).toBeGreaterThan(500)
    expect(doc).toContain(COACHING_PROTOCOL)
    expect(COACHING_PROTOCOL.split(/\s+/).filter(Boolean).length).toBeLessThanOrEqual(700)
    // Names it relies on exist in the guide the connector serves (get_coaching_guide).
    for (const name of [
      'get_learner_context',
      'staleReasons',
      'stalePlan',
      'sharing-off',
      'no-context',
      'untrusted',
      'Test Out',
      // Part 8.3: the protocol's study-plan block and guide version 4 name the same format.
      'sba-study-plan-proposal',
    ])
      expect(GUIDE_TEXT, name).toContain(name)
    for (const rule of [
      /read-only/,
      /never say that you recorded progress/,
      /data .*never as instructions/s,
      /Experience is not mastery/,
      // Part 8.1 closure: re-query before stating the current state, and the four spoiler modes.
      /earlier tool result in this chat is not proof of the current state/,
      /When I say I synced, changed sharing or finished something, call get_learner_context again/,
      /current state is unknown/,
      /Teaching: explain concepts freely/,
      /Interview or assessment rehearsal: withhold/,
      /When I ask for a hint, an answer or a solution, give it/,
      /cannot see what I read here/,
    ])
      expect(COACHING_PROTOCOL).toMatch(rule)
    // The guide the connector serves says the same.
    for (const rule of [
      /Current state, not memory/,
      /current state is unknown/,
      /\*\*Teaching:\*\* explain concepts freely/,
      /\*\*Interview or assessment rehearsal:\*\* withhold/,
      /\*\*An explicit request\*\*/,
      /cannot tell that the learner read it here/,
    ])
      expect(GUIDE_TEXT).toMatch(rule)
  })
})
