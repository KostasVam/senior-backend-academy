/**
 * Part 9A, P9A.1: the previous review's findings A to H, reproduced against the v3.8.0
 * implementation with production functions and real curriculum items. No logic is mocked.
 *
 * At the baseline every test here asserted the behaviour as found (the defect). Each one was
 * then changed to the expected behaviour in the commit that fixed it; the finding ids (AI-xxx)
 * are those of docs/ASSESSMENT_INTEGRITY_AUDIT.md.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { GOAL_BY_ID } from '@/content/goals'
import type { ContentIndex } from '@/content/repository'
import { confidentMistakesByItem } from '@/domain/analytics/selectors'
import { computeConceptEvidence, evidenceCorrect, hasIndependentSuccess, isConfidentWrong } from '@/domain/concepts/evidence'
import { conceptState } from '@/domain/concepts/states'
import { summarizeChecks, type CheckResult } from '@/domain/lab/checks'
import { buildIncidentAttempt } from '@/domain/incident/attempt'
import { classifyAttempts, isCorrect } from '@/domain/scoring'
import { historyByItem } from '@/domain/analytics/selectors'
import { buildDiagnostic, diagnosticReport } from '@/domain/sessions/diagnostic'
import { createRng } from '@/domain/rng'
import { SEVEN_DAY_EXAMPLE } from '@/domain/studyPlan/examples'
import { learnerFacts } from '@/domain/studyPlan/facts'
import { validateProposal } from '@/domain/studyPlan/validate'
import { DEFAULT_PLAN_SETTINGS, DEFAULT_SETTINGS, type Attempt, type LearningEvent } from '@/domain/types'
import { DAY, HOUR, makeAttempt, T0, testContent } from '../../helpers'

let content: ContentIndex
beforeAll(async () => {
  content = await testContent()
})

const START = T0 + 10 * DAY
const concept = (id: string) => content.knowledgeById.get(id)!
const stateOf = (id: string, attempts: Attempt[], now: number, events: LearningEvent[] = []) =>
  conceptState(concept(id), computeConceptEvidence([concept(id)], attempts, now).get(id), {
    events,
    lessons: content.lessons,
    now,
  })
const at = (itemId: string, when: number, extra: Partial<Attempt> = {}) =>
  makeAttempt({ itemId, answeredAt: when, startedAt: when - 60_000, feedbackAt: when, ...extra })
/** A design attempt as LabPage records it: one blended score, no mode in `context`. */
const design = (itemId: string, when: number, raw: number) =>
  at(itemId, when, { itemKind: 'design', mode: 'lab', grading: { kind: 'blended', raw, correct: false } })

describe('A: Demonstrated without coverage of the essential objectives', () => {
  it('hash-partitioning: two items on one of three essential objectives give Demonstrated', () => {
    // distsys-scaling-001 and sysdesign-scaling-005 both assess hp-remap; hp-ring and hp-skew are untouched.
    const s = stateOf('hash-partitioning', [at('distsys-scaling-001', START), at('sysdesign-scaling-005', START + HOUR)], START + 2 * HOUR)
    expect(s.state).toBe('demonstrated')
    const essential = concept('hash-partitioning').objectives.filter((o) => o.relevance === 'essential')
    expect(essential.map((o) => o.id)).toEqual(['hp-ring', 'hp-remap', 'hp-skew'])
  })

  it('authentication-and-authorization: one of four essential objectives is enough', () => {
    const s = stateOf(
      'authentication-and-authorization',
      [at('security-identity-005', START), at('security-attacks-014', START + HOUR)],
      START + 2 * HOUR,
    )
    expect(s.state).toBe('demonstrated')
  })
})

describe('B: blended scores are treated as automatic evidence', () => {
  it('kafka-partitions-ordering: two design attempts alone, without any automatically graded answer, give Demonstrated', () => {
    const s = stateOf(
      'kafka-partitions-ordering',
      [design('design-vessel-tracking', START, 0.75), design('design-event-driven-ecommerce', START + HOUR, 0.75)],
      START + 2 * HOUR,
    )
    expect(s.state).toBe('demonstrated')
  })

  it('one design attempt is evidence for every concept the design maps to', () => {
    const ids = [...content.knowledgeById.values()]
      .filter((k) => k.assessments.some((m) => m.id === 'design-bank-transfer'))
      .map((k) => k.id)
    expect(ids.length).toBe(4)
    const ev = computeConceptEvidence(ids.map(concept), [design('design-bank-transfer', START, 0.72)], START + HOUR)
    expect(ids.every((id) => hasIndependentSuccess(ev.get(id)))).toBe(true)
  })

  it('overriding every failed structural check turns the automatic fraction into 1', () => {
    const check = (id: string, passed: boolean) =>
      ({ check: { id, severity: 'required', label: id }, passed }) as unknown as CheckResult
    const results = [check('a', true), check('b', false), check('c', false)]
    expect(summarizeChecks(results).fraction).toBeCloseTo(1 / 3)
    expect(summarizeChecks(results, ['b', 'c']).fraction).toBe(1)
  })
})

