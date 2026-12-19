import { describe, expect, it } from 'vitest'
import { summarize } from '@/domain/analytics/selectors'
import { computeConceptEvidence } from '@/domain/concepts/evidence'
import { conceptActions } from '@/domain/concepts/next'
import { conceptState, REVIEW_AFTER_MS, REVIEW_AFTER_RETAINED_MS } from '@/domain/concepts/states'
import { buildTestOut, RETENTION_GAP_MS } from '@/domain/concepts/testOut'
import type { Concept } from '@/domain/content/knowledge'
import { parseImport } from '@/domain/persistence/exportImport'
import { createRng } from '@/domain/rng'
import type { Attempt, LearningEvent } from '@/domain/types'
import golden from '../fixtures/exports/v1.json'
import { DAY, HOUR, makeAttempt, T0, testContent } from '../helpers'

const wrong = { grading: { kind: 'auto' as const, raw: 0, correct: false } }
const self = { grading: { kind: 'self' as const, raw: 1, correct: false } }
const START = T0 + 10 * DAY
const HASH_LESSON = 'hash-tables-and-hashmap'

async function setup() {
  const content = await testContent()
  const state = (concept: Concept, attempts: Attempt[], now: number, events: LearningEvent[] = []) =>
    conceptState(concept, computeConceptEvidence([concept], attempts, now, {}).get(concept.id), {
      events,
      lessons: content.lessons,
      now,
    })
  // java-hashmap maps collections-map-001 and -007 (recognition, mechanism) and -002 (mechanism).
  return { content, state, hashmap: content.knowledgeById.get('java-hashmap')! }
}

const at = (itemId: string, when: number, extra: Partial<Attempt> = {}) =>
  makeAttempt({ itemId, answeredAt: when, startedAt: when - 60_000, ...extra })

