/**
 * Part 7B (P7B.2): the leadership rehearsal panel on the incident page. It appears only in the
 * debrief, after the attempt is recorded, because its briefing and references discuss the cause
 * and the fixes. References need the learner's own submission. The work is saved in the incident
 * session state, survives a reload, and never changes the recorded attempt.
 */
import { act, cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { flushWrites, saveSession, useApp } from '@/app/store'
import { leadershipReducer, UPDATE_QUESTIONS, type LeadershipState } from '@/domain/incident/leadership'
import { IndexedDbAdapter } from '@/domain/persistence/idb'
import { startSession } from '@/features/session/engine'
import { testContent } from '../helpers'
import { bootApp, renderAt } from './harness'

const ID = 'incident-retry-storm-cascade'
const content = await testContent()
const lead = content.incidentById.get(ID)!.leadership!

function startRun(phase: string, extra: Record<string, unknown> = {}) {
  const s = startSession({
    mode: 'incident',
    title: 'Retry storm',
    itemIds: [ID],
    config: { feedback: 'delayed', shuffleOptions: true, hintsAllowed: false, summary: 'Incident', params: {} },
    state: {
      phase,
      steps: ['request-rates', 'retry-metrics'],
      hypothesisText: 'Retries multiply the load.',
      hypothesisId: 'retry-amplification',
      mitigationIds: ['shed-load'],
      fixIds: ['retry-budget-one-layer'],
      notes: '',
      notesRubric: {},
      activeMs: 0,
      sideEffects: 'Some users see errors.',
      recovered: 'yes',
      rootCauseGone: 'no',
      confidence: 'knew',
      ...extra,
    },
  })
  if (phase === 'debrief') return saveSession({ ...s, status: 'submitted', submittedAt: s.startedAt })
  return s
}

/** Submitted leadership work, as if it had been written in an earlier version or another device. */
const submitted: LeadershipState = leadershipReducer(
  UPDATE_QUESTIONS.reduce<LeadershipState>(
    (st, q) => leadershipReducer(st, { type: 'update', audience: 'support', field: q.id, value: `${q.label} x` }),
    {},
  ),
  { type: 'submit', at: 1 },
)

/** Text of the incident's leadership block: briefing, references and rubric. */
const leadershipText = [
  lead.priorities.decision,
  ...lead.priorities.options.flatMap((o) => [o.text, o.tradeoff]),
  ...lead.priorities.constraints,
  ...lead.roles.flatMap((r) => [...r.responsibilities, ...r.constraints]),
  ...lead.stakeholders.map((s) => s.needs),
  ...lead.impactData.map((f) => f.label),
  ...lead.escalation.flatMap((e) => [e.when, e.why]),
  ...lead.referenceUpdates.flatMap((u) => [u.whatHappened, u.annotation, ...u.alternatives.map((a) => a.whyWorse)]),
  ...lead.referenceImpact.estimates.map((e) => e.arithmetic),
  ...lead.referenceImpact.assumptions,
  ...lead.rubric.flatMap((c) => [c.criterion, c.looksLike]),
]

const panelTitle = 'Leadership rehearsal (optional)'

describe('leadership rehearsal panel', () => {
  it('puts no leadership text in the page in any phase before the debrief', async () => {
    await bootApp()
    for (const phase of ['investigate', 'diagnose', 'recover']) {
      const s = startRun(phase, { leadership: submitted })
      renderAt(`/incidents/${ID}?run=${s.id}`)
      expect(await screen.findByRole('heading', { level: 1 }, { timeout: 5000 })).toBeInTheDocument()
      if (phase === 'recover') expect(screen.getByRole('heading', { name: 'Verify recovery' })).toBeInTheDocument()
      const text = document.body.textContent ?? ''
      expect(text).not.toContain(panelTitle)
      expect(text).not.toContain('How incident roles work')
      for (const t of leadershipText) expect(text, `${phase}: ${t.slice(0, 50)}`).not.toContain(t)
      cleanup()
    }
  })

  it('records the same attempt through the page with and without leadership input', async () => {
    await bootApp()
    const user = userEvent.setup()
    const runs = [startRun('recover'), startRun('recover', { leadership: submitted })]
    for (const s of runs) {
      renderAt(`/incidents/${ID}?run=${s.id}`)
      await user.click(await screen.findByRole('button', { name: 'Submit and see the debrief' }, { timeout: 5000 }))
      expect(await screen.findByRole('heading', { name: 'Debrief' })).toBeInTheDocument()
      cleanup()
    }
    const attempts = useApp.getState().attempts
    expect(attempts).toHaveLength(2)
    const strip = ({
      id: _i,
      sessionId: _s,
      startedAt: _a,
      answeredAt: _b,
      feedbackAt: _c,
      activeMs: _d,
      ...rest
    }: (typeof attempts)[number]) => rest
    expect(strip(attempts[1]!)).toStrictEqual(strip(attempts[0]!))
    expect(JSON.stringify(attempts)).not.toContain('leadership')
  })

  it('reveals the references only after submission in the debrief, and keeps the work across a reload', async () => {
    const name = `leadership-${Math.random()}`
    await bootApp(await IndexedDbAdapter.open(name))
    const user = userEvent.setup()
    const s = startRun('debrief')
    renderAt(`/incidents/${ID}?run=${s.id}`)
    await screen.findByText(panelTitle, {}, { timeout: 5000 })
    expect(screen.getByText('Rehearsal, not evidence')).toBeInTheDocument()
    expect(screen.getByText('How incident roles work')).toBeInTheDocument()

    expect(screen.queryByRole('heading', { name: 'Reference updates' })).not.toBeInTheDocument()
    expect(screen.queryByText(/Posted at 14:24/)).not.toBeInTheDocument()
    const submit = screen.getByRole('button', { name: 'Submit my leadership work' })
    expect(submit).toBeDisabled()

    await user.selectOptions(screen.getByLabelText('Audience of this update'), 'support')
    const answers: [RegExp, string][] = [
      [/^What happened/, 'Cart and checkout fail since 14:02.'],
      [/^Impact/, 'Most customers cannot check out.'],
      [/^Current state/, 'Stable, not recovering.'],
      [/^What we are doing/, 'Shedding load, then ramping up.'],
      [/^Next update/, '14:40'],
      [/^What we do not know yet/, 'Exact recovery time.'],
    ]
    for (const [label, text] of answers) await user.type(screen.getByLabelText(label), text)
    await user.type(screen.getByLabelText('Who (Incident commander)'), 'Ana')
    expect(screen.getByText(/KB used for this run/)).toBeInTheDocument()
    expect(submit).toBeEnabled()
    await user.click(submit)

    expect(await screen.findByRole('heading', { name: 'Reference updates' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Reference impact estimate' })).toBeInTheDocument()
    expect(screen.getByText(/261,120/)).toBeInTheDocument()
    const rubric = screen.getByRole('heading', { name: /self-assessed, not scored/ }).parentElement!
    const box = within(rubric).getAllByRole('checkbox')[0]!
    await user.click(box)
    expect(box).toBeChecked()

    // The debrief's attempt was recorded before; the leadership work adds none.
    expect(useApp.getState().attempts).toHaveLength(0)

    act(() => flushWrites())
    await new Promise((r) => setTimeout(r, 50))
    cleanup()
    useApp.setState({ attempts: [], sessions: {}, itemState: {} })
    await bootApp(await IndexedDbAdapter.open(name))
    const saved = useApp.getState().sessions[s.id]?.state?.leadership as Record<string, unknown>
    expect(saved).toMatchObject({
      updates: { support: { whatHappened: 'Cart and checkout fail since 14:02.', nextUpdate: '14:40' } },
      roles: { 'incident-commander': { who: 'Ana' } },
      submittedAt: expect.any(Number),
    })
    expect(Object.values(saved.rubric as Record<string, boolean>)).toEqual([true])

    // The reloaded page shows the references straight away.
    renderAt(`/incidents/${ID}?run=${s.id}`)
    expect(await screen.findByRole('heading', { name: 'Reference updates' }, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.getByLabelText(/^What happened/)).toHaveValue('Cart and checkout fail since 14:02.')
  })

  it('loads a run saved before the leadership layer existed', async () => {
    await bootApp()
    const s = startRun('debrief')
    renderAt(`/incidents/${ID}?run=${s.id}`)
    expect(await screen.findByRole('heading', { name: 'Debrief' }, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.getByText(panelTitle)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Reference updates' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Postmortem \(0 of 14 sections\)/ })).toBeInTheDocument()
    expect(screen.getByText('How to analyse causes')).toBeInTheDocument()
  })
})
