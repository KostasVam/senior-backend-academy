import { useMemo } from 'react'
import { Link } from 'react-router'
import { useApp, useDerived, useMeta } from '@/app/store'
import { conceptState } from '@/domain/concepts/states'
import { weekPrompt } from '@/domain/guided/handoff'
import { progressCounts } from '@/domain/guided/progress'
import { academyLink } from '@/ui/academyLink'
import { CopyForCoach } from '@/ui/CopyForCoach'
import { Card } from '@/ui/primitives'
import { useConceptContext } from '../concepts/useConceptActions'

interface Count {
  label: string
  value: string
  text: string
  to: string
  link: string
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** Eight counts from the learner's own record (docs/PART8_2_PLAN.md, section 5.7). */
export function ProgressCounts() {
  const meta = useMeta()
  const derived = useDerived()
  const ctx = useConceptContext()
  const projects = useApp((s) => s.projects)
  const c = useMemo(
    () =>
      progressCounts({
        knowledge: meta.knowledge,
        stateOf: (k) => conceptState(k, ctx.evidence.get(k.id), ctx),
        attempts: ctx.attempts,
        events: ctx.events,
        reviews: derived.reviews,
        questionIds: ctx.questionIds,
        projects: Object.values(projects),
        evidenceOptions: derived.evidenceOptions,
        now: ctx.now,
      }),
    [meta, ctx, derived, projects],
  )
  const p = c.practical
  const counts: Count[] = [
    {
      label: 'Lessons studied',
      value: `${c.lessons.completed} completed`,
      text: `${plural(c.lessons.started, 'lesson')} started. Studying is effort, not evidence; reading primers is not recorded.`,
      to: '/lessons',
      link: 'Lessons',
    },
    {
      label: 'Shown on your own',
      value: `${c.demonstrated} of ${c.conceptsTotal} concepts`,
      text: 'Concepts your independent answers demonstrate, without hints or a recent look at the answer.',
      to: '/concepts',
      link: 'Concepts',
    },
    {
      label: 'Retained',
      value: plural(c.retained, 'concept'),
      text: 'Shown again some days later, when remembering took effort.',
      to: '/analytics',
      link: 'Analytics',
    },
    {
      label: 'Confirmed misconceptions',
      value: plural(c.misconceptions, 'item'),
      text: 'Answered wrong while sure, and not yet answered right since.',
      to: '/analytics',
      link: 'Analytics',
    },
    {
      label: 'Not yet assessed',
      value: plural(c.notAssessed, 'concept'),
      text: 'No independent answer yet. This says nothing either way about what you know.',
      to: '/foundations',
      link: 'Foundations',
    },
    {
      label: 'Practical work',
      value: `${p.exercisesSolved} of ${plural(p.exercisesAttempted, 'exercise')} solved`,
      text: `${plural(p.designs, 'design')} and ${plural(p.incidents, 'incident')} attempted; ${p.projectsFinished} of ${plural(p.projectsStarted, 'project')} finished (self-reported).`,
      to: '/practise',
      link: 'Practise',
    },
    {
      label: 'Self-assessed answers',
      value: plural(c.selfAssessed, 'answer'),
      text: 'Graded with your own rubric: they count, with a cap, because no one checked them.',
      to: '/analytics',
      link: 'Analytics',
    },
    {
      label: 'Reviews due',
      value: plural(c.reviewsDue, 'review'),
      text: 'Questions whose spaced review is due now.',
      to: '/practise',
      link: 'Practise',
    },
  ]
  return (
    <section aria-labelledby="progress-counts">
      <h2 id="progress-counts" className="sr-only">
        Your record
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {counts.map((x) => (
          <li key={x.label}>
            <Card className="h-full p-4">
              <p className="text-[13px] text-muted">{x.label}</p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums">{x.value}</p>
              <p className="mt-1 text-[13px] text-muted">{x.text}</p>
              <Link to={x.to} className="mt-1 inline-block text-[13px] underline">
                {x.link}
              </Link>
            </Card>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[13px] text-muted">
        Counts, not a score: there is no readiness percentage, and finished activities are never counted as mastery.
      </p>
      <div className="mt-3">
        <CopyForCoach label="Copy for my Coach: review my week" build={() => weekPrompt(c, academyLink)} />
      </div>
    </section>
  )
}
