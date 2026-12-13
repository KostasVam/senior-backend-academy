/** Part 8.2 (P8.2.1): the guided menu and Home, over the same pages and data. */
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { GUIDED_NAV } from '@/app/nav'
import { resetNavModeCache, setNavMode } from '@/app/navMode'
import { currentSnapshot, saveSession, updateSettings, writesSettled } from '@/app/store'
import { DEFAULT_PLAN_SETTINGS, type SessionRecord } from '@/domain/types'
import { bootApp, renderAt } from './harness'

const INCIDENT = 'incident-redis-cache-stampede'

function incidentRun(): SessionRecord {
  const t = Date.now()
  return {
    id: 'run-1',
    mode: 'incident',
    status: 'active',
    seed: 'seed',
    title: 'Incident run',
    config: { feedback: 'immediate', shuffleOptions: false, hintsAllowed: true, summary: '', params: {} },
    itemIds: [INCIDENT],
    cursor: 0,
    answers: {},
    startedAt: t - 3_600_000,
    updatedAt: t - 60_000,
  }
}

const mainNav = () => screen.getByRole('navigation', { name: 'Main' })

beforeEach(async () => {
  localStorage.clear()
  resetNavModeCache()
  await bootApp()
})

afterEach(() => {
  localStorage.clear()
  resetNavModeCache()
})

