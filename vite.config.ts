import { createReadStream, existsSync, readFileSync } from 'node:fs'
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

// A relative base keeps the hash-routed build working under any GitHub Pages
// project path (https://<user>.github.io/<repo>/) without hard-coding the repo name.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), pyodideFiles()],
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
