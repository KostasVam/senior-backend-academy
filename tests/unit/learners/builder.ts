/**
 * Part 9A (P9A.12): a shared builder for synthetic learner histories on real curriculum items,
 * and one view of what the Academy concludes from a history: the concept state and its reason,
 * the shown status, the next-step rules, and the Coach context entry. Synthetic data only.
 */
import type { ContentIndex } from '@/content/repository'
import { buildCoachContext } from '@/domain/coach/context'
import type { CoachContext } from '@/domain/coach/schema'
import { conceptActions, type ConceptRule } from '@/domain/concepts/next'
import { conceptState, shownStatus, type ConceptStateResult } from '@/domain/concepts/states'
import { DATA_VERSION, type Snapshot } from '@/domain/persistence/adapter'
import { derive, type Derived } from '@/domain/replay'
import { DEFAULT_SETTINGS, type Attempt, type Confidence, type LearningEvent } from '@/domain/types'
import { DAY, HOUR, makeAttempt, T0 } from '../../helpers'

export const START = T0 + 30 * DAY

export function snapshotOf(attempts: Attempt[], events: LearningEvent[] = [], over: Partial<Snapshot> = {}): Snapshot {
  return {
    dataVersion: DATA_VERSION,
    attempts,
    sessions: [],
    itemState: [],
    designs: [],
    stories: [],
    events,
    projects: [],
    settings: { ...DEFAULT_SETTINGS },
    ...over,
  }
}

export interface AnswerOptions {
  correct?: boolean
  confidence?: Confidence
  hints?: number
  revealed?: boolean
  raw?: number
  extra?: Partial<Attempt>
}

let counter = 0

/** One answer to a real question, recorded as the session engine records it. */
export function answer(content: ContentIndex, itemId: string, at: number, o: AnswerOptions = {}): Attempt {
  const q = content.questionById.get(itemId)
  if (!q) throw new Error(`unknown question ${itemId}`)
  const correct = o.correct ?? true
  const raw = o.raw ?? (correct ? 1 : 0)
  counter++
  return makeAttempt({
    id: `syn-${counter}`,
    itemId,
    itemRev: q.rev,
    module: q.module,
    subtopic: q.subtopic,
    difficulty: q.difficulty,
    answeredAt: at,
    startedAt: at - 60_000,
    feedbackAt: at,
    confidence: o.confidence ?? 'knew',
    hintsUsed: o.hints ?? 0,
    revealed: o.revealed ?? false,
    grading: q.interaction === 'open' ? { kind: 'self', raw, correct: false } : { kind: 'auto', raw, correct: raw === 1 },
    ...o.extra,
  })
}

/** Question ids mapped to a concept, optionally for one objective, automatically graded or self-assessed. */
export function itemsOf(
  content: ContentIndex,
  conceptId: string,
  filter: { objective?: string; automatic?: boolean; dimension?: string } = {},
): string[] {
  const concept = content.knowledgeById.get(conceptId)!
  return concept.assessments
    .filter((m) => m.kind === 'question' && content.questionById.has(m.id))
    .filter((m) => filter.objective === undefined || m.objective === filter.objective)
    .filter((m) => filter.dimension === undefined || m.dimensions.includes(filter.dimension as never))
    .filter((m) => filter.automatic === undefined || (content.questionById.get(m.id)!.interaction !== 'open') === filter.automatic)
    .map((m) => m.id)
}

/**
 * The fewest answers that meet the Demonstrated rule for a concept: one automatically graded
 * question per essential objective, plus a second distinct question when there is one objective.
 */
export function demonstrationSet(content: ContentIndex, conceptId: string, avoid: ReadonlySet<string> = new Set()): string[] {
  const concept = content.knowledgeById.get(conceptId)!
  const chosen: string[] = []
  for (const o of concept.objectives.filter((x) => x.relevance === 'essential')) {
    const item = itemsOf(content, conceptId, { objective: o.id, automatic: true }).find((id) => !avoid.has(id) && !chosen.includes(id))
    if (item) chosen.push(item)
  }
  for (const id of itemsOf(content, conceptId, { automatic: true })) {
    if (chosen.length >= 2) break
    if (!avoid.has(id) && !chosen.includes(id)) chosen.push(id)
  }
  return chosen
}

/** Answers to `items`, an hour apart from `from`. */
export function answers(content: ContentIndex, items: readonly string[], from: number, o: AnswerOptions = {}): Attempt[] {
  return items.map((id, i) => answer(content, id, from + i * HOUR, o))
}

export interface View {
  derived: Derived
  state: ConceptStateResult
  shown: ReturnType<typeof shownStatus>
  rules: ConceptRule[]
  coach: CoachContext
  coachEntry: CoachContext['evidence']['concepts'][number] | undefined
}

/** What the Academy concludes about one concept from a history at `now`. */
export function view(content: ContentIndex, conceptId: string, attempts: Attempt[], now: number, events: LearningEvent[] = []): View {
  const derived = derive(content, attempts, undefined, now)
  const concept = content.knowledgeById.get(conceptId)!
  const e = derived.conceptEvidence.get(conceptId)
  const state = conceptState(concept, e, { events, lessons: content.lessons, now })
  const rules = conceptActions(concept, {
    concepts: content.knowledgeById,
    evidence: derived.conceptEvidence,
    lessons: content.lessons,
    questionIds: new Set(content.questionById.keys()),
    attempts,
    events,
    now,
  }).map((a) => a.rule)
  const coach = buildCoachContext({ snapshot: snapshotOf(attempts, events), content, now, appVersion: 'test' })
  return {
    derived,
    state,
    shown: shownStatus(concept, e, now),
    rules,
    coach,
    coachEntry: coach.evidence.concepts.find((c) => c.id === conceptId),
  }
}

export { DAY, HOUR }
