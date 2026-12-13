import { useState } from 'react'
import { useNavigate } from 'react-router'
import { withFromToday } from '@/domain/guided/next'
import type { PlanActivity } from '@/domain/plan/daily'
import { resourceRoute } from '@/domain/content/resources'
import { useRunTarget } from '../concepts/useConceptActions'
import { startPractice, startWeakness } from '../session/create'

/** Starts what a planned activity points to. */
export function useStartActivity() {
  const navigate = useNavigate()
  const { run, error } = useRunTarget('today')
  const [own, setOwn] = useState<string | null>(null)
  const start = (a: PlanActivity) => {
    setOwn(null)
    const t = a.target
    if (t.kind === 'reviews') {
      const r = startWeakness(t.count)
      if (r.ok) navigate(withFromToday(`/session/${r.session.id}`))
      else setOwn(r.reason)
    } else if (t.kind === 'module') {
      const r = startPractice(
        { module: t.module, subtopic: t.subtopic, count: t.count, includeOpen: false },
        'immediate',
      )
      if (r.ok) navigate(withFromToday(`/session/${r.session.id}`))
      else setOwn(r.reason)
    } else if (t.kind === 'mock') navigate('/interviews')
    else if (t.kind === 'project') navigate(t.route)
    else if (t.kind === 'resource') {
      // A study-plan resource opens its own page, where its own player records any attempt.
      const route = resourceRoute(t.ref)
      if (route) navigate(withFromToday(route))
      else setOwn('This activity can no longer be opened.')
    } else run(t, a.title)
  }
  return { start, error: own ?? error }
}
