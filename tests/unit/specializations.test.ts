/**
 * Part 6 (P6.11): specializations over the shared curriculum. The validator refuses anything
 * that does not exist or cannot be assessed, progress comes from evidence only, and the
 * shipped set is eleven tracks (the eleventh, Cloud and platform engineering, from Part 7E) and one extension, each stating its limits.
 */
import { describe, expect, it } from 'vitest'
import type { RawContent } from '@/content/repository'
import { SpecializationSchema, type Specialization, type SpecializationInput } from '@/domain/content/specialization'
import { validateSpecializations } from '@/content-tools/specializations'
import { specializationProgress, stepRoute } from '@/domain/specializations/progress'
import { computeConceptEvidence } from '@/domain/concepts/evidence'
import type { PathEvidence } from '@/domain/concepts/paths'
import { historyByItem } from '@/domain/analytics/selectors'
import type { Concept } from '@/domain/content/knowledge'
import { DAY, HOUR, makeAttempt, T0 } from '../helpers'
import { GOAL_BY_ID } from '@/content/goals'

const review = { status: 'draft' as const, on: '2026-12-11' }

function spec(patch: Partial<SpecializationInput> = {}): SpecializationInput {
  return {
    id: 'toy-track',
    kind: 'track',
    title: 'Toy track',
    summary: 'A toy.',
    audience: 'Testers.',
    objectives: ['Explain one.', 'Explain two.', 'Explain three.'],
    stages: [
      { id: 'one', title: 'One', summary: 'First.', concepts: ['c1'], steps: [{ kind: 'project', ref: 'p/s', why: 'Build it.' }], practice: ['algorithms/core-structures'] },
      { id: 'two', title: 'Two', summary: 'Second.', concepts: ['c3'], steps: [{ kind: 'question', ref: 'q1', why: 'Answer it.' }] },
    ],
    projects: [{ ref: 'p', why: 'The project.' }],
    capstone: { project: 'p', why: 'Everything.' },
    boundaries: ['Not a certification.'],
    review,
    ...patch,
  }
}

function raw(specializations: unknown[]): RawContent {
  return {
    questions: [{ id: 'q1', module: 'algorithms' }, { id: 'q2', module: 'algorithms' }, { id: 'q3', module: 'algorithms' }],
    knowledge: [
      { id: 'c1', domain: 'algorithms', assessments: [{ kind: 'question', id: 'q1' }, { kind: 'question', id: 'q2' }] },
      { id: 'c2', domain: 'algorithms', assessments: [] },
      { id: 'c3', domain: 'algorithms', assessments: [{ kind: 'question', id: 'q3' }, { kind: 'question', id: 'q2' }] },
    ],
    lessons: [],
    comparisons: [],
    visualizers: [],
    exercises: [],
    designs: [],
    incidents: [],
    projects: [{ id: 'p', stages: [{ id: 's' }] }],
    specializations,
  } as unknown as RawContent
}

function findings(list: unknown[], level: 'error' | 'warning' = 'error'): string[] {
  const out: string[] = []
  validateSpecializations(raw(list), (f) => f.level === level && out.push(f.message))
  return out
}

describe('specialization validation', () => {
  it('accepts a complete track', () => {
    expect(SpecializationSchema.safeParse(spec()).success).toBe(true)
    expect(findings([spec()])).toEqual([])
  })

  it('lets only project steps name a stage', () => {
    const bad = spec({ stages: [{ id: 'one', title: 'One', summary: 'x', concepts: ['c1'], steps: [{ kind: 'lesson', ref: 'a/b', why: 'x' }] }, spec().stages![1]!] })
    expect(SpecializationSchema.safeParse(bad).success).toBe(false)
  })

  it('refuses unknown references and concepts it cannot assess', () => {
    const s = spec({
      foundations: ['nope'],
      advanced: ['c1'],
      stages: [
        { id: 'one', title: 'One', summary: 'x', concepts: ['c1', 'c2'], steps: [{ kind: 'project', ref: 'p/missing', why: 'x' }], practice: ['algorithms/nothing'] },
        { id: 'two', title: 'Two', summary: 'y', concepts: ['c3'], steps: [{ kind: 'exercise', ref: 'e9', why: 'x' }] },
      ],
      goalId: 'no-such-goal',
    })
    expect(findings([s])).toEqual(
      expect.arrayContaining([
        'unknown concept "nope"',
        'stage "one": unknown project "p/missing"',
        'stage "one": unknown subtopic "algorithms/nothing"',
        'stage "two": unknown exercise "e9"',
        'concept "c1" is both core and advanced',
        'core concept "c2" has no mapped question, so the track cannot assess it',
        'unknown goal "no-such-goal"',
      ]),
    )
  })

  it('warns when a project stage comes before the stages it depends on, unless its why says so', () => {
    const content = raw([spec()]) as unknown as { projects: unknown[] }
    content.projects = [{ id: 'p', stages: [{ id: 's0', dependsOn: [] }, { id: 's', dependsOn: ['s0'] }] }]
    const out: string[] = []
    validateSpecializations(content as unknown as RawContent, (f) => f.level === 'warning' && out.push(f.message))
    expect(out).toEqual([expect.stringContaining('project:p/s comes before the stages it depends on (s0)')])
    const said = spec()
    said.stages![0]!.steps = [{ kind: 'project', ref: 'p/s', why: 'After the earlier stages of this project (s0): build it.' }]
    const quiet: string[] = []
    const content2 = raw([said]) as unknown as { projects: unknown[] }
    content2.projects = content.projects
    validateSpecializations(content2 as unknown as RawContent, (f) => f.level === 'warning' && quiet.push(f.message))
    expect(quiet).toEqual([])
  })

  it('requires a track to name projects and a capstone, but not an extension', () => {
    const { capstone: _c, ...rest } = spec({ projects: [] })
    expect(findings([rest])).toEqual(expect.arrayContaining(['a track names a suggested capstone project', 'a track names at least one engineering project or project stage']))
    expect(findings([{ ...rest, kind: 'extension' }])).toEqual([])
  })
})

