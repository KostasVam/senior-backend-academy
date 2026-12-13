import { useMemo } from 'react'
import { Link } from 'react-router'
import { useApp } from '@/app/store'
import { studyAfterMistake } from '@/domain/guided/next'

/**
 * After a wrong or partly wrong answer: where the concepts this question assesses are explained
 * (docs/PART8_2_PLAN.md, section 5.5). Only declared relations; nothing when there are none.
 */
export function StudyWhy({ itemId }: { itemId: string }) {
  // Without loaded content (a page rendered on its own) there is simply nothing to link.
  const meta = useApp((s) => s.meta)
  const steps = useMemo(() => (meta ? studyAfterMistake(itemId, meta.knowledge, meta.lessons) : []), [itemId, meta])
  if (!steps.length) return null
  return (
    <section aria-labelledby={`why-${itemId}`} className="rounded-md border border-line bg-surface px-3 py-2.5">
      <h3 id={`why-${itemId}`} className="text-sm font-semibold">
        Study why
      </h3>
      <ul className="mt-1 space-y-1 text-[13px]">
        {steps.map((s) => (
          <li key={s.route}>
            <Link to={s.route} className="underline">
              {s.title}
            </Link>{' '}
            <span className="text-muted">· {s.reason}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
