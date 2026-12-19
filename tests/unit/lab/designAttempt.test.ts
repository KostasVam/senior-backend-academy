/**
 * Part 9A (P9A.5): a design save keeps when the work was done, and how a re-save behaves in sync.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import type { ContentIndex } from '@/content/repository'
import { buildDesignAttempt } from '@/domain/lab/attempt'
import { scoreLab } from '@/domain/lab/score'
import { parseImport } from '@/domain/persistence/exportImport'
import type { Snapshot } from '@/domain/persistence/adapter'
import { mergeSnapshots3 } from '@/domain/sync/merge'
import { classifyEvidence } from '@/domain/evidence/classify'
import type { Attempt, DesignWorkspace } from '@/domain/types'
import v6 from '../../fixtures/exports/v6.json'
import { DAY, HOUR, T0, testContent } from '../../helpers'

let content: ContentIndex
beforeAll(async () => {
  content = await testContent()
})

const scenario = () => content.designById.get('design-bank-transfer')!
const workspace = (over: Partial<DesignWorkspace> = {}): DesignWorkspace => ({
  id: 'design-bank-transfer',
  scenarioId: 'design-bank-transfer',
  scenarioRev: scenario().rev,
  phase: 'revealed',
  sectionAnswers: {},
  capacityAnswers: {},
  capacityLocked: [],
  graph: { nodes: [], edges: [] } as unknown as DesignWorkspace['graph'],
  injections: {},
  overriddenChecks: [],
  selfAssessment: {},
  startedAt: T0,
  updatedAt: T0,
  revealedAt: T0 + 2 * HOUR,
  studio: { mode: 'interview' } as NonNullable<DesignWorkspace['studio']>,
  ...over,
})
const save = (ws: DesignWorkspace, time: number, previous?: Attempt) =>
  buildDesignAttempt({
    scenario: scenario(),
    ws,
    score: scoreLab(scenario(), ws),
    previous,
    id: 'design-1',
    time,
    judgment: { assessor: 'self', ticked: 0, total: 0 },
    decisions: 0,
  })

describe('design saves', () => {
  it('the first save records the save time; a re-save keeps it and records the update', () => {
    const first = save(workspace(), T0 + 3 * HOUR)
    expect(first).toMatchObject({ answeredAt: T0 + 3 * HOUR, feedbackAt: T0 + 2 * HOUR })
    expect((first.response as { updatedAt?: number }).updatedAt).toBeUndefined()
    const again = save(workspace({ overriddenChecks: ['some-check'] }), T0 + 10 * DAY, first)
    expect(again).toMatchObject({ id: first.id, answeredAt: first.answeredAt, feedbackAt: first.feedbackAt })
    expect((again.response as { updatedAt?: number }).updatedAt).toBe(T0 + 10 * DAY)
  })

  it('a re-save that changes the verdict for evidence is a new attempt dated now, and a repeat (P9A.13 review)', () => {
    const first = save(workspace(), T0 + 3 * HOUR)
    // The first save as a design that counted as correct; the re-save scores below the threshold.
    const counted = { ...first, grading: { ...first.grading, raw: 0.95 } }
    const again = buildDesignAttempt({
      scenario: scenario(),
      ws: workspace(),
      score: scoreLab(scenario(), workspace()),
      previous: counted,
      id: 'design-2',
      time: T0 + 10 * DAY,
      judgment: { assessor: 'self', ticked: 0, total: 0 },
      decisions: 0,
    })
    expect(again).toMatchObject({ id: 'design-2', answeredAt: T0 + 10 * DAY, feedbackAt: T0 + 10 * DAY })
    const facts = classifyEvidence([counted, again], {})
    expect(facts[0]!.correct).toBe(true)
    expect(facts[1]!.correct).toBe(false)
    // Started before the earlier feedback: a repeat, never independent evidence.
    expect(facts[1]!.assistance).toContain('repeat')
    // A stale revision is a new attempt too.
    const stale = save(workspace(), T0 + 10 * DAY, { ...first, itemRev: first.itemRev + 1 })
    expect(stale.answeredAt).toBe(T0 + 10 * DAY)
  })

  it('a re-save ten days later is not a later, delayed answer for the evidence model', () => {
    const first = save(workspace(), T0 + 3 * HOUR)
    const again = save(workspace(), T0 + 10 * DAY, first)
    const [fact] = classifyEvidence([again], {})
    expect(fact!.attempt.answeredAt).toBe(T0 + 3 * HOUR)
  })

  it('records the Studio mode as assistance: guided work is assisted, interview work is not', () => {
    const interview = classifyEvidence([save(workspace(), T0 + 3 * HOUR)], {})[0]!
    expect(interview.independent).toBe(true)
    const guided = classifyEvidence([save(workspace({ studio: { mode: 'guided' } as NonNullable<DesignWorkspace['studio']> }), T0 + 3 * HOUR)], {})[0]!
    expect(guided.assistance).toEqual(['guided'])
  })
})

describe('a re-saved design in sync', () => {
  const golden = (): Snapshot => structuredClone(parseImport(JSON.stringify(v6)).snapshot)
  const withAttempt = (s: Snapshot, a: Attempt): Snapshot => ({ ...s, attempts: [...s.attempts, a] })

  it('merges a re-save made on one device without a conflict', () => {
    const first = save(workspace(), T0 + 3 * HOUR)
    const base = withAttempt(golden(), first)
    const local = withAttempt(golden(), save(workspace(), T0 + DAY, first))
    const remote = withAttempt(golden(), first)
    const result = mergeSnapshots3({ base, local, remote })
    expect(result.conflicts).toEqual([])
    const merged = result.snapshot.attempts.find((a) => a.id === first.id)!
    expect(merged.answeredAt).toBe(first.answeredAt)
    expect((merged.response as { updatedAt?: number }).updatedAt).toBe(T0 + DAY)
  })

  it('raises an integrity conflict, for the learner to resolve, when two devices re-save differently', () => {
    const first = save(workspace(), T0 + 3 * HOUR)
    const base = withAttempt(golden(), first)
    const local = withAttempt(golden(), save(workspace(), T0 + DAY, first))
    const remote = withAttempt(golden(), save(workspace(), T0 + 2 * DAY, first))
    const result = mergeSnapshots3({ base, local, remote })
    expect(result.conflicts.map((c) => [c.kind, c.reason])).toEqual([['attempt', 'integrity']])
  })
})
