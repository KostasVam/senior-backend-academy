/**
 * Evidence workbench helpers: filtering synthetic logs and windowing metric series. Nothing here
 * interprets evidence; it only narrows what the learner looks at.
 */
import { LOG_LEVELS, type Exhibit, type LogLevel, type MetricMeasure } from '@/domain/content/schema'

export type LogExhibit = Extract<Exhibit, { kind: 'logs' }>
export type LogEntry = LogExhibit['entries'][number]
export type SeriesExhibit = Extract<Exhibit, { kind: 'series' }>

/** A clock time padded to HH:MM:SS.mmm, so times compare as strings whatever precision they were written with. */
export function clockKey(at: string): string {
  const [hm = '', rest = ''] = [at.slice(0, 5), at.slice(6)]
  const [sec = '00', ms = '000'] = rest ? rest.split('.') : []
  return `${hm}:${sec.padEnd(2, '0')}.${ms.padEnd(3, '0')}`
}

const CLOCK = /^\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?$/
export const isClockTime = (s: string) => CLOCK.test(s)

export interface LogFilter {
  /** Case-insensitive text matched against the message, the detail and the attributes. */
  text: string
  service: string
  /** Only entries at this level or above; empty for all. */
  minLevel: LogLevel | ''
  traceId: string
  /** Inclusive bounds; empty or malformed bounds are ignored. */
  from: string
  to: string
}

export const EMPTY_LOG_FILTER: LogFilter = { text: '', service: '', minLevel: '', traceId: '', from: '', to: '' }

const levelRank = (l: LogLevel) => LOG_LEVELS.indexOf(l)

/** The entries that pass the filter, in time order (stable for equal times). */
export function filterLogs(entries: readonly LogEntry[], f: LogFilter): LogEntry[] {
  const text = f.text.trim().toLowerCase()
  const from = isClockTime(f.from.trim()) ? clockKey(f.from.trim()) : ''
  // An upper bound written to the minute or second includes everything inside that minute or second.
  const toRaw = f.to.trim()
  const to = isClockTime(toRaw) ? clockKey(toRaw).slice(0, toRaw.length) + '￿' : ''
  return entries
    .map((e, i) => ({ e, i, key: clockKey(e.at) }))
    .filter(({ e, key }) => {
      if (f.service && e.service !== f.service) return false
      if (f.minLevel && levelRank(e.level) < levelRank(f.minLevel)) return false
      if (f.traceId && e.traceId !== f.traceId) return false
      if (from && key < from) return false
      if (to && key > to) return false
      if (text) {
        const attrs = Object.entries(e.attrs ?? {}).map(([k, v]) => `${k}=${v}`)
        const hay = [e.message, e.detail ?? '', ...attrs].join('\n').toLowerCase()
        if (!hay.includes(text)) return false
      }
      return true
    })
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : a.i - b.i))
    .map(({ e }) => e)
}

/** The distinct values of one field, sorted, for filter menus. */
export const distinct = (entries: readonly LogEntry[], pick: (e: LogEntry) => string | undefined): string[] =>
  [...new Set(entries.map(pick).filter((v): v is string => Boolean(v)))].sort()

/** The series restricted to x in [from, to]; markers outside the window are dropped. */
export function windowSeries(exhibit: SeriesExhibit, from: number, to: number): SeriesExhibit {
  const inside = (x: number) => x >= from && x <= to
  return {
    ...exhibit,
    series: exhibit.series.map((s) => ({ ...s, points: s.points.filter((p) => inside(p[0])) })),
    ...(exhibit.markers ? { markers: exhibit.markers.filter((m) => inside(m.x)) } : {}),
  }
}

/** How each kind of measure may be read. Shown beside the chart. */
export const MEASURE_NOTE: Record<MetricMeasure, string> = {
  count: 'A count of events in each interval. Compare intervals of equal length only.',
  rate: 'A rate: events per unit of time, averaged over each interval. Short spikes inside an interval are smoothed away.',
  percentage: 'A percentage of a whole. Check what the whole is before comparing two percentages.',
  duration: 'A duration measured per interval, as stated in the description.',
  percentile:
    'A latency percentile per interval. Percentiles from different instances or intervals cannot be averaged into a valid combined percentile.',
  gauge: 'A gauge: the value sampled at each point in time, not a total over the interval.',
  counter: 'A cumulative counter: it only grows (or resets on restart). The slope, not the level, is the rate.',
}

export const MEASURE_LABEL: Record<MetricMeasure, string> = {
  count: 'Count',
  rate: 'Rate',
  percentage: 'Percentage',
  duration: 'Duration',
  percentile: 'Percentile',
  gauge: 'Gauge',
  counter: 'Cumulative counter',
}
