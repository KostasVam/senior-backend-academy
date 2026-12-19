import { describe, expect, it } from 'vitest'
import { computeConceptEvidence, evidenceSummary } from '@/domain/concepts/evidence'
import { conceptActions, OVERRIDE_QUIET_MS, type ConceptContext } from '@/domain/concepts/next'
import { buildTestOut, RETENTION_GAP_MS, TEST_OUT_MAX_ITEMS, testOutOutcome } from '@/domain/concepts/testOut'
import type { Concept } from '@/domain/content/knowledge'
import { createRng } from '@/domain/rng'
import type { Attempt, LearningEvent } from '@/domain/types'
import { DAY, HOUR, makeAttempt, T0, testContent } from '../helpers'
import { answer, answers, demonstrationSet, itemsOf } from './learners/builder'
import { conceptState } from '@/domain/concepts/states'
import { evidenceOptions } from '@/domain/evidence/classify'

const wrong = { grading: { kind: 'auto' as const, raw: 0, correct: false } }
const NOW = T0 + 60 * DAY

async function setup() {
  const content = await testContent()
  const concept = (id: string) => content.knowledgeById.get(id)!
  const ctx = (attempts: Attempt[], events: LearningEvent[] = [], now = NOW): ConceptContext => ({
    concepts: content.knowledgeById,
    evidence: computeConceptEvidence(content.knowledge, attempts, now, {}),
    lessons: content.lessons,
    questionIds: new Set(content.questionById.keys()),
    attempts,
    events,
    now,
  })
  return { content, concept, ctx }
}

describe('Test Out selection', () => {
  it('draws distinct mapped questions and asks only choice questions recall-first', async () => {
    const { content, concept } = await setup()
    const c = concept('object-equality-hashing')
    const plan = buildTestOut([c], content.questionById, [], NOW, createRng('seed'), {})
    const mapped = new Set(c.assessments.filter((m) => m.kind === 'question').map((m) => m.id))
    expect(plan.itemIds.length).toBe(4)
    expect(new Set(plan.itemIds).size).toBe(plan.itemIds.length)
    for (const id of plan.itemIds) expect(mapped.has(id)).toBe(true)
    expect(Object.values(plan.slots).map((s) => s.slot)).toEqual(expect.arrayContaining(['recall', 'mechanism', 'application', 'misconception']))
    for (const id of plan.recallItems) expect(content.questionById.get(id)!.interaction).not.toBe('open')
    expect(plan.tooFewItems).toEqual([])
  })

  it('is deterministic for a seed', async () => {
    const { content, concept } = await setup()
    const c = [concept('object-equality-hashing')]
    expect(buildTestOut(c, content.questionById, [], NOW, createRng('a'), {})).toEqual(buildTestOut(c, content.questionById, [], NOW, createRng('a'), {}))
  })

  it('leaves out questions answered in the last 18 hours, whose answers would not be independent', async () => {
    const { content, concept } = await setup()
    const c = concept('java-hashmap')
    const recent = makeAttempt({ itemId: 'collections-map-001', answeredAt: NOW - HOUR })
    const plan = buildTestOut([c], content.questionById, [recent], NOW, createRng('seed'), {})
    expect(plan.itemIds).not.toContain('collections-map-001')
    expect(plan.itemIds.length).toBeGreaterThan(0)
  })

  it('puts a question once answered wrongly with confidence in the misconception slot', async () => {
    const { content, concept } = await setup()
    const c = concept('object-equality-hashing')
    const old = makeAttempt({ itemId: 'java-contracts-008', answeredAt: NOW - 10 * DAY, confidence: 'knew', ...wrong })
    const plan = buildTestOut([c], content.questionById, [old], NOW, createRng('x'), {})
    // Chosen for the misconception slot, unless an earlier slot already took it.
    expect(plan.itemIds).toContain('java-contracts-008')
    const without = buildTestOut([c], content.questionById, [], NOW, createRng('x'), {})
    expect(Object.values(without.slots).filter((s) => s.slot === 'misconception')).toHaveLength(1)
  })

  it('caps a whole-domain Test Out and reports concepts with too few questions', async () => {
    const { content } = await setup()
    const domain = content.knowledge.filter((c) => c.domain === 'databases')
    const plan = buildTestOut(domain, content.questionById, [], NOW, createRng('seed'), {})
    expect(plan.itemIds.length).toBeLessThanOrEqual(TEST_OUT_MAX_ITEMS)
    const perConcept = new Map<string, number>()
    for (const s of Object.values(plan.slots)) perConcept.set(s.conceptId, (perConcept.get(s.conceptId) ?? 0) + 1)
    for (const n of perConcept.values()) expect(n).toBeLessThanOrEqual(3)
    const single: Concept = { ...domain[0]!, id: 'tiny', assessments: domain[0]!.assessments.filter((m) => m.kind === 'question').slice(0, 1) }
    expect(buildTestOut([single], content.questionById, [], NOW, createRng('s'), {}).tooFewItems).toEqual(['tiny'])
  })
})

