import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeAll, describe, expect, it } from 'vitest'
import { flushWrites, useApp } from '@/app/store'
import type { ArchGraph, QuestionOf } from '@/domain/content/schema'
import { IndexedDbAdapter } from '@/domain/persistence/idb'
import { MemoryAdapter } from '@/domain/persistence/memory'
import { OutlineEditor } from '@/features/lab/OutlineEditor'
import { startCustomPractice } from '@/features/session/create'
import { testContent } from '../helpers'
import { bootApp, renderAt } from './harness'

// The first visit of a page imports its lazy route module, which vitest transforms on demand: on a cold
// run that took longer than a findBy wait while the router already showed the next path. Importing the
// pages these flows open once, up front, keeps that transform time out of the assertions.
beforeAll(async () => {
  await Promise.all([
    import('@/features/session/SessionPage'),
    import('@/features/session/ReportPage'),
    import('@/features/diagnostic/DiagnosticPage'),
  ])
}, 60_000)

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const keyedText = (q: QuestionOf<'single'>) => q.options.find((o) => o.id === q.answer)!.text

/** A question whose keyed option is plain text, so its radio can be found by accessible name. */
async function singleQuestion(): Promise<QuestionOf<'single'>> {
  const content = await testContent()
  return content.questions.find(
    (q): q is QuestionOf<'single'> => q.interaction === 'single' && /^[A-Za-z0-9 ,.;:'()-]+$/.test(keyedText(q)),
  )!
}

/** The radio button of the keyed option. */
const keyedRadio = (q: QuestionOf<'single'>) =>
  screen.findByRole('radio', { name: new RegExp(escape(keyedText(q).slice(0, 40))) }, { timeout: 5000 })

describe('practice session', () => {
  it('answers a question, records the attempt with confidence and shows the report', async () => {
    await bootApp()
    const user = userEvent.setup()
    const q = await singleQuestion()
    const started = startCustomPractice('Integration practice', [q.id])
    if (!started.ok) throw new Error(started.reason)
    const { router } = renderAt(`/session/${started.session.id}`)

    await user.click(await keyedRadio(q))
    const check = screen.getByRole('button', { name: 'Check answer' })
    expect(check).toBeDisabled()
    await user.click(screen.getByText('Sure'))
    expect(check).toBeEnabled()
    await user.click(check)

    expect(await screen.findByRole('button', { name: 'Finish session' })).toBeInTheDocument()
    const attempts = useApp.getState().attempts
    expect(attempts).toHaveLength(1)
    expect(attempts[0]).toMatchObject({
      itemId: q.id,
      confidence: 'knew',
      grading: { kind: 'auto', raw: 1, correct: true },
    })

    await user.click(screen.getByRole('button', { name: 'Finish session' }))
    await waitFor(() => expect(router.state.location.pathname).toBe(`/session/${started.session.id}/report`))
    expect(useApp.getState().sessions[started.session.id]?.status).toBe('submitted')
    // The session summary keeps activity, evidence and what comes next apart.
    expect(await screen.findByRole('heading', { name: 'Session summary' })).toBeInTheDocument()
    for (const section of [
      'What you studied',
      'Shown independently',
      'Still uncertain',
      'Misconceptions repaired',
      'Raised for follow-up',
      'Reviews scheduled',
    ])
      expect(screen.getByRole('heading', { name: section })).toBeInTheDocument()
  })

  it('records "show the answer" as revealed with no credit', async () => {
    await bootApp()
    const user = userEvent.setup()
    const q = await singleQuestion()
    const started = startCustomPractice('Reveal', [q.id])
    if (!started.ok) throw new Error(started.reason)
    renderAt(`/session/${started.session.id}`)
    await user.click(await screen.findByRole('button', { name: /show the answer/ }, { timeout: 5000 }))
    await waitFor(() => expect(useApp.getState().attempts).toHaveLength(1))
    expect(useApp.getState().attempts[0]).toMatchObject({ revealed: true, grading: { correct: false } })
  })
})

describe('diagnostic', () => {
  it('starts a 20-question diagnostic and reports unanswered items honestly', async () => {
    await bootApp()
    const user = userEvent.setup()
    const { router } = renderAt('/diagnostic')
    await screen.findByRole('heading', { level: 1 }, { timeout: 5000 })
    await user.click(screen.getByRole('radio', { name: /20/ }))
    await user.click(screen.getByRole('button', { name: /Start/ }))
    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/session\//))
    const session = Object.values(useApp.getState().sessions).find((s) => s.mode === 'diagnostic')!
    expect(session.mode).toBe('diagnostic')
    expect(session.itemIds).toHaveLength(20)
    expect(session.config.feedback).toBe('delayed')

    await user.click(await screen.findByRole('button', { name: 'Submit…' }))
    await user.click(screen.getByRole('button', { name: 'Submit and see the report' }))
    await waitFor(() => expect(router.state.location.pathname).toBe(`/session/${session.id}/report`))
    expect(useApp.getState().sessions[session.id]?.status).toBe('submitted')
    // Nothing was answered, so nothing counts as an attempt.
    expect(useApp.getState().attempts).toHaveLength(0)
  }, 15_000)
})

describe('persistence across reload', () => {
  it('restores attempts, bookmarks and settings from IndexedDB', async () => {
    const name = `reload-${Math.random()}`
    await bootApp(await IndexedDbAdapter.open(name))
    expect(useApp.getState().storage).toBe('indexeddb')
    const q = await singleQuestion()
    const started = startCustomPractice('Persist', [q.id])
    if (!started.ok) throw new Error(started.reason)
    const user = userEvent.setup()
    renderAt(`/session/${started.session.id}`)
    await user.click(await keyedRadio(q))
    await user.click(screen.getByText('Sure'))
    await user.click(screen.getByRole('button', { name: 'Check answer' }))
    await screen.findByRole('button', { name: 'Finish session' })
    await user.click(screen.getByRole('button', { name: /bookmark/i }))
    act(() => flushWrites())
    // Give the IndexedDB transactions a moment to commit.
    await new Promise((r) => setTimeout(r, 50))

    // "Reload": a fresh adapter on the same database and a fresh bootstrap.
    useApp.setState({ attempts: [], sessions: {}, itemState: {} })
    await bootApp(await IndexedDbAdapter.open(name))
    const state = useApp.getState()
    expect(state.attempts.map((a) => a.itemId)).toEqual([q.id])
    expect(state.sessions[started.session.id]).toBeDefined()
    expect(state.itemState[q.id]?.bookmarked).toBe(true)
  })
})

describe('problem reports', () => {
  it('saves a report on a question and lists it under bookmarks', async () => {
    await bootApp()
    const user = userEvent.setup()
    const q = await singleQuestion()
    renderAt(`/question/${q.id}`)
    await user.click(await screen.findByRole('button', { name: 'Report a problem' }, { timeout: 5000 }))
    await user.type(screen.getByLabelText('What looks wrong?'), 'Option b is also defensible.')
    await user.click(screen.getByRole('button', { name: 'Save report' }))
    expect(useApp.getState().itemState[q.id]?.report).toMatchObject({
      text: 'Option b is also defensible.',
      rev: q.rev,
    })
    expect(screen.getByRole('button', { name: 'Problem reported' })).toBeInTheDocument()

    renderAt('/bookmarks')
    await user.click(await screen.findByRole('radio', { name: /Reported \(1\)/ }))
    expect(await screen.findByText('Option b is also defensible.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Copy 1 report as text/ })).toBeInTheDocument()
  })
})

describe('lab outline editor', () => {
  function Harness({ initial, onGraph }: { initial: ArchGraph; onGraph: (g: ArchGraph) => void }) {
    const [graph, setGraph] = useState(initial)
    return (
      <OutlineEditor
        graph={graph}
        onChange={(g) => {
          setGraph(g)
          onGraph(g)
        }}
      />
    )
  }

  it('builds a diagram from the keyboard alone', async () => {
    const user = userEvent.setup()
    let latest: ArchGraph = { nodes: [], edges: [] }
    render(<Harness initial={latest} onGraph={(g) => (latest = g)} />)

    await user.selectOptions(screen.getByRole('combobox', { name: 'Kind of new component' }), 'service')
    await user.type(screen.getByRole('textbox', { name: 'Label of new component' }), 'Orders API')
    await user.click(screen.getByRole('button', { name: 'Add component' }))
    await user.selectOptions(screen.getByRole('combobox', { name: 'Kind of new component' }), 'sql-db')
    await user.type(screen.getByRole('textbox', { name: 'Label of new component' }), 'Orders DB')
    await user.click(screen.getByRole('button', { name: 'Add component' }))
    expect(latest.nodes.map((n) => n.label)).toEqual(['Orders API', 'Orders DB'])

    const connections = screen.getByRole('region', { name: 'Connections' })
    await user.selectOptions(within(connections).getByRole('combobox', { name: 'From' }), latest.nodes[0]!.id)
    await user.selectOptions(within(connections).getByRole('combobox', { name: 'To' }), latest.nodes[1]!.id)
    await user.click(within(connections).getByRole('button', { name: 'Add connection' }))
    expect(latest.edges).toHaveLength(1)
    expect(latest.edges[0]).toMatchObject({ from: latest.nodes[0]!.id, to: latest.nodes[1]!.id })

    fireEvent.change(screen.getByRole('textbox', { name: 'Label of Orders API' }), {
      target: { value: 'Order service' },
    })
    expect(latest.nodes[0]!.label).toBe('Order service')
    await user.click(screen.getByRole('button', { name: 'Remove Orders DB' }))
    expect(latest.nodes).toHaveLength(1)
    expect(latest.edges).toHaveLength(0)
  })
})

describe('lessons', () => {
  const LESSON = 'hash-tables-and-hashmap'

  it('records reading as an event, asks the recall step recall-first and returns to the lesson', async () => {
    await bootApp()
    const user = userEvent.setup()
    const { router } = renderAt(`/lessons/${LESSON}`)

    expect(
      await screen.findByRole('heading', { name: 'What this lesson builds on' }, { timeout: 5000 }),
    ).toBeInTheDocument()
    expect(screen.getAllByText('No evidence yet').length).toBeGreaterThan(0)
    await user.click(screen.getByRole('button', { name: 'Done, next step' }))
    expect(useApp.getState().events.map((e) => [e.type, e.segmentId])).toEqual([
      ['lesson-started', undefined],
      ['segment-completed', 'before-you-start'],
    ])
    // Reading is study activity, never an attempt.
    expect(useApp.getState().attempts).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: /Recall: what the capacity argument means/ }))
    await user.click(await screen.findByRole('button', { name: 'Answer' }))
    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/session\//))

    // Recall first: no options until the learner answers from memory or says they do not know.
    expect(await screen.findByLabelText('Answer from memory first', {}, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.queryAllByRole('radio')).toHaveLength(0)
    await user.type(
      screen.getByLabelText('Answer from memory first'),
      'It is a number of buckets, rounded up to 1,024; one resize at 769.',
    )
    await user.click(screen.getByRole('button', { name: 'Show the options' }))
    await user.click(await screen.findByRole('radio', { name: /doubled to 2,048 when the 769th/ }))
    await user.click(screen.getByText('Sure'))
    await user.click(screen.getByRole('button', { name: 'Check answer' }))

    await waitFor(() => expect(useApp.getState().attempts).toHaveLength(1))
    const attempt = useApp.getState().attempts[0]!
    expect(attempt).toMatchObject({
      itemId: 'collections-map-007',
      context: { lessonId: LESSON, segmentId: 'recall-capacity', stage: 'recall' },
      recall: { dontKnow: false, text: 'It is a number of buckets, rounded up to 1,024; one resize at 769.' },
      grading: { correct: true },
    })
    expect(attempt.recall!.selfRating).toBeUndefined()
    expect(
      useApp.getState().events.some((e) => e.type === 'recall-attempted' && e.itemId === 'collections-map-007'),
    ).toBe(true)

    await user.click(await screen.findByRole('button', { name: 'My recall matched' }))
    await waitFor(() => expect(useApp.getState().attempts[0]!.recall!.selfRating).toBe(1))

    await user.click(screen.getByRole('button', { name: 'Finish session' }))
    await waitFor(() => expect(router.state.location.pathname).toBe(`/lessons/${LESSON}`))
    expect(router.state.location.search).toBe('?segment=recall-capacity')
    expect(await screen.findByText(/1 of 3 checkpoints answered/)).toBeInTheDocument()
  })

  it('shows the objectives beside every step, and bookmarks and annotates the lesson', async () => {
    await bootApp()
    const user = userEvent.setup()
    renderAt(`/lessons/${LESSON}?segment=how-it-works`)
    expect(await screen.findByRole('heading', { name: /^Objectives \(\d+\)$/ }, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Builds on' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Bookmark' }))
    await user.click(screen.getByRole('button', { name: 'Add note' }))
    await user.type(screen.getByLabelText('Personal note'), 'Revisit the treeification threshold.')
    await user.tab()
    expect(useApp.getState().itemState[LESSON]).toMatchObject({
      bookmarked: true,
      note: 'Revisit the treeification threshold.',
    })
    // A bookmark is not study activity and never evidence.
    expect(useApp.getState().events).toHaveLength(0)
    expect(useApp.getState().attempts).toHaveLength(0)

    renderAt('/bookmarks')
    const link = await screen.findByRole('link', { name: 'Hash tables, from buckets to Java HashMap' })
    expect(link).toHaveAttribute('href', expect.stringContaining(`/lessons/${LESSON}`))
  })

  it('records a skip with its reason and never as an attempt', async () => {
    await bootApp()
    const user = userEvent.setup()
    renderAt(`/lessons/${LESSON}?segment=how-it-works`)
    await user.click(await screen.findByRole('button', { name: 'Skip this step' }, { timeout: 5000 }))
    await user.type(screen.getByLabelText('Reason for skipping'), 'Already familiar')
    await user.click(screen.getByRole('button', { name: 'Skip' }))
    const skip = useApp.getState().events.find((e) => e.type === 'activity-skipped')
    expect(skip).toMatchObject({ lessonId: LESSON, segmentId: 'how-it-works', reason: 'Already familiar' })
    expect(useApp.getState().attempts).toHaveLength(0)
  })

  it('switches the depth of an explanation', async () => {
    await bootApp()
    const user = userEvent.setup()
    renderAt(`/lessons/${LESSON}?segment=how-it-works`)
    const foundational = await screen.findByRole('button', { name: 'Foundational explanation' }, { timeout: 5000 })
    expect(foundational).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: 'Mechanism deep dive' }))
    expect(await screen.findByText(/Hash and spread\./)).toBeInTheDocument()
  })
})