describe('concept states', () => {
  it('reports no evidence as not assessed, never as failure', async () => {
    const { state, hashmap } = await setup()
    const s = state(hashmap, [], START)
    expect(s.state).toBe('not-assessed')
    expect(s.reason).toMatch(/nothing either way/)
    expect(Object.values(s.dimensions).every((d) => d.state === 'not-assessed')).toBe(true)
  })

  it('keeps guided practice apart: assisted answers give "learning", never demonstrated', async () => {
    const { state, hashmap } = await setup()
    const guided = { context: { lessonId: HASH_LESSON, segmentId: 'g', stage: 'guided' as const } }
    const attempts = [at('collections-map-001', START, guided), at('collections-map-002', START + HOUR, guided)]
    const s = state(hashmap, attempts, START + 2 * HOUR)
    expect(s).toMatchObject({ state: 'learning', enoughEvidence: false })
    expect(s.dimensions.mechanism?.state).toBe('learning')
  })

  it('does not call one correct choice answer demonstrated', async () => {
    const { state, hashmap } = await setup()
    const s = state(hashmap, [at('collections-map-001', START)], START + HOUR)
    expect(s).toMatchObject({ state: 'learning', enoughEvidence: false })
    expect(s.reason).toMatch(/One correct question/)
    expect(s.dimensions.recognition?.state).toBe('not-enough-evidence')
  })

  it('does not let repeating one easy question establish competence', async () => {
    const { state, hashmap } = await setup()
    const repeats = [0, 2, 4, 6, 8].map((d) => at('collections-map-001', START + d * DAY))
    const s = state(hashmap, repeats, START + 9 * DAY)
    expect(s.state).toBe('learning')
    // Never demonstrated, so there is nothing for a later answer to have retained.
    expect(s.retention).toEqual([])
  })

  it('does not count a correct guess as understanding', async () => {
    const { state, hashmap } = await setup()
    const guesses = [
      at('collections-map-001', START, { confidence: 'guessed' }),
      at('collections-map-002', START + HOUR, { confidence: 'guessed' }),
    ]
    expect(state(hashmap, guesses, START + 2 * HOUR).state).toBe('needs-practice')
  })

  it('needs more than recognition, and one automatically graded answer', async () => {
    const { state, hashmap } = await setup()
    const recognitionOnly: Concept = {
      ...hashmap,
      id: 'recog',
      assessments: hashmap.assessments.map((m) => ({ ...m, dimensions: ['recognition'] })),
    }
    const two = [at('collections-map-001', START), at('collections-map-007', START + HOUR)]
    expect(state(recognitionOnly, two, START + 2 * HOUR).reason).toMatch(/recognised an option/)
    const selfOnly = [
      at('collections-map-001', START, self),
      at('collections-choice-004', START + HOUR / 2, self),
      at('collections-map-002', START + HOUR, self),
    ]
    // Each self-assessed answer scores 0.85, which counts as correct, but none is graded automatically.
    expect(state(hashmap, selfOnly, START + 2 * HOUR).reason).toMatch(/self-assessed/)
  })

  it('is not demonstrated until every essential objective with a question has a correct answer', async () => {
    const { state, hashmap } = await setup()
    // java-hashmap has three essential objectives with questions: jh-order, jh-put and jh-keys.
    const two = [at('collections-map-001', START), at('collections-map-002', START + HOUR)]
    const s = state(hashmap, two, START + 2 * HOUR)
    expect(s).toMatchObject({ state: 'learning', enoughEvidence: false })
    expect(s.reason).toMatch(/2 of 3 essential objectives shown/)
    expect(s.coverage).toMatchObject({ essentialAssessable: 3, essentialShown: 2, nextEssential: { id: 'jh-order' } })
    // An expected (non-essential) objective is reported, never required.
    expect(s.coverage.othersUntested).toBe(1)
  })

  it('is demonstrated on distinct items covering the essential objectives, and schedules a delayed check', async () => {
    const { state, hashmap } = await setup()
    const s = state(
      hashmap,
      [at('collections-map-001', START), at('collections-choice-004', START + HOUR / 2), at('collections-map-002', START + HOUR)],
      START + 2 * HOUR,
    )
    expect(s).toMatchObject({
      state: 'demonstrated',
      enoughEvidence: true,
      // Measured from the answer that completed the evidence, not from the first correct one.
      delayedCheckDueAt: START + HOUR + RETENTION_GAP_MS,
    })
    expect(s.retention).toEqual([])
  })

  it('needs practice when the latest answer is wrong, and keeps dimensions apart', async () => {
    const { state, hashmap } = await setup()
    const attempts = [
      at('collections-map-001', START),
      at('collections-map-007', START + HOUR),
      at('collections-map-002', START + 2 * HOUR, wrong),
    ]
    const s = state(hashmap, attempts, START + 3 * HOUR)
    expect(s.state).toBe('needs-practice')
    // Two different questions recognised correctly, but the latest mechanism answer was wrong.
    expect(s.dimensions.recognition?.state).toBe('demonstrated')
    expect(s.dimensions.mechanism?.state).toBe('needs-practice')
  })

  it('is retained after a delayed correct answer on a question not seen before', async () => {
    const { state, hashmap } = await setup()
    const attempts = [
      at('collections-map-001', START),
      at('collections-choice-004', START + HOUR / 2),
      at('collections-map-002', START + HOUR),
      at('collections-map-007', START + 8 * DAY),
    ]
    const s = state(hashmap, attempts, START + 8 * DAY + HOUR)
    expect(s.state).toBe('retained')
    expect(s.retention).toEqual([
      { itemId: 'collections-map-007', at: START + 8 * DAY, earlierAt: START + HOUR, kind: 'new-item' },
    ])
  })

  it('does not call a delayed answer on a familiar question retention', async () => {
    const { state, hashmap } = await setup()
    const attempts = [
      at('collections-map-001', START),
      at('collections-choice-004', START + HOUR / 2),
      at('collections-map-002', START + HOUR),
      at('collections-map-001', START + 8 * DAY),
    ]
    const s = state(hashmap, attempts, START + 8 * DAY + HOUR)
    expect(s.state).toBe('demonstrated')
    expect(s.retention.map((r) => r.kind)).toEqual(['same-item'])
    expect(s.reason).toMatch(/question seen before/)
  })

  it('does not count an answer given just after studying the lesson as delayed evidence', async () => {
    const { state, hashmap } = await setup()
    const attempts = [
      at('collections-map-001', START),
      at('collections-choice-004', START + HOUR / 2),
      at('collections-map-002', START + HOUR),
      at('collections-map-007', START + 8 * DAY),
    ]
    const studied: LearningEvent = {
      id: 'e1',
      type: 'segment-completed',
      at: START + 8 * DAY - 2 * HOUR,
      lessonId: HASH_LESSON,
      segmentId: 'x',
    }
    const s = state(hashmap, attempts, START + 8 * DAY + HOUR, [studied])
    expect(s).toMatchObject({ state: 'demonstrated', afterStudy: 1, retention: [] })
    // Studying a day earlier is outside the window: the answer is delayed evidence again.
    const earlier = { ...studied, at: START + 7 * DAY - 2 * HOUR }
    expect(state(hashmap, attempts, START + 8 * DAY + HOUR, [earlier]).state).toBe('retained')
  })

  it('needs review when the last correct answer is old', async () => {
    const { state, hashmap } = await setup()
    const demo = [at('collections-map-001', START), at('collections-choice-004', START + HOUR / 2), at('collections-map-002', START + HOUR)]
    expect(state(hashmap, demo, START + HOUR + REVIEW_AFTER_MS).state).toBe('needs-review')
    const retained = [...demo, at('collections-map-007', START + 8 * DAY)]
    expect(state(hashmap, retained, START + 8 * DAY + REVIEW_AFTER_MS).state).toBe('retained')
    expect(state(hashmap, retained, START + 8 * DAY + REVIEW_AFTER_RETAINED_MS).state).toBe('needs-review')
  })

  it('suggests a delayed check a week after the first correct answer, not before', async () => {
    const { content, hashmap } = await setup()
    const attempts = [at('collections-map-001', START), at('collections-choice-004', START + HOUR / 2), at('collections-map-002', START + HOUR)]
    const ctx = (now: number) => ({
      concepts: content.knowledgeById,
      evidence: computeConceptEvidence(content.knowledge, attempts, now, {}),
      lessons: content.lessons,
      questionIds: new Set(content.questionById.keys()),
      attempts,
      events: [],
      now,
    })
    const rules = (now: number) => conceptActions(hashmap, ctx(now)).map((a) => a.rule)
    expect(rules(START + 3 * DAY)).not.toContain('retention-check')
    expect(rules(START + RETENTION_GAP_MS + HOUR)).toContain('retention-check')
  })
})

