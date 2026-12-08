/**
 * The five concepts added in Part 5.1 (P5.1.2): each is in the registry once, is taught by a
 * lesson, and has independent evidence for every objective from items that exist.
 */
import { describe, expect, it } from 'vitest'
import { testContent } from '../helpers'

const ADDED = ['circuit-breakers', 'cascading-failure', 'synchronization', 'executors-thread-pools', 'hot-partitions']

describe('Part 5.1 concepts', async () => {
  const content = await testContent()

  it.each(ADDED)('%s is a complete registry concept', (id) => {
    const concept = content.knowledgeById.get(id)
    expect(concept, id).toBeDefined()
    expect(content.knowledge.filter((c) => c.id === id)).toHaveLength(1)
    for (const objective of concept!.objectives) {
      const items = concept!.assessments.filter((a) => a.objective === objective.id)
      expect(items.length, `${id}/${objective.id} has no assessment`).toBeGreaterThan(0)
    }
    for (const a of concept!.assessments) {
      const exists =
        a.kind === 'question'
          ? content.questionById.has(a.id)
          : a.kind === 'incident'
            ? content.incidents.some((i) => i.id === a.id)
            : a.kind === 'design'
              ? content.designs.some((d) => d.id === a.id)
              : content.exercises.some((e) => e.id === a.id)
      expect(exists, `${id} maps a missing ${a.kind} ${a.id}`).toBe(true)
    }
    for (const p of concept!.prerequisites) expect(content.knowledgeById.has(p), `${id} prerequisite ${p}`).toBe(true)
    // Test Out needs at least two questions on a concept to demonstrate it.
    expect(concept!.assessments.filter((a) => a.kind === 'question').length).toBeGreaterThanOrEqual(2)
  })

  it.each(ADDED)('%s is taught by a lesson with explanation, worked example and practice', (id) => {
    const lessons = content.lessons.filter((l) => l.objectives.some((o) => o.concept === id))
    expect(lessons.length, id).toBeGreaterThan(0)
    const segments = lessons.flatMap((l) => l.segments)
    for (const type of ['explanation', 'diagram', 'worked-example', 'summary'] as const) {
      expect(
        segments.some((s) => s.type === type),
        `${id}: ${type}`,
      ).toBe(true)
    }
    const explanation = segments.find((s) => s.type === 'explanation')
    expect(
      explanation?.type === 'explanation' && explanation.depths.refresher && explanation.depths.mechanism,
    ).toBeTruthy()
  })

  it('the review records are honest: reviewed by a model at most, never verified', () => {
    for (const id of ADDED) {
      const review = content.knowledgeById.get(id)!.review
      expect(review.status, id).not.toBe('verified')
      if (review.status === 'reviewed') expect(review.by).toBe('second-model')
    }
  })
})
