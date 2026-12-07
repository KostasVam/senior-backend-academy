import { describe, expect, it } from 'vitest'
import { buildSearchIndex, search } from '@/app/search'
import { testContent } from '../helpers'

describe('search', () => {
  it('resolves the common abbreviations to a term entry first, which leads to a concept or module page', async () => {
    const index = buildSearchIndex(await testContent())
    for (const abbreviation of ['MVCC', 'JMM', 'WAL', 'GC', 'ISR', 'CDC', 'TLS', 'OAuth', 'RBAC', 'ACID', 'CAP']) {
      const [first] = search(index, abbreviation.toLowerCase())
      expect(first?.kind, abbreviation).toBe('term')
      expect(first?.title.startsWith(`${abbreviation}:`), abbreviation).toBe(true)
      expect(first?.to).toMatch(/^\/(concepts|modules)\//)
    }
  })

  it('shows every meaning of an ambiguous abbreviation, each with its context', async () => {
    const results = search(buildSearchIndex(await testContent()), 'pk').filter((r) => r.kind === 'term' && r.title.startsWith('PK:'))
    expect(results.map((r) => r.subtitle.split(' · ')[0]).sort()).toEqual(['Databases', 'Security'])
  })

  it('finds concepts by their other names, and lessons, primers and flashcards', async () => {
    const index = buildSearchIndex(await testContent())
    expect(search(index, 'dead tuples')[0]?.id).toBe('concept:mvcc')
    const kinds = new Set(search(index, 'hash', 200).map((r) => r.kind))
    for (const k of ['concept', 'lesson', 'primer', 'flashcard', 'question'] as const)
      expect(kinds.has(k), k).toBe(true)
  })

  it('filters by kind, domain, module, level, review status and hands-on work', async () => {
    const index = buildSearchIndex(await testContent())
    const concepts = search(index, 'transaction', 200, { kinds: new Set(['concept']), domain: 'databases' })
    expect(concepts.length).toBeGreaterThan(0)
    expect(concepts.every((r) => r.kind === 'concept' && r.facets.domains.includes('databases'))).toBe(true)
    const practical = search(index, 'kafka', 200, { practical: true })
    expect(practical.length).toBeGreaterThan(0)
    expect(practical.every((r) => r.facets.practical)).toBe(true)
    const level1 = search(index, 'hash', 200, { level: 1 })
    expect(level1.every((r) => r.facets.levels.includes(1))).toBe(true)
    expect(search(index, 'hash', 200, { review: 'draft' }).every((r) => r.facets.review === 'draft')).toBe(true)
    expect(
      search(index, 'transaction', 200, { module: 'databases' }).every((r) => r.facets.modules.includes('databases')),
    ).toBe(true)
  })
})
