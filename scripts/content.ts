/**
 * Content command-line tool.
 *
 *   npm run content:validate                 validate everything
 *   npm run content:validate -- --only kafka  validate only files whose path contains "kafka"
 *   npm run content:report                   validate, then write docs/COVERAGE.md
 *
 * Content files are loaded through Vite so that path aliases and
 * import.meta.glob behave exactly as they do in the application.
 */
import { writeFile } from 'node:fs/promises'
import { createServer } from 'vite'

const args = process.argv.slice(2)
const command = args[0] ?? 'validate'
const onlyIndex = args.indexOf('--only')
const only = onlyIndex >= 0 ? args[onlyIndex + 1] : undefined

interface Finding {
  level: 'error' | 'warning'
  where: string
  message: string
}
interface Raw {
  questions: unknown[]
  designs: unknown[]
  incidents: unknown[]
  concepts: unknown[]
  tracks: unknown[]
  exercises: unknown[]
  primers: unknown[]
  sources: Record<string, string>
}
interface Report {
  totals: { items: number; target: number }
}
interface Repository {
  loadRawContent(only?: string): Promise<Raw>
}
interface Tools {
  validateContent(raw: Raw, options: { partial: boolean }): { findings: Finding[]; errors: number; warnings: number }
  buildReport(raw: Raw): Report
  renderCoverageMarkdown(report: Report, generatedOn: string): string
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

let exitCode = 0
try {
  const repository = (await server.ssrLoadModule('/src/content/repository.ts')) as Repository
  const tools = (await server.ssrLoadModule('/src/content-tools/validate.ts')) as Tools

  const raw = await repository.loadRawContent(only)
  const result = tools.validateContent(raw, { partial: Boolean(only) })

  const byWhere = new Map<string, Finding[]>()
  for (const f of result.findings) byWhere.set(f.where, [...(byWhere.get(f.where) ?? []), f])
  for (const [where, findings] of byWhere) {
    const source = raw.sources[where]
    console.log(`\n${where}${source ? `  (${source.replace('./', 'src/content/')})` : ''}`)
    for (const f of findings) console.log(`  ${f.level === 'error' ? 'ERROR  ' : 'warning'} ${f.message}`)
  }

  const scope = only ? ` matching "${only}"` : ''
  console.log(
    `\nLoaded${scope}: ${raw.questions.length} questions, ${raw.designs.length} designs, ${raw.incidents.length} incidents, ${raw.concepts.length} concept cards, ${raw.tracks.length} tracks, ${raw.exercises.length} code exercises, ${raw.primers.length} primers.`,
  )
  console.log(`${result.errors} error(s), ${result.warnings} warning(s).`)
  if (result.errors) exitCode = 1

  if (command === 'report' && !only) {
    const report = tools.buildReport(raw)
    const today = new Date().toISOString().slice(0, 10)
    await writeFile('docs/COVERAGE.md', tools.renderCoverageMarkdown(report, today), 'utf8')
    console.log(`Wrote docs/COVERAGE.md (${report.totals.items} items of ${report.totals.target} targeted).`)
  }
} catch (error) {
  console.error(error)
  exitCode = 1
} finally {
  await server.close()
}
process.exit(exitCode)
