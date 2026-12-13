import { useMemo } from 'react'
import { Link } from 'react-router'
import { useMeta } from '@/app/store'
import { nextAfterExercise } from '@/domain/guided/next'

/** After an exercise: others declared for the same concepts, and the concept page (section 5.5). */
export function ExerciseNext({ exerciseId }: { exerciseId: string }) {
  const meta = useMeta()
  const steps = useMemo(
    () =>
      nextAfterExercise(
        exerciseId,
        meta.knowledge,
        (kind, id) => kind === 'exercise' && meta.exerciseById.has(id),
        (id) => meta.exerciseById.get(id)?.title,
      ),
    [exerciseId, meta],
  )
  return (
    <section aria-labelledby="exercise-next">
      <h3 id="exercise-next" className="text-sm font-semibold">
        Next
      </h3>
      {steps.length ? (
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
      ) : (
        <p className="mt-1 text-[13px] text-muted">
          No follow-up activity is linked to this exercise yet.{' '}
          <Link to="/code" className="underline">
            All exercises
          </Link>
        </p>
      )}
    </section>
  )
}
