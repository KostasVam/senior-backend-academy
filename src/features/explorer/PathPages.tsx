import { Link, useParams } from 'react-router'
import { useMeta, useDerived } from '@/app/store'
import type { MetaIndex } from '@/content/repository'
import type { PathStep, PathStepKind } from '@/domain/content/explorer'
import { nextPathStep, pathProgress, pathReviews, type StepStatus } from '@/domain/concepts/paths'
import { FOUNDATION_DOMAINS } from '@/domain/content/knowledge'
import { SHOWN_STATUS_LABEL } from '@/domain/concepts/states'
import { usePathEvidence } from '@/features/concepts/useConceptActions'
import { RichText } from '@/ui/RichText'
import { Badge, ButtonLink, Card, EmptyState, PageHeader, type Tone } from '@/ui/primitives'
import { ReviewLine } from './ComparisonPages'

const KIND_LABEL: Record<PathStepKind, string> = {
  concept: 'Concept',
  lesson: 'Lesson',
  comparison: 'Comparison',
  visualizer: 'Visualizer',
  question: 'Question',
  exercise: 'Code Lab',
  design: 'Design',
  incident: 'Incident',
  project: 'Project',
}

const STATUS_LABEL: Record<StepStatus, string> = { ...SHOWN_STATUS_LABEL, reading: 'Reading, not evidence' }
const readingLabel = (kind: PathStepKind) =>
  kind === 'visualizer'
    ? 'Guided practice, not evidence'
    : kind === 'project'
      ? 'Built in your environment, not evidence'
      : 'Reading, not evidence'
const STATUS_TONE: Record<StepStatus, Tone> = { shown: 'ok', tried: 'warn', none: 'neutral', reading: 'neutral' }

function stepTarget(step: PathStep, content: MetaIndex): { to: string; title: string } {
  switch (step.kind) {
    case 'concept':
      return { to: `/concepts/${step.ref}`, title: content.knowledgeById.get(step.ref)?.title ?? step.ref }
    case 'lesson':
      return { to: `/lessons/${step.ref}`, title: content.lessonById.get(step.ref)?.title ?? step.ref }
    case 'comparison':
      return {
        to: `/compare/${step.ref}`,
        title: content.comparisons.find((c) => c.id === step.ref)?.title ?? step.ref,
      }
    case 'visualizer':
      return {
        to: `/visualizers/${step.ref}`,
        title: content.visualizers.find((v) => v.id === step.ref)?.title ?? step.ref,
      }
    case 'question':
      return { to: `/question/${step.ref}`, title: content.questionById.get(step.ref)?.title ?? step.ref }
    case 'exercise':
      return { to: `/code/${step.ref}`, title: content.exerciseById.get(step.ref)?.title ?? step.ref }
    case 'design':
      return { to: `/lab/${step.ref}`, title: content.designById.get(step.ref)?.title ?? step.ref }
    case 'incident':
      return { to: `/incidents/${step.ref}`, title: content.incidentById.get(step.ref)?.title ?? step.ref }
    case 'project':
      return { to: `/projects/${step.ref}`, title: content.projectById.get(step.ref)?.title ?? step.ref }
  }
}

/** What kinds of activity a path combines, for the list. */
function pathActivities(steps: readonly PathStep[]): string {
  const count = (k: PathStepKind) => steps.filter((s) => s.kind === k).length
  const parts: [number, string][] = [
    [count('visualizer'), 'simulation'],
    [count('question') + count('exercise'), 'practice item'],
    [count('design'), 'design scenario'],
    [count('incident'), 'incident'],
    [count('project'), 'project'],
  ]
  return parts
    .filter(([n]) => n > 0)
    .map(([n, label]) => `${n} ${label}${n === 1 ? '' : 's'}`)
    .join(' · ')
}

function pathDomains(steps: readonly PathStep[], content: MetaIndex): string[] {
  const ids = new Set<string>()
  for (const s of steps) {
    if (s.kind === 'concept') {
      const d = content.knowledgeById.get(s.ref)?.domain
      if (d) ids.add(d)
    }
  }
  return FOUNDATION_DOMAINS.filter((d) => ids.has(d.id)).map((d) => d.title)
}

