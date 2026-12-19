import { describe, expect, it } from 'vitest'
import { learningEvaluation } from '@/domain/analytics/evaluation'
import type { Attempt, LearningEvent } from '@/domain/types'
import { DAY, HOUR, makeAttempt, T0, testContent } from '../helpers'

const LESSON = 'hash-tables-and-hashmap'
const NOW = T0 + 60 * DAY
const START = T0 + 10 * DAY
const studied: LearningEvent = { id: 'e1', type: 'lesson-started', at: START, lessonId: LESSON }
const wrong = { grading: { kind: 'auto' as const, raw: 0, correct: false } }

async function setup() {
  const content = await testContent()
  const evaluate = (attempts: Attempt[], events: LearningEvent[] = [studied]) =>
    learningEvaluation({ evidenceOptions: {}, concepts: content.knowledge, lessons: content.lessons, attempts, events, now: NOW })
  return { content, evaluate }
}

describe('learning evaluation', () => {
  it('says nothing about a concept no lesson has taught yet', async () => {
    const { evaluate } = await setup()
    const e = evaluate([makeAttempt({ itemId: 'collections-map-001', answeredAt: T0 })], [])
    expect(e.concepts).toEqual([])
    expect(e.phases.before).toEqual({ concepts: 0, answers: 0, correct: 0 })
  })

  it('places answers before, right after and a week after the first lesson activity', async () => {
    const { evaluate } = await setup()
    const e = evaluate([
      makeAttempt({ itemId: 'collections-map-001', answeredAt: START - DAY, ...wrong }),
      makeAttempt({ itemId: 'collections-map-007', answeredAt: START + HOUR }),
      makeAttempt({ itemId: 'collections-map-002', answeredAt: START + 3 * DAY }),
      makeAttempt({ itemId: 'collections-choice-004', answeredAt: START + 8 * DAY }),
    ])
    const hashmap = e.concepts.find((c) => c.concept.id === 'java-hashmap')!
    expect(hashmap.instructedAt).toBe(START)
    expect(hashmap.phases.before).toEqual({ answers: 1, correct: 0 })
    expect(hashmap.phases.after).toEqual({ answers: 1, correct: 1 })
    // Three days later is neither right after nor delayed.
    expect(hashmap.phases.delayed).toEqual({ answers: 1, correct: 1 })
  })

  it('keeps a delayed repeat of a question already seen out of the delayed phase', async () => {
    const { evaluate } = await setup()
    const e = evaluate([
      makeAttempt({ itemId: 'collections-map-001', answeredAt: START + HOUR }),
      makeAttempt({ itemId: 'collections-map-001', answeredAt: START + 10 * DAY }),
    ])
    const hashmap = e.concepts.find((c) => c.concept.id === 'java-hashmap')!
    expect(hashmap.phases.delayed.answers).toBe(0)
    expect(hashmap.repeatedDelayed).toBe(1)
  })

  it('counts a diagnostic answer as before instruction, and a guess as not correct', async () => {
    const { evaluate } = await setup()
    const e = evaluate([
      makeAttempt({ itemId: 'collections-map-001', mode: 'diagnostic', answeredAt: START + 2 * HOUR }),
      makeAttempt({ itemId: 'collections-map-007', answeredAt: START + HOUR, confidence: 'guessed' }),
    ])
    const hashmap = e.concepts.find((c) => c.concept.id === 'java-hashmap')!
    expect(hashmap.phases.before).toEqual({ answers: 1, correct: 1 })
    expect(hashmap.phases.after).toEqual({ answers: 1, correct: 0 })
  })

  it('puts questions registered as transfer evidence in the transfer phase', async () => {
    const { content, evaluate } = await setup()
    const taught = new Set(content.lessonById.get(LESSON)!.objectives.map((o) => o.concept))
    const concept = content.knowledge.find(
      (c) => taught.has(c.id) && c.assessments.some((m) => m.dimensions.includes('transfer')),
    )
    expect(concept, 'the lesson teaches a concept with a transfer item').toBeDefined()
    const transfer = concept!.assessments.find((m) => m.dimensions.includes('transfer'))!
    const e = evaluate([makeAttempt({ itemId: transfer.id, answeredAt: START + HOUR })])
    const line = e.concepts.find((c) => c.concept.id === concept!.id)!
    expect(line.phases.transfer.answers).toBe(1)
    expect(line.phases.after.answers).toBe(0)
  })
})
