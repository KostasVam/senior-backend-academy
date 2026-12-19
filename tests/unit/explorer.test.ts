import { describe, expect, it } from 'vitest'
import { validateExplorer } from '@/content-tools/explorer'
import type { ComparisonInput, KnowledgePathInput, KnowledgePath } from '@/domain/content/explorer'
import { comparisonsOf, nextPathStep, pathProgress, pathsThrough } from '@/domain/concepts/paths'
import { historyByItem } from '@/domain/analytics/selectors'
import type { Attempt } from '@/domain/types'
import { DAY, HOUR, makeAttempt, T0, testContent } from '../helpers'

const review = { status: 'draft' as const, on: '2026-12-07', by: 'author' as const, limitations: 'Fixture.' }
const option = (label: string, concept?: string) => ({
  label,
  ...(concept ? { concept } : {}),
  mechanism: 'How it works.',
  assumes: 'What it needs.',
  goodFor: 'Where it fits.',
  limits: 'Where it stops.',
  failsBy: 'What is observed when it fails.',
})
const comparison = (extra: Partial<ComparisonInput> = {}): ComparisonInput => ({
  id: 'fixture-comparison',
  title: 'Fixture comparison',
  concepts: ['optimistic-locking', 'row-locking'],
  sharedPurpose: 'Both stop concurrent writers from losing each other’s updates.',
  confusion: 'Both are called locking.',
  options: [option('Optimistic', 'optimistic-locking'), option('Pessimistic', 'row-locking')],
  decision: [
    { when: 'Conflicts are rare', prefer: 'Optimistic', because: 'No waiting.' },
    { when: 'Conflicts are frequent', prefer: 'Pessimistic', because: 'No wasted work.' },
  ],
  references: [
    {
      title: 'PostgreSQL: explicit locking',
      url: 'https://www.postgresql.org/docs/current/explicit-locking.html',
      kind: 'official',
    },
  ],
  review,
  ...extra,
})

async function findings(comparisons: unknown[], paths: unknown[]) {
  const content = await testContent()
  const out: string[] = []
  validateExplorer({ ...content, comparisons: comparisons as never[], paths: paths as never[] }, (f) =>
    out.push(`${f.level}:${f.where}:${f.message}`),
  )
  return out
}

describe('comparison and path validation', () => {
  it('accepts a consistent comparison', async () => {
    expect(await findings([comparison()], [])).toEqual([])
  })

  it('rejects unknown concepts, foreign option concepts and decisions for missing options', async () => {
    const out = await findings(
      [
        comparison({
          concepts: ['optimistic-locking', 'no-such-concept'],
          options: [option('Optimistic', 'optimistic-locking'), option('Pessimistic', 'row-locking')],
          decision: [
            { when: 'a', prefer: 'Optimistic', because: 'b' },
            { when: 'c', prefer: 'Serializable', because: 'd' },
          ],
        }),
      ],
      [],
    )
    expect(out.some((f) => f.includes('unknown concept "no-such-concept"'))).toBe(true)
    expect(out.some((f) => f.includes('names concept "row-locking"'))).toBe(true)
    expect(out.some((f) => f.includes('prefers "Serializable"'))).toBe(true)
    expect(out.some((f) => f.startsWith('warning') && f.includes('never prefers "Pessimistic"'))).toBe(true)
  })

  it('requires a path to cross foundation domains, end in practice and point at things that exist', async () => {
    const content = await testContent()
    const practice = (concept: string) =>
      content.knowledgeById.get(concept)!.assessments.find((a) => a.kind === 'question')!.id
    const question = practice('mvcc')
    const path = (steps: KnowledgePathInput['steps']): KnowledgePathInput => ({
      id: 'fixture-path',
      title: 'Fixture path',
      goal: 'Explain a commit.',
      audience: 'Anyone.',
      steps,
      review,
    })
    const why = 'Because.'
    expect(
      await findings(
        [],
        [
          path([
            { kind: 'concept', ref: 'storage-and-durability', why },
            { kind: 'concept', ref: 'transaction-acid', why },
            { kind: 'concept', ref: 'mvcc', why },
            { kind: 'question', ref: question, why },
            { kind: 'question', ref: practice('storage-and-durability'), why },
            { kind: 'question', ref: practice('transaction-acid'), why },
          ]),
        ],
      ),
    ).toEqual([])
    const bad = await findings(
      [],
      [
        path([
          { kind: 'concept', ref: 'transaction-acid', why },
          { kind: 'concept', ref: 'mvcc', why },
          { kind: 'concept', ref: 'mvcc', why },
          { kind: 'lesson', ref: 'no-such-lesson', why },
        ]),
      ],
    )
    expect(bad.some((f) => f.includes('appears twice'))).toBe(true)
    expect(bad.some((f) => f.includes('unknown lesson'))).toBe(true)
    expect(bad.some((f) => f.includes('must cross foundation domains'))).toBe(true)
    expect(bad.some((f) => f.includes('must include practice'))).toBe(true)

    // A question practised with support in a lesson of the path is not an independent check after it.
    const lesson = content.lessons.find((l) => l.segments.some((g) => g.type === 'guided'))!
    const guided = lesson.segments.flatMap((g) => (g.type === 'guided' ? [g.item.id] : []))[0]!
    const repeat = await findings(
      [],
      [
        path([
          { kind: 'concept', ref: 'storage-and-durability', why },
          { kind: 'concept', ref: 'mvcc', why },
          { kind: 'lesson', ref: lesson.id, why },
          { kind: 'question', ref: guided, why },
        ]),
      ],
    )
    expect(repeat.some((f) => f.includes('practised with support'))).toBe(true)
  })
})

