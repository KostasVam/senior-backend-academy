import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useMeta } from '@/app/store'
import type { Visualizer } from '@/domain/content/visualizer'
import { SIMULATIONS, type AnySimDefinition } from '@/domain/sim/registry'
import { applicationsFor, lessonsFor, pathsUsing, type ApplicationKind } from '@/domain/concepts/integration'
import { RichText } from '@/ui/RichText'
import { References } from '@/ui/question/Feedback'
import { Badge, Button, ButtonLink, Callout, Card, CardHeader, EmptyState, PageHeader } from '@/ui/primitives'
import { ReviewLine } from '@/features/explorer/ComparisonPages'
import { startCustomPractice } from '@/features/session/create'
import { VisualizerPlayer } from './VisualizerPlayer'
import { VIEWS, type AnyStateView } from './views'

const APPLICATION_LABEL: Record<ApplicationKind, string> = {
  design: 'Design scenario',
  incident: 'Incident',
  exercise: 'Code exercise',
}
const APPLICATION_ROUTE: Record<ApplicationKind, (id: string) => string> = {
  design: (id) => `/lab/${id}`,
  incident: (id) => `/incidents/${id}`,
  exercise: (id) => `/code/${id}`,
}

const AREA_TITLE: Record<Visualizer['area'], string> = {
  backend: 'Backend mechanisms',
  foundations: 'Computing foundations',
}

export function VisualizersPage() {
  const content = useMeta()
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader
        title="Interactive Visualizers"
        description="Step through small, deterministic simulations of backend and computing mechanisms. Predict what happens before you look, then check yourself with a question. Using a visualizer is practice, not evidence: only the linked questions count."
      />
      {content.visualizers.length === 0 && <EmptyState title="No visualizers yet" />}
      {(['backend', 'foundations'] as const).map((area) => {
        const list = content.visualizers.filter((v) => v.area === area)
        if (!list.length) return null
        return (
          <Card key={area}>
            <CardHeader title={AREA_TITLE[area]} />
            <ul className="divide-y divide-line">
              {list.map((v) => (
                <li key={v.id} className="space-y-1 p-4">
                  <Link to={`/visualizers/${v.id}`} className="font-medium underline-offset-2 hover:underline">
                    {v.title}
                  </Link>
                  {v.review.status === 'draft' && (
                    <Badge tone="warn" className="ml-2">
                      Draft content
                    </Badge>
                  )}
                  <p className="text-sm text-muted">
                    <RichText text={v.summary} inline />
                  </p>
                  <p className="text-xs text-muted">
                    About {v.minutes} minutes · {v.scenarios.length} guided scenario
                    {v.scenarios.length === 1 ? '' : 's'} · {v.predictions.length} prediction
                    {v.predictions.length === 1 ? '' : 's'}
                  </p>
                </li>
              ))}
            </ul>
          </Card>
        )
      })}
    </div>
  )
}

function useSimulation(id: string | undefined) {
  const [loaded, setLoaded] = useState<{ id: string; definition: AnySimDefinition; View: AnyStateView }>()
  const [failed, setFailed] = useState<string>()
  useEffect(() => {
    const loadModel = id ? SIMULATIONS[id] : undefined
    const loadView = id ? VIEWS[id] : undefined
    if (!id || !loadModel || !loadView) return
    let live = true
    Promise.all([loadModel(), loadView()])
      .then(([definition, View]) => live && setLoaded({ id, definition, View }))
      .catch(() => live && setFailed(id))
    return () => {
      live = false
    }
  }, [id])
  return { loaded: loaded?.id === id ? loaded : undefined, failed: failed === id }
}

function List({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <h2 className="mb-1 text-sm font-semibold">{title}</h2>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        {items.map((x) => (
          <li key={x}>
            <RichText text={x} inline />
          </li>
        ))}
      </ul>
    </div>
  )
}

