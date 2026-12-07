import { useMemo } from 'react'
import { Link } from 'react-router'
import { useContent } from '@/app/store'
import { moduleDef } from '@/content/curriculum'
import { LEVEL_LABEL } from '@/domain/content/knowledge'
import { foundationsOverview, type FoundationConcept } from '@/domain/concepts/foundations'
import { substanceByConcept, topicStatus } from '@/domain/content/substance'
import { CONCEPT_STATE_LABEL, type ConceptState } from '@/domain/concepts/states'
import { Badge, Button, Callout, Card, CardHeader, PageHeader } from '@/ui/primitives'
import { STATE_TONE, useConceptContext, useRunTarget } from '../concepts/useConceptActions'

/** States in the order a domain's counts are listed. */
const COUNT_ORDER: readonly ConceptState[] = [
  'retained',
  'demonstrated',
  'needs-review',
  'needs-practice',
  'learning',
  'not-assessed',
]
const SEQUENCE_SHOWN = 8

function ConceptLink({ item }: { item: FoundationConcept }) {
  return (
    <Link to={`/concepts/${item.concept.id}`} className="font-medium hover:underline">
      {item.concept.title}
    </Link>
  )
}

function StateBadge({ item }: { item: FoundationConcept }) {
  return (
    <Badge tone={STATE_TONE[item.state.state]} title={item.state.reason}>
      {CONCEPT_STATE_LABEL[item.state.state]}
    </Badge>
  )
}

