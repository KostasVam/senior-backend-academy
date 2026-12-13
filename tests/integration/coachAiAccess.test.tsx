/**
 * Part 8.1 closure: "AI access and privacy" on the Coach page, and src/app/coach/grants.ts.
 *
 * - grants.ts keeps only a client's name, id and grant time; turns every failure into a fixed reason;
 *   and passes no user id (the server derives the user from the first-party session).
 * - The card fetches nothing until asked; revoking needs an explicit confirmation; sharing is stopped
 *   first by default; each step's outcome is reported on its own; sharing is never turned back on.
 *
 * The real Auth endpoints are exercised with real OAuth sessions in tests/cloud/coachAuth.test.ts.
 */
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  GRANT_FAILURE_TEXT,
  listAuthorizedClients,
  revokeAuthorizedClient,
  type GrantsApi,
  type ListResult,
  type RevokeResult,
} from '@/app/coach/grants'
import { useSyncStatus } from '@/app/sync/status'
import { AiAccess, type AiAccessDeps } from '@/features/coach/AiAccess'

const CLIENT = '1ef06ec6-7a6d-4e9d-9890-275047ac9015'
const GRANT = {
  client: {
    client_id: CLIENT,
    client_name: 'Claude',
    client_uri: 'https://claude.ai',
    logo_uri: 'https://example.test/logo.png',
  },
  scopes: ['openid', 'email'],
  granted_at: '2026-12-13T00:59:00Z',
}

function api(over: Partial<GrantsApi> = {}): GrantsApi & { calls: unknown[] } {
  const calls: unknown[] = []
  return {
    calls,
    listGrants: async () => {
      calls.push('list')
      return { data: [GRANT], error: null }
    },
    revokeGrant: async (options) => {
      calls.push(options)
      return { error: null }
    },
    ...over,
  }
}

describe('grants.ts', () => {
  it('keeps only the name, the id and the grant time of each client', async () => {
    const r = await listAuthorizedClients(api())
    expect(r).toEqual({ ok: true, clients: [{ clientId: CLIENT, name: 'Claude', grantedAt: '2026-12-13T00:59:00Z' }] })
  })

  it('reads the shape the Auth server actually sends, { id, name }', async () => {
    const data = [{ client: { id: CLIENT, name: 'Claude' }, scopes: ['email'], granted_at: '2026-12-13T00:59:00Z' }]
    const r = await listAuthorizedClients(api({ listGrants: async () => ({ data, error: null }) }))
    expect(r).toEqual({ ok: true, clients: [{ clientId: CLIENT, name: 'Claude', grantedAt: '2026-12-13T00:59:00Z' }] })
  })

  it('drops malformed grants, cuts long names and names a nameless client', async () => {
    const data = [
      { client: { client_id: 'bad id with spaces' } },
      { client: {} },
      null,
      { client: { client_id: 'c2', client_name: 'x'.repeat(500) }, granted_at: 'not a date' },
      { client: { client_id: 'c3', client_name: '   ' } },
    ]
    const r = await listAuthorizedClients(api({ listGrants: async () => ({ data, error: null }) }))
    expect(r).toEqual({
      ok: true,
      clients: [
        { clientId: 'c2', name: 'x'.repeat(80) },
        { clientId: 'c3', name: 'Unnamed client' },
      ],
    })
  })

  it('turns every failure into a fixed reason, and never throws', async () => {
    const cases: [Partial<GrantsApi>, string][] = [
      [{ listGrants: async () => ({ data: null, error: { name: 'AuthSessionMissingError' } }) }, 'signed-out'],
      [{ listGrants: async () => ({ data: null, error: { status: 403 } }) }, 'signed-out'],
      [{ listGrants: async () => ({ data: null, error: { status: 404 } }) }, 'not-available'],
      [{ listGrants: async () => ({ data: null, error: { status: 500 } }) }, 'failed'],
      [{ listGrants: async () => ({ data: { not: 'a list' }, error: null }) }, 'failed'],
      [{ listGrants: () => Promise.reject(new Error('network')) }, 'failed'],
    ]
    for (const [over, reason] of cases) expect(await listAuthorizedClients(api(over))).toEqual({ ok: false, reason })
    expect(await revokeAuthorizedClient(CLIENT, api({ revokeGrant: () => Promise.reject(new Error('x')) }))).toEqual({
      ok: false,
      reason: 'failed',
    })
    expect(
      await revokeAuthorizedClient(CLIENT, api({ revokeGrant: async () => ({ error: { status: 401 } }) })),
    ).toEqual({
      ok: false,
      reason: 'signed-out',
    })
    for (const reason of ['signed-out', 'not-available', 'failed'] as const)
      expect(GRANT_FAILURE_TEXT[reason]).not.toMatch(/token|secret/i)
  })

  it('revokes by client id only: no user id is ever sent, and a malformed id is refused locally', async () => {
    const a = api()
    expect(await revokeAuthorizedClient(CLIENT, a)).toEqual({ ok: true })
    expect(a.calls).toEqual([{ clientId: CLIENT }])
    const b = api()
    expect(await revokeAuthorizedClient('x&user_id=someone-else', b)).toEqual({ ok: false, reason: 'failed' })
    expect(b.calls).toEqual([])
  })
})

