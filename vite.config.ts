import { createHash } from 'node:crypto'
import { createReadStream, existsSync, readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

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
      const engine = /^pyodide\/|\.(wasm|data|tar\.gz|map)$|\.worker-/
      const emitted = Object.keys(bundle).filter((file) => !engine.test(file) && file !== 'index.html')
      const copied = readdirSync(fileURLToPath(new URL('./public/', import.meta.url)))
      const files = ['index.html', ...copied, ...emitted].sort()
      const digest = createHash('sha256').update(files.join('|')).update(read('./build/service-worker.js')).digest('hex').slice(0, 12)
      const source = read('./build/service-worker.js')
        .replace('__VERSION__', digest)
        .replace('__ENGINES__', `${version('@electric-sql/pglite')}-${version('pyodide')}`)
        .replace('__FILES__', JSON.stringify(files))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}

// A relative base keeps the hash-routed build working under any GitHub Pages
// project path (https://<user>.github.io/<repo>/) without hard-coding the repo name.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), pyodideFiles(), serviceWorker()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  // Both engines locate their WebAssembly files relative to their own module, which pre-bundling would break.
  optimizeDeps: { exclude: ['@electric-sql/pglite', 'pyodide'] },
  worker: { format: 'es' },
  build: {
    target: 'es2023',
    chunkSizeWarningLimit: 900,
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/unit/**/*.test.{ts,tsx}', 'tests/integration/**/*.test.{ts,tsx}'],
    css: false,
    // Integration tests load lazy route chunks and the whole question bank.
    testTimeout: 30_000,
  },
})
