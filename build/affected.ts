/**
 * Which project artifacts a change must re-verify (the CI `projects` job, docs/CI.md).
 *
 * A file under `projects/<id>/`, or a project's specification `src/content/projects/<id>.ts`,
 * selects that project. A change to anything the run of every project depends on (the artifact
 * tooling, the specification schema, the CI workflow, the Node toolchain and dependencies)
 * selects all of them, and so does any path under `projects/` or `src/content/projects/` that
 * does not belong to a known project: when in doubt, everything runs. Other paths (lessons,
 * questions, the app) select nothing, because the run does not read them.
 *
 * Pure: no file system and no git, so it can be unit-tested; scripts/affected-projects.ts feeds it.
 */

/** Exact paths whose change re-verifies every project. */
const SHARED_FILES = new Set([
  'scripts/projects.ts',
  'scripts/affected-projects.ts',
  'src/domain/content/project.ts',
  'src/content-tools/projects.ts',
  'src/content/repository.ts',
  'src/zodConfig.ts',
  '.github/workflows/ci.yml',
  'package.json',
  'package-lock.json',
  '.nvmrc',
  'LICENSE',
])

/** Path prefixes whose change re-verifies every project. */
const SHARED_PREFIXES = ['build/']

export type Selection = { all: true; reason: string } | { all: false; ids: string[] }

export function selectProjects(changed: readonly string[], known: ReadonlySet<string>): Selection {
  const ids = new Set<string>()
  for (const raw of changed) {
    const path = raw.trim().replaceAll('\\', '/').replace(/^\.\//, '')
    if (!path) continue
    if (SHARED_FILES.has(path) || SHARED_PREFIXES.some((p) => path.startsWith(p)))
      return { all: true, reason: `shared file ${path} changed` }
    const project = /^projects\/([^/]+)\/./.exec(path)?.[1]
    const spec = /^src\/content\/projects\/([^/]+)\.ts$/.exec(path)?.[1]
    if (path.startsWith('projects/') || path.startsWith('src/content/projects/')) {
      const id = project ?? spec
      if (!id || !known.has(id)) return { all: true, reason: `${path} belongs to no known project` }
      ids.add(id)
    }
  }
  return { all: false, ids: [...ids].sort() }
}

/** The fields used from a GitHub Actions workflow run (`GET /repos/…/actions/workflows/ci.yml/runs`). */
export interface WorkflowRun {
  head_sha: string
  head_branch: string | null
  event: string
  status: string | null
  conclusion: string | null
  run_number: number
}

/**
 * The commit of the newest successful CI run on `branch` that ran for that branch itself (a push
 * or a manual run, not a pull request whose head branch has the same name), or undefined. A
 * successful run means its `projects` job succeeded: it verified every project affected since
 * its own base, or found none affected, so everything up to its commit has been verified and a
 * newer run only needs the changes after it. The caller must still check that the commit is an
 * ancestor of HEAD, and verify everything when it is not or when there is none.
 */
export function lastVerifiedCommit(runs: readonly WorkflowRun[], branch: string): string | undefined {
  return [...runs]
    .filter(
      (r) =>
        r.head_branch === branch &&
        (r.event === 'push' || r.event === 'workflow_dispatch') &&
        r.status === 'completed' &&
        r.conclusion === 'success' &&
        /^[0-9a-f]{40}$/.test(r.head_sha),
    )
    .sort((a, b) => b.run_number - a.run_number)[0]?.head_sha
}

/** Parses `--only a,b --only c` into ids; undefined when the option is absent. */
export function parseOnly(args: readonly string[]): string[] | undefined {
  let out: string[] | undefined
  args.forEach((a, i) => {
    if (a !== '--only') return
    const value = args[i + 1]
    if (value === undefined || value.startsWith('--'))
      throw new Error('--only needs a project id (or several, comma-separated)')
    out = [
      ...(out ?? []),
      ...value
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    ]
  })
  return out
}
