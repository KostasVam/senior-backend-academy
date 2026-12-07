import { describe, expect, it } from 'vitest'
import {
  buildGraphIndex,
  MAX_NODES,
  neighbourhood,
  neighbours,
  prerequisiteChain,
  RELATIONS,
} from '@/domain/concepts/graph'
import { defineKnowledge } from '@/content/define'
import type { ConceptInput } from '@/domain/content/knowledge'
import { testContent } from '../helpers'

const review = { status: 'draft' as const, on: '2026-12-07', by: 'author' as const, limitations: 'Fixture.' }
const c = (id: string, extra: Partial<ConceptInput> = {}): ConceptInput => ({
  id,
  title: id.toUpperCase(),
  domain: id.startsWith('db') ? 'databases' : 'algorithms',
  summary: 'A concept used only to test the relationship graph of the explorer.',
  modules: [],
  objectives: [{ id: 'o', level: 1, text: 'Explain it.', relevance: 'essential' }],
  review,
  ...extra,
})
const all = new Set(RELATIONS)

describe('concept graph', () => {
  const knowledge = defineKnowledge([
    c('a'),
    c('b', { prerequisites: ['a'] }),
    c('c', { prerequisites: ['b'], related: ['db-x'] }),
    c('db-x', { alternatives: ['a'] }),
  ])
  const index = buildGraphIndex(knowledge, [['a', 'c']])

  it('reads every relationship from the registry, symmetric ones both ways', () => {
    expect(neighbours('b', index)).toEqual([
      { id: 'a', relation: 'requires' },
      { id: 'c', relation: 'required-by' },
    ])
    expect(neighbours('db-x', index).map((n) => `${n.relation}:${n.id}`)).toEqual(['related:c', 'alternative:a'])
    expect(neighbours('a', index).map((n) => `${n.relation}:${n.id}`)).toEqual([
      'required-by:b',
      'alternative:db-x',
      'confused-with:c',
    ])
  })

  it('draws prerequisites to the left and dependents to the right, with arrows from what needs to what is needed', () => {
    const hood = neighbourhood('b', [], index, { relations: all })
    expect(hood.position.get('a')?.col).toBe(-1)
    expect(hood.position.get('c')?.col).toBe(1)
    expect(hood.edges).toEqual([
      { from: 'b', to: 'a', relation: 'requires' },
      { from: 'c', to: 'b', relation: 'requires' },
    ])
  })

  it('expands a neighbour, filters by relationship and domain, and counts what it hides', () => {
    expect(neighbourhood('b', ['c'], index, { relations: all }).nodes).toContain('db-x')
    const onlyRequires = neighbourhood('b', [], index, { relations: new Set(['requires']) })
    expect(onlyRequires.nodes).toEqual(['a', 'b'])
    expect(onlyRequires.hidden).toBe(1)
    const domain = neighbourhood('c', [], index, { relations: all, domain: 'databases' })
    expect(domain.nodes).toEqual(['c', 'db-x'])
  })

  it('walks the prerequisite chain nearest first', () => {
    expect(prerequisiteChain('c', index)).toEqual(['b', 'a'])
  })

  it('stays within its size limit on the real registry, and every edge joins drawn nodes', async () => {
    const content = await testContent()
    const real = buildGraphIndex(content.knowledge)
    for (const concept of content.knowledge) {
      const hood = neighbourhood(
        concept.id,
        neighbours(concept.id, real).map((n) => n.id),
        real,
        { relations: all },
      )
      expect(hood.nodes.length).toBeLessThanOrEqual(MAX_NODES)
      for (const e of hood.edges) expect(hood.nodes.includes(e.from) && hood.nodes.includes(e.to)).toBe(true)
      expect(prerequisiteChain(concept.id, real)).not.toContain(concept.id)
    }
  })
})
