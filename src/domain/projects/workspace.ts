/**
 * The project workspace: what the learner reports about a project they build in their own
 * environment. Pure functions over `ProjectWorkspace`; nothing here grades, verifies or turns a
 * report into evidence (docs/PROJECTS_ARCHITECTURE.md, "The one rule").
 */
import type { AssistanceLevel, Project, ProjectStage } from '@/domain/content/project'
import { checkDecisionDraft, DecisionError, type DecisionDraft } from '@/domain/studio/decisions'
import { fieldsFor, PORTFOLIO_ITEMS, REQUIRED_FAILURE_FIELDS } from './review'
import type {
  AcceptanceReport,
  LearningEvent,
  LearningEventType,
  ProjectObservation,
  ProjectReviewFinding,
  ProjectStageState,
  ProjectStageStatus,
  ProjectTestReport,
  ProjectWorkspace,
} from '@/domain/types'

export class ProjectError extends Error {}

/** The limits of the persisted schema, checked here so the UI can say what is wrong. */
export const PROJECT_LIMITS = { note: 20_000, short: 500, output: 100_000, records: 500, decisions: 200, metrics: 20 } as const

export function startProject(
  project: Pick<Project, 'id' | 'rev' | 'starter'>,
  assistance: AssistanceLevel,
  at: number,
): ProjectWorkspace {
  return {
    id: project.id,
    projectId: project.id,
    projectRev: project.rev,
    templateVersion: project.starter.version,
    assistance,
    stages: {},
    acceptance: {},
    testReports: [],
    decisions: [],
    observations: [],
    review: [],
    interview: {},
    startedAt: at,
    updatedAt: at,
  }
}

const EMPTY_STAGE: ProjectStageState = { status: 'not-started', tasks: [], hints: [], note: '', updatedAt: 0 }

export function stageState(ws: ProjectWorkspace, stageId: string): ProjectStageState {
  return ws.stages[stageId] ?? EMPTY_STAGE
}

function withStage(ws: ProjectWorkspace, stageId: string, change: Partial<ProjectStageState>, at: number): ProjectWorkspace {
  const next = { ...stageState(ws, stageId), ...change, updatedAt: at }
  return { ...ws, stages: { ...ws.stages, [stageId]: next }, updatedAt: at }
}

function note(text: string, what: string, limit: number = PROJECT_LIMITS.note): string {
  if (text.length > limit) throw new ProjectError(`${what} is longer than ${limit.toLocaleString('en')} characters.`)
  return text
}

export function setStageStatus(ws: ProjectWorkspace, stageId: string, status: ProjectStageStatus, at: number): ProjectWorkspace {
  return withStage(ws, stageId, { status }, at)
}

export function toggleTask(ws: ProjectWorkspace, stageId: string, taskId: string, at: number): ProjectWorkspace {
  const s = stageState(ws, stageId)
  const tasks = s.tasks.includes(taskId) ? s.tasks.filter((t) => t !== taskId) : [...s.tasks, taskId]
  // Ticking the first task starts a stage that had not been started.
  const status = s.status === 'not-started' && tasks.length ? 'in-progress' : s.status
  return withStage(ws, stageId, { tasks, status }, at)
}

/** Reveals a hint. Revealing is recorded once, in order; it changes nothing else. */
export function revealHint(ws: ProjectWorkspace, stageId: string, hintId: string, at: number): ProjectWorkspace {
  const s = stageState(ws, stageId)
  if (s.hints.includes(hintId)) return ws
  return withStage(ws, stageId, { hints: [...s.hints, hintId] }, at)
}

export function setStageNote(ws: ProjectWorkspace, stageId: string, text: string, at: number): ProjectWorkspace {
  return withStage(ws, stageId, { note: note(text, 'The stage note') }, at)
}

export function reportAcceptance(
  ws: ProjectWorkspace,
  criterionId: string,
  report: AcceptanceReport,
  text: string,
  at: number,
): ProjectWorkspace {
  return {
    ...ws,
    acceptance: { ...ws.acceptance, [criterionId]: { report, note: note(text, 'The note'), at } },
    updatedAt: at,
  }
}

export type TestReportDraft = Pick<ProjectTestReport, 'command' | 'output'> & Partial<Pick<ProjectTestReport, 'stageId' | 'passed' | 'failed' | 'skipped'>>

