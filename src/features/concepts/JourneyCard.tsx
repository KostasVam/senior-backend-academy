import { useMemo } from 'react'
import { Link } from 'react-router'
import { useApp, useMeta } from '@/app/store'
import type { Concept } from '@/domain/content/knowledge'
import { conceptState } from '@/domain/concepts/states'
import { conceptJourney, type JourneyAdvice, type JourneyStatus } from '@/domain/guided/journey'
import { formatDate } from '@/ui/labels'
import { Badge, Button, Callout, Card, CardHeader, type Tone } from '@/ui/primitives'
import { useConceptContext, useRunTarget } from './useConceptActions'

const ADVICE_LABEL: Record<JourneyAdvice, string> = {
  required: 'Required',
  recommended: 'Recommended',
  optional: 'Optional',
}
const STATUS_LABEL: Record<JourneyStatus, string> = { done: 'Done', open: 'Open', 'not-due': 'Not due yet' }
const STATUS_TONE: Record<JourneyStatus, Tone> = { done: 'ok', open: 'neutral', 'not-due': 'neutral' }

/** The concept's steps, from prerequisites to a delayed check (docs/PART8_2_PLAN.md, section 5.4). */
export function JourneyCard({ concept }: { concept: Concept }) {
  const meta = useMeta()
  const ctx = useConceptContext()
  const attempts = useApp((s) => s.attempts)
  const { run, error } = useRunTarget()
  const steps = useMemo(() => {
    const attempted = new Set(attempts.map((a) => a.itemId))
    const visualizers = new Map(meta.visualizers.map((v) => [v.id, v]))
    return conceptJourney(concept, {
      knowledgeById: meta.knowledgeById,
      lessons: meta.lessons,
      stateOf: (c) => conceptState(c, ctx.evidence.get(c.id), ctx),
      events: ctx.events,
      attempted,
      exists: (kind, id) =>
        kind === 'question'
          ? meta.questionById.has(id)
          : kind === 'exercise'
            ? meta.exerciseById.has(id)
            : kind === 'design'
              ? meta.designById.has(id)
              : kind === 'incident'
                ? meta.incidentById.has(id)
                : visualizers.has(id),
      titleOf: (kind, id) =>
        (kind === 'exercise'
          ? meta.exerciseById.get(id)
          : kind === 'design'
            ? meta.designById.get(id)
            : kind === 'incident'
              ? meta.incidentById.get(id)
              : visualizers.get(id)
        )?.title,
      now: ctx.now,
    })
  }, [concept, meta, ctx, attempts])
  if (!steps.length) return null
  return (
    <Card>
      <CardHeader
        title="Learning journey"
        description="The steps for this concept, in order, with what your record shows. The suggestion above is still the next step; you can take these in any order."
      />
      <ol className="divide-y divide-line">
        {steps.map((s, i) => (
          <li key={s.id} className="flex flex-wrap items-start justify-between gap-2 p-4 text-sm">
            <div className="min-w-0 flex-1">
              <p className="font-medium">
                {i + 1}. {s.title}
              </p>
              <p className="mt-0.5 text-[13px] text-muted">
                {s.detail}
                {s.dueAt !== undefined && ` Due from ${formatDate(s.dueAt)}.`}
              </p>
              <div className="mt-1 flex flex-wrap gap-1.5 text-xs">
                <Badge>{ADVICE_LABEL[s.advice]}</Badge>
                <Badge tone={STATUS_TONE[s.status]}>{STATUS_LABEL[s.status]}</Badge>
              </div>
            </div>
            {s.status !== 'not-due' &&
              (s.target.kind === 'route' ? (
                <Link to={s.target.route} className="text-[13px] underline">
                  Open
                </Link>
              ) : (
                <Button size="sm" onClick={() => run({ kind: 'test-out', conceptIds: [concept.id] }, concept.title)}>
                  Test out
                </Button>
              ))}
          </li>
        ))}
      </ol>
      {error && (
        <Callout tone="warn" className="m-4">
          {error}
        </Callout>
      )}
    </Card>
  )
}
