/**
 * Part 8.3 (P8.3.2): importing, checking, adjusting and adopting a study-plan proposal
 * (scenarios A, B, H and M). Synthetic data; nothing leaves the page.
 */
import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { updateSettings, useApp } from '@/app/store'
import { setClock } from '@/domain/clock'
import { SEVEN_DAY_EXAMPLE } from '@/domain/studyPlan/examples'
import type { Proposal } from '@/domain/studyPlan/schema'
import { DEFAULT_PLAN_SETTINGS } from '@/domain/types'
import goldenV5 from '../fixtures/exports/v5.json'
import { makeAttempt } from '../helpers'
import { bootApp, renderAt } from './harness'

/** Sunday 13 December 2026, 10:00 local: the example starts the next day. */
const NOW = new Date(2026, 11, 13, 10).getTime()

beforeEach(async () => {
  localStorage.clear()
  setClock(() => NOW)
  await bootApp()
  updateSettings({ plan: { ...DEFAULT_PLAN_SETTINGS, minutes: 60, goalId: 'java-backend' } })
})
afterEach(() => setClock(null))

async function paste(user: ReturnType<typeof userEvent.setup>, proposal: unknown) {
  renderAt('/study-plan')
  const box = await screen.findByRole('textbox', { name: 'Proposal (JSON)' }, { timeout: 5000 })
  // Typing 5 KB character by character is slow; a paste is one change.
  fireEvent.change(box, { target: { value: typeof proposal === 'string' ? proposal : JSON.stringify(proposal) } })
  await user.click(screen.getByRole('button', { name: 'Check proposal' }))
}

describe('study plan import', () => {
  it('previews a valid proposal and adopts it only when asked (scenario A)', async () => {
    const user = userEvent.setup()
    const before = useApp.getState()
    await paste(user, SEVEN_DAY_EXAMPLE)
    expect(await screen.findByRole('heading', { name: SEVEN_DAY_EXAMPLE.intent.title })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Effect on Today/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'The coach’s reasoning' })).toBeInTheDocument()
    // Nothing is written by checking.
    expect(useApp.getState().settings.studyPlan).toBeUndefined()

    await user.click(screen.getByRole('button', { name: 'Adopt this plan' }))
    const adopted = useApp.getState().settings.studyPlan
    expect(adopted?.status).toBe('active')
    expect(adopted?.proposalId).toBe(SEVEN_DAY_EXAMPLE.metadata.proposalId)
    expect(adopted?.activities).toHaveLength(SEVEN_DAY_EXAMPLE.activities.length)
    expect(JSON.stringify(adopted)).not.toContain(SEVEN_DAY_EXAMPLE.intent.rationale!)
    // Scenario M: adopting adds no attempt, no event and changes no other setting.
    expect(useApp.getState().attempts).toEqual(before.attempts)
    expect(useApp.getState().events).toEqual(before.events)
    expect(useApp.getState().settings.plan).toEqual(before.settings.plan)
    expect(await screen.findByText(/^Plan adopted\./)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pause plan' })).toBeInTheDocument()
  })

  it('applies the learner’s edits before adopting, checking them again', async () => {
    const user = userEvent.setup()
    await paste(user, SEVEN_DAY_EXAMPLE)
    await screen.findByRole('heading', { name: SEVEN_DAY_EXAMPLE.intent.title })
    const optional = SEVEN_DAY_EXAMPLE.activities.filter((a) => !a.required)
    const firstOptional = [...SEVEN_DAY_EXAMPLE.activities]
      .sort((a, b) => a.order - b.order)
      .findIndex((a) => !a.required)
    await user.click(screen.getByRole('button', { name: `Remove activity ${firstOptional + 1}` }))
    await user.click(screen.getByRole('checkbox', { name: 'Fri' }))
    await user.click(screen.getByRole('button', { name: 'Adopt this plan' }))
    const adopted = useApp.getState().settings.studyPlan!
    expect(adopted.activities).toHaveLength(SEVEN_DAY_EXAMPLE.activities.length - 1)
    expect(adopted.activities.map((a) => a.id)).not.toContain(optional[0]!.id)
    expect(adopted.studyDays).not.toContain('fri')
  })

  it('works offline and for a local-only learner: no request is needed to check or adopt (scenarios Q and R)', async () => {
    const original = globalThis.fetch
    const requests: string[] = []
    globalThis.fetch = ((input: RequestInfo | URL) => {
      requests.push(String(input))
      return Promise.reject(new TypeError('offline'))
    }) as typeof fetch
    try {
      const user = userEvent.setup()
      await paste(user, SEVEN_DAY_EXAMPLE)
      await screen.findByRole('heading', { name: SEVEN_DAY_EXAMPLE.intent.title })
      await user.click(screen.getByRole('button', { name: 'Adopt this plan' }))
      expect(useApp.getState().settings.studyPlan?.status).toBe('active')
      // The only request is the optional curriculum version check, which failed harmlessly.
      expect(requests.every((r) => r.endsWith('coach/version.json'))).toBe(true)
    } finally {
      globalThis.fetch = original
    }
  })

  it('cancelling writes nothing (scenario H)', async () => {
    const user = userEvent.setup()
    const before = structuredClone({ settings: useApp.getState().settings, events: useApp.getState().events })
    await paste(user, SEVEN_DAY_EXAMPLE)
    await screen.findByRole('heading', { name: SEVEN_DAY_EXAMPLE.intent.title })
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(useApp.getState().settings).toEqual(before.settings)
    expect(useApp.getState().events).toEqual(before.events)
    expect(screen.getByRole('textbox', { name: 'Proposal (JSON)' })).toHaveValue('')
  })

  it('names what is wrong, blocks adoption and offers a repair report (scenario B)', async () => {
    const user = userEvent.setup()
    const bad: Proposal = structuredClone(SEVEN_DAY_EXAMPLE)
    bad.activities[1] = { ...bad.activities[1]!, ref: 'lesson:no-such-lesson' }
    await paste(user, bad)
    const alert = await screen.findByText('This proposal cannot be adopted yet')
    expect(alert.closest('[role]') ?? alert.parentElement).toBeTruthy()
    expect(screen.getByText(/no-such-lesson/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Adopt this plan' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Copy the repair report' }))
    const report = within(screen.getByRole('group', { name: 'Copy the repair report' })).getByRole('textbox')
    expect((report as HTMLTextAreaElement).value).toMatch(/no-such-lesson/)
    expect((report as HTMLTextAreaElement).value).toMatch(/search_curriculum/)
    expect(useApp.getState().settings.studyPlan).toBeUndefined()
  })

  it('refuses a progress file and other JSON with a named message', async () => {
    const user = userEvent.setup()
    await paste(user, goldenV5)
    expect(await screen.findByText(/full progress backup, not a study plan/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Adopt this plan' })).toBeDisabled()
    expect(useApp.getState().settings.studyPlan).toBeUndefined()
  })

  it('shows imported text as text: markup in the coach’s words is not rendered', async () => {
    const user = userEvent.setup()
    const p: Proposal = structuredClone(SEVEN_DAY_EXAMPLE)
    p.intent.rationale = '<img src=x onerror="alert(1)"> **bold** <script>alert(2)</script>'
    await paste(user, p)
    await screen.findByRole('heading', { name: SEVEN_DAY_EXAMPLE.intent.title })
    expect(document.querySelector('main img[src="x"], main script')).toBeNull()
    expect(screen.getByText(/onerror="alert\(1\)"/)).toBeInTheDocument()
  })

  it('pausing and resuming changes only the plan; removing asks first', async () => {
    const user = userEvent.setup()
    await paste(user, SEVEN_DAY_EXAMPLE)
    await screen.findByRole('heading', { name: SEVEN_DAY_EXAMPLE.intent.title })
    await user.click(screen.getByRole('button', { name: 'Adopt this plan' }))
    useApp.setState({
      attempts: [makeAttempt({ itemId: 'java-contracts-005', answeredAt: NOW + 1000 })],
    })
    await user.click(await screen.findByRole('button', { name: 'Pause plan' }))
    expect(useApp.getState().settings.studyPlan?.status).toBe('paused')
    await user.click(screen.getByRole('button', { name: 'Resume plan' }))
    expect(useApp.getState().settings.studyPlan?.status).toBe('active')
    await user.click(screen.getByRole('button', { name: 'Remove plan' }))
    expect(useApp.getState().settings.studyPlan).toBeDefined()
    await user.click(
      within(screen.getByRole('group', { name: 'Confirm removal' })).getByRole('button', { name: 'Remove' }),
    )
    expect(useApp.getState().settings.studyPlan).toBeUndefined()
    expect(useApp.getState().attempts).toHaveLength(1)
  })
})

