/**
 * Checks and verifies the downloadable project artifacts (Part 6).
 *
 *   npm run content:projects                    check every project's files, archives and verification record
 *   npm run content:projects -- --run           build and test them for real, then write projects/<id>/verification.json
 *   npm run content:projects -- --run --only lru-cache
 *   npm run content:projects -- --run --only rest-api,ferry-reservation   (several; CI passes the affected ones)
 *   npm run content:projects -- --run --skip-infrastructure   (CI's projects job: code projects only)
 *   npm run content:projects -- --run --only-infrastructure   (CI's infra job: Docker, kind and Terraform labs)
 *
 * The check (no arguments) needs no toolchain. It fails when a template has a forbidden file,
 * a secret or a personal path; when an archive is over budget or has an unsafe entry; when a
 * test named by an acceptance criterion is missing from the starter or the reference; or when
 * the verification record does not match the files as they are now, or does not show every
 * named test passing on the reference, the starter's suite failing and every known incorrect
 * implementation rejected by the tests listed for it.
 *
 * The run copies each template to a temporary directory and runs the project's own build there
 * (Maven with JDK 21 at JAVA21_HOME, or pytest), reading the JUnit XML reports. Nothing is run in
 * the repository, and nothing but the verification record is written to it. Services such as
 * PostgreSQL or Kafka are started by the projects' tests (Testcontainers) and removed by them;
 * this script never runs Docker commands of its own.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { release, tmpdir, type as osType } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { parseOnly } from '../build/affected.ts'
import { fingerprint, LIMITS, readTemplate, type ArtifactFile } from '../build/archive.ts'
import {
  assemble,
  readVerification,
  type ProjectSpec,
  type RunRecord,
  type TestResult,
  type VerificationRecord,
} from '../build/projects.ts'

interface Spec extends ProjectSpec {
  acceptance: { id: string; tests: string[] }[]
  language: 'java' | 'python' | 'infrastructure'
}

const args = process.argv.slice(2)
const run = args.includes('--run')
// Infrastructure labs need Docker, a kind cluster and the pinned tools (projects/cloud-platform-lab), so CI runs
// them in their own job. Either flag limits which projects are run; every project is still checked.
const skipInfrastructure = args.includes('--skip-infrastructure')
const onlyInfrastructure = args.includes('--only-infrastructure')
const only = parseOnly(args)
const root = fileURLToPath(new URL('..', import.meta.url))

async function loadSpecs(): Promise<Spec[]> {
  const server = await createServer({
    root,
    configFile: false,
    resolve: { alias: { '@': join(root, 'src') } },
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: 'custom',
    logLevel: 'error',
    optimizeDeps: { noDiscovery: true, include: [] },
  })
  try {
    await server.ssrLoadModule('/src/zodConfig.ts')
    const repository = (await server.ssrLoadModule('/src/content/repository.ts')) as {
      loadRawContent(): Promise<{ projects: Spec[] }>
    }
    return (await repository.loadRawContent()).projects
  } finally {
    await server.close()
  }
}

// --- test names --------------------------------------------------------------------------

/** `Class.method` from a JUnit XML testcase: the last segment of the class, the name without parameters. */
const testName = (classname: string, name: string) => `${classname.split('.').pop()}.${name.replace(/[([].*$/, '')}`

