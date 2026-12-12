// @vitest-environment node
/**
 * Which projects the CI `projects` job re-verifies for a change (build/affected.ts, docs/CI.md).
 */
import { describe, expect, it } from 'vitest'
import { lastVerifiedCommit, parseOnly, selectProjects, type WorkflowRun } from '../../build/affected.ts'

const known = new Set(['event-pipeline', 'lru-cache', 'rest-api'])
const select = (...paths: string[]) => selectProjects(paths, known)

describe('selectProjects', () => {
  it('selects a project for its template files, verification record and specification', () => {
    expect(select('projects/rest-api/reference/src/main/java/A.java')).toEqual({ all: false, ids: ['rest-api'] })
    expect(select('projects/rest-api/verification.json')).toEqual({ all: false, ids: ['rest-api'] })
    expect(select('src/content/projects/lru-cache.ts')).toEqual({ all: false, ids: ['lru-cache'] })
  })

  it('selects several projects once each, in a stable order', () => {
    expect(
      select(
        'projects/rest-api/starter/pom.xml',
        'src/content/projects/event-pipeline.ts',
        'projects/rest-api/incorrect/x/MISTAKE.md',
      ),
    ).toEqual({ all: false, ids: ['event-pipeline', 'rest-api'] })
  })

  it('selects nothing for changes the run does not read', () => {
    expect(select('src/content/lessons/x.ts', 'docs/ROADMAP.md', 'README.md', 'src/app/App.tsx', '')).toEqual({
      all: false,
      ids: [],
    })
  })

  it.each([
    'build/archive.ts',
    'build/projects.ts',
    'build/licenses/x.txt',
    'scripts/projects.ts',
    'scripts/affected-projects.ts',
    'src/domain/content/project.ts',
    'src/content-tools/projects.ts',
    'src/content/repository.ts',
    '.github/workflows/ci.yml',
    'package.json',
    'package-lock.json',
    '.nvmrc',
    'LICENSE',
  ])('selects every project when shared file %s changes', (path) => {
    expect(select('projects/rest-api/pom.xml', path)).toMatchObject({ all: true })
  })

  it('selects every project for a path under projects/ that belongs to no known project', () => {
    expect(select('projects/README.md')).toMatchObject({ all: true })
    expect(select('projects/new-project/reference/pom.xml')).toMatchObject({ all: true })
    expect(select('src/content/projects/new-project.ts')).toMatchObject({ all: true })
    expect(select('src/content/projects/shared.json')).toMatchObject({ all: true })
  })

  it('accepts Windows separators and a leading ./', () => {
    expect(select('projects\\lru-cache\\reference\\pom.xml', './src/content/projects/rest-api.ts')).toEqual({
      all: false,
      ids: ['lru-cache', 'rest-api'],
    })
  })

  it('does not mistake a similarly named path for a project', () => {
    expect(select('docs/projects/rest-api.md', 'tests/projects/x.ts')).toEqual({ all: false, ids: [] })
  })
})

describe('lastVerifiedCommit', () => {
  const sha = (c: string) => c.repeat(40)
  const run = (over: Partial<WorkflowRun>): WorkflowRun => ({
    head_sha: sha('a'),
    head_branch: 'main',
    event: 'push',
    status: 'completed',
    conclusion: 'success',
    run_number: 1,
    ...over,
  })

  it('is the commit of the newest successful push or manual run on the branch', () => {
    const runs = [
      run({ head_sha: sha('a'), run_number: 10 }),
      run({ head_sha: sha('b'), run_number: 12, event: 'workflow_dispatch' }),
      run({ head_sha: sha('c'), run_number: 11 }),
    ]
    expect(lastVerifiedCommit(runs, 'main')).toBe(sha('b'))
  })

  it('skips cancelled, failed and unfinished runs, so their pushes are verified by the next run', () => {
    const runs = [
      run({ head_sha: sha('a'), run_number: 1 }),
      run({ head_sha: sha('b'), run_number: 2, conclusion: 'cancelled' }),
      run({ head_sha: sha('c'), run_number: 3, conclusion: 'failure' }),
      run({ head_sha: sha('d'), run_number: 4, status: 'in_progress', conclusion: null }),
    ]
    expect(lastVerifiedCommit(runs, 'main')).toBe(sha('a'))
  })

  it('ignores other branches, tags and pull requests from a branch of the same name', () => {
    const runs = [
      run({ head_sha: sha('a'), run_number: 1 }),
      run({ head_sha: sha('b'), run_number: 2, head_branch: 'feature' }),
      run({ head_sha: sha('c'), run_number: 3, head_branch: 'v3.2.0' }),
      run({ head_sha: sha('d'), run_number: 4, event: 'pull_request' }),
    ]
    expect(lastVerifiedCommit(runs, 'main')).toBe(sha('a'))
  })

  it('is undefined when there is no usable run', () => {
    expect(lastVerifiedCommit([], 'main')).toBeUndefined()
    expect(lastVerifiedCommit([run({ conclusion: 'cancelled' })], 'main')).toBeUndefined()
    expect(lastVerifiedCommit([run({ head_sha: 'not-a-sha' })], 'main')).toBeUndefined()
  })
})

describe('parseOnly', () => {
  it('is undefined without --only', () => {
    expect(parseOnly(['--run'])).toBeUndefined()
  })

  it('accepts one id, a comma-separated list and repeated options', () => {
    expect(parseOnly(['--run', '--only', 'lru-cache'])).toEqual(['lru-cache'])
    expect(parseOnly(['--only', 'a,b', '--run', '--only', 'c'])).toEqual(['a', 'b', 'c'])
  })

  it('rejects --only without a value', () => {
    expect(() => parseOnly(['--only'])).toThrow()
    expect(() => parseOnly(['--only', '--run'])).toThrow()
  })
})
