/** Part 5.1 (usability finding U1): the dashboard's plan card starts the next activity in one click. */
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { updateSettings } from '@/app/store'
import { DEFAULT_PLAN_SETTINGS } from '@/domain/types'
import { bootApp, renderAt } from './harness'

describe('the dashboard plan card', () => {
  it('starts the next planned activity directly, and still links to the whole plan', async () => {
    await bootApp()
    updateSettings({ plan: { ...DEFAULT_PLAN_SETTINGS } })
    const user = userEvent.setup()
    const { router } = renderAt('/')
    expect(await screen.findByRole('link', { name: 'See today’s plan' }, { timeout: 5000 })).toHaveAttribute('href', '/plan')
    await user.click(screen.getByRole('link', { name: 'Start' }))
    // The plan page starts the activity and moves on to it, leaving no request in the address.
    await waitFor(() => expect(router.state.location.pathname).not.toMatch(/^\/(plan)?$/), { timeout: 5000 })
    expect(router.state.location.search).not.toContain('start=')
  })
})
