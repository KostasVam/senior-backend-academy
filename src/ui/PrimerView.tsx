import type { Primer } from '@/domain/content/primer'
import { RichText } from './RichText'

function Points({ title, items }: { title: string; items: string[] }) {
  return (
    <>
      <h4 className="mt-3 mb-1 text-[13px] font-semibold">{title}</h4>
      <ul className="list-disc space-y-1 pl-5 text-[13px]">
        {items.map((p, i) => (
          <li key={i}>
            <RichText inline text={p} />
          </li>
        ))}
      </ul>
    </>
  )
}

/** The short orientation for one subtopic. It always says how far it was checked. */
export function PrimerView({ primer }: { primer: Primer }) {
  return (
    <div>
      <RichText text={primer.summary} className="text-[13px]" />
      <Points title="Be able to explain" items={primer.keyPoints} />
      <Points title="Where experienced engineers still slip" items={primer.pitfalls} />
      <h4 className="mt-3 mb-1 text-[13px] font-semibold">What the interviewer is looking for</h4>
      <RichText text={primer.interviewAngle} className="text-[13px]" />
      <p className="mt-2 text-xs text-muted">
        A primer is an orientation, not a source: check the details against the reading list.
        {primer.review.status === 'draft' ? ' This one is a draft and has not had a second reading yet.' : ''}
      </p>
    </div>
  )
}
