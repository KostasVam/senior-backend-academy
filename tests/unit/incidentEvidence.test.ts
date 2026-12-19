/** Evidence workbench: log filtering and metric windows. */
import { describe, expect, it } from 'vitest'
import { ExhibitSchema } from '@/domain/content/schema'
import {
  clockKey,
  EMPTY_LOG_FILTER,
  filterLogs,
  windowSeries,
  type LogEntry,
  type SeriesExhibit,
} from '@/domain/incident/evidence'

const logs: LogEntry[] = [
  {
    at: '14:02:07.500',
    service: 'orders',
    level: 'ERROR',
    message: 'Timeout calling payments',
    traceId: 't-1',
    attrs: { route: '/checkout' },
  },
  { at: '14:01', service: 'payments', level: 'INFO', message: 'Started' },
  {
    at: '14:02:07',
    service: 'orders',
    level: 'WARN',
    message: 'Retrying',
    traceId: 't-1',
    detail: 'java.net.SocketTimeoutException: Read timed out',
  },
  { at: '14:03:10.1', service: 'payments', level: 'DEBUG', message: 'Pool size 10' },
]
const f = (patch: Partial<typeof EMPTY_LOG_FILTER>) => ({ ...EMPTY_LOG_FILTER, ...patch })

describe('log filtering', () => {
  it('pads times to one precision, so they sort and compare as written', () => {
    expect(clockKey('14:01')).toBe('14:01:00.000')
    expect(clockKey('14:02:07')).toBe('14:02:07.000')
    expect(clockKey('14:03:10.1')).toBe('14:03:10.100')
    expect(filterLogs(logs, EMPTY_LOG_FILTER).map((e) => e.at)).toEqual([
      '14:01',
      '14:02:07',
      '14:02:07.500',
      '14:03:10.1',
    ])
  })

  it('filters by service, minimum severity and trace id', () => {
    expect(filterLogs(logs, f({ service: 'payments' })).map((e) => e.message)).toEqual(['Started', 'Pool size 10'])
    expect(filterLogs(logs, f({ minLevel: 'WARN' })).map((e) => e.level)).toEqual(['WARN', 'ERROR'])
    expect(filterLogs(logs, f({ traceId: 't-1' }))).toHaveLength(2)
  })

  it('matches text in the message, the detail and key=value attributes, ignoring case', () => {
    expect(filterLogs(logs, f({ text: 'sockettimeout' })).map((e) => e.message)).toEqual(['Retrying'])
    expect(filterLogs(logs, f({ text: 'route=/checkout' })).map((e) => e.message)).toEqual(['Timeout calling payments'])
  })

  it('treats a bound written to the minute or second as covering that whole minute or second', () => {
    expect(filterLogs(logs, f({ from: '14:02', to: '14:02' }))).toHaveLength(2)
    expect(filterLogs(logs, f({ to: '14:02:07' }))).toHaveLength(3)
    expect(filterLogs(logs, f({ from: '14:02:08' })).map((e) => e.at)).toEqual(['14:03:10.1'])
    // A malformed bound is ignored rather than hiding everything.
    expect(filterLogs(logs, f({ from: '2pm' }))).toHaveLength(4)
  })
})

describe('metric windows and the exhibit schema', () => {
  const series: SeriesExhibit = {
    id: 'p99',
    kind: 'series',
    xLabel: 'minutes since 14:00',
    unit: 'ms',
    measure: 'percentile',
    series: [
      {
        name: 'p99',
        points: [
          [0, 120],
          [5, 130],
          [10, 900],
          [15, 140],
        ],
      },
    ],
    markers: [
      { x: 9, label: 'v2.4 rolled out', kind: 'deploy' },
      { x: 14, label: 'rolled back', kind: 'deploy' },
    ],
    thresholds: [{ y: 500, label: 'SLO' }],
  }

  it('keeps only points and markers inside the window, values unchanged', () => {
    const w = windowSeries(series, 5, 10)
    expect(w.series[0]!.points).toEqual([
      [5, 130],
      [10, 900],
    ])
    expect(w.markers).toEqual([{ x: 9, label: 'v2.4 rolled out', kind: 'deploy' }])
    expect(w.thresholds).toEqual(series.thresholds)
  })

  it('accepts structured logs, metric semantics and simulated commands, and rejects malformed times', () => {
    expect(ExhibitSchema.safeParse(series).success).toBe(true)
    const log = { id: 'app', kind: 'logs', source: 'application', command: 'kubectl logs deploy/orders', entries: logs }
    expect(ExhibitSchema.safeParse(log).success).toBe(true)
    expect(ExhibitSchema.safeParse({ ...log, entries: [{ ...logs[0], at: '2:07pm' }] }).success).toBe(false)
    expect(ExhibitSchema.safeParse({ ...series, measure: 'average-of-p99s' }).success).toBe(false)
  })
})