describe('retention is measured from when the concept was demonstrated (Part 9A, AI-034)', () => {
  it('a correct answer a week after the first correct one is not retention when the concept was demonstrated only a day before', async () => {
    const { state, hashmap } = await setup()
    const attempts = [
      at('collections-map-001', START),
      at('collections-choice-004', START + 6 * DAY),
      at('collections-map-002', START + 7 * DAY),
      at('collections-map-007', START + 8 * DAY),
    ]
    const s = state(hashmap, attempts, START + 8 * DAY + HOUR)
    expect(s.state).toBe('demonstrated')
    expect(s.retention).toEqual([])
    expect(s.delayedCheckDueAt).toBe(START + 7 * DAY + RETENTION_GAP_MS)
    // A week after the demonstration, the only question left is one already seen: familiar, not retained.
    const later = [...attempts, at('collections-map-007', START + 14 * DAY + HOUR)]
    const s2 = state(hashmap, later, START + 15 * DAY)
    expect(s2.state).toBe('demonstrated')
    expect(s2.retention.map((r) => [r.kind, r.earlierAt])).toEqual([['same-item', START + 7 * DAY]])
  })

  it('counts the gap in elapsed time, so a daylight-saving change does not move it', async () => {
    const { state, hashmap } = await setup()
    // 2026-03-25 11:00 UTC to 2026-04-01: across the European spring change (2026-03-29 01:00 UTC),
    // exactly seven days of elapsed time, whatever the machine's time zone.
    const demo = Date.UTC(2026, 2, 25, 11)
    const attempts = [
      at('collections-map-001', demo - 2 * HOUR),
      at('collections-choice-004', demo - HOUR),
      at('collections-map-002', demo),
    ]
    const exactly = [...attempts, at('collections-map-007', demo + RETENTION_GAP_MS)]
    expect(state(hashmap, exactly, demo + RETENTION_GAP_MS + HOUR).state).toBe('retained')
    const short = [...attempts, at('collections-map-007', demo + RETENTION_GAP_MS - 60_000)]
    expect(state(hashmap, short, demo + RETENTION_GAP_MS + HOUR).state).toBe('demonstrated')
  })
})

