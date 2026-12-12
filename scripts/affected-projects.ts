/**
 * Helpers for the CI `projects` job (docs/CI.md). Needs only Node (no npm ci), so it can run
 * before the dependencies are installed.
 *
 *   node scripts/affected-projects.ts <file listing changed paths, one per line>
 *     Prints one line: `all` (verify every project), nothing (verify none) or the project ids,
 *     comma-separated, for `npm run content:projects -- --run --only <ids>`.
 *
 *   node scripts/affected-projects.ts --last-verified <runs.json> <branch>
 *     Reads the `workflow_runs` array of the GitHub API's list of CI runs and prints the commit
 *     of the newest successful run on the branch, or nothing when there is none.
 *
 * Reasons go to stderr.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { lastVerifiedCommit, selectProjects, type WorkflowRun } from '../build/affected.ts'

const args = process.argv.slice(2)

if (args[0] === '--last-verified') {
  const [, file, branch] = args
  if (!file || !branch) {
    console.error('usage: node scripts/affected-projects.ts --last-verified <runs.json> <branch>')
    process.exit(2)
  }
  const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'))
  const runs = Array.isArray(parsed) ? (parsed as WorkflowRun[]) : []
  const sha = lastVerifiedCommit(runs, branch)
  console.error(sha ? `last verified commit on ${branch}: ${sha}` : `no successful CI run on ${branch}`)
  console.log(sha ?? '')
  process.exit(0)
}

const list = args[0]
if (!list) {
  console.error('usage: node scripts/affected-projects.ts <file listing changed paths>')
  process.exit(2)
}
const root = fileURLToPath(new URL('..', import.meta.url))
const projectsDir = join(root, 'projects')
const known = new Set(
  existsSync(projectsDir)
    ? readdirSync(projectsDir, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => d.name)
    : [],
)
const selection = selectProjects(readFileSync(list, 'utf8').split('\n'), known)
if (selection.all) {
  console.error(`every project: ${selection.reason}`)
  console.log('all')
} else {
  console.error(selection.ids.length ? `affected projects: ${selection.ids.join(', ')}` : 'no project affected')
  console.log(selection.ids.join(','))
}