describe('the menu choice', () => {
  it('keeps the full menu until the learner chooses, and offers the guided one once', async () => {
    const user = userEvent.setup()
    renderAt('/')
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' }, { timeout: 5000 })).toBeInTheDocument()
    expect(within(mainNav()).getByRole('link', { name: 'Concept Explorer' })).toBeInTheDocument()
    const offer = screen.getByRole('region', { name: 'Guided menu' })
    await user.click(within(offer).getByRole('button', { name: 'Keep the full menu' }))
    expect(screen.queryByRole('region', { name: 'Guided menu' })).not.toBeInTheDocument()
    expect(localStorage.getItem('sba-guided-offer')).toBe('closed')
    expect(localStorage.getItem('sba-nav-mode')).toBeNull()
    expect(within(mainNav()).getByRole('link', { name: 'Concept Explorer' })).toBeInTheDocument()
  })

  it('switches to six guided places and back, on this device only', async () => {
    const user = userEvent.setup()
    renderAt('/')
    await screen.findByRole('heading', { level: 1, name: 'Dashboard' }, { timeout: 5000 })
    await user.click(screen.getByRole('button', { name: 'Try the guided menu' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Home' }, { timeout: 5000 })).toBeInTheDocument()
    const nav = mainNav()
    for (const entry of GUIDED_NAV)
      expect(within(nav).getByRole('link', { name: entry.label })).toHaveAttribute('href', entry.to)
    expect(within(nav).getByRole('link', { name: 'Settings' })).toBeInTheDocument()
    expect(within(nav).queryByRole('link', { name: 'Concept Explorer' })).not.toBeInTheDocument()
    expect(localStorage.getItem('sba-nav-mode')).toBe('guided')
    // Nothing about the menu reaches the learner's data.
    expect(JSON.stringify(currentSnapshot().settings)).not.toMatch(/guided|nav-mode|explore/)

    await user.click(within(nav).getByRole('button', { name: 'Explore everything' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' }, { timeout: 5000 })).toBeInTheDocument()
    expect(within(mainNav()).getByRole('link', { name: 'Concept Explorer' })).toBeInTheDocument()
    expect(localStorage.getItem('sba-nav-mode')).toBe('explore')
  })

  it('highlights the hub of a detail page', async () => {
    setNavMode('guided')
    renderAt(`/incidents/${INCIDENT}`)
    await screen.findByRole('heading', { level: 1 }, { timeout: 5000 })
    expect(within(mainNav()).getByRole('link', { name: 'Practise' })).toHaveAttribute('aria-current', 'page')
    expect(within(mainNav()).getByRole('link', { name: 'Learn' })).not.toHaveAttribute('aria-current')
  })

  it.each([
    ['/learn', 'Learn'],
    ['/practise', 'Practise'],
    ['/assess', 'Assess'],
    ['/progress', 'My Progress'],
    ['/home', 'Home'],
    ['/dashboard', 'Dashboard'],
  ])('%s renders in either menu', async (path, heading) => {
    renderAt(path)
    expect(await screen.findByRole('heading', { level: 1, name: heading }, { timeout: 5000 })).toBeInTheDocument()
    expect(
      screen.queryByText(/Something went wrong on this page|This page could not be loaded/),
    ).not.toBeInTheDocument()
  })
})

describe('the guided Home', () => {
  beforeEach(() => setNavMode('guided'))

  it('offers to set up a plan, or to browse, when there is neither a plan nor unfinished work', async () => {
    renderAt('/')
    expect(
      await screen.findByRole('heading', { name: 'Set up your plan (about a minute)' }, { timeout: 5000 }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Set up your plan' })).toHaveAttribute('href', '/get-started')
    expect(screen.getByRole('link', { name: 'Browse instead' })).toHaveAttribute('href', '/learn')
    expect(screen.queryByText(/%/)).not.toBeInTheDocument()
    expect(screen.queryByText(/streak/i)).not.toBeInTheDocument()
  })

  it('starts the next activity of today’s plan, grouped by purpose with the actions explained', async () => {
    updateSettings({ plan: { ...DEFAULT_PLAN_SETTINGS } })
    renderAt('/')
    const card = (await screen.findByText('Continue learning', {}, { timeout: 5000 })).closest('div')!
    const start = within(card).getByRole('link', { name: /Start|Continue/ })
    expect(start.getAttribute('href')).toMatch(/^\/plan\?start=/)
    expect(screen.getByRole('heading', { name: 'Today’s learning' })).toBeInTheDocument()
    expect(screen.getAllByText(/Replace:/).length).toBeGreaterThan(0)
    expect(screen.getByRole('heading', { name: 'Your goal' })).toBeInTheDocument()
  })

  it('puts recent unfinished work before today’s plan, and resumes an incident run in the incident player', async () => {
    updateSettings({ plan: { ...DEFAULT_PLAN_SETTINGS } })
    saveSession(incidentRun())
    renderAt('/')
    const resume = await screen.findByRole('link', { name: 'Resume' }, { timeout: 5000 })
    expect(resume).toHaveAttribute('href', `/incidents/${INCIDENT}?run=run-1`)
    expect(screen.getByText(/Incident run · last worked on today/)).toBeInTheDocument()
  })

  it('edits the goal with the same form as the Today page, saved to the existing plan settings', async () => {
    const user = userEvent.setup()
    updateSettings({ plan: { ...DEFAULT_PLAN_SETTINGS } })
    renderAt('/')
    await user.click(await screen.findByRole('button', { name: 'Edit' }, { timeout: 5000 }))
    const days = screen.getByLabelText(/days a week/i)
    fireEvent.change(days, { target: { value: '3' } })
    await waitFor(() => expect(currentSnapshot().settings.plan?.daysPerWeek).toBe(3))
  })

  it('shows the AI Coach only to a learner who chose a client, and never says it is connected', async () => {
    renderAt('/')
    await screen.findByRole('heading', { level: 1, name: 'Home' }, { timeout: 5000 })
    expect(screen.queryByRole('heading', { name: 'AI Coach' })).not.toBeInTheDocument()
    updateSettings({ coach: { preferredClient: 'claude' } })
    expect(await screen.findByRole('heading', { name: 'AI Coach' })).toBeInTheDocument()
    expect(screen.getByRole('main').textContent).not.toMatch(/connected/i)
  })

  it('changes nothing in the learner’s data by being visited', async () => {
    updateSettings({ plan: { ...DEFAULT_PLAN_SETTINGS } })
    saveSession(incidentRun())
    await writesSettled()
    const before = JSON.stringify(currentSnapshot())
    renderAt('/')
    await screen.findByRole('link', { name: 'Resume' }, { timeout: 5000 })
    renderAt('/learn')
    renderAt('/progress')
    await writesSettled()
    expect(JSON.stringify(currentSnapshot())).toBe(before)
  })
})

describe('the full menu', () => {
  it('links an incident run in progress to the incident player (regression)', async () => {
    saveSession(incidentRun())
    renderAt('/')
    const link = await screen.findByRole('link', { name: 'Incident run' }, { timeout: 5000 })
    expect(link).toHaveAttribute('href', `/incidents/${INCIDENT}?run=run-1`)
  })

  it('jumps to the visualizers with g then g (regression)', async () => {
    const { router } = renderAt('/')
    await screen.findByRole('heading', { level: 1, name: 'Dashboard' }, { timeout: 5000 })
    fireEvent.keyDown(window, { key: 'g' })
    fireEvent.keyDown(window, { key: 'g' })
    await waitFor(() => expect(router.state.location.pathname).toBe('/visualizers'))
  })
})