describe('delayed checks prefer questions not seen before', () => {
  it('puts an unseen choice question into a Test Out ahead of seen ones', async () => {
    const { content } = await setup()
    const c = content.knowledgeById.get('object-equality-hashing')!
    const questions = c.assessments.filter((m) => m.kind === 'question' && content.questionById.has(m.id))
    const unseen = questions.find((m) => content.questionById.get(m.id)!.interaction !== 'open')!
    const seen = questions.filter((m) => m.id !== unseen.id).map((m, i) => at(m.id, START - (i + 2) * DAY))
    for (const seed of ['a', 'b', 'c', 'd']) {
      const plan = buildTestOut([c], content.questionById, seen, START, createRng(seed), {})
      expect(plan.itemIds[0]).toBe(unseen.id)
    }
  })
})

describe('confidence calibration', () => {
  it('separates sure, unsure and guessed answers by result, and treats "I don\'t know" as a gap', () => {
    const attempts = [
      at('q1', START),
      at('q2', START, { ...wrong }),
      at('q3', START, { confidence: 'uncertain' }),
      at('q4', START, { confidence: 'uncertain', ...wrong }),
      at('q5', START, { confidence: 'guessed' }),
      at('q6', START, { confidence: 'guessed', ...wrong }),
      at('q7', START, { confidence: 'did-not-know', ...wrong }),
      // "I don't know" with a correct answer is a guess.
      at('q8', START, { confidence: 'did-not-know' }),
      // Revealed and self-assessed answers say nothing about calibration.
      at('q9', START, { revealed: true }),
      at('q10', START, self),
    ]
    expect(summarize(attempts, START + HOUR, {}).confidenceOutcomes).toEqual({
      confidentCorrect: 1,
      confidentWrong: 1,
      uncertainCorrect: 1,
      uncertainWrong: 1,
      guessedCorrect: 2,
      guessedWrong: 1,
      didNotKnow: 1,
    })
  })
})

describe('existing progress', () => {
  it('derives states from version 1 progress without inventing evidence', async () => {
    const { content } = await setup()
    const attempts = parseImport(JSON.stringify(golden)).snapshot.attempts
    const now = Math.max(...attempts.map((a) => a.answeredAt)) + DAY
    const evidence = computeConceptEvidence(content.knowledge, attempts, now, {})
    const attempted = new Set(attempts.map((a) => a.itemId))
    for (const concept of content.knowledge) {
      const s = conceptState(concept, evidence.get(concept.id), { events: [], lessons: content.lessons, now })
      // Two old answers a minute apart can never be delayed evidence, and nothing becomes retained.
      expect(s.retention).toEqual([])
      expect(s.state).not.toBe('retained')
      if (!concept.assessments.some((m) => attempted.has(m.id))) expect(s.state).toBe('not-assessed')
    }
  })

  it('does not change states when lessons are added', async () => {
    const { content, hashmap } = await setup()
    const attempts = [at('collections-map-001', START), at('collections-choice-004', START + HOUR / 2), at('collections-map-002', START + HOUR)]
    const e = computeConceptEvidence([hashmap], attempts, START + 2 * HOUR, {}).get(hashmap.id)
    const withLessons = conceptState(hashmap, e, { events: [], lessons: content.lessons, now: START + 2 * HOUR })
    const without = conceptState(hashmap, e, { events: [], lessons: [], now: START + 2 * HOUR })
    expect(withLessons).toEqual(without)
  })
})
