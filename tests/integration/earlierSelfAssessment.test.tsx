/**
 * Part 7A: once a scenario has its own judgment and decision criteria, ticks a learner made earlier
 * against the general criteria are still stored and are shown read-only in the results view.
 */
import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useApp } from '@/app/store'
import { emptyStudio } from '@/domain/studio/stages'
import { DECISION_RUBRIC, GENERAL_JUDGMENT } from '@/domain/studio/decisions'
import type { DecisionRecord, DesignWorkspace } from '@/domain/types'
import { emptyGraph } from '@/ui/arch'
import { testContent } from '../helpers'
import { bootApp, renderAt } from './harness'

describe('earlier self-assessment on an enriched scenario', () => {
  it('lists earlier general ticks read-only and keeps them stored unchanged', async () => {
    await bootApp()
    const content = await testContent()
    const scenario = content.designById.get('design-job-scheduler')!
    expect(scenario.studio).toBeDefined()
    const general = GENERAL_JUDGMENT[0]!
    const adr = DECISION_RUBRIC[0]!
    const record: DecisionRecord = {
      id: 'rec-1',
      title: 'Lease store',
      status: 'accepted',
      context: '',
      problem: '',
      constraints: '',
      chosen: '',
      alternatives: '',
      reasoning: '',
      consequences: '',
      risks: '',
      openQuestions: '',
      revisitWhen: '',
      phase: 'baseline',
      createdAt: 1,
      updatedAt: 1,
    }
    const selfAssessment = { [`judgment:${general.id}`]: true, [`adr:rec-1:${adr.id}`]: true }
    const ws: DesignWorkspace = {
      id: scenario.id,
      scenarioId: scenario.id,
      scenarioRev: scenario.rev,
      phase: 'revealed',
      sectionAnswers: {},
      capacityAnswers: {},
      capacityLocked: [],
      graph: emptyGraph(),
      injections: {},
      overriddenChecks: [],
      selfAssessment,
      startedAt: 1,
      updatedAt: 1,
      revealedAt: 1,
      studio: { ...emptyStudio(), decisions: [record] },
    }
    useApp.setState((s) => ({ designs: { ...s.designs, [scenario.id]: ws } }))

    renderAt(`/lab/${scenario.id}?stage=results`)
    const heading = await screen.findByRole('heading', { name: 'Your earlier self-assessment' }, { timeout: 5000 })
    const card = heading.parentElement!
    expect(within(card).getByText(general.text)).toBeInTheDocument()
    expect(within(card).getByText(adr.text)).toBeInTheDocument()
    expect(within(card).queryAllByRole('checkbox')).toHaveLength(0)
    expect(useApp.getState().designs[scenario.id]!.selfAssessment).toEqual(selfAssessment)
  })
})