export function FoundationsPage() {
  const content = useContent()
  const ctx = useConceptContext()
  const { run, error } = useRunTarget()
  const overview = useMemo(() => foundationsOverview(content.knowledge, content.foundations, ctx), [content, ctx])
  const coverage = useMemo(() => {
    const substance = substanceByConcept(content.knowledge, content.lessons)
    const status = content.foundations.map((t) => topicStatus(t, substance))
    return {
      mapped: content.foundations.filter((t) => t.concepts.length > 0).length,
      taught: status.filter((s) => s === 'substantive').length,
      deferred: status.filter((s) => s === 'deferred').length,
    }
  }, [content])
  const sequence = overview.sequence.slice(0, SEQUENCE_SHOWN)

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader
        title="Foundations"
        description="The computer science foundations the advanced modules build on. Counts show what your answers have demonstrated so far. A concept you have not answered on is “not assessed”, which says nothing about what you know."
      />
      <p className="text-[13px] text-muted">
        {content.knowledge.length} concepts model {coverage.mapped} of the {content.foundations.length} topics in the
        foundations checklist, and {coverage.taught} of those are both taught and assessed here.
        {coverage.deferred > 0 && ` ${coverage.deferred} topics are deliberately deferred.`} The other topics have no
        concept here yet.
      </p>
      {error && <Callout tone="warn">{error}</Callout>}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Suggested order"
            description="Concepts not yet demonstrated, with prerequisites first, then lower levels and more interview-relevant concepts."
          />
          {sequence.length ? (
            <ol className="divide-y divide-line">
              {sequence.map(({ item, waitingOn }) => (
                <li key={item.concept.id} className="flex items-start justify-between gap-3 px-4 py-2.5">
                  <div className="min-w-0 flex-1">
                    <ConceptLink item={item} />
                    <p className="text-xs text-muted">
                      Level {item.level}, {LEVEL_LABEL[item.level].toLowerCase()}
                      {waitingOn.length > 0 && <> · builds on {waitingOn.map((c) => c.title).join(', ')}</>}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <StateBadge item={item} />
                    {item.testOut && (
                      <Button
                        size="sm"
                        onClick={() => run({ kind: 'test-out', conceptIds: [item.concept.id] }, item.concept.title)}
                        aria-label={`Test out of ${item.concept.title}`}
                      >
                        Test out
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="px-4 py-3 text-sm text-muted">Every concept here has been demonstrated.</p>
          )}
          {overview.sequence.length > SEQUENCE_SHOWN && (
            <p className="border-t border-line px-4 py-2 text-xs text-muted">
              {overview.sequence.length - SEQUENCE_SHOWN} more concepts follow in the domains below.
            </p>
          )}
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader
              title="Prerequisite gaps"
              description="A wrong answer on a concept whose prerequisite has no correct answer yet."
            />
            {overview.gaps.length ? (
              <ul className="divide-y divide-line">
                {overview.gaps.map((g) => (
                  <li key={`${g.concept.id}:${g.prerequisite.id}`} className="px-4 py-2.5 text-sm">
                    <Link to={`/concepts/${g.prerequisite.id}`} className="font-medium hover:underline">
                      {g.prerequisite.title}
                    </Link>{' '}
                    <span className="text-muted">under</span>{' '}
                    <Link to={`/concepts/${g.concept.id}`} className="hover:underline">
                      {g.concept.title}
                    </Link>
                    <p className="text-xs text-muted">{g.reason}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-4 py-3 text-sm text-muted">None found in your answers so far.</p>
            )}
          </Card>
          <Card>
            <CardHeader
              title="Due for review"
              description="Concepts shown before that are ready for a delayed check or need review."
            />
            {overview.due.length ? (
              <ul className="divide-y divide-line">
                {overview.due.map(({ item, kind }) => (
                  <li key={item.concept.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                    <div>
                      <ConceptLink item={item} />
                      <p className="text-xs text-muted">
                        {kind === 'review' ? 'Needs review' : 'Ready for a delayed check'}
                      </p>
                    </div>
                    {item.testOut && (
                      <Button
                        size="sm"
                        onClick={() => run({ kind: 'test-out', conceptIds: [item.concept.id] }, item.concept.title)}
                        aria-label={`Check again: ${item.concept.title}`}
                      >
                        Check again
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-4 py-3 text-sm text-muted">Nothing is due.</p>
            )}
          </Card>
        </div>
      </div>

      <h2 className="pt-2 text-base font-semibold">Domains</h2>
      <div className="grid items-start gap-4 md:grid-cols-2">
        {overview.domains.map((d) => {
          const testable = d.concepts.filter((c) => c.testOut)
          return (
            <Card key={d.domain.id}>
              <CardHeader
                title={d.domain.title}
                description={`${d.concepts.length} ${d.concepts.length === 1 ? 'concept' : 'concepts'} · ${d.modelled} of ${d.topics} checklist topics modelled`}
                actions={
                  testable.length > 1 && (
                    <Button
                      size="sm"
                      onClick={() =>
                        run({ kind: 'test-out', conceptIds: testable.map((c) => c.concept.id) }, d.domain.title)
                      }
                    >
                      Test out
                    </Button>
                  )
                }
              />
              <div className="space-y-3 px-4 pb-4">
                {d.concepts.length > 0 ? (
                  <>
                    <p className="flex flex-wrap gap-1.5" aria-label="Concepts by state">
                      {COUNT_ORDER.filter((s) => d.counts[s] > 0).map((s) => (
                        <Badge key={s} tone={STATE_TONE[s]}>
                          {d.counts[s]} {CONCEPT_STATE_LABEL[s].toLowerCase()}
                        </Badge>
                      ))}
                    </p>
                    <ul className="space-y-1 text-sm">
                      {d.concepts.map((item) => (
                        <li key={item.concept.id} className="flex items-center justify-between gap-2">
                          <ConceptLink item={item} />
                          <StateBadge item={item} />
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <p className="text-sm text-muted">
                    No concept is filed under this domain yet.
                    {d.modelled > 0 && ' Some of its topics are modelled by concepts in other domains.'}
                  </p>
                )}
                {d.modules.length > 0 && (
                  <p className="text-xs text-muted">
                    Used in:{' '}
                    {d.modules.slice(0, 5).map((m, i) => (
                      <span key={m}>
                        {i > 0 && ', '}
                        <Link to={`/modules/${m}`} className="hover:underline">
                          {moduleDef(m).title}
                        </Link>
                      </span>
                    ))}
                  </p>
                )}
              </div>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
