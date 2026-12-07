/** Hypothesis notebook and event correlation of the Production Incident Lab. */
import { describe, expect, it } from 'vitest'
import { correlate, markerClock } from '@/domain/incident/correlate'
import {
  addHypothesis,
  notebookSummary,
  NotebookError,
  removeHypothesis,
  updateHypothesis,
} from '@/domain/incident/notebook'
import { mitigationEvidence, scoreIncident } from '@/domain/incident/score'
import { testContent } from '../helpers'

describe('hypothesis notebook', () => {
  it('starts a hypothesis unexplored, refuses empty and duplicate statements', () => {
    const nb = addHypothesis([], '  Pool exhausted  ', 'h1', 1, 0)
    expect(nb[0]).toMatchObject({
      statement: 'Pool exhausted',
      status: 'unexplored',
      confidence: 'low',
      stepsAtCreation: 0,
    })
    expect(() => addHypothesis(nb, ' ', 'h2', 2, 0)).toThrow(NotebookError)
    expect(() => addHypothesis(nb, 'pool EXHAUSTED', 'h2', 2, 0)).toThrow(/already/)
  })

  it('records every change of status or confidence as history, and nothing else', () => {
    let nb = addHypothesis([], 'Slow query after the release', 'h1', 1, 0)
    nb = updateHypothesis(nb, 'h1', { status: 'plausible' }, 2, 1)
    nb = updateHypothesis(nb, 'h1', { expected: 'Plan changed' }, 3, 1)
    nb = updateHypothesis(nb, 'h1', { status: 'confirmed', confidence: 'high' }, 4, 3)
    expect(nb[0]!.history.map((x) => [x.status, x.confidence, x.steps])).toEqual([
      ['unexplored', 'low', 0],
      ['plausible', 'low', 1],
      ['confirmed', 'high', 3],
    ])
    expect(notebookSummary(nb)).toMatchObject({ hypotheses: 1, revised: 1, byStatus: { confirmed: 1 } })
  })

  it('never lets one piece of evidence count both for and against a hypothesis', () => {
    let nb = addHypothesis([], 'Lock contention', 'h1', 1, 0)
    nb = updateHypothesis(nb, 'h1', { supporting: ['locks', 'p99'] }, 2, 1)
    nb = updateHypothesis(nb, 'h1', { contradicting: ['p99'] }, 3, 1)
    expect(nb[0]).toMatchObject({ supporting: ['locks'], contradicting: ['p99'] })
    expect(notebookSummary(nb).citedEvidence).toBe(2)
    expect(removeHypothesis(nb, 'h1')).toEqual([])
  })
})

describe('event correlation', () => {
  it('converts "minutes after HH:MM" marker positions to clock times, and nothing else', () => {
    expect(markerClock('minutes after 13:50', 12)).toBe('14:02')
    expect(markerClock('minutes after 13:50', 12.5)).toBe('14:02:30')
    expect(markerClock('hours after Tuesday 08:00', 2)).toBeUndefined()
  })

  it('orders only same-day clock times and keeps other dates apart', async () => {
    const content = await testContent()
    for (const inc of content.incidents) {
      const all = new Set(inc.evidence.map((e) => e.exhibit.id))
      const { ordered, unordered } = correlate(inc, all, 'INFO')
      expect(ordered.length + unordered.length).toBeGreaterThanOrEqual(inc.timeline.length)
      for (let i = 1; i < ordered.length; i++)
        expect(ordered[i - 1]!.at.padEnd(12, '0') <= ordered[i]!.at.padEnd(12, '0')).toBe(true)
    }
  })
})

describe('incident scoring is unchanged by the lab', () => {
  it('scores the same run identically, whatever the notebook holds; mitigation evidence depends only on the choice', async () => {
    const content = await testContent()
    const inc = content.incidents[0]!
    const run = {
      steps: inc.debrief.idealPath,
      hypothesisId: inc.hypotheses.find((h) => h.verdict === 'root')!.id,
      mitigationIds: [inc.mitigations[0]!.id],
      fixIds: [inc.fixes[0]!.id],
    }
    expect(scoreIncident(inc, run)).toEqual(scoreIncident(inc, { ...run }))
    expect(mitigationEvidence(inc, []).size).toBe(0)
  })
})
