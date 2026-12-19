/**
 * Part 6 (P6.1): the project content type and validator, the `project` resource kind, and the
 * rules that keep project work out of mastery. Also the confidence correction for design and
 * incident attempts: what a real confidence changes (the review interval) and what it does not
 * (the score, calibration).
 */
import { describe, expect, it } from 'vitest'
import type { RawContent } from '@/content/repository'
import { ProjectSchema, stageOrder, type ProjectInput } from '@/domain/content/project'
import { RESOURCE_DESCRIPTORS, resourceRoute } from '@/domain/content/resources'
import { validateProjects } from '@/content-tools/projects'
import { summarize } from '@/domain/analytics/selectors'
import { attemptScore } from '@/domain/scoring'
import { gradeAttempt } from '@/domain/srs'
import { derive } from '@/domain/replay'
import { parseImport } from '@/domain/persistence/exportImport'
import { deleteProject, metaOf, saveProject, useApp } from '@/app/store'
import { makeAttempt, testContent } from '../helpers'
import goldenV5 from '../fixtures/exports/v5.json'

const review = { status: 'draft' as const, on: '2026-12-08' }

function project(patch: Partial<ProjectInput> = {}): ProjectInput {
  return {
    id: 'toy',
    rev: 1,
    title: 'Toy project',
    summary: 'A toy.',
    purpose: 'Testing the validator.',
    domain: 'foundations',
    level: 1,
    language: 'java',
    technologies: ['Java 21'],
    hours: { min: 2, max: 4 },
    objectives: [{ concept: 'c1', objective: 'explain' }],
    toolchain: [{ tool: 'JDK', version: '21.0.5' }],
    environments: { tested: ['Windows 11'], resources: '1 GB of memory.' },
    requirements: { functional: [{ id: 'fr-1', text: 'Does a thing.' }] },
    invariants: [{ id: 'inv-1', text: 'Never breaks.' }],
    acceptance: [
      {
        id: 'ac-1',
        kind: 'functional',
        covers: ['fr-1', 'inv-1'],
        text: 'Works.',
        tests: ['ToyTest.works'],
        expected: 'Green.',
        method: 'Unit test.',
      },
    ],
    setup: {
      prerequisites: 'JDK 21.',
      check: 'java -version',
      run: 'mvn test',
      cleanup: 'Nothing.',
      troubleshooting: 'None.',
    },
    stages: [
      {
        id: 'one',
        title: 'One',
        hours: { min: 1, max: 2 },
        goal: 'First.',
        tasks: [{ id: 't1', text: 'Do it.' }],
        deliverables: ['Code.'],
        acceptance: ['ac-1'],
        completion: 'Tests pass.',
      },
      {
        id: 'two',
        title: 'Two',
        hours: { min: 1, max: 2 },
        dependsOn: ['one'],
        goal: 'Second.',
        tasks: [{ id: 't1', text: 'Do it.' }],
        deliverables: ['Code.'],
        completion: 'Done.',
      },
    ],
    starter: { version: '1.0.0', source: 'starter', build: 'mvn -q compile', test: 'mvn -q test' },
    reference: { version: '1.0.0', source: 'reference', build: 'mvn -q compile', test: 'mvn -q test' },
    runner: 'maven',
    incorrect: [{ id: 'off-by-one', mistake: 'Evicts one entry too late.', rejectedBy: ['ToyTest.works'] }],
    selfReview: [{ dimension: 'correctness', prompts: ['Is it right?'] }],
    assessment: [
      { kind: 'recall', ref: { kind: 'question', id: 'q1' }, why: 'Recall.' },
      { kind: 'mechanism', ref: { kind: 'question', id: 'q2' }, why: 'Mechanism.' },
      { kind: 'implementation', ref: { kind: 'exercise', id: 'e1' }, why: 'Write it.' },
      { kind: 'diagnosis', ref: { kind: 'incident', id: 'x1' }, why: 'Diagnose it.' },
      { kind: 'trade-off', ref: { kind: 'question', id: 'q3' }, why: 'Weigh it.' },
      { kind: 'transfer', ref: { kind: 'design', id: 'd1' }, why: 'Elsewhere.' },
    ],
    interview: [
      { id: 'i1', prompt: 'Why?', considerations: ['Because.'] },
      { id: 'i2', prompt: 'How?', considerations: ['Like so.'] },
      { id: 'i3', prompt: 'When?', considerations: ['Now.'] },
    ],
    discussion: [{ topic: 'Trade-offs', points: 'Some.' }],
    references: [{ title: 'JDK docs', kind: 'official', url: 'https://docs.oracle.com/' }],
    limitations: ['A toy.'],
    review,
    ...patch,
  }
}

