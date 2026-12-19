/** Part 8.2 (P8.2.3): next steps and journeys come only from declared relations. */
import { beforeAll, describe, expect, it } from 'vitest'
import type { ContentIndex } from '@/content/repository'
import type { Concept } from '@/domain/content/knowledge'
import type { ConceptStateResult } from '@/domain/concepts/states'
import { conceptJourney, type JourneyContext } from '@/domain/guided/journey'
import { nextAfterExercise, nextAfterLesson, studyAfterMistake, withFromToday } from '@/domain/guided/next'
import { T0, DAY, testContent } from '../helpers'

let content: ContentIndex
beforeAll(async () => {
  content = await testContent()
})

const exists = (kind: string, id: string) =>
  kind === 'exercise'
    ? content.exerciseById.has(id)
    : kind === 'design'
      ? content.designById.has(id)
      : kind === 'incident'
        ? content.incidentById.has(id)
        : kind === 'question'
          ? content.questionById.has(id)
          : content.visualizers.some((v) => v.id === id)

/** Every route a next step offers must open something that exists. */
function resolves(route: string): boolean {
  const [path, query] = route.split('?')
  const [, kind, id] = path!.split('/').map(decodeURIComponent)
  if (kind === 'lessons') {
    const lesson = content.lessonById.get(id!)
    const segment = new URLSearchParams(query).get('segment')
    return Boolean(lesson) && (!segment || lesson!.segments.some((s) => s.id === segment))
  }
  if (kind === 'concepts') return content.knowledgeById.has(id!)
  if (kind === 'code') return content.exerciseById.has(id!)
  if (kind === 'lab') return content.designById.has(id!)
  if (kind === 'incidents') return content.incidentById.has(id!)
  if (kind === 'modules') return true
  return false
}

describe('studyAfterMistake', () => {
  it('links each question to where its concepts are explained, for every assessed question', () => {
    let linked = 0
    for (const q of content.questions) {
      const steps = studyAfterMistake(q.id, content.knowledge, content.lessons)
      expect(steps.length).toBeLessThanOrEqual(2)
      expect(new Set(steps.map((s) => s.route)).size, q.id).toBe(steps.length)
      for (const s of steps) expect(resolves(s.route), `${q.id} → ${s.route}`).toBe(true)
      if (steps.length) linked += 1
    }
    expect(linked).toBeGreaterThan(0)
  })

  it('names every concept explained in the same place on one link', () => {
    const steps = studyAfterMistake('collections-map-007', content.knowledge, content.lessons)
    const shared = steps.find((s) => s.route.startsWith('/lessons/hash-tables-and-hashmap'))
    expect(shared?.title).toMatch(/ and .*: study “/)
  })

  it('offers nothing for an item no concept assesses', () => {
    expect(studyAfterMistake('no-such-item', content.knowledge, content.lessons)).toEqual([])
  })
})

describe('nextAfterLesson', () => {
  it('offers at most three next steps for every lesson, each to something that exists', () => {
    let some = 0
    for (const lesson of content.lessons) {
      const steps = nextAfterLesson(lesson, content.knowledgeById, content.lessons, exists, (kind, id) =>
        kind === 'exercise'
          ? content.exerciseById.get(id)?.title
          : kind === 'design'
            ? content.designById.get(id)?.title
            : content.incidentById.get(id)?.title,
      )
      expect(steps.length).toBeLessThanOrEqual(3)
      expect(new Set(steps.map((s) => s.route)).size, lesson.id).toBe(steps.length)
      for (const s of steps) {
        expect(resolves(s.route), `${lesson.id} → ${s.route}`).toBe(true)
        expect(s.route).not.toBe(`/lessons/${lesson.id}`)
      }
      if (steps.length) some += 1
    }
    expect(some).toBeGreaterThan(0)
  })

  it('offers nothing when the lesson’s concepts declare no application and nothing builds on them', () => {
    const lesson = { id: 'x', objectives: [{ concept: 'no-such-concept', objective: 'o' }] }
    expect(nextAfterLesson(lesson as never, content.knowledgeById, content.lessons, exists, () => 'T')).toEqual([])
  })
})

describe('nextAfterExercise', () => {
  it('offers other exercises on the same concepts and the concept page, never the same exercise', () => {
    for (const e of content.exercises) {
      const steps = nextAfterExercise(e.id, content.knowledge, exists, (id) => content.exerciseById.get(id)?.title)
      expect(steps.length).toBeLessThanOrEqual(3)
      expect(new Set(steps.map((s) => s.route)).size, e.id).toBe(steps.length)
      for (const s of steps) {
        expect(resolves(s.route), `${e.id} → ${s.route}`).toBe(true)
        expect(s.route).not.toBe(`/code/${e.id}`)
      }
    }
  })
})

describe('withFromToday', () => {
  it('adds the marker to any route', () => {
    expect(withFromToday('/session/a')).toBe('/session/a?from=today')
    expect(withFromToday('/lessons/l?segment=s')).toBe('/lessons/l?segment=s&from=today')
  })
})

