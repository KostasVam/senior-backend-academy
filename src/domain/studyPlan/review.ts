/**
 * Part 8.3: the review of an adopted study plan, from the learner's own records since adoption.
 *
 * Everything is counted from attempts and events that already exist; nothing is added. Concept
 * states come from the same rules as everywhere in the Academy (conceptState). Time is the active
 * time the Academy measured on answers; other study (reading a primer, project work) is not
 * measured, and the review says so instead of estimating it.
 */
import type { MetaIndex } from '@/content/repository'
import { confidentMistakesByItem } from '@/domain/analytics/selectors'
import { CONCEPT_STATE_LABEL, conceptState, type ConceptState } from '@/domain/concepts/states'
import { derive } from '@/domain/replay'
import type { Attempt, LearningEvent } from '@/domain/types'
import type { AdoptedStudyPlan } from './adopt'
import { studyDate } from './dates'
import { planDay, targetExists } from './progress'

export interface PlanReview {
  /** From adoption until now. */
  since: number
  until: number
  daysSoFar: number
  requiredDone: number
  requiredTotal: number
  optionalDone: number
  optionalTotal: number
  /** Activity titles not done yet, in plan order (removed and missing ones left out). */
  remaining: string[]
  removed: number
  missing: number
  /** Plan activities skipped or moved to the next day in Today, since adoption. */
  skipped: number
  postponed: number
  focus: { id: string; title: string; state: ConceptState }[]
  /**
   * Prerequisites of the focus concepts with evidence against them ("needs practice"). A prerequisite
   * with no evidence is not listed: missing evidence is not a gap.
   */
  prerequisiteGaps: { id: string; title: string; of: string }[]
  /** The plan's own estimate for the activities done, to set beside the measured time. */
  estimatedDoneMinutes: number
  /** Items answered wrong with full confidence since adoption, not yet answered right since. */
  misconceptions: { itemId: string; title: string }[]
  /** Answers given since adoption. */
  answers: number
  /** Active minutes measured on those answers, rounded down; undefined when no answer was timed. */
  measuredMinutes?: number
}

const DAY = 86_400_000

export function planReview(input: {
  plan: AdoptedStudyPlan
  content: MetaIndex
  attempts: readonly Attempt[]
  events: readonly LearningEvent[]
  interviewDate: string | undefined
  budget: number
  now: number
}): PlanReview {
  const { plan, content, now } = input
  const since = plan.adoptedAt
  const day = planDay(plan, { attempts: input.attempts, events: input.events }, now + 1, {
    budget: input.budget,
    exists: (a) => targetExists(a.target, content),
    conceptsById: content.knowledgeById,
  })
  const live = plan.activities.filter((a) => !a.removed && a.target.kind !== 'reviews')
  const missing = new Set(day.missing.map((a) => a.id))
  const present = live.filter((a) => !missing.has(a.id))
  const keys = new Set(plan.activities.map((a) => a.key))
  const window = input.events.filter((e) => e.at >= since && e.at <= now && e.activity && keys.has(e.activity))
  const attempts = input.attempts.filter((a) => a.answeredAt >= since && a.answeredAt <= now)

  const derived = derive(
    content,
    input.attempts.filter((a) => a.answeredAt <= now),
    input.interviewDate,
    now,
  )
  const ctx = { events: input.events, lessons: content.lessons, now }
  const stateOf = (id: string) => {
    const concept = content.knowledgeById.get(id)
    return concept && conceptState(concept, derived.conceptEvidence.get(id), ctx).state
  }
  const focus = plan.focusConcepts.flatMap((id) => {
    const concept = content.knowledgeById.get(id)
    const state = stateOf(id)
    return concept && state ? [{ id, title: concept.title, state }] : []
  })
  const seen = new Set<string>()
  const prerequisiteGaps = focus.flatMap((f) =>
    (content.knowledgeById.get(f.id)?.prerequisites ?? []).flatMap((p) => {
      if (seen.has(p) || stateOf(p) !== 'needs-practice') return []
      seen.add(p)
      return [{ id: p, title: content.knowledgeById.get(p)!.title, of: f.title }]
    }),
  )
  const misconceptions = confidentMistakesByItem(
    derived.attempts.filter((a) => a.answeredAt >= since),
    now,
    derived.evidenceOptions,
  )
    .filter((m) => !m.resolvedSince)
    .map((m) => ({ itemId: m.itemId, title: content.questionById.get(m.itemId)?.title ?? m.itemId }))
  const timed = attempts.filter((a) => a.activeMs > 0)
  return {
    since,
    until: now,
    daysSoFar: Math.max(1, Math.ceil((now - since) / DAY)),
    requiredDone: present.filter((a) => a.required && day.done.has(a.id)).length,
    requiredTotal: present.filter((a) => a.required).length,
    optionalDone: present.filter((a) => !a.required && day.done.has(a.id)).length,
    optionalTotal: present.filter((a) => !a.required).length,
    remaining: present.filter((a) => !day.done.has(a.id)).map((a) => a.title),
    removed: plan.activities.filter((a) => a.removed).length,
    missing: missing.size,
    skipped: window.filter((e) => e.type === 'plan-activity-skipped').length,
    postponed: window.filter((e) => e.type === 'plan-activity-postponed').length,
    focus,
    prerequisiteGaps,
    estimatedDoneMinutes: present.filter((a) => day.done.has(a.id)).reduce((s, a) => s + a.minutes, 0),
    misconceptions,
    answers: attempts.length,
    ...(timed.length ? { measuredMinutes: Math.floor(timed.reduce((s, a) => s + a.activeMs, 0) / 60_000) } : {}),
  }
}

