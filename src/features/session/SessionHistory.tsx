import { deleteSession, useApp } from '@/app/store'
import type { StudyMode } from '@/domain/types'
import { formatDateTime } from '@/ui/labels'
import { Badge, ButtonLink, Card, CardHeader } from '@/ui/primitives'

/** Past and active sessions of one mode. */
export function SessionHistory({
  mode,
  title = 'History',
  routeFor,
}: {
  mode: StudyMode
  title?: string
  routeFor?: (id: string, active: boolean) => string
}) {
  const sessions = useApp((s) => s.sessions)
  const list = Object.values(sessions)
    .filter((s) => s.mode === mode)
    .sort((a, b) => b.startedAt - a.startedAt)
  if (!list.length) return null
  const to = routeFor ?? ((id: string, active: boolean) => (active ? `/session/${id}` : `/session/${id}/report`))
  return (
    <Card>
      <CardHeader title={title} />
      <ul className="divide-y divide-line">
        {list.slice(0, 15).map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-[13px]">
            <span className="min-w-0 flex-1">
              {s.title} <span className="text-muted">· {formatDateTime(s.startedAt)}</span>
            </span>
            {s.status === 'active' && <Badge tone="accent">In progress</Badge>}
            <ButtonLink size="sm" to={to(s.id, s.status === 'active')}>
              {s.status === 'active' ? 'Continue' : 'Report'}
            </ButtonLink>
            {s.status === 'active' && (
              <button type="button" className="text-xs text-muted underline hover:text-fg" onClick={() => deleteSession(s.id)}>
                Discard
              </button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  )
}
