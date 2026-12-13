/** Part 8.2 (P8.2.1): the guided hubs and "Continue learning" read existing data and invent nothing. */
import { describe, expect, it } from 'vitest'
import { NAV, SECONDARY_NAV } from '@/app/nav'
import { sessionRoute, unfinishedWork, type ContinueSources } from '@/domain/guided/continue'
import { hubFor, TODAY_GROUP, TODAY_GROUP_ORDER } from '@/domain/guided/hubs'
import { PLAN_KIND_LABEL } from '@/domain/plan/daily'
import type { DesignWorkspace, LearningEvent, ProjectWorkspace, SessionRecord, StudyMode } from '@/domain/types'
import { DAY, T0, makeAttempt } from '../helpers'

function session(over: Partial<SessionRecord> & { id: string; mode: StudyMode }): SessionRecord {
  return {
    status: 'active',
    seed: 's',
    title: `A ${over.mode} session`,
    config: { feedback: 'immediate', shuffleOptions: false, hintsAllowed: true, summary: '', params: {} },
    itemIds: ['q1', 'q2', 'q3'],
    cursor: 0,
    answers: {},
    startedAt: T0 - DAY,
    updatedAt: T0 - 3_600_000,
    ...over,
  }
}

const lesson = {
  id: 'les',
  title: 'A lesson',
  segments: [
    { id: 'intro', title: 'Intro' },
    { id: 'worked', title: 'Worked example' },
    { id: 'check', title: 'Check' },
  ],
  completion: { attempt: ['check'] },
}

function sources(over: Partial<ContinueSources> = {}): ContinueSources {
  return {
    sessions: {},
    designs: {},
    projects: {},
    events: [],
    attempts: [],
    lessonById: new Map([[lesson.id, lesson]]),
    designById: new Map([['design-x', { title: 'Design X' }]]),
    incidentById: new Map([['incident-x', { title: 'Incident X' }]]),
    projectById: new Map([['proj', { title: 'Project P', stages: [{ id: 'st1', title: 'Stage one' }] }]]),
    ...over,
  }
}

const event = (over: Partial<LearningEvent> & Pick<LearningEvent, 'type' | 'at'>): LearningEvent => ({
  id: `e${over.at}`,
  ...over,
})

describe('sessionRoute', () => {
  it('sends each kind of session to the page that can continue it', () => {
    expect(sessionRoute(session({ id: 'p', mode: 'practice' }))).toBe('/session/p')
    expect(sessionRoute(session({ id: 'm', mode: 'mock' }))).toBe('/interviews/m')
    expect(sessionRoute(session({ id: 'l', mode: 'lab', itemIds: ['design-x'] }))).toBe('/lab/design-x')
    expect(sessionRoute(session({ id: 'c', mode: 'code', itemIds: ['ex-1'] }))).toBe('/code/ex-1')
  })

  it('never sends an incident run to the question session page, which offers only "End the session" (regression)', () => {
    const route = sessionRoute(session({ id: 'run-1', mode: 'incident', itemIds: ['incident-x'] }))
    expect(route).toBe('/incidents/incident-x?run=run-1')
    expect(route).not.toContain('/session/')
  })
})

