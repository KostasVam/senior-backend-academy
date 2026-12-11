import { describe, expect, it } from 'vitest'
import type { RawContent } from '@/content/repository'
import { impossibleDimensions, prerequisiteCycles, renderFoundationsMarkdown, validateKnowledge } from '@/content-tools/knowledge'
import type { ConceptInput, FoundationTopic } from '@/domain/content/knowledge'
import { defineKnowledge } from '@/content/define'

const review = { status: 'draft' as const, on: '2026-12-07' }

function concept(id: string, extra: Partial<ConceptInput> = {}): ConceptInput {
  return {
    id,
    title: id,
    domain: 'data-structures',
    summary: 'A concept used only by the tests, long enough to pass the summary minimum.',
    modules: [],
    objectives: [{ id: 'explain', level: 1, text: 'Explain it.', relevance: 'essential' }],
    review,
    ...extra,
  }
}

function raw(knowledge: ConceptInput[], foundations: FoundationTopic[] = []): RawContent {
  return {
    questions: [
      { id: 'q-choice', interaction: 'single', difficulty: 'foundational' },
      { id: 'q-open', interaction: 'open', difficulty: 'intermediate' },
      { id: 'q-expert', interaction: 'single', difficulty: 'expert' },
    ] as unknown as RawContent['questions'],
    concepts: [{ id: 'card-1' }] as unknown as RawContent['concepts'],
    designs: [],
    incidents: [],
    tracks: [],
    exercises: [{ id: 'ex-1', difficulty: 'intermediate' }] as unknown as RawContent['exercises'],
    primers: [{ module: 'algorithms', subtopic: 'core-structures' }] as unknown as RawContent['primers'],
    knowledge: defineKnowledge(knowledge),
    foundations,
    lessons: [],
    handbook: [],
    glossary: [],
    comparisons: [],
    paths: [],
    visualizers: [],
    projects: [],
    specializations: [],
    sources: {},
  }
}

function findings(r: RawContent, partial = false) {
  const out: { level: string; where: string; message: string }[] = []
  validateKnowledge(r, (f) => out.push(f), { partial })
  return out
}

