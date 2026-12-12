/**
 * Bundles src/domain/coach/mcpShared.ts (the catalogue's search, section bounds, version check and
 * file layout) into supabase/functions/_shared/catalogue.js, a self-contained ES module that the
 * Deno Edge Function `academy-mcp` imports (Part 8.1, P8.1.0; docs/MCP_SETUP.md). The bundler is
 * Vite's own (library mode), so there is no extra dependency.
 *
 *   npm run mcp:shared              writes the bundle and its type declaration
 *   npm run mcp:shared -- --check   fails when the committed files are stale (CI, npm run check)
 *
 * The bundle must hold code only, never content: it fails when it imports anything but `zod`, or when
 * it is larger than MAX_BUNDLE_BYTES (the content is megabytes; the code is a few dozen kilobytes).
 * `zod` stays external because the content schemas the catalogue reads its vocabularies from
 * (schema.ts, knowledge.ts) build Zod schemas at module level, which a bundler cannot drop; the
 * function's deno.json maps `zod` to the same pinned version.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { format } from 'prettier'
import { build, type Rollup } from 'vite'

const root = fileURLToPath(new URL('..', import.meta.url))
const ENTRY = 'src/domain/coach/mcpShared.ts'
const OUT_JS = 'supabase/functions/_shared/catalogue.js'
const OUT_DTS = 'supabase/functions/_shared/catalogue.d.ts'
const MAX_BUNDLE_BYTES = 100 * 1024

const HEADER = `// GENERATED FILE: do not edit. Source: ${ENTRY} and src/domain/coach/catalogue/.
// Regenerate with \`npm run mcp:shared\`; \`npm run mcp:shared -- --check\` fails when this file is stale.
// Code only: the Edge Function fetches the catalogue and section files from ACADEMY_SITE_URL at run time.
/* eslint-disable -- generated; tree-shaking leaves harmless dead expressions */
`

const DTS = `// GENERATED FILE: do not edit. Regenerate with \`npm run mcp:shared\`.
// Types for catalogue.js, for TypeScript in Node (the unit tests). Deno does not read this file.
export * from '../../../${ENTRY}'
`

async function bundle(): Promise<string> {
  const result = await build({
    configFile: false,
    root,
    logLevel: 'silent',
    resolve: { alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) } },
    build: {
      write: false,
      minify: false,
      target: 'es2022',
      sourcemap: false,
      emptyOutDir: false,
      lib: { entry: fileURLToPath(new URL(`../${ENTRY}`, import.meta.url)), formats: ['es'], fileName: 'catalogue' },
      rolldownOptions: {
        external: ['zod'],
        // Unused exports of the content modules (the curriculum list, unused schemas) are dropped.
        treeshake: { moduleSideEffects: false, manualPureFunctions: ['z'] },
      },
    },
  })
  const outputs = (Array.isArray(result) ? result : [result]) as Rollup.RollupOutput[]
  const chunks = outputs.flatMap((o) => o.output).filter((o): o is Rollup.OutputChunk => o.type === 'chunk')
  if (chunks.length !== 1) throw new Error(`Expected one chunk, got ${chunks.length}`)
  const code = chunks[0]!.code
  const imports = [...code.matchAll(/^\s*import\b[^'"]*['"]([^'"]+)['"]/gm)].map((m) => m[1])
  if (imports.some((m) => m !== 'zod') || /\bimport\(|\brequire\(/.test(code))
    throw new Error(`The shared bundle must import nothing but zod; it imports ${imports.join(', ')}.`)
  const formatted = await format(HEADER + '\n' + code, {
    filepath: OUT_JS,
    semi: false,
    singleQuote: true,
    printWidth: 120,
    trailingComma: 'all',
  })
  const bytes = Buffer.byteLength(formatted)
  if (bytes > MAX_BUNDLE_BYTES)
    throw new Error(`The shared bundle is ${bytes} bytes, over ${MAX_BUNDLE_BYTES}: has content been pulled in?`)
  return formatted
}

const check = process.argv.includes('--check')
const js = await bundle()
const files: [string, string][] = [
  [OUT_JS, js],
  [OUT_DTS, DTS],
]
if (check) {
  const stale = files.filter(
    ([path, text]) => !existsSync(`${root}/${path}`) || readFileSync(`${root}/${path}`, 'utf8') !== text,
  )
  if (stale.length) {
    console.error(`Stale: ${stale.map(([p]) => p).join(', ')}. Run \`npm run mcp:shared\` and commit the result.`)
    process.exit(1)
  }
  console.log(`MCP shared bundle is up to date (${Buffer.byteLength(js)} bytes).`)
} else {
  for (const [path, text] of files) writeFileSync(`${root}/${path}`, text)
  console.log(`Wrote ${OUT_JS} (${Buffer.byteLength(js)} bytes) and ${OUT_DTS}.`)
}