describe('Today with an adopted plan', () => {
  it('shows the plan’s activities, labelled, on a study day', async () => {
    const user = userEvent.setup()
    await paste(user, SEVEN_DAY_EXAMPLE)
    await screen.findByRole('heading', { name: SEVEN_DAY_EXAMPLE.intent.title })
    await user.click(screen.getByRole('button', { name: 'Adopt this plan' }))
    setClock(() => new Date(2026, 11, 14, 10).getTime())
    renderAt('/plan')
    expect((await screen.findAllByText('From your study plan', {}, { timeout: 5000 })).length).toBeGreaterThan(0)
    expect(screen.getByText(/Study plan “.+”, day 1 of 7/)).toBeInTheDocument()
  })
})

describe('the guided Home and the review', () => {
  it('the goal card links to the study plan, and shows an adopted plan by its title', async () => {
    const { resetNavModeCache, setNavMode } = await import('@/app/navMode')
    resetNavModeCache()
    setNavMode('guided')
    const first = renderAt('/')
    expect(
      await screen.findByRole('link', { name: 'Import a plan from your coach' }, { timeout: 5000 }),
    ).toHaveAttribute('href', '/study-plan')
    first.unmount()
    const user = userEvent.setup()
    const page = renderAt('/study-plan')
    fireEvent.change(await screen.findByRole('textbox', { name: 'Proposal (JSON)' }, { timeout: 5000 }), {
      target: { value: JSON.stringify(SEVEN_DAY_EXAMPLE) },
    })
    await user.click(screen.getByRole('button', { name: 'Check proposal' }))
    await user.click(await screen.findByRole('button', { name: 'Adopt this plan' }))
    expect(await screen.findByRole('heading', { name: 'Review so far' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Copy the review for my coach' }))
    const text = within(screen.getByRole('group', { name: 'Copy the review for my coach' })).getByRole('textbox')
    expect((text as HTMLTextAreaElement).value).toMatch(/^Review of my study plan/)
    page.unmount()
    renderAt('/')
    const open = await screen.findByRole('link', { name: 'Open' }, { timeout: 5000 })
    expect(open).toHaveAttribute('href', '/study-plan')
    expect(open.closest('dd')).toHaveTextContent(SEVEN_DAY_EXAMPLE.intent.title)
    resetNavModeCache()
  })
})