describe('concepts and Test Out', () => {
  it('starts a Test Out from a concept page and reports per-concept outcomes', async () => {
    await bootApp()
    const user = userEvent.setup()
    const { router } = renderAt('/concepts/java-hashmap')
    expect(await screen.findByRole('heading', { name: 'What to do next' }, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.getAllByText('No evidence yet').length).toBeGreaterThan(0)
    // No answers yet: the state says so, and every kind of evidence is "not assessed", not failed.
    expect(screen.getAllByText('Not assessed').length).toBeGreaterThan(1)
    expect(screen.getByText(/No independent answer yet\. That says nothing either way/)).toBeInTheDocument()

    await user.click(screen.getAllByRole('button', { name: 'Test out' })[0]!)
    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/session\//))
    const session = Object.values(useApp.getState().sessions).find((s) => s.mode === 'test-out')!
    expect(session).toMatchObject({
      config: { feedback: 'immediate', hintsAllowed: false, params: { testOut: ['java-hashmap'] } },
    })
    expect(session.itemIds.length).toBeGreaterThanOrEqual(2)

    await user.click(await screen.findByRole('button', { name: 'End session' }, { timeout: 5000 }))
    // Ending with questions unanswered asks first.
    expect(await screen.findByText('End this session?')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'End and see the report' }))
    await waitFor(() => expect(router.state.location.pathname).toBe(`/session/${session.id}/report`))
    expect(await screen.findByText('Test Out results')).toBeInTheDocument()
    expect(screen.getByText('Not assessed')).toBeInTheDocument()
  })

  it('records setting a suggestion aside, with its rule and reason', async () => {
    await bootApp()
    const user = userEvent.setup()
    renderAt('/concepts/hash-table')
    await user.click((await screen.findAllByRole('button', { name: 'Not now' }, { timeout: 5000 }))[0]!)
    await user.type(screen.getByLabelText('Reason for setting this aside'), 'Covered at university')
    await user.click(screen.getByRole('button', { name: 'Set aside for a week' }))
    expect(useApp.getState().events.find((e) => e.type === 'recommendation-overridden')).toMatchObject({
      conceptId: 'hash-table',
      rule: 'no-evidence',
      reason: 'Covered at university',
    })
    expect(useApp.getState().attempts).toHaveLength(0)
  })
})

