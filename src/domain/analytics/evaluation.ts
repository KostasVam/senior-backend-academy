/**
 * A local, transparent look at one learner's results around instruction (specification
 * section 33, docs/LEARNING_SCIENCE.md "Evaluating the application itself").
 *
 * For each concept a lesson has taught, independent answers fall into four phases:
 * - before: diagnostic answers, and any answer before the first lesson activity on the concept;
 * - right after: within a day of that first lesson activity;
 * - delayed: a week or more after it, on a question not answered before;
 * - transfer: on a question registered as transfer evidence, after the first lesson activity.
 *
 * A delayed answer to a question already answered is counted apart and left out of the delayed
 * phase, because familiarity with the item inflates it. Nothing here is a measure of the
 * application's effect: the phases differ in difficulty and items, and the learner chose what
 * and when to study. Pure.
 */
import { classifyEvidence, type EvidenceOptions } from '@/domain/evidence/classify'
import type { Concept } from '@/domain/content/knowledge'
import type { LessonMeta } from '@/content/meta'
import { DAY_MS } from '@/domain/constants'
import type { Attempt, LearningEvent } from '@/domain/types'

export const EVALUATION_PHASES = ['before', 'after', 'delayed', 'transfer'] as const
export type EvaluationPhase = (typeof EVALUATION_PHASES)[number]

export const PHASE_LABEL: Record<EvaluationPhase, string> = {
  before: 'Before instruction',
  after: 'Right after',
  delayed: 'A week or more later',
  transfer: 'Transfer',
}

/** "Right after" ends this long after the first lesson activity on a concept. */
export const IMMEDIATE_WINDOW_MS = DAY_MS
/** "Delayed" starts this long after the first lesson activity on a concept. */
export const DELAYED_AFTER_MS = 7 * DAY_MS

export interface PhaseTally {
  /** Concepts with at least one answer in the phase. */
  concepts: number
  answers: number
  /** Correct, not revealed and not a guess. */
  correct: number
}

export interface ConceptEvaluation {
  concept: Concept
  instructedAt: number
  phases: Record<EvaluationPhase, { answers: number; correct: number }>
  /** Delayed answers on questions answered before: counted apart, not in "delayed". */
  repeatedDelayed: number
}

export interface LearningEvaluation {
  phases: Record<EvaluationPhase, PhaseTally>
  concepts: ConceptEvaluation[]
  repeatedDelayed: number
}

const empty = () => ({ answers: 0, correct: 0 })

export function learningEvaluation(input: {
  concepts: readonly Concept[]
  lessons: readonly LessonMeta[]
  attempts: readonly Attempt[]
  events: readonly LearningEvent[]
  /** `Derived.evidenceOptions`; `attempts` should be `Derived.attempts` (current item revisions). */
  evidenceOptions: EvidenceOptions
  now: number
}): LearningEvaluation {
  const attempts = input.attempts.filter((a) => a.answeredAt <= input.now && a.itemKind !== 'flashcard')
  const facts = classifyEvidence(attempts, input.evidenceOptions)
  const independent = facts.filter((f) => f.independent).map((f) => f.attempt)
  const correctIds = new Set(facts.filter((f) => f.correct).map((f) => f.attempt.id))
  const lessonById = new Map(input.lessons.map((l) => [l.id, l]))
  const taughtBy = (lessonId: string | undefined) =>
    new Set((lessonId ? lessonById.get(lessonId)?.objectives : undefined)?.map((o) => o.concept) ?? [])

  // The first lesson activity on each concept: a lesson event, or an answer given inside a lesson.
  const instructed = new Map<string, number>()
  const mark = (conceptIds: Iterable<string>, at: number) => {
    for (const id of conceptIds) instructed.set(id, Math.min(instructed.get(id) ?? Infinity, at))
  }
  for (const e of input.events) if (e.at <= input.now && e.lessonId) mark(taughtBy(e.lessonId), e.at)
  for (const a of attempts) if (a.context?.lessonId) mark(taughtBy(a.context.lessonId), a.answeredAt)

  const correct = (a: Attempt) => correctIds.has(a.id)
  // Any earlier attempt on the same question counts as exposure, independent or not.
  const firstSeen = new Map<string, number>()
  for (const a of attempts) firstSeen.set(a.itemId, Math.min(firstSeen.get(a.itemId) ?? Infinity, a.answeredAt))

  // Independent answers by question (P9B.5): each concept reads its own questions' answers
  // instead of scanning every answer. The tallies below are counts, so the order does not matter.
  const independentByItem = new Map<string, Attempt[]>()
  for (const a of independent) {
    const list = independentByItem.get(a.itemId)
    if (list) list.push(a)
    else independentByItem.set(a.itemId, [a])
  }

  const concepts: ConceptEvaluation[] = []
  for (const concept of input.concepts) {
    const start = instructed.get(concept.id)
    if (start === undefined) continue
    const items = new Set(concept.assessments.map((m) => m.id))
    const transfer = new Set(concept.assessments.filter((m) => m.dimensions.includes('transfer')).map((m) => m.id))
    const phases = { before: empty(), after: empty(), delayed: empty(), transfer: empty() }
    let repeatedDelayed = 0
    for (const a of [...items].flatMap((id) => independentByItem.get(id) ?? [])) {
      let phase: EvaluationPhase | undefined
      if (a.mode === 'diagnostic' || a.answeredAt < start) phase = 'before'
      else if (transfer.has(a.itemId)) phase = 'transfer'
      else if (a.answeredAt < start + IMMEDIATE_WINDOW_MS) phase = 'after'
      else if (a.answeredAt >= start + DELAYED_AFTER_MS) {
        if (firstSeen.get(a.itemId)! < a.answeredAt) repeatedDelayed++
        else phase = 'delayed'
      }
      // Answers between one and seven days after instruction fall in no phase.
      if (!phase) continue
      phases[phase].answers++
      if (correct(a)) phases[phase].correct++
    }
    concepts.push({ concept, instructedAt: start, phases, repeatedDelayed })
  }

  const tally = (phase: EvaluationPhase): PhaseTally => ({
    concepts: concepts.filter((c) => c.phases[phase].answers > 0).length,
    answers: concepts.reduce((s, c) => s + c.phases[phase].answers, 0),
    correct: concepts.reduce((s, c) => s + c.phases[phase].correct, 0),
  })
  return {
    phases: { before: tally('before'), after: tally('after'), delayed: tally('delayed'), transfer: tally('transfer') },
    concepts: concepts.sort((a, b) => a.instructedAt - b.instructedAt),
    repeatedDelayed: concepts.reduce((s, c) => s + c.repeatedDelayed, 0),
  }
}
