/**
 * What to do next on one registry concept: a ranked list of suggested activities, each with
 * the rule that produced it and a one-sentence reason.
 *
 * The rules, in priority order:
 *  1. misconception       the latest independent answer is wrong, and a confident mistake on the
 *                         concept is unresolved: the latest independent answer on its question
 *                         is not correct (`isConfidentMistake`, `confidentMistakesByItem`)
 *                         -> study the worked example or explanation, not the same item again
 *  2. repeated-failure    two or more independent wrong answers and the concept not shown
 *                         -> the foundational explanation, or the primer
 *  3. prerequisite-gap    a wrong answer here, and a prerequisite not shown (`shownStatus`)
 *                         -> look at the prerequisite first
 *  4. no-evidence         no independent attempt yet (never treated as failure)
 *                         -> Test Out if it may be known already, the lesson if it is new
 *  5. objectives-open     some assessable objective has no independent correct answer
 *                         -> a question on that objective, or the lesson
 *  6. narrow-evidence     correct answers only recognised an option
 *                         -> a question that asks for the mechanism or an application
 *  7. retention-check     demonstrated, and a week has passed since the first correct answer
 *                         with no delayed evidence yet; or the concept needs review
 *                         (states.ts) -> a short Test Out, which prefers unseen questions
 * Confidence alone never counts: only correct independent answers do.
 *
 * A suggestion the learner sets aside is recorded as a learning event, and that rule is not
 * suggested again for the concept for a week. Pure: the same inputs give the same list.
 */
import type { Concept, DeclarableDimension } from '@/domain/content/knowledge'
import type { LessonMeta } from '@/content/meta'
import type { Attempt, LearningEvent } from '@/domain/types'
import { hasIndependentEvidence, type ConceptEvidence } from './evidence'
import { conceptShown, conceptState, shownStatus } from './states'
import { lessonsByConcept, overridesByConcept, recentlyAnsweredItems } from './indexes'

export type ConceptRule =
  | 'misconception'
  | 'repeated-failure'
  | 'prerequisite-gap'
  | 'no-evidence'
  | 'objectives-open'
  | 'narrow-evidence'
  | 'retention-check'

export type ConceptActionTarget =
  | { kind: 'lesson'; lessonId: string; segmentId?: string }
  | { kind: 'primer'; id: string }
  | { kind: 'test-out'; conceptIds: string[] }
  | { kind: 'practice'; itemIds: string[] }
  | { kind: 'concept'; conceptId: string }
  /** A Code Lab exercise (Part 9B, AI-047): for an objective that only an exercise assesses. */
  | { kind: 'exercise'; id: string }

export interface ConceptAction {
  rule: ConceptRule
  title: string
  reason: string
  target: ConceptActionTarget
}

export const OVERRIDE_QUIET_MS = 7 * 24 * 3_600_000
const BEYOND_RECOGNITION: readonly DeclarableDimension[] = [
  'recall',
  'mechanism',
  'application',
  'troubleshooting',
  'transfer',
  'communication',
]

export interface ConceptContext {
  concepts: ReadonlyMap<string, Concept>
  evidence: ReadonlyMap<string, ConceptEvidence>
  lessons: readonly LessonMeta[]
  /** Question ids that exist, for picking practice and judging whether Test Out can work. */
  questionIds: ReadonlySet<string>
  /**
   * Code Lab exercises that exist (Part 9B, AI-047). With it, an objective that only an exercise
   * assesses points to that exercise; without it, to the explanation, as in Part 9A.
   */
  exerciseIds?: ReadonlySet<string>
  attempts: readonly Attempt[]
  events: readonly LearningEvent[]
  now: number
}

export function lessonsTeaching<L extends LessonMeta>(conceptId: string, lessons: readonly L[]): L[] {
  return [...(lessonsByConcept(lessons).get(conceptId) ?? [])]
}

