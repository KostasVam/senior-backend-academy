import { createHash } from 'node:crypto'
import { createReadStream, existsSync, readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { createServer, type Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import { LIMITS } from './build/archive.ts'
import { cloudOrigin, consentSecurityPolicy, contentSecurityPolicy } from './build/csp.ts'
import { checkMcpUrl } from './build/mcpUrl.ts'
import { assemble, type Artifact, type ProjectSpec } from './build/projects.ts'

/**
 * The Python runtime (Pyodide) loads its files by fixed name from one folder.
 * This serves them from node_modules in development and copies them to
 * "pyodide/" in the build, so the site never fetches them from a CDN.
 */
const PYODIDE_FILES: Record<string, string> = {
  'pyodide.asm.mjs': 'text/javascript',
  'pyodide.asm.wasm': 'application/wasm',
  'python_stdlib.zip': 'application/zip',
  'pyodide-lock.json': 'application/json',
}
function pyodideFiles(): Plugin {
  const dir = fileURLToPath(new URL('./node_modules/pyodide/', import.meta.url))
  return {
    name: 'pyodide-files',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const name = /\/pyodide\/([\w.-]+)$/.exec((req.url ?? '').split('?')[0] ?? '')?.[1]
        const type = name ? PYODIDE_FILES[name] : undefined
        if (!name || !type || !existsSync(dir + name)) return next()
        res.setHeader('Content-Type', type)
        createReadStream(dir + name).pipe(res)
      })
    },
    generateBundle() {
      // Emitted once, with the page bundle; worker bundles run this hook too.
      if (this.environment?.name !== 'client') return
      for (const name of Object.keys(PYODIDE_FILES)) this.emitFile({ type: 'asset', fileName: `pyodide/${name}`, source: readFileSync(dir + name) })
    },
  }
}

/**
 * Writes third-party-notices.txt: the license of every package whose code is in the build,
 * read from the package itself, plus the engines' components that npm does not describe.
 * Worker bundles are built first and contribute their modules; the page bundle emits the file.
 */
const bundledPackages = new Set<string>()
const packageRoot = (id: string): string | undefined => /^(.*[\\/]node_modules[\\/](?:@[^\\/]+[\\/])?[^\\/]+)[\\/]/.exec(id.replace(/^\0/, ''))?.[1]

/** Records the npm packages whose modules or files (fonts, WebAssembly) end up in a bundle. */
function collectPackages(): Plugin {
  return {
    name: 'collect-packages',
    apply: 'build',
    generateBundle(_options, bundle) {
      const sources = [...this.getModuleIds()]
      for (const output of Object.values(bundle)) {
        if (output.type === 'asset') sources.push(...(output.originalFileNames ?? []).map((f) => resolve(f)))
      }
      for (const source of sources) {
        const root = packageRoot(source)
        if (root) bundledPackages.add(resolve(root))
      }
    },
  }
}