export function addTestReport(ws: ProjectWorkspace, draft: TestReportDraft, id: string, at: number): ProjectWorkspace {
  if (!draft.output.trim() && draft.passed === undefined && draft.failed === undefined)
    throw new ProjectError('Paste the output or enter the numbers of passed and failed tests.')
  if (ws.testReports.length >= PROJECT_LIMITS.records) throw new ProjectError('This workspace holds the maximum number of test reports.')
  const report: ProjectTestReport = {
    id,
    command: note(draft.command.trim(), 'The command', PROJECT_LIMITS.short),
    output: note(draft.output, 'The output', PROJECT_LIMITS.output),
    at,
    ...(draft.stageId ? { stageId: draft.stageId } : {}),
    ...(draft.passed !== undefined ? { passed: draft.passed } : {}),
    ...(draft.failed !== undefined ? { failed: draft.failed } : {}),
    ...(draft.skipped !== undefined ? { skipped: draft.skipped } : {}),
  }
  return { ...ws, testReports: [...ws.testReports, report], updatedAt: at }
}

export function removeTestReport(ws: ProjectWorkspace, id: string, at: number): ProjectWorkspace {
  return { ...ws, testReports: ws.testReports.filter((r) => r.id !== id), updatedAt: at }
}

/**
 * Reads the totals from pasted Maven Surefire or pytest output, to prefill the numbers. The
 * learner can change them; a parsed report is still a report, not a verification.
 */
export function parseTestSummary(output: string): { passed: number; failed: number; skipped: number } | undefined {
  // Maven Surefire prints a summary per class and a total under "Results:"; the last line is the total.
  const maven = [...output.matchAll(/Tests run:\s*(\d+),\s*Failures:\s*(\d+),\s*Errors:\s*(\d+),\s*Skipped:\s*(\d+)(?![^\n]*Time elapsed)/g)].at(-1)
  if (maven) {
    const [run, failures, errors, skipped] = maven.slice(1).map(Number) as [number, number, number, number]
    return { passed: run - failures - errors - skipped, failed: failures + errors, skipped }
  }
  // pytest: "===== 3 passed, 1 failed, 2 skipped in 0.12s =====" (any order, some parts absent).
  const line = output
    .split('\n')
    .reverse()
    .find((l) => /\b\d+ (passed|failed|error|errors|skipped)\b.* in [\d.]+s/.test(l))
  if (line) {
    const count = (word: RegExp) => Number(line.match(word)?.[1] ?? 0)
    return {
      passed: count(/(\d+) passed/),
      failed: count(/(\d+) failed/) + count(/(\d+) errors?\b/),
      skipped: count(/(\d+) skipped/),
    }
  }
  return undefined
}

/** Shapes that look like credentials. A warning only: the learner decides, nothing is sent anywhere. */
const SECRET_SHAPES: readonly [RegExp, string][] = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'a private key'],
  [/\bgh[pousr]_[A-Za-z0-9]{30,}/, 'a GitHub token'],
  [/\bgithub_pat_[A-Za-z0-9_]{30,}/, 'a GitHub token'],
  [/\bAKIA[0-9A-Z]{16}\b/, 'an AWS access key'],
  [/\b(password|passwd|secret|api[_-]?key|token)\s*[:=]\s*\S{6,}/i, 'a password or key'],
  [/\/\/[^/\s:@]+:[^/\s@]+@/, 'a URL with a user name and password'],
]

export function secretWarnings(text: string): string[] {
  return [...new Set(SECRET_SHAPES.filter(([re]) => re.test(text)).map(([, what]) => what))]
}

/**
 * The learner's repository address, kept as text. Only http(s) addresses without a user name or
 * password are accepted, so that a link never carries credentials. The Academy never fetches it.
 */
export function checkRepositoryUrl(text: string): string | undefined {
  const value = text.trim()
  if (!value) return undefined
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new ProjectError('Enter a full address, starting with https://.')
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new ProjectError('Only http and https addresses are kept.')
  if (url.username || url.password) throw new ProjectError('Remove the user name and password from the address: never store credentials here.')
  if (secretWarnings(value).length || /[?&](token|access_token|key)=/i.test(url.search))
    throw new ProjectError('The address looks as if it carries a token. Remove it: never store credentials here.')
  return note(value, 'The address', PROJECT_LIMITS.short)
}

export function setRepositoryUrl(ws: ProjectWorkspace, text: string, at: number): ProjectWorkspace {
  const url = checkRepositoryUrl(text)
  const { repositoryUrl: _old, ...rest } = ws
  return { ...rest, ...(url ? { repositoryUrl: url } : {}), updatedAt: at }
}

