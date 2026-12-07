/** Studio decision records, the design summary export, and that Studio work never changes the lab score. */
import { describe, expect, it } from 'vitest'
import { scoreLab } from '@/domain/lab/score'
import { addCalc } from '@/domain/studio/capacity'
import {
  addDecision,
  DecisionError,
  decisionEditable,
  emptyDecisionDraft,
  removeDecision,
  supersedeDecision,
  updateDecision,
} from '@/domain/studio/decisions'
import { addStep, addWorkflow, setNodeNote } from '@/domain/studio/diagram'
import { addEntry, setChallenge } from '@/domain/studio/register'
import { emptyStudio } from '@/domain/studio/stages'
import type { DesignWorkspace } from '@/domain/types'
import { buildDesignSummary } from '@/features/lab/studio/summary'
import { testContent } from '../helpers'

const content = await testContent()
const scenario = content.designById.get('design-bank-transfer')!

const ws = (phase: DesignWorkspace['phase'], patch: Partial<DesignWorkspace> = {}): DesignWorkspace => ({
  id: scenario.id,
  scenarioId: scenario.id,
  scenarioRev: scenario.rev,
  phase,
  sectionAnswers: {},
  capacityAnswers: {},
  capacityLocked: [],
  graph: {
    nodes: [
      { id: 'a', kind: 'client', label: 'Mobile app', pos: [0, 0] },
      { id: 's', kind: 'service', label: 'Transfer service', pos: [200, 0] },
      { id: 'd', kind: 'sql-db', label: 'Ledger', pos: [400, 0] },
    ],
    edges: [
      { id: 'e1', from: 'a', to: 's', kind: 'sync', label: 'POST /transfers' },
      { id: 'e2', from: 's', to: 'd', kind: 'sync' },
    ],
  },
  injections: {},
  overriddenChecks: [],
  selfAssessment: {},
  startedAt: 0,
  updatedAt: 0,
  ...patch,
})

const draft = {
  ...emptyDecisionDraft('Outbox or direct publication'),
  chosen: 'Transactional outbox',
  alternatives: 'Publish after commit',
}

describe('decision records', () => {
  it('refuses a record without a title or a chosen approach', () => {
    expect(() => addDecision(emptyStudio(), ws('draft'), { ...draft, title: ' ' }, 'd1', 1)).toThrow(DecisionError)
    expect(() => addDecision(emptyStudio(), ws('draft'), { ...draft, chosen: '' }, 'd1', 1)).toThrow(DecisionError)
  })

  it('makes decisions written before the lock part of the baseline, editable until the lock', () => {
    const s = addDecision(emptyStudio(), ws('draft'), draft, 'd1', 1)
    expect(s.decisions[0]).toMatchObject({ phase: 'baseline', status: 'proposed' })
    expect(decisionEditable(s.decisions[0]!, ws('draft'))).toBe(true)
    expect(decisionEditable(s.decisions[0]!, ws('baseline-locked'))).toBe(false)
    expect(() => updateDecision(s, ws('baseline-locked'), 'd1', { ...draft, chosen: 'Direct' }, 2)).toThrow(/Supersede/)
    expect(() => removeDecision(s, ws('baseline-locked'), 'd1')).toThrow(DecisionError)
    expect(updateDecision(s, ws('draft'), 'd1', { ...draft, status: 'accepted' }, 2).decisions[0]!.status).toBe(
      'accepted',
    )
  })

  it('takes only draft fields from a full record used as a draft, so a revision gets its own id and phase', () => {
    let s = addDecision(emptyStudio(), ws('draft'), draft, 'd1', 1)
    const original = s.decisions[0]!
    s = supersedeDecision(s, ws('baseline-locked'), 'd1', { ...original, status: 'accepted' }, 'd2', 5)
    expect(s.decisions.map((d) => [d.id, d.status, d.phase])).toEqual([
      ['d1', 'superseded', 'baseline'],
      ['d2', 'accepted', 'revision'],
    ])
  })

  it('keeps the original when a locked decision is revised, and links the revision to it', () => {
    const locked = ws('baseline-locked')
    let s = addDecision(emptyStudio(), ws('draft'), draft, 'd1', 1)
    s = supersedeDecision(
      s,
      locked,
      'd1',
      { ...draft, chosen: 'Outbox with a CDC relay' },
      'd2',
      5,
      'duplicate-requests-and-confirmations',
    )
    const [original, revision] = s.decisions
    expect(original).toMatchObject({
      id: 'd1',
      status: 'superseded',
      chosen: 'Transactional outbox',
      phase: 'baseline',
    })
    expect(revision).toMatchObject({
      id: 'd2',
      supersedes: 'd1',
      phase: 'revision',
      chosen: 'Outbox with a CDC relay',
      injectionId: 'duplicate-requests-and-confirmations',
    })
    expect(() => supersedeDecision(s, locked, 'd1', draft, 'd3', 6)).toThrow(/already been superseded/)
    expect(() => removeDecision(s, locked, 'd1')).toThrow(DecisionError)
    // Revisions stay editable until the reveal; after it the design is closed.
    expect(decisionEditable(revision!, locked)).toBe(true)
    expect(decisionEditable(revision!, ws('revealed'))).toBe(false)
    expect(() => addDecision(s, ws('revealed'), draft, 'd4', 7)).toThrow(/revealed/)
    expect(() =>
      supersedeDecision(addDecision(emptyStudio(), ws('draft'), draft, 'x', 1), ws('draft'), 'x', draft, 'y', 2),
    ).toThrow(DecisionError)
  })
})

