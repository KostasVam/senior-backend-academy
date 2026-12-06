import { useMemo } from 'react'
import { Link } from 'react-router'
import { useApp, useContent } from '@/app/store'
import { moduleDef } from '@/content/curriculum'
import { DIFFICULTY_LABEL, formatDate } from '@/ui/labels'
import { Badge, Card, PageHeader } from '@/ui/primitives'

export function IncidentListPage() {
  const content = useContent()
  const sessions = useApp((s) => s.sessions)
  const attempts = useApp((s) => s.attempts)
  const last = useMemo(() => {
    const m = new Map<string, { score: number; at: number }>()
    for (const a of attempts) {
      if (a.itemKind !== 'incident') continue
      const prev = m.get(a.itemId)
      if (!prev || a.answeredAt > prev.at) m.set(a.itemId, { score: Math.round(a.grading.raw * 100), at: a.answeredAt })
    }
    return m
  }, [attempts])

  return (
    <div className="space-y-5">
      <PageHeader
        title="Incident Simulator"
        description="A production alert fires. Choose which evidence to gather within a time budget, write down your own hypothesis, then pick the root cause, a mitigation and a permanent fix. All systems, services and data are fictional."
      />
      <div className="grid gap-4 md:grid-cols-2">
        {content.incidents.map((inc) => {
          const active = Object.values(sessions).some((s) => s.mode === 'incident' && s.status === 'active' && s.itemIds[0] === inc.id)
          const result = last.get(inc.id)
          return (
            <Card key={inc.id} className="flex flex-col p-4">
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-[15px] font-semibold">
                  <Link to={`/incidents/${inc.id}`} className="hover:underline">
                    {inc.title}
                  </Link>
                </h2>
                {active && <Badge tone="accent">In progress</Badge>}
              </div>
              <div className="mt-3 flex flex-1 flex-wrap items-end gap-1.5 text-xs">
                <Badge>{moduleDef(inc.module).short}</Badge>
                <Badge>{DIFFICULTY_LABEL[inc.difficulty]}</Badge>
                <Badge>{inc.budgetMinutes} min budget</Badge>
                {result && (
                  <span className="ml-auto text-muted">
                    Last run {result.score}/100 · {formatDate(result.at)}
                  </span>
                )}
              </div>
            </Card>
          )
        })}
      </div>
      <p className="text-xs text-muted">Titles name the technology area, not the cause. Scoring is explained on the <Link className="underline" to="/analytics/scoring">How scores work</Link> page.</p>
    </div>
  )
}
