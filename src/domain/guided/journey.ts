/**
 * A concept's learning journey (docs/PART8_2_PLAN.md, section 5.4): its steps in the order the
 * method gives, from prerequisites to a delayed check, each linked to an existing resource and
 * marked with what the learner's own record shows. Steps with no resource are left out, never
 * invented. It suggests nothing new: the next step is still the concept's first action.
 */
import type { LessonMeta } from '@/content/meta'
import type { Concept } from '../content/knowledge'
import { resourceRoute } from '../content/resources'
import { lessonsTeaching } from '../concepts/next'
import type { ConceptState, ConceptStateResult } from '../concepts/states'
import type { LearningEvent } from '../types'

export type JourneyStepId =
  'prerequisites' | 'explanation' | 'worked-example' | 'guided-practice' | 'application' | 'retrieval' | 'delayed-check'

export type JourneyAdvice = 'required' | 'recommended' | 'optional'
export type JourneyStatus = 'done' | 'open' | 'not-due'

export interface JourneyStep {
  id: JourneyStepId
  title: string
  advice: JourneyAdvice
  status: JourneyStatus
  /** One line: what the step is, and what the status rests on. */
  detail: string
  /** A page to open, or a Test Out of the concept. */
  target: { kind: 'route'; route: string } | { kind: 'test-out'; conceptId: string }
  /** For a check that is not due yet. */
  dueAt?: number
}

export interface JourneyContext {
  knowledgeById: ReadonlyMap<string, Concept>
  lessons: readonly LessonMeta[]
  stateOf: (concept: Concept) => ConceptStateResult
  events: readonly LearningEvent[]
  /** Items the learner has answered or attempted at least once. */
  attempted: ReadonlySet<string>
  exists: (kind: 'question' | 'exercise' | 'design' | 'incident' | 'visualizer', id: string) => boolean
  titleOf: (kind: 'exercise' | 'design' | 'incident' | 'visualizer', id: string) => string | undefined
  now: number
}

const SHOWN: ReadonlySet<ConceptState> = new Set(['demonstrated', 'retained', 'needs-review'])
const UNSURE: ReadonlySet<ConceptState> = new Set(['not-assessed', 'learning', 'needs-practice'])
const KIND_WORD = { exercise: 'Code exercise', design: 'System design', incident: 'Incident' } as const