describe('path progress', () => {
  const path: KnowledgePath = {
    id: 'p',
    title: 'P',
    goal: 'G',
    audience: 'A',
    review,
    steps: [
      { kind: 'concept', ref: 'mvcc', why: 'w' },
      { kind: 'lesson', ref: 'some-lesson', why: 'w' },
      { kind: 'comparison', ref: 'some-comparison', why: 'w' },
      { kind: 'question', ref: 'q-right', why: 'w' },
      { kind: 'question', ref: 'q-wrong', why: 'w' },
      { kind: 'question', ref: 'q-unseen', why: 'w' },
    ],
  }
  const evidenceOf = (attempts: Attempt[]) => ({
    conceptEvidence: new Map(),
    history: historyByItem(attempts, {}),
    concepts: new Map(),
    computedAt: T0 + DAY,
  })
  it('counts only answers: reading steps carry no status and never count', () => {
    const attempts = [
      makeAttempt({ itemId: 'q-right', answeredAt: T0 }),
      makeAttempt({ itemId: 'q-wrong', answeredAt: T0, grading: { kind: 'auto', raw: 0, correct: false } }),
    ]
    const progress = pathProgress(path, evidenceOf(attempts))
    expect(progress.statuses).toEqual(['none', 'reading', 'reading', 'shown', 'tried', 'none'])
    expect(progress).toMatchObject({ countable: 4, shown: 1, tried: 1 })
  })

  it('shows a practice step only from an independent correct answer: not with a hint, not from a repeat (Part 9A)', () => {
    const hinted = [makeAttempt({ itemId: 'q-right', answeredAt: T0, hintsUsed: 1 })]
    expect(pathProgress(path, evidenceOf(hinted)).statuses[3]).toBe('tried')
    // Wrong, then correct an hour after seeing the answer: the repeat is not independent.
    const repeat = [
      makeAttempt({ itemId: 'q-right', answeredAt: T0, grading: { kind: 'auto', raw: 0, correct: false } }),
      makeAttempt({ itemId: 'q-right', answeredAt: T0 + HOUR, startedAt: T0 + HOUR - 60_000 }),
    ]
    expect(pathProgress(path, evidenceOf(repeat)).statuses[3]).toBe('tried')
  })

  it('finds the comparisons and paths that involve a concept, including through a lesson', async () => {
    const content = await testContent()
    const c = comparison() as never
    expect(comparisonsOf('row-locking', [c])).toHaveLength(1)
    expect(comparisonsOf('mvcc', [c])).toHaveLength(0)
    const lesson = content.lessons.find((l) => l.objectives.length > 0)!
    const concept = lesson.objectives[0]!.concept
    const viaLesson: KnowledgePath = { ...path, steps: [{ kind: 'lesson', ref: lesson.id, why: 'w' }] }
    expect(pathsThrough(concept, [viaLesson], content.lessons)).toHaveLength(1)
  })
})

describe('where to continue a path (usability finding U13)', () => {
  it('starts at the beginning, then continues at the study steps before the first step not yet shown', () => {
    expect(nextPathStep(['none', 'reading', 'none'])).toBe(0)
    expect(nextPathStep(['reading', 'none'])).toBe(0)
    expect(nextPathStep(['shown', 'reading', 'reading', 'tried', 'none'])).toBe(1)
    expect(nextPathStep(['shown', 'shown', 'none'])).toBe(2)
    expect(nextPathStep(['shown', 'reading', 'shown'])).toBeUndefined()
  })
})