/** The review as plain text for the learner to copy to their coach. Nothing is sent. */
export function planReviewText(plan: AdoptedStudyPlan, r: PlanReview): string {
  return [
    `Review of my study plan "${plan.title}" (${plan.proposalId}), adopted ${studyDate(r.since)}, ${r.daysSoFar} ${r.daysSoFar === 1 ? 'day' : 'days'} so far.`,
    `Plan dates: ${plan.startDate}, ${plan.days} days, about ${plan.minutesPerDay} minutes a study day.`,
    '',
    `Required activities done: ${r.requiredDone} of ${r.requiredTotal}. Optional: ${r.optionalDone} of ${r.optionalTotal}.`,
    `Skipped in Today: ${r.skipped}. Moved to the next day: ${r.postponed}.` +
      (r.removed ? ` Removed from the plan: ${r.removed}.` : '') +
      (r.missing ? ` No longer in the Academy: ${r.missing}.` : ''),
    ...(r.remaining.length
      ? [
          `Not done yet: ${r.remaining.slice(0, 12).join('; ')}${r.remaining.length > 12 ? `; and ${r.remaining.length - 12} more` : ''}.`,
        ]
      : []),
    '',
    'Focus concepts, by the Academy’s evidence rules:',
    ...(r.focus.length
      ? r.focus.map((f) => `- ${f.title} (${f.id}): ${CONCEPT_STATE_LABEL[f.state]}`)
      : ['- none named']),
    ...(r.prerequisiteGaps.length
      ? [
          'Prerequisites with evidence against them:',
          ...r.prerequisiteGaps.map((g) => `- ${g.title} (${g.id}), needed for ${g.of}`),
        ]
      : []),
    ...(r.misconceptions.length
      ? [
          'Answered wrong with full confidence since adopting, not yet answered right again:',
          ...r.misconceptions.slice(0, 8).map((m) => `- ${m.title} (${m.itemId})`),
        ]
      : []),
    '',
    `Answers since adopting: ${r.answers}. ` +
      (r.measuredMinutes !== undefined
        ? `Measured active time on them: about ${r.measuredMinutes} minutes. Reading, projects and other study are not measured.`
        : 'No time was measured.') +
      ` The plan estimated ${r.estimatedDoneMinutes} minutes for the activities done.`,
    '"Not assessed" means no evidence yet, not a weakness. Finishing activities is effort, not evidence.',
    'Please suggest whether to keep, adjust or replace the plan. If you propose a new one, use the same format.',
  ].join('\n')
}