describe('unfinishedWork', () => {
  it('is empty for a learner with nothing started', () => {
    expect(unfinishedWork(sources(), T0)).toEqual([])
  })

  it('lists active sessions from the last seven days with what is known of their progress', () => {
    const s = session({
      id: 'p',
      mode: 'practice',
      answers: { q1: { hintsUsed: 0, activeMs: 1, response: { kind: 'single', choice: 'a' } as never } },
    })
    expect(unfinishedWork(sources({ sessions: { p: s } }), T0)).toEqual([
      {
        key: '/session/p',
        title: 'A practice session',
        label: 'Practice session',
        route: '/session/p',
        at: s.updatedAt,
        progress: '1 of 3 answered',
      },
    ])
  })

  it('leaves out submitted, abandoned and older sessions', () => {
    const list = unfinishedWork(
      sources({
        sessions: {
          a: session({ id: 'a', mode: 'practice', status: 'submitted' }),
          b: session({ id: 'b', mode: 'practice', status: 'abandoned' }),
          c: session({ id: 'c', mode: 'practice', updatedAt: T0 - 8 * DAY }),
        },
      }),
      T0,
    )
    expect(list).toEqual([])
  })

  it('names an incident run after its scenario and gives no invented progress', () => {
    const [item] = unfinishedWork(
      sources({ sessions: { r: session({ id: 'r', mode: 'incident', itemIds: ['incident-x'] }) } }),
      T0,
    )
    expect(item).toMatchObject({ title: 'Incident X', label: 'Incident run', route: '/incidents/incident-x?run=r' })
    expect(item).not.toHaveProperty('progress')
  })

  it('resumes a started lesson at its first unfinished step', () => {
    const events = [
      event({ type: 'lesson-started', at: T0 - DAY, lessonId: 'les' }),
      event({ type: 'segment-completed', at: T0 - DAY + 1, lessonId: 'les', segmentId: 'intro' }),
    ]
    expect(unfinishedWork(sources({ events }), T0)).toEqual([
      {
        key: '/lessons/les?segment=worked',
        title: 'A lesson',
        label: 'Lesson',
        route: '/lessons/les?segment=worked',
        at: T0 - DAY + 1,
        progress: '1 of 3 steps done',
      },
    ])
  })

  it('counts a checkpoint answered inside the lesson, and leaves a completed lesson out', () => {
    const events = [event({ type: 'segment-completed', at: T0 - DAY, lessonId: 'les', segmentId: 'intro' })]
    const attempts = [
      makeAttempt({
        itemId: 'q',
        answeredAt: T0 - DAY + 5,
        context: { lessonId: 'les', segmentId: 'check', stage: 'recall' },
      }),
    ]
    expect(unfinishedWork(sources({ events, attempts }), T0)).toEqual([])
  })

  it('leaves out a lesson last touched more than seven days ago', () => {
    const events = [event({ type: 'segment-completed', at: T0 - 8 * DAY, lessonId: 'les', segmentId: 'intro' })]
    expect(unfinishedWork(sources({ events }), T0)).toEqual([])
  })

  it('lists an unrevealed design workspace once, even with its session', () => {
    const designs = {
      'design-x': {
        id: 'design-x',
        scenarioId: 'design-x',
        phase: 'draft',
        updatedAt: T0 - 2 * DAY,
      } as DesignWorkspace,
    }
    const sessions = { l: session({ id: 'l', mode: 'lab', itemIds: ['design-x'], updatedAt: T0 - DAY }) }
    const list = unfinishedWork(sources({ designs, sessions }), T0)
    expect(list.map((i) => i.route)).toEqual(['/lab/design-x'])
    expect(
      unfinishedWork(sources({ designs: { 'design-x': { ...designs['design-x'], phase: 'revealed' } } }), T0),
    ).toEqual([])
  })

  it('lists a project with a stage in progress, labelled by the stage, and not a finished one', () => {
    const stage = (status: string) => ({ status, tasks: [], hints: [], note: '', updatedAt: T0 - DAY })
    const projects = {
      proj: { id: 'proj', projectId: 'proj', stages: { st1: stage('in-progress') } } as unknown as ProjectWorkspace,
    }
    expect(unfinishedWork(sources({ projects }), T0)).toEqual([
      {
        key: '/projects/proj',
        title: 'Project P',
        label: 'Project',
        route: '/projects/proj',
        at: T0 - DAY,
        progress: 'Stage: Stage one',
      },
    ])
    const finished = { proj: { ...projects.proj, stages: { st1: stage('finished') } } as unknown as ProjectWorkspace }
    expect(unfinishedWork(sources({ projects: finished }), T0)).toEqual([])
  })

  it('orders by the last time the learner worked on each, most recent first', () => {
    const sessions = {
      old: session({ id: 'old', mode: 'practice', updatedAt: T0 - 3 * DAY }),
      new: session({ id: 'new', mode: 'exam', updatedAt: T0 - DAY }),
    }
    const events = [event({ type: 'segment-completed', at: T0 - 2 * DAY, lessonId: 'les', segmentId: 'intro' })]
    expect(unfinishedWork(sources({ sessions, events }), T0).map((i) => i.route)).toEqual([
      '/session/new',
      '/lessons/les?segment=worked',
      '/session/old',
    ])
  })

  it('ignores records that refer to content that no longer exists', () => {
    const events = [event({ type: 'segment-completed', at: T0 - DAY, lessonId: 'gone', segmentId: 'x' })]
    const designs = { gone: { id: 'gone', scenarioId: 'gone', phase: 'draft', updatedAt: T0 - DAY } as DesignWorkspace }
    expect(unfinishedWork(sources({ events, designs }), T0)).toEqual([])
  })
})

describe('hubs', () => {
  it('places every page of the full menu in a hub, except Settings and search', () => {
    for (const entry of [...NAV, ...SECONDARY_NAV]) {
      const hub = hubFor(entry.to)
      if (entry.to === '/settings' || entry.to === '/search') expect(hub, entry.to).toBeUndefined()
      else expect(hub, entry.to).toBeDefined()
    }
  })

  it('highlights a hub on the detail pages it contains', () => {
    expect(hubFor('/')).toBe('home')
    expect(hubFor('/lessons/some-lesson')).toBe('learn')
    expect(hubFor('/incidents/incident-x')).toBe('practise')
    expect(hubFor('/session/abc/report')).toBe('practise')
    expect(hubFor('/interviews/abc')).toBe('assess')
    expect(hubFor('/analytics/scoring')).toBe('progress')
    expect(hubFor('/coach')).toBe('coach')
    expect(hubFor('/lessonsx')).toBeUndefined()
  })

  it('groups every daily plan kind exactly once', () => {
    expect(Object.keys(TODAY_GROUP).sort()).toEqual(Object.keys(PLAN_KIND_LABEL).sort())
    for (const g of Object.values(TODAY_GROUP)) expect(TODAY_GROUP_ORDER).toContain(g)
  })
})