export type ObservationDraft = Pick<ProjectObservation, 'kind' | 'title' | 'expected' | 'observed' | 'explanation'> &
  Partial<Pick<ProjectObservation, 'experimentId' | 'stageId' | 'scope' | 'details' | 'metrics'>>

const REQUIRED_MESSAGE: Record<(typeof REQUIRED_FAILURE_FIELDS)[number], string> = {
  failure: 'Say which failure you introduced.',
  bound: 'State how the failure was bounded: local services only, for how long or how many times.',
}

function checkDetails(d: ObservationDraft): Record<string, string> | undefined {
  const allowed = new Map(fieldsFor(d.kind).map((f) => [f.id, f.label]))
  const kept: Record<string, string> = {}
  for (const [id, text] of Object.entries(d.details ?? {})) {
    const label = allowed.get(id)
    if (!label) throw new ProjectError(`A ${d.kind} experiment has no field ${id}.`)
    if (text.trim()) kept[id] = note(text, label)
  }
  if (d.kind === 'failure')
    for (const id of REQUIRED_FAILURE_FIELDS) if (!kept[id]) throw new ProjectError(REQUIRED_MESSAGE[id])
  return Object.keys(kept).length ? kept : undefined
}

function checkMetrics(metrics: ObservationDraft['metrics']): ProjectObservation['metrics'] {
  if (!metrics?.length) return undefined
  if (metrics.length > PROJECT_LIMITS.metrics) throw new ProjectError(`At most ${PROJECT_LIMITS.metrics} measured values per experiment.`)
  return metrics.map((m) => {
    const name = m.name.trim()
    if (!name) throw new ProjectError('Each measured value needs a name.')
    for (const n of [m.predicted, m.measured])
      if (n !== undefined && !Number.isFinite(n)) throw new ProjectError(`${name}: enter numbers only.`)
    return {
      name: note(name, 'The name', PROJECT_LIMITS.short),
      unit: note(m.unit.trim(), 'The unit', 40),
      ...(m.predicted !== undefined ? { predicted: m.predicted } : {}),
      ...(m.measured !== undefined ? { measured: m.measured } : {}),
    }
  })
}

function checkObservation(d: ObservationDraft): ObservationDraft {
  if (!d.title.trim()) throw new ProjectError('An observation needs a title.')
  if (!d.observed.trim()) throw new ProjectError('Write what you observed.')
  const details = checkDetails(d)
  const metrics = d.kind === 'performance' ? checkMetrics(d.metrics) : undefined
  return {
    kind: d.kind,
    title: note(d.title.trim(), 'The title', PROJECT_LIMITS.short),
    expected: note(d.expected, 'The expectation'),
    observed: note(d.observed, 'The observation'),
    explanation: note(d.explanation, 'The explanation'),
    ...(d.experimentId ? { experimentId: d.experimentId } : {}),
    ...(d.stageId ? { stageId: d.stageId } : {}),
    ...(d.kind === 'performance' && d.scope ? { scope: d.scope } : {}),
    ...(details ? { details } : {}),
    ...(metrics ? { metrics } : {}),
  }
}

export function addObservation(ws: ProjectWorkspace, draft: ObservationDraft, id: string, at: number): ProjectWorkspace {
  if (ws.observations.length >= PROJECT_LIMITS.records) throw new ProjectError('This workspace holds the maximum number of observations.')
  return { ...ws, observations: [...ws.observations, { id, ...checkObservation(draft), createdAt: at, updatedAt: at }], updatedAt: at }
}

export function updateObservation(ws: ProjectWorkspace, id: string, draft: ObservationDraft, at: number): ProjectWorkspace {
  if (!ws.observations.some((o) => o.id === id)) throw new ProjectError(`No observation has the id ${id}.`)
  const checked = checkObservation(draft)
  return {
    ...ws,
    observations: ws.observations.map((o) => {
      if (o.id !== id) return o
      const { experimentId: _e, stageId: _s, scope: _c, details: _d, metrics: _m, ...base } = o
      return { ...base, ...checked, updatedAt: at }
    }),
    updatedAt: at,
  }
}

export function removeObservation(ws: ProjectWorkspace, id: string, at: number): ProjectWorkspace {
  return { ...ws, observations: ws.observations.filter((o) => o.id !== id), updatedAt: at }
}

export type FindingDraft = Pick<ProjectReviewFinding, 'dimension' | 'severity' | 'text' | 'resolution' | 'status'> & Pick<Partial<ProjectReviewFinding>, 'kind'>

