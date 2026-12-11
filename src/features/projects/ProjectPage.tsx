import { useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { deleteProject, flushWrites, recordEvents, saveProject, useApp, useContent, useDerived } from '@/app/store'
import { hasIndependentEvidence, hasIndependentSuccess } from '@/domain/concepts/evidence'
import { projectBlock } from '@/domain/projects/plan'
import { ASSISTANCE_LEVELS, stageOrder, type AssistanceLevel, type Project } from '@/domain/content/project'
import { newId, now } from '@/domain/clock'
import {
  finishProject,
  ProjectError,
  projectEvent,
  projectProgress,
  reopenProject,
  setRepositoryUrl,
  stageState,
  startProject,
} from '@/domain/projects/workspace'
import type { ProjectWorkspace } from '@/domain/types'
import { formatDateTime } from '@/ui/labels'
import { RichText } from '@/ui/RichText'
import { cn } from '@/ui/cn'
import { Badge, Button, Callout, Card, EmptyState, Field, Input, PageHeader, Textarea } from '@/ui/primitives'
import { ReviewLine } from '@/features/explorer/ComparisonPages'
import { hoursLabel, PROJECT_LANGUAGE_LABEL, PROJECT_LEVEL_LABEL, STAGE_STATUS_LABEL } from './labels'
import { AcceptanceView, RecordsView, ReviewView, SetupView, StageView, type Apply } from './ProjectPanels'
import { AssessmentView } from './ReviewWorkbench'

const VIEWS = [
  { id: 'overview', label: 'Overview' },
  { id: 'setup', label: 'Setup and downloads' },
  { id: 'stages', label: 'Stages' },
  { id: 'acceptance', label: 'Acceptance' },
  { id: 'records', label: 'Test runs and records' },
  { id: 'review', label: 'Review and interview' },
  { id: 'assessment', label: 'Independent assessment' },
] as const
type View = (typeof VIEWS)[number]['id']
/** Views that only make sense once the learner has a workspace. */
const NEEDS_WORKSPACE: ReadonlySet<View> = new Set(['records', 'review'])

const ASSISTANCE: Record<AssistanceLevel, { label: string; text: string }> = {
  guided: { label: 'Guided', text: 'Step-by-step guidance is open in each stage; hints are there when you want them.' },
  independent: { label: 'Independent', text: 'Guidance is folded away and hints are revealed one at a time. The usual choice.' },
  challenge: { label: 'Challenge', text: 'As independent, and you also take on the extension challenges. Try not to open guidance at all.' },
}

export function ProjectPage() {
  const { id = '' } = useParams()
  const content = useContent()
  const project = content.projectById.get(id)
  if (!project) {
    return (
      <EmptyState title="Project not found" action={<Link to="/projects">All projects</Link>}>
        There is no project with the id “{id}”.
      </EmptyState>
    )
  }
  return <ProjectBody project={project} />
}

function ProjectBody({ project }: { project: Project }) {
  const content = useContent()
  const ws = useApp((s) => s.projects[project.id])
  const attempts = useApp((s) => s.attempts)
  const [params, setParams] = useSearchParams()
  const stageParam = params.get('stage')
  const stage = project.stages.find((s) => s.id === stageParam)
  const requested = (params.get('view') ?? (stage ? 'stages' : 'overview')) as View
  const view: View = VIEWS.some((v) => v.id === requested) && !(NEEDS_WORKSPACE.has(requested) && !ws) ? requested : 'overview'
  const order = useMemo(() => {
    const result = stageOrder(project.stages)
    const ids = 'order' in result ? result.order : project.stages.map((s) => s.id)
    return ids.flatMap((sid) => project.stages.filter((s) => s.id === sid))
  }, [project])
  const current = stage ?? order.find((s) => !s.optional) ?? order[0]!
  const answered = useMemo(() => {
    const ids = new Set([...project.stages.flatMap((s) => s.questions), ...project.assessment.map((a) => a.ref.id)])
    return new Set(attempts.filter((a) => ids.has(a.itemId)).map((a) => a.itemId))
  }, [attempts, project])

  const apply: Apply = (change, events = [], typing = false) => {
    const latest = useApp.getState().projects[project.id]
    if (!latest) return
    saveProject(change(latest))
    if (!typing) flushWrites()
    if (events.length) recordEvents(events.map((e) => projectEvent(e.type, project.id, newId(), now(), e.stageId)))
  }

  const go = (next: View, stageId?: string) => {
    const p = new URLSearchParams()
    if (next !== 'overview') p.set('view', next)
    if (stageId) p.set('stage', stageId)
    setParams(p)
  }

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader
        title={project.title}
        description={<RichText text={project.summary} inline />}
        actions={
          <Link to="/projects" className="text-sm underline underline-offset-2">
            All projects
          </Link>
        }
      />
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {project.review.status === 'draft' && <Badge tone="warn">Draft content</Badge>}
        <Badge>{PROJECT_LEVEL_LABEL[project.level]}</Badge>
        <Badge>{PROJECT_LANGUAGE_LABEL[project.language]}</Badge>
        <span className="text-muted">
          {project.technologies.join(', ')} · {hoursLabel(project.hours)}
        </span>
      </div>

      <nav aria-label="Project sections" className="flex flex-wrap gap-1 border-b border-line">
        {VIEWS.filter((v) => ws || !NEEDS_WORKSPACE.has(v.id)).map((v) => (
          <Link
            key={v.id}
            to={v.id === 'overview' ? '?' : `?view=${v.id}`}
            aria-current={view === v.id ? 'page' : undefined}
            className={cn(
              '-mb-px border-b-2 px-3 py-2 text-[13px] font-medium',
              view === v.id ? 'border-accent text-fg' : 'border-transparent text-muted hover:text-fg',
            )}
          >
            {v.label}
          </Link>
        ))}
      </nav>

      {view === 'overview' && <Overview project={project} ws={ws} apply={apply} go={go} answered={answered} />}
      {view === 'setup' && <SetupView project={project} ws={ws} apply={apply} />}
      {view === 'stages' && (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-[14rem_minmax(0,1fr)]">
          <nav aria-label="Stages">
            <ol className="space-y-1">
              {order.map((s, i) => {
                const status = ws ? stageState(ws, s.id).status : 'not-started'
                return (
                  <li key={s.id}>
                    <Link
                      to={`?stage=${s.id}`}
                      aria-current={s.id === current.id ? 'step' : undefined}
                      className={cn('block rounded-md px-2.5 py-2 text-[13px]', s.id === current.id ? 'bg-surface-2 font-medium' : 'hover:bg-surface-2')}
                    >
                      <span className="text-muted">{i + 1}. </span>
                      {s.title}
                      <span className="block text-xs text-muted">
                        {s.optional ? 'Optional · ' : ''}
                        {STAGE_STATUS_LABEL[status]}
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ol>
          </nav>
          <StageView key={current.id} project={project} stage={current} ws={ws} apply={apply} content={content} answered={answered} />
        </div>
      )}
      {view === 'acceptance' && <AcceptanceView project={project} ws={ws} apply={apply} />}
      {view === 'records' && ws && <RecordsView project={project} ws={ws} apply={apply} />}
      {view === 'review' && ws && <ReviewView project={project} ws={ws} apply={apply} />}
      {view === 'assessment' && <AssessmentView project={project} content={content} answered={answered} />}
    </div>
  )
}

function Overview({
  project,
  ws,
  apply,
  go,
  answered,
}: {
  project: Project
  ws: ProjectWorkspace | undefined
  apply: Apply
  go: (v: View, stage?: string) => void
  answered: ReadonlySet<string>
}) {
  const content = useContent()
  const concept = (id: string) => content.knowledgeById.get(id)
  const assessed = project.assessment.filter((a) => answered.has(a.ref.id)).length
  return (
    <div className="space-y-4">
      <WorkspaceCard project={project} ws={ws} apply={apply} go={go} />
      <Card className="space-y-2 p-5">
        <h2 className="text-base font-semibold">Three different things this page shows</h2>
        <dl className="space-y-2 text-[13px]">
          <div>
            <dt className="font-medium">The Academy's reference, tested by its own runs</dt>
            <dd className="text-muted">The supplied starter and reference were built and tested by the Academy's verification command, and again in CI on Ubuntu whenever project files change. That says nothing about your code.</dd>
          </div>
          <div>
            <dt className="font-medium">Your implementation, as you report it</dt>
            <dd className="text-muted">Stages, acceptance results, test runs and experiments are your reports. The Academy cannot see your code and verifies none of it.</dd>
          </div>
          <div>
            <dt className="font-medium">Your knowledge, tested away from your code</dt>
            <dd className="text-muted">
              Only answers to questions, exercises, designs and incidents count as evidence. {assessed} of {project.assessment.length} items of this project's{' '}
              <button type="button" className="text-accent underline underline-offset-2" onClick={() => go('assessment')}>
                independent assessment
              </button>{' '}
              attempted.
            </dd>
          </div>
        </dl>
      </Card>
      <Card className="space-y-3 p-5">
        <h2 className="text-base font-semibold">Why this project</h2>
        <RichText text={project.purpose} className="text-sm" />
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <h3 className="text-sm font-semibold">What you practise</h3>
            <ul className="list-disc pl-5 text-[13px] [overflow-wrap:anywhere]">
              {project.objectives.map((o) => {
                const c = concept(o.concept)
                const text = c?.objectives.find((x) => x.id === o.objective)?.text
                return (
                  <li key={`${o.concept}/${o.objective}`}>
                    <Link to={`/concepts/${o.concept}`} className="text-accent underline underline-offset-2">
                      {c?.title ?? o.concept}
                    </Link>
                    {text && <span className="text-muted">: {text}</span>}
                  </li>
                )
              })}
            </ul>
          </div>
          {project.prerequisites.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold">Know these first</h3>
              <ul className="list-disc pl-5 text-[13px] [overflow-wrap:anywhere]">
                {project.prerequisites.map((p) => (
                  <li key={p}>
                    <Link to={`/concepts/${p}`} className="text-accent underline underline-offset-2">
                      {concept(p)?.title ?? p}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </Card>
      <Card className="space-y-3 p-5">
        <h2 className="text-base font-semibold">Requirements</h2>
        {(
          [
            ['Functional', project.requirements.functional],
            ['Non-functional', project.requirements.nonFunctional],
            ['Invariants', project.invariants],
          ] as const
        )
          .filter(([, list]) => list.length)
          .map(([title, list]) => (
            <div key={title}>
              <h3 className="text-sm font-semibold">{title}</h3>
              <ul className="space-y-1 text-[13px]">
                {list.map((r) => (
                  <li key={r.id}>
                    <code className="mr-1.5 text-xs text-muted">{r.id}</code>
                    <RichText text={r.text} inline />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        {project.requirements.exclusions.length > 0 && (
          <div>
            <h3 className="text-sm font-semibold">Out of scope</h3>
            <ul className="list-disc pl-5 text-[13px] [overflow-wrap:anywhere]">
              {project.requirements.exclusions.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </div>
        )}
        {project.assumptions.length > 0 && (
          <div>
            <h3 className="text-sm font-semibold">Assumptions</h3>
            <ul className="list-disc pl-5 text-[13px] [overflow-wrap:anywhere]">
              {project.assumptions.map((x) => (
                <li key={x}>
                  <RichText text={x} inline />
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>
      {project.challenges.length > 0 && (
        <Card className="space-y-2 p-5">
          <h2 className="text-base font-semibold">Extension challenges</h2>
          <p className="text-[13px] text-muted">Optional, after the stages. No tests are supplied for them.</p>
          <ul className="list-disc space-y-1 pl-5 text-[13px]">
            {project.challenges.map((c) => (
              <li key={c.id}>
                <RichText text={c.text} inline />
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card className="space-y-2 p-5">
        <h2 className="text-base font-semibold">Limitations</h2>
        <ul className="list-disc space-y-1 pl-5 text-[13px]">
          {project.limitations.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
        <ReviewLine review={project.review} />
      </Card>
    </div>
  )
}

function WorkspaceCard({ project, ws, apply, go }: { project: Project; ws: ProjectWorkspace | undefined; apply: Apply; go: (v: View, stage?: string) => void }) {
  const content = useContent()
  const derived = useDerived()
  const history = useApp((s) => s.attempts)
  const attempted = useMemo(() => new Set(history.map((a) => a.itemId)), [history])
  const [assistance, setAssistance] = useState<AssistanceLevel>('independent')
  const [repo, setRepo] = useState(ws?.repositoryUrl ?? '')
  const [limitations, setLimitations] = useState(ws?.limitations ?? '')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const guard = (f: () => void) => {
    try {
      f()
      setError(null)
    } catch (e) {
      if (e instanceof ProjectError) setError(e.message)
      else throw e
    }
  }

  if (!ws) {
    return (
      <Card className="space-y-3 p-5">
        <h2 className="text-base font-semibold">Start the project</h2>
        <p className="text-[13px] text-muted">
          Starting creates a workspace on this device for your progress, test runs, decisions and notes. Choose how much help
          you want; you can change it later.
        </p>
        <fieldset className="space-y-2">
          <legend className="text-[13px] font-medium">Assistance</legend>
          {ASSISTANCE_LEVELS.map((a) => (
            <label key={a} className="flex cursor-pointer items-start gap-2.5 text-sm">
              <input type="radio" name="assistance" className="mt-1" checked={assistance === a} onChange={() => setAssistance(a)} />
              <span>
                <span className="font-medium">{ASSISTANCE[a].label}.</span> <span className="text-muted">{ASSISTANCE[a].text}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <Button
          variant="primary"
          onClick={() => {
            const at = now()
            saveProject(startProject(project, assistance, at))
            flushWrites()
            recordEvents([projectEvent('project-started', project.id, newId(), at)])
            go('setup')
          }}
        >
          Start the project
        </Button>
      </Card>
    )
  }

  const p = projectProgress(project, ws)
  const tried = [...new Set(project.objectives.map((o) => o.concept))].filter((c) => {
    const e = derived.conceptEvidence.get(c)
    return hasIndependentEvidence(e) && !hasIndependentSuccess(e)
  })
  const assessed = project.assessment.filter((a) => attempted.has(a.ref.id)).length
  const next = projectBlock(project, ws)
  const firstOpen = project.stages.find((s) => !s.optional && !['implementation-reported', 'self-review-recorded', 'finished'].includes(stageState(ws, s.id).status))
  return (
    <Card className="space-y-3 p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-base font-semibold">Your workspace</h2>
        <Badge tone={ws.finishedAt ? 'ok' : 'accent'}>{ws.finishedAt ? `Finished ${formatDateTime(ws.finishedAt)} (your report)` : 'In progress'}</Badge>
        <span className="text-xs text-muted">
          Started {formatDateTime(ws.startedAt)} · starter {ws.templateVersion} · {ASSISTANCE[ws.assistance].label.toLowerCase()}
        </span>
      </div>
      {p.outdated && (
        <Callout tone="warn">
          The project specification has changed since you started (revision {ws.projectRev} to {project.rev}). Your records are
          kept; check the stages and acceptance criteria for changes.
        </Callout>
      )}
      <dl className="grid gap-2 text-[13px] sm:grid-cols-2">
        <div>
          <dt className="text-muted">Stages you reported implemented</dt>
          <dd className="font-medium">
            {p.stages.implemented} of {p.stages.required}
          </dd>
        </div>
        <div>
          <dt className="text-muted">Acceptance criteria you reported</dt>
          <dd className="font-medium">
            {p.acceptance['reported-met']} met, {p.acceptance['reported-unmet']} not met, {p.acceptance['not-applicable']} not applicable,{' '}
            {p.acceptance.unchecked} not checked
          </dd>
        </div>
        <div>
          <dt className="text-muted">Requirements not yet covered by your reports</dt>
          <dd className="font-medium">{p.unresolved.length ? p.unresolved.join(', ') : 'None'}</dd>
        </div>
        <div>
          <dt className="text-muted">Records</dt>
          <dd className="font-medium">
            {p.testReports} test runs, {p.observations} observations, {ws.decisions.length} decisions, {p.openFindings} open findings
          </dd>
        </div>
      </dl>
      <dl className="grid gap-2 border-t border-line pt-3 text-[13px] sm:grid-cols-2">
        <div>
          <dt className="text-muted">Concepts of this project you answered, not yet correctly</dt>
          <dd className="font-medium">
            {tried.length
              ? tried.map((c, i) => (
                  <span key={c}>
                    {i > 0 && ', '}
                    <Link to={`/concepts/${c}`} className="text-accent underline underline-offset-2">
                      {content.knowledgeById.get(c)?.title ?? c}
                    </Link>
                  </span>
                ))
              : 'None'}
          </dd>
        </div>
        <div>
          <dt className="text-muted">Independent assessment items you have attempted</dt>
          <dd className="font-medium">
            {assessed} of {project.assessment.length}
          </dd>
        </div>
        {next && (
          <div className="sm:col-span-2">
            <dt className="text-muted">A suggested next step</dt>
            <dd>
              <Link to={next.route} className="font-medium text-accent underline underline-offset-2">
                {next.title}
              </Link>
              <span className="text-muted"> · {next.reason}</span>
            </dd>
          </div>
        )}
      </dl>
      <p className="text-xs text-muted">
        All of this is your own report. The Academy has not seen or checked your implementation, and none of it, time spent or boxes ticked, is evidence of
        engineering competence. Leaving a project and coming back later loses nothing.
      </p>
      <div className="flex flex-wrap gap-2">
        {firstOpen && !ws.finishedAt && (
          <Button size="sm" variant="primary" onClick={() => go('stages', firstOpen.id)}>
            Continue: {firstOpen.title}
          </Button>
        )}
        <Button size="sm" onClick={() => go('setup')}>
          Setup and downloads
        </Button>
      </div>
      <div className="grid gap-3 border-t border-line pt-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <Field label="Your repository (optional)" hint="Kept as text so you can find it again. The Academy never opens or reads it; never include credentials.">
          <Input value={repo} maxLength={500} placeholder="https://…" onChange={(e) => setRepo(e.target.value)} />
        </Field>
        <Button size="sm" onClick={() => guard(() => apply((w) => setRepositoryUrl(w, repo, now())))}>
          Save the address
        </Button>
      </div>
      {ws.repositoryUrl && (
        <p className="text-[13px]">
          <a href={ws.repositoryUrl} target="_blank" rel="noreferrer noopener" className="text-accent underline underline-offset-2">
            {ws.repositoryUrl}
          </a>
        </p>
      )}
      <div className="space-y-2 border-t border-line pt-3">
        {ws.finishedAt ? (
          <>
            {ws.limitations && <p className="text-[13px] whitespace-pre-wrap">Left unresolved: {ws.limitations}</p>}
            <Button size="sm" onClick={() => apply((w) => reopenProject(w, now()))}>
              Reopen the project
            </Button>
          </>
        ) : (
          <>
            <Field label="What you leave unresolved" hint="Finishing with open items is fine; say what they are.">
              <Textarea rows={2} maxLength={20_000} value={limitations} onChange={(e) => setLimitations(e.target.value)} />
            </Field>
            <Button size="sm" onClick={() => guard(() => apply((w) => finishProject(w, limitations, now()), [{ type: 'project-finished' }]))}>
              Mark the project finished
            </Button>
          </>
        )}
      </div>
      {error && (
        <p role="alert" className="text-[13px] text-bad">
          {error}
        </p>
      )}
      <div className="border-t border-line pt-3">
        {confirmDelete ? (
          <div className="flex flex-wrap items-center gap-2 text-[13px]">
            <span>Delete this workspace and its records? Your learning history (events and answers) is kept.</span>
            <Button size="sm" variant="danger" onClick={() => deleteProject(project.id)}>
              Delete the workspace
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>
              Cancel
            </Button>
          </div>
        ) : (
          <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(true)}>
            Delete the workspace…
          </Button>
        )}
      </div>
    </Card>
  )
}
