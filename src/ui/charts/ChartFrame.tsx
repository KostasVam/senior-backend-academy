import { useId, useState, type ReactNode } from 'react'
import { Icon } from '../Icon'

export interface TableData {
  columns: string[]
  rows: (string | number)[][]
}

export function DataTable({ data, caption }: { data: TableData; caption?: string | undefined }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-[13px]">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr>
            {data.columns.map((c, i) => (
              <th key={i} scope="col" className="border-b border-line-strong px-2 py-1.5 font-medium whitespace-nowrap text-muted">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) =>
                j === 0 ? (
                  <th key={j} scope="row" className="border-b border-line px-2 py-1.5 font-normal">
                    {cell}
                  </th>
                ) : (
                  <td key={j} className="border-b border-line px-2 py-1.5 tabular-nums">
                    {cell}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export interface LegendItem {
  label: string
  color: string
  shape?: 'line' | 'rect'
}

export function Legend({ items }: { items: LegendItem[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-block shrink-0 rounded-sm" style={{ background: item.color, width: item.shape === 'rect' ? 10 : 14, height: item.shape === 'rect' ? 10 : 2 }} />
          {item.label}
        </li>
      ))}
    </ul>
  )
}

/** Wraps a chart with its title, legend and a switch to the same data as a table. */
export function ChartFrame({
  title,
  description,
  legend,
  table,
  children,
  level = 3,
}: {
  /** The heading level, so the chart fits the outline of the page it is on. */
  level?: 2 | 3
  title: string
  description?: ReactNode
  legend?: LegendItem[] | undefined
  table: TableData
  children: ReactNode
}) {
  const [view, setView] = useState<'chart' | 'table'>('chart')
  const id = useId()
  const Heading = level === 2 ? 'h2' : 'h3'
  return (
    <section aria-labelledby={id} className="rounded-lg border border-line bg-surface">
      <div className="flex flex-wrap items-start justify-between gap-2 px-4 pt-3">
        <div className="min-w-0">
          <Heading id={id} className="text-sm font-semibold">
            {title}
          </Heading>
          {description && <p className="mt-0.5 text-[13px] text-muted">{description}</p>}
        </div>
        <button
          type="button"
          onClick={() => setView(view === 'chart' ? 'table' : 'chart')}
          className="inline-flex h-7 items-center gap-1.5 rounded border border-line px-2 text-xs text-muted hover:bg-surface-2 hover:text-fg"
          aria-pressed={view === 'table'}
        >
          <Icon name={view === 'chart' ? 'table' : 'analytics'} size={13} />
          {view === 'chart' ? 'Show as table' : 'Show as chart'}
        </button>
      </div>
      <div className="px-4 pt-2 pb-4">
        {view === 'chart' ? (
          <>
            {legend && legend.length >= 2 && (
              <div className="mb-2">
                <Legend items={legend} />
              </div>
            )}
            {children}
          </>
        ) : (
          <DataTable data={table} caption={title} />
        )}
      </div>
    </section>
  )
}
