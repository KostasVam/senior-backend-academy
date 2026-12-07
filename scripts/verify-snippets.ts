/**
 * Runs every code exhibit that declares `expectedOutput` and compares its
 * standard output with the declared value.
 *
 *   npm run content:snippets
 *   npm run content:snippets -- --only modules/python
 *   npm run content:snippets -- --no-skip     fail if any snippet was skipped (CI)
 *
 * Java snippets run with the single-file source launcher (`java File.java`),
 * Python snippets with `python`. Snippets that need Java 21 use the JDK at
 * JAVA21_HOME and are reported as skipped when it is not set. The same applies
 * to PYTHON312 and PYTHON313 (paths to interpreters).
 */
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'vite'

interface CodeExhibit {
  id: string
  kind: string
  language?: string
  code?: string
  expectedOutput?: string
  requires?: 'java21' | 'python3.12' | 'python3.13'
}
interface QuestionLike {
  id: string
  exhibits?: CodeExhibit[]
}
interface Repository {
  loadRawContent(only?: string): Promise<{ questions: QuestionLike[] }>
}

const args = process.argv.slice(2)
const onlyIndex = args.indexOf('--only')
const only = onlyIndex >= 0 ? args[onlyIndex + 1] : undefined

function normalise(text: string): string {
  return text.replace(/\r\n/g, '\n').replace(/[ \t]+$/gm, '').replace(/\n+$/, '')
}

function runtimeFor(exhibit: CodeExhibit): { command: string; fileName: string } | 'skip' | 'unsupported' {
  const exe = process.platform === 'win32' ? '.exe' : ''
  if (exhibit.language === 'java') {
    const className = /public\s+(?:final\s+)?(?:class|record|enum|interface)\s+(\w+)/.exec(exhibit.code ?? '')?.[1] ?? 'Main'
    if (exhibit.requires === 'java21') {
      const home = process.env.JAVA21_HOME
      if (!home) return 'skip'
      return { command: join(home, 'bin', `java${exe}`), fileName: `${className}.java` }
    }
    return { command: 'java', fileName: `${className}.java` }
  }
  if (exhibit.language === 'python') {
    if (exhibit.requires === 'python3.12') return process.env.PYTHON312 ? { command: process.env.PYTHON312, fileName: 'snippet.py' } : 'skip'
    if (exhibit.requires === 'python3.13') return process.env.PYTHON313 ? { command: process.env.PYTHON313, fileName: 'snippet.py' } : 'skip'
    return { command: process.env.PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3'), fileName: 'snippet.py' }
  }
  return 'unsupported'
}

const server = await createServer({
  configFile: false,
  root: process.cwd(),
  logLevel: 'error',
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, ws: false },
  optimizeDeps: { noDiscovery: true, include: [] },
  resolve: { alias: { '@': `${process.cwd().replace(/\\/g, '/')}/src` } },
})

let passed = 0
let failed = 0
let skipped = 0
try {
  const repository = (await server.ssrLoadModule('/src/content/repository.ts')) as Repository
  const raw = await repository.loadRawContent(only)
  for (const question of raw.questions) {
    for (const exhibit of question.exhibits ?? []) {
      if (exhibit.kind !== 'code' || exhibit.expectedOutput === undefined || !exhibit.code) continue
      const label = `${question.id} / ${exhibit.id}`
      const runtime = runtimeFor(exhibit)
      if (runtime === 'unsupported') {
        console.log(`FAIL  ${label}: expectedOutput is only supported for java and python`)
        failed++
        continue
      }
      if (runtime === 'skip') {
        console.log(`skip  ${label}: needs ${exhibit.requires}, runtime not configured`)
        skipped++
        continue
      }
      const dir = mkdtempSync(join(tmpdir(), 'sba-snippet-'))
      try {
        writeFileSync(join(dir, runtime.fileName), exhibit.code, 'utf8')
        const result = spawnSync(runtime.command, [runtime.fileName], {
          cwd: dir,
          encoding: 'utf8',
          timeout: 60_000,
          env: { ...process.env, PYTHONIOENCODING: 'utf-8', JAVA_TOOL_OPTIONS: '-Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8' },
        })
        const actual = normalise(result.stdout ?? '')
        const expected = normalise(exhibit.expectedOutput)
        if (result.error) {
          console.log(`FAIL  ${label}: ${result.error.message}`)
          failed++
        } else if (actual === expected) {
          passed++
        } else {
          console.log(`FAIL  ${label}`)
          console.log(`      expected: ${JSON.stringify(expected)}`)
          console.log(`      actual:   ${JSON.stringify(actual)}`)
          const stderr = (result.stderr ?? '').split('\n').filter((l) => !l.startsWith('Picked up JAVA_TOOL_OPTIONS')).join('\n').trim()
          if (stderr) console.log(`      stderr:   ${stderr.split('\n').slice(0, 6).join('\n                ')}`)
          failed++
        }
      } finally {
        rmSync(dir, { recursive: true, force: true })
      }
    }
  }
} catch (error) {
  console.error(error)
  failed++
} finally {
  await server.close()
}

console.log(`\nSnippets: ${passed} passed, ${failed} failed, ${skipped} skipped.`)
if (skipped && process.argv.includes('--no-skip')) console.log('Failing because --no-skip was given and some snippets were skipped.')
process.exit(failed || (skipped && process.argv.includes('--no-skip')) ? 1 : 0)
