import { describe, expect, it } from 'vitest'
import { subtopicKey } from '@/content/curriculum'
import { buildCatalog, computeMastery, type CatalogItem } from '@/domain/mastery'
import { derive } from '@/domain/replay'
import { replayReviews } from '@/domain/srs'
import { DAY, makeAttempt, T0, testContent } from '../helpers'

function subtopicItems(n: number, difficulty: CatalogItem['difficulty'] = 'intermediate'): CatalogItem[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `q${i}`,
    kind: 'question' as const,
    module: 'concurrency' as const,
    subtopic: 'memory-model',
    difficulty,
    rev: 1,
    title: `Q${i}`,
  }))
}

const key = subtopicKey('concurrency', 'memory-model')

describe('mastery', () => {
  it('reports untested, not weak, when nothing was attempted', () => {
    const report = computeMastery(subtopicItems(5), [], new Map(), T0)
    expect(report.subtopics.get(key)!.state).toBe('untested')
    expect(report.subtopics.get(key)!.mastery).toBe(0)
  })

  it('cannot be inflated by repeating one easy question', () => {
    const catalog = [...subtopicItems(1, 'foundational'), ...subtopicItems(8).map((c, i) => ({ ...c, id: `hard${i}`, difficulty: 'advanced' as const }))]
    // The same easy question answered perfectly every day for a month.
    const attempts = Array.from({ length: 30 }, (_, i) => makeAttempt({ itemId: 'q0', difficulty: 'foundational', answeredAt: T0 + i * DAY }))
    const now = T0 + 30 * DAY
    const report = computeMastery(catalog, attempts, replayReviews(attempts), now)
    const sm = report.subtopics.get(key)!
    expect(sm.proficiency).toBeGreaterThan(0.9)
    expect(sm.evidence).toBeLessThan(0.15)
    expect(sm.mastery).toBeLessThan(0.15)
    expect(sm.state).toBe('thin')
  })

  it('reaches strong only with broad, recent, confident evidence', () => {
    const catalog = subtopicItems(6)
    const attempts = catalog.map((c, i) => makeAttempt({ itemId: c.id, answeredAt: T0 + i * 1000 }))
    const report = computeMastery(catalog, attempts, replayReviews(attempts), T0 + DAY)
    expect(report.subtopics.get(key)!.state).toBe('strong')
  })

  it('ranks correct guesses far below confident answers', () => {
    const catalog = subtopicItems(6)
    const confident = catalog.map((c) => makeAttempt({ itemId: c.id, confidence: 'knew' }))
    const guessed = catalog.map((c) => makeAttempt({ itemId: c.id, confidence: 'guessed' }))
    const a = computeMastery(catalog, confident, replayReviews(confident), T0 + DAY).subtopics.get(key)!
    const b = computeMastery(catalog, guessed, replayReviews(guessed), T0 + DAY).subtopics.get(key)!
    expect(b.proficiency).toBeLessThan(a.proficiency / 2)
  })

  it('keeps attempts when new content is added; mastery may drop but history stays', () => {
    const before = subtopicItems(3)
    const attempts = before.map((c) => makeAttempt({ itemId: c.id }))
    const reviews = replayReviews(attempts)
    const m1 = computeMastery(before, attempts, reviews, T0 + DAY).subtopics.get(key)!
    const m2 = computeMastery(subtopicItems(12), attempts, reviews, T0 + DAY).subtopics.get(key)!
    expect(m2.itemsAttempted).toBe(m1.itemsAttempted)
    expect(m2.mastery).toBeLessThanOrEqual(m1.mastery)
    expect(m2.itemsTotal).toBe(12)
  })

  it('stops counting attempts made against an older answer key', async () => {
    const content = await testContent()
    const q = content.questions[0]!
    const stale = makeAttempt({ itemId: q.id, itemRev: q.rev + 1, module: q.module, subtopic: q.subtopic })
    const derived = derive(content, [stale], undefined, T0 + DAY)
    expect(derived.attempts).toHaveLength(0)
    const fresh = makeAttempt({ itemId: q.id, itemRev: q.rev, module: q.module, subtopic: q.subtopic })
    expect(derive(content, [fresh], undefined, T0 + DAY).attempts).toHaveLength(1)
  })

  it('builds a catalog of questions, designs and incidents', async () => {
    const content = await testContent()
    const catalog = buildCatalog(content)
    expect(catalog.filter((c) => c.kind === 'design').length).toBeGreaterThanOrEqual(15)
    expect(catalog.filter((c) => c.kind === 'incident').length).toBeGreaterThanOrEqual(10)
  })
})
