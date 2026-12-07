import { describe, expect, it } from 'vitest'
import { conceptHandbook, HANDBOOK_VIEWS } from '@/domain/concepts/handbook'
import { conceptSegments, handbookProblems } from '@/domain/content/handbook'
import type { Lesson } from '@/domain/content/lesson'
import { testContent } from '../helpers'

const review = { status: 'draft' as const, on: '2026-12-07', by: 'author' as const, limitations: 'Test fixture.' }

function lesson(id: string, concepts: string[]): Lesson {
  return {
    id,
    title: id,
    objectives: concepts.map((c) => ({ concept: c, objective: 'o' })),
    level: 1,
    prerequisites: [],
    minutes: 10,
    segments: [
      { id: 'intro', type: 'explanation', title: 'Intro', depths: { refresher: 'r', mechanism: 'm' } },
      {
        id: 'pic',
        type: 'diagram',
        title: 'Pic',
        purpose: 'p',
        exhibit: { id: 'x', kind: 'table', columns: ['a'], rows: [['1']] },
        alt: 'a'.repeat(40),
      },
      { id: 'check', type: 'recall', title: 'Check', item: { kind: 'question', id: 'q' } },
    ],
    completion: { attempt: ['check'] },
    resources: [],
    review,
  }
}

describe('handbook index', () => {
  const single = lesson('single', ['a'])
  const several = lesson('several', ['a', 'b'])

  it('gives a one-concept lesson all its explanation, diagram and example segments, and nothing to other concepts', () => {
    expect(conceptSegments('a', [single], []).map((s) => s.segment.id)).toEqual(['intro', 'pic'])
    expect(conceptSegments('b', [single], [])).toEqual([])
  })

  it('uses the index for a lesson that teaches several concepts, and never includes practice segments', () => {
    expect(conceptSegments('b', [several], [])).toEqual([])
    const index = [{ concept: 'b', segments: ['several/pic'] }]
    expect(conceptSegments('b', [several], index).map((s) => `${s.lesson.id}/${s.segment.id}`)).toEqual(['several/pic'])
    expect(conceptSegments('b', [several], [{ concept: 'b', segments: ['several/check'] }])).toEqual([])
  })

  it('reports unknown and wrong references', () => {
    const problems = handbookProblems(
      [
        { concept: 'b', segments: ['several/intro', 'several/check', 'missing/intro', 'several/nope'] },
        { concept: 'c', segments: ['several/intro'] },
        { concept: 'a', segments: ['single/intro'] },
      ],
      [single, several],
      new Set(['a', 'b']),
    )
    const messages = problems.map((p) => `${p.level} ${p.where} ${p.message}`)
    expect(messages).toContain('error handbook:b several/check: a recall segment does not explain a concept')
    expect(messages).toContain('error handbook:b missing/intro: unknown lesson')
    expect(messages).toContain('error handbook:b several/nope: unknown segment')
    expect(messages).toContain('error handbook:c unknown concept')
    expect(messages).toContain('error handbook:c several/intro: the lesson does not teach this concept')
    expect(messages).toContain(
      'warning handbook:a single/intro: the lesson teaches only this concept, so the entry is not needed',
    )
    expect(messages.some((m) => m.includes('several/intro') && m.includes('handbook:b'))).toBe(false)
  })
})

describe('concept handbook views', () => {
  it('builds for every registry concept, always offers progress and a refresher, and offers other views only with content', async () => {
    const content = await testContent()
    for (const c of content.knowledge) {
      const book = conceptHandbook(c, content)
      expect(book.views[0]).toBe('overview')
      expect(book.views).toContain('refresher')
      expect(book.views.every((v) => HANDBOOK_VIEWS.includes(v))).toBe(true)
      if (book.views.includes('mechanism'))
        expect(book.explanations.mechanism.length + book.diagrams.length).toBeGreaterThan(0)
      for (const m of book.misconceptions) expect(content.questionById.get(m.itemId)).toBeDefined()
    }
  })

  it('finds the explanations of every concept a lesson teaches', async () => {
    const content = await testContent()
    const taught = new Set(content.lessons.flatMap((l) => l.objectives.map((o) => o.concept)))
    const without = [...taught].filter(
      (id) => conceptHandbook(content.knowledgeById.get(id)!, content).segments.length === 0,
    )
    expect(without).toEqual([])
  })
})
