/**
 * Part 9A (P9A.2): the per-attempt evidence classification, row by row of the decision tables in
 * docs/LEARNING_EVIDENCE_MODEL.md.
 */
import { describe, expect, it } from 'vitest'
import {
  classifyEvidence,
  correctFor,
  DEMONSTRATED_SCORE,
  designEvidenceScore,
  designMode,
  isConfidentMistake,
  methodOf,
} from '@/domain/evidence/classify'
import { INDEPENDENCE_WINDOW_MS } from '@/domain/constants'
import type { Attempt } from '@/domain/types'
import { DAY, HOUR, makeAttempt, T0 } from '../../helpers'

const at = (itemId: string, when: number, extra: Partial<Attempt> = {}) =>
  makeAttempt({ itemId, answeredAt: when, startedAt: when - 60_000, feedbackAt: when, ...extra })
const wrong = { grading: { kind: 'auto' as const, raw: 0, correct: false } }
const one = (a: Attempt) => classifyEvidence([a], {})[0]!

describe('method', () => {
  it('tells automatic, executable, self-assessed, design and incident apart', () => {
    expect(methodOf(at('q', T0))).toBe('automatic')
    expect(methodOf(at('q', T0, { grading: { kind: 'self', raw: 1, correct: false } }))).toBe('self')
    expect(methodOf(at('e', T0, { itemKind: 'exercise' }))).toBe('executable')
    expect(methodOf(at('d', T0, { itemKind: 'design', grading: { kind: 'blended', raw: 1, correct: false } }))).toBe('design')
    expect(methodOf(at('i', T0, { itemKind: 'incident', grading: { kind: 'blended', raw: 1, correct: true } }))).toBe('incident')
  })

  it('counts only automatic and executable answers as automatic', () => {
    expect(one(at('q', T0)).automatic).toBe(true)
    expect(one(at('e', T0, { itemKind: 'exercise' })).automatic).toBe(true)
    expect(one(at('d', T0, { itemKind: 'design', grading: { kind: 'blended', raw: 1, correct: false } })).automatic).toBe(false)
    expect(one(at('i', T0, { itemKind: 'incident', grading: { kind: 'blended', raw: 1, correct: true } })).automatic).toBe(false)
  })
})

describe('assistance', () => {
  it('records a hint, guided practice, guided Studio work and incident starters', () => {
    expect(one(at('q', T0, { hintsUsed: 1 })).assistance).toEqual(['hint'])
    expect(one(at('q', T0, { context: { lessonId: 'l', segmentId: 's', stage: 'guided' } })).assistance).toEqual(['guided'])
    const guidedDesign = at('d', T0, {
      itemKind: 'design',
      grading: { kind: 'blended', raw: 1, correct: false },
      response: { studioMode: 'guided' },
    })
    expect(one(guidedDesign).assistance).toEqual(['guided'])
    const starters = at('i', T0, {
      itemKind: 'incident',
      grading: { kind: 'blended', raw: 1, correct: true },
      response: { startersShown: true },
    })
    expect(one(starters).assistance).toEqual(['starters'])
  })

  it('reports the mode of a design saved before it was recorded as unknown, without guessing', () => {
    const old = at('d', T0, { itemKind: 'design', grading: { kind: 'blended', raw: 1, correct: false }, response: {} })
    expect(designMode(old)).toBe('unknown')
    expect(one(old)).toMatchObject({ assistanceUnknown: true, independent: true })
  })

  it('marks a repeat within 18 hours of feedback on the same item, and only on that item', () => {
    const first = at('q', T0)
    const repeat = at('q', T0 + HOUR)
    const other = at('q2', T0 + HOUR)
    // The window runs from the latest feedback on the item, here the repeat's.
    const later = at('q', T0 + HOUR + INDEPENDENCE_WINDOW_MS + 2 * 60_000)
    const facts = classifyEvidence([first, repeat, other, later], {})
    expect(facts.map((f) => f.assistance)).toEqual([[], ['repeat'], [], []])
    expect(facts.map((f) => f.first)).toEqual([true, false, true, false])
  })
})

