/**
 * Part 6 (P6.3): the project workspace. Everything in it is the learner's report: the functions
 * record it faithfully, keep within the persisted limits, refuse credentials, and never turn a
 * report into a verification or a score.
 */
import { describe, expect, it } from 'vitest'
import lru from '@/content/projects/lru-cache'
import { ProjectWorkspaceSchema } from '@/domain/persistence/schema'
import { emptyDecisionDraft } from '@/domain/studio/decisions'
import { findingKind } from '@/domain/projects/review'
import {
  addFinding,
  addObservation,
  addProjectDecision,
  addTestReport,
  checkRepositoryUrl,
  finishProject,
  markReferenceViewed,
  parseTestSummary,
  ProjectError,
  projectEvent,
  projectProgress,
  removeProjectDecision,
  reopenProject,
  reportAcceptance,
  revealHint,
  secretWarnings,
  setRepositoryUrl,
  setStageStatus,
  stageState,
  startProject,
  supersedeProjectDecision,
  togglePortfolioItem,
  toggleTask,
  updateFinding,
  unmetDependencies,
  workspaceStatus,
} from '@/domain/projects/workspace'

const T = Date.UTC(2026, 11, 8, 10)

describe('a new workspace', () => {
  it('records the specification revision and starter version it began with, and passes the persisted schema', () => {
    const ws = startProject(lru, 'independent', T)
    expect(ws).toMatchObject({ id: 'lru-cache', projectId: 'lru-cache', projectRev: lru.rev, templateVersion: lru.starter.version, assistance: 'independent' })
    expect(ProjectWorkspaceSchema.safeParse(ws).success).toBe(true)
    expect(workspaceStatus(ws)).toBe('in-progress')
    expect(workspaceStatus(undefined)).toBe('not-started')
  })
})

describe('stages', () => {
  it('ticking the first task starts a stage; ticking again unticks', () => {
    let ws = startProject(lru, 'guided', T)
    ws = toggleTask(ws, 'contract', 'read-tests', T + 1)
    expect(stageState(ws, 'contract')).toMatchObject({ status: 'in-progress', tasks: ['read-tests'] })
    ws = toggleTask(ws, 'contract', 'read-tests', T + 2)
    expect(stageState(ws, 'contract').tasks).toEqual([])
    expect(stageState(ws, 'contract').status).toBe('in-progress')
  })

  it('records a hint once, in the order revealed', () => {
    let ws = startProject(lru, 'independent', T)
    ws = revealHint(ws, 'core-structure', 'sentinels', T + 1)
    ws = revealHint(ws, 'core-structure', 'why-key', T + 2)
    const again = revealHint(ws, 'core-structure', 'sentinels', T + 3)
    expect(again).toBe(ws)
    expect(stageState(ws, 'core-structure').hints).toEqual(['sentinels', 'why-key'])
  })

  it('names unmet dependencies without blocking anything', () => {
    let ws = startProject(lru, 'independent', T)
    expect(unmetDependencies(lru, ws, 'eviction').map((s) => s.id)).toEqual(['core-structure'])
    ws = setStageStatus(ws, 'core-structure', 'implementation-reported', T + 1)
    expect(unmetDependencies(lru, ws, 'eviction')).toEqual([])
    // The status of a dependent stage can still be set.
    expect(stageState(setStageStatus(ws, 'concurrency', 'finished', T + 2), 'concurrency').status).toBe('finished')
  })
})

