/**
 * The optional project block of the daily plan (Part 6, P6.12, docs/PROJECTS_ARCHITECTURE.md
 * Q9). It names one next thing to do on one project, never the whole project, chosen from the
 * learner's own workspace: start, continue the current stage, run and record the tests for a
 * stage reported implemented, record a self-review, or prepare to explain the design. Doing it
 * is study activity, never evidence.
 */
import type { Project } from '@/domain/content/project'
import type { ProjectWorkspace } from '@/domain/types'
import { stageState, unmetDependencies } from '@/domain/projects/workspace'

export const PROJECT_BLOCK_MINUTES = [15, 30, 45, 60, 90] as const

export type ProjectStep = 'prerequisite' | 'start' | 'continue' | 'tests' | 'self-review' | 'explain'

export interface ProjectBlock {
  projectId: string
  step: ProjectStep
  stageId?: string
  title: string
  reason: string
  route: string
}

/** What the block needs of a project: the metadata loaded at start-up is enough. */
export type PlannedProject = Pick<Project, 'id' | 'title' | 'prerequisites'> & {
  stages: readonly Pick<Project['stages'][number], 'id' | 'title' | 'dependsOn' | 'optional'>[]
}

const IMPLEMENTED = new Set(['implementation-reported', 'self-review-recorded', 'finished'])

/** The next thing to do on a project, or undefined when the learner declared it finished. */
/**
 * `shown` says whether a concept has a correct independent answer: before a project is started,
 * a prerequisite without one comes first. It is a suggestion; the learner can start anyway.
 */
export function projectBlock(
  project: PlannedProject,
  ws: ProjectWorkspace | undefined,
  shown: (conceptId: string) => boolean = () => true,
): ProjectBlock | undefined {
  const base = `/projects/${project.id}`
  const required = project.stages.filter((s) => !s.optional)
  const gaps = ws ? [] : project.prerequisites.filter((c) => !shown(c))
  if (gaps.length)
    return {
      projectId: project.id,
      step: 'prerequisite',
      title: `Before ${project.title}: study a prerequisite`,
      reason: `${gaps.length} of its ${project.prerequisites.length} prerequisite concepts have no correct independent answer yet. Study this one or test out of it; you can also start the project anyway.`,
      route: `/concepts/${gaps[0]!}`,
    }
  if (!ws) {
    const first = project.stages[0]
    return {
      projectId: project.id,
      step: 'start',
      ...(first ? { stageId: first.id } : {}),
      title: `Start ${project.title}`,
      reason: 'Read the background, download the starter and set it up in your own environment.',
      route: first ? `${base}?stage=${first.id}` : base,
    }
  }
  if (ws.finishedAt) return undefined
  const status = (id: string) => stageState(ws, id).status
  const open = required.filter((s) => !IMPLEMENTED.has(status(s.id)))
  const current = open.find((s) => unmetDependencies(project, ws, s.id).length === 0) ?? open[0]
  if (current)
    return {
      projectId: project.id,
      step: 'continue',
      stageId: current.id,
      title: `${project.title}: continue “${current.title}”`,
      reason:
        status(current.id) === 'in-progress'
          ? 'The stage you are working on. One stage, or part of one, is enough for a session.'
          : 'The next stage whose prerequisites you reported implemented.',
      route: `${base}?stage=${current.id}`,
    }
  const untested = required.find((s) => status(s.id) === 'implementation-reported' && !ws.testReports.some((r) => r.stageId === s.id))
  if (untested)
    return {
      projectId: project.id,
      step: 'tests',
      stageId: untested.id,
      title: `${project.title}: run the tests for “${untested.title}”`,
      reason: 'You reported this stage implemented but recorded no test run for it. Run the tests yourself and record what they printed.',
      route: `${base}?view=records`,
    }
  const unreviewed = required.find((s) => status(s.id) === 'implementation-reported')
  if (unreviewed)
    return {
      projectId: project.id,
      step: 'self-review',
      stageId: unreviewed.id,
      title: `${project.title}: review “${unreviewed.title}”`,
      reason: 'Record a self-review of the stage against its acceptance criteria and the rubric.',
      route: `${base}?stage=${unreviewed.id}`,
    }
  return {
    projectId: project.id,
    step: 'explain',
    title: `${project.title}: prepare to explain your design`,
    reason: 'Every required stage is reported implemented. Practise the defence prompts aloud, then finish the project when you are ready.',
    route: `${base}?view=review`,
  }
}