describe('AI access and privacy card', () => {
  const initial = useSyncStatus.getState()
  let log: string[]
  let listed: ListResult
  let revoked: RevokeResult
  let stopped: boolean

  const deps = (): AiAccessDeps => ({
    list: async () => {
      log.push('list')
      return listed
    },
    revoke: async (id) => {
      log.push(`revoke:${id}`)
      if (revoked.ok) listed = { ok: true, clients: [] }
      return revoked
    },
    stopSharing: async () => {
      log.push('stop-sharing')
      return stopped
    },
  })

  beforeEach(() => {
    log = []
    listed = { ok: true, clients: [{ clientId: CLIENT, name: 'Claude', grantedAt: '2026-12-13T00:59:00Z' }] }
    revoked = { ok: true }
    stopped = true
    useSyncStatus.setState({ ...initial, available: true, account: { id: 'u1', label: 'me' } }, true)
  })
  afterEach(() => useSyncStatus.setState(initial, true))

  it('fetches nothing until asked, then lists clients by name without ids or tokens', async () => {
    render(<AiAccess deps={deps()} />)
    expect(screen.getByText(/Sharing and authorization are separate/)).toBeInTheDocument()
    expect(screen.getByText(/for up to an hour/)).toBeInTheDocument()
    expect(log).toEqual([])
    await userEvent.click(screen.getByRole('button', { name: 'Show authorized AI clients' }))
    const list = await screen.findByRole('list', { name: 'Authorized AI clients' })
    expect(within(list).getByText('Claude')).toBeInTheDocument()
    expect(document.body.textContent).not.toContain(CLIENT)
    expect(log).toEqual(['list'])
  })

  it('asks for confirmation; Cancel revokes nothing', async () => {
    render(<AiAccess deps={deps()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Show authorized AI clients' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Revoke…' }))
    const dialog = screen.getByRole('dialog', { name: 'Revoke Claude' })
    expect(within(dialog).getByRole('checkbox', { name: /Stop sharing first/ })).toBeChecked()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(log).toEqual(['list'])
  })

  it('stops sharing first, then revokes, reports both, and lists the client as gone', async () => {
    render(<AiAccess deps={deps()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Show authorized AI clients' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Revoke…' }))
    await userEvent.click(screen.getByRole('button', { name: 'Revoke access' }))
    const outcome = await screen.findByTestId('ai-access-outcome')
    expect(outcome).toHaveTextContent('Sharing is off and the stored summary was deleted.')
    expect(outcome).toHaveTextContent(/can no longer renew its access.*up to an hour, with nothing left to read/)
    expect(log).toEqual(['list', 'stop-sharing', `revoke:${CLIENT}`, 'list'])
    expect(await screen.findByTestId('ai-access-empty')).toBeInTheDocument()
  })

  it('can revoke without stopping sharing, and then does not claim nothing is readable', async () => {
    render(<AiAccess deps={deps()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Show authorized AI clients' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Revoke…' }))
    await userEvent.click(screen.getByRole('checkbox', { name: /Stop sharing first/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Revoke access' }))
    const outcome = await screen.findByTestId('ai-access-outcome')
    expect(outcome).not.toHaveTextContent(/nothing left to read|summary was deleted/)
    expect(log).toEqual(['list', `revoke:${CLIENT}`, 'list'])
  })

  it('reports partial failures honestly: summary not deleted, or grant not revoked', async () => {
    stopped = false
    revoked = { ok: false, reason: 'failed' }
    render(<AiAccess deps={deps()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Show authorized AI clients' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Revoke…' }))
    await userEvent.click(screen.getByRole('button', { name: 'Revoke access' }))
    const outcome = await screen.findByTestId('ai-access-outcome')
    expect(outcome).toHaveTextContent('the stored summary could not be deleted yet')
    expect(outcome).toHaveTextContent(`Claude was not revoked: ${GRANT_FAILURE_TEXT.failed}`)
    expect(outcome).not.toHaveTextContent(/can no longer renew/)
    // Not revoked, so the list is not refreshed and still shows the client.
    expect(log).toEqual(['list', 'stop-sharing', `revoke:${CLIENT}`])
    expect(screen.getByText('Claude')).toBeInTheDocument()
  })

  it('shows a fixed message when the list cannot be read', async () => {
    listed = { ok: false, reason: 'signed-out' }
    render(<AiAccess deps={deps()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Show authorized AI clients' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(GRANT_FAILURE_TEXT['signed-out'])
  })

  it('offers nothing while signed out or without cloud sync', async () => {
    const { account: _account, ...signedOut } = initial
    useSyncStatus.setState({ ...signedOut, available: true }, true)
    const { unmount } = render(<AiAccess deps={deps()} />)
    expect(screen.queryByRole('button', { name: 'Show authorized AI clients' })).toBeNull()
    expect(screen.getByText('Sign in to see the AI clients you authorized.')).toBeInTheDocument()
    unmount()
    useSyncStatus.setState({ ...initial, available: false }, true)
    render(<AiAccess deps={deps()} />)
    expect(screen.queryByRole('button', { name: 'Show authorized AI clients' })).toBeNull()
    await waitFor(() => expect(log).toEqual([]))
  })
})

// A stray real request would fail loudly here: the default deps import supabase-js only on demand.
vi.mock('@/app/sync/auth', () => ({
  authClient: () => {
    throw new Error('no real auth client in this test')
  },
}))