function raw(projects: unknown[]): RawContent {
  return {
    questions: [{ id: 'q1' }, { id: 'q2' }, { id: 'q3' }],
    knowledge: [
      {
        id: 'c1',
        objectives: [{ id: 'explain' }],
        assessments: [{ kind: 'question', id: 'q1', objective: 'explain', dimensions: ['recall'] }],
      },
    ],
    lessons: [{ id: 'l1' }],
    visualizers: [],
    exercises: [{ id: 'e1' }],
    designs: [{ id: 'd1' }],
    incidents: [{ id: 'x1' }],
    primers: [],
    projects,
  } as unknown as RawContent
}

function errors(projects: unknown[]): string[] {
  const out: string[] = []
  validateProjects(raw(projects), (f) => f.level === 'error' && out.push(f.message))
  return out
}

describe('project specifications', () => {
  it('accepts a complete specification', () => {
    expect(ProjectSchema.safeParse(project()).success).toBe(true)
    expect(errors([project()])).toEqual([])
  })

  it('requires an independent assessment of every kind, from assessable items that exist', () => {
    const base = project().assessment!
    expect(errors([project({ assessment: base.filter((a) => a.kind !== 'transfer').concat({ kind: 'recall', ref: { kind: 'question', id: 'q2' }, why: 'Again.' }) })])).toEqual(
      expect.arrayContaining(['independent assessment has no "transfer" item', 'independent assessment lists "question:q2" twice']),
    )
    const lesson = base.map((a) => (a.kind === 'transfer' ? { ...a, ref: { kind: 'lesson' as const, id: 'l1' } } : a))
    expect(errors([project({ assessment: lesson })])).toContain('independent assessment: "lesson" is not an assessable kind')
    const unknown = base.map((a) => (a.kind === 'diagnosis' ? { ...a, ref: { kind: 'incident' as const, id: 'nope' } } : a))
    expect(errors([project({ assessment: unknown })])).toContain('independent assessment: unknown incident "nope"')
  })

  it('requires every functional requirement and invariant to be decided by an acceptance criterion', () => {
    const p = project({
      invariants: [
        { id: 'inv-1', text: 'x' },
        { id: 'inv-2', text: 'y' },
      ],
    })
    expect(errors([p])).toContain('invariant "inv-2" is not covered by an acceptance criterion')
  })

  it('requires each criterion to name a test, or a manual method with its limitations', () => {
    const p = project()
    p.acceptance[0]!.tests = []
    expect(errors([p]).join()).toMatch(/names no test/)
    p.acceptance[0]!.limitations = 'Run by hand; timing depends on the machine.'
    expect(errors([p]).join()).not.toMatch(/names no test/)
    // A known incorrect implementation must be rejected by a test some criterion names.
    expect(errors([p]).join()).toMatch(/rejected by "ToyTest.works", which no acceptance criterion names/)
  })

  it('checks stage dependencies, cycles and where criteria are decided', () => {
    const p = project()
    p.stages[0]!.dependsOn = ['two']
    expect(errors([p]).join()).toMatch(/cycle/)
    const q = project()
    q.stages[1]!.acceptance = ['ac-1']
    expect(errors([q]).join()).toMatch(/decided in both "one" and "two"/)
    const r = project()
    r.stages[0]!.acceptance = []
    expect(errors([r]).join()).toMatch(/"ac-1" is not decided in any stage/)
  })

  it('accepts review questions only when the registry maps them to a practised concept', () => {
    const p = project()
    p.stages[1]!.questions = ['q1']
    expect(errors([p])).toEqual([])
    p.stages[1]!.questions = ['q2']
    expect(errors([p]).join()).toMatch(/not mapped in the registry/)
    p.stages[1]!.questions = ['nope']
    expect(errors([p]).join()).toMatch(/unknown question "nope"/)
  })

  it('resolves project and stage references', () => {
    const p = project({ resources: [{ ref: { kind: 'project', id: 'toy/two' }, why: 'Next.' }] })
    expect(errors([p])).toEqual([])
    const q = project({ resources: [{ ref: { kind: 'project', id: 'toy/three' }, why: 'Missing.' }] })
    expect(errors([q]).join()).toMatch(/unknown project "toy\/three"/)
  })

  it('rejects unknown concepts and objectives, and an optional stage that decides criteria', () => {
    const p = project({ objectives: [{ concept: 'c1', objective: 'design' }], prerequisites: ['c9'] })
    p.stages[0]!.optional = true
    const found = errors([p]).join('\n')
    expect(found).toMatch(/no objective "design"/)
    expect(found).toMatch(/unknown prerequisite concept "c9"/)
    expect(found).toMatch(/optional but decides acceptance/)
  })

  it('orders stages by dependency and reports a cycle', () => {
    expect(
      stageOrder([
        { id: 'b', dependsOn: ['a'] },
        { id: 'a', dependsOn: [] },
      ]),
    ).toEqual({ order: ['a', 'b'] })
    expect(
      stageOrder([
        { id: 'a', dependsOn: ['b'] },
        { id: 'b', dependsOn: ['a'] },
      ]),
    ).toEqual({ cycle: ['a', 'b', 'a'] })
  })
})