describe('progress', () => {
  it('counts required stages and reports, and lists requirements whose criteria are not all reported met', () => {
    let ws = startProject(lru, 'independent', T)
    const empty = projectProgress(lru, ws)
    expect(empty.stages).toEqual({ required: 5, finished: 0, implemented: 0, inProgress: 0 })
    expect(empty.acceptance.unchecked).toBe(lru.acceptance.length)
    const targets = lru.requirements.functional.length + lru.requirements.nonFunctional.length + lru.invariants.length
    expect(empty.unresolved).toHaveLength(targets)

    ws = setStageStatus(ws, 'contract', 'finished', T + 1)
    ws = setStageStatus(ws, 'background', 'finished', T + 1) // optional: not counted
    ws = reportAcceptance(ws, 'ac-contract', 'reported-met', '', T + 2)
    ws = reportAcceptance(ws, 'ac-performance', 'not-applicable', 'no quiet machine', T + 2)
    const p = projectProgress(lru, ws)
    expect(p.stages).toMatchObject({ finished: 1, implemented: 1 })
    expect(p.unresolved).not.toContain('fr-capacity')
    expect(p.unresolved).not.toContain('fr-nulls')
    expect(p.unresolved).not.toContain('nfr-constant-time')
    expect(p.unresolved).toContain('fr-get')

    ws = reportAcceptance(ws, 'ac-contract', 'reported-unmet', 'null value accepted', T + 3)
    expect(projectProgress(lru, ws).unresolved).toContain('fr-nulls')
  })

  it('flags a workspace started on an older specification revision', () => {
    const ws = { ...startProject(lru, 'independent', T), projectRev: lru.rev + 1 }
    expect(projectProgress(lru, ws).outdated).toBe(true)
  })
})

describe('test reports', () => {
  const maven = [
    '[INFO] Tests run: 14, Failures: 1, Errors: 0, Skipped: 0, Time elapsed: 0.08 s -- in academy.lru.LruCacheTest',
    '[INFO] Tests run: 2, Failures: 0, Errors: 1, Skipped: 0, Time elapsed: 1.2 s -- in academy.lru.ConcurrentLruCacheTest',
    '[INFO] Results:',
    '[ERROR] Tests run: 17, Failures: 1, Errors: 1, Skipped: 0',
  ].join('\n')

  it('reads the Maven total, not a per-class line', () => {
    expect(parseTestSummary(maven)).toEqual({ passed: 15, failed: 2, skipped: 0 })
  })

  it('reads a pytest summary line', () => {
    expect(parseTestSummary('...\n===== 3 passed, 1 failed, 2 skipped in 0.42s =====\n')).toEqual({ passed: 3, failed: 1, skipped: 2 })
    expect(parseTestSummary('== 1 failed, 4 passed, 1 error in 2.10s ==')).toEqual({ passed: 4, failed: 2, skipped: 0 })
    expect(parseTestSummary('all good')).toBeUndefined()
  })

  it('stores the report as text with the numbers given, and refuses an empty one', () => {
    const ws = addTestReport(startProject(lru, 'independent', T), { command: ' mvn test ', output: maven, stageId: 'eviction', passed: 15, failed: 2 }, 'r1', T + 1)
    expect(ws.testReports[0]).toEqual({ id: 'r1', command: 'mvn test', output: maven, stageId: 'eviction', passed: 15, failed: 2, at: T + 1 })
    expect(ProjectWorkspaceSchema.safeParse(ws).success).toBe(true)
    expect(() => addTestReport(ws, { command: 'mvn test', output: '  ' }, 'r2', T)).toThrow(ProjectError)
  })

  it('refuses output over the persisted limit', () => {
    const ws = startProject(lru, 'independent', T)
    expect(() => addTestReport(ws, { command: 'x', output: 'a'.repeat(100_001) }, 'r', T)).toThrow(/longer than/)
  })
})

