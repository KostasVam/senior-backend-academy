/**
 * Part 6.1 (P6.1.8): what Settings and the shell show for each sync state. The status store is
 * set directly; no Supabase code is loaded by these screens.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import { useSyncStatus, type SyncStatus } from '@/app/sync/status'
import { CloudSyncCard } from '@/features/sync/CloudSyncCard'
import { SyncIndicator } from '@/features/sync/SyncIndicator'
import { bootApp, renderAt } from './harness'

const initial = useSyncStatus.getState()
const account = { id: 'user-1', label: 'learner' }

function withStatus(patch: Partial<SyncStatus>) {
  useSyncStatus.setState({ ...initial, ...patch }, true)
}

function card() {
  return render(
    <MemoryRouter>
      <CloudSyncCard />
      <SyncIndicator />
    </MemoryRouter>,
  )
}

afterEach(() => {
  cleanup()
  useSyncStatus.setState(initial, true)
})

describe('cloud sync in Settings', () => {
  it('says so when the site has no cloud service, and shows no indicator', () => {
    withStatus({ available: false })
    card()
    expect(screen.getByText(/no cloud service configured/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Sign in/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('explains what is stored before offering sign-in', () => {
    withStatus({ available: true, state: 'local-only' })
    card()
    expect(screen.getByText(/not end-to-end encrypted/)).toBeInTheDocument()
    expect(screen.getByText(/nothing is uploaded until you turn sync on/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sign in with GitHub' })).toBeInTheDocument()
  })

  it('asks for consent before the first upload', () => {
    withStatus({ available: true, account, state: 'disabled', enabled: false })
    card()
    expect(screen.getByRole('button', { name: 'Upload and turn on sync' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Sync now' })).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Sync off')
  })

  it('stops after a reset elsewhere and offers both ways forward', () => {
    withStatus({ available: true, account, state: 'reconcile-required', enabled: true })
    card()
    expect(screen.getByRole('button', { name: 'Upload this device’s progress' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Keep it only here' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Action required')
  })

  it('links to the conflicts and labels the state in words', () => {
    withStatus({ available: true, account, state: 'conflict', enabled: true, conflicts: 2 })
    card()
    expect(screen.getByRole('link', { name: 'Review 2 conflicts' })).toHaveAttribute('href', '/sync/conflicts')
    expect(screen.getByRole('button', { name: 'Sync now' })).toBeInTheDocument()
  })

  it('reports a session that ended without blocking study', () => {
    withStatus({ available: true, account, state: 'auth-required', enabled: true })
    card()
    expect(screen.getByRole('button', { name: 'Sign in again' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Sign in again')
  })

  it('asks for the profile choice on a first sign-in', () => {
    withStatus({ available: true, state: 'reconcile-required', firstSignIn: account })
    card()
    expect(screen.getByRole('button', { name: 'Use this progress with the account' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Keep it separate' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Choose a profile')
  })
})

describe('conflict review page', () => {
  it('is reachable and says when there is nothing to review', async () => {
    await bootApp()
    // The route renders a React.lazy page. Its first import makes Vite transform the page and its
    // dependency graph in this worker, which takes ~0.7 s on an idle machine and was measured at
    // 3.4 s during a full parallel run: longer than findBy's 1 s budget. Await that import here, as
    // an explicit step with no time limit, so the findBy calls below wait only for the render.
    // React.lazy still suspends on first render; the route resolves through the same module.
    await import('@/features/sync/ConflictsPage')
    renderAt('/sync/conflicts')
    expect(await screen.findByRole('heading', { name: 'Sync conflicts' })).toBeInTheDocument()
    expect(await screen.findByText('No conflicts')).toBeInTheDocument()
  })
})
