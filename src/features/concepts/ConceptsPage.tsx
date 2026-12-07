import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useContent, useDerived } from '@/app/store'
import { FOUNDATION_DOMAINS } from '@/domain/content/knowledge'
import { conceptActions } from '@/domain/concepts/next'
import { evidenceSummary } from '@/domain/concepts/evidence'
import { CONCEPT_STATE_LABEL, conceptState } from '@/domain/concepts/states'
import { Badge, Button, ButtonLink, Callout, Card, CardHeader, Input, PageHeader } from '@/ui/primitives'
import { STATE_TONE, useConceptContext, useRunTarget } from './useConceptActions'

export function ConceptsPage() {
  const content = useContent()
  const derived = useDerived()
  const ctx = useConceptContext()
  const { run, error } = useRunTarget()
  const [query, setQuery] = useState('')
  const groups = useMemo(() => {
    const q = query.trim().toLowerCase()
    const match = (c: (typeof content.knowledge)[number]) =>
      !q || c.title.toLowerCase().includes(q) || c.aliases.some((a) => a.toLowerCase().includes(q))
    return FOUNDATION_DOMAINS.map((d) => ({
      domain: d,
      concepts: content.knowledge
        .filter((c) => c.domain === d.id && match(c))
        .map((c) => ({
          concept: c,
          evidence: evidenceSummary(c, derived.conceptEvidence.get(c.id)),
          state: conceptState(c, derived.conceptEvidence.get(c.id), ctx),
          next: conceptActions(c, ctx)[0],
        })),
    })).filter((g) => g.concepts.length)
  }, [content, derived, ctx, query])

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader
        title="Concept Explorer"
        description="The ideas the questions, lessons and labs are built on. Open a concept to read it as a quick refresher, from foundations, as a mechanism, in production or for an interview, and to see how it connects to others. “Not assessed” only means you have not answered on it here."
        actions={
          <>
            <ButtonLink to="/paths">Knowledge paths</ButtonLink>
            <ButtonLink to="/compare">Comparisons</ButtonLink>
            <ButtonLink to="/search?kind=concept">Search with filters</ButtonLink>
          </>
        }
      />
      <Input
        type="search"
        placeholder="Filter by name"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label="Filter concepts"
        className="max-w-sm"
      />
      {error && <Callout tone="warn">{error}</Callout>}
      {groups.map(({ domain, concepts }) => (
        <Card key={domain.id}>
          <CardHeader
            title={domain.title}
            actions={
              concepts.length > 1 && (
                <Button
                  size="sm"
                  onClick={() => run({ kind: 'test-out', conceptIds: concepts.map((c) => c.concept.id) }, domain.title)}
                >
                  Test out of this domain
                </Button>
              )
            }
          />
          <ul className="divide-y divide-line">
            {concepts.map(({ concept, evidence, state, next }) => (
              <li key={concept.id} className="flex flex-wrap items-start justify-between gap-2 px-4 py-3">
                <div className="min-w-0">
                  <Link to={`/concepts/${concept.id}`} className="font-medium hover:underline">
                    {concept.title}
                  </Link>
                  {next && <p className="mt-0.5 text-[13px] text-muted">Next: {next.title}</p>}
                </div>
                <div className="text-right">
                  <Badge tone={STATE_TONE[state.state]} title={state.reason}>
                    {CONCEPT_STATE_LABEL[state.state]}
                  </Badge>
                  {state.state === 'learning' && !state.enoughEvidence && (
                    <p className="mt-1 text-xs text-muted">Not enough evidence</p>
                  )}
                  {evidence.assessable > 0 && (
                    <p className="mt-1 text-xs text-muted">
                      {evidence.shown} of {evidence.assessable} objectives
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      ))}
      {!groups.length && <p className="text-sm text-muted">No concept matches “{query}”.</p>}
    </div>
  )
}