function checkFinding(d: FindingDraft): FindingDraft {
  if (!d.text.trim()) throw new ProjectError('Describe the finding.')
  return {
    ...(d.kind ? { kind: d.kind } : {}),
    dimension: d.dimension,
    severity: d.severity,
    status: d.status,
    text: note(d.text, 'The finding'),
    resolution: note(d.resolution, 'The resolution'),
  }
}

export function addFinding(ws: ProjectWorkspace, draft: FindingDraft, id: string, at: number): ProjectWorkspace {
  if (ws.review.length >= PROJECT_LIMITS.records) throw new ProjectError('This workspace holds the maximum number of findings.')
  return { ...ws, review: [...ws.review, { id, ...checkFinding(draft), createdAt: at, updatedAt: at }], updatedAt: at }
}

export function updateFinding(ws: ProjectWorkspace, id: string, draft: FindingDraft, at: number): ProjectWorkspace {
  if (!ws.review.some((f) => f.id === id)) throw new ProjectError(`No finding has the id ${id}.`)
  return {
    ...ws,
    review: ws.review.map((f) => {
      if (f.id !== id) return f
      const { kind: _k, ...base } = f
      return { ...base, ...checkFinding(draft), updatedAt: at }
    }),
    updatedAt: at,
  }
}

export function removeFinding(ws: ProjectWorkspace, id: string, at: number): ProjectWorkspace {
  return { ...ws, review: ws.review.filter((f) => f.id !== id), updatedAt: at }
}

/** Ticks or unticks a portfolio checklist item. The checklist records the learner's own judgment. */
export function togglePortfolioItem(ws: ProjectWorkspace, itemId: string, at: number): ProjectWorkspace {
  if (!PORTFOLIO_ITEMS.some((i) => i.id === itemId)) throw new ProjectError(`No portfolio item has the id ${itemId}.`)
  const current = ws.portfolio ?? []
  const portfolio = current.includes(itemId) ? current.filter((i) => i !== itemId) : [...current, itemId]
  return { ...ws, portfolio, updatedAt: at }
}

export function setInterviewNote(ws: ProjectWorkspace, promptId: string, text: string, at: number): ProjectWorkspace {
  return { ...ws, interview: { ...ws.interview, [promptId]: note(text, 'The note') }, updatedAt: at }
}

/**
 * Decision records reuse the Studio's record and its validation. A project has no locked
 * baseline: a decision stays editable until it is superseded, and a revision supersedes it so
 * that both stay visible. `phase` is `baseline` for a first decision and `revision` for one that
 * supersedes another.
 */
export function addProjectDecision(ws: ProjectWorkspace, draft: DecisionDraft, id: string, at: number): ProjectWorkspace {
  if (ws.decisions.some((d) => d.id === id)) throw new DecisionError(`A decision with id ${id} already exists.`)
  if (ws.decisions.length >= PROJECT_LIMITS.decisions) throw new DecisionError('This workspace holds the maximum number of decisions.')
  return {
    ...ws,
    decisions: [...ws.decisions, { id, ...checkDecisionDraft(draft), phase: 'baseline', createdAt: at, updatedAt: at }],
    updatedAt: at,
  }
}

export function updateProjectDecision(ws: ProjectWorkspace, id: string, draft: DecisionDraft, at: number): ProjectWorkspace {
  const current = ws.decisions.find((d) => d.id === id)
  if (!current) throw new DecisionError(`No decision has the id ${id}.`)
  if (current.status === 'superseded') throw new DecisionError('A superseded decision is kept as it was.')
  return { ...ws, decisions: ws.decisions.map((d) => (d.id === id ? { ...d, ...checkDecisionDraft(draft), updatedAt: at } : d)), updatedAt: at }
}

export function supersedeProjectDecision(ws: ProjectWorkspace, oldId: string, draft: DecisionDraft, id: string, at: number): ProjectWorkspace {
  const old = ws.decisions.find((d) => d.id === oldId)
  if (!old) throw new DecisionError(`No decision has the id ${oldId}.`)
  if (old.status === 'superseded') throw new DecisionError('This decision has already been superseded.')
  const added = addProjectDecision(ws, draft, id, at)
  return {
    ...added,
    decisions: added.decisions.map((d) =>
      d.id === oldId ? { ...d, status: 'superseded' as const, updatedAt: at } : d.id === id ? { ...d, phase: 'revision' as const, supersedes: oldId } : d,
    ),
  }
}