describe('Test Out outcome', () => {
  const start = NOW
  const at = (h: number) => start + h * 60_000
  const s = (itemId: string, minute: number, extra: Partial<Attempt> = {}) => makeAttempt({ itemId, answeredAt: at(minute), sessionId: 'to-1', mode: 'test-out', ...extra })

  it('says nothing about a concept no question reached', async () => {
    const { concept } = await setup()
    expect(testOutOutcome(concept('java-hashmap'), [], [], {}).outcome).toBe('not-assessed')
  })

  it('tells unfamiliar, partial and demonstrated apart', async () => {
    const { concept } = await setup()
    const c = concept('java-hashmap')
    const none = [s('collections-map-001', 1, wrong), s('collections-map-002', 2, { confidence: 'guessed' })]
    expect(testOutOutcome(c, none, none, {}).outcome).toBe('unfamiliar')
    const half = [s('collections-map-001', 1), s('collections-map-002', 2, wrong)]
    expect(testOutOutcome(c, half, half, {})).toMatchObject({ outcome: 'partial', answered: 2, correct: 1 })
    // Two of java-hashmap's three essential objectives: correct, but not yet the whole concept.
    const two = [s('collections-map-001', 1), s('collections-map-002', 2)]
    expect(testOutOutcome(c, two, two, {})).toMatchObject({
      outcome: 'not-independently-demonstrated',
      reason: expect.stringMatching(/2 of 3 essential objectives/),
    })
    const all = [s('collections-map-001', 1), s('collections-choice-004', 2), s('collections-map-002', 3)]
    expect(testOutOutcome(c, all, all, {}).outcome).toBe('demonstrated')
  })

  it('never gives Demonstrated for a single correct answer', async () => {
    const { concept } = await setup()
    const one = [s('collections-map-001', 1)]
    expect(testOutOutcome(concept('java-hashmap'), one, one, {}).outcome).toBe('not-independently-demonstrated')
  })

  it('needs more than recognising an option', async () => {
    const { concept } = await setup()
    const c: Concept = {
      ...concept('java-hashmap'),
      assessments: concept('java-hashmap').assessments.map((m) => ({ ...m, dimensions: ['recognition' as const] })),
    }
    const all = [s('collections-map-001', 1), s('collections-map-002', 2)]
    expect(testOutOutcome(c, all, all, {}).reason).toMatch(/recognised an option/)
  })

  it('needs one automatically graded answer', async () => {
    const { concept } = await setup()
    const self = { grading: { kind: 'self' as const, raw: 1, correct: true } }
    const all = [s('collections-map-001', 1, self), s('collections-choice-004', 2, self), s('collections-map-002', 3, self)]
    expect(testOutOutcome(concept('java-hashmap'), all, all, {}).reason).toMatch(/self-assessed/)
  })

  it('does not count an answer given with a hint', async () => {
    const { concept } = await setup()
    const hinted = [s('collections-map-001', 1, { hintsUsed: 1 })]
    expect(testOutOutcome(concept('java-hashmap'), hinted, hinted, {})).toMatchObject({
      outcome: 'not-assessed',
      answered: 0,
      reason: expect.stringMatching(/used a hint/),
    })
  })

  it('gives Retained by the concept state rule, not for any correct answer a week before', async () => {
    const { content, concept } = await setup()
    const c = concept('java-hashmap')
    const now = [s('collections-map-001', 1), s('collections-choice-004', 2), s('collections-map-002', 3)]
    const recentEarlier = makeAttempt({ itemId: 'collections-map-007', answeredAt: start - 3 * DAY })
    expect(testOutOutcome(c, now, [recentEarlier, ...now], {}).outcome).toBe('demonstrated')
    // P9A.13 review: one correct answer a week before did not demonstrate the concept then, so the
    // test demonstrates it now; Test Out used to call this Retained while the concept page did not.
    const weekEarlier = makeAttempt({ itemId: 'collections-map-007', answeredAt: start - RETENTION_GAP_MS - HOUR })
    expect(testOutOutcome(c, now, [weekEarlier, ...now], {}).outcome).toBe('demonstrated')

    // Demonstrated more than a week before, then correct on a question not seen before: Retained,
    // as the concept page says.
    const a = concept('aggregate')
    const first = demonstrationSet(content, 'aggregate')
    const earlier = answers(content, first, start - RETENTION_GAP_MS - DAY)
    const fresh = itemsOf(content, 'aggregate', { automatic: true }).find((id) => !first.includes(id))!
    const session = [answer(content, fresh, start + HOUR)]
    const history = [...earlier, ...session]
    expect(testOutOutcome(a, session, history, evidenceOptions(content)).outcome).toBe('retained')
    const state = conceptState(a, computeConceptEvidence([a], history, start + HOUR, evidenceOptions(content)).get(a.id), {
      events: [],
      lessons: [],
      now: start + HOUR,
    })
    expect(state.state).toBe('retained')
  })

  it('does not count a repeat of an item answered just before the test', async () => {
    const { concept } = await setup()
    const c = concept('java-hashmap')
    const before = makeAttempt({ itemId: 'collections-map-001', answeredAt: start - HOUR })
    const now = [s('collections-map-001', 1), s('collections-map-002', 2)]
    expect(testOutOutcome(c, now, [before, ...now], {})).toMatchObject({ outcome: 'not-independently-demonstrated', answered: 1, correct: 1 })
    const onlyRepeat = [s('collections-map-001', 1)]
    expect(testOutOutcome(c, onlyRepeat, [before, ...onlyRepeat], {}).reason).toMatch(/repeats within 18 hours/)
  })
})

