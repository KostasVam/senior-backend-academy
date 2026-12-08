/** System Design Studio: the workflow map, the requirements register and the mode rules. */
import { describe, expect, it } from 'vitest'
import { SECTION_KEYS } from '@/domain/content/schema'
import {
  addEntry,
  RegisterError,
  reviseEntry,
  scenarioStatements,
  setChallenge,
  setEntryStatus,
  statementInView,
} from '@/domain/studio/register'
import {
  emptyStudio,
  recordedMode,
  STAGE_BY_ID,
  STAGES,
  stageOfSection,
  stageHasInput,
  stageTouched,
  switchMode,
} from '@/domain/studio/stages'
import type { DesignWorkspace } from '@/domain/types'
import { testContent } from '../helpers'

const content = await testContent()

const workspace = (scenarioId: string, patch: Partial<DesignWorkspace> = {}): DesignWorkspace => ({
  id: scenarioId,
  scenarioId,
  scenarioRev: 1,
  phase: 'draft',
  sectionAnswers: {},
  capacityAnswers: {},
  capacityLocked: [],
  graph: { nodes: [], edges: [] },
  injections: {},
  overriddenChecks: [],
  selfAssessment: {},
  startedAt: 0,
  updatedAt: 0,
  ...patch,
})

describe('Studio workflow stages', () => {
  it('has the eighteen stages of the workflow, each id unique', () => {
    expect(STAGES).toHaveLength(18)
    expect(new Set(STAGES.map((s) => s.id)).size).toBe(18)
  })

  it('places every lab section in exactly one stage', () => {
    for (const k of SECTION_KEYS)
      expect(
        STAGES.filter((s) => s.sections.includes(k)),
        k,
      ).toHaveLength(1)
    expect(stageOfSection('workload').id).toBe('assumptions')
  })

  it('gives every stage something to work on, and a label to every notes box', () => {
    for (const s of STAGES) {
      expect(s.sections.length + s.panels.length, s.id).toBeGreaterThan(0)
      if (s.panels.includes('notes')) expect(s.notesLabel, s.id).toBeTruthy()
      if (s.panels.includes('register')) expect(s.register, s.id).toBeDefined()
    }
  })

  it('marks a stage as written only when something was written for it', () => {
    const scenario = content.designs[0]!
    const invariants = STAGE_BY_ID.get('invariants')!
    const constraints = STAGE_BY_ID.get('constraints')!
    const fresh = workspace(scenario.id)
    expect(stageTouched(scenario, fresh, invariants)).toBe(false)
    expect(stageTouched(scenario, fresh, constraints)).toBe(false)
    const studio = { ...emptyStudio(), notes: { invariants: 'Balances never go negative.' } }
    expect(stageTouched(scenario, workspace(scenario.id, { studio }), invariants)).toBe(true)
    const withConstraint = addEntry(
      emptyStudio(),
      { kind: 'constraint', category: 'cost', text: 'One region only', rationale: '' },
      'c1',
      5,
    )
    expect(stageTouched(scenario, workspace(scenario.id, { studio: withConstraint }), constraints)).toBe(true)
    // A withdrawn entry no longer counts.
    const withdrawn = setEntryStatus(withConstraint, 'c1', 'withdrawn', 6)
    expect(stageTouched(scenario, workspace(scenario.id, { studio: withdrawn }), constraints)).toBe(false)
  })

  it('does not count a stage that is only read as written (usability finding U15)', () => {
    const problem = STAGE_BY_ID.get('problem')!
    const readOnly = content.designs.find((d) => d.sections.problem.prompts.length === 0)!
    expect(stageHasInput(readOnly, problem)).toBe(false)
    expect(stageTouched(readOnly, workspace(readOnly.id), problem)).toBe(false)
    expect(stageHasInput(readOnly, STAGE_BY_ID.get('functional')!)).toBe(true)
  })
})

