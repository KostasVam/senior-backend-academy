/** Part 8.2 (P8.2.2): the optional getting-started guide. */
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { setNavMode, resetNavModeCache } from '@/app/navMode'
import { resetOnboardingCache } from '@/app/onboardingFlag'
import { currentSnapshot, recordAttempts, updateSettings, useApp, writesSettled } from '@/app/store'
import { DEFAULT_PLAN_SETTINGS } from '@/domain/types'
import { makeAttempt } from '../helpers'
import { bootApp, renderAt } from './harness'

beforeEach(async () => {
  localStorage.clear()
  resetNavModeCache()
  resetOnboardingCache()
  await bootApp()
  setNavMode('guided')
})

afterEach(() => {
  localStorage.clear()
  resetNavModeCache()
  resetOnboardingCache()
})

describe('the getting-started guide', () => {
  it('is offered from the Home of a new profile', async () => {
    renderAt('/')
    expect(await screen.findByRole('link', { name: 'Set up your plan' }, { timeout: 5000 })).toHaveAttribute(
      'href',
      '/get-started',
    )
  })

  it('is not offered to an existing learner without a plan, who gets the full form instead', async () => {
    recordAttempts([makeAttempt({ itemId: 'concurrency-jmm-001', answeredAt: Date.now() - 86_400_000 })])
    renderAt('/')
    expect(await screen.findByRole('link', { name: 'Set up your plan' }, { timeout: 5000 })).toHaveAttribute(
      'href',
      '/plan',
    )
  })

  it('saves nothing until the end, and a plan built from the choices at the end', async () => {
    const user = userEvent.setup()
    const { router } = renderAt('/get-started')
    await screen.findByRole('heading', { name: 'Goal' }, { timeout: 5000 })
    await user.selectOptions(screen.getByLabelText(/What are you preparing for/), 'junior-backend')
    await user.click(screen.getByRole('checkbox', { name: /Revisit fundamentals first/ }))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByRole('heading', { name: 'Time' })).toHaveFocus()
    await user.selectOptions(screen.getByLabelText('Study days a week'), '3')
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('checkbox', { name: 'Kafka' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(useApp.getState().settings.plan).toBeUndefined()
    await user.click(screen.getByRole('button', { name: /Follow a knowledge path/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/paths'))
    expect(useApp.getState().settings.plan).toEqual({
      ...DEFAULT_PLAN_SETTINGS,
      goalId: 'junior-backend',
      daysPerWeek: 3,
      priorities: ['kafka'],
      foundations: 'include',
    })
    expect(useApp.getState().settings.plan).not.toHaveProperty('targetRole')
  })

  it('keeps the defaults for skipped steps', async () => {
    const user = userEvent.setup()
    renderAt('/get-started')
    await screen.findByRole('heading', { name: 'Goal' }, { timeout: 5000 })
    for (let i = 0; i < 3; i++) await user.click(screen.getByRole('button', { name: 'Skip this step' }))
    await user.click(screen.getByRole('button', { name: /Just browse/ }))
    await waitFor(() => expect(useApp.getState().settings.plan).toEqual(DEFAULT_PLAN_SETTINGS))
  })

  it('can be closed at any step without saving anything, and is then not offered again', async () => {
    const user = userEvent.setup()
    await writesSettled()
    const before = JSON.stringify(currentSnapshot())
    const { router } = renderAt('/get-started')
    await user.click(await screen.findByRole('button', { name: 'Next' }, { timeout: 5000 }))
    await user.click(screen.getByRole('button', { name: 'Close the guide' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    await writesSettled()
    expect(JSON.stringify(currentSnapshot())).toBe(before)
    expect(localStorage.getItem('sba-onboarding')).toBe('closed')
    expect(await screen.findByRole('link', { name: 'Set up your plan' })).toHaveAttribute('href', '/plan')
  })

  it('never replaces an existing plan', async () => {
    const plan = { ...DEFAULT_PLAN_SETTINGS, minutes: 120, daysPerWeek: 6 }
    updateSettings({ plan })
    renderAt('/get-started')
    expect(await screen.findByText('You already have a plan', {}, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument()
    expect(useApp.getState().settings.plan).toEqual(plan)
  })

  it('stops, without saving, when a plan arrives while it is open', async () => {
    const user = userEvent.setup()
    renderAt('/get-started')
    await screen.findByRole('heading', { name: 'Goal' }, { timeout: 5000 })
    for (let i = 0; i < 3; i++) await user.click(screen.getByRole('button', { name: 'Next' }))
    const synced = { ...DEFAULT_PLAN_SETTINGS, minutes: 90 }
    updateSettings({ plan: synced })
    expect(await screen.findByText('You already have a plan')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Just browse/ })).not.toBeInTheDocument()
    expect(useApp.getState().settings.plan).toEqual(synced)
  })

  it('is linked from Settings while there is no plan', async () => {
    renderAt('/settings')
    expect(
      await screen.findByRole('link', { name: 'Open the getting-started guide' }, { timeout: 5000 }),
    ).toHaveAttribute('href', '/get-started')
  })
})
