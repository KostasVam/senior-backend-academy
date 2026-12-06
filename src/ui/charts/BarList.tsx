import type { ReactNode } from 'react'
import { cn } from '../cn'

export interface BarRow {
  key: string
  label: ReactNode
  /** Bar length between 0 and 1, or null when there is nothing to show. */
  value: number | null
  /** The one number printed at the end of the bar. */
  display: string
  /** Extra detail, shown under the label. */
  detail?: ReactNode
  /** Tooltip text. */
  title?: string
}

/**
 * Horizontal bars for comparing one measure across categories. All bars share
 * one colour: the categories are nominal, so colour would add nothing.
 */
export function BarList({ rows, className, emptyDisplay = 'no data' }: { rows: readonly BarRow[]; className?: string; emptyDisplay?: string }) {
  return (
    <ul className={cn('space-y-2.5', className)}>
      {rows.map((row) => (
        <li key={row.key} title={row.title} className="grid grid-cols-[minmax(0,11rem)_minmax(0,1fr)_auto] items-center gap-x-3 text-[13px] max-sm:grid-cols-[minmax(0,1fr)_auto]">
          <div className="min-w-0">
            <div className="truncate">{row.label}</div>
            {row.detail && <div className="truncate text-xs text-muted">{row.detail}</div>}
          </div>
          <div className="h-2.5 max-sm:order-3 max-sm:col-span-2" aria-hidden="true">
            {row.value !== null && (
              <div className="h-full rounded-r-sm" style={{ width: `${Math.max(0.5, Math.min(1, row.value) * 100)}%`, background: 'var(--series-1)' }} />
            )}
          </div>
          <div className={cn('min-w-16 whitespace-nowrap text-right tabular-nums', row.value === null && 'text-muted')}>{row.value === null ? emptyDisplay : row.display}</div>
        </li>
      ))}
    </ul>
  )
}
