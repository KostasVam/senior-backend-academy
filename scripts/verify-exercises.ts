/**
 * Verifies every Code Lab exercise by really running it:
 *
 *   - SQL: the setup loads, the reference solution returns rows, and the starter does not already pass.
 *   - Python: the reference solution passes every case, and the starter does not.
 *
 * It uses the same engines the browser uses (PGlite and Pyodide) and the same grading code.
 *
 *   npm run content:exercises
 *   npm run content:exercises -- --only upsert
 */
import { createServer } from 'vite'

const onlyIndex = process.argv.indexOf('--only')
const only = onlyIndex >= 0 ? process.argv[onlyIndex + 1] : undefined

interface Base {
  id: string
  starter: string
  solution: string
}
interface Sql extends Base {
  kind: 'sql'
  setup: string
  ordered: boolean
  check?: string
}
interface Python extends Base {
  kind: 'python'
  testSetup?: string
  cases: { call: string; expect: string; example?: boolean }[]
}
interface Table {
  columns: string[]
  rows: (string | null)[][]
}
interface SqlRun {
  runSql(engine: unknown, setup: string, sql: string, check?: string): Promise<{ table: Table | null; error?: { message: string } }>
  submitSql(engine: unknown, exercise: Sql, sql: string): Promise<{ verdict: { ok: boolean; message: string }; error?: { message: string } }>
}
interface Grade {
  PYTHON_HARNESS: string
  pythonScore(run: PythonRun): { correct: boolean; passed: number; total: number }
}
interface PythonRun {
  error?: string
  stdout: string
  cases: { call: string; ok: boolean; got: string; expected: string }[]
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

let failures = 0
const fail = (id: string, message: string) => {
  failures += 1
  console.log(`  FAIL  ${id}: ${message}`)
}

try {
  const repository = (await server.ssrLoadModule('/src/content/repository.ts')) as { loadRawContent(): Promise<{ exercises: (Sql | Python)[] }> }
  const sqlRun = (await server.ssrLoadModule('/src/domain/exercise/sqlRun.ts')) as SqlRun
  const grade = (await server.ssrLoadModule('/src/domain/exercise/grade.ts')) as Grade
  const all = (await repository.loadRawContent()).exercises.filter((e) => !only || e.id.includes(only))
  const sql = all.filter((e): e is Sql => e.kind === 'sql')
  const python = all.filter((e): e is Python => e.kind === 'python')

  if (sql.length) {
    const { PGlite } = await import('@electric-sql/pglite')
    const db = new PGlite()
    await db.waitReady
    for (const e of sql) {
      try {
        const reference = await sqlRun.runSql(db, e.setup, e.solution, e.check)
        if (reference.error) fail(e.id, `solution fails: ${reference.error.message}`)
        else if (!reference.table?.rows.length) fail(e.id, 'solution returns no rows, so an empty result would pass')
        else {
          const own = await sqlRun.submitSql(db, e, e.solution)
          if (!own.verdict.ok) fail(e.id, `solution does not pass its own grading: ${own.verdict.message}`)
          const start = await sqlRun.submitSql(db, e, e.starter)
          if (start.verdict.ok) fail(e.id, 'the starter already passes')
          else console.log(`  ok    ${e.id}  (${reference.table.rows.length} rows; starter: ${start.error ? 'error' : start.verdict.message})`)
        }
      } catch (error) {
        fail(e.id, String(error))
      }
    }
    await db.close()
  }

  if (python.length) {
    const { loadPyodide } = await import('pyodide')
    const py = await loadPyodide()
    py.runPython(grade.PYTHON_HARNESS)
    const run = (e: Python, source: string): PythonRun => {
      const fn = py.globals.get('__run') as (source: string, setup: string, cases: string) => string
      return JSON.parse(fn(source, e.testSetup ?? '', JSON.stringify(e.cases))) as PythonRun
    }
    for (const e of python) {
      try {
        const reference = run(e, e.solution)
        const score = grade.pythonScore(reference)
        if (reference.error) fail(e.id, `solution fails to load:\n${reference.error}`)
        else if (!score.correct) {
          const bad = reference.cases.filter((c) => !c.ok).map((c) => `${c.call} -> ${c.got}, expected ${c.expected}`)
          fail(e.id, `solution fails ${bad.length} case(s):\n    ${bad.join('\n    ')}`)
        } else {
          const start = run(e, e.starter)
          if (grade.pythonScore(start).correct) fail(e.id, 'the starter already passes')
          else console.log(`  ok    ${e.id}  (${score.total} cases)`)
        }
      } catch (error) {
        fail(e.id, String(error))
      }
    }
  }
  console.log(`\n${sql.length} SQL and ${python.length} Python exercises checked, ${failures} failure(s).`)
} catch (error) {
  console.error(error)
  failures += 1
} finally {
  await server.close()
}
process.exit(failures ? 1 : 0)