describe('concept next actions', () => {
  it('without evidence offers Test Out and the lesson, and never calls it failure', async () => {
    const { concept, ctx } = await setup()
    const actions = conceptActions(concept('java-hashmap'), ctx([]))
    expect(actions.map((a) => [a.rule, a.target.kind])).toEqual([
      ['no-evidence', 'test-out'],
      ['no-evidence', 'lesson'],
    ])
    expect(actions[0]!.reason).toMatch(/not a failure/)
  })

  it('sends a confident mistake to the worked example, not the same question', async () => {
    const { concept, ctx } = await setup()
    const actions = conceptActions(concept('java-hashmap'), ctx([makeAttempt({ itemId: 'collections-map-002', answeredAt: NOW - DAY, confidence: 'knew', ...wrong })]))
    expect(actions[0]).toMatchObject({ rule: 'misconception', target: { kind: 'lesson', lessonId: 'hash-tables-and-hashmap', segmentId: 'trace-put-and-resize' } })
    expect(actions.some((a) => a.target.kind === 'practice' && a.target.itemIds.includes('collections-map-002'))).toBe(false)
  })

  it('after repeated failure offers the foundational explanation and checks prerequisites', async () => {
    const { concept, ctx } = await setup()
    const attempts = [
      makeAttempt({ itemId: 'collections-map-001', answeredAt: NOW - 5 * DAY, confidence: 'uncertain', ...wrong }),
      makeAttempt({ itemId: 'collections-map-002', answeredAt: NOW - 4 * DAY, confidence: 'uncertain', ...wrong }),
    ]
    const actions = conceptActions(concept('java-hashmap'), ctx(attempts))
    expect(actions[0]).toMatchObject({ rule: 'repeated-failure', target: { kind: 'lesson', segmentId: 'how-it-works' } })
    expect(actions.filter((a) => a.rule === 'prerequisite-gap').map((a) => a.target)).toEqual([
      { kind: 'concept', conceptId: 'hash-table' },
      { kind: 'concept', conceptId: 'object-equality-hashing' },
    ])
  })

  it('points at an objective not yet shown, then at depth beyond recognition, then at retention', async () => {
    const { concept, ctx } = await setup()
    const c = concept('java-hashmap')
    const open = conceptActions(c, ctx([makeAttempt({ itemId: 'collections-map-001', answeredAt: NOW - DAY })]))
    expect(open[0]).toMatchObject({ rule: 'objectives-open', target: { kind: 'practice' } })

    // One item for each objective of the concept, iteration order included.
    const ids = ['collections-map-001', 'collections-map-007', 'collections-map-002', 'collections-choice-004']
    const allShown = ids.map((itemId, i) => makeAttempt({ itemId, answeredAt: NOW - 30 * DAY + i * DAY }))
    const later = conceptActions(c, ctx(allShown))
    expect(later.map((a) => a.rule)).toEqual(['retention-check'])
    expect(conceptActions(c, ctx(allShown, [], NOW - 25 * DAY))).toEqual([])
  })

  it('keeps a set-aside rule quiet for a week, then suggests it again', async () => {
    const { concept, ctx } = await setup()
    const c = concept('java-hashmap')
    const override: LearningEvent = { id: 'o1', type: 'recommendation-overridden', at: NOW - DAY, conceptId: c.id, rule: 'no-evidence', reason: 'Not interviewing on Java' }
    expect(conceptActions(c, ctx([], [override]))).toEqual([])
    expect(conceptActions(c, ctx([], [override], NOW - DAY + OVERRIDE_QUIET_MS + 1)).length).toBeGreaterThan(0)
    const otherConcept = { ...override, conceptId: 'hash-table' }
    expect(conceptActions(c, ctx([], [otherConcept])).length).toBeGreaterThan(0)
  })

  it('summarises evidence without a mastery label', async () => {
    const { concept, ctx } = await setup()
    const c = concept('java-hashmap')
    expect(evidenceSummary(c, ctx([]).evidence.get(c.id)).summary).toBe('none')
    expect(evidenceSummary(c, ctx([makeAttempt({ itemId: 'collections-map-002', ...wrong })]).evidence.get(c.id)).summary).toBe('not-yet')
    expect(evidenceSummary(c, ctx([makeAttempt({ itemId: 'collections-map-002' })]).evidence.get(c.id))).toMatchObject({ summary: 'some', shown: 1 })
  })
})
