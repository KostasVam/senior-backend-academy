/** Round axis ticks covering [min, max]. */
export function niceTicks(min: number, max: number, count = 4): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 1]
  if (min === max) {
    if (min === 0) return [0, 1]
    const pad = Math.abs(min) * 0.5
    min -= pad
    max += pad
  }
  const span = max - min
  const rough = span / count
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= rough) ?? 10 * power
  const start = Math.floor(min / step) * step
  const ticks: number[] = []
  for (let v = start; v <= max + step * 0.5 && ticks.length < 12; v += step) ticks.push(Math.round(v / step) * step)
  if (ticks[ticks.length - 1]! < max) ticks.push(ticks[ticks.length - 1]! + step)
  return ticks.map((t) => Number(t.toPrecision(12)))
}

export function formatNumber(value: number): string {
  const abs = Math.abs(value)
  if (abs >= 1_000_000) return `${Number((value / 1_000_000).toPrecision(3))}M`
  if (abs >= 10_000) return `${Number((value / 1_000).toPrecision(3))}K`
  if (abs >= 100 || Number.isInteger(value)) return value.toLocaleString('en-US', { maximumFractionDigits: 0 })
  return value.toLocaleString('en-US', { maximumFractionDigits: abs < 1 ? 3 : 1 })
}

export const SERIES_COLORS = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)'] as const
