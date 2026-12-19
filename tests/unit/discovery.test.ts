/** Part 8.2 (P8.2.5): discovery filters and intent groups on the one search index, and My Progress counts. */
import { beforeAll, describe, expect, it } from 'vitest'
import { buildSearchIndex, hasFilters, intentOf, search, type SearchEntry } from '@/app/search'
import { metaOf } from '@/app/store'
import type { ContentIndex } from '@/content/repository'
import { conceptState } from '@/domain/concepts/states'
import { derive } from '@/domain/replay'
import { progressCounts } from '@/domain/guided/progress'
import type { Attempt, LearningEvent, ProjectWorkspace } from '@/domain/types'
import { DAY, makeAttempt, T0, testContent } from '../helpers'

let content: ContentIndex
let index: SearchEntry[]
beforeAll(async () => {
  content = await testContent()
  index = buildSearchIndex(metaOf(content), content)
})

describe('discovery', () => {
  it('gives every entry concepts that exist, and an intent', () => {
    for (const e of index) {
      for (const c of e.facets.concepts) expect(content.knowledgeById.has(c), `${e.id} → ${c}`).toBe(true)
      expect(intentOf(e)).toBeTruthy()
    }
    expect(intentOf({ kind: 'page', to: '/diagnostic' })).toBe('assess')
    expect(intentOf({ kind: 'page', to: '/settings' })).toBe('navigate')
    expect(intentOf({ kind: 'incident', to: '/incidents/x' })).toBe('troubleshoot')
    expect(intentOf({ kind: 'project', to: '/projects/x' })).toBe('build')
  })

  it('lists what teaches or assesses a concept, without any words typed', () => {
    const concept = content.knowledge.find((c) => c.assessments.some((a) => a.kind === 'question'))!
    const results = search(index, '', 500, { concept: concept.id })
    expect(results.some((r) => r.kind === 'concept' && r.to === `/concepts/${concept.id}`)).toBe(true)
    const assessed = concept.assessments.filter((a) => a.kind === 'question').map((a) => a.id)
    expect(results.filter((r) => r.kind === 'question').map((r) => r.id)).toEqual(expect.arrayContaining(assessed))
    for (const r of results) expect(r.facets.concepts).toContain(concept.id)
  })

  it('keeps only entries with an estimate within the time chosen', () => {
    const results = search(index, '', 1000, { maxMinutes: 20 })
    expect(results.length).toBeGreaterThan(0)
    for (const r of results) expect(r.facets.minutes).toBeLessThanOrEqual(20)
  })

  it('filters by language or tool and by intent', () => {
    const sql = search(index, '', 1000, { technology: 'SQL' })
    expect(sql.length).toBeGreaterThan(0)
    for (const r of sql) expect(r.facets.technologies).toContain('SQL')
    const build = search(index, '', 1000, { intent: 'build' })
    expect(build.length).toBe(content.projects.length)
    expect(search(index, 'kafka', 200, { intent: 'troubleshoot' }).every((r) => r.kind === 'incident')).toBe(true)
  })

  it('leaves the command palette as it was: no words and no filters give the pages only', () => {
    expect(hasFilters({})).toBe(false)
    expect(search(index, '', 30).every((r) => r.kind === 'page')).toBe(true)
  })
})

describe('My Progress counts', () => {
  const counts = (
    attempts: Attempt[],
    events: LearningEvent[] = [],
    projects: ProjectWorkspace[] = [],
    now = T0 + 30 * DAY,
  ) => {
    const derived = derive(content, attempts, undefined, now)
    const ctx = {
      concepts: content.knowledgeById,
      evidence: derived.conceptEvidence,
      lessons: content.lessons,
      questionIds: new Set(content.questionById.keys()),
      attempts,
      events,
      now,
    }
    return progressCounts({ evidenceOptions: {},
      knowledge: content.knowledge,
      stateOf: (c) => conceptState(c, derived.conceptEvidence.get(c.id), ctx),
      attempts,
      events,
      reviews: derived.reviews,
      questionIds: ctx.questionIds,
      projects,
      now,
    })
  }

  it('starts at zero, with every concept not yet assessed', () => {
    const c = counts([])
    expect(c).toMatchObject({
      demonstrated: 0,
      retained: 0,
      misconceptions: 0,
      selfAssessed: 0,
      reviewsDue: 0,
      lessons: { started: 0, completed: 0 },
    })
    expect(c.notAssessed).toBe(content.knowledge.length)
    expect(c.conceptsTotal).toBe(content.knowledge.length)
  })

  it('counts a confident mistake until a later answer resolves it', () => {
    const q = content.questions[0]!
    const wrong = makeAttempt({
      itemId: q.id,
      module: q.module,
      subtopic: q.subtopic,
      confidence: 'knew',
      grading: { kind: 'auto', raw: 0, correct: false },
      answeredAt: T0,
    })
    expect(counts([wrong]).misconceptions).toBe(1)
    const right = makeAttempt({ itemId: q.id, module: q.module, subtopic: q.subtopic, answeredAt: T0 + 3 * DAY })
    expect(counts([wrong, right]).misconceptions).toBe(0)
  })

  it('counts lessons from events and practical work by distinct item', () => {
    const lesson = content.lessons[0]!
    const events: LearningEvent[] = [
      { id: 'e1', type: 'lesson-started', at: T0, lessonId: lesson.id },
      { id: 'e2', type: 'lesson-started', at: T0 + 1, lessonId: lesson.id },
      { id: 'e3', type: 'lesson-completed', at: T0 + 2, lessonId: lesson.id },
    ]
    const ex = content.exercises[0]!
    const attempts = [
      makeAttempt({
        itemId: ex.id,
        itemKind: 'exercise',
        grading: { kind: 'auto', raw: 0, correct: false },
        answeredAt: T0,
      }),
      makeAttempt({ itemId: ex.id, itemKind: 'exercise', answeredAt: T0 + DAY }),
      makeAttempt({ itemId: 'some-design', itemKind: 'design', grading: { kind: 'self', raw: 0.5, correct: false }, answeredAt: T0 }),
    ]
    const c = counts(attempts, events, [{ finishedAt: T0 } as ProjectWorkspace, {} as ProjectWorkspace])
    expect(c.lessons).toEqual({ started: 1, completed: 1 })
    expect(c.practical).toMatchObject({
      exercisesAttempted: 1,
      exercisesSolved: 1,
      designs: 1,
      incidents: 0,
      projectsStarted: 2,
      projectsFinished: 1,
    })
    expect(c.selfAssessed).toBe(1)
  })
})