export function conceptActions(concept: Concept, ctx: ConceptContext): ConceptAction[] {
  const e = ctx.evidence.get(concept.id)
  const lesson = lessonsTeaching(concept.id, ctx.lessons)[0]
  const primer = concept.resources.find((r) => r.kind === 'primer')
  const questions = concept.assessments.filter((m) => m.kind === 'question' && ctx.questionIds.has(m.id))
  const recent = recentlyAnsweredItems(ctx.attempts, ctx.now)
  const out: ConceptAction[] = []

  const study = (rule: ConceptRule, reason: string, prefer: 'worked-example' | 'explanation') => {
    if (lesson) {
      const segment =
        lesson.segments.find((s) => s.type === prefer) ?? lesson.segments.find((s) => s.type === 'explanation')
      out.push({
        rule,
        title: `Study “${lesson.title}”`,
        reason,
        target: { kind: 'lesson', lessonId: lesson.id, ...(segment ? { segmentId: segment.id } : {}) },
      })
    } else if (primer) {
      out.push({ rule, title: 'Read the primer', reason, target: { kind: 'primer', id: primer.id } })
    }
  }

  const timeline = e?.timeline ?? []
  const wrong = timeline.filter((t) => !t.correct).length
  const success = conceptShown(concept, e, ctx.now)
  const latest = timeline.at(-1)

  // An unresolved confident mistake: the latest independent answer on its question is not correct,
  // the rule of `confidentMistakesByItem` (P9A.13 review: any later correct answer used to resolve it).
  const latestOnItem = new Map<string, boolean>()
  const mistaken = new Set<string>()
  for (const t of timeline) {
    latestOnItem.set(t.itemId, t.correct)
    if (t.confidentMistake) mistaken.add(t.itemId)
  }
  const unresolved = [...mistaken].some((id) => latestOnItem.get(id) === false)
  if (latest && !latest.correct && unresolved) {
    study(
      'misconception',
      'Your latest answer here was wrong although you were sure of it. A misconception is corrected by studying why, not by retrying the same question.',
      'worked-example',
    )
  } else if (!success && wrong >= 2) {
    study(
      'repeated-failure',
      `${wrong} answers on this concept were wrong. Start again from the foundational explanation rather than repeating the same questions.`,
      'explanation',
    )
  }

  if (wrong > 0) {
    for (const id of concept.prerequisites) {
      const p = ctx.concepts.get(id)
      if (!p) continue
      const status = shownStatus(p, ctx.evidence.get(id), ctx.now)
      if (status === 'shown') continue
      const none = status === 'none'
      out.push({
        rule: 'prerequisite-gap',
        title: `Check the prerequisite “${p.title}”`,
        reason: none
          ? `This concept builds on ${p.title}, where there is no evidence yet. Checking it first may explain the mistakes here.`
          : `This concept builds on ${p.title}, which is not shown yet.`,
        target: { kind: 'concept', conceptId: id },
      })
    }
  }

  if (!hasIndependentEvidence(e)) {
    const reason = 'There is no evidence on this concept yet. That is not a failure: '
    if (questions.length >= 2)
      out.push({
        rule: 'no-evidence',
        title: 'Test out',
        reason: `${reason}if you already know it, a short Test Out shows it.`,
        target: { kind: 'test-out', conceptIds: [concept.id] },
      })
    study('no-evidence', `${reason}if it is new to you, start with the explanation.`, 'explanation')
    return dedupe(filterOverridden(concept.id, out, ctx))
  }

  // Essential objectives first: they are the ones a demonstrated concept needs.
  // An objective only a Code Lab exercise assesses is included, so that it is named (P9A.13 review).
  const exercises = concept.assessments.filter((m) => m.kind === 'exercise')
  const assessable = concept.objectives
    .filter((o) => questions.some((m) => m.objective === o.id) || exercises.some((m) => m.objective === o.id))
    .sort((a, b) => Number(b.relevance === 'essential') - Number(a.relevance === 'essential'))
  const open = assessable.filter((o) => !e!.objectivesDemonstrated.includes(o.id))
  if (open.length) {
    const objective = open[0]!
    const item = questions.find((m) => m.objective === objective.id && !recent.has(m.id))
    if (item) {
      out.push({
        rule: 'objectives-open',
        title: 'Answer a question on an objective not yet shown',
        reason: `No correct independent answer yet for: ${objective.text}`,
        target: { kind: 'practice', itemIds: [item.id] },
      })
    } else if (!questions.some((m) => m.objective === objective.id)) {
      const exercise = ctx.exerciseIds && exercises.find((m) => m.objective === objective.id && ctx.exerciseIds!.has(m.id))
      if (exercise)
        out.push({
          rule: 'objectives-open',
          title: 'Solve the Code Lab exercise for this objective',
          reason: `Only a Code Lab exercise assesses this objective: ${objective.text}. Solving it without help shows it; a Test Out cannot.`,
          target: { kind: 'exercise', id: exercise.id },
        })
      study(
        'objectives-open',
        `Only a Code Lab exercise assesses this objective: ${objective.text}. Solve it in the Code Lab to show it; a Test Out cannot.`,
        'explanation',
      )
    } else study('objectives-open', `No correct independent answer yet for: ${objective.text}`, 'explanation')
  } else if (e) {
    const deeper = Object.entries(e.byDimension).some(
      ([d, x]) => BEYOND_RECOGNITION.includes(d as DeclarableDimension) && x.independentCorrect > 0,
    )
    if (!deeper) {
      const item = questions.find((m) => m.dimensions.some((d) => BEYOND_RECOGNITION.includes(d)) && !recent.has(m.id))
      if (item) {
        out.push({
          rule: 'narrow-evidence',
          title: 'Show the mechanism, not only the right option',
          reason:
            'Every correct answer so far recognised an option. A question on the mechanism or an application shows deeper understanding.',
          target: { kind: 'practice', itemIds: [item.id] },
        })
      }
    }
  }

  const state = conceptState(concept, e, ctx)
  const delayedDue =
    state.state === 'demonstrated' && state.delayedCheckDueAt !== undefined && ctx.now >= state.delayedCheckDueAt
  if ((delayedDue || state.state === 'needs-review') && questions.length >= 2) {
    out.push({
      rule: 'retention-check',
      title: 'Check that it has lasted',
      reason: delayedDue
        ? 'A week or more has passed since the first correct answer. A short Test Out, on questions not seen before where possible, shows whether it has lasted.'
        : `${state.reason} A short Test Out shows whether it is retained.`,
      target: { kind: 'test-out', conceptIds: [concept.id] },
    })
  }
  return dedupe(filterOverridden(concept.id, out, ctx))
}

function filterOverridden(conceptId: string, actions: ConceptAction[], ctx: ConceptContext): ConceptAction[] {
  const quiet = new Set(
    (overridesByConcept(ctx.events).get(conceptId) ?? [])
      .filter(
        (ev) =>
          ev.type === 'recommendation-overridden' &&
          ev.conceptId === conceptId &&
          ev.rule &&
          ctx.now - ev.at < OVERRIDE_QUIET_MS &&
          ev.at <= ctx.now,
      )
      .map((ev) => ev.rule!),
  )
  return actions.filter((a) => !quiet.has(a.rule))
}

function dedupe(actions: ConceptAction[]): ConceptAction[] {
  const seen = new Set<string>()
  return actions.filter((a) => {
    const key = JSON.stringify(a.target)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}