describe('concept registry validation', () => {
  it('accepts a well-formed registry', () => {
    const r = raw([
      concept('array', { resources: [{ kind: 'primer', id: 'algorithms/core-structures' }] }),
      concept('hash-table', {
        prerequisites: ['array'],
        related: ['array'],
        assessments: [
          { kind: 'question', id: 'q-choice', objective: 'explain', dimensions: ['recognition', 'mechanism'] },
          { kind: 'question', id: 'q-open', objective: 'explain', dimensions: ['recall', 'communication'] },
          { kind: 'exercise', id: 'ex-1', objective: 'explain', dimensions: ['application'] },
        ],
      }),
    ])
    expect(findings(r)).toEqual([])
  })

  it('rejects duplicate ids, unknown references and self references', () => {
    const r = raw([concept('a', { prerequisites: ['missing'], related: ['a'] }), concept('a')])
    const messages = findings(r).map((f) => f.message)
    expect(messages).toContain('duplicate concept id')
    expect(messages).toContain('prerequisites: unknown concept "missing"')
    expect(messages).toContain('related: refers to itself')
  })

  it('rejects prerequisite cycles but allows cycles among related concepts', () => {
    const r = raw([
      concept('a', { prerequisites: ['b'], related: ['b'] }),
      concept('b', { prerequisites: ['c'], related: ['a'] }),
      concept('c', { prerequisites: ['a'] }),
    ])
    const cycles = findings(r).filter((f) => f.message.startsWith('prerequisite cycle'))
    expect(cycles).toHaveLength(1)
    expect(cycles[0]!.message).toBe('prerequisite cycle: a -> b -> c -> a')
  })

  it('finds every distinct cycle once', () => {
    expect(
      prerequisiteCycles([
        { id: 'a', prerequisites: ['b'] },
        { id: 'b', prerequisites: ['a', 'c'] },
        { id: 'c', prerequisites: ['c'] },
      ]),
    ).toEqual([['a', 'b', 'a'], ['c', 'c']])
  })

  it('rejects dimensions an item cannot exercise', () => {
    const r = raw([
      concept('x', {
        assessments: [
          { kind: 'question', id: 'q-choice', objective: 'explain', dimensions: ['recall'] },
          { kind: 'question', id: 'q-open', objective: 'explain', dimensions: ['recognition'] },
          { kind: 'exercise', id: 'ex-1', objective: 'explain', dimensions: ['communication'] },
        ],
      }),
    ])
    const messages = findings(r).map((f) => f.message)
    expect(messages).toContain('assessment question "q-choice": a single item cannot give "recall" evidence')
    expect(messages).toContain('assessment question "q-open": a open item cannot give "recognition" evidence')
    expect(messages).toContain('assessment exercise "ex-1": a exercise item cannot give "communication" evidence')
  })

  it('never lets content declare retention, which is derived from delayed attempts', () => {
    const r = raw([concept('x', { assessments: [{ kind: 'question', id: 'q-choice', objective: 'explain', dimensions: ['retention' as 'recall'] }] })])
    expect(findings(r).some((f) => f.message.startsWith('schema:'))).toBe(true)
    expect(impossibleDimensions('question', 'single')).toEqual(['recall', 'communication'])
  })

  it('allows one objective per item and concept, so an item is never counted twice', () => {
    const r = raw([
      concept('x', {
        objectives: [
          { id: 'explain', level: 1, text: 'Explain it.', relevance: 'essential' },
          { id: 'apply', level: 2, text: 'Apply it.', relevance: 'expected' },
        ],
        assessments: [
          { kind: 'question', id: 'q-choice', objective: 'explain', dimensions: ['recognition'] },
          { kind: 'question', id: 'q-choice', objective: 'apply', dimensions: ['application'] },
        ],
      }),
    ])
    expect(findings(r).map((f) => f.message)).toContain(
      'assessment "question:q-choice" is listed twice; one item gives evidence for one objective of a concept',
    )
  })

  it('rejects unknown items and objectives', () => {
    const r = raw([concept('x', { assessments: [{ kind: 'question', id: 'nope', objective: 'explain', dimensions: ['recognition'] }, { kind: 'question', id: 'q-choice', objective: 'other', dimensions: ['recognition'] }] })])
    const messages = findings(r).map((f) => f.message)
    expect(messages).toContain('assessment question "nope": unknown item "nope"')
    expect(messages).toContain('assessment question "q-choice": unknown objective "other"')
  })

  it('warns when an item difficulty does not fit the objective level', () => {
    const r = raw([concept('x', { assessments: [{ kind: 'question', id: 'q-expert', objective: 'explain', dimensions: ['mechanism'] }] })])
    expect(findings(r)).toEqual([
      { level: 'warning', where: 'concept:x', message: 'assessment question "q-expert": a expert item assesses level-1 objective "explain"' },
    ])
  })

  it('warns about a concept that nothing teaches or assesses', () => {
    expect(findings(raw([concept('lonely')]))).toEqual([{ level: 'warning', where: 'concept:lonely', message: 'nothing teaches or assesses this concept yet' }])
  })

  it('skips cross-file references in a partial run', () => {
    const r = raw([concept('a', { prerequisites: ['elsewhere'], resources: [{ kind: 'primer', id: 'algorithms/core-structures' }] })])
    expect(findings(r, true)).toEqual([])
  })

  it('checks the foundations checklist', () => {
    const topic: FoundationTopic = {
      domain: 'data-structures',
      id: 'hash-tables',
      title: 'Hash tables',
      audit: { coverage: 'partial', found: [{ kind: 'question', id: 'gone' }], note: 'Test topic.' },
      concepts: ['unknown-concept'],
    }
    const messages = findings(raw([], [topic, topic])).map((f) => f.message)
    expect(messages).toContain('duplicate topic')
    expect(messages).toContain('audit: unknown question "gone"')
    expect(messages).toContain('unknown concept "unknown-concept"')
  })
})

describe('foundations report', () => {
  it('counts audit coverage, modelled topics and mapped items from the content', () => {
    const r = raw(
      [concept('hash-table', { assessments: [{ kind: 'question', id: 'q-choice', objective: 'explain', dimensions: ['recognition'] }] })],
      [
        { domain: 'data-structures', id: 'hash-tables', title: 'Hash tables', audit: { coverage: 'partial', found: [], note: 'n' }, concepts: ['hash-table'] },
        { domain: 'data-structures', id: 'tries', title: 'Tries', audit: { coverage: 'none', found: [], note: 'n' }, concepts: [] },
        { domain: 'data-structures', id: 'skip-lists', title: 'Skip lists', audit: { coverage: 'none', found: [], note: 'n' }, concepts: [], deferred: 'Rarely asked; deferred after the core structures.' },
      ],
    )
    const md = renderFoundationsMarkdown(r)
    // Topics, none, advanced only, partial, foundational, mapped, taught and assessed, deferred, concepts.
    expect(md).toContain('| Data structures | 3 | 2 | 0 | 1 | 0 | 1 | 0 | 1 | 1 |')
    expect(md).toContain('Assessable items mapped to at least one concept: 1 of 4.')
    expect(md).toContain('| Tries | None | - | not modelled | Not covered | n |')
    expect(md).toContain('| Skip lists | None | - | not modelled | Deferred: Rarely asked; deferred after the core structures. | n |')
    expect(md).toContain('| Hash tables | Partial | - | hash-table | Mapped, not yet substantive | n |')
    expect(md).toContain(
      '| hash-table | Data structures | - | 1 | L1 | recognition 1 | - | draft | recall, mechanism, application, transfer | draft; nothing teaches it; 1 question(s); Test Out needs 2 |',
    )
  })
})
