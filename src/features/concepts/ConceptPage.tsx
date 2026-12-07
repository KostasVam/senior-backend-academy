import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { useContent, useDerived } from '@/app/store'
import {
  DIMENSION_LABEL,
  FOUNDATION_DOMAINS,
  LEVEL_LABEL,
  RELEVANCE_LABEL,
  type Concept,
  type DeclarableDimension,
} from '@/domain/content/knowledge'
import { RESOURCE_DESCRIPTORS, resourceRoute } from '@/domain/content/resources'
import {
  EVIDENCE_SUMMARY_LABEL,
  evidenceSummary,
  hasIndependentEvidence,
  hasIndependentSuccess,
} from '@/domain/concepts/evidence'
import { lessonsTeaching, type ConceptAction } from '@/domain/concepts/next'
import {
  Badge,
  Button,
  ButtonLink,
  Callout,
  Card,
  CardHeader,
  Collapsible,
  EmptyState,
  PageHeader,
  Textarea,
} from '@/ui/primitives'
import { References } from '@/ui/question/Feedback'
import { overrideAction, SUMMARY_TONE, useConceptActions, useRunTarget } from './useConceptActions'

function NextAction({ concept, action, primary }: { concept: Concept; action: ConceptAction; primary: boolean }) {
  const { run, error } = useRunTarget()
  const [overriding, setOverriding] = useState(false)
  const [reason, setReason] = useState('')
  return (
    <li className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium">{action.title}</p>
          <p className="mt-0.5 text-[13px] text-muted">{action.reason}</p>
        </div>
        <div className="flex gap-2">
          <Button
            variant={primary ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => run(action.target, concept.title)}
          >
            {action.target.kind === 'test-out'
              ? 'Start Test Out'
              : action.target.kind === 'practice'
                ? 'Answer'
                : 'Open'}
          </Button>
          {!overriding && (
            <Button variant="ghost" size="sm" onClick={() => setOverriding(true)}>
              Not now
            </Button>
          )}
        </div>
      </div>
      {overriding && (
        <div className="mt-3">
          <Textarea
            placeholder="Why? (optional, for your own record)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            aria-label="Reason for setting this aside"
          />
          <div className="mt-2 flex gap-2">
            <Button size="sm" variant="primary" onClick={() => overrideAction(concept.id, action, reason)}>
              Set aside for a week
            </Button>
            <Button size="sm" onClick={() => setOverriding(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
      {error && (
        <Callout tone="warn" className="mt-3">
          {error}
        </Callout>
      )}
    </li>
  )
}

export function ConceptPage() {
  const { id = '' } = useParams()
  const content = useContent()
  const derived = useDerived()
  const concept = content.knowledgeById.get(id)
  const actions = useConceptActions(concept)
  const { run, error } = useRunTarget()
  if (!concept) {
    return (
      <EmptyState title="This concept does not exist" action={<ButtonLink to="/concepts">All concepts</ButtonLink>}>
        It may have been renamed or removed.
      </EmptyState>
    )
  }
  const e = derived.conceptEvidence.get(concept.id)
  const { summary, shown, assessable } = evidenceSummary(concept, e)
  const domain = FOUNDATION_DOMAINS.find((d) => d.id === concept.domain)?.title ?? concept.domain
  const lessons = lessonsTeaching(concept.id, content.lessons)
  const questionCount = concept.assessments.filter(
    (m) => m.kind === 'question' && content.questionById.has(m.id),
  ).length
  const missingPrereqs = concept.prerequisites.filter((p) => !hasIndependentSuccess(derived.conceptEvidence.get(p)))
  const dims = Object.entries(e?.byDimension ?? {}) as [
    DeclarableDimension,
    NonNullable<NonNullable<typeof e>['byDimension'][DeclarableDimension]>,
  ][]
  const link = (cid: string) => {
    const c = content.knowledgeById.get(cid)
    return c ? (
      <Link to={`/concepts/${cid}`} className="underline">
        {c.title}
      </Link>
    ) : (
      cid
    )
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader
        title={concept.title}
        description={concept.summary}
        actions={
          <>
            {questionCount >= 2 && (
              <Button
                variant="primary"
                onClick={() => run({ kind: 'test-out', conceptIds: [concept.id] }, concept.title)}
              >
                Test out
              </Button>
            )}
            <ButtonLink to="/concepts">All concepts</ButtonLink>
          </>
        }
      />
      {error && <Callout tone="warn">{error}</Callout>}
      <div className="flex flex-wrap gap-1.5 text-xs">
        <Badge>{domain}</Badge>
        <Badge tone={SUMMARY_TONE[summary]}>{EVIDENCE_SUMMARY_LABEL[summary]}</Badge>
        {concept.review.status === 'draft' && <Badge tone="warn">Draft content</Badge>}
        {concept.aliases.length > 0 && <span className="text-muted">Also called: {concept.aliases.join(', ')}</span>}
      </div>

      <Card>
        <CardHeader
          title="What to do next"
          description="Suggestions from your answers, each with the reason. Setting one aside is recorded, and it is not suggested again for a week."
        />
        {actions.length ? (
          <ul className="divide-y divide-line">
            {actions.map((a, i) => (
              <NextAction
                key={`${a.rule}:${JSON.stringify(a.target)}`}
                concept={concept}
                action={a}
                primary={i === 0}
              />
            ))}
          </ul>
        ) : (
          <p className="p-4 text-sm text-muted">Nothing to suggest right now.</p>
        )}
      </Card>

      <Card>
        <CardHeader
          title="Objectives"
          description={
            assessable
              ? `${shown} of ${assessable} assessable objectives answered correctly on your own.`
              : 'No item assesses these objectives yet.'
          }
        />
        <ul className="divide-y divide-line">
          {concept.objectives.map((o) => {
            const has = concept.assessments.some((m) => m.objective === o.id)
            const ok = e?.objectivesDemonstrated.includes(o.id)
            return (
              <li key={o.id} className="flex flex-wrap items-start justify-between gap-2 p-4 text-sm">
                <div className="min-w-0 flex-1">
                  <p>{o.text}</p>
                  <p className="mt-0.5 text-xs text-muted">
                    Level {o.level}: {LEVEL_LABEL[o.level]} · {RELEVANCE_LABEL[o.relevance]}
                  </p>
                </div>
                <Badge tone={ok ? 'ok' : 'neutral'}>
                  {ok ? 'Answered correctly' : has ? 'Not yet shown' : 'No item yet'}
                </Badge>
              </li>
            )
          })}
        </ul>
      </Card>

      {concept.prerequisites.length > 0 && (
        <Card>
          <CardHeader
            title="Builds on"
            actions={
              missingPrereqs.length > 0 && (
                <Button size="sm" onClick={() => run({ kind: 'test-out', conceptIds: missingPrereqs }, concept.title)}>
                  Test out of {missingPrereqs.length === 1 ? 'it' : `these ${missingPrereqs.length}`}
                </Button>
              )
            }
          />
          <ul className="space-y-1.5 p-4 text-sm">
            {concept.prerequisites.map((p) => {
              const pe = derived.conceptEvidence.get(p)
              const ok = hasIndependentSuccess(pe)
              return (
                <li key={p} className="flex flex-wrap items-center gap-2">
                  <Badge tone={ok ? 'ok' : hasIndependentEvidence(pe) ? 'warn' : 'neutral'}>
                    {ok ? 'Answered correctly' : hasIndependentEvidence(pe) ? 'Not yet correct' : 'No evidence yet'}
                  </Badge>
                  {link(p)}
                </li>
              )
            })}
          </ul>
        </Card>
      )}

      <Card>
        <CardHeader
          title="Evidence by kind"
          description="Only independent answers count. Assisted answers (guided practice, repeats within 18 hours) are shown but never counted."
        />
        {dims.length ? (
          <div className="overflow-x-auto p-4">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted">
                <tr>
                  <th className="py-1 pr-4 font-medium">Kind</th>
                  <th className="py-1 pr-4 font-medium">Correct on your own</th>
                  <th className="py-1 pr-4 font-medium">Different questions</th>
                  <th className="py-1 pr-4 font-medium">Self-assessed</th>
                  <th className="py-1 font-medium">Assisted</th>
                </tr>
              </thead>
              <tbody>
                {dims.map(([d, x]) => (
                  <tr key={d} className="border-t border-line">
                    <td className="py-1.5 pr-4">{DIMENSION_LABEL[d]}</td>
                    <td className="py-1.5 pr-4 tabular-nums">
                      {x.independentCorrect} of {x.independent}
                    </td>
                    <td className="py-1.5 pr-4 tabular-nums">{x.distinctItemsCorrect}</td>
                    <td className="py-1.5 pr-4 tabular-nums">{x.selfAssessed}</td>
                    <td className="py-1.5 tabular-nums">{x.assisted}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="p-4 text-sm text-muted">
            No answers on this concept yet. That says nothing about what you know.
          </p>
        )}
      </Card>

      <Card>
        <CardHeader title="Learn and practise" />
        <div className="space-y-3 p-4 text-sm">
          {lessons.length > 0 && (
            <div>
              <p className="font-medium">Lessons</p>
              <ul className="list-disc pl-5">
                {lessons.map((l) => (
                  <li key={l.id}>
                    <Link to={`/lessons/${l.id}`} className="underline">
                      {l.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {concept.resources.length > 0 && (
            <div>
              <p className="font-medium">Study material</p>
              <ul className="list-disc pl-5">
                {concept.resources.map((r) => {
                  const to = resourceRoute(r)
                  const label = `${RESOURCE_DESCRIPTORS[r.kind].label}: ${r.kind === 'flashcard' ? r.id.replace(/^concept-/, '') : r.id}`
                  return (
                    <li key={`${r.kind}:${r.id}`}>
                      {to ? (
                        <Link to={to} className="underline">
                          {label}
                        </Link>
                      ) : (
                        label
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
          <Collapsible title={`Questions and exercises that assess it (${concept.assessments.length})`}>
            <ul className="list-disc pl-5">
              {concept.assessments.map((m) => {
                const title =
                  m.kind === 'question'
                    ? content.questionById.get(m.id)?.title
                    : m.kind === 'exercise'
                      ? content.exerciseById.get(m.id)?.title
                      : m.kind === 'design'
                        ? content.designById.get(m.id)?.title
                        : content.incidentById.get(m.id)?.title
                return (
                  <li key={`${m.kind}:${m.id}`}>
                    <Link to={resourceRoute(m)!} className="underline">
                      {title ?? m.id}
                    </Link>{' '}
                    <span className="text-xs text-muted">
                      ({m.dimensions.map((d) => DIMENSION_LABEL[d].toLowerCase()).join(', ')})
                    </span>
                  </li>
                )
              })}
            </ul>
          </Collapsible>
          {(concept.related.length > 0 || concept.alternatives.length > 0) && (
            <p className="text-[13px]">
              {concept.related.length > 0 && (
                <>Related: {concept.related.map((r, i) => [i > 0 && ', ', <span key={r}>{link(r)}</span>])}. </>
              )}
              {concept.alternatives.length > 0 && (
                <>
                  Alternatives: {concept.alternatives.map((r, i) => [i > 0 && ', ', <span key={r}>{link(r)}</span>])}.
                </>
              )}
            </p>
          )}
        </div>
      </Card>

      {concept.readings.length > 0 && (
        <Card className="p-4">
          <References references={concept.readings} />
        </Card>
      )}
    </div>
  )
}
