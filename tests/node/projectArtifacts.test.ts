// @vitest-environment node
/**
 * Part 6: the manifest shape the build writes (build/projects.ts) is the one the app reads
 * (src/domain/projects/artifacts.ts), and a template without a verification record is never
 * presented as executed. (That the shipped projects' records match their current files is
 * checked by `npm run content:projects`, which CI runs.)
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { assemble, type Manifest, type ProjectSpec } from '../../build/projects.ts'
import type { ArtifactManifest } from '../../src/domain/projects/artifacts.ts'

// Compile-time: each shape is assignable to the other, apart from the served path the plugin adds.
const toApp = (m: Manifest): ArtifactManifest => ({ ...m, path: 'x' })
const toBuild = ({ path: _path, ...m }: ArtifactManifest): Manifest => m

const spec: ProjectSpec = {
  id: 'toy',
  rev: 1,
  title: 'Toy',
  starter: { version: '1.0.0' },
  reference: { version: '1.0.0' },
  toolchain: [{ tool: 'JDK', version: '21' }],
  environments: { tested: ['nowhere'], expected: [] },
  runner: 'maven',
  incorrect: [],
}

let root: string | undefined
afterEach(() => {
  if (root) rmSync(root, { recursive: true, force: true })
  root = undefined
})

describe('project artifacts', () => {
  it('the build manifest and the app manifest agree, and an unrun template says so', () => {
    root = mkdtempSync(join(tmpdir(), 'sba-artifacts-'))
    const dir = join(root, 'projects', 'toy', 'starter')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'README.md'), '# Toy\n')
    writeFileSync(join(dir, 'pom.xml'), '<project/>\n')
    writeFileSync(join(root, 'LICENSE'), 'MIT License\n')
    const a = assemble(root, spec, 'starter')
    expect(a.problems).toEqual([])
    expect(toBuild(toApp(a.manifest))).toEqual(a.manifest)
    expect(a.manifest.verification.status).toBe('not-run')
    expect(a.path).toBe('projects/toy/toy-starter-1.0.0.zip')
    expect(a.manifest.files.map((f) => f.path)).toEqual(expect.arrayContaining(['LICENSE', 'NOTICE.md', 'README.md', 'pom.xml']))
  })
})