export function VisualizerPage() {
  const { id } = useParams()
  const content = useMeta()
  const entry = content.visualizers.find((v) => v.id === id)
  const { loaded, failed } = useSimulation(entry?.id)
  if (!entry)
    return (
      <EmptyState title="Visualizer not found" action={<ButtonLink to="/visualizers">All visualizers</ButtonLink>} />
    )
  const concepts = [...new Set(entry.objectives.map((o) => o.concept))]
    .map((c) => content.knowledgeById.get(c))
    .filter((c) => c !== undefined)
  const prerequisites = entry.prerequisites.map((c) => content.knowledgeById.get(c)).filter((c) => c !== undefined)
  const checks = entry.checks.map((q) => content.questionById.get(q)).filter((q) => q !== undefined)
  const lessons = lessonsFor(entry, content.lessons)
  const applications = applicationsFor(entry, content.knowledgeById)
    .map((a) => {
      const title =
        a.kind === 'design'
          ? content.designById.get(a.id)?.title
          : a.kind === 'incident'
            ? content.incidentById.get(a.id)?.title
            : content.exerciseById.get(a.id)?.title
      return title ? { ...a, title } : undefined
    })
    .filter((a) => a !== undefined)
  const paths = pathsUsing(entry.id, content.paths)
  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PageHeader
        title={entry.title}
        description={<RichText text={entry.summary} inline />}
        actions={<ButtonLink to="/visualizers">All visualizers</ButtonLink>}
      />
      <div className="flex flex-wrap gap-1.5 text-xs">
        <Badge>{AREA_TITLE[entry.area]}</Badge>
        <Badge>About {entry.minutes} minutes</Badge>
        {entry.review.status === 'draft' && <Badge tone="warn">Draft content</Badge>}
      </div>
      <Card className="grid gap-4 p-4 md:grid-cols-3">
        <List title="What you will learn" items={entry.learn} />
        <List title="What the model assumes" items={entry.assumptions} />
        <List title="What it leaves out" items={entry.simplifications} />
      </Card>
      {entry.versions && <p className="text-sm text-muted">Modelled on: {entry.versions}</p>}
      {(prerequisites.length > 0 || lessons.length > 0) && (
        <div className="space-y-1 text-sm">
          {prerequisites.length > 0 && (
            <p>
              <span className="text-muted">Know first: </span>
              {prerequisites.map((c, i) => (
                <span key={c.id}>
                  {i > 0 && ' · '}
                  <Link to={`/concepts/${c.id}`} className="underline underline-offset-2">
                    {c.title}
                  </Link>
                </span>
              ))}
            </p>
          )}
          {lessons.length > 0 && (
            <p>
              <span className="text-muted">Lessons with explanations and worked examples: </span>
              {lessons.map((l, i) => (
                <span key={l.id}>
                  {i > 0 && ' · '}
                  <Link to={`/lessons/${l.id}`} className="underline underline-offset-2">
                    {l.title}
                  </Link>
                </span>
              ))}
            </p>
          )}
        </div>
      )}
      {failed ? (
        <Callout tone="bad">The simulation could not be loaded. Reload the page to try again.</Callout>
      ) : loaded ? (
        <VisualizerPlayer key={entry.id} entry={entry} definition={loaded.definition} View={loaded.View} />
      ) : (
        <p className="text-sm text-muted" role="status">
          Loading the simulation…
        </p>
      )}
      <Card className="space-y-3 p-4">
        <h2 className="font-semibold">Check yourself</h2>
        <p className="text-sm text-muted">
          These questions test the same idea without the simulation. Your answers to them are the evidence that counts.
        </p>
        {checks.length > 1 && <CheckAll title={entry.title} ids={checks.map((q) => q.id)} />}
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {checks.map((q) => (
            <li key={q.id}>
              <Link to={`/question/${q.id}`} className="underline underline-offset-2">
                {q.title}
              </Link>
            </li>
          ))}
        </ul>
        {applications.length > 0 && (
          <>
            <h2 className="font-semibold">Apply it</h2>
            <p className="text-sm text-muted">
              The same mechanism in a realistic setting, without the simulation to lean on.
            </p>
            <ul className="space-y-2 text-sm">
              {applications.map((a) => (
                <li key={`${a.kind}:${a.id}`}>
                  <span className="text-muted">{APPLICATION_LABEL[a.kind]}: </span>
                  <Link to={APPLICATION_ROUTE[a.kind](a.id)} className="underline underline-offset-2">
                    {a.title}
                  </Link>
                  {a.why && (
                    <p className="text-muted">
                      <RichText text={a.why} inline />
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
        <h2 className="font-semibold">Come back to it later</h2>
        <p className="text-sm text-muted">
          The questions above return on the spaced-repetition schedule once you have answered them, in{' '}
          <Link to="/plan" className="underline underline-offset-2">
            Today
          </Link>
          . Retrieval after a few days, without the simulation, is what shows the idea has stuck.
        </p>
        {paths.length > 0 && (
          <p className="text-sm">
            <span className="text-muted">On the knowledge paths: </span>
            {paths.map((p, i) => (
              <span key={p.id}>
                {i > 0 && ' · '}
                <Link to={`/paths/${p.id}`} className="underline underline-offset-2">
                  {p.title}
                </Link>
              </span>
            ))}
          </p>
        )}
        <h2 className="font-semibold">Concepts</h2>
        <ul className="flex min-w-0 flex-wrap gap-2">
          {concepts.map((c) => (
            <li key={c.id}>
              <Link
                to={`/concepts/${c.id}`}
                className="block rounded-md border border-line px-2.5 py-1 text-[13px] font-medium hover:bg-surface-2"
              >
                {c.title}
              </Link>
            </li>
          ))}
        </ul>
        <h2 className="font-semibold">Read more</h2>
        <References references={entry.references} />
        <ReviewLine review={entry.review} />
      </Card>
    </div>
  )
}

/** All of a visualizer's check questions in one practice session (docs/PART8_2_PLAN.md, section 5.5). */
function CheckAll({ title, ids }: { title: string; ids: string[] }) {
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  return (
    <div>
      <Button
        variant="primary"
        onClick={() => {
          const r = startCustomPractice(`Check · ${title}`, ids)
          if (r.ok) navigate(`/session/${r.session.id}`)
          else setError(r.reason)
        }}
      >
        Answer all {ids.length} in one session
      </Button>
      {error && (
        <Callout tone="warn" className="mt-2">
          {error}
        </Callout>
      )}
    </div>
  )
}
