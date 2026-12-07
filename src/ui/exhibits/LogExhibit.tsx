import { useId, useState } from 'react'
import { LOG_LEVELS, LOG_SOURCES } from '@/domain/content/schema'
import {
  distinct,
  EMPTY_LOG_FILTER,
  filterLogs,
  isClockTime,
  type LogExhibit as LogData,
  type LogFilter,
} from '@/domain/incident/evidence'
import { cn } from '../cn'
import { Input, Select } from '../primitives'

const SOURCE_LABEL: Record<(typeof LOG_SOURCES)[number], string> = {
  application: 'Application logs',
  database: 'Database log',
  kubernetes: 'Kubernetes events',
  broker: 'Message broker log',
  deployment: 'Deployment events',
  auth: 'Authentication log',
}

/** Severity shown as text first; colour only repeats it. */
const LEVEL_CLASS: Record<(typeof LOG_LEVELS)[number], string> = {
  TRACE: 'text-muted',
  DEBUG: 'text-muted',
  INFO: '',
  WARN: 'text-warn',
  ERROR: 'text-bad',
  FATAL: 'text-bad font-semibold',
}

/**
 * Synthetic log lines with filters for time, service, severity, trace id and text. Nothing is
 * highlighted as significant: the learner decides which lines matter.
 */
export function LogExhibit({ exhibit }: { exhibit: LogData }) {
  const [f, setF] = useState<LogFilter>(EMPTY_LOG_FILTER)
  const id = useId()
  const set = (patch: Partial<LogFilter>) => setF((cur) => ({ ...cur, ...patch }))
  const shown = filterLogs(exhibit.entries, f)
  const services = distinct(exhibit.entries, (e) => e.service)
  const traces = distinct(exhibit.entries, (e) => e.traceId)
  const filtered = JSON.stringify(f) !== JSON.stringify(EMPTY_LOG_FILTER)
  const badTime = (v: string) => v.trim() !== '' && !isClockTime(v.trim())
  const title = exhibit.title ?? SOURCE_LABEL[exhibit.source]

  return (
    <figure className="rounded-md border border-line bg-surface">
      <figcaption className="border-b border-line px-3 py-1.5 text-xs font-medium text-muted">{title}</figcaption>
      <div
        className="flex flex-wrap items-end gap-2 border-b border-line px-3 py-2 text-xs"
        role="group"
        aria-label={`Filter ${title}`}
      >
        <label className="flex flex-col gap-0.5">
          <span className="text-muted">Text</span>
          <Input
            className="w-40 py-0.5 text-xs"
            value={f.text}
            onChange={(e) => set({ text: e.target.value })}
            placeholder="message or key=value"
          />
        </label>
        {services.length > 1 && (
          <label className="flex flex-col gap-0.5">
            <span className="text-muted">Service</span>
            <Select
              className="w-auto py-0.5 text-xs"
              value={f.service}
              onChange={(e) => set({ service: e.target.value })}
            >
              <option value="">All</option>
              {services.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </Select>
          </label>
        )}
        <label className="flex flex-col gap-0.5">
          <span className="text-muted">Severity</span>
          <Select
            className="w-auto py-0.5 text-xs"
            value={f.minLevel}
            onChange={(e) => set({ minLevel: e.target.value as LogFilter['minLevel'] })}
          >
            <option value="">All</option>
            {LOG_LEVELS.filter((l) => exhibit.entries.some((e) => e.level === l)).map((l) => (
              <option key={l} value={l}>
                {l} and above
              </option>
            ))}
          </Select>
        </label>
        {traces.length > 0 && (
          <label className="flex flex-col gap-0.5">
            <span className="text-muted">Trace id</span>
            <Select
              className="w-auto py-0.5 font-mono text-xs"
              value={f.traceId}
              onChange={(e) => set({ traceId: e.target.value })}
            >
              <option value="">All</option>
              {traces.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </Select>
          </label>
        )}
        {(['from', 'to'] as const).map((k) => (
          <label key={k} className="flex flex-col gap-0.5">
            <span className="text-muted">{k === 'from' ? 'From' : 'To'}</span>
            <Input
              className={cn('w-24 py-0.5 font-mono text-xs', badTime(f[k]) && 'border-bad')}
              value={f[k]}
              onChange={(e) => set({ [k]: e.target.value })}
              placeholder="HH:MM:SS"
              aria-invalid={badTime(f[k]) || undefined}
              aria-describedby={badTime(f[k]) ? `${id}-${k}-err` : undefined}
            />
            {badTime(f[k]) && (
              <span id={`${id}-${k}-err`} className="text-bad">
                Use HH:MM or HH:MM:SS
              </span>
            )}
          </label>
        ))}
        <p className="ml-auto self-center text-muted" role="status">
          {shown.length} of {exhibit.entries.length} lines
          {filtered && (
            <>
              {' · '}
              <button type="button" className="underline" onClick={() => setF(EMPTY_LOG_FILTER)}>
                Clear filters
              </button>
            </>
          )}
        </p>
      </div>
      <div className="max-h-96 overflow-auto" tabIndex={0} role="region" aria-label={`${title}: log lines, scrollable`}>
        <table className="w-full border-collapse font-mono text-xs">
          <caption className="sr-only">{title}</caption>
          <thead className="sticky top-0 bg-surface-2 text-left text-muted">
            <tr>
              <th scope="col" className="px-2 py-1 font-medium">
                Time
              </th>
              <th scope="col" className="px-2 py-1 font-medium">
                Service
              </th>
              <th scope="col" className="px-2 py-1 font-medium">
                Level
              </th>
              <th scope="col" className="px-2 py-1 font-medium">
                Message
              </th>
              {traces.length > 0 && (
                <th scope="col" className="px-2 py-1 font-medium">
                  Trace
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {shown.map((e, i) => (
              <tr key={i} className="border-t border-line align-top">
                <td className="px-2 py-1 whitespace-nowrap tabular-nums">{e.at}</td>
                <td className="px-2 py-1 whitespace-nowrap">{e.service}</td>
                <td className={cn('px-2 py-1', LEVEL_CLASS[e.level])}>{e.level}</td>
                <td className="px-2 py-1 break-words whitespace-pre-wrap">
                  {e.message}
                  {e.attrs && Object.keys(e.attrs).length > 0 && (
                    <span className="block text-muted">
                      {Object.entries(e.attrs)
                        .map(([k, v]) => `${k}=${v}`)
                        .join(' ')}
                    </span>
                  )}
                  {e.detail && (
                    <details className="mt-0.5">
                      <summary className="cursor-pointer text-muted select-none">Details</summary>
                      <pre className="mt-1 overflow-x-auto whitespace-pre">{e.detail}</pre>
                    </details>
                  )}
                </td>
                {traces.length > 0 && <td className="px-2 py-1 whitespace-nowrap">{e.traceId ?? ''}</td>}
              </tr>
            ))}
            {!shown.length && (
              <tr>
                <td colSpan={traces.length > 0 ? 5 : 4} className="px-2 py-3 text-center font-sans text-muted">
                  No line matches these filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </figure>
  )
}