describe('Studio work and the lab score', () => {
  it('leaves the lab score unchanged whatever is recorded in the Studio and in judgment ticks', () => {
    const base = ws('revealed', { selfAssessment: { 'functional:core': true } })
    let studio = addEntry(
      emptyStudio(),
      { kind: 'assumption', category: 'traffic', text: 'Peak 10×', rationale: '' },
      'r1',
      1,
    )
    studio = addCalc(studio, 'traffic', 'c1', 2)
    studio = addDecision(studio, ws('draft'), draft, 'd1', 3)
    const busy = {
      ...base,
      studio,
      selfAssessment: {
        ...base.selfAssessment,
        'judgment:consistency': true,
        'judgment:failures': true,
        'adr:d1:context': true,
        'decision:x:y': true,
      },
    }
    expect(scoreLab(scenario, busy)).toEqual(scoreLab(scenario, base))
  })
})

describe('design summary', () => {
  it('separates what the scenario states from what the learner wrote, and includes every kind of Studio work', () => {
    let studio = addEntry(
      emptyStudio(),
      {
        kind: 'assumption',
        category: 'traffic',
        text: 'Salary-day peak is ten times the average',
        rationale: 'Headroom',
      },
      'r1',
      1,
    )
    studio = setChallenge(studio, 'given-1', 'Are business accounts included?', 2)
    studio = addCalc(studio, 'traffic', 'c1', 3)
    studio = setNodeNote(studio, 'd', { replication: 'Synchronous standby' })
    studio = addWorkflow(studio, 'w', 'Internal transfer', 4)
    studio = addStep(studio, 'w', 'p', { kind: 'transaction', from: 's', to: 'd', text: 'Debit and credit' }, 5)
    studio = addDecision(studio, ws('draft'), draft, 'd1', 6)
    studio = { ...studio, notes: { invariants: 'Bookings of a transfer sum to zero.' } }
    const md = buildDesignSummary(
      scenario,
      ws('baseline-locked', { studio, sectionAnswers: { functional: 'Internal and external transfers.' } }),
      new Date('2026-12-07T10:00:00Z'),
    )
    expect(md).toContain('# Account-to-account bank transfers: design summary')
    expect(md).toContain('Exported 2026-12-07')
    expect(md).toContain('Stated by the scenario:')
    expect(md).toContain('Challenged: Are business accounts included?')
    expect(md).toContain('**Assumption** (traffic): Salary-day peak is ten times the average')
    expect(md).toContain('not measurements')
    expect(md).toContain('**Peak rate: 6,944 per second**')
    expect(md).toContain('Ledger (SQL database) — replication: Synchronous standby')
    expect(md).toContain('Mobile app → Transfer service: synchronous call (POST /transfers)')
    expect(md).toContain('1. Database transaction: Transfer service → Ledger. Debit and credit')
    expect(md).toContain('Bookings of a transfer sum to zero.')
    expect(md).toContain('### Outbox or direct publication')
    expect(md).toContain('Part of the baseline.')
    expect(md).toContain('Mode: guided. Status: baseline locked.')
  })
})