export function removeProjectDecision(ws: ProjectWorkspace, id: string, at: number): ProjectWorkspace {
  if (ws.decisions.some((d) => d.supersedes === id)) throw new DecisionError('A revision refers to this decision.')
  return { ...ws, decisions: ws.decisions.filter((d) => d.id !== id), updatedAt: at }
}

export function markReferenceViewed(ws: ProjectWorkspace, at: number): ProjectWorkspace {
  return ws.referenceViewedAt ? ws : { ...ws, referenceViewedAt: at, updatedAt: at }
}

/** Declares the project finished, with what the learner leaves unresolved. Unresolved items are allowed. */
export function finishProject(ws: ProjectWorkspace, limitations: string, at: number): ProjectWorkspace {
  const text = note(limitations.trim(), 'The limitations')
  const { limitations: _old, ...rest } = ws
  return { ...rest, finishedAt: at, ...(text ? { limitations: text } : {}), updatedAt: at }
}

export function reopenProject(ws: ProjectWorkspace, at: number): ProjectWorkspace {
  const { finishedAt: _f, ...rest } = ws
  return { ...rest, updatedAt: at }
}

export interface ProjectProgress {
  /** Required (not optional) stages, and how many the learner marked finished or implemented. */
  stages: { required: number; finished: number; implemented: number; inProgress: number }
  acceptance: Record<AcceptanceReport, number>
  /** Requirements and invariants whose covering criteria are not all reported met or not applicable. */
  unresolved: string[]
  testReports: number
  observations: number
  openFindings: number
  /** The specification changed since the learner started. */
  outdated: boolean
}

export function projectProgress(project: Project, ws: ProjectWorkspace | undefined): ProjectProgress {
  const required = project.stages.filter((s) => !s.optional)
  const status = (s: ProjectStage) => (ws ? stageState(ws, s.id).status : 'not-started')
  const acceptance: Record<AcceptanceReport, number> = { unchecked: 0, 'reported-met': 0, 'reported-unmet': 0, 'not-applicable': 0 }
  for (const c of project.acceptance) acceptance[ws?.acceptance[c.id]?.report ?? 'unchecked']++
  const settled = (id: string) => {
    const r = ws?.acceptance[id]?.report
    return r === 'reported-met' || r === 'not-applicable'
  }
  const targets = [...project.requirements.functional, ...project.requirements.nonFunctional, ...project.invariants]
  const unresolved = targets
    .filter((t) => {
      const covering = project.acceptance.filter((c) => c.covers.includes(t.id))
      return !covering.length || !covering.every((c) => settled(c.id))
    })
    .map((t) => t.id)
  return {
    stages: {
      required: required.length,
      finished: required.filter((s) => status(s) === 'finished').length,
      implemented: required.filter((s) => ['implementation-reported', 'self-review-recorded', 'finished'].includes(status(s))).length,
      inProgress: required.filter((s) => status(s) === 'in-progress').length,
    },
    acceptance,
    unresolved,
    testReports: ws?.testReports.length ?? 0,
    observations: ws?.observations.length ?? 0,
    openFindings: ws?.review.filter((f) => f.status === 'open').length ?? 0,
    outdated: Boolean(ws && ws.projectRev !== project.rev),
  }
}

/** The stages a stage depends on that the learner has not yet reported implemented. Advisory only. */
export function unmetDependencies<S extends Pick<ProjectStage, 'id' | 'dependsOn'>>(
  project: { stages: readonly S[] },
  ws: ProjectWorkspace | undefined,
  stageId: string,
): S[] {
  const stage = project.stages.find((s) => s.id === stageId)
  if (!stage) return []
  const done = (id: string) => ['implementation-reported', 'self-review-recorded', 'finished'].includes(ws ? stageState(ws, id).status : 'not-started')
  return stage.dependsOn.filter((id) => !done(id)).flatMap((id) => project.stages.filter((s) => s.id === id))
}

/** The learner-facing summary of a workspace's status: never "verified", "passed" or "certified". */
export function workspaceStatus(ws: ProjectWorkspace | undefined): 'not-started' | 'in-progress' | 'finished' {
  if (!ws) return 'not-started'
  return ws.finishedAt ? 'finished' : 'in-progress'
}

export function projectEvent(type: LearningEventType, projectId: string, id: string, at: number, stageId?: string): LearningEvent {
  return { id, type, at, projectId, ...(stageId ? { stageId } : {}) }
}
