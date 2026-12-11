/**
 * Part 6 (P6.12): the optional project block of the daily plan names one next step on one
 * project, keeps repair and due reviews first, says when it does not fit, and is never evidence.
 */
import { describe, expect, it } from 'vitest'
import { activityStatus, planForDay, type DailyPlan } from '@/domain/plan/daily'
import { projectBlock } from '@/domain/projects/plan'
import { addTestReport, finishProject, setStageStatus, startProject } from '@/domain/projects/workspace'
import { GOAL_BY_ID } from '@/content/goals'
import { DEFAULT_PLAN_SETTINGS, type Attempt, type LearningEvent, type PlanSettings, type ProjectWorkspace } from '@/domain/types'
import { DAY, makeAttempt, T0, testContent } from '../helpers'

const DAY_START = T0 + 30 * DAY

async function setup() {
  const content = await testContent()
  const project = content.projectById.get('lru-cache')!
  const plan = (opts: { settings?: Partial<PlanSettings>; ws?: ProjectWorkspace; attempts?: Attempt[]; events?: LearningEvent[]; goal?: string } = {}): DailyPlan =>
    planForDay({
      content,
      attempts: opts.attempts ?? [],
      events: opts.events ?? [],
      settings: { ...DEFAULT_PLAN_SETTINGS, ...opts.settings },
      goal: opts.goal ? GOAL_BY_ID.get(opts.goal) : undefined,
      interviewDate: undefined,
      dailyReviewCap: 30,
      dayStart: DAY_START,
      projects: opts.ws ? { [opts.ws.id]: opts.ws } : {},
    })
  return { content, project, plan }
}

describe('the next step on a project', () => {
  it('starts, continues the current stage, then asks for tests, a self-review and an explanation', async () => {
    const { project } = await setup()
    expect(projectBlock(project, undefined)?.step).toBe('start')
    const gap = projectBlock(project, undefined, () => false)!
    expect(gap).toMatchObject({ step: 'prerequisite', route: `/concepts/${project.prerequisites[0]!}` })
    let ws = startProject(project, 'guided', T0)
    const required = project.stages.filter((s) => !s.optional)
    const first = projectBlock(project, ws)!
    expect(first).toMatchObject({ step: 'continue', stageId: required[0]!.id })
    expect(first.route).toBe(`/projects/lru-cache?stage=${required[0]!.id}`)

    for (const s of required) ws = setStageStatus(ws, s.id, 'implementation-reported', T0)
    const tests = projectBlock(project, ws)!
    expect(tests).toMatchObject({ step: 'tests', stageId: required[0]!.id, route: '/projects/lru-cache?view=records' })

    for (const [i, s] of required.entries())
      ws = addTestReport(ws, { stageId: s.id, command: './gradlew test', output: 'BUILD SUCCESSFUL' }, `r${i}`, T0)
    expect(projectBlock(project, ws)?.step).toBe('self-review')
    for (const s of required) ws = setStageStatus(ws, s.id, 'self-review-recorded', T0)
    expect(projectBlock(project, ws)?.step).toBe('explain')
    expect(projectBlock(project, finishProject(ws, '', T0))).toBeUndefined()
  })

  it('continues the first open stage whose dependencies were reported implemented', async () => {
    const { project } = await setup()
    let ws = startProject(project, 'guided', T0)
    const [a, b] = project.stages.filter((s) => !s.optional)
    ws = setStageStatus(ws, a!.id, 'implementation-reported', T0)
    expect(projectBlock(project, ws)).toMatchObject({ step: 'continue', stageId: b!.id })
  })
})

describe('the project block in the daily plan', () => {
  it('is absent unless the learner enables it', async () => {
    const { plan } = await setup()
    expect([...plan().activities, ...plan().extra].some((a) => a.kind === 'project')).toBe(false)
  })

  it('takes the chosen length within the budget, beyond the usual activity limit', async () => {
    const { plan, project: p0 } = await setup()
    const p = plan({ settings: { minutes: 60, project: { projectId: 'lru-cache', minutes: 30 } } })
    const block = p.activities.find((a) => a.kind === 'project')
    expect(block).toMatchObject({ minutes: 30, key: 'project:lru-cache', title: `Before ${p0.title}: study a prerequisite` })
    expect(p.activities.reduce((s, a) => s + a.minutes, 0)).toBeLessThanOrEqual(60)
  })

  it('keeps repair and due reviews first and says when the block does not fit', async () => {
    const { plan } = await setup()
    const wrong = { grading: { kind: 'auto' as const, raw: 0, correct: false }, confidence: 'knew' as const }
    const attempts = [makeAttempt({ itemId: 'collections-map-001', answeredAt: DAY_START - 3 * DAY, ...wrong })]
    const p = plan({ settings: { minutes: 15, project: { projectId: 'lru-cache', minutes: 15 } }, attempts })
    expect(p.activities[0]?.kind).not.toBe('project')
    expect(p.extra.some((a) => a.kind === 'project')).toBe(true)
    expect(p.notes.join(' ')).toMatch(/15-minute project block did not fit after repair and due reviews/)
  })

  it('comes after interview rehearsal when the interview is close, and says so', async () => {
    const { plan } = await setup()
    const p = plan({ settings: { minutes: 90, project: { projectId: 'lru-cache', minutes: 15 } }, goal: 'interview-tomorrow' })
    const kinds = [...p.activities, ...p.extra].map((a) => a.kind)
    if (kinds.includes('rehearsal')) expect(kinds.indexOf('rehearsal')).toBeLessThan(kinds.indexOf('project'))
    expect(p.notes.join(' ')).toMatch(/interview is close, so the project block comes after/)
  })

  it('is offered only as optional when longer than the day', async () => {
    const { plan } = await setup()
    const p = plan({ settings: { minutes: 30, project: { projectId: 'lru-cache', minutes: 90 } } })
    expect(p.activities.some((a) => a.kind === 'project')).toBe(false)
    expect(p.extra.some((a) => a.kind === 'project')).toBe(true)
  })

  it('says so when the chosen project is finished', async () => {
    const { plan, project } = await setup()
    const ws = finishProject(startProject(project, 'guided', T0), '', T0)
    const p = plan({ settings: { minutes: 30, project: { projectId: 'lru-cache', minutes: 15 } }, ws })
    expect(p.activities.some((a) => a.kind === 'project')).toBe(false)
    expect(p.notes.join(' ')).toMatch(/marked finished/)
  })

  it('shows as started when the learner recorded project progress today, and done only when marked', async () => {
    const { plan, content } = await setup()
    const p = plan({ settings: { minutes: 60, project: { projectId: 'lru-cache', minutes: 30 } } })
    const block = p.activities.find((a) => a.kind === 'project')!
    const today = (events: LearningEvent[]) => ({ attempts: [], events })
    expect(activityStatus(block, today([]), content.knowledgeById)).toBe('todo')
    const progress: LearningEvent = { id: 'e1', type: 'project-stage-started', at: DAY_START + 1, projectId: 'lru-cache', stageId: 'background' }
    expect(activityStatus(block, today([progress]), content.knowledgeById)).toBe('started')
    const done: LearningEvent = { id: 'e2', type: 'plan-activity-completed', at: DAY_START + 2, activity: block.key }
    expect(activityStatus(block, today([progress, done]), content.knowledgeById)).toBe('done')
  })
})