describe('conceptJourney', () => {
  const state = (over: Partial<ConceptStateResult> = {}): ConceptStateResult => ({
    state: 'not-assessed',
    reason: '',
    enoughEvidence: false,
    dimensions: {},
    retention: [],
    afterStudy: 0,
    coverage: { essentialAssessable: 0, essentialShown: 0, essentialWithoutItems: [], othersUntested: 0, automaticAvailable: true },
    limitations: [],
    ...over,
  })
  const ctx = (over: Partial<JourneyContext> = {}): JourneyContext => ({
    knowledgeById: content.knowledgeById,
    lessons: content.lessons,
    stateOf: () => state(),
    events: [],
    attempted: new Set(),
    exists,
    titleOf: (kind, id) =>
      (kind === 'exercise'
        ? content.exerciseById.get(id)
        : kind === 'design'
          ? content.designById.get(id)
          : kind === 'incident'
            ? content.incidentById.get(id)
            : content.visualizers.find((v) => v.id === id)
      )?.title,
    now: T0,
    ...over,
  })

  it('lists steps in the method’s order, links only to existing resources, and invents none', () => {
    const order = [
      'prerequisites',
      'explanation',
      'worked-example',
      'guided-practice',
      'application',
      'retrieval',
      'delayed-check',
    ]
    for (const concept of content.knowledge) {
      const steps = conceptJourney(concept, ctx())
      const ids = steps.map((s) => s.id)
      expect(ids).toEqual(order.filter((o) => ids.includes(o as never)))
      for (const s of steps)
        if (s.target.kind === 'route')
          expect(
            resolves(s.target.route) || s.target.route.startsWith('/visualizers/'),
            `${concept.id} → ${s.target.route}`,
          ).toBe(true)
      if (!concept.assessments.some((a) => a.kind === 'question' && content.questionById.has(a.id)))
        expect(ids).not.toContain('retrieval')
      if (!concept.prerequisites.length) expect(ids).not.toContain('prerequisites')
    }
  })

  it('is empty for a concept with no resources, prerequisites or assessments', () => {
    const bare = { ...content.knowledge[0]!, id: 'bare', prerequisites: [], resources: [], assessments: [] } as Concept
    expect(conceptJourney(bare, ctx({ lessons: [] }))).toEqual([])
  })

  it('marks retrieval done only from the concept state, and a delayed check as not due until its time', () => {
    const concept = content.knowledge.find((c) => c.assessments.filter((a) => a.kind === 'question').length >= 2)!
    const fresh = conceptJourney(concept, ctx())
    expect(fresh.find((s) => s.id === 'retrieval')?.status).toBe('open')
    expect(fresh.find((s) => s.id === 'delayed-check')).toBeUndefined()

    const shown = conceptJourney(
      concept,
      ctx({
        stateOf: (c) =>
          c.id === concept.id ? state({ state: 'demonstrated', delayedCheckDueAt: T0 + 3 * DAY }) : state(),
      }),
    )
    expect(shown.find((s) => s.id === 'retrieval')?.status).toBe('done')
    expect(shown.find((s) => s.id === 'delayed-check')).toMatchObject({ status: 'not-due', dueAt: T0 + 3 * DAY })

    const retained = conceptJourney(
      concept,
      ctx({ stateOf: (c) => (c.id === concept.id ? state({ state: 'retained' }) : state()) }),
    )
    expect(retained.find((s) => s.id === 'delayed-check')?.status).toBe('done')
  })

  it('reports prerequisites as open until each is shown', () => {
    const concept = content.knowledge.find((c) => c.prerequisites.length > 0)!
    expect(conceptJourney(concept, ctx())[0]).toMatchObject({ id: 'prerequisites', status: 'open' })
    const allShown = conceptJourney(
      concept,
      ctx({ stateOf: (c) => (c.id === concept.id ? state() : state({ state: 'demonstrated' })) }),
    )
    expect(allShown[0]).toMatchObject({ id: 'prerequisites', status: 'done' })
  })

  it('marks an explanation read from the learner’s own events', () => {
    const concept = content.knowledge.find((c) =>
      conceptJourney(c, ctx()).some(
        (s) => s.id === 'explanation' && s.target.kind === 'route' && s.target.route.startsWith('/lessons/'),
      ),
    )!
    const step = conceptJourney(concept, ctx()).find((s) => s.id === 'explanation')!
    const route = (step.target as { route: string }).route
    const lessonId = decodeURIComponent(route.split('/')[2]!.split('?')[0]!)
    const segmentId = new URLSearchParams(route.split('?')[1]).get('segment')!
    const read = conceptJourney(
      concept,
      ctx({ events: [{ id: 'e', type: 'segment-completed', at: T0, lessonId, segmentId }] }),
    )
    expect(read.find((s) => s.id === 'explanation')?.status).toBe('done')
  })
})