function thirdPartyNotices(): Plugin {
  const LICENSE_FILE = /^(licen[cs]e|copying|notice)(\.(md|txt))?$/i
  const engineParts = [
    { name: 'Pyodide', license: 'MPL-2.0', source: 'https://github.com/pyodide/pyodide', file: 'MPL-2.0.txt', note: 'Served from /pyodide/ unmodified. Source code is available at the address above.' },
    { name: 'CPython and its standard library (inside Pyodide)', license: 'PSF-2.0 and others', source: 'https://github.com/python/cpython', file: 'Python-PSF.txt', note: '' },
    { name: 'PostgreSQL (inside PGlite)', license: 'PostgreSQL', source: 'https://github.com/postgres/postgres', file: 'PostgreSQL.txt', note: '' },
  ]
  return {
    name: 'third-party-notices',
    apply: 'build',
    generateBundle() {
      if (this.environment?.name !== 'client') return
      const sections: string[] = []
      const seen = new Set<string>()
      for (const root of [...bundledPackages].sort()) {
        const pkg = JSON.parse(readFileSync(`${root}/package.json`, 'utf8')) as { name: string; version: string; license?: string; repository?: string | { url?: string } }
        const key = `${pkg.name}@${pkg.version}`
        if (seen.has(key)) continue
        seen.add(key)
        const repo = typeof pkg.repository === 'string' ? pkg.repository : (pkg.repository?.url ?? '')
        const files = readdirSync(root).filter((f) => LICENSE_FILE.test(f))
        const text = files.map((f) => readFileSync(`${root}/${f}`, 'utf8').trim()).join('\n\n')
        sections.push(`${key} (${pkg.license ?? 'license not declared'})${repo ? `\nSource: ${repo.replace(/^git\+/, '')}` : ''}\n\n${text || 'No license file is included in the package; see its declared license above.'}`)
      }
      for (const part of engineParts) {
        const text = readFileSync(fileURLToPath(new URL(`./build/licenses/${part.file}`, import.meta.url)), 'utf8').trim()
        sections.push(`${part.name} (${part.license})\nSource: ${part.source}${part.note ? `\n${part.note}` : ''}\n\n${text}`)
      }
      const header = [
        'Third-party software in this site',
        '',
        'This file is generated at build time from the packages whose code is in the build,',
        'plus components of the code engines that are not separate npm packages.',
        'Each license below applies to its own component only; the project licenses in',
        'LICENSE and LICENSE-CONTENT.md do not change them.',
      ].join('\n')
      const rule = `\n\n${'='.repeat(78)}\n\n`
      this.emitFile({ type: 'asset', fileName: 'third-party-notices.txt', source: header + rule + sections.join(rule) + '\n' })
    },
  }
}

/** Files of the two code engines (and source maps): not precached; the worker stores engine files when first used. */
export const ENGINE_FILE = /^pyodide\/|\.(wasm|data|tar\.gz|map)$|\.worker-/
/** Downloadable project archives and their manifests: never precached, never cached by the worker. */
export const PROJECT_ARTIFACT = /^projects\//
/** The curriculum catalogue for an external AI coach (P8.0.3): never precached, never imported by the app. */
export const COACH_FILE = /^coach\//

/**
 * Writes sw.js with the list of files to keep for offline use: everything the build
 * emits except the two code engines, which are stored when first used.
 */
