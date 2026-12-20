/** Part 9B (P9B.2): the measurement loop. Small on purpose: warm-up, repeated runs, order statistics. */
export interface Measurement {
  name: string
  runs: number
  median: number
  /** Only reported with at least 20 runs; below that it is not meaningful. */
  p95?: number
  min: number
  max: number
  /** A count the operation returned (items, concepts, bytes), to show the work was real. */
  size?: number
  note?: string
}

export interface MeasureOptions {
  /** Upper bound on runs. */
  runs?: number
  warmup?: number
  /** Stop adding runs once this much time was spent (ms), keeping at least `minRuns`. */
  budgetMs?: number
  minRuns?: number
}

const quantile = (sorted: number[], q: number) => sorted[Math.min(sorted.length - 1, Math.ceil(q * sorted.length) - 1)]!

export function measure(name: string, fn: () => unknown, options: MeasureOptions = {}): Measurement {
  const { runs = 30, warmup = 2, budgetMs = 15_000, minRuns = 3 } = options
  let size: number | undefined
  const sizeOf = (x: unknown): number | undefined =>
    typeof x === 'number' ? x : Array.isArray(x) ? x.length : x instanceof Map || x instanceof Set ? x.size : typeof x === 'string' ? x.length : undefined
  for (let i = 0; i < warmup; i++) size = sizeOf(fn())
  const times: number[] = []
  const began = performance.now()
  while (times.length < runs && (times.length < minRuns || performance.now() - began < budgetMs)) {
    const t = performance.now()
    const out = fn()
    times.push(performance.now() - t)
    size = sizeOf(out) ?? size
  }
  const sorted = [...times].sort((a, b) => a - b)
  console.error(`    ${name}: median ${quantile(sorted, 0.5).toFixed(1)} ms over ${times.length} runs`)
  return {
    name,
    runs: times.length,
    median: quantile(sorted, 0.5),
    ...(times.length >= 20 ? { p95: quantile(sorted, 0.95) } : {}),
    min: sorted[0]!,
    max: sorted.at(-1)!,
    ...(size !== undefined ? { size } : {}),
  }
}

export const ms = (x: number | undefined) => (x === undefined ? '–' : x < 10 ? x.toFixed(2) : x.toFixed(0))
