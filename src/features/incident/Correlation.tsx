import { useState } from 'react'
import type { IncidentScenario, LogLevel } from '@/domain/content/schema'
import { correlate, type CorrelationSource } from '@/domain/incident/correlate'
import { Card, CardHeader, Select } from '@/ui/primitives'

const SOURCE_LABEL: Record<CorrelationSource, string> = {
  timeline: 'Alert timeline',
  deploy: 'Deployment',
  marker: 'Metric marker',
  log: 'Log',
}

/** Everything seen so far with a time, on one clock, so the learner can line up cause and effect. */
export function Correlation({ scenario, visible }: { scenario: IncidentScenario; visible: ReadonlySet<string> }) {
  const [logs, setLogs] = useState<LogLevel | ''>('')
  const hasLogs = scenario.evidence.some((e) => e.exhibit.kind === 'logs' && visible.has(e.exhibit.id))
  const { ordered, unordered } = correlate(scenario, visible, logs)
  const row = (e: (typeof ordered)[number], i: number) => (
    <tr key={i} className="border-t border-line align-top">
      <td className="px-3 py-1.5 font-mono whitespace-nowrap tabular-nums">{e.at}</td>
      <td className="px-3 py-1.5 whitespace-nowrap text-muted">{SOURCE_LABEL[e.source]}</td>
      <td className="px-3 py-1.5">{e.text}</td>
    </tr>
  )
  return (
    <Card>
      <CardHeader
        title="Correlate events"
        description="The alert timeline, deployments and metric markers you have seen, in clock order. Lines are not ranked or highlighted; deciding which events are related is the exercise."
      />
      {hasLogs && (
        <div className="border-t border-line px-4 py-2 text-[13px]">
          <label className="flex items-center gap-2">
            <span>Include log lines</span>
            <Select
              className="w-auto py-0.5 text-[13px]"
              value={logs}
              onChange={(e) => setLogs(e.target.value as LogLevel | '')}
            >
              <option value="">None</option>
              <option value="WARN">WARN and above</option>
              <option value="ERROR">ERROR and above</option>
              <option value="INFO">INFO and above</option>
            </Select>
          </label>
        </div>
      )}
      <div
        className="overflow-x-auto border-t border-line"
        tabIndex={0}
        role="region"
        aria-label="Correlated events, scrollable"
      >
        <table className="w-full border-collapse text-[13px]">
          <caption className="sr-only">Events in clock order</caption>
          <thead className="bg-surface-2 text-left text-xs text-muted">
            <tr>
              <th scope="col" className="px-3 py-1 font-medium">
                Time
              </th>
              <th scope="col" className="px-3 py-1 font-medium">
                Source
              </th>
              <th scope="col" className="px-3 py-1 font-medium">
                Event
              </th>
            </tr>
          </thead>
          <tbody>{ordered.map(row)}</tbody>
        </table>
      </div>
      {unordered.length > 0 && (
        <div className="border-t border-line px-4 py-3">
          <p className="mb-1 text-[13px] font-medium">Events on another day or axis (not placed on the clock)</p>
          <table className="w-full border-collapse text-[13px]">
            <caption className="sr-only">Events not placed on the clock</caption>
            <tbody>{unordered.map(row)}</tbody>
          </table>
        </div>
      )}
    </Card>
  )
}