describe('requirements register', () => {
  const draft = {
    kind: 'assumption' as const,
    category: 'traffic' as const,
    text: ' Peak is 8x average ',
    rationale: 'Stated for salary days',
  }

  it('adds trimmed entries and refuses empty statements and duplicate ids', () => {
    const s = addEntry(emptyStudio(), draft, 'a1', 10)
    expect(s.register[0]).toMatchObject({
      id: 'a1',
      text: 'Peak is 8x average',
      status: 'active',
      history: [],
      createdAt: 10,
      updatedAt: 10,
    })
    expect(() => addEntry(s, { ...draft, text: '   ' }, 'a2', 11)).toThrow(RegisterError)
    expect(() => addEntry(s, draft, 'a1', 11)).toThrow(RegisterError)
  })

  it('keeps the earlier wording when an entry is revised, and only then', () => {
    let s = addEntry(emptyStudio(), draft, 'a1', 10)
    s = reviseEntry(s, 'a1', { ...draft, text: 'Peak is 10x average' }, 20)
    expect(s.register[0]!.text).toBe('Peak is 10x average')
    expect(s.register[0]!.history).toEqual([
      { text: 'Peak is 8x average', rationale: 'Stated for salary days', at: 10 },
    ])
    // Changing only the area is not a new wording.
    s = reviseEntry(s, 'a1', { ...draft, text: 'Peak is 10x average', category: 'other' }, 30)
    expect(s.register[0]!.history).toHaveLength(1)
    expect(s.register[0]!.category).toBe('other')
    expect(() => reviseEntry(s, 'missing', draft, 40)).toThrow(RegisterError)
  })

  it('withdraws and restores without losing the entry', () => {
    let s = addEntry(emptyStudio(), draft, 'a1', 10)
    s = setEntryStatus(s, 'a1', 'withdrawn', 20)
    expect(s.register[0]!.status).toBe('withdrawn')
    s = setEntryStatus(s, 'a1', 'active', 30)
    expect(s.register[0]).toMatchObject({ status: 'active', text: 'Peak is 8x average', updatedAt: 30 })
  })

  it('records a challenge to a scenario statement without changing the statement, and clears it with an empty note', () => {
    const scenario = content.designs[0]!
    const before = scenarioStatements(scenario)
    let s = setChallenge(emptyStudio(), before[0]!.id, '  Is this the peak or the average?  ', 50)
    expect(s.challenges[before[0]!.id]).toEqual({ note: 'Is this the peak or the average?', at: 50 })
    expect(scenarioStatements(scenario)).toEqual(before)
    s = setChallenge(s, before[0]!.id, '', 60)
    expect(s.challenges).toEqual({})
  })

  it('derives scenario statements from every scenario’s capacity givens, with unique ids', () => {
    for (const scenario of content.designs) {
      const statements = scenarioStatements(scenario)
      expect(statements.filter((s) => s.origin === 'givens')).toHaveLength(scenario.capacity.givens.length)
      expect(new Set(statements.map((s) => s.id)).size, scenario.id).toBe(statements.length)
      // Givens are assumptions the scenario states; they appear in the assumptions stage.
      const view = STAGE_BY_ID.get('assumptions')!.register!
      expect(statements.filter((s) => s.origin === 'givens').every((s) => statementInView(view, s))).toBe(true)
    }
  })
})

describe('guided and interview modes', () => {
  it('counts interview mode as unaided only when chosen on a fresh workspace and never left', () => {
    const fresh = switchMode(emptyStudio(), 'interview', 100, true)
    expect(fresh).toMatchObject({ mode: 'interview', interviewStartedAt: 100 })
    expect(fresh.guidanceUsedAt).toBeUndefined()
    expect(recordedMode(workspace('x', { studio: fresh }))).toBe('interview')

    const back = switchMode(fresh, 'guided', 200, false)
    expect(back.guidanceUsedAt).toBe(200)
    const again = switchMode(back, 'interview', 300, false)
    expect(again.interviewStartedAt).toBe(100)
    expect(recordedMode(workspace('x', { studio: again }))).toBe('guided')

    // Switching a workspace that already had guided work recorded is not unaided either.
    const late = switchMode(emptyStudio(), 'interview', 400, false)
    expect(recordedMode(workspace('x', { studio: late }))).toBe('guided')
  })

  it('treats a workspace written before version 4 as guided', () => {
    expect(recordedMode(workspace('x'))).toBe('guided')
  })
})
