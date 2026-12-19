import { describe, expect, it } from 'vitest'
import { computeConceptEvidence } from '@/domain/concepts/evidence'
import { foundationsOverview, TEST_OUT_MIN_QUESTIONS } from '@/domain/concepts/foundations'
import type { ConceptContext } from '@/domain/concepts/next'
import { FOUNDATION_DOMAINS } from '@/domain/content/knowledge'
import type { Attempt } from '@/domain/types'
import { DAY, HOUR, makeAttempt, T0, testContent } from '../helpers'

const NOW = T0 + 60 * DAY
const wrong = { grading: { kind: 'auto' as const, raw: 0, correct: false } }

async function setup() {
  const content = await testContent()
  const ctx = (attempts: Attempt[], now = NOW): ConceptContext => ({
    concepts: content.knowledgeById,
    evidence: computeConceptEvidence(content.knowledge, attempts, now, {}),
    lessons: content.lessons,
    questionIds: new Set(content.questionById.keys()),
    attempts,
    events: [],
    now,
  })
  const overview = (attempts: Attempt[]) => foundationsOverview(content.knowledge, content.foundations, ctx(attempts))
  return { content, overview }
}

describe('foundations overview', () => {
  it('shows a new learner every concept as not assessed, with no gaps and nothing due', async () => {
    const { content, overview } = await setup()
    const o = overview([])
    expect(o.domains.map((d) => d.domain.id)).toEqual(FOUNDATION_DOMAINS.map((d) => d.id))
    const total = o.domains.reduce((n, d) => n + d.concepts.length, 0)
    expect(total).toBe(content.knowledge.length)
    for (const d of o.domains) {
      expect(d.counts['not-assessed']).toBe(d.concepts.length)
      expect(d.modelled).toBeLessThanOrEqual(d.topics)
    }
    expect(o.gaps).toEqual([])
    expect(o.due).toEqual([])
    expect(o.sequence).toHaveLength(content.knowledge.length)
  })

  it('orders the sequence so that every prerequisite comes before the concepts built on it', async () => {
    const { content, overview } = await setup()
    const position = new Map(overview([]).sequence.map((s, i) => [s.item.concept.id, i]))
    let checked = 0
    for (const c of content.knowledge)
      for (const p of c.prerequisites) {
        expect(position.get(p)!).toBeLessThan(position.get(c.id)!)
        checked++
      }
    expect(checked).toBeGreaterThan(0)
    // Among concepts with no prerequisites, level 1 concepts come first.
    expect(overview([]).sequence[0]!.item.level).toBe(1)
  })

  it('offers Test Out only for concepts with at least two mapped questions', async () => {
    const { content, overview } = await setup()
    for (const d of overview([]).domains)
      for (const item of d.concepts) {
        const questions = new Set(
          item.concept.assessments
            .filter((a) => a.kind === 'question' && content.questionById.has(a.id))
            .map((a) => a.id),
        )
        expect(item.testOut).toBe(questions.size >= TEST_OUT_MIN_QUESTIONS)
      }
  })

  it('reports a prerequisite gap after a wrong answer on a concept whose prerequisite has no correct answer', async () => {
    const { content, overview } = await setup()
    const concept = content.knowledge.find(
      (c) =>
        c.prerequisites.length > 0 &&
        c.assessments.some((a) => a.kind === 'question' && content.questionById.has(a.id)),
    )!
    const itemId = concept.assessments.find((a) => a.kind === 'question' && content.questionById.has(a.id))!.id
    const o = overview([makeAttempt({ itemId, answeredAt: NOW - DAY, ...wrong })])
    const gaps = o.gaps.filter((g) => g.concept.id === concept.id)
    expect(gaps.map((g) => g.prerequisite.id).sort()).toEqual([...concept.prerequisites].sort())
    // A wrong answer is learning, not a failure label, and the concept stays in the sequence.
    expect(o.sequence.some((s) => s.item.concept.id === concept.id)).toBe(true)
  })

  it('moves a demonstrated concept out of the sequence and lists its delayed check when due', async () => {
    const { overview } = await setup()
    const ids = ['collections-map-001', 'collections-map-007', 'collections-map-002', 'collections-choice-004']
    const answered = (daysAgo: number) =>
      ids.map((itemId, i) => makeAttempt({ itemId, answeredAt: NOW - daysAgo * DAY + i * HOUR }))
    // A week after the first correct answer, a delayed check is due; after three weeks, a review.
    expect(overview(answered(10)).due.find((d) => d.item.concept.id === 'java-hashmap')?.kind).toBe('delayed-check')
    expect(overview(answered(2)).due.find((d) => d.item.concept.id === 'java-hashmap')).toBeUndefined()
    const o = overview(answered(30))
    expect(o.due.find((d) => d.item.concept.id === 'java-hashmap')?.kind).toBe('review')
    expect(o.sequence.some((s) => s.item.concept.id === 'java-hashmap')).toBe(false)
    const java = o.domains.find((d) => d.domain.id === 'java')!
    expect(java.counts['needs-review']).toBeGreaterThanOrEqual(1)
    for (const s of o.sequence) expect(s.waitingOn.map((c) => c.id)).not.toContain('java-hashmap')
  })
})
