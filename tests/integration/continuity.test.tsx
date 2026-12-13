/** Part 8.2 (P8.2.3): continuity after an activity. */
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { updateSettings, useApp } from '@/app/store'
import { DEFAULT_PLAN_SETTINGS } from '@/domain/types'
import { startCustomPractice } from '@/features/session/create'
import { finishSession } from '@/features/session/engine'
import { Feedback } from '@/ui/question/Feedback'
import { testContent } from '../helpers'
import { bootApp, renderAt } from './harness'

beforeEach(async () => {
  localStorage.clear()
  await bootApp()
})

describe('the end of a lesson', () => {
  it('shows what comes next and, when Today started it, the way back', async () => {
    const content = await testContent()
    const lesson = content.lessons.find((l) => l.segments.at(-1)?.type === 'summary')!
    const last = lesson.segments.at(-1)!
    const user = userEvent.setup()
    const { router } = renderAt(`/lessons/${lesson.id}?segment=${last.id}&from=today`)
    await user.click(await screen.findByRole('button', { name: 'Done' }, { timeout: 5000 }))
    const panel = (await screen.findByRole('heading', { name: 'End of the lesson' })).parentElement!
    expect(within(panel).getByRole('link', { name: 'Back to Today' })).toHaveAttribute('href', '/plan')
    expect(router.state.location.search).toContain('from=today')
  })

  it('offers Today without "Back to" when the lesson was opened directly', async () => {
    const content = await testContent()
    const lesson = content.lessons.find((l) => l.segments.at(-1)?.type === 'summary')!
    const user = userEvent.setup()
    renderAt(`/lessons/${lesson.id}?segment=${lesson.segments.at(-1)!.id}`)
    await user.click(await screen.findByRole('button', { name: 'Done' }, { timeout: 5000 }))
    const panel = (await screen.findByRole('heading', { name: 'End of the lesson' })).parentElement!
    expect(within(panel).queryByRole('link', { name: 'Back to Today' })).not.toBeInTheDocument()
    expect(within(panel).getByRole('link', { name: 'Today' })).toHaveAttribute('href', '/plan')
  })

  it('does not appear before the last step is done', async () => {
    const content = await testContent()
    const lesson = content.lessons.find((l) => l.segments.at(-1)?.type === 'summary')!
    renderAt(`/lessons/${lesson.id}?segment=${lesson.segments.at(-1)!.id}`)
    await screen.findByRole('button', { name: 'Done' }, { timeout: 5000 })
    expect(screen.queryByRole('heading', { name: 'End of the lesson' })).not.toBeInTheDocument()
  })
})

describe('the way back to Today', () => {
  it('marks an activity started from the plan', async () => {
    updateSettings({ plan: { ...DEFAULT_PLAN_SETTINGS } })
    const user = userEvent.setup()
    const { router } = renderAt('/')
    await user.click(await screen.findByRole('link', { name: 'Start' }, { timeout: 5000 }))
    await waitFor(() => expect(router.state.location.pathname).not.toMatch(/^\/(plan)?$/), { timeout: 5000 })
    expect(router.state.location.search).toContain('from=today')
  })

  it('is offered by a session report only when Today started the session', async () => {
    const content = await testContent()
    const r = startCustomPractice(
      'Two questions',
      content.questions.slice(0, 2).map((q) => q.id),
    )
    if (!r.ok) throw new Error(r.reason)
    finishSession(useApp.getState().sessions[r.session.id]!)
    const first = renderAt(`/session/${r.session.id}/report?from=today`)
    expect(await screen.findByRole('link', { name: 'Back to Today' }, { timeout: 5000 })).toHaveAttribute(
      'href',
      '/plan',
    )
    first.unmount()
    renderAt(`/session/${r.session.id}/report`)
    await screen.findByRole('heading', { level: 1 }, { timeout: 5000 })
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'Dashboard' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Back to Today' })).not.toBeInTheDocument()
  })
})

describe('after a wrong answer', () => {
  it('links to where the question’s concept is explained, and says nothing after a correct one', async () => {
    const content = await testContent()
    const q = content.questions.find((x) => content.knowledge.some((c) => c.assessments.some((a) => a.id === x.id)))!
    const outcome = {
      kind: 'auto' as const,
      raw: 0,
      correct: false,
      confidence: 'knew' as const,
      revealed: false,
      hintsUsed: 0,
      score: 0,
    }
    const router = createMemoryRouter([{ path: '/', element: <Feedback question={q} outcome={outcome} /> }])
    const view = render(<RouterProvider router={router} />)
    expect(screen.getByRole('heading', { name: 'Study why' })).toBeInTheDocument()
    expect(
      screen.getAllByRole('link').some((l) => /^\/(lessons|concepts|modules)\//.test(l.getAttribute('href') ?? '')),
    ).toBe(true)
    view.unmount()
    const ok = createMemoryRouter([
      { path: '/', element: <Feedback question={q} outcome={{ ...outcome, raw: 1, correct: true, score: 1 }} /> },
    ])
    render(<RouterProvider router={ok} />)
    expect(screen.queryByRole('heading', { name: 'Study why' })).not.toBeInTheDocument()
  })
})

describe('a visualizer', () => {
  it('starts all its check questions in one session', async () => {
    const content = await testContent()
    const v = content.visualizers.find((x) => x.checks.filter((c) => content.questionById.has(c)).length > 1)!
    const user = userEvent.setup()
    const { router } = renderAt(`/visualizers/${v.id}`)
    await user.click(await screen.findByRole('button', { name: /Answer all \d+ in one session/ }, { timeout: 5000 }))
    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/session\//))
    const id = router.state.location.pathname.split('/')[2]!
    expect(useApp.getState().sessions[id]?.itemIds.sort()).toEqual(
      v.checks.filter((c) => content.questionById.has(c)).sort(),
    )
  })
})

describe('a concept page', () => {
  it('shows the concept’s learning journey', async () => {
    renderAt('/concepts/java-hashmap')
    expect(await screen.findByRole('heading', { name: 'Learning journey' }, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.getAllByText(/^\d+\. (Explanation|Independent retrieval)$/).length).toBeGreaterThan(0)
  })
})