describe('correct', () => {
  it('needs a score of at least 0.7 after confidence and hints; a guess never reaches it', () => {
    expect(correctFor(at('q', T0), {})).toBe(true)
    expect(correctFor(at('q', T0, { confidence: 'uncertain' }), {})).toBe(true)
    expect(correctFor(at('q', T0, { confidence: 'guessed' }), {})).toBe(false)
    expect(correctFor(at('q', T0, { revealed: true }), {})).toBe(false)
    expect(DEMONSTRATED_SCORE).toBe(0.7)
  })

  it('judges a design by its score with overrides counted as failed checks', () => {
    const checklist = { fraction: 1, requiredPassed: 1, requiredTotal: 1, antiPatternsAvoided: 0, antiPatternsTotal: 0 }
    const d = (overriddenChecks: string[]) =>
      at('d', T0, {
        itemKind: 'design',
        grading: { kind: 'blended', raw: 0.72, correct: false },
        response: { checklist, overriddenChecks },
      })
    expect(designEvidenceScore(d([]))).toBe(0.72)
    // One override: the checklist is 1 of 2 instead of 1, so the automatic part loses a quarter.
    expect(designEvidenceScore(d(['x']))).toBeCloseTo(0.72 - 0.2 * 0.5)
    expect(correctFor(d(['x']), {})).toBe(false)
  })

  it('judges an incident by its diagnosis, not its aggregate score', () => {
    const incident = (correct: boolean, steps: string[]) =>
      at('i', T0, { itemKind: 'incident', grading: { kind: 'blended', raw: 0.9, correct }, response: { steps } })
    const incidents = new Map([['i', { keySteps: [['a'], ['b', 'b2'], ['c']] }]])
    expect(correctFor(incident(false, ['a', 'b', 'c']), { incidents })).toBe(false)
    expect(correctFor(incident(true, ['a', 'b2']), { incidents })).toBe(true)
    expect(correctFor(incident(true, ['a']), { incidents })).toBe(false)
    // Without the scenario, the diagnosis alone decides.
    expect(correctFor(incident(true, []), {})).toBe(true)
  })
})

describe('confident mistakes', () => {
  it('is an independent wrong answer given with "I knew it"', () => {
    expect(classifyEvidence([at('q', T0, wrong)], {}).filter(isConfidentMistake)).toHaveLength(1)
    expect(classifyEvidence([at('q', T0, { ...wrong, confidence: 'uncertain' })], {}).filter(isConfidentMistake)).toHaveLength(0)
  })

  it('is never a correct answer, an assisted answer, a revealed one or a self-assessed one', () => {
    const cases = [
      at('q', T0, { hintsUsed: 2 }),
      at('q', T0, { ...wrong, hintsUsed: 1 }),
      at('q', T0, { ...wrong, revealed: true }),
      at('q', T0, { grading: { kind: 'self', raw: 0, correct: false } }),
    ]
    for (const a of cases) expect(isConfidentMistake(one(a))).toBe(false)
  })

  it('counts a wrong incident diagnosis made with confidence', () => {
    const i = at('i', T0, { itemKind: 'incident', grading: { kind: 'blended', raw: 0.7, correct: false } })
    expect(isConfidentMistake(one(i))).toBe(true)
  })

  it('does not change with unrelated answers on other items', () => {
    const base = [at('q', T0, wrong)]
    const noise = [at('x', T0 + DAY), at('y', T0 + 2 * DAY, wrong)]
    const mine = (list: Attempt[]) => classifyEvidence(list, {}).filter((f) => f.attempt.itemId === 'q').map(isConfidentMistake)
    expect(mine([...base, ...noise])).toEqual(mine(base))
  })
})