describe('C: an incident with the wrong root cause counts as correct', () => {
  it('hikari-pool-exhaustion: full investigation, wrong hypothesis, good mitigation and fixes score 0.70', () => {
    const scenario = content.incidents.find((i) => i.id === 'incident-hikari-pool-exhaustion')!
    const attempt = buildIncidentAttempt(
      scenario,
      { id: 's', startedAt: START - HOUR },
      {
        steps: ['check-pool', 'check-db', 'trace'],
        hypothesisId: 'pool-too-small',
        mitigationIds: ['disable-feature'],
        fixIds: ['move-call-out', 'timeouts-breaker', 'leak-detection', 'review-rule'],
        hypothesisText: '',
      },
      { attemptId: 'inc-1', time: START, activeMs: 600_000 },
    )
    expect(attempt.grading).toMatchObject({ kind: 'blended', raw: 0.7, correct: false })
    expect(isCorrect(attempt)).toBe(true)
    expect(evidenceCorrect(attempt)).toBe(true)
    // db-connection-pool maps this incident to dbpool-exhaustion (troubleshooting): it gets a correct answer.
    const ev = computeConceptEvidence([concept('db-connection-pool')], [attempt], START + HOUR).get('db-connection-pool')!
    expect(ev.timeline[0]).toMatchObject({ correct: true, objective: 'dbpool-exhaustion' })
  })
})

describe('D: answers given with hints count as independent', () => {
  it('one hint with "I knew it" scores 0.75 and is independent', () => {
    const a = at('java-contracts-005', START, { hintsUsed: 1 })
    expect(classifyAttempts([a])[0]!.independent).toBe(true)
    expect(evidenceCorrect(a)).toBe(true)
  })

  it('two hinted answers give Demonstrated', () => {
    const s = stateOf(
      'object-equality-hashing',
      [at('java-contracts-001', START, { hintsUsed: 1 }), at('java-contracts-007', START + HOUR, { hintsUsed: 1 })],
      START + 2 * HOUR,
    )
    expect(s.state).toBe('demonstrated')
  })

  it('a correct answer given with two hints and "I knew it" counts as a confident mistake', () => {
    const a = at('java-contracts-005', START, { hintsUsed: 2 })
    expect(a.grading.correct).toBe(true)
    expect(isConfidentWrong(a)).toBe(true)
  })
})

describe('E: specializations and paths use a weaker "shown" than Demonstrated', () => {
  it('one correct answer counts the concept as shown while its state is "learning"', () => {
    const attempts = [at('distsys-scaling-001', START)]
    const ev = computeConceptEvidence([concept('hash-partitioning')], attempts, START + HOUR).get('hash-partitioning')
    expect(hasIndependentSuccess(ev)).toBe(true)
    expect(stateOf('hash-partitioning', attempts, START + HOUR).state).toBe('learning')
  })

  it('a self-rated recall counts as success even when the choice answer was wrong', () => {
    const a = at('distsys-scaling-004', START, {
      grading: { kind: 'auto', raw: 0, correct: false },
      recall: { text: 'x', dontKnow: false, selfRating: 1 },
    } as Partial<Attempt>)
    const ev = computeConceptEvidence([concept('hash-partitioning')], [a], START + HOUR).get('hash-partitioning')
    expect(hasIndependentSuccess(ev)).toBe(true)
  })
})

describe('F: misconceptions', () => {
  it('one later correct answer marks a confident mistake resolved', () => {
    const attempts = [
      at('java-contracts-005', START, { grading: { kind: 'auto', raw: 0, correct: false } }),
      at('java-contracts-005', START + DAY, { startedAt: START + DAY - 60_000 }),
    ]
    const [item] = confidentMistakesByItem(attempts, START + 2 * DAY)
    expect(item?.resolvedSince).toBeDefined()
  })
})

describe('G: the diagnostic samples two or three questions per module', () => {
  it('a 40-question diagnostic asks at most three questions in any module, and reports a module with one correct answer and no gap', () => {
    const plan = buildDiagnostic(content.questions, historyByItem([]), 40, createRng('p9a'), START)
    const perModule = new Map<string, number>()
    for (const id of plan.itemIds) {
      const m = content.questionById.get(id)!.module
      perModule.set(m, (perModule.get(m) ?? 0) + 1)
    }
    expect(Math.max(...perModule.values())).toBeLessThanOrEqual(3)
    const first = plan.itemIds[0]!
    const report = diagnosticReport({ ...plan, itemIds: [first] }, content.questionById, [at(first, START)])
    expect(report.groups[0]).toMatchObject({ asked: 1, correct: 1, gaps: [] })
  })
})

describe('H: study plans and goals', () => {
  it('a prerequisite named as a focus concept is treated as already covered', () => {
    const facts = learnerFacts({
      content,
      attempts: [],
      events: [],
      settings: { ...DEFAULT_SETTINGS, plan: { ...DEFAULT_PLAN_SETTINGS, minutes: 60, goalId: 'java-backend' } },
      now: new Date(2026, 11, 13, 10).getTime(),
      siteCurriculumVersion: '194e9ce00f5b45ec',
    })
    const ctx = { content, facts, goalIds: new Set(GOAL_BY_ID.keys()) }
    const before = validateProposal(SEVEN_DAY_EXAMPLE, ctx).warnings.filter((w) => w.code === 'missing-prerequisite')
    expect(before.length).toBeGreaterThan(0)
    // Every missing prerequisite named as a focus concept silences its warning, with no evidence at all.
    const missingIds = [...content.knowledgeById.values()]
      .filter((k) => before.some((w) => w.message.includes(k.title)))
      .map((k) => k.id)
    const proposal = structuredClone(SEVEN_DAY_EXAMPLE)
    proposal.intent.focusConcepts = [...new Set([...proposal.intent.focusConcepts, ...missingIds])].slice(0, 12)
    const after = validateProposal(proposal, ctx).warnings.filter((w) => w.code === 'missing-prerequisite')
    expect(after.length).toBeLessThan(before.length)
  })

  it('the Cloud and Platform Engineering specialization has no learning goal', () => {
    const s = content.specializations.find((x) => x.id === 'cloud-platform-engineering')!
    expect(s.goalId).toBeUndefined()
  })
})
