import { useState } from 'react'
import { Link } from 'react-router'
import { useApp, useDerived, useMeta } from '@/app/store'
import type { ProjectMeta } from '@/content/meta'
import { PROJECT_DOMAINS } from '@/domain/content/project'
import { hasIndependentSuccess } from '@/domain/concepts/evidence'
import { stageState, workspaceStatus } from '@/domain/projects/workspace'
import type { ProjectWorkspace } from '@/domain/types'
import { RichText } from '@/ui/RichText'
import { Badge, Button, Card, CardHeader, Callout, EmptyState, Field, PageHeader, Select } from '@/ui/primitives'
import { hoursLabel, PROJECT_LANGUAGE_LABEL, PROJECT_LEVEL_LABEL } from './labels'

const STATUS_LABEL = { 'not-started': 'Not started', 'in-progress': 'In progress', finished: 'Finished (your report)' } as const
const DOMAIN_LABEL: Record<(typeof PROJECT_DOMAINS)[number], string> = {
  backend: 'Backend services',
  distributed: 'Distributed systems',
  'event-driven': 'Event-driven systems',
  foundations: 'Foundations',
  maritime: 'Maritime',
  telemetry: 'Telemetry',
  platform: 'Cloud and platform',
}
const EFFORT = {
  short: { label: 'Up to 12 hours', test: (h: ProjectMeta['hours']) => h.max <= 12 },
  medium: { label: '12 to 25 hours', test: (h: ProjectMeta['hours']) => h.max > 12 && h.max <= 25 },
  long: { label: 'More than 25 hours', test: (h: ProjectMeta['hours']) => h.max > 25 },
} as const
const IMPLEMENTED = new Set(['implementation-reported', 'self-review-recorded', 'finished'])

interface Filters {
  level: string
  language: string
  technology: string
  domain: string
  effort: string
  concept: string
  prerequisites: string
  status: string
}
const NONE: Filters = { level: '', language: '', technology: '', domain: '', effort: '', concept: '', prerequisites: '', status: '' }

function reportedStages(p: ProjectMeta, ws: ProjectWorkspace | undefined): string | undefined {
  if (!ws) return undefined
  const required = p.stages.filter((s) => !s.optional)
  const done = required.filter((s) => IMPLEMENTED.has(stageState(ws, s.id).status)).length
  return `${done} of ${required.length} stages reported implemented`
}

export function ProjectsPage() {
  const content = useMeta()
  const derived = useDerived()
  const workspaces = useApp((s) => s.projects)
  const [f, setF] = useState<Filters>(NONE)
  const set = (patch: Partial<Filters>) => setF((old) => ({ ...old, ...patch }))
  const title = (id: string) => content.knowledgeById.get(id)?.title ?? id
  const shown = (id: string) => hasIndependentSuccess(derived.conceptEvidence.get(id))

  const technologies = [...new Set(content.projects.flatMap((p) => p.technologies))].sort()
  const concepts = [...new Set(content.projects.flatMap((p) => p.objectives.map((o) => o.concept)))].sort((a, b) => title(a).localeCompare(title(b)))
  const domains = PROJECT_DOMAINS.filter((d) => content.projects.some((p) => p.domain === d))
  const languages = [...new Set(content.projects.map((p) => p.language))]

  const matches = (p: ProjectMeta) => {
    const status = workspaceStatus(workspaces[p.id])
    return (
      (!f.level || String(p.level) === f.level) &&
      (!f.language || p.language === f.language) &&
      (!f.technology || p.technologies.includes(f.technology)) &&
      (!f.domain || p.domain === f.domain) &&
      (!f.effort || EFFORT[f.effort as keyof typeof EFFORT].test(p.hours)) &&
      (!f.concept || p.objectives.some((o) => o.concept === f.concept)) &&
      (!f.prerequisites || (f.prerequisites === 'ready' ? p.prerequisites.every(shown) : !p.prerequisites.every(shown))) &&
      (!f.status || (f.status === 'started' ? status !== 'not-started' : status === f.status))
    )
  }
  const filtered = content.projects.filter(matches)
  const active = Object.values(f).some(Boolean)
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
      {content.projects.length > 0 && (
        <Card className="p-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <Field label="Level">
              <Select value={f.level} onChange={(e) => set({ level: e.target.value })}>
                <option value="">Any level</option>
                {levels.map((l) => (
                  <option key={l} value={l}>
                    {PROJECT_LEVEL_LABEL[l]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Language">
              <Select value={f.language} onChange={(e) => set({ language: e.target.value })}>
                <option value="">Any language</option>
                {languages.map((l) => (
                  <option key={l} value={l}>
                    {PROJECT_LANGUAGE_LABEL[l]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Technology">
              <Select value={f.technology} onChange={(e) => set({ technology: e.target.value })}>
                <option value="">Any technology</option>
                {technologies.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Domain">
              <Select value={f.domain} onChange={(e) => set({ domain: e.target.value })}>
                <option value="">Any domain</option>
                {domains.map((d) => (
                  <option key={d} value={d}>
                    {DOMAIN_LABEL[d]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Estimated effort">
              <Select value={f.effort} onChange={(e) => set({ effort: e.target.value })}>
                <option value="">Any effort</option>
                {Object.entries(EFFORT).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Concept practised">
              <Select value={f.concept} onChange={(e) => set({ concept: e.target.value })}>
                <option value="">Any concept</option>
                {concepts.map((c) => (
                  <option key={c} value={c}>
                    {title(c)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Prerequisites">
              <Select value={f.prerequisites} onChange={(e) => set({ prerequisites: e.target.value })}>
                <option value="">Any</option>
                <option value="ready">All answered correctly</option>
                <option value="gaps">Some not yet shown</option>
              </Select>
            </Field>
            <Field label="Your projects">
              <Select value={f.status} onChange={(e) => set({ status: e.target.value })}>
                <option value="">All projects</option>
                <option value="started">Started</option>
                <option value="in-progress">In progress</option>
                <option value="finished">Finished (your report)</option>
                <option value="not-started">Not started</option>
              </Select>
            </Field>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted">
            <span role="status">
              {filtered.length} of {content.projects.length} projects. Every project has a starter template to download.
            </span>
            {active && (
              <Button size="sm" variant="ghost" onClick={() => setF(NONE)}>
                Clear filters
              </Button>
            )}
          </div>
        </Card>
      )}
      {content.projects.length === 0 && <EmptyState title="No projects yet" />}
      {content.projects.length > 0 && filtered.length === 0 && <EmptyState title="No project matches these filters" />}
      {levels.map((level) => {
        const list = filtered.filter((p) => p.level === level)
        if (!list.length) return null
        return (
          <Card key={level}>
            <CardHeader title={PROJECT_LEVEL_LABEL[level]} />
            <ul className="divide-y divide-line">
              {list.map((p) => {
                const ws = workspaces[p.id]
                const status = workspaceStatus(ws)
                const progress = reportedStages(p, ws)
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
                      {p.stages.filter((s) => !s.optional).length} stages · {p.assessment.length} independent assessment items
                    </p>
                    {p.prerequisites.length > 0 && (
                      <p className="text-xs text-muted">
                        Know first:{' '}
                        {p.prerequisites.map((c, i) => (
                          <span key={c}>
                            {i > 0 && ', '}
                            <Link to={`/concepts/${c}`} className="underline underline-offset-2">
                              {title(c)}
                            </Link>
                            {shown(c) ? ' (answered correctly)' : ''}
                          </span>
                        ))}
                      </p>
                    )}
                    {progress && <p className="text-xs text-muted">Your report: {progress}.</p>}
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
