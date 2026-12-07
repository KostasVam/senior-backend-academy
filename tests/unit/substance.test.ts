import { describe, expect, it } from 'vitest'
import { ConceptSchema, FoundationTopicSchema, type Concept } from '@/domain/content/knowledge'
import { conceptSubstance, substanceByConcept, topicStatus } from '@/domain/content/substance'
import { testContent } from '../helpers'

const REVIEWED = {
  status: 'reviewed',
  method: 'docs',
  on: '2026-12-07',
  by: 'second-model',
  checks: ['claims'],
} as const

function concept(over: Partial<Parameters<typeof ConceptSchema.parse>[0]> = {}): Concept {
  return ConceptSchema.parse({
    id: 'sample-concept',
    title: 'Sample',
    domain: 'python',
    summary: 'A sample concept used to test the substantive coverage rule, nothing more.',
    modules: [],
    objectives: [
      { id: 'one', level: 1, text: 'Explain one thing.', relevance: 'essential' },
      { id: 'two', level: 2, text: 'Apply another thing.', relevance: 'expected' },
    ],
    resources: [{ kind: 'primer', id: 'python/object-model' }],
    assessments: [
      { kind: 'question', id: 'q1', objective: 'one', dimensions: ['recognition'] },
      { kind: 'question', id: 'q2', objective: 'two', dimensions: ['application'] },
    ],
    review: REVIEWED,
    ...over,
  })
}

function topic(concepts: string[], deferred?: string) {
  return FoundationTopicSchema.parse({
    domain: 'python',
    id: 'sample-topic',
    title: 'Sample topic',
    audit: { coverage: 'none', found: [], note: 'Sample.' },
    concepts,
    ...(deferred ? { deferred } : {}),
  })
}

describe('substantive coverage', () => {
  it('needs review, instruction, every objective assessed and two questions', () => {
    expect(conceptSubstance(concept(), []).substantive).toBe(true)
    expect(
      conceptSubstance(
        concept({ review: { status: 'draft', on: '2026-12-07', by: 'author', limitations: 'Not reviewed.' } }),
        [],
      ).substantive,
    ).toBe(false)
    expect(conceptSubstance(concept({ resources: [] }), []).instruction).toBe(false)
    const oneObjective = conceptSubstance(
      concept({ assessments: [{ kind: 'question', id: 'q1', objective: 'one', dimensions: ['recognition'] }] }),
      [],
    )
    expect(oneObjective).toMatchObject({ assessedObjectives: 1, testOut: false, substantive: false })
  })

  it('counts a lesson that teaches an objective as instruction', async () => {
    const content = await testContent()
    const lesson = content.lessons.find((l) => l.review.status !== 'draft')!
    const taught = lesson.objectives[0]!.concept
    const c = content.knowledge.find((k) => k.id === taught)!
    expect(conceptSubstance({ ...c, resources: [] }, [lesson]).instruction).toBe(true)
    // The same lesson as a draft does not count yet.
    const draft = {
      ...lesson,
      review: { status: 'draft' as const, on: '2026-12-07', by: 'author' as const, limitations: 'Not yet reviewed.' },
    }
    expect(conceptSubstance({ ...c, resources: [] }, [draft]).instruction).toBe(false)
  })

  it('counts only questions that exist when a question list is given', () => {
    expect(conceptSubstance(concept(), [], new Set(['q1'])).testOut).toBe(false)
  })

  it('reports a topic as substantive only when every concept is, and keeps deferred and open apart', () => {
    const weak = concept({ id: 'weak-concept', resources: [] })
    const substance = substanceByConcept([concept(), weak], [])
    expect(topicStatus(topic(['sample-concept']), substance)).toBe('substantive')
    expect(topicStatus(topic(['sample-concept', 'weak-concept']), substance)).toBe('mapped')
    expect(topicStatus(topic([]), substance)).toBe('open')
    expect(topicStatus(topic([], 'Rarely examined in backend interviews; revisit after Part 5.'), substance)).toBe(
      'deferred',
    )
  })
})
