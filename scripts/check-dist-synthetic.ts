/**
 * Part 9B (P9B.2): fails if benchmark-only synthetic content reached a production build.
 * Synthetic ids look like `syn-q-12`, `syn-c-3`, `syn-l-7`, `syn-e-1` (bench/synthetic).
 *
 *   node scripts/check-dist-synthetic.ts [dist]
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const root = process.argv[2] ?? 'dist'
const PATTERN = /\bsyn-[qcle]-\d+\b|Synthetic benchmark item generated from a real template/
const hits: string[] = []
let files = 0
const walk = (dir: string) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) walk(path)
    else if (/\.(js|mjs|json|html|css|txt|md)$/.test(name)) {
      files++
      const m = PATTERN.exec(readFileSync(path, 'utf8'))
      if (m) hits.push(`${path}: ${m[0]}`)
    }
  }
}
walk(root)
if (hits.length) {
  console.error(`Synthetic benchmark content found in ${root}:\n${hits.join('\n')}`)
  process.exit(1)
}
console.log(`No synthetic benchmark content in ${root} (${files} files checked).`)
