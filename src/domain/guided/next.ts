/**
 * What to do after an activity (docs/PART8_2_PLAN.md, section 5.5): at most a few next steps,
 * each from a relation the curriculum already declares (a concept's assessments, the lessons
 * that teach it, its prerequisites). Where no relation exists, nothing is offered: no link is
 * guessed. Pure functions of content.
 */
import type { LessonMeta } from '@/content/meta'
import type { Concept } from '../content/knowledge'
import { resourceRoute } from '../content/resources'
import { lessonsTeaching } from '../concepts/next'

export interface NextStep {
  title: string
  /** Why it follows, in a few words. */
  reason: string
  route: string
}

type Exists = (kind: 'question' | 'exercise' | 'design' | 'incident', id: string) => boolean

/** The concepts whose declared assessments include this item. */
export function conceptsAssessing(itemId: string, knowledge: readonly Concept[]): Concept[] {
  return knowledge.filter((c) => c.assessments.some((a) => a.id === itemId))
}

/** Where a concept is explained: its lesson's worked example or explanation, else its primer, else its page. */
export function explanationOf(concept: Concept, lessons: readonly LessonMeta[]): NextStep {
  const lesson = lessonsTeaching(concept.id, lessons)[0]
  if (lesson) {
    const segment =
      lesson.segments.find((s) => s.type === 'worked-example') ?? lesson.segments.find((s) => s.type === 'explanation')
    return {
      title: `${concept.title}: study “${lesson.title}”`,
      reason: segment?.type === 'worked-example' ? 'its worked example' : 'its explanation',
      route: `/lessons/${encodeURIComponent(lesson.id)}${segment ? `?segment=${encodeURIComponent(segment.id)}` : ''}`,
    }
  }
  const primer = concept.resources.find((r) => r.kind === 'primer')
  const route = primer && resourceRoute(primer)
  if (route) return { title: `${concept.title}: read the primer`, reason: 'its explanation', route }
  return { title: concept.title, reason: 'the concept page', route: `/concepts/${encodeURIComponent(concept.id)}` }
}

/** After a wrong or partly wrong answer: where each concept the item assesses is explained (at most two). */
export function studyAfterMistake(
  itemId: string,
  knowledge: readonly Concept[],
  lessons: readonly LessonMeta[],
): NextStep[] {
  // Concepts explained in the same place share one link, named after all of them.
  const byRoute = new Map<string, { step: NextStep; concepts: Concept[] }>()
  for (const c of conceptsAssessing(itemId, knowledge)) {
    const step = explanationOf(c, lessons)
    const group = byRoute.get(step.route)
    if (group) group.concepts.push(c)
    else byRoute.set(step.route, { step, concepts: [c] })
  }
  return [...byRoute.values()].slice(0, 2).map(({ step, concepts }) =>
    concepts.length === 1 || !step.title.startsWith(`${concepts[0]!.title}`)
      ? step
      : {
          ...step,
          title: `${concepts.map((c) => c.title).join(' and ')}${step.title.slice(concepts[0]!.title.length)}`,
        },
  )
}

const APPLICATION_KINDS = new Set(['exercise', 'design', 'incident'])
const KIND_WORD = { exercise: 'Code exercise', design: 'System design', incident: 'Incident' } as const

/**
 * At the end of a lesson: applying its concepts (exercises, designs and incidents declared as
 * their assessments), then a lesson that builds on them (one whose concept lists a taught
 * concept as a prerequisite). At most three.
 */
export function nextAfterLesson(
  lesson: Pick<LessonMeta, 'id' | 'objectives'>,
  knowledgeById: ReadonlyMap<string, Concept>,
  lessons: readonly LessonMeta[],
  exists: Exists,
  titleOf: (kind: 'exercise' | 'design' | 'incident', id: string) => string | undefined,
): NextStep[] {
  const taught = [...new Set(lesson.objectives.map((o) => o.concept))]
  const steps: NextStep[] = []
  const seen = new Set<string>()
  for (const id of taught) {
    const concept = knowledgeById.get(id)
    for (const a of concept?.assessments ?? []) {
      if (!APPLICATION_KINDS.has(a.kind) || seen.has(a.id)) continue
      const kind = a.kind as 'exercise' | 'design' | 'incident'
      const route = exists(kind, a.id) ? resourceRoute({ kind, id: a.id }) : undefined
      const title = titleOf(kind, a.id)
      if (!route || !title || !concept) continue
      seen.add(a.id)
      steps.push({ title: `${KIND_WORD[kind]}: ${title}`, reason: `applies ${concept.title}`, route })
      if (steps.length >= 2) break
    }
    if (steps.length >= 2) break
  }
  const builds = lessons.find(
    (l) =>
      l.id !== lesson.id &&
      l.objectives.some((o) => knowledgeById.get(o.concept)?.prerequisites.some((p) => taught.includes(p))),
  )
  if (builds) {
    const on = builds.objectives
      .flatMap((o) => knowledgeById.get(o.concept)?.prerequisites ?? [])
      .find((p) => taught.includes(p))
    steps.push({
      title: `Next lesson: ${builds.title}`,
      reason: `builds on ${knowledgeById.get(on ?? '')?.title ?? 'what this lesson taught'}`,
      route: `/lessons/${encodeURIComponent(builds.id)}`,
    })
  }
  return steps.slice(0, 3)
}

/** After a Code Lab exercise: other exercises declared for the same concepts, then the concept page. */
export function nextAfterExercise(
  exerciseId: string,
  knowledge: readonly Concept[],
  exists: Exists,
  titleOf: (id: string) => string | undefined,
): NextStep[] {
  const concepts = conceptsAssessing(exerciseId, knowledge)
  const steps: NextStep[] = []
  for (const c of concepts) {
    for (const a of c.assessments) {
      if (a.kind !== 'exercise' || a.id === exerciseId || steps.some((s) => s.route.endsWith(`/${a.id}`))) continue
      const title = titleOf(a.id)
      if (!exists('exercise', a.id) || !title) continue
      steps.push({
        title: `Code exercise: ${title}`,
        reason: `also on ${c.title}`,
        route: `/code/${encodeURIComponent(a.id)}`,
      })
      if (steps.length >= 2) break
    }
    if (steps.length >= 2) break
  }
  const first = concepts[0]
  if (first)
    steps.push({ title: first.title, reason: 'the concept page', route: `/concepts/${encodeURIComponent(first.id)}` })
  return steps.slice(0, 3)
}

/** Appends `from=today` to a route, so the end of the activity can offer the way back. */
export function withFromToday(route: string): string {
  return `${route}${route.includes('?') ? '&' : '?'}from=today`
}
