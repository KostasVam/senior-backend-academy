/**
 * Assembles a project's downloadable artifacts (starter and reference) from projects/<id>/ and
 * describes each with a manifest. The verification record (projects/<id>/verification.json) is
 * written only by `npm run content:projects -- --run` from an actual run; a manifest repeats it
 * only while its fingerprints still match the files, and otherwise says the files are not
 * verified.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { archiveProblems, fingerprint, readTemplate, sha256, zip, type ArtifactFile } from './archive.ts'

export type ArtifactKind = 'starter' | 'reference'

/** The fields of a project specification that the artifacts need. */
export interface ProjectSpec {
  id: string
  rev: number
  title: string
  starter: { version: string }
  reference: { version: string }
  toolchain: { tool: string; version: string }[]
  environments: { tested: string[]; expected: string[] }
  runner: 'maven' | 'pytest'
  incorrect: { id: string; mistake: string; rejectedBy: string[] }[]
}

export interface TestResult {
  /** `Class.method`, as acceptance criteria name tests. */
  name: string
  outcome: 'passed' | 'failed' | 'skipped'
  /** Wall-clock seconds, when the runner reports at least one. */
  seconds?: number
}

export interface RunRecord {
  fingerprint: string
  /** What was executed: `compiled`, `tested`, `acceptance-executed`, `incorrect-rejected`. */
  checks: string[]
  compiled: boolean
  tests: TestResult[]
}

export interface VerificationRecord {
  format: 'sba-project-verification'
  project: string
  specRev: number
  /** When and where the run happened, as reported by the tools themselves. */
  ranAt: string
  environment: Record<string, string>
  runner: 'maven' | 'pytest'
  starter: RunRecord
  reference: RunRecord
  incorrect: (RunRecord & { id: string; rejected: boolean })[]
}

export interface Manifest {
  format: 'sba-project-artifact'
  project: string
  title: string
  specRev: number
  kind: ArtifactKind
  templateVersion: string
  toolchain: { tool: string; version: string }[]
  environments: { tested: string[]; expected: string[] }
  licenses: { code: 'MIT'; educational: 'CC BY-NC-SA 4.0'; educationalFiles: string[] }
  files: { path: string; size: number; sha256: string }[]
  fingerprint: string
  archive: { file: string; size: number; sha256: string }
  verification:
    | {
        status: 'executed'
        ranAt: string
        environment: Record<string, string>
        checks: string[]
        tests: { passed: number; failed: number; skipped: number }
      }
    | { status: 'not-run' | 'stale'; note: string }
}

export interface Artifact {
  kind: ArtifactKind
  /** Path under the site root: projects/<id>/<id>-<kind>-<version>.zip */
  path: string
  manifestPath: string
  archive: Buffer
  manifest: Manifest
  /** The template's own files, without the licence files added to the archive. */
  sourceFiles: ArtifactFile[]
  problems: string[]
}

const isEducational = (path: string) => path.endsWith('.md') && path !== 'NOTICE.md'

function notice(spec: ProjectSpec, kind: ArtifactKind, educational: string[]): string {
  return [
    `# ${spec.title}: ${kind}`,
    '',
    'From Senior Backend Academy (https://github.com/KostasVam/senior-backend-academy).',
    '',
    '## Licences',
    '',
    '- Code, build configuration and tests: MIT (see `LICENSE`).',
    '- Educational text: Creative Commons Attribution-NonCommercial-ShareAlike 4.0',
    '  International (https://creativecommons.org/licenses/by-nc-sa/4.0/). In this archive that',
    `  is: ${educational.length ? educational.map((f) => `\`${f}\``).join(', ') : 'no file'}.`,
    '',
    'Dependencies are not included. The build tool downloads them, at the pinned versions in',
    'the build file, from their public repositories under their own licences.',
    '',
  ].join('\n')
}

export function readVerification(root: string, id: string): VerificationRecord | undefined {
  const path = join(root, 'projects', id, 'verification.json')
  return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as VerificationRecord) : undefined
}

export function assemble(root: string, spec: ProjectSpec, kind: ArtifactKind): Artifact {
  const { files, problems } = readTemplate(join(root, 'projects', spec.id, kind))
  const version = spec[kind].version
  const educational = files.map((f) => f.path).filter(isEducational)
  const license = readFileSync(join(root, 'LICENSE'))
  const added: ArtifactFile[] = []
  if (!files.some((f) => f.path === 'LICENSE')) added.push({ path: 'LICENSE', content: license })
  if (files.some((f) => f.path === 'NOTICE.md')) problems.push('NOTICE.md: is generated; remove it from the template')
  added.push({ path: 'NOTICE.md', content: Buffer.from(notice(spec, kind, educational), 'utf8') })
  const all = [...files, ...added]
  const archive = zip(all)
  problems.push(...archiveProblems(archive))
  const base = `projects/${spec.id}/${spec.id}-${kind}-${version}`
  const print = fingerprint(files)
  const record = readVerification(root, spec.id)
  const run = record?.[kind]
  const verification: Manifest['verification'] = !run
    ? { status: 'not-run', note: 'No verification run has been recorded for these files.' }
    : run.fingerprint !== print || record.specRev !== spec.rev
      ? { status: 'stale', note: 'The files or the specification changed after the last verification run.' }
      : {
          status: 'executed',
          ranAt: record.ranAt,
          environment: record.environment,
          checks: run.checks,
          tests: {
            passed: run.tests.filter((t) => t.outcome === 'passed').length,
            failed: run.tests.filter((t) => t.outcome === 'failed').length,
            skipped: run.tests.filter((t) => t.outcome === 'skipped').length,
          },
        }
  const manifest: Manifest = {
    format: 'sba-project-artifact',
    project: spec.id,
    title: spec.title,
    specRev: spec.rev,
    kind,
    templateVersion: version,
    toolchain: spec.toolchain,
    environments: { tested: spec.environments.tested, expected: spec.environments.expected },
    licenses: { code: 'MIT', educational: 'CC BY-NC-SA 4.0', educationalFiles: educational },
    files: all.map((f) => ({ path: f.path, size: f.content.length, sha256: sha256(f.content) })),
    fingerprint: print,
    archive: { file: `${base}.zip`.split('/').pop()!, size: archive.length, sha256: sha256(archive) },
    verification,
  }
  return {
    kind,
    path: `${base}.zip`,
    manifestPath: `${base}.manifest.json`,
    archive,
    manifest,
    sourceFiles: files,
    problems,
  }
}