describe('the project resource kind', () => {
  it('never produces evidence and routes to projects and stages', () => {
    expect(RESOURCE_DESCRIPTORS.project.producesEvidence).toBe(false)
    expect(RESOURCE_DESCRIPTORS.project.assessment).toBe('none')
    expect(resourceRoute({ kind: 'project', id: 'lru-cache' })).toBe('/projects/lru-cache')
    expect(resourceRoute({ kind: 'project', id: 'lru-cache/eviction' })).toBe('/projects/lru-cache?stage=eviction')
  })
})

describe('project work and mastery', async () => {
  const content = await testContent()
  const meta = metaOf(content)

  it('records project work without adding attempts, so derived progress is unchanged', () => {
    const { snapshot } = parseImport(JSON.stringify(goldenV5))
    useApp.setState({ attempts: snapshot.attempts, projects: {} })
    const now = Math.max(...snapshot.attempts.map((a) => a.answeredAt)) + 86_400_000
    const before = derive(meta, useApp.getState().attempts, undefined, now)
    // Start, report every criterion met, finish: all of it is the learner's report.
    const ws = snapshot.projects[0]!
    saveProject({
      ...ws,
      acceptance: {
        'ac-get-put': { report: 'reported-met', note: '', at: now },
        'ac-eviction': { report: 'reported-met', note: '', at: now },
      },
      finishedAt: now,
    })
    expect(useApp.getState().projects['lru-cache']!.finishedAt).toBe(now)
    expect(useApp.getState().attempts).toHaveLength(snapshot.attempts.length)
    const after = derive(meta, useApp.getState().attempts, undefined, now)
    expect(after.mastery).toEqual(before.mastery)
    expect(after.conceptEvidence).toEqual(before.conceptEvidence)
    deleteProject('lru-cache')
    expect(useApp.getState().projects).toEqual({})
  })
})

describe('confidence on design and incident attempts', () => {
  const lab = (confidence: 'knew' | 'uncertain', raw: number) =>
    makeAttempt({
      itemId: 'design-bank-transfer',
      itemKind: 'design',
      mode: 'lab',
      grading: { kind: 'blended', raw, correct: false },
      confidence,
    })

  it('does not change the score of a blended attempt', () => {
    expect(attemptScore(lab('knew', 0.8))).toBe(attemptScore(lab('uncertain', 0.8)))
  })

  it('changes only the review grade of a strong result', () => {
    expect(gradeAttempt(lab('knew', 0.9))).toBe(5)
    expect(gradeAttempt(lab('uncertain', 0.9))).toBe(4)
    // Below the strong band the grade does not depend on confidence.
    expect(gradeAttempt(lab('knew', 0.5))).toBe(gradeAttempt(lab('uncertain', 0.5)))
  })

  it('is not counted in calibration, which uses automatically graded answers only', () => {
    const summary = summarize([lab('knew', 0.2), lab('knew', 0.9)], Date.now(), {})
    expect(summary.calibration.every((row) => row.attempts === 0)).toBe(true)
  })
})