describe('secrets and the repository address', () => {
  it('warns about shapes that look like credentials', () => {
    expect(secretWarnings('-----BEGIN RSA PRIVATE KEY-----')).toEqual(['a private key'])
    expect(secretWarnings(`token: ghp_${'a'.repeat(36)}`)).toContain('a GitHub token')
    expect(secretWarnings('spring.datasource.password=hunter22')).toEqual(['a password or key'])
    expect(secretWarnings('Tests run: 17, Failures: 0')).toEqual([])
  })

  it('keeps an https address and refuses credentials or other schemes', () => {
    expect(checkRepositoryUrl(' https://github.com/learner/lru-cache ')).toBe('https://github.com/learner/lru-cache')
    expect(checkRepositoryUrl('')).toBeUndefined()
    expect(() => checkRepositoryUrl('https://user:secret@github.com/x')).toThrow(/credentials/)
    expect(() => checkRepositoryUrl('https://github.com/x?access_token=abc')).toThrow(/token/)
    expect(() => checkRepositoryUrl('javascript:alert(1)')).toThrow(ProjectError)
    expect(() => checkRepositoryUrl('git@github.com:x/y.git')).toThrow(ProjectError)
  })

  it('clears the address when it is emptied', () => {
    const ws = setRepositoryUrl(startProject(lru, 'independent', T), 'https://example.org/repo', T + 1)
    expect(ws.repositoryUrl).toBe('https://example.org/repo')
    expect('repositoryUrl' in setRepositoryUrl(ws, ' ', T + 2)).toBe(false)
  })
})

describe('records', () => {
  it('keeps both a decision and its revision, and refuses to remove a superseded one', () => {
    let ws = startProject(lru, 'independent', T)
    ws = addProjectDecision(ws, { ...emptyDecisionDraft('Lock'), chosen: 'ReentrantLock' }, 'd1', T + 1)
    ws = supersedeProjectDecision(ws, 'd1', { ...emptyDecisionDraft('Lock'), status: 'accepted', chosen: 'synchronized' }, 'd2', T + 2)
    expect(ws.decisions.map((d) => [d.id, d.status, d.phase, d.supersedes])).toEqual([
      ['d1', 'superseded', 'baseline', undefined],
      ['d2', 'accepted', 'revision', 'd1'],
    ])
    expect(() => removeProjectDecision(ws, 'd1', T + 3)).toThrow(/revision refers/)
    expect(ProjectWorkspaceSchema.safeParse(ws).success).toBe(true)
  })

  it('needs an observed result for an observation and a text for a finding', () => {
    const ws = startProject(lru, 'independent', T)
    const draft = { kind: 'failure' as const, title: 'No lock', expected: 'Some runs fail', observed: '', explanation: '' }
    expect(() => addObservation(ws, draft, 'o1', T)).toThrow(/observed/)
    expect(() => addObservation(ws, { ...draft, observed: '3 of 10 runs failed' }, 'o1', T)).toThrow(/which failure/)
    const details = { failure: 'Removed the lock in put.', bound: 'Ten runs of the random test, locally.' }
    expect(() => addObservation(ws, { ...draft, observed: '3 of 10 runs failed', details: { failure: details.failure } }, 'o1', T)).toThrow(/bounded/)
    const ok = addObservation(ws, { ...draft, observed: '3 of 10 runs failed', experimentId: 'remove-the-lock', details }, 'o1', T)
    expect(ok.observations[0]).toMatchObject({ id: 'o1', experimentId: 'remove-the-lock' })
    expect(() => addFinding(ws, { dimension: 'testing', severity: 'minor', status: 'open', text: ' ', resolution: '' }, 'f1', T)).toThrow(ProjectError)
  })
})

