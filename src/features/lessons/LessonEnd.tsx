/**
 * The end of a lesson (docs/PART8_2_PLAN.md, section 5.5): what was done, then at most three
 * next steps from declared relations, and the way back to Today when Today started the lesson.
 */
import { useMemo } from 'react'
import { Link } from 'react-router'
import { useMeta } from '@/app/store'
import type { Lesson } from '@/domain/content/lesson'
import { nextAfterLesson } from '@/domain/guided/next'
import { ButtonLink, Card } from '@/ui/primitives'

export function LessonEnd({
  lesson,
  completed,
  fromToday,
}: {
  lesson: Lesson
  completed: boolean
  fromToday: boolean
}) {
  // The metadata, which is complete: a lesson page loads only its own body (Part 9B, P9B.4).
  const content = useMeta()
  const steps = useMemo(
    () =>
      nextAfterLesson(
        lesson,
        content.knowledgeById,
        content.lessons,
        (kind, id) =>
          kind === 'exercise'
            ? content.exerciseById.has(id)
            : kind === 'design'
              ? content.designById.has(id)
              : kind === 'incident'
                ? content.incidentById.has(id)
                : content.questionById.has(id),
        (kind, id) =>
          (kind === 'exercise'
            ? content.exerciseById.get(id)
            : kind === 'design'
              ? content.designById.get(id)
              : content.incidentById.get(id)
          )?.title,
      ),
    [lesson, content],
  )
  const concepts = [...new Set(lesson.objectives.map((o) => o.concept))].flatMap(
    (c) => content.knowledgeById.get(c) ?? [],
  )
  return (
    <Card className="mt-4 border-accent p-4 sm:p-5" aria-labelledby="lesson-end">
      <h2 id="lesson-end" className="text-base font-semibold">
        End of the lesson
      </h2>
      <p className="mt-1 text-[13px] text-muted">
        {completed
          ? 'Every checkpoint has been answered. Finishing a lesson is study; your independent answers are the evidence.'
          : 'Some checkpoints are still unanswered; they are marked in the outline. Finishing a lesson is study; your independent answers are the evidence.'}
      </p>
      <h3 className="mt-3 text-[13px] font-semibold">Next</h3>
      {steps.length ? (
        <ul className="mt-1 space-y-1.5 text-[13px]">
          {steps.map((s) => (
            <li key={s.route}>
              <Link to={s.route} className="font-medium underline">
                {s.title}
              </Link>{' '}
              <span className="text-muted">· {s.reason}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-[13px] text-muted">No follow-up activity is linked to this lesson yet.</p>
      )}
      {concepts.length > 0 && (
        <p className="mt-3 text-[13px] text-muted">
          What you can now show on your own is on the concept pages:{' '}
          {concepts.map((c, i) => (
            <span key={c.id}>
              {i > 0 && ', '}
              <Link to={`/concepts/${c.id}`} className="underline">
                {c.title}
              </Link>
            </span>
          ))}
          .
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {fromToday ? (
          <ButtonLink variant="primary" to="/plan">
            Back to Today
          </ButtonLink>
        ) : (
          <ButtonLink to="/plan">Today</ButtonLink>
        )}
        <ButtonLink to="/lessons">All lessons</ButtonLink>
      </div>
    </Card>
  )
}
