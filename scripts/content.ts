/**
 * Content command-line tool.
 *
 *   npm run content:validate                 validate everything
 *   npm run content:validate -- --only kafka  validate only files whose path contains "kafka"
 *   npm run content:report                   validate, then write docs/COVERAGE.md, docs/FOUNDATIONS.md and the README stats
 *   npm run content:report -- --check        fail if any of them is out of date (used by CI)
 *   npm run content:fingerprint -- <id>...   print the fingerprint to record in each item's review
 *
 * Content files are loaded through Vite so that path aliases and
 * import.meta.glob behave exactly as they do in the application.
 */
import { readFile, writeFile } from 'node:fs/promises'
import { createServer } from 'vite'

const args = process.argv.slice(2)
const command = args[0] ?? 'validate'
const onlyIndex = args.indexOf('--only')
const only = onlyIndex >= 0 ? args[onlyIndex + 1] : undefined
const checkOnly = args.includes('--check')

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
  knowledge: unknown[]
  foundations: unknown[]
  lessons: unknown[]
  handbook: unknown[]
  glossary: unknown[]
  comparisons: unknown[]
  paths: unknown[]
  visualizers: unknown[]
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
  fingerprintOf(raw: Raw, id: string): string | undefined
  renderCoverageMarkdown(report: Report): string
  renderReadmeStats(raw: Raw): string
  withReadmeStats(readme: string, block: string): string
}
interface KnowledgeTools {
  renderFoundationsMarkdown(raw: Raw): string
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
  const knowledgeTools = (await server.ssrLoadModule('/src/content-tools/knowledge.ts')) as KnowledgeTools

  if (command === 'fingerprint') {
    const ids = args.slice(1)
    if (!ids.length) throw new Error('Usage: npm run content:fingerprint -- <item id> [more ids]')
    const raw = await repository.loadRawContent()
    for (const id of ids) {
      const value = tools.fingerprintOf(raw, id)
      if (!value) throw new Error(`No item has the id "${id}". Primers are named primer:<module>/<subtopic>, registry concepts concept:<id>.`)
      console.log(ids.length > 1 ? `${id} ${value}` : value)
    }
    await server.close()
    process.exit(0)
  }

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
    `\nLoaded${scope}: ${raw.questions.length} questions, ${raw.designs.length} designs, ${raw.incidents.length} incidents, ${raw.concepts.length} concept cards, ${raw.tracks.length} tracks, ${raw.exercises.length} code exercises, ${raw.primers.length} primers, ${raw.knowledge.length} registry concepts, ${raw.foundations.length} foundations topics, ${raw.lessons.length} lessons, ${raw.glossary.length} glossary terms, ${raw.comparisons.length} comparisons, ${raw.paths.length} knowledge paths, ${raw.visualizers.length} visualizers.`,
  )
  console.log(`${result.errors} error(s), ${result.warnings} warning(s).`)
  if (result.errors) exitCode = 1

  if (command === 'report' && !only) {
    const report = tools.buildReport(raw)
    const outputs: [string, string][] = [
      ['docs/COVERAGE.md', tools.renderCoverageMarkdown(report)],
      ['docs/FOUNDATIONS.md', knowledgeTools.renderFoundationsMarkdown(raw)],
      ['README.md', tools.withReadmeStats(await readFile('README.md', 'utf8'), tools.renderReadmeStats(raw))],
    ]
    for (const [path, wanted] of outputs) {
      const current = await readFile(path, 'utf8').catch(() => '')
      // Compare without line-ending differences, so a Windows checkout is not reported as stale.
      const same = current.replace(/\r\n/g, '\n') === wanted.replace(/\r\n/g, '\n')
      if (checkOnly) {
        if (!same) {
          console.log(`${path} is out of date. Run \`npm run content:report\` and commit the result.`)
          exitCode = 1
        } else console.log(`${path} is up to date.`)
      } else if (!same) {
        await writeFile(path, wanted, 'utf8')
        console.log(`Wrote ${path}.`)
      } else console.log(`${path} was already up to date.`)
    }
    console.log(`${report.totals.items} items of ${report.totals.target} targeted.`)
  }
} catch (error) {
  console.error(error)
  exitCode = 1
} finally {
  await server.close()
}
process.exit(exitCode)