describe('daily plan', () => {
  it('sets up a plan, shows what fits, and records a skip with its reason without creating evidence', async () => {
    await bootApp()
    const user = userEvent.setup()
    renderAt('/plan')
    expect(await screen.findByText('Set up your plan', {}, { timeout: 5000 })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Use these settings' }))
    expect(await screen.findByText('Plan for today · 30 minutes')).toBeInTheDocument()
    expect(useApp.getState().settings.plan).toMatchObject({ minutes: 30, balance: 'balanced' })

    await user.click(screen.getAllByRole('button', { name: 'Skip' })[0]!)
    await user.type(screen.getByLabelText('Reason for skipping'), 'Covered at work')
    await user.click(screen.getByRole('button', { name: 'Skip it today' }))
    const skipped = useApp.getState().events.find((e) => e.type === 'plan-activity-skipped')
    expect(skipped).toMatchObject({ reason: 'Covered at work' })
    expect(skipped!.activity).toBeTruthy()
    expect(await screen.findByText('Skipped')).toBeInTheDocument()
    // Acting on the plan is never an answer.
    expect(useApp.getState().attempts).toHaveLength(0)

    // The dashboard shows the plan's next activity instead of a second, separate suggestion.
    const { unmount } = renderAt('/')
    expect(await screen.findByText(/Today’s plan · 0 of \d+ done/)).toBeInTheDocument()
    expect(screen.queryByText('Suggested next')).not.toBeInTheDocument()
    unmount()

    await user.click(screen.getByRole('button', { name: 'Pause plan' }))
    expect(await screen.findByText(/nothing counts as missed/)).toBeInTheDocument()
    cleanup()
    renderAt('/')
    expect(await screen.findByText('Suggested next')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'daily plan' })).toBeInTheDocument()
  })
})

