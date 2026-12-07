import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { useContent } from '@/app/store'
import type { Visualizer } from '@/domain/content/visualizer'
import { SIMULATIONS, type AnySimDefinition } from '@/domain/sim/registry'
import { RichText } from '@/ui/RichText'
import { References } from '@/ui/question/Feedback'
import { Badge, ButtonLink, Callout, Card, CardHeader, EmptyState, PageHeader } from '@/ui/primitives'
import { ReviewLine } from '@/features/explorer/ComparisonPages'
import { VisualizerPlayer } from './VisualizerPlayer'
import { VIEWS, type AnyStateView } from './views'

const AREA_TITLE: Record<Visualizer['area'], string> = {
  backend: 'Backend mechanisms',
  foundations: 'Computing foundations',
}

export function VisualizersPage() {
  const content = useContent()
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
                    About {v.minutes} minutes · {v.scenarios.length} guided scenario{v.scenarios.length === 1 ? '' : 's'} ·{' '}
                    {v.predictions.length} prediction{v.predictions.length === 1 ? '' : 's'}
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
  const content = useContent()
  const entry = content.visualizers.find((v) => v.id === id)
  const { loaded, failed } = useSimulation(entry?.id)
  if (!entry)
    return <EmptyState title="Visualizer not found" action={<ButtonLink to="/visualizers">All visualizers</ButtonLink>} />
  const concepts = [...new Set(entry.objectives.map((o) => o.concept))]
    .map((c) => content.knowledgeById.get(c))
    .filter((c) => c !== undefined)
  const prerequisites = entry.prerequisites.map((c) => content.knowledgeById.get(c)).filter((c) => c !== undefined)
  const checks = entry.checks.map((q) => content.questionById.get(q)).filter((q) => q !== undefined)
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
      {prerequisites.length > 0 && (
        <p className="text-sm">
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
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {checks.map((q) => (
            <li key={q.id}>
              <Link to={`/question/${q.id}`} className="underline underline-offset-2">
                {q.title}
              </Link>
            </li>
          ))}
        </ul>
        <h2 className="font-semibold">Concepts</h2>
        <ul className="flex flex-wrap gap-2">
          {concepts.map((c) => (
            <li key={c.id}>
              <ButtonLink size="sm" to={`/concepts/${c.id}`}>
                {c.title}
              </ButtonLink>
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
