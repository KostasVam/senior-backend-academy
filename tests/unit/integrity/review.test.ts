/**
 * Part 9A, P9A.13: regression tests for the findings of the independent reviewer agents that
 * were confirmed and fixed. Each test names the review finding. Real curriculum items, production
 * functions, synthetic histories; nothing is mocked.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import type { ContentIndex } from '@/content/repository'
import { confidentMistakesByItem, historyByItem } from '@/domain/analytics/selectors'
import { answerCountsByItem, computeConceptEvidence } from '@/domain/concepts/evidence'
import { stepStatus } from '@/domain/concepts/paths'
import { conceptState } from '@/domain/concepts/states'
import { classifyEvidence, evidenceOptions, isConfidentMistake } from '@/domain/evidence/classify'
import { buildIncidentAttempt } from '@/domain/incident/attempt'
import { sessionSummary } from '@/domain/sessions/summary'
import { attemptScore } from '@/domain/scoring'
import type { Attempt } from '@/domain/types'
import { makeAttempt, testContent } from '../../helpers'
import { answer, answers, DAY, demonstrationSet, HOUR, itemsOf, START, view } from '../learners/builder'

let content: ContentIndex
beforeAll(async () => {
  content = await testContent()
})

const options = () => evidenceOptions(content)
const stateAt = (conceptId: string, attempts: Attempt[], now: number) => {
  const c = content.knowledgeById.get(conceptId)!
  return conceptState(c, computeConceptEvidence([c], attempts, now, options()).get(conceptId), { events: [], lessons: [], now })
}

describe('retention after a lapse (assessment semantics #2, learning science #1)', () => {
  it('a correct answer minutes after a wrong one is not retention; the concept must be shown again first', () => {
    const id = 'aggregate'
    const shown = demonstrationSet(content, id)
    const first = answers(content, shown, START)
    expect(stateAt(id, first, START + DAY).state).toBe('demonstrated')
    const unseen = itemsOf(content, id, { automatic: true }).filter((x) => !shown.includes(x))
    expect(unseen.length).toBeGreaterThanOrEqual(2)
    const lapse = answer(content, shown[0]!, START + 8 * DAY, { correct: false })
    const after = answer(content, unseen[0]!, START + 8 * DAY + 5 * 60_000)
    const s = stateAt(id, [...first, lapse, after], START + 8 * DAY + HOUR)
    expect(s.state).not.toBe('retained')
    expect(s.retention).toEqual([])
    // A week after it was shown again, a correct answer on another unseen question is retention.
    const later = answer(content, unseen[1]!, START + 16 * DAY)
    expect(stateAt(id, [...first, lapse, after, later], START + 16 * DAY + HOUR).state).toBe('retained')
  })
})

describe('incidents and confident mistakes (architecture H1 and M1, semantics #5 and #6)', () => {
  const scenario = () => content.incidents.find((i) => i.id === 'incident-hikari-pool-exhaustion')!
  const run = (steps: string[], hypothesisId: string, at = START) =>
    buildIncidentAttempt(
      scenario(),
      { id: 's', startedAt: at - HOUR },
      { steps, hypothesisId, mitigationIds: [], fixIds: [], hypothesisText: '', confidence: 'knew' },
      { attemptId: `inc-${hypothesisId}-${steps.join('-')}-${at}`, time: at, activeMs: 600_000 },
    )

  it('the right root cause found on too little evidence is not a correct diagnosis, and not a confident mistake either', () => {
    const attempt = run(['kafka'], 'tx-external-call')
    const [fact] = classifyEvidence([attempt], options())
    expect(fact!.correct).toBe(false)
    expect(isConfidentMistake(fact!)).toBe(false)
    expect(confidentMistakesByItem([attempt], START + HOUR, options())).toEqual([])
    expect(answerCountsByItem([attempt], START + HOUR, options()).get(attempt.itemId)?.confidentWrong ?? 0).toBe(0)
  })

  it('a wrong root cause given while sure is a confident mistake everywhere', () => {
    const attempt = run(['check-pool', 'check-db', 'trace'], 'pool-too-small')
    expect(confidentMistakesByItem([attempt], START + HOUR, options())).toHaveLength(1)
    expect(answerCountsByItem([attempt], START + HOUR, options()).get(attempt.itemId)?.confidentWrong).toBe(1)
  })

  it('a path step on the incident is judged by the same rule as the concept evidence', () => {
    const attempt = run(['kafka'], 'tx-external-call')
    const history = historyByItem([attempt], options())
    const evidence = { history, conceptEvidence: new Map(), concepts: content.knowledgeById, computedAt: START + HOUR }
    expect(stepStatus({ kind: 'incident', ref: attempt.itemId, why: '' } as never, evidence)).toBe('tried')
  })
})

describe('path practice steps use the evidence classification (architecture M3)', () => {
  it('a hinted correct answer after an independent correct one leaves the step shown', () => {
    const item = itemsOf(content, 'db-connection-pool', { automatic: true })[0]!
    const own = answer(content, item, START)
    const hinted = answer(content, item, START + 3 * DAY, { hints: 1 })
    const history = historyByItem([own, hinted], options())
    expect(history.get(item)!.lastIndependentFact?.attempt.id).toBe(own.id)
    const evidence = { history, conceptEvidence: new Map(), concepts: content.knowledgeById, computedAt: START + 4 * DAY }
    expect(stepStatus({ kind: 'question', ref: item, why: '' } as never, evidence)).toBe('shown')
  })

  it('a hinted correct answer alone does not show the step', () => {
    const item = itemsOf(content, 'db-connection-pool', { automatic: true })[0]!
    const history = historyByItem([answer(content, item, START, { hints: 1 })], options())
    const evidence = { history, conceptEvidence: new Map(), concepts: content.knowledgeById, computedAt: START + DAY }
    expect(stepStatus({ kind: 'question', ref: item, why: '' } as never, evidence)).toBe('tried')
  })
})

describe('Code Lab exercises (semantics #7)', () => {
  const exercise = () => content.exercises[0]!
  const submit = (at: number, o: { solved: boolean; failed: number; code: string }) =>
    makeAttempt({
      itemId: exercise().id,
      itemKind: 'exercise',
      itemRev: exercise().rev,
      answeredAt: at,
      startedAt: at - 10 * 60_000,
      feedbackAt: at,
      response: { code: o.code, failedSubmits: o.failed },
      grading: { kind: 'auto', raw: o.solved ? 1 - 0.15 * o.failed : 0, correct: o.solved },
      confidence: o.solved ? (o.failed === 0 ? 'knew' : 'uncertain') : 'did-not-know',
      revealed: !o.solved,
    })

  it('a solution that passes the tests after one failed submission is correct evidence', () => {
    const [fact] = classifyEvidence([submit(START, { solved: true, failed: 1, code: 'a' })], options())
    expect(fact!.method).toBe('executable')
    expect(fact!.correct).toBe(true)
  })

  it('submitting the same passing code again a day later is not new evidence', () => {
    const facts = classifyEvidence(
      [submit(START, { solved: true, failed: 0, code: 'class A {}' }), submit(START + 2 * DAY, { solved: true, failed: 0, code: ' class A {} ' })],
      options(),
    )
    expect(facts[1]!.assistance).toEqual(['resubmitted'])
    expect(facts[1]!.independent).toBe(false)
    const changed = classifyEvidence(
      [submit(START, { solved: true, failed: 0, code: 'class A {}' }), submit(START + 2 * DAY, { solved: true, failed: 0, code: 'class B {}' })],
      options(),
    )
    expect(changed[1]!.independent).toBe(true)
  })
})

describe('session summary (architecture M5)', () => {
  it('raises a confident mistake only by the shared rule: a self-graded answer is never one', () => {
    const open = content.questions.find((q) => q.interaction === 'open')!.id
    const auto = itemsOf(content, 'db-connection-pool', { automatic: true })[0]!
    const own = [
      answer(content, open, START, { raw: 0.5, extra: { sessionId: 'sum' } }),
      answer(content, auto, START + 60_000, { correct: false, hints: 1, extra: { sessionId: 'sum' } }),
    ]
    const summary = sessionSummary({
      sessionId: 'sum',
      knowledge: content.knowledge,
      knowledgeById: content.knowledgeById,
      lessons: content.lessons,
      questionIds: new Set(content.questionById.keys()),
      attempts: own,
      events: [],
      reviews: new Map(),
      evidenceOptions: options(),
      now: START + HOUR,
    })
    expect(summary.raised.filter((r) => r.reason === 'confident-wrong')).toEqual([])
  })
})

describe('next actions (architecture L2, semantics #8 and #9)', () => {
  it('a confident mistake answered correctly and then wrong again is still unresolved, as in the analytics', () => {
    const id = 'db-connection-pool'
    const item = itemsOf(content, id, { automatic: true })[0]!
    const history = [
      answer(content, item, START, { correct: false, confidence: 'knew' }),
      answer(content, item, START + 2 * DAY),
      answer(content, item, START + 4 * DAY, { correct: false, confidence: 'uncertain' }),
    ]
    const now = START + 5 * DAY
    expect(confidentMistakesByItem(history, now, options()).filter((m) => !m.resolvedSince)).toHaveLength(1)
    expect(view(content, id, history, now).rules).toContain('misconception')
  })

  it('an essential objective that only a Code Lab exercise assesses is named in the next actions', () => {
    const id = 'money-representation'
    const c = content.knowledgeById.get(id)!
    const exerciseOnly = c.objectives.filter(
      (o) =>
        o.relevance === 'essential' &&
        c.assessments.some((m) => m.objective === o.id && m.kind === 'exercise') &&
        !c.assessments.some((m) => m.objective === o.id && m.kind === 'question'),
    )
    expect(exerciseOnly.length).toBeGreaterThan(0)
    const questions = c.assessments.filter((m) => m.kind === 'question').map((m) => m.id)
    const v = view(content, id, answers(content, questions, START), START + DAY)
    expect(v.state.state).toBe('learning')
    expect(v.state.coverage.nextEssential?.id).toBe(exerciseOnly[0]!.id)
    expect(v.rules).toContain('objectives-open')
  })
})

describe('boundaries the tests reviewer found uncovered', () => {
  const incident = (steps: string[]) =>
    makeAttempt({
      itemId: 'inc-x',
      itemKind: 'incident',
      response: { steps },
      grading: { kind: 'blended', raw: 0.6, correct: true },
    })
  const incidentOptions = { incidents: new Map([['inc-x', { keySteps: [['a'], ['b']] }]]) }

  it('an incident with exactly half of its key evidence is a diagnosis; below half it is not', () => {
    expect(classifyEvidence([incident(['a'])], incidentOptions)[0]!.correct).toBe(true)
    expect(classifyEvidence([incident(['c'])], incidentOptions)[0]!.correct).toBe(false)
  })

  it('a revealed design is never correct, whatever its score', () => {
    const design = makeAttempt({ itemId: 'd', itemKind: 'design', grading: { kind: 'blended', raw: 0.95, correct: false }, revealed: true })
    expect(classifyEvidence([design], {})[0]!.correct).toBe(false)
  })

  it('a hint keeps its practice score but makes the answer assisted', () => {
    const item = itemsOf(content, 'db-connection-pool', { automatic: true })[0]!
    const hinted = answer(content, item, START, { hints: 1 })
    expect(attemptScore(hinted)).toBeCloseTo(0.75)
    const [fact] = classifyEvidence([hinted], options())
    expect(fact!.assistance).toEqual(['hint'])
    expect(fact!.independent).toBe(false)
  })
})