describe('specialization progress', () => {
  // Two toy concepts, each with one essential objective and two mechanism questions.
  const toy = (id: string) =>
    ({
      id,
      objectives: [{ id: `${id}-o`, level: 1, text: 'Explain it.', relevance: 'essential' }],
      assessments: ['a', 'b'].map((x) => ({ kind: 'question', id: `${id}-${x}`, objective: `${id}-o`, dimensions: ['mechanism'] })),
    }) as unknown as Concept
  const concepts = [toy('c1'), toy('c3')]
  const wrong = { grading: { kind: 'auto' as const, raw: 0, correct: false } }
  /** `shown`: both questions correct; `tried`: one wrong answer; `once`: one correct answer only. */
  const evidence = (shown: string[], tried: string[], once: string[] = []): PathEvidence => {
    const attempts = [
      ...shown.flatMap((c) => [makeAttempt({ itemId: `${c}-a`, answeredAt: T0 }), makeAttempt({ itemId: `${c}-b`, answeredAt: T0 + HOUR })]),
      ...tried.map((c) => makeAttempt({ itemId: `${c}-a`, answeredAt: T0, ...wrong })),
      ...once.map((c) => makeAttempt({ itemId: `${c}-a`, answeredAt: T0 })),
      makeAttempt({ itemId: 'q1', answeredAt: T0 }),
    ]
    return {
      conceptEvidence: computeConceptEvidence(concepts, attempts, T0 + DAY, {}),
      history: historyByItem(attempts, {}),
      concepts: new Map(concepts.map((c) => [c.id, c])),
      computedAt: T0 + DAY,
    }
  }

  it('comes from evidence only: projects are study and never complete a stage', () => {
    const s = SpecializationSchema.parse(spec()) as Specialization
    const none = specializationProgress(s, evidence([], []))
    expect(none.concepts).toEqual({ shown: 0, tried: 0, total: 2 })
    expect(none.stages[0]!.steps).toEqual(['reading'])
    expect(none.next).toBe(0)
    const some = specializationProgress(s, evidence(['c1'], ['c3']))
    expect(some.concepts).toEqual({ shown: 1, tried: 1, total: 2 })
    expect(some.stages[1]!.steps).toEqual(['shown'])
    expect(some.next).toBe(1)
    expect(specializationProgress(s, evidence(['c1', 'c3'], [])).next).toBeUndefined()
  })

  it('counts a concept as shown only when it is demonstrated: one correct answer is not enough (Part 9A, finding E)', () => {
    const s = SpecializationSchema.parse(spec()) as Specialization
    expect(specializationProgress(s, evidence([], [], ['c1'])).concepts).toEqual({ shown: 0, tried: 1, total: 2 })
  })

  it('routes a project stage to the project page at that stage', () => {
    expect(stepRoute({ kind: 'project', ref: 'ferry-reservation/concurrency' })).toBe('/projects/ferry-reservation?stage=concurrency')
    expect(stepRoute({ kind: 'exercise', ref: 'exercise-py-lru-cache' })).toBe('/code/exercise-py-lru-cache')
  })
})

describe('the shipped specializations', () => {
  const files = import.meta.glob('@/content/specializations/*.ts', { eager: true, import: 'default' }) as Record<string, Specialization>
  const all = Object.values(files)

  it('are eleven tracks and one extension, each stating its limits', () => {
    expect(all.filter((s) => s.kind === 'track')).toHaveLength(11)
    expect(all.filter((s) => s.kind === 'extension')).toHaveLength(1)
    for (const s of all) expect(s.boundaries.length).toBeGreaterThan(0)
    expect(new Set(all.map((s) => s.id)).size).toBe(all.length)
  })

  it('the cloud platform goal lists exactly the core concepts of its specialization (P9A.13 review)', () => {
    const cloud = all.find((s) => s.id === 'cloud-platform-engineering')!
    const goal = GOAL_BY_ID.get(cloud.goalId!)!
    const core = new Set(cloud.stages.flatMap((st) => st.concepts))
    expect(new Set(goal.scope.concepts)).toEqual(core)
  })

  it('never claim a certification or qualification', () => {
    for (const s of all) {
      const text = [s.title, s.summary, s.audience, ...s.objectives].join(' ').toLowerCase()
      expect(text).not.toMatch(/\bcertif(y|ied|ication)\b|\bqualif(y|ies|ied)\b/)
    }
  })
})
