/** Part 8.2 (P8.2.4): the study bar, the focus layout and lesson resume. */
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { focusLayout, resetFocusCache } from '@/app/focusLayout'
import { recordEvents, useApp } from '@/app/store'
import { startCustomPractice } from '@/features/session/create'
import { event } from '@/features/lessons/helpers'
import { testContent } from '../helpers'
import { bootApp, renderAt } from './harness'

beforeEach(async () => {
  localStorage.clear()
  resetFocusCache()
  await bootApp()
})

async function aLesson() {
  const content = await testContent()
  return content.lessons.find((l) => l.segments.length >= 4)!
}

const currentStep = () =>
  within(screen.getByRole('navigation', { name: 'Lesson steps' }))
    .getAllByRole('button')
    .findIndex((b) => b.getAttribute('aria-current') === 'step')

describe('lesson resume', () => {
  it('opens a lesson that was never started at its first step', async () => {
    const lesson = await aLesson()
    renderAt(`/lessons/${lesson.id}`)
    expect(await screen.findByText(`Step 1 of ${lesson.segments.length}`, {}, { timeout: 5000 })).toBeInTheDocument()
    expect(currentStep()).toBe(0)
  })

  it('resumes a started lesson at its first step not yet done', async () => {
    const lesson = await aLesson()
    recordEvents([
      event('lesson-started', lesson),
      event('segment-completed', lesson, { segmentId: lesson.segments[0]!.id }),
      event('activity-skipped', lesson, { segmentId: lesson.segments[1]!.id }),
    ])
    renderAt(`/lessons/${lesson.id}`)
    await screen.findByRole('navigation', { name: 'Lesson steps' }, { timeout: 5000 })
    expect(currentStep()).toBe(2)
    expect(screen.getByText(/^Step 3 of \d+ · about \d+ min left$/)).toBeInTheDocument()
  })

  it('opens a finished lesson at its last step, and an explicit step as asked', async () => {
    const lesson = await aLesson()
    recordEvents([
      event('lesson-started', lesson),
      ...lesson.segments.map((s) => event('segment-completed', lesson, { segmentId: s.id })),
    ])
    const view = renderAt(`/lessons/${lesson.id}`)
    await screen.findByRole('navigation', { name: 'Lesson steps' }, { timeout: 5000 })
    expect(currentStep()).toBe(lesson.segments.length - 1)
    view.unmount()
    renderAt(`/lessons/${lesson.id}?segment=${lesson.segments[1]!.id}`)
    await screen.findByRole('navigation', { name: 'Lesson steps' }, { timeout: 5000 })
    expect(currentStep()).toBe(1)
  })
})

describe('Exit and Back to Today', () => {
  it('returns to Today when Today started the lesson', async () => {
    const lesson = await aLesson()
    const user = userEvent.setup()
    const { router } = renderAt(`/lessons/${lesson.id}?from=today`)
    const controls = await screen.findByRole('group', { name: 'Study controls' }, { timeout: 5000 })
    expect(within(controls).getByRole('link', { name: 'Back to Today' })).toHaveAttribute('href', '/plan')
    await user.click(within(controls).getByRole('button', { name: 'Exit' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/plan'))
  })

  it('goes to the lesson list from a lesson opened directly, without Back to Today', async () => {
    const lesson = await aLesson()
    const user = userEvent.setup()
    const { router } = renderAt(`/lessons/${lesson.id}`)
    const controls = await screen.findByRole('group', { name: 'Study controls' }, { timeout: 5000 })
    expect(within(controls).queryByRole('link', { name: 'Back to Today' })).not.toBeInTheDocument()
    await user.click(within(controls).getByRole('button', { name: 'Exit' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/lessons'))
  })

  it('leaves a session without submitting it; the session stays open to resume', async () => {
    const content = await testContent()
    const r = startCustomPractice(
      'Two questions',
      content.questions.slice(0, 2).map((q) => q.id),
    )
    if (!r.ok) throw new Error(r.reason)
    const user = userEvent.setup()
    const { router } = renderAt(`/session/${r.session.id}`)
    const controls = await screen.findByRole('group', { name: 'Study controls' }, { timeout: 5000 })
    await user.click(within(controls).getByRole('button', { name: 'Exit' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    expect(useApp.getState().sessions[r.session.id]?.status).toBe('active')
    expect(useApp.getState().attempts).toHaveLength(0)
  })
})

describe('the focus layout', () => {
  it('hides the menu during a lesson, is remembered on the device, and can be turned off', async () => {
    const lesson = await aLesson()
    const user = userEvent.setup()
    const { router } = renderAt(`/lessons/${lesson.id}`)
    const toggle = await screen.findByRole('button', { name: 'Focus' }, { timeout: 5000 })
    expect(toggle).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByRole('button', { name: 'Show menu' })).not.toBeInTheDocument()
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-pressed', 'true')
    expect(focusLayout()).toBe(true)
    expect(localStorage.getItem('sba-focus')).toBe('on')
    expect(screen.getByRole('button', { name: 'Show menu' })).toBeInTheDocument()
    // Search stays reachable without the sidebar.
    expect(screen.getAllByRole('button', { name: 'Search' }).length).toBeGreaterThan(0)

    // Only lessons and sessions are affected.
    await router.navigate('/plan')
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Show menu' })).not.toBeInTheDocument())
    await router.navigate(`/lessons/${lesson.id}`)
    await user.click(await screen.findByRole('button', { name: 'Show menu' }))
    expect(localStorage.getItem('sba-focus')).toBeNull()
    expect(screen.getByRole('button', { name: 'Focus' })).toHaveAttribute('aria-pressed', 'false')
  })
})
