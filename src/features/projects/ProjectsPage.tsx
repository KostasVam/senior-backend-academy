import { Link } from 'react-router'
import { useApp, useMeta } from '@/app/store'
import { workspaceStatus } from '@/domain/projects/workspace'
import { RichText } from '@/ui/RichText'
import { Badge, Card, CardHeader, Callout, EmptyState, PageHeader } from '@/ui/primitives'
import { hoursLabel, PROJECT_LANGUAGE_LABEL, PROJECT_LEVEL_LABEL } from './labels'

const STATUS_LABEL = { 'not-started': 'Not started', 'in-progress': 'In progress', finished: 'Finished (your report)' } as const

export function ProjectsPage() {
  const content = useMeta()
  const workspaces = useApp((s) => s.projects)
  const levels = [1, 2, 3] as const
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader
        title="Engineering Projects"
        description="Build complete systems in your own development environment: download a starter, work through the stages, run the acceptance tests yourself and record what you did, decided and observed."
      />
      <Callout title="What the Academy can and cannot see">
        The work happens on your machine, with your own toolchain. The Academy never sees your code and never contacts
        your repository. What you record here is your own report and notes: it is not graded, verified or counted as
        evidence of knowledge. Knowledge is measured as before, by the review questions each stage links to.
      </Callout>
      {content.projects.length === 0 && <EmptyState title="No projects yet" />}
      {levels.map((level) => {
        const list = content.projects.filter((p) => p.level === level)
        if (!list.length) return null
        return (
          <Card key={level}>
            <CardHeader title={PROJECT_LEVEL_LABEL[level]} />
            <ul className="divide-y divide-line">
              {list.map((p) => {
                const status = workspaceStatus(workspaces[p.id])
                return (
                  <li key={p.id} className="space-y-1 p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link to={`/projects/${p.id}`} className="font-medium underline-offset-2 hover:underline">
                        {p.title}
                      </Link>
                      {p.review.status === 'draft' && <Badge tone="warn">Draft content</Badge>}
                      {status !== 'not-started' && <Badge tone={status === 'finished' ? 'ok' : 'accent'}>{STATUS_LABEL[status]}</Badge>}
                    </div>
                    <p className="text-sm text-muted">
                      <RichText text={p.summary} inline />
                    </p>
                    <p className="text-xs text-muted">
                      {PROJECT_LANGUAGE_LABEL[p.language]} · {p.technologies.join(', ')} · {hoursLabel(p.hours)} ·{' '}
                      {p.stages.filter((s) => !s.optional).length} stages
                    </p>
                  </li>
                )
              })}
            </ul>
          </Card>
        )
      })}
    </div>
  )
}
