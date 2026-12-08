/**
 * What the app knows about a project's downloadable archives: the manifest the build writes for
 * each (build/projects.ts), exposed through `virtual:project-artifacts`. The shape is repeated
 * here because application code cannot import the build's Node modules;
 * tests/unit/projectArtifacts.test.ts checks that the two agree.
 */
export interface ArtifactManifest {
  format: 'sba-project-artifact'
  project: string
  title: string
  specRev: number
  kind: 'starter' | 'reference'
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
  /** Where the archive is served, relative to the site root. */
  path: string
}

export type ProjectArtifacts = Record<string, { starter?: ArtifactManifest; reference?: ArtifactManifest }>
