/**
 * Specializations (Part 6, P6.11): curated tracks over the shared curriculum. Progress is read
 * from evidence only; project work is shown as the learner's report and never completes a
 * stage. Choosing a track as the learning goal changes the plan's scope, never the history.
 */
import { Link, useParams } from 'react-router'
import { updateSettings, useApp, useContent, useDerived } from '@/app/store'
import type { Specialization } from '@/domain/content/specialization'
import { CURRICULUM } from '@/content/curriculum'
import { GOAL_BY_ID } from '@/content/goals'
import { specializationProgress, stepRoute } from '@/domain/specializations/progress'
import type { StepStatus } from '@/domain/concepts/paths'
import { hasIndependentEvidence, hasIndependentSuccess } from '@/domain/concepts/evidence'
import { workspaceStatus } from '@/domain/projects/workspace'
import { useRunTarget } from '@/features/concepts/useConceptActions'
import { ReviewLine } from '@/features/explorer/ComparisonPages'
import { RichText } from '@/ui/RichText'
import { Badge, Button, ButtonLink, Callout, Card, CardHeader, EmptyState, PageHeader, type Tone } from '@/ui/primitives'

const KIND_LABEL: Record<string, string> = {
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
const STATUS_LABEL: Record<StepStatus, string> = {
  shown: 'Answered correctly',
  tried: 'Not yet correct',
  none: 'No evidence yet',
  reading: 'Study, not evidence',
}
const STATUS_TONE: Record<StepStatus, Tone> = { shown: 'ok', tried: 'warn', none: 'neutral', reading: 'neutral' }

const SUBTOPIC_TITLE = new Map<string, string>(CURRICULUM.flatMap((m) => m.subtopics.map((s) => [`${m.id}/${s.id}`, `${m.title}: ${s.title}`] as const)))

function Boundaries({ s }: { s: Specialization }) {
  return (
    <Callout title="A learning track, not a qualification">
      <ul className="list-disc space-y-1 pl-5">
        {s.boundaries.map((b) => (
          <li key={b}>{b}</li>
        ))}
        <li>Progress here is what your answers show. Finishing a track certifies nothing and qualifies nobody for regulated or specialist work.</li>
      </ul>
    </Callout>
  )
}

export function SpecializationsPage() {
  const content = useContent()
  const derived = useDerived()
  const goalId = useApp((s) => s.settings.plan?.goalId)
  const tracks = content.specializations.filter((s) => s.kind === 'track')
  const extensions = content.specializations.filter((s) => s.kind === 'extension')
  const row = (s: Specialization) => {
    const p = specializationProgress(s, derived)
    return (
      <li key={s.id} className="space-y-1 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Link to={`/specializations/${s.id}`} className="font-medium underline-offset-2 hover:underline">
            {s.title}
          </Link>
          {s.goalId && s.goalId === goalId && <Badge tone="accent">Your current goal</Badge>}
          {s.review.status === 'draft' && <Badge tone="warn">Draft</Badge>}
        </div>
        <p className="text-[13px] text-muted">{s.summary}</p>
        <p className="text-xs text-muted">
          {s.stages.length} stages · {p.concepts.total} core concepts, {p.concepts.shown} with a correct independent answer
          {s.capstone ? ` · capstone: ${content.projectById.get(s.capstone.project)?.title ?? s.capstone.project}` : ''}
        </p>
      </li>
    )
  }
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader
        title="Specializations"
        description="Curated tracks through the same concepts, lessons, labs, questions and projects as the rest of the Academy. A track adds an order and a focus, not a separate question bank or a separate history."
      />
      <Callout title="Learning goals, not certifications">
        A specialization describes what to learn and in which order. Completing one is not a professional certification and does not qualify anyone for regulated or specialist engineering
        work. Switching tracks, or leaving one, loses nothing: progress always comes from the same answers.
      </Callout>
      {content.specializations.length === 0 && <EmptyState title="No specializations yet" />}
      {tracks.length > 0 && (
        <Card>
          <CardHeader title="Tracks" />
          <ul className="divide-y divide-line">{tracks.map(row)}</ul>
        </Card>
      )}
      {extensions.length > 0 && (
        <Card>
          <CardHeader title="Cross-track extensions" />
          <ul className="divide-y divide-line">{extensions.map(row)}</ul>
        </Card>
      )}
    </div>
  )
}

