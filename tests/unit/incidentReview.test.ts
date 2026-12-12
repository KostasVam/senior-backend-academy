/** Incident review: alternative paths in scoring, judgment rubrics and the postmortem. */
import { describe, expect, it } from 'vitest'
import type { IncidentScenario } from '@/domain/content/schema'
import {
  buildPostmortemMarkdown,
  CORE_POSTMORTEM_FIELDS,
  GENERAL_INCIDENT_RUBRIC,
  judgmentTally,
  rubricFor,
} from '@/domain/incident/review'
import { scoreIncident } from '@/domain/incident/score'
import { testContent } from '../helpers'

const content = await testContent()

describe('alternative investigation paths', () => {
  it('leaves every existing incident scored as before: a key step counts only when taken', () => {
    for (const inc of content.incidents) {
      const run = { steps: inc.steps.map((s) => s.id).filter((_, i) => i % 2 === 0), mitigationIds: [], fixIds: [] }
      const takenKeys = inc.steps.filter((s) => s.value === 'key' && run.steps.includes(s.id)).length
      if (inc.steps.some((s) => s.substitutes)) continue
      expect(scoreIncident(inc, run).keyStepsTaken).toBe(takenKeys)
    }
  })

  it('counts a substituting step as covering its key step, so a sound alternative route is not penalised', () => {
    const base = content.incidents[0]!
    const key = base.steps.find((s) => s.value === 'key')!
    const other = base.steps.find((s) => s.value === 'supporting' || s.value === 'low')!
    const inc: IncidentScenario = {
      ...base,
      steps: base.steps.map((s) => (s.id === other.id ? { ...s, value: 'supporting', substitutes: key.id } : s)),
    }
    const viaKey = scoreIncident(inc, { steps: [key.id], mitigationIds: [], fixIds: [] })
    const viaAlternative = scoreIncident(inc, { steps: [other.id], mitigationIds: [], fixIds: [] })
    expect(viaAlternative.keyStepsTaken).toBe(1)
    expect(viaAlternative.keyStepsTaken).toBe(viaKey.keyStepsTaken)
    // Taking both does not count the key step twice.
    expect(scoreIncident(inc, { steps: [key.id, other.id], mitigationIds: [], fixIds: [] }).keyStepsTaken).toBe(1)
  })
})

describe('judgment and postmortem', () => {
  const inc = content.incidents[0]!

  it('uses the general rubric without lab criteria, and the status-update checklist for communication', () => {
    const plain: IncidentScenario = { ...inc }
    delete (plain as { lab?: unknown }).lab
    expect(rubricFor(plain, 'evidence')).toBe(GENERAL_INCIDENT_RUBRIC.evidence)
    expect(rubricFor(plain, 'communication')).toBe(plain.notesRubric)
  })

  it('tallies ticked weight per judgment dimension from prefixed keys', () => {
    const plain: IncidentScenario = { ...inc }
    delete (plain as { lab?: unknown }).lab
    const tally = judgmentTally(plain, {
      'reasoning:mechanism': true,
      'recovery:signals': true,
      'evidence:specific': false,
    })
    expect(tally.find((t) => t.dim === 'reasoning')).toEqual({ dim: 'reasoning', ticked: 3, total: 6 })
    expect(tally.find((t) => t.dim === 'recovery')!.ticked).toBe(2)
    expect(tally.find((t) => t.dim === 'evidence')!.ticked).toBe(0)
  })

  it('exports every postmortem section, marking empty ones, as a fictional practice document', () => {
    const md = buildPostmortemMarkdown(
      inc,
      { summary: 'Checkout failed for 40 minutes.', contributing: 'No timeout on the partner call.' },
      new Date('2026-12-08T09:00:00Z'),
    )
    expect(md).toContain(`# Postmortem: ${inc.title}`)
    expect(md).toContain('fictional incident')
    expect(md).toContain('Exported 2026-12-08')
    expect(md).toContain('## Contributing factors\n\nNo timeout on the partner call.')
    // Optional causal-analysis sections (Part 7B) appear only when written.
    expect(md.match(/^## /gm)).toHaveLength(CORE_POSTMORTEM_FIELDS.length)
    expect(md).toContain('## Detection\n\n_Not written._')
  })
})
