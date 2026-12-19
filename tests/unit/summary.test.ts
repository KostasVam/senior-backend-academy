import { describe, expect, it } from 'vitest'
import { DAY_MS } from '@/domain/constants'
import { sessionSummary, type SummaryInput } from '@/domain/sessions/summary'
import type { ReviewState } from '@/domain/srs'
import type { Attempt } from '@/domain/types'
import { DAY, HOUR, makeAttempt, T0, testContent } from '../helpers'

const NOW = T0 + 60 * DAY
const wrong = { grading: { kind: 'auto' as const, raw: 0, correct: false } }

async function setup() {
  const content = await testContent()
  const summary = (attempts: Attempt[], reviews = new Map<string, ReviewState>(), sessionId = 'now') =>
    sessionSummary({ evidenceOptions: {},
      sessionId,
      knowledge: content.knowledge,
      knowledgeById: content.knowledgeById,
      lessons: content.lessons,
      questionIds: new Set(content.questionById.keys()),
      attempts,
      events: [],
      reviews,
      now: NOW,
    } satisfies SummaryInput)
  return { evidenceOptions: {}, content, summary }
}

/** An attempt in the session being summarised. */
const inSession = (o: Partial<Attempt> & { itemId: string }) =>
  makeAttempt({ sessionId: 'now', answeredAt: NOW - HOUR, ...o })

describe('study session summary', () => {
  it('keeps activity apart from evidence: a correct guess is studied and uncertain, not shown', async () => {
    const { summary } = await setup()
    const s = summary([
      inSession({ itemId: 'collections-map-001', activeMs: 90_000 }),
      inSession({ itemId: 'collections-map-007', confidence: 'guessed', activeMs: 30_000 }),
    ])
    expect(s.answered).toBe(2)
    expect(s.activeMs).toBe(120_000)
    expect(s.concepts.map((l) => l.concept.id)).toContain('java-hashmap')
    expect(s.shown.map((c) => c.id)).toContain('java-hashmap')
    expect(s.uncertain).toEqual([{ itemId: 'collections-map-007', reason: 'guessed' }])
    const line = s.concepts.find((l) => l.concept.id === 'java-hashmap')!
    expect(line).toMatchObject({ before: 'not-assessed', shown: 1, uncertain: 1 })
  })

  it('counts a repaired misconception only for an independent, confident correct answer', async () => {
    const { summary } = await setup()
    const before = makeAttempt({ itemId: 'collections-map-002', sessionId: 'old', answeredAt: NOW - 5 * DAY, ...wrong })
    expect(summary([before, inSession({ itemId: 'collections-map-002' })]).repaired).toEqual(['collections-map-002'])
    // Feedback on the same question an hour before: not independent, so not a repair.
    const recent = makeAttempt({
      itemId: 'collections-map-002',
      sessionId: 'old',
      answeredAt: NOW - 2 * HOUR,
      ...wrong,
    })
    const s = summary([recent, inSession({ itemId: 'collections-map-002' })])
    expect(s.repaired).toEqual([])
    expect(s.shown).toEqual([])
  })

  it('raises new confident mistakes and "I don\'t know" answers, and suggests the next action on them', async () => {
    const { summary } = await setup()
    const s = summary([
      inSession({ itemId: 'collections-map-001', ...wrong }),
      inSession({ itemId: 'collections-map-007', confidence: 'did-not-know', ...wrong }),
    ])
    expect(s.raised).toEqual([
      { itemId: 'collections-map-001', reason: 'confident-wrong' },
      { itemId: 'collections-map-007', reason: 'did-not-know' },
    ])
    expect(s.next?.concept.id).toBe('java-hashmap')
    expect(s.next?.action.rule).toBe('misconception')
  })

  it('reports a concept the session demonstrated, and never claims retention', async () => {
    const { summary } = await setup()
    const ids = ['collections-map-001', 'collections-map-007', 'collections-map-002', 'collections-choice-004']
    const s = summary(ids.map((itemId, i) => inSession({ itemId, answeredAt: NOW - HOUR + i * 60_000 })))
    expect(s.newlyDemonstrated.map((c) => c.id)).toContain('java-hashmap')
    for (const l of s.concepts) expect(l.after).not.toBe('retained')
  })

  it('groups the scheduled reviews of the items answered', async () => {
    const { summary } = await setup()
    const review = (dueAt: number) => ({ dueAt }) as ReviewState
    const reviews = new Map([
      ['collections-map-001', review(NOW + DAY_MS / 2)],
      ['collections-map-007', review(NOW + 3 * DAY_MS)],
      ['collections-map-002', review(NOW + 20 * DAY_MS)],
      ['unrelated-item', review(NOW)],
    ])
    const s = summary(
      ['collections-map-001', 'collections-map-007', 'collections-map-002'].map((itemId) => inSession({ itemId })),
      reviews,
    )
    expect(s.reviews).toEqual({ withinDay: 1, withinWeek: 1, later: 1 })
  })

  it('counts answers on questions that no concept maps', async () => {
    const { content, summary } = await setup()
    const mapped = new Set(content.knowledge.flatMap((c) => c.assessments.map((a) => a.id)))
    const loose = content.questions.find((q) => !mapped.has(q.id))!
    const s = summary([inSession({ itemId: loose.id })])
    expect(s.unmapped).toBe(1)
    expect(s.concepts).toEqual([])
  })
})