function serviceWorker(): Plugin {
  const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8')
  const version = (pkg: string) => (JSON.parse(read(`./node_modules/${pkg}/package.json`)) as { version: string }).version
  return {
    name: 'service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      if (this.environment?.name !== 'client') return
      const engine = ENGINE_FILE
      // Project archives are downloaded on request and never stored for offline use (P6.2).
      // The HTML documents are emitted after this hook runs, so they are listed by name.
      const documents = ['index.html', 'runner.html']
      const emitted = Object.keys(bundle).filter((file) => !engine.test(file) && !documents.includes(file) && !PROJECT_ARTIFACT.test(file) && !COACH_FILE.test(file))
      const copied = readdirSync(fileURLToPath(new URL('./public/', import.meta.url)))
      const files = [...documents, ...copied, ...emitted].sort()
      const digest = createHash('sha256').update(files.join('|')).update(read('./build/service-worker.js')).digest('hex').slice(0, 12)
      const source = read('./build/service-worker.js')
        .replace('__VERSION__', digest)
        .replace('__ENGINES__', `${version('@electric-sql/pglite')}-${version('pyodide')}`)
        .replace('__FILES__', JSON.stringify(files))
        .replace('__ENGINE_PATTERN__', JSON.stringify(ENGINE_FILE.source))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}

/**
 * Part 8.1 (P8.1.3): `VITE_MCP_URL`, the connector endpoint the Coach page shows, must be a plain
 * https URL or unset; the build fails otherwise. The page never requests it, so it is not added to
 * any Content Security Policy.
 */
function mcpUrlCheck(): Plugin {
  return {
    name: 'mcp-url-check',
    configResolved(config) {
      checkMcpUrl(config.env.VITE_MCP_URL as string | undefined)
    },
  }
}

function contentSecurityPolicyPlugin(): Plugin {
  let appPolicy = contentSecurityPolicy()
  let consentPolicy = consentSecurityPolicy()
  return {
    name: 'content-security-policy',
    // Development needs inline scripts for hot reloading, so the policy is for builds only.
    apply: 'build',
    configResolved(config) {
      const origin = cloudOrigin(config.env.VITE_SUPABASE_URL as string | undefined)
      appPolicy = contentSecurityPolicy(origin ? [origin] : [])
      consentPolicy = consentSecurityPolicy(origin ? [origin] : [])
    },
    transformIndexHtml: {
      order: 'post',
      handler: (html, ctx) => {
        // The runner's policy never allows the sync origin; the consent page has its own (P8.1.1).
        const policy = ctx.path.endsWith('runner.html')
          ? contentSecurityPolicy()
          : ctx.path.endsWith('oauth/consent/index.html')
            ? consentPolicy
            : appPolicy
        return html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />
    <meta http-equiv="Content-Security-Policy" content="${policy}" />`)
      },
    },
  }
}

/**
 * `virtual:content-meta`: the start-up metadata of the large content kinds (src/content/meta.ts),
 * generated from the content repository itself, so there is no second catalogue to keep in step.
 * The content is evaluated by a separate Vite server, exactly as the content tools do. In
 * development the module is regenerated when a content file changes.
 */
type CoachModule = { coachFiles(content: unknown, appVersion: string): { files: { fileName: string; source: string }[] } }
async function loadBuildContent(): Promise<{ raw: { projects: ProjectSpec[] }; meta: unknown; bodies: unknown; coach: CoachModule }> {
  const server = await createServer({
    configFile: false,
    root: fileURLToPath(new URL('.', import.meta.url)),
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: 'custom',
    logLevel: 'error',
    optimizeDeps: { noDiscovery: true, include: [] },
  })
  try {
    await server.ssrLoadModule('/src/zodConfig.ts')
    const repository = (await server.ssrLoadModule('/src/content/repository.ts')) as { loadRawContent(): Promise<{ projects: ProjectSpec[] }> }
    const metaModule = (await server.ssrLoadModule('/src/content/meta.ts')) as { projectMeta(raw: unknown): unknown; bodyFiles(raw: unknown): unknown }
    const coach = (await server.ssrLoadModule('/src/domain/coach/catalogue/emit.ts')) as CoachModule
    const raw = await repository.loadRawContent()
    return { raw, meta: metaModule.projectMeta(raw), bodies: metaModule.bodyFiles(raw), coach }
  } finally {
    await server.close()
  }
}

let buildContent: ReturnType<typeof loadBuildContent> | undefined
/** The content as the build sees it, shared by the plugins of one build; reloaded after a content change. */
function sharedContent(): ReturnType<typeof loadBuildContent> {
  buildContent ??= loadBuildContent()
  buildContent.catch(() => {
    buildContent = undefined
  })
  return buildContent
}

function contentMeta(ID = 'virtual:content-meta', pick: (c: Awaited<ReturnType<typeof loadBuildContent>>) => unknown = (c) => c.meta): Plugin {
  const RESOLVED = `\0${ID}`
  let pending: Promise<string> | undefined
  async function generate(): Promise<string> {
    const meta = pick(await sharedContent())
    // JSON.parse of a string literal is parsed faster than the same data as an object literal.
    return `export default JSON.parse(${JSON.stringify(JSON.stringify(meta))})\n`
  }
  return {
    name: ID.replace('virtual:', ''),
    resolveId: (id) => (id === ID ? RESOLVED : undefined),
    load(id) {
      if (id !== RESOLVED) return undefined
      pending ??= generate()
      pending.catch(() => {
        pending = undefined
      })
      return pending
    },
    configureServer(server) {
      server.watcher.on('change', (file) => {
        if (!/[\\/]src[\\/](content|domain)[\\/]/.test(file)) return
        pending = undefined
        buildContent = undefined
        const module = server.moduleGraph.getModuleById(RESOLVED)
        if (module) server.moduleGraph.invalidateModule(module)
      })
    },
  }
}

/**
 * Engineering project artifacts (Part 6, build/projects.ts). `virtual:project-artifacts` gives
 * the app each archive's manifest (files, checksums, licences, verification status); the build
 * emits the archives and manifests under projects/, outside the service worker's precache, and
 * fails on any problem with their files or on the size budget. In development the archives are
 * assembled on request.
 */
function projectArtifacts(): Plugin {
  const ID = 'virtual:project-artifacts'
  const RESOLVED = `\0${ID}`
  const root = fileURLToPath(new URL('.', import.meta.url))
  async function artifacts(): Promise<Artifact[]> {
    const { raw } = await sharedContent()
    return raw.projects.flatMap((spec) => [assemble(root, spec, 'starter'), assemble(root, spec, 'reference')])
  }
  return {
    name: 'project-artifacts',
    resolveId: (id) => (id === ID ? RESOLVED : undefined),
    async load(id) {
      if (id !== RESOLVED) return undefined
      const manifests: Record<string, Record<string, unknown>> = {}
      for (const a of await artifacts()) (manifests[a.manifest.project] ??= {})[a.kind] = { ...a.manifest, path: a.path }
      return `export default JSON.parse(${JSON.stringify(JSON.stringify(manifests))})\n`
    },
    async generateBundle() {
      if (this.environment?.name !== 'client') return
      const all = await artifacts()
      const problems = all.flatMap((a) => a.problems.map((p) => `${a.path}: ${p}`))
      const total = all.reduce((n, a) => n + a.archive.length, 0)
      if (total > LIMITS.allArchives) problems.push(`project archives total ${total} bytes, over the ${LIMITS.allArchives}-byte budget`)
      if (problems.length) this.error(`Project artifacts have problems:\n${problems.join('\n')}`)
      for (const a of all) {
        this.emitFile({ type: 'asset', fileName: a.path, source: a.archive })
        this.emitFile({ type: 'asset', fileName: a.manifestPath, source: `${JSON.stringify(a.manifest, null, 2)}\n` })
      }
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split('?')[0]?.replace(/^\//, '')
        if (!path?.startsWith('projects/')) return next()
        artifacts().then(
          (all) => {
            const a = all.find((x) => x.path === path)
            if (!a) return next()
            res.setHeader('Content-Type', 'application/zip')
            res.end(a.archive)
          },
          (error: unknown) => next(error),
        )
      })
    },
  }
}

/**
 * The curriculum catalogue for an external AI coach (Part 8.0, P8.0.3; docs/CURRICULUM_CATALOGUE.md):
 * coach/catalogue.json, coach/version.json and one section file per resource, generated from the
 * content at build time. Emitted under coach/, which the service worker never precaches
 * (COACH_FILE); nothing in the app imports it.
 */
function coachCatalogue(): Plugin {
  const pkg = JSON.parse(readFileSync(fileURLToPath(new URL('./package.json', import.meta.url)), 'utf8')) as { version: string }
  return {
    name: 'coach-catalogue',
    apply: 'build',
    async generateBundle() {
      if (this.environment?.name !== 'client') return
      const { raw, coach } = await sharedContent()
      for (const f of coach.coachFiles(raw, pkg.version).files) this.emitFile({ type: 'asset', fileName: f.fileName, source: f.source })
    },
  }
}

// A relative base keeps the hash-routed build working under any GitHub Pages
// project path (https://<user>.github.io/<repo>/) without hard-coding the repo name.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), contentMeta(), contentMeta('virtual:content-bodies', (c) => c.bodies), projectArtifacts(), coachCatalogue(), pyodideFiles(), collectPackages(), thirdPartyNotices(), serviceWorker(), mcpUrlCheck(), contentSecurityPolicyPlugin()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  // Both engines locate their WebAssembly files relative to their own module, which pre-bundling would break.
  optimizeDeps: { exclude: ['@electric-sql/pglite', 'pyodide'] },
  worker: { format: 'es', plugins: () => [collectPackages()] },
  build: {
    target: 'es2023',
    // The app, the Code Lab runner document (Part 6.1) and the OAuth consent page (Part 8.1, P8.1.1).
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        runner: fileURLToPath(new URL('./runner.html', import.meta.url)),
        consent: fileURLToPath(new URL('./oauth/consent/index.html', import.meta.url)),
      },
    },
    chunkSizeWarningLimit: 900,
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    // tests/node: tests of the build's Node modules (build/), type-checked with Node types.
    include: ['tests/unit/**/*.test.{ts,tsx}', 'tests/integration/**/*.test.{ts,tsx}', 'tests/node/**/*.test.ts'],
    css: false,
    // Integration tests load lazy route chunks and the whole question bank.
    testTimeout: 30_000,
  },
})
