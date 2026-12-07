import { useId, useState } from 'react'
import type { Exhibit as ExhibitData } from '@/domain/content/schema'
import { MEASURE_LABEL, MEASURE_NOTE, windowSeries } from '@/domain/incident/evidence'
import { ArchDiagram } from '../ArchDiagram'
import { ChartFrame, DataTable } from '../charts/ChartFrame'
import { LineChart } from '../charts/LineChart'
import { formatNumber, SERIES_COLORS } from '../charts/scale'
import { CodeBlock } from '../CodeBlock'
import { Select } from '../primitives'
import { LogExhibit } from './LogExhibit'

type Of<K extends ExhibitData['kind']> = Extract<ExhibitData, { kind: K }>

const MARKER_KIND_LABEL = {
  deploy: 'Deployment',
  config: 'Configuration change',
  alert: 'Alert',
  event: 'Event',
} as const

function SeriesExhibit({ exhibit: full }: { exhibit: Of<'series'> }) {
  const all = [...new Set(full.series.flatMap((s) => s.points.map((p) => p[0])))].sort((a, b) => a - b)
  const [from, setFrom] = useState(all[0] ?? 0)
  const [to, setTo] = useState(all[all.length - 1] ?? 0)
  const windowed = from > (all[0] ?? 0) || to < (all[all.length - 1] ?? 0)
  const exhibit = windowed ? windowSeries(full, from, to) : full
  const xs = all.filter((x) => x >= from && x <= to)
  const id = useId()
  const describe = [
    `${exhibit.unit} by ${exhibit.xLabel}`,
    exhibit.measure ? MEASURE_LABEL[exhibit.measure].toLowerCase() : undefined,
    windowed ? `showing ${formatNumber(from)} to ${formatNumber(to)}` : undefined,
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <ChartFrame
      title={exhibit.title ?? exhibit.series.map((s) => s.name).join(', ')}
      description={describe}
      legend={exhibit.series.map((s, i) => ({ label: s.name, color: SERIES_COLORS[i]!, shape: 'line' as const }))}
      table={{
        columns: [exhibit.xLabel, ...exhibit.series.map((s) => `${s.name} (${exhibit.unit})`)],
        rows: xs.map((x) => [
          formatNumber(x),
          ...exhibit.series.map((s) => s.points.find((p) => p[0] === x)?.[1] ?? ''),
        ]),
      }}
    >
      {all.length > 2 && (
        <div className="mb-2 flex flex-wrap items-center gap-2 text-xs" role="group" aria-label="Time window">
          <label htmlFor={`${id}-from`} className="text-muted">
            From
          </label>
          <Select
            id={`${id}-from`}
            className="w-auto py-0.5 text-xs"
            value={from}
            onChange={(e) => setFrom(Math.min(Number(e.target.value), to))}
          >
            {all.map((x) => (
              <option key={x} value={x} disabled={x >= to}>
                {formatNumber(x)}
              </option>
            ))}
          </Select>
          <label htmlFor={`${id}-to`} className="text-muted">
            to
          </label>
          <Select
            id={`${id}-to`}
            className="w-auto py-0.5 text-xs"
            value={to}
            onChange={(e) => setTo(Math.max(Number(e.target.value), from))}
          >
            {all.map((x) => (
              <option key={x} value={x} disabled={x <= from}>
                {formatNumber(x)}
              </option>
            ))}
          </Select>
          <span className="text-muted">{exhibit.xLabel}</span>
          {windowed && (
            <button
              type="button"
              className="underline"
              onClick={() => {
                setFrom(all[0] ?? 0)
                setTo(all[all.length - 1] ?? 0)
              }}
            >
              Whole range
            </button>
          )}
        </div>
      )}
      <LineChart
        series={exhibit.series}
        xLabel={exhibit.xLabel}
        unit={exhibit.unit}
        markers={exhibit.markers}
        thresholds={exhibit.thresholds}
      />
      {exhibit.markers && exhibit.markers.length > 0 && (
        <p className="mt-1 text-xs text-muted">
          Marked:{' '}
          {exhibit.markers
            .map((m) => `${m.kind ? `${MARKER_KIND_LABEL[m.kind]}: ` : ''}${m.label} at ${formatNumber(m.x)}`)
            .join('; ')}
          .
        </p>
      )}
      {exhibit.thresholds && exhibit.thresholds.length > 0 && (
        <p className="mt-1 text-xs text-muted">
          Reference lines:{' '}
          {exhibit.thresholds.map((t) => `${t.label} at ${formatNumber(t.y)} ${exhibit.unit}`).join('; ')}.
        </p>
      )}
      {(exhibit.description || exhibit.measure) && (
        <p className="mt-1 text-xs text-muted">
          {exhibit.description}
          {exhibit.description && exhibit.measure && ' '}
          {exhibit.measure && MEASURE_NOTE[exhibit.measure]}
        </p>
      )}
    </ChartFrame>
  )
}