describe('the review workbench records', () => {
  const perf = { kind: 'performance' as const, title: 'Throughput', expected: '50,000 ops/s', observed: '41,000 ops/s', explanation: '' }

  it('keep only the fields of the experiment format, without empty ones', () => {
    const ws = addObservation(startProject(lru, 'independent', T), { ...perf, scope: 'microbenchmark', details: { workload: 'get-heavy, 90% hits', hardware: '  ' } }, 'o1', T)
    expect(ws.observations[0]).toMatchObject({ scope: 'microbenchmark', details: { workload: 'get-heavy, 90% hits' } })
    expect(ws.observations[0]!.details).not.toHaveProperty('hardware')
    expect(() => addObservation(ws, { ...perf, details: { bound: 'x' } }, 'o2', T)).toThrow(/no field bound/)
    expect(ProjectWorkspaceSchema.safeParse(ws).success).toBe(true)
  })

  it('keep predicted and measured values as reported numbers, and drop them from failure experiments', () => {
    const ws = startProject(lru, 'independent', T)
    const metrics = [{ name: 'Throughput', unit: 'ops/s', predicted: 50_000, measured: 41_000 }, { name: 'p99', unit: 'ms', predicted: 2 }]
    const done = addObservation(ws, { ...perf, metrics }, 'o1', T)
    expect(done.observations[0]!.metrics).toEqual(metrics)
    expect(() => addObservation(ws, { ...perf, metrics: [{ name: 'x', unit: '', measured: Number.NaN }] }, 'o2', T)).toThrow(/numbers only/)
    expect(() => addObservation(ws, { ...perf, metrics: [{ name: ' ', unit: '' }] }, 'o2', T)).toThrow(/needs a name/)
    expect(() => addObservation(ws, { ...perf, metrics: Array.from({ length: 21 }, (_, i) => ({ name: `m${i}`, unit: '' })) }, 'o2', T)).toThrow(/At most 20/)
    const failure = addObservation(
      ws,
      { kind: 'failure', title: 'Redis down', expected: '', observed: 'Denied', explanation: '', metrics, scope: 'load-test', details: { failure: 'Stopped Redis', bound: '30 s' } },
      'o3',
      T,
    )
    expect(failure.observations[0]).not.toHaveProperty('metrics')
    expect(failure.observations[0]).not.toHaveProperty('scope')
  })

  it('record the kind of a finding, and read findings without one as concerns', () => {
    const ws = addFinding(startProject(lru, 'independent', T), { kind: 'strength', dimension: 'testing', severity: 'note', status: 'resolved', text: 'Random test against a model.', resolution: '' }, 'f1', T)
    expect(ws.review[0]!.kind).toBe('strength')
    const edited = updateFinding(ws, 'f1', { dimension: 'testing', severity: 'minor', status: 'open', text: 'No test for null keys.', resolution: '' }, T + 1)
    expect(edited.review[0]).not.toHaveProperty('kind')
    expect(findingKind(edited.review[0]!)).toBe('concern')
  })

  it('tick and untick portfolio items, and refuse unknown ones', () => {
    let ws = togglePortfolioItem(startProject(lru, 'independent', T), 'readme', T)
    ws = togglePortfolioItem(ws, 'adrs', T)
    expect(ws.portfolio).toEqual(['readme', 'adrs'])
    expect(togglePortfolioItem(ws, 'readme', T).portfolio).toEqual(['adrs'])
    expect(() => togglePortfolioItem(ws, 'stars', T)).toThrow(ProjectError)
    expect(ProjectWorkspaceSchema.safeParse(ws).success).toBe(true)
  })
})

describe('finishing', () => {
  it('can finish with limitations, reopen, and record the reference once', () => {
    let ws = finishProject(startProject(lru, 'challenge', T), ' Concurrency experiment not run ', T + 5)
    expect(ws).toMatchObject({ finishedAt: T + 5, limitations: 'Concurrency experiment not run' })
    expect(workspaceStatus(ws)).toBe('finished')
    ws = reopenProject(ws, T + 6)
    expect(ws.finishedAt).toBeUndefined()
    const viewed = markReferenceViewed(ws, T + 7)
    expect(markReferenceViewed(viewed, T + 8).referenceViewedAt).toBe(T + 7)
  })
})

describe('events', () => {
  it('carry the project and stage, and nothing that could count as an answer', () => {
    const e = projectEvent('project-stage-implemented', 'lru-cache', 'e1', T, 'eviction')
    expect(e).toEqual({ id: 'e1', type: 'project-stage-implemented', at: T, projectId: 'lru-cache', stageId: 'eviction' })
  })
})