export function PathsPage() {
  const content = useMeta()
  const evidence = usePathEvidence()
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader
        title="Knowledge paths"
        description="Routes from computing foundations to a backend skill, across domains: concepts and lessons, simulations to experiment with, independent questions, and where it fits a design scenario or an incident to apply it in. Only answers count as evidence, so reading a step or running a simulation never marks it done."
        actions={<ButtonLink to="/concepts">Concept Explorer</ButtonLink>}
      />
      {content.paths.length === 0 ? (
        <EmptyState title="No knowledge paths yet" />
      ) : (
        <Card>
          <ul className="divide-y divide-line">
            {content.paths.map((p) => {
              const progress = pathProgress(p, evidence)
              return (
                <li key={p.id} className="space-y-1 p-4">
                  <Link to={`/paths/${p.id}`} className="font-medium underline-offset-2 hover:underline">
                    {p.title}
                  </Link>
                  {p.review.status === 'draft' && (
                    <Badge tone="warn" className="ml-2">
                      Draft content
                    </Badge>
                  )}
                  <p className="text-sm text-muted">{pathDomains(p.steps, content).join(' → ')}</p>
                  <p className="text-xs text-muted">{pathActivities(p.steps)}</p>
                  <p className="text-xs text-muted">
                    {p.steps.length} steps · answered correctly {progress.shown} of {progress.countable} steps that
                    evidence can show
                  </p>
                </li>
              )
            })}
          </ul>
        </Card>
      )}
    </div>
  )
}

export function PathPage() {
  const { id } = useParams()
  const content = useMeta()
  const derived = useDerived()
  const evidence = usePathEvidence()
  const path = content.paths.find((p) => p.id === id)
  if (!path) return <EmptyState title="Path not found" action={<ButtonLink to="/paths">All paths</ButtonLink>} />
  const progress = pathProgress(path, evidence)
  const later = pathReviews(path, derived.reviews, derived.computedAt)
  const next = nextPathStep(progress.statuses)
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader
        title={path.title}
        description={<RichText text={path.goal} inline />}
        actions={<ButtonLink to="/paths">All paths</ButtonLink>}
      />
      {path.review.status === 'draft' && <Badge tone="warn">Draft content</Badge>}
      <Card className="space-y-1 p-4 text-sm">
        <p>
          <span className="font-medium">For: </span>
          {path.audience}
        </p>
        <p>
          <span className="font-medium">Crosses: </span>
          {pathDomains(path.steps, content).join(' → ')}
        </p>
        <p>
          <span className="font-medium">Your evidence: </span>
          answered correctly on {progress.shown} of the {progress.countable} concept and practice steps
          {progress.tried ? `, not yet correct on ${progress.tried}` : ''}. Lessons, comparisons and simulations are
          study and are not counted.
        </p>
        {next !== undefined && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
            <p>
              <span className="font-medium">{progress.shown || progress.tried ? 'Next in order: ' : 'Start here: '}</span>
              step {next + 1}, {stepTarget(path.steps[next]!, content).title}
            </p>
            <ButtonLink variant="primary" icon="play" to={stepTarget(path.steps[next]!, content).to}>
              {progress.shown || progress.tried ? 'Continue' : 'Start'}
            </ButtonLink>
          </div>
        )}
      </Card>
      <Card>
        <ol className="divide-y divide-line">
          {path.steps.map((step, i) => {
            const target = stepTarget(step, content)
            const status = progress.statuses[i]!
            return (
              <li key={`${step.kind}:${step.ref}`} className="flex gap-3 p-4">
                <span className="w-6 shrink-0 text-right font-mono text-sm text-muted" aria-hidden="true">
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge>{KIND_LABEL[step.kind]}</Badge>
                    <Link to={target.to} className="font-medium underline-offset-2 hover:underline">
                      {target.title}
                    </Link>
                    <Badge tone={STATUS_TONE[status]}>
                      {status === 'reading' ? readingLabel(step.kind) : STATUS_LABEL[status]}
                    </Badge>
                  </div>
                  <p className="text-sm text-muted">
                    <RichText text={step.why} inline />
                  </p>
                </div>
              </li>
            )
          })}
        </ol>
      </Card>
      <Card className="space-y-1 p-4 text-sm">
        <h2 className="font-semibold">Come back to it later</h2>
        <p className="text-muted">
          Retrieval a few days later is what makes this stick. Questions you answer on this path return on the
          spaced-repetition schedule, in Today and in the Weakness Trainer; nothing else needs scheduling.
        </p>
        <p>
          {later.scheduled === 0
            ? 'None of its questions is scheduled yet: answer them to start.'
            : `${later.scheduled} of its practice items are scheduled; ${later.dueNow} due now${
                later.nextDueAt ? `, next on ${new Date(later.nextDueAt).toLocaleDateString()}` : ''
              }.`}
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          <ButtonLink size="sm" to="/plan">
            Today
          </ButtonLink>
          <ButtonLink size="sm" to="/trainer">
            Weakness Trainer
          </ButtonLink>
        </div>
      </Card>
      <ReviewLine review={path.review} />
    </div>
  )
}
