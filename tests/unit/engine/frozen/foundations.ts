// Frozen copy of src/domain/.../foundations.ts as of Part 9A (0f2887f), for the Part 9B differential tests.
// Do not edit to follow the source: an intended change of behaviour is recorded by updating this
// copy in the same commit, with the reason (docs/PART9B_REPORT.md lists every such change).
// @ts-nocheck is not used: the copy must still typecheck against the current types.
/**
 * The foundations overview: a map of the foundation domains built from the concept registry,
 * the foundations checklist and the derived concept states.
 *
 * It counts concepts by state and never turns them into a percentage, so an untested concept
 * reads as "not assessed", not as a failure. Prerequisite gaps reuse the concept rule
 * (next.ts), so a suggestion the learner set aside stays quiet here too. The suggested order
 * follows prerequisites first, then level and interview relevance. Pure: the same inputs give
 * the same overview.
 */
import { FOUNDATION_DOMAINS, type Concept, type FoundationTopic, type Level } from '@/domain/content/knowledge'
import { RELEVANCE_RANK } from '@/domain/content/goal'
import type { ModuleId } from '@/domain/content/schema'
import { TEST_OUT_MIN_QUESTIONS } from '@/domain/content/substance'
import { conceptActions, type ConceptContext } from './next'
import { conceptState, type ConceptState, type ConceptStateResult } from './states'

/** A Test Out can only show a concept with at least this many mapped questions. */
export { TEST_OUT_MIN_QUESTIONS }

export interface FoundationConcept {
  concept: Concept
  state: ConceptStateResult
  /** The lowest level among the concept's objectives. */
  level: Level
  /** Whether a Test Out has enough questions to show the concept. */
  testOut: boolean
}

export interface DomainOverview {
  domain: (typeof FOUNDATION_DOMAINS)[number]
  /** Checklist topics in the domain, and how many a concept models. */
  topics: number
  modelled: number
  concepts: FoundationConcept[]
  /** Concepts by state. Every state is present, zero included. */
  counts: Record<ConceptState, number>
  /** Advanced modules the domain's concepts connect to, most connected first. */
  modules: ModuleId[]
}

export interface PrerequisiteGap {
  concept: Concept
  prerequisite: Concept
  reason: string
}

export interface DueConcept {
  item: FoundationConcept
  kind: 'review' | 'delayed-check'
}

export interface SequenceStep {
  item: FoundationConcept
  /** Prerequisites not yet demonstrated. Empty means the concept is ready to study. */
  waitingOn: Concept[]
}

export interface FoundationsOverview {
  domains: DomainOverview[]
  gaps: PrerequisiteGap[]
  due: DueConcept[]
  /** Concepts not yet demonstrated, in a suggested learning order. */
  sequence: SequenceStep[]
}

const STATES: readonly ConceptState[] = [
  'not-assessed',
  'learning',
  'needs-practice',
  'demonstrated',
  'needs-review',
  'retained',
]
const SHOWN: ReadonlySet<ConceptState> = new Set(['demonstrated', 'needs-review', 'retained'])

export function minLevel(concept: Concept): Level {
  return concept.objectives.reduce<Level>((m, o) => (o.level < m ? o.level : m), 4)
}

function relevanceRank(concept: Concept): number {
  return Math.min(...concept.objectives.map((o) => RELEVANCE_RANK[o.relevance]))
}

export function foundationsOverview(
  concepts: readonly Concept[],
  topics: readonly FoundationTopic[],
  ctx: ConceptContext,
): FoundationsOverview {
  const items = new Map<string, FoundationConcept>()
  for (const concept of concepts) {
    const questions = concept.assessments.filter((a) => a.kind === 'question' && ctx.questionIds.has(a.id))
    items.set(concept.id, {
      concept,
      state: conceptState(concept, ctx.evidence.get(concept.id), ctx),
      level: minLevel(concept),
      testOut: new Set(questions.map((a) => a.id)).size >= TEST_OUT_MIN_QUESTIONS,
    })
  }

  const domains: DomainOverview[] = FOUNDATION_DOMAINS.map((domain) => {
    const own = [...items.values()].filter((i) => i.concept.domain === domain.id)
    const domainTopics = topics.filter((t) => t.domain === domain.id)
    const counts = Object.fromEntries(STATES.map((s) => [s, 0])) as Record<ConceptState, number>
    for (const i of own) counts[i.state.state]++
    const moduleUse = new Map<ModuleId, number>()
    for (const i of own)
      for (const m of new Set(i.concept.modules.map((r) => r.module))) moduleUse.set(m, (moduleUse.get(m) ?? 0) + 1)
    return {
      domain,
      topics: domainTopics.length,
      modelled: domainTopics.filter((t) => t.concepts.length > 0).length,
      concepts: own.sort((a, b) => a.level - b.level || a.concept.title.localeCompare(b.concept.title)),
      counts,
      modules: [...moduleUse].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([m]) => m),
    }
  })

  const gaps: PrerequisiteGap[] = []
  for (const { concept } of items.values()) {
    for (const action of conceptActions(concept, ctx)) {
      if (action.rule !== 'prerequisite-gap' || action.target.kind !== 'concept') continue
      const prerequisite = ctx.concepts.get(action.target.conceptId)
      if (prerequisite) gaps.push({ concept, prerequisite, reason: action.reason })
    }
  }

  const due: DueConcept[] = []
  for (const item of items.values()) {
    if (item.state.state === 'needs-review') due.push({ item, kind: 'review' })
    else if (
      item.state.state === 'demonstrated' &&
      item.state.delayedCheckDueAt !== undefined &&
      ctx.now >= item.state.delayedCheckDueAt
    )
      due.push({ item, kind: 'delayed-check' })
  }

  return { domains, gaps, due, sequence: learningSequence(items) }
}

/**
 * Concepts not yet shown, prerequisites before the concepts that build on them. Among the
 * concepts whose prerequisites are placed, the lowest level, then the most relevant, then the
 * domain order and the title go first.
 */
function learningSequence(items: ReadonlyMap<string, FoundationConcept>): SequenceStep[] {
  const domainOrder = new Map<string, number>(FOUNDATION_DOMAINS.map((d, i) => [d.id, i]))
  const open = [...items.values()].filter((i) => !SHOWN.has(i.state.state))
  const openIds = new Set(open.map((i) => i.concept.id))
  const placed = new Set<string>()
  const order: FoundationConcept[] = []
  const key = (i: FoundationConcept) =>
    [i.level, relevanceRank(i.concept), domainOrder.get(i.concept.domain) ?? 99] as const
  const compare = (a: FoundationConcept, b: FoundationConcept) => {
    const ka = key(a)
    const kb = key(b)
    return ka[0] - kb[0] || ka[1] - kb[1] || ka[2] - kb[2] || a.concept.title.localeCompare(b.concept.title)
  }
  while (order.length < open.length) {
    const ready = open.filter(
      (i) => !placed.has(i.concept.id) && i.concept.prerequisites.every((p) => !openIds.has(p) || placed.has(p)),
    )
    // The registry's prerequisites are acyclic (validated); the fallback only guards the loop.
    const next = (ready.length ? ready : open.filter((i) => !placed.has(i.concept.id))).sort(compare)[0]!
    placed.add(next.concept.id)
    order.push(next)
  }
  return order.map((item) => ({
    item,
    waitingOn: item.concept.prerequisites
      .map((p) => items.get(p))
      .filter((p): p is FoundationConcept => p !== undefined && !SHOWN.has(p.state.state))
      .map((p) => p.concept),
  }))
}
