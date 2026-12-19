import { describe, expect, it } from 'vitest'
import { conceptAnalytics } from '@/domain/analytics/concepts'
import { computeConceptEvidence } from '@/domain/concepts/evidence'
import type { ConceptContext } from '@/domain/concepts/next'
import { DAY_MS } from '@/domain/constants'
import { studyDayStart, type ReviewState } from '@/domain/srs'
import type { Attempt } from '@/domain/types'
import { DAY, HOUR, makeAttempt, T0, testContent } from '../helpers'

const NOW = T0 + 60 * DAY

async function setup() {
  const content = await testContent()
  const ctx = (attempts: Attempt[]): ConceptContext => ({
    concepts: content.knowledgeById,
    evidence: computeConceptEvidence(content.knowledge, attempts, NOW, {}),
    lessons: content.lessons,
    questionIds: new Set(content.questionById.keys()),
    attempts,
    events: [],
    now: NOW,
  })
  const analytics = (attempts: Attempt[], reviews = new Map<string, ReviewState>()) =>
    conceptAnalytics(content.knowledge, ctx(attempts), reviews)
  return { content, analytics }
}

describe('concept analytics', () => {
  it('counts what can be assessed for a new learner, and shows nothing as answered or retained', async () => {
    const { content, analytics } = await setup()
    const a = analytics([])
    expect(a.total).toBe(content.knowledge.length)
    expect(a.withEvidence).toBe(0)
    expect(a.dimensions.find((d) => d.dimension === 'recognition')!.assessable).toBeGreaterThan(0)
    for (const d of a.dimensions) {
      expect(d.answered).toBe(0)
      expect(d.demonstrated).toBe(0)
      expect(d.assessable).toBeLessThanOrEqual(a.total)
    }
    expect(a.retention).toEqual({ waiting: 0, checkDue: 0, retained: 0, needsReview: 0 })
    expect(a.recognisedNotRecalled).toEqual([])
  })

  it('places a concept demonstrated ten days ago under "delayed check due"', async () => {
    const { analytics } = await setup()
    const ids = ['collections-map-001', 'collections-map-007', 'collections-map-002', 'collections-choice-004']
    const a = analytics(ids.map((itemId, i) => makeAttempt({ itemId, answeredAt: NOW - 10 * DAY + i * HOUR })))
    expect(a.retention.checkDue).toBeGreaterThanOrEqual(1)
    expect(a.withEvidence).toBeGreaterThanOrEqual(1)
    expect(a.dimensions.find((d) => d.dimension === 'recognition')!.answered).toBeGreaterThanOrEqual(1)
  })

  it('groups the review workload by study day', async () => {
    const { analytics } = await setup()
    const day = studyDayStart(NOW)
    const at = (dueAt: number) => ({ dueAt }) as ReviewState
    const reviews = new Map([
      ['a', at(day - 2 * DAY_MS)],
      ['b', at(day + HOUR)],
      ['c', at(day + DAY_MS + HOUR)],
      ['d', at(day + 7 * DAY_MS + HOUR)],
      ['e', at(day + 30 * DAY_MS)],
    ])
    expect(analytics([], reviews).workload).toEqual({ overdue: 1, today: 1, nextDays: [1, 0, 0, 0, 0, 0, 1] })
  })
})
