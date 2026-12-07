import { Link, useParams } from 'react-router'
import { useContent } from '@/app/store'
import type { Comparison } from '@/domain/content/explorer'
import { RichText } from '@/ui/RichText'
import { References } from '@/ui/question/Feedback'
import { Badge, ButtonLink, Card, CardHeader, EmptyState, PageHeader } from '@/ui/primitives'

export function ReviewLine({ review }: { review: Comparison['review'] }) {
  const who =
    review.by === 'second-model'
      ? 'a second model, which is not independent verification'
      : review.by === 'human'
        ? 'a person'
        : 'its author only'
  return (
    <p className="text-xs text-muted">
      {review.status === 'draft' ? 'Draft: not yet reviewed.' : `Reviewed on ${review.on} by ${who}.`}
      {review.limitations ? ` ${review.limitations}` : ''}
    </p>
  )
}

export function ComparisonsPage() {
  const content = useContent()
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader
        title="Comparisons"
        description="Ideas that are easy to mix up, side by side: the purpose they share, how each works, what it assumes, where it stops working, how it fails, and when to choose which."
        actions={<ButtonLink to="/concepts">Concept Explorer</ButtonLink>}
      />
      {content.comparisons.length === 0 ? (
        <EmptyState title="No comparisons yet" />
      ) : (
        <Card>
          <ul className="divide-y divide-line">
            {content.comparisons.map((c) => (
              <li key={c.id} className="p-4">
                <Link to={`/compare/${c.id}`} className="font-medium underline-offset-2 hover:underline">
                  {c.title}
                </Link>
                {c.review.status === 'draft' && (
                  <Badge tone="warn" className="ml-2">
                    Draft content
                  </Badge>
                )}
                <p className="mt-1 text-sm text-muted">{c.options.map((o) => o.label).join(' · ')}</p>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}

const ROWS: { key: 'mechanism' | 'assumes' | 'goodFor' | 'limits' | 'failsBy'; label: string }[] = [
  { key: 'mechanism', label: 'How it works' },
  { key: 'assumes', label: 'What it assumes' },
  { key: 'goodFor', label: 'Good for' },
  { key: 'limits', label: 'Limits' },
  { key: 'failsBy', label: 'How it fails in production' },
]

function ComparisonTable({ comparison }: { comparison: Comparison }) {
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Side-by-side comparison, scrolls sideways">
      <table className="w-full min-w-[40rem] border-collapse text-sm">
        <caption className="sr-only">{comparison.title}</caption>
        <thead>
          <tr>
            <td className="w-36" />
            {comparison.options.map((o) => (
              <th key={o.label} scope="col" className="border-b border-line p-2 text-left font-semibold">
                {o.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROWS.map((row) => (
            <tr key={row.key} className="align-top">
              <th scope="row" className="border-b border-line p-2 text-left font-medium text-muted">
                {row.label}
              </th>
              {comparison.options.map((o) => (
                <td key={o.label} className="border-b border-line p-2">
                  <RichText text={o[row.key]} inline />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function ComparisonPage() {
  const { id } = useParams()
  const content = useContent()
  const comparison = content.comparisons.find((c) => c.id === id)
  if (!comparison)
    return <EmptyState title="Comparison not found" action={<ButtonLink to="/compare">All comparisons</ButtonLink>} />
  const concepts = comparison.concepts.map((c) => content.knowledgeById.get(c)).filter((c) => c !== undefined)
  const practice = [
    ...new Set(concepts.flatMap((c) => c.assessments.filter((a) => a.kind === 'question').map((a) => a.id))),
  ]
    .map((qid) => content.questionById.get(qid))
    .filter((q) => q !== undefined)
    .slice(0, 6)
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader
        title={comparison.title}
        description={<RichText text={comparison.sharedPurpose} inline />}
        actions={<ButtonLink to="/compare">All comparisons</ButtonLink>}
      />
      {comparison.review.status === 'draft' && <Badge tone="warn">Draft content</Badge>}
      <Card className="p-4">
        <h2 className="mb-1 font-semibold">Why they get mixed up</h2>
        <RichText text={comparison.confusion} />
      </Card>
      <Card className="p-4">
        <ComparisonTable comparison={comparison} />
      </Card>
      <Card>
        <CardHeader title="Which to choose" />
        <ul className="divide-y divide-line">
          {comparison.decision.map((d, i) => (
            <li key={i} className="p-3 text-sm">
              <p>
                <span className="text-muted">When </span>
                <RichText text={d.when} inline />
              </p>
              <p className="mt-1">
                <span className="font-medium">Prefer {d.prefer}</span>: <RichText text={d.because} inline />
              </p>
            </li>
          ))}
        </ul>
      </Card>
      <Card className="space-y-3 p-4">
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
        {practice.length > 0 && (
          <>
            <h2 className="font-semibold">Check yourself</h2>
            <p className="text-sm text-muted">
              Reading this page is not evidence. These questions on the same concepts are.
            </p>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {practice.map((q) => (
                <li key={q.id}>
                  <Link to={`/question/${q.id}`} className="underline underline-offset-2">
                    {q.title}
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
        <h2 className="font-semibold">Sources</h2>
        <References references={comparison.references} />
        <ReviewLine review={comparison.review} />
      </Card>
    </div>
  )
}