describe('System Design Studio', () => {
  it('records Studio work in the workspace only: opening and editing creates no attempt and no learning event', async () => {
    const adapter = new MemoryAdapter()
    await bootApp(adapter)
    const user = userEvent.setup()
    renderAt('/lab/design-ticket-booking?stage=assumptions')
    await user.click(await screen.findByRole('button', { name: 'Add an entry' }, { timeout: 5000 }))
    await user.type(screen.getByLabelText('Statement'), 'Half of the demand arrives in the first minute.')
    await user.click(screen.getByRole('button', { name: 'Add to the register' }))
    await user.click(screen.getByRole('radio', { name: 'Interview' }))

    const ws = useApp.getState().designs['design-ticket-booking']!
    expect(ws.studio?.register.map((e) => e.text)).toEqual(['Half of the demand arrives in the first minute.'])
    // Switching after guided work was saved is recorded, so a saved result would say guided.
    expect(ws.studio?.guidanceUsedAt).toBeTypeOf('number')
    expect(useApp.getState().attempts).toEqual([])
    expect(useApp.getState().events).toEqual([])
    flushWrites()
    await waitFor(async () =>
      expect((await adapter.load()).designs.find((d) => d.id === 'design-ticket-booking')?.studio?.mode).toBe(
        'interview',
      ),
    )
    expect((await adapter.load()).attempts).toEqual([])
  })
})
