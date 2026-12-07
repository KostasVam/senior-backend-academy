/**
 * Correlation of what the learner has seen on one clock: alert timeline, deployments, metric
 * markers and (optionally) log lines. Only events whose time is a same-day clock time can be
 * ordered; anything else (for example "Yesterday 15:10") is listed apart, in authored order,
 * rather than guessed into place.
 */
import { LOG_LEVELS, type Exhibit, type IncidentScenario, type LogLevel } from '@/domain/content/schema'
import { clockKey, isClockTime } from './evidence'

export type CorrelationSource = 'timeline' | 'deploy' | 'marker' | 'log'

export interface CorrelatedEvent {
  at: string
  source: CorrelationSource
  text: string
  /** The exhibit it came from, when it came from one. */
  exhibitId?: string
}

/** "minutes after 13:50" → the clock time of x minutes after it. Other axes have no clock. */
export function markerClock(xLabel: string, x: number): string | undefined {
  const m = /^minutes after (\d{2}):(\d{2})$/.exec(xLabel.trim())
  if (!m) return undefined
  const total = Math.round((Number(m[1]) * 60 + Number(m[2]) + x) * 60)
  if (total < 0 || total >= 24 * 3600) return undefined
  const hh = String(Math.floor(total / 3600)).padStart(2, '0')
  const mm = String(Math.floor((total % 3600) / 60)).padStart(2, '0')
  const ss = total % 60
  return ss ? `${hh}:${mm}:${String(ss).padStart(2, '0')}` : `${hh}:${mm}`
}

export function correlate(
  scenario: IncidentScenario,
  visible: ReadonlySet<string>,
  logsAtOrAbove: LogLevel | '' = '',
): { ordered: CorrelatedEvent[]; unordered: CorrelatedEvent[] } {
  const events: CorrelatedEvent[] = scenario.timeline.map((t) => ({ at: t.at, source: 'timeline', text: t.text }))
  const exhibits: Exhibit[] = scenario.evidence.map((e) => e.exhibit).filter((x) => visible.has(x.id))
  for (const x of exhibits) {
    if (x.kind === 'deploys') {
      for (const d of x.entries)
        events.push({ at: d.at, source: 'deploy', text: `${d.service} ${d.version}: ${d.summary}`, exhibitId: x.id })
    }
    if (x.kind === 'series') {
      for (const m of x.markers ?? []) {
        events.push({
          at: markerClock(x.xLabel, m.x) ?? `${m.x} (${x.xLabel})`,
          source: 'marker',
          text: `${x.title ?? x.series[0]?.name ?? 'Metric'}: ${m.label}`,
          exhibitId: x.id,
        })
      }
    }
    if (x.kind === 'logs' && logsAtOrAbove) {
      const min = LOG_LEVELS.indexOf(logsAtOrAbove)
      for (const e of x.entries) {
        if (LOG_LEVELS.indexOf(e.level) >= min)
          events.push({ at: e.at, source: 'log', text: `${e.service} ${e.level}: ${e.message}`, exhibitId: x.id })
      }
    }
  }
  const ordered = events
    .map((e, i) => ({ e, i }))
    .filter(({ e }) => isClockTime(e.at))
    .sort((a, b) => {
      const ka = clockKey(a.e.at)
      const kb = clockKey(b.e.at)
      return ka < kb ? -1 : ka > kb ? 1 : a.i - b.i
    })
    .map(({ e }) => e)
  return { ordered, unordered: events.filter((e) => !isClockTime(e.at)) }
}