/** Every test method declared in a template's test sources, as `Class.method`. */
function declaredTests(files: readonly ArtifactFile[], runner: Spec['runner']): Set<string> {
  const out = new Set<string>()
  for (const f of files) {
    const text = f.content.toString('utf8')
    if (runner === 'maven' && f.path.startsWith('src/test/') && f.path.endsWith('.java')) {
      const cls = f.path
        .split('/')
        .pop()!
        .replace(/\.java$/, '')
      for (const m of text.matchAll(/@(?:Test|ParameterizedTest|RepeatedTest)\b[\s\S]*?\bvoid\s+(\w+)\s*\(/g))
        out.add(`${cls}.${m[1]}`)
    }
    if (runner === 'pytest' && /(^|\/)test_[^/]*\.py$/.test(f.path)) {
      const module = f.path.split('/').pop()!.replace(/\.py$/, '')
      for (const m of text.matchAll(/^(?:async )?def (test_\w+)\s*\(/gm)) out.add(`${module}.${m[1]}`)
      for (const c of text.matchAll(/^class (Test\w+)[\s\S]*?(?=^class |$(?![\s\S]))/gm))
        for (const m of c[0].matchAll(/^\s+(?:async )?def (test_\w+)\s*\(/gm)) out.add(`${c[1]}.${m[1]}`)
    }
  }
  return out
}

// --- running -----------------------------------------------------------------------------

function parseReports(dir: string): TestResult[] {
  if (!existsSync(dir)) return []
  const results: TestResult[] = []
  for (const file of readdirSync(dir)
    .filter((f) => f.endsWith('.xml'))
    .sort()) {
    const xml = readFileSync(join(dir, file), 'utf8')
    for (const m of xml.matchAll(/<testcase\b([^>]*?)(\/>|>([\s\S]*?)<\/testcase>)/g)) {
      const attrs = m[1]!
      const name = /\bname="([^"]*)"/.exec(attrs)?.[1] ?? ''
      const classname = /\bclassname="([^"]*)"/.exec(attrs)?.[1] ?? ''
      const body = m[3] ?? ''
      const outcome = /<(failure|error)\b/.test(body) ? 'failed' : /<skipped\b/.test(body) ? 'skipped' : 'passed'
      results.push({ name: testName(classname, name), outcome })
    }
  }
  return results.sort((a, b) => a.name.localeCompare(b.name))
}

function exec(command: string, commandArgs: string[], cwd: string, env: NodeJS.ProcessEnv) {
  const r = spawnSync(command, commandArgs, {
    cwd,
    env,
    encoding: 'utf8',
    timeout: 20 * 60_000,
    shell: process.platform === 'win32',
    maxBuffer: 64 * 1024 * 1024,
  })
  return { status: r.status, output: `${r.stdout ?? ''}${r.stderr ?? ''}` }
}

/** The pinned infrastructure-lab tools (kind, kubectl, terraform, helm, actionlint, promtool), see projects/cloud-platform-lab. */
const LAB_TOOLS = process.env.SBA_LAB_TOOLS ?? join(root, '.tools', 'bin')

function toolEnv(spec: Spec): NodeJS.ProcessEnv {
  if (spec.language === 'infrastructure') return { ...process.env, SBA_LAB_TOOLS: LAB_TOOLS, PYTHONIOENCODING: 'utf-8' }
  if (spec.runner !== 'maven') return { ...process.env }
  const home = process.env.JAVA21_HOME
  if (!home) throw new Error('JAVA21_HOME must point to a JDK 21 to run Maven projects')
  return {
    ...process.env,
    JAVA_HOME: home,
    PATH: `${join(home, 'bin')}${process.platform === 'win32' ? ';' : ':'}${process.env.PATH ?? ''}`,
  }
}

