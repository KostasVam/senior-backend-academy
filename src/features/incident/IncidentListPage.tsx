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
        title="Production Incident Lab"
        description="A production alert fires. Keep hypotheses in a notebook, choose which evidence to gather within a time budget, commit your own diagnosis, then mitigate, verify recovery, choose a permanent fix and write a blameless postmortem. All systems, services, evidence and data are fictional, and nothing is executed."
      />
      <p className="text-[13px] text-muted">
        Every incident uses the full investigation workflow. {content.incidents.filter((i) => i.lab).length} enriched
        incidents also have structured logs and annotated metrics, evidence from after the mitigation, common starting
        hypotheses, evidence that points the wrong way, and their own review criteria and postmortem points; the others
        use general criteria.
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        {content.incidents.map((inc) => {
          const active = Object.values(sessions).some(
            (s) => s.mode === 'incident' && s.status === 'active' && s.itemIds[0] === inc.id,
          )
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
                {inc.lab && <Badge tone="accent">Enriched evidence</Badge>}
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
      <p className="text-xs text-muted">
        Titles name the technology area, not the cause. Scoring is explained on the{' '}
        <Link className="underline" to="/analytics/scoring">
          How scores work
        </Link>{' '}
        page.
      </p>
    </div>
  )
}