export function SpecializationPage() {
  const { id = '' } = useParams()
  const content = useContent()
  const derived = useDerived()
  const plan = useApp((s) => s.settings.plan)
  const goalId = plan?.goalId
  const workspaces = useApp((s) => s.projects)
  const { run, error } = useRunTarget()
  const s = content.specializations.find((x) => x.id === id)
  if (!s)
    return (
      <EmptyState title="Specialization not found" action={<ButtonLink to="/specializations">All specializations</ButtonLink>}>
        There is no specialization with the id “{id}”.
      </EmptyState>
    )
  const progress = specializationProgress(s, derived)
  const concept = (cid: string) => content.knowledgeById.get(cid)
  const goal = s.goalId ? GOAL_BY_ID.get(s.goalId) : undefined
  const projectTitle = (ref: string) => {
    const [pid, sid] = ref.split('/')
    const p = content.projectById.get(pid ?? '')
    const stage = sid ? p?.stages.find((x) => x.id === sid)?.title : undefined
    return `${p?.title ?? pid}${stage ? `: ${stage}` : ''}`
  }
  const conceptBadge = (cid: string) => {
    const e = derived.conceptEvidence.get(cid)
    const status: StepStatus = hasIndependentSuccess(e) ? 'shown' : hasIndependentEvidence(e) ? 'tried' : 'none'
    return <Badge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Badge>
  }
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader
        title={s.title}
        description={s.summary}
        actions={<ButtonLink to="/specializations">All specializations</ButtonLink>}
      />
      {s.review.status === 'draft' && <Badge tone="warn">Draft content</Badge>}
      <Boundaries s={s} />
      {error && <Callout tone="warn">{error}</Callout>}

      <Card className="space-y-3 p-5 text-sm">
        <p>
          <span className="font-medium">For: </span>
          {s.audience}
        </p>
        <div>
          <h2 className="font-semibold">You will be able to</h2>
          <ul className="list-disc pl-5 text-[13px]">
            {s.objectives.map((o) => (
              <li key={o}>{o}</li>
            ))}
          </ul>
        </div>
        {s.foundations.length > 0 && (
          <div className="space-y-1.5">
            <h2 className="font-semibold">Know these first</h2>
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
              {s.foundations.map((c) => (
                <li key={c} className="flex items-center gap-1.5">
                  <Link to={`/concepts/${c}`} className="text-accent underline underline-offset-2">
                    {concept(c)?.title ?? c}
                  </Link>
                  {conceptBadge(c)}
                </li>
              ))}
            </ul>
            <Button size="sm" onClick={() => run({ kind: 'test-out', conceptIds: s.foundations }, `${s.title}: foundations`)}>
              Test out of the foundations
            </Button>
          </div>
        )}
        <p>
          <span className="font-medium">Your evidence: </span>
          {progress.concepts.shown} of {progress.concepts.total} core concepts answered correctly in independent attempts
          {progress.concepts.tried ? `, ${progress.concepts.tried} tried but not yet correct` : ''}. Lessons, visualizers and projects are study and are not counted.
        </p>
        {goal && (
          <div className="flex flex-wrap items-center gap-3 border-t border-line pt-3">
            {goalId === goal.id ? (
              <Badge tone="accent">Your current learning goal: {goal.title}</Badge>
            ) : plan ? (
              <Button size="sm" variant="primary" onClick={() => updateSettings({ plan: { ...plan, goalId: goal.id } })}>
                Use as my learning goal
              </Button>
            ) : (
              <ButtonLink size="sm" to="/plan">
                Set up Today first
              </ButtonLink>
            )}
            <span className="text-xs text-muted">
              The goal is “{goal.title}”. It decides what Today plans; changing it never changes your history.
            </span>
          </div>
        )}
      </Card>

      {s.stages.map((st, i) => {
        const p = progress.stages[i]!
        const questions = new Set(st.concepts.flatMap((c) => (concept(c)?.assessments ?? []).filter((a) => a.kind === 'question').map((a) => a.id)))
        return (
          <Card key={st.id}>
            <CardHeader
              title={`${i + 1}. ${st.title}`}
              description={`${p.concepts.shown} of ${p.concepts.total} core concepts answered correctly${progress.next === i ? ' · continue here' : ''}`}
            />
            <div className="space-y-3 p-4 text-[13px]">
              <RichText text={st.summary} />
              <div>
                <h3 className="text-sm font-semibold">Core concepts</h3>
                <ul className="mt-1 space-y-1">
                  {st.concepts.map((c) => (
                    <li key={c} className="flex flex-wrap items-center gap-1.5">
                      <Link to={`/concepts/${c}`} className="text-accent underline underline-offset-2">
                        {concept(c)?.title ?? c}
                      </Link>
                      {conceptBadge(c)}
                    </li>
                  ))}
                </ul>
              </div>
              {st.steps.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold">Recommended sequence</h3>
                  <ol className="mt-1 space-y-1.5">
                    {st.steps.map((step, j) => (
                      <li key={`${step.kind}:${step.ref}`} className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge>{KIND_LABEL[step.kind]}</Badge>
                          <Link to={stepRoute(step)} className="font-medium underline-offset-2 hover:underline">
                            {step.kind === 'project' ? projectTitle(step.ref) : stepTitle(content, step.kind, step.ref)}
                          </Link>
                          <Badge tone={STATUS_TONE[p.steps[j]!]}>
                            {step.kind === 'project' ? 'Built in your environment, not evidence' : STATUS_LABEL[p.steps[j]!]}
                          </Badge>
                        </div>
                        <p className="text-muted">{step.why}</p>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
              {st.practice.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold">More practice in the question bank</h3>
                  <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                    {st.practice.map((key) => (
                      <li key={key}>
                        <Link to={`/modules/${key.split('/')[0]!}`} className="text-accent underline underline-offset-2">
                          {SUBTOPIC_TITLE.get(key) ?? key}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-3 border-t border-line pt-3">
                <Button size="sm" onClick={() => run({ kind: 'test-out', conceptIds: st.concepts }, `${s.title}: ${st.title}`)}>
                  Test out of this stage
                </Button>
                <span className="text-xs text-muted">
                  An independent check drawn from the {questions.size} existing questions mapped to these concepts. The answers count as evidence the usual way.
                </span>
              </div>
            </div>
          </Card>
        )
      })}

      {s.advanced.length > 0 && (
        <Card className="space-y-2 p-5 text-[13px]">
          <h2 className="text-base font-semibold">Optional advanced concepts</h2>
          <ul className="flex flex-wrap gap-x-4 gap-y-1">
            {s.advanced.map((c) => (
              <li key={c} className="flex items-center gap-1.5">
                <Link to={`/concepts/${c}`} className="text-accent underline underline-offset-2">
                  {concept(c)?.title ?? c}
                </Link>
                {conceptBadge(c)}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {(s.projects.length > 0 || s.capstone) && (
        <Card className="space-y-3 p-5 text-[13px]">
          <h2 className="text-base font-semibold">Engineering projects</h2>
          <p className="text-muted">Built in your own environment. What you report there is shown as your report; it does not complete a stage here.</p>
          {s.capstone && (
            <p>
              <span className="font-medium">Suggested capstone: </span>
              <Link to={`/projects/${s.capstone.project}`} className="text-accent underline underline-offset-2">
                {projectTitle(s.capstone.project)}
              </Link>
              <span className="text-muted"> · {s.capstone.why}</span>
            </p>
          )}
          <ul className="space-y-1.5">
            {s.projects.map((p) => {
              const status = workspaceStatus(workspaces[p.ref.split('/')[0] ?? ''])
              return (
                <li key={p.ref}>
                  <Link to={stepRoute({ kind: 'project', ref: p.ref })} className="text-accent underline underline-offset-2">
                    {projectTitle(p.ref)}
                  </Link>
                  {status !== 'not-started' && <span className="text-muted"> · {status === 'finished' ? 'finished (your report)' : 'in progress (your report)'}</span>}
                  <span className="text-muted"> · {p.why}</span>
                </li>
              )
            })}
          </ul>
        </Card>
      )}
      <ReviewLine review={s.review} />
    </div>
  )
}

function stepTitle(content: ReturnType<typeof useContent>, kind: string, ref: string): string {
  switch (kind) {
    case 'concept':
      return content.knowledgeById.get(ref)?.title ?? ref
    case 'lesson':
      return content.lessonById.get(ref)?.title ?? ref
    case 'comparison':
      return content.comparisons.find((c) => c.id === ref)?.title ?? ref
    case 'visualizer':
      return content.visualizers.find((v) => v.id === ref)?.title ?? ref
    case 'question':
      return content.questionById.get(ref)?.title ?? ref
    case 'exercise':
      return content.exerciseById.get(ref)?.title ?? ref
    case 'design':
      return content.designById.get(ref)?.title ?? ref
    case 'incident':
      return content.incidentById.get(ref)?.title ?? ref
    default:
      return ref
  }
}