/** Builds and tests one file set in a temporary directory. Test failures are results, not errors. */
function runFiles(
  spec: Spec,
  files: readonly ArtifactFile[],
  label: string,
  /**
   * pytest only: run just the test modules these tests (`module.test_name`) belong to, for an infrastructure
   * lab's incorrect variant. The whole module runs, because a lab's later tests depend on state its earlier
   * tests set up (a backup before a restore).
   */
  select: readonly string[] = [],
): { compiled: boolean; tests: TestResult[]; output: string } {
  const dir = mkdtempSync(join(tmpdir(), `sba-${spec.id}-${label}-`))
  try {
    for (const f of files) {
      const target = join(dir, ...f.path.split('/'))
      mkdirSync(dirname(target), { recursive: true })
      writeFileSync(target, f.content)
    }
    const env = toolEnv(spec)
    if (spec.runner === 'maven') {
      const r = exec('mvn', ['-B', '-ntp', '-Dmaven.test.failure.ignore=true', 'test'], dir, env)
      return {
        compiled: r.status === 0,
        tests: parseReports(join(dir, 'target', 'surefire-reports')),
        output: r.output,
      }
    }
    const python = process.env.PYTHON ?? 'python'
    const install = exec(
      python,
      ['-m', 'pip', 'install', '-q', '-r', 'requirements-dev.txt', '--target', join(dir, '.deps')],
      dir,
      env,
    )
    if (install.status !== 0) return { compiled: false, tests: [], output: install.output }
    // site.addsitedir, unlike PYTHONPATH alone, also processes the .pth files that some packages
    // need (on Windows, pywin32 for the Docker SDK that Testcontainers uses).
    const deps = join(dir, '.deps').replaceAll('\\', '/')
    const report = join(dir, 'reports', 'junit.xml').replaceAll('\\', '/')
    const only = select.length ? `, '-k', '${[...new Set(select.map((s) => s.split('.')[0]))].join(' or ')}'` : ''
    const code = `import site, sys; site.addsitedir('${deps}'); import pytest; sys.exit(pytest.main(['-q', '-p', 'no:cacheprovider', '--junitxml', '${report}'${only}]))`
    const r = exec(
      python,
      [
        '-c',
        // exec runs through cmd.exe on Windows, which needs the program quoted; elsewhere the
        // argument is passed as it is.
        process.platform === 'win32' ? `"${code}"` : code,
      ],
      dir,
      { ...env, PYTHONPATH: join(dir, '.deps') },
    )
    // pytest exits 1 when tests fail and higher when it could not collect or run them.
    return { compiled: r.status === 0 || r.status === 1, tests: parseReports(join(dir, 'reports')), output: r.output }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/** The reference with an incorrect implementation's files laid over it. */
function overlay(reference: readonly ArtifactFile[], files: readonly ArtifactFile[]): ArtifactFile[] {
  const byPath = new Map(reference.map((f) => [f.path, f]))
  for (const f of files) if (f.path !== 'MISTAKE.md') byPath.set(f.path, f)
  return [...byPath.values()]
}

function version(command: string, commandArgs: string[], env: NodeJS.ProcessEnv, pattern: RegExp): string {
  const r = exec(command, commandArgs, root, env)
  return pattern.exec(r.output)?.[1] ?? 'unknown'
}

function environment(spec: Spec): Record<string, string> {
  const env = toolEnv(spec)
  const out: Record<string, string> = { os: `${osType()} ${release()}`, node: process.version.slice(1) }
  if (spec.runner === 'maven') {
    out.java = version('java', ['-version'], env, /version "([^"]+)"/)
    out.maven = version('mvn', ['-v'], env, /Apache Maven (\S+)/)
  } else out.python = version(process.env.PYTHON ?? 'python', ['--version'], env, /Python (\S+)/)
  if (spec.language === 'infrastructure') {
    const bin = (name: string) => join(LAB_TOOLS, process.platform === 'win32' ? `${name}.exe` : name)
    out.docker = version('docker', ['version', '--format', 'engine {{.Server.Version}}'], env, /engine (\S+)/)
    out.kind = version(bin('kind'), ['version'], env, /kind (v\S+)/)
    out.kubectl = version(bin('kubectl'), ['version', '--client'], env, /Client Version: (v\S+)/)
    out.terraform = version(bin('terraform'), ['version'], env, /Terraform (v\S+)/)
    out.helm = version(bin('helm'), ['version', '--short'], env, /(v\d\S+)/)
  }
  return out
}

function record(
  files: readonly ArtifactFile[],
  result: { compiled: boolean; tests: TestResult[] },
  checks: string[],
): RunRecord {
  return {
    fingerprint: fingerprint(files),
    checks: result.compiled ? checks : [],
    compiled: result.compiled,
    tests: result.tests,
  }
}

function verify(
  spec: Spec,
  starter: ArtifactFile[],
  reference: ArtifactFile[],
  incorrect: Map<string, ArtifactFile[]>,
): VerificationRecord {
  console.log(`${spec.id}: running the reference…`)
  const ref = runFiles(spec, reference, 'reference')
  if (!ref.compiled) console.log(ref.output.slice(-4000))
  console.log(`${spec.id}: running the starter…`)
  const start = runFiles(spec, starter, 'starter')
  if (!start.compiled) console.log(start.output.slice(-4000))
  const wrong = [...incorrect].map(([id, files]) => {
    console.log(`${spec.id}: running incorrect implementation ${id}…`)
    const all = overlay(reference, files)
    const expected = spec.incorrect.find((x) => x.id === id)?.rejectedBy ?? []
    // An infrastructure lab builds images and clusters, so a variant runs only the lab modules of the tests named
    // to reject it; those tests must fail, and the module's other tests may pass or fail.
    const result = runFiles(spec, all, id, spec.language === 'infrastructure' ? expected : [])
    const failed = new Set(result.tests.filter((t) => t.outcome === 'failed').map((t) => t.name))
    const rejected = result.compiled && expected.every((t) => failed.has(t))
    return { id, ...record(files, result, ['compiled', 'tested', 'incorrect-rejected']), rejected: rejected }
  })
  return {
    format: 'sba-project-verification',
    project: spec.id,
    specRev: spec.rev,
    ranAt: new Date().toISOString(),
    environment: environment(spec),
    runner: spec.runner,
    starter: record(starter, start, ['compiled', 'tested']),
    reference: record(reference, ref, ['compiled', 'tested', 'acceptance-executed']),
    incorrect: wrong,
  }
}

// --- checking ----------------------------------------------------------------------------

function check(
  spec: Spec,
  starter: ArtifactFile[],
  reference: ArtifactFile[],
  incorrect: Map<string, ArtifactFile[]>,
  rec: VerificationRecord | undefined,
): string[] {
  const problems: string[] = []
  const named = [...new Set(spec.acceptance.flatMap((a) => a.tests))]
  const inStarter = declaredTests(starter, spec.runner)
  const inReference = declaredTests(reference, spec.runner)
  for (const t of named) {
    if (!inReference.has(t)) problems.push(`test ${t} (named by an acceptance criterion) is not in the reference`)
    if (!inStarter.has(t))
      problems.push(`test ${t} (named by an acceptance criterion) is not in the starter, so the learner cannot run it`)
  }
  for (const x of spec.incorrect)
    if (!incorrect.has(x.id)) problems.push(`incorrect implementation ${x.id} has no directory under incorrect/`)
  for (const id of incorrect.keys())
    if (!spec.incorrect.some((x) => x.id === id)) problems.push(`incorrect/${id} is not listed in the specification`)
  for (const [id, files] of incorrect)
    if (!files.some((f) => f.path === 'MISTAKE.md'))
      problems.push(`incorrect/${id} has no MISTAKE.md describing the mistake`)

  if (!rec) return [...problems, 'no verification record: run `npm run content:projects -- --run`']
  const stale = (what: string) =>
    problems.push(`${what} changed after the last verification run: run \`npm run content:projects -- --run\` again`)
  if (rec.specRev !== spec.rev) stale('the specification revision')
  if (rec.reference.fingerprint !== fingerprint(reference)) stale('the reference')
  if (rec.starter.fingerprint !== fingerprint(starter)) stale('the starter')
  if (!rec.reference.compiled) problems.push('the reference did not build in the last run')
  const outcome = new Map(rec.reference.tests.map((t) => [t.name, t.outcome]))
  for (const t of named)
    if (outcome.get(t) !== 'passed')
      problems.push(`test ${t} did not pass on the reference in the last run (${outcome.get(t) ?? 'not run'})`)
  const failing = rec.reference.tests.filter((t) => t.outcome === 'failed')
  if (failing.length)
    problems.push(`${failing.length} test(s) failed on the reference: ${failing.map((t) => t.name).join(', ')}`)
  if (!rec.starter.compiled) problems.push('the starter did not build in the last run')
  else if (!rec.starter.tests.some((t) => t.outcome === 'failed'))
    problems.push('every test passed on the starter: the tests do not check the unimplemented parts')
  for (const x of spec.incorrect) {
    const r = rec.incorrect.find((y) => y.id === x.id)
    const files = incorrect.get(x.id)
    if (!r) problems.push(`incorrect implementation ${x.id} was not run`)
    else {
      if (files && r.fingerprint !== fingerprint(files)) stale(`incorrect/${x.id}`)
      if (!r.rejected) problems.push(`incorrect implementation ${x.id} was not rejected by ${x.rejectedBy.join(', ')}`)
    }
  }
  return problems
}

// --- main --------------------------------------------------------------------------------

const allSpecs = await loadSpecs()
if (only) {
  const unknown = only.filter((id) => !allSpecs.some((s) => s.id === id))
  if (unknown.length || only.length === 0) {
    console.error(`--only: ${unknown.length ? `no project ${unknown.join(', ')}` : 'no project id given'}`)
    process.exit(1)
  }
}
const specs = allSpecs.filter((s) => !only || only.includes(s.id))
let failures = 0
let total = 0
for (const spec of specs) {
  const dir = join(root, 'projects', spec.id)
  const starter = readTemplate(join(dir, 'starter'))
  const reference = readTemplate(join(dir, 'reference'))
  const incorrect = new Map<string, ArtifactFile[]>()
  const fileProblems = [
    ...starter.problems.map((p) => `starter/${p}`),
    ...reference.problems.map((p) => `reference/${p}`),
  ]
  const incorrectDir = join(dir, 'incorrect')
  if (existsSync(incorrectDir))
    for (const id of readdirSync(incorrectDir).sort()) {
      const t = readTemplate(join(incorrectDir, id))
      incorrect.set(id, t.files)
      fileProblems.push(...t.problems.map((p) => `incorrect/${id}/${p}`))
    }
  const infrastructure = spec.language === 'infrastructure'
  const runThis = run && !(skipInfrastructure && infrastructure) && !(onlyInfrastructure && !infrastructure)
  if (run && !runThis) console.log(`${spec.id}: not run here (${infrastructure ? 'infrastructure lab' : 'code project'})`)
  if (runThis && fileProblems.length === 0) {
    const rec = verify(spec, starter.files, reference.files, incorrect)
    writeFileSync(join(dir, 'verification.json'), `${JSON.stringify(rec, null, 2)}\n`)
  }
  const problems = [...fileProblems]
  for (const kind of ['starter', 'reference'] as const) {
    const a = assemble(root, spec, kind)
    problems.push(
      ...a.problems.filter((p) => !fileProblems.some((f) => f.endsWith(p))).map((p) => `${kind} archive: ${p}`),
    )
    total += a.archive.length
    console.log(
      `${spec.id} ${kind} ${spec[kind].version}: ${a.sourceFiles.length} files, ${(a.archive.length / 1024).toFixed(1)} KiB, verification ${a.manifest.verification.status}`,
    )
  }
  problems.push(...check(spec, starter.files, reference.files, incorrect, readVerification(root, spec.id)))
  for (const p of problems) console.error(`  ✗ ${spec.id}: ${p}`)
  failures += problems.length
}
if (total > LIMITS.allArchives) {
  console.error(`  ✗ all archives together are ${total} bytes, over the ${LIMITS.allArchives}-byte budget`)
  failures++
}
console.log(`${specs.length} project(s), ${(total / 1024).toFixed(1)} KiB of archives, ${failures} problem(s).`)
process.exit(failures ? 1 : 0)