function TraceExhibit({ exhibit }: { exhibit: Of<'trace'> }) {
  const total = Math.max(...exhibit.spans.map((s) => s.startMs + s.durMs), 1)
  const byId = new Map(exhibit.spans.map((s) => [s.id, s]))
  const depth = (id: string | undefined, seen = 0): number => {
    const span = exhibit.spans.find((s) => s.id === id)
    return span?.parent && seen < 12 ? 1 + depth(span.parent, seen + 1) : 0
  }
  return (
    <figure className="rounded-md border border-line bg-surface">
      <figcaption className="border-b border-line px-3 py-1.5 text-xs font-medium text-muted">
        {exhibit.title ?? 'Distributed trace'}
        {exhibit.traceId && (
          <>
            {' · trace '}
            <span className="font-mono">{exhibit.traceId}</span>
          </>
        )}{' '}
        · total {formatNumber(total)} ms
      </figcaption>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[34rem] border-collapse text-[13px]">
          <thead className="sr-only">
            <tr>
              <th scope="col">Service and operation</th>
              <th scope="col">Start</th>
              <th scope="col">Duration</th>
              <th scope="col">Timeline</th>
            </tr>
          </thead>
          <tbody>
            {exhibit.spans.map((span) => (
              <tr key={span.id} className="border-b border-line last:border-0">
                <th
                  scope="row"
                  className="w-[42%] px-3 py-1.5 text-left font-normal"
                  style={{ paddingLeft: 12 + depth(span.id) * 14 }}
                >
                  {span.parent && byId.get(span.parent)?.service !== span.service && (
                    <span className="mr-1 text-muted" title="Crosses a service boundary">
                      ↳
                    </span>
                  )}
                  <span className="font-medium">{span.service}</span> <span className="text-muted">{span.op}</span>
                  {span.attempt && span.attempt > 1 && (
                    <span className="ml-1.5 rounded bg-surface-2 px-1 text-xs">attempt {span.attempt}</span>
                  )}
                  {span.status && <span className="ml-1.5 font-mono text-xs text-muted">{span.status}</span>}
                  {span.error && (
                    <span className="ml-1.5 rounded bg-bad-soft px-1 text-xs font-medium text-bad">error</span>
                  )}
                </th>
                <td className="sr-only">{formatNumber(span.startMs)} ms</td>
                <td className="w-20 px-2 py-1.5 text-right whitespace-nowrap tabular-nums">
                  {formatNumber(span.durMs)} ms
                </td>
                <td className="px-3 py-1.5" aria-hidden="true">
                  <div className="relative h-2.5 rounded-sm bg-surface-2">
                    <div
                      className="absolute h-full rounded-sm"
                      title={`starts at ${formatNumber(span.startMs)} ms, lasts ${formatNumber(span.durMs)} ms`}
                      style={{
                        left: `${(span.startMs / total) * 100}%`,
                        width: `${Math.max(0.6, (span.durMs / total) * 100)}%`,
                        background: span.error ? 'var(--bad)' : 'var(--series-1)',
                      }}
                    />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  )
}

/** Renders one piece of evidence attached to a question or an incident. */
export function Exhibit({ exhibit }: { exhibit: ExhibitData }) {
  if (!exhibit.command) return <ExhibitBody exhibit={exhibit} />
  return (
    <div>
      <p className="mb-1 text-xs text-muted">
        Simulated output of <code className="font-mono">{exhibit.command}</code>. Nothing was executed.
      </p>
      <ExhibitBody exhibit={exhibit} />
    </div>
  )
}

function ExhibitBody({ exhibit }: { exhibit: ExhibitData }) {
  switch (exhibit.kind) {
    case 'code':
      return <CodeBlock code={exhibit.code} language={exhibit.language} title={exhibit.title} />
    case 'table':
      return (
        <figure className="rounded-md border border-line bg-surface">
          {(exhibit.title || exhibit.caption) && (
            <figcaption className="border-b border-line px-3 py-1.5 text-xs text-muted">
              {exhibit.title && <span className="font-medium">{exhibit.title}</span>}
              {exhibit.title && exhibit.caption && ' · '}
              {exhibit.caption}
            </figcaption>
          )}
          <div className="px-1 pb-1 font-mono">
            <DataTable
              data={{ columns: exhibit.columns, rows: exhibit.rows }}
              caption={exhibit.title ?? exhibit.caption}
            />
          </div>
        </figure>
      )
    case 'series':
      return <SeriesExhibit exhibit={exhibit} />
    case 'trace':
      return <TraceExhibit exhibit={exhibit} />
    case 'deploys':
      return (
        <figure className="rounded-md border border-line bg-surface">
          <figcaption className="border-b border-line px-3 py-1.5 text-xs font-medium text-muted">
            {exhibit.title ?? 'Deployment history'}
          </figcaption>
          <div className="px-1 pb-1">
            <DataTable
              data={{
                columns: ['When', 'Service', 'Version', 'Change'],
                rows: exhibit.entries.map((e) => [e.at, e.service, e.version, e.summary]),
              }}
              caption={exhibit.title ?? 'Deployment history'}
            />
          </div>
        </figure>
      )
    case 'diagram':
      return <ArchDiagram graph={exhibit.graph} title={exhibit.title ?? 'Architecture'} />
    case 'logs':
      return <LogExhibit exhibit={exhibit} />
  }
}

export function Exhibits({ exhibits }: { exhibits: readonly ExhibitData[] | undefined }) {
  if (!exhibits?.length) return null
  return (
    <div className="space-y-3">
      {exhibits.map((e) => (
        <Exhibit key={e.id} exhibit={e} />
      ))}
    </div>
  )
}
