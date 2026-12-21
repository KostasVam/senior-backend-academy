/**
 * Part 9B (P9B.2): runs one benchmark suite in this process and prints its result as JSON on
 * the last line of stdout. Started by bench/run.ts, one child process per profile, so that a
 * profile's memory is returned to the system when it ends. The suite is loaded through Vite
 * SSR, as scripts/content.ts does, so that `@/` imports and import.meta.glob work as in the app.
 *
 *   node bench/worker.ts --suite engine --profile medium --distribution consistent [--quick]
 */
import { createServer } from 'vite'

const arg = (name: string, fallback?: string) => {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 ? process.argv[i + 1] : fallback
}
const suite = arg('suite', 'engine')!
const profile = arg('profile', 'medium')!
const distribution = arg('distribution', 'consistent')!
const attempts = arg('attempts')
const quick = process.argv.includes('--quick')

const server = await createServer({
  configFile: false,
  root: process.cwd(),
  logLevel: 'error',
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, ws: false },
  optimizeDeps: { noDiscovery: true, include: [] },
  resolve: { alias: { '@': `${process.cwd().replace(/\\/g, '/')}/src` } },
})
let code = 0
try {
  const mod = (await server.ssrLoadModule(`/bench/suites/${suite}.ts`)) as { run(a: object): Promise<unknown> }
  const result = await mod.run({ profile, distribution, quick, ...(attempts ? { attempts: Number(attempts) } : {}) })
  process.stdout.write(`\n${JSON.stringify(result)}\n`)
} catch (e) {
  console.error(e)
  code = 1
} finally {
  await server.close()
}
process.exit(code)
