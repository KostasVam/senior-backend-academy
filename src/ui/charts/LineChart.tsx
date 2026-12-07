import { useEffect, useMemo, useRef, useState } from 'react'
import { formatNumber, niceTicks, SERIES_COLORS } from './scale'

export interface LineSeries {
  name: string
  points: readonly (readonly [number, number])[]
}

interface Props {
  series: readonly LineSeries[]
  xLabel: string
  unit: string
  markers?:
    readonly { x: number; label: string; kind?: 'deploy' | 'config' | 'alert' | 'event' | undefined }[] | undefined
  /** Horizontal reference lines, such as an alert threshold or a configured limit; always inside the scale. */
  thresholds?: readonly { y: number; label: string }[] | undefined
  /** Formats an x value for ticks and the tooltip. */
  formatX?: ((x: number) => string) | undefined
  height?: number
  /** Start the y axis at zero (default) or fit it to the data. */
  zeroBased?: boolean
}

function useWidth(fallback = 640) {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(fallback)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width
      if (w && w > 0) setWidth(Math.round(w))
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

/**
 * Line chart for up to four series on one axis. The pointer (or arrow keys)
 * moves a crosshair that snaps to the nearest x and lists every series.
 * The same data is always available as a table through ChartFrame.
 */
export function LineChart({
  series,
  xLabel,
  unit,
  markers,
  thresholds,
  formatX = formatNumber,
  height = 220,
  zeroBased = true,
}: Props) {
  const [ref, width] = useWidth()
  const [active, setActive] = useState<number | null>(null)
  const xs = useMemo(
    () => [...new Set(series.flatMap((s) => s.points.map((p) => p[0])))].sort((a, b) => a - b),
    [series],
  )
  const ys = [...series.flatMap((s) => s.points.map((p) => p[1])), ...(thresholds ?? []).map((t) => t.y)]
  const pad = { top: 12, right: 16, bottom: 34, left: 46 }
  const w = Math.max(240, width)
  const plotW = w - pad.left - pad.right
  const plotH = height - pad.top - pad.bottom
  const xMin = xs[0] ?? 0
  const xMax = xs[xs.length - 1] ?? 1
  const ticks = niceTicks(zeroBased ? Math.min(0, ...ys) : Math.min(...ys), Math.max(...ys, zeroBased ? 0 : -Infinity))
  const yMin = ticks[0]!
  const yMax = ticks[ticks.length - 1]!
  const sx = (x: number) => pad.left + (xMax === xMin ? plotW / 2 : ((x - xMin) / (xMax - xMin)) * plotW)
  const sy = (y: number) => pad.top + plotH - (yMax === yMin ? 0 : ((y - yMin) / (yMax - yMin)) * plotH)
  const xTickCount = Math.max(2, Math.min(xs.length, Math.floor(plotW / 70)))
  const xTicks =
    xs.length <= xTickCount
      ? xs
      : Array.from({ length: xTickCount }, (_, i) => xs[Math.round((i * (xs.length - 1)) / (xTickCount - 1))]!)
  const activeX = active === null ? null : xs[active]
  const valueAt = (s: LineSeries, x: number) => s.points.find((p) => p[0] === x)?.[1]

  const onMove = (clientX: number, rect: DOMRect) => {
    const x = xMin + ((clientX - rect.left - pad.left) / plotW) * (xMax - xMin)
    let best = 0
    xs.forEach((v, i) => {
      if (Math.abs(v - x) < Math.abs(xs[best]! - x)) best = i
    })
    setActive(best)
  }

  return (
    <div ref={ref} className="relative">
      <svg
        width={w}
        height={height}
        viewBox={`0 0 ${w} ${height}`}
        role="img"
        aria-label={`Line chart of ${series.map((s) => s.name).join(', ')} in ${unit} by ${xLabel}. Use the left and right arrow keys to read values.`}
        tabIndex={0}
        className="block max-w-full touch-pan-y"
        onPointerMove={(e) => onMove(e.clientX, e.currentTarget.getBoundingClientRect())}
        onPointerLeave={() => setActive(null)}
        onBlur={() => setActive(null)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') setActive((a) => Math.min(xs.length - 1, (a ?? -1) + 1))
          else if (e.key === 'ArrowLeft') setActive((a) => Math.max(0, (a ?? xs.length) - 1))
          else if (e.key === 'Escape') setActive(null)
          else return
          e.preventDefault()
        }}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={pad.left}
              x2={w - pad.right}
              y1={sy(t)}
              y2={sy(t)}
              stroke={t === 0 ? 'var(--chart-axis)' : 'var(--chart-grid)'}
              strokeWidth={1}
            />
            <text
              x={pad.left - 8}
              y={sy(t)}
              dy="0.32em"
              textAnchor="end"
              fontSize={11}
              fill="var(--muted)"
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {formatNumber(t)}
            </text>
          </g>
        ))}
        {xTicks.map((t) => (
          <text
            key={t}
            x={sx(t)}
            y={height - pad.bottom + 16}
            textAnchor="middle"
            fontSize={11}
            fill="var(--muted)"
            style={{ fontVariantNumeric: 'tabular-nums' }}
          >
            {formatX(t)}
          </text>
        ))}
        <text x={pad.left + plotW / 2} y={height - 2} textAnchor="middle" fontSize={11} fill="var(--muted)">
          {xLabel}
        </text>
        <text x={4} y={10} fontSize={11} fill="var(--muted)">
          {unit}
        </text>
        {thresholds?.map((t) => (
          <g key={`t-${t.y}-${t.label}`}>
            <line
              x1={pad.left}
              x2={w - pad.right}
              y1={sy(t.y)}
              y2={sy(t.y)}
              stroke="var(--warn)"
              strokeWidth={1}
              strokeDasharray="6 4"
            />
            <text
              x={w - pad.right}
              y={sy(t.y) - 4}
              textAnchor="end"
              fontSize={11}
              fill="var(--fg)"
              stroke="var(--surface)"
              strokeWidth={3}
              paintOrder="stroke"
            >
              {t.label}
            </text>
          </g>
        ))}
        {markers?.map((m) => (
          <g key={`${m.x}-${m.label}`}>
            <line
              x1={sx(m.x)}
              x2={sx(m.x)}
              y1={pad.top}
              y2={pad.top + plotH}
              stroke="var(--line-strong)"
              strokeWidth={m.kind === 'deploy' ? 2 : 1}
              strokeDasharray={m.kind === 'config' ? '3 3' : m.kind === 'alert' ? '1 3' : undefined}
            />
            <text
              x={sx(m.x) + 4}
              y={pad.top + 10}
              fontSize={11}
              fill="var(--fg)"
              textAnchor={sx(m.x) > w * 0.7 ? 'end' : 'start'}
              dx={sx(m.x) > w * 0.7 ? -8 : 0}
            >
              {m.label}
            </text>
          </g>
        ))}
        {series.map((s, i) => (
          <polyline
            key={s.name}
            fill="none"
            stroke={SERIES_COLORS[i]}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            points={s.points.map((p) => `${sx(p[0])},${sy(p[1])}`).join(' ')}
          />
        ))}
        {series.map((s, i) => {
          const last = s.points[s.points.length - 1]
          return last ? (
            <circle
              key={s.name}
              cx={sx(last[0])}
              cy={sy(last[1])}
              r={4}
              fill={SERIES_COLORS[i]}
              stroke="var(--surface)"
              strokeWidth={2}
            />
          ) : null
        })}
        {activeX !== null && activeX !== undefined && (
          <g>
            <line
              x1={sx(activeX)}
              x2={sx(activeX)}
              y1={pad.top}
              y2={pad.top + plotH}
              stroke="var(--muted)"
              strokeWidth={1}
            />
            {series.map((s, i) => {
              const v = valueAt(s, activeX)
              return v === undefined ? null : (
                <circle
                  key={s.name}
                  cx={sx(activeX)}
                  cy={sy(v)}
                  r={4.5}
                  fill={SERIES_COLORS[i]}
                  stroke="var(--surface)"
                  strokeWidth={2}
                />
              )
            })}
          </g>
        )}
      </svg>
      {activeX !== null && activeX !== undefined && (
        <div
          role="status"
          className="pointer-events-none absolute top-1 z-10 min-w-32 rounded-md border border-line-strong bg-surface px-2.5 py-1.5 text-xs shadow-md"
          style={sx(activeX) > w / 2 ? { right: w - sx(activeX) + 10 } : { left: sx(activeX) + 10 }}
        >
          <p className="mb-1 text-muted">
            {xLabel}: {formatX(activeX)}
          </p>
          {series.map((s, i) => {
            const v = valueAt(s, activeX)
            return (
              <p key={s.name} className="flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="inline-block h-0.5 w-3 shrink-0"
                  style={{ background: SERIES_COLORS[i] }}
                />
                <strong className="tabular-nums">{v === undefined ? 'no data' : `${formatNumber(v)} ${unit}`}</strong>
                {series.length > 1 && <span className="text-muted">{s.name}</span>}
              </p>
            )
          })}
        </div>
      )}
    </div>
  )
}
