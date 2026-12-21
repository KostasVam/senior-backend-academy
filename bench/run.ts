/**
 * Part 9B (P9B.2): the benchmark runner.
 *
 *   npm run bench -- --profile medium                      one profile, the default distribution
 *   npm run bench -- --profile medium,large --all-learners  every learner distribution
 *   npm run bench -- --profile large --quick                fewer runs, for a first look
 *   npm run bench -- --out <dir>                           where JSON and markdown go (default: os.tmpdir())
 *
 * Each (profile, distribution) runs in its own child process with a heap limit, after a
 * resource preflight. Profiles run in the order given and the runner stops at the first one the
 * machine cannot afford, recording why: it never pushes the machine into swapping. Results are
 * written outside the repository unless --out says otherwise; generated data is never committed.
 */
import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { preflight } from '../scripts/preflight.ts'

interface Measurement {
  name: string
  runs: number
  median: number
  p95?: number
  min: number
  max: number
  size?: number
  note?: string
}
interface SuiteResult {
  profile: string
  distribution: string
  curriculum: Record<string, number>
  attempts: number
  events: number
  validation: { checked: number; failed: number; firstError?: string }
  heapMb: number
  measurements: Measurement[]
  rows?: { name: string; value: number; unit: string; note?: string }[]
  counts?: Record<string, number>
}

/** Heap for the child and the free memory required before starting it, per profile (MB). */
const NEEDS: Record<string, { heap: number; memory: number; disk: number }> = {
  real: { heap: 2048, memory: 3072, disk: 512 },
  medium: { heap: 3072, memory: 4096, disk: 512 },
  large: { heap: 6144, memory: 8192, disk: 1024 },
  stress: { heap: 12288, memory: 14336, disk: 2048 },
  // Part 9B.1: the real curriculum with large synthetic learner snapshots (suite storage).
  storage: { heap: 8192, memory: 10240, disk: 512 },
}
const DISTRIBUTIONS = ['new', 'casual', 'consistent', 'returning-experienced', 'backlog', 'uneven', 'misconceptions', 'retries', 'guided-heavy', 'long-absence']

const arg = (name: string, fallback?: string) => {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 ? process.argv[i + 1] : fallback
}
const profiles = arg('profile', 'medium')!.split(',')
const suite = arg('suite', 'engine')!
const distributions = process.argv.includes('--all-learners') ? DISTRIBUTIONS : arg('distribution', 'consistent')!.split(',')
const attempts = arg('attempts')
const quick = process.argv.includes('--quick')
const label = arg('label', 'run')!
const timeoutMin = Number(arg('timeout-min', '90'))
const out = arg('out', join(tmpdir(), 'sba-bench'))!
mkdirSync(out, { recursive: true })

const fmt = (x: number | undefined) => (x === undefined ? '–' : x < 10 ? x.toFixed(2) : x.toFixed(0))
const results: SuiteResult[] = []
const skipped: string[] = []
const env = await preflight({ memoryMb: 0, diskMb: 0 })

outer: for (const profile of profiles) {
  const need = NEEDS[profile]
  if (!need) throw new Error(`unknown profile ${profile}`)
  for (const distribution of distributions) {
    const check = await preflight({ memoryMb: need.memory, diskMb: need.disk })
    if (!check.ok) {
      skipped.push(`${profile}/${distribution}: ${check.reasons.join('; ')}`)
      console.error(`preflight refused ${profile}/${distribution}: ${check.reasons.join('; ')}. Stopping.`)
      break outer
    }
    console.error(`running ${suite} ${profile}/${distribution} (heap ${need.heap} MB, free ${check.freeMemoryMb} MB)`)
    const child = spawnSync(
      process.execPath,
      [`--max-old-space-size=${need.heap}`, 'bench/worker.ts', '--suite', suite, '--profile', profile, '--distribution', distribution, ...(quick ? ['--quick'] : []), ...(attempts ? ['--attempts', attempts] : [])],
      { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: timeoutMin * 60_000, stdio: ['ignore', 'pipe', 'inherit'] },
    )
    const lastLine = child.stdout?.trim().split('\n').at(-1) ?? ''
    if (child.status !== 0 || !lastLine.startsWith('{')) {
      skipped.push(`${profile}/${distribution}: worker failed (status ${child.status}, signal ${child.signal}${child.signal === 'SIGTERM' ? `, likely the ${timeoutMin}-minute limit` : ''})`)
      console.error(skipped.at(-1))
      break outer
    }
    const result = JSON.parse(lastLine) as SuiteResult
    results.push(result)
    console.error(`  done: heap ${result.heapMb} MB, ${result.attempts} attempts, validation ${result.validation.failed}/${result.validation.checked} failed`)
  }
}

const lines: string[] = [
  `# Benchmark: ${suite} (${label})`,
  '',
  `Environment: ${env.cpuModel} × ${env.cpus}, ${env.totalMemoryMb} MB RAM, ${env.os}, Node ${process.version}. Times in ms.`,
  '',
]
for (const r of results) {
  lines.push(
    `## ${r.profile} / ${r.distribution}`,
    '',
    `Curriculum: ${Object.entries(r.curriculum).map(([k, v]) => `${k} ${v}`).join(', ')}. History: ${r.attempts} attempts, ${r.events} events. Heap after: ${r.heapMb} MB. Synthetic items failing the schema: ${r.validation.failed} of ${r.validation.checked}.`,
    '',
    ...(r.rows ? ['| Quantity | Value | Unit | Note |', '| --- | ---: | --- | --- |', ...r.rows.map((x) => `| ${x.name} | ${x.unit === 'ms' ? fmt(x.value) : x.value} | ${x.unit} | ${x.note ?? ''} |`), '', `Counts: ${Object.entries(r.counts ?? {}).map(([k, v]) => `${k} ${v}`).join(', ')}.`, ''] : []),
    '| Operation | Runs | Median | p95 | Min | Max | Size |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...r.measurements.map((m) => `| ${m.name} | ${m.runs} | ${fmt(m.median)} | ${fmt(m.p95)} | ${fmt(m.min)} | ${fmt(m.max)} | ${m.size ?? ''} |`),
    '',
  )
}
if (skipped.length) lines.push('## Not run', '', ...skipped.map((s) => `- ${s}`), '')
const stamp = `${suite}-${label}-${profiles.join('+')}`
writeFileSync(join(out, `${stamp}.json`), JSON.stringify({ env, node: process.version, results, skipped }, null, 2))
writeFileSync(join(out, `${stamp}.md`), lines.join('\n'))
console.log(lines.join('\n'))
console.error(`written ${join(out, stamp)}.{json,md}`)