export function conceptJourney(concept: Concept, ctx: JourneyContext): JourneyStep[] {
  const state = ctx.stateOf(concept)
  const steps: JourneyStep[] = []
  const segmentRead = (lessonId: string, segmentId: string) =>
    ctx.events.some(
      (e) =>
        e.lessonId === lessonId &&
        e.segmentId === segmentId &&
        (e.type === 'segment-completed' || e.type === 'activity-skipped'),
    )

  const prereqs = concept.prerequisites.flatMap((p) => ctx.knowledgeById.get(p) ?? [])
  if (prereqs.length) {
    const open = prereqs.filter((p) => !SHOWN.has(ctx.stateOf(p).state))
    steps.push({
      id: 'prerequisites',
      title: 'Check the prerequisites',
      advice: 'recommended',
      status: open.length ? 'open' : 'done',
      detail: open.length
        ? `Not yet shown on your own: ${open.map((p) => p.title).join(', ')}.`
        : `Shown on your own: ${prereqs.map((p) => p.title).join(', ')}.`,
      target: { kind: 'route', route: `/concepts/${encodeURIComponent((open[0] ?? prereqs[0]!).id)}` },
    })
  }

  const lesson = lessonsTeaching(concept.id, ctx.lessons)[0]
  const explanation = lesson?.segments.find((s) => s.type === 'explanation')
  const primer = concept.resources.find((r) => r.kind === 'primer')
  const needsStudy = UNSURE.has(state.state)
  if (lesson && explanation) {
    const read = segmentRead(lesson.id, explanation.id)
    steps.push({
      id: 'explanation',
      title: 'Explanation',
      advice: needsStudy ? 'required' : 'optional',
      status: read ? 'done' : 'open',
      detail: `“${explanation.title}” in the lesson “${lesson.title}”.${read ? ' Read.' : ''}`,
      target: {
        kind: 'route',
        route: `/lessons/${encodeURIComponent(lesson.id)}?segment=${encodeURIComponent(explanation.id)}`,
      },
    })
  } else if (primer && resourceRoute(primer)) {
    steps.push({
      id: 'explanation',
      title: 'Explanation',
      advice: needsStudy ? 'required' : 'optional',
      status: 'open',
      detail: 'The primer for this topic. Reading is not recorded.',
      target: { kind: 'route', route: resourceRoute(primer)! },
    })
  }

  const worked = lesson?.segments.find((s) => s.type === 'worked-example')
  if (lesson && worked) {
    const read = segmentRead(lesson.id, worked.id)
    steps.push({
      id: 'worked-example',
      title: 'Worked example',
      advice: needsStudy ? 'recommended' : 'optional',
      status: read ? 'done' : 'open',
      detail: `“${worked.title}” in the lesson “${lesson.title}”.${read ? ' Read.' : ''}`,
      target: {
        kind: 'route',
        route: `/lessons/${encodeURIComponent(lesson.id)}?segment=${encodeURIComponent(worked.id)}`,
      },
    })
  }

  const visualizer = concept.resources.find((r) => r.kind === 'visualizer' && ctx.exists('visualizer', r.id))
  const guided = lesson?.segments.find((s) => s.type === 'guided')
  if (lesson && guided) {
    const read = segmentRead(lesson.id, guided.id)
    steps.push({
      id: 'guided-practice',
      title: 'Guided practice',
      advice: 'optional',
      status: read ? 'done' : 'open',
      detail: `“${guided.title}” in the lesson. Guided answers are assisted: they show progress, not evidence.`,
      target: {
        kind: 'route',
        route: `/lessons/${encodeURIComponent(lesson.id)}?segment=${encodeURIComponent(guided.id)}`,
      },
    })
  } else if (visualizer) {
    steps.push({
      id: 'guided-practice',
      title: 'Guided practice',
      advice: 'optional',
      status: 'open',
      detail: `The visualizer “${ctx.titleOf('visualizer', visualizer.id) ?? visualizer.id}”: predict, then watch. Practice, not evidence.`,
      target: { kind: 'route', route: `/visualizers/${encodeURIComponent(visualizer.id)}` },
    })
  }

  const application = concept.assessments.find(
    (a): a is typeof a & { kind: 'exercise' | 'design' | 'incident' } =>
      (a.kind === 'exercise' || a.kind === 'design' || a.kind === 'incident') && ctx.exists(a.kind, a.id),
  )
  if (application) {
    const route = resourceRoute({ kind: application.kind, id: application.id })
    const title = ctx.titleOf(application.kind, application.id)
    if (route && title) {
      const done = ctx.attempted.has(application.id)
      steps.push({
        id: 'application',
        title: 'Application',
        advice: 'recommended',
        status: done ? 'done' : 'open',
        detail: `${KIND_WORD[application.kind]}: ${title}.${done ? ' Attempted.' : ''}`,
        target: { kind: 'route', route },
      })
    }
  }

  const questions = concept.assessments.filter((a) => a.kind === 'question' && ctx.exists('question', a.id))
  if (questions.length) {
    const shown = SHOWN.has(state.state)
    steps.push({
      id: 'retrieval',
      title: 'Independent retrieval',
      advice: 'required',
      status: shown ? 'done' : 'open',
      detail: shown
        ? 'Shown in your independent answers.'
        : 'A short Test Out from memory, without hints: the evidence that counts.',
      target: { kind: 'test-out', conceptId: concept.id },
    })
    if (state.state === 'retained' || state.delayedCheckDueAt !== undefined || state.state === 'needs-review') {
      const due = state.delayedCheckDueAt
      const notDue = due !== undefined && due > ctx.now
      steps.push({
        id: 'delayed-check',
        title: 'Delayed retention check',
        advice: 'recommended',
        status: state.state === 'retained' ? 'done' : notDue ? 'not-due' : 'open',
        detail:
          state.state === 'retained'
            ? 'Retained: a correct answer some time after you first showed it.'
            : notDue
              ? 'A check some days after you first showed it, when remembering takes effort.'
              : 'Due now: answering again after a gap shows what you kept.',
        target: { kind: 'test-out', conceptId: concept.id },
        ...(notDue ? { dueAt: due } : {}),
      })
    }
  }
  return steps
}
