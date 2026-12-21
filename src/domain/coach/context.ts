/**
 * The coach context builder (Part 8.0, P8.0.1): a deterministic, provider-neutral summary of a
 * learner's progress for an external AI coach. docs/COACH_CONTEXT_CONTRACT.md is the contract.
 *
 * Nothing is calculated here that the application calculates elsewhere. Concept states come
 * from `conceptState`, suggestions from `conceptActions` and `foundationsOverview`, mastery
 * from `derive`, today's plan from `planForDay`, review workload from `conceptAnalytics`,
 * confidence outcomes from `summarize`, and every link from `resourceRoute`. The same snapshot
 * and the same `now` therefore give what Analytics and Today show.
 *
 * Pure: `now` is explicit and the clock is never read. Data minimization: the context never
 * includes raw attempts or answers, item notes or bookmarks, stories, design or project text,
 * session state (incident drafts and postmortems), or account data. Learner-authored text
 * (the coach background) is included only when the learner opts in, and only in `untrusted`.
 */
import { classifyEvidence } from '@/domain/evidence/classify'
import { subtopicKey } from '@/content/curriculum'
import { GOAL_BY_ID } from '@/content/goals'
import type { MetaIndex } from '@/content/repository'
import { conceptAnalytics } from '@/domain/analytics/concepts'
import { learningEvaluation } from '@/domain/analytics/evaluation'
import { confidentMistakesByItem, summarize } from '@/domain/analytics/selectors'
import { answerCountsByItem, conceptAnswerCounts, objectivesLatestCorrect, type ConceptEvidence, type TimelineEntry } from '@/domain/concepts/evidence'
import { foundationsOverview } from '@/domain/concepts/foundations'
import {
  conceptActions,
  type ConceptAction,
  type ConceptActionTarget,
  type ConceptContext,
} from '@/domain/concepts/next'
import { pathProgress } from '@/domain/concepts/paths'
import {
  conceptState,
  recognitionOnly,
  REVIEW_AFTER_MS,
  reviewClock,
  type ConceptState,
  type ConceptStateResult,
} from '@/domain/concepts/states'
import { inGoalScope, ROLE_PROFILES } from '@/domain/content/goal'
import type { Concept, ResourceRef } from '@/domain/content/knowledge'
import { resourceRoute } from '@/domain/content/resources'
import type { ModuleId } from '@/domain/content/schema'
import type { Specialization } from '@/domain/content/specialization'
import type { Snapshot } from '@/domain/persistence/adapter'
import { MINUTES, planForDay, type PlanActivity, type PlanTarget } from '@/domain/plan/daily'
import { derive } from '@/domain/replay'
import { isCorrect } from '@/domain/scoring'
import { specializationProgress } from '@/domain/specializations/progress'
import { studyDayStart } from '@/domain/srs'
import type { Attempt } from '@/domain/types'
import { DETAIL_CAPS, resolveOptions, type CoachOptions } from './presets'
import {
  COACH_FORMAT,
  COACH_SCHEMA_VERSION,
  UNTRUSTED_WARNING,
  type CoachContext,
  type CoachLink,
  type CoachTarget,
  type ConceptEntry,
  type ConceptLimitation,
  type NextAction,
} from './schema'

const DAY = 24 * 3_600_000
/** Evidence older than a demonstrated concept's review interval (three weeks) is stale. */
export const STALE_AFTER_DAYS = Math.round(REVIEW_AFTER_MS / DAY)
/** Fewer concepts with independent evidence than this is too little to judge strengths or weaknesses. */
export const MIN_CONCEPTS_WITH_EVIDENCE = 5

/** Start-up metadata is enough. Specializations are used when the full content is given. */
export type CoachContent = MetaIndex & { specializations?: readonly Specialization[] }

export interface CoachContextInput {
  snapshot: Snapshot
  content: CoachContent
  now: number
  appVersion: string
  options?: Partial<CoachOptions>
  /** Computed by a later package; passed through as given. */
  curriculumVersion?: string
  snapshotRevision?: string
  lastSyncedAt?: number
}

/** Concepts with evidence are listed in this order of state, most in need of attention first. */
const STATE_ORDER: Record<ConceptState, number> = {
  'needs-practice': 0,
  'needs-review': 1,
  learning: 2,
  demonstrated: 3,
  retained: 4,
  'not-assessed': 5,
}
const MASTERY_ORDER: Record<string, number> = {
  weak: 0,
  thin: 1,
  developing: 2,
  strong: 3,
  untested: 4,
  'no-content': 5,
}
const SHOWN_DIMENSION = new Set(['demonstrated', 'needs-review'])

const iso = (ms: number) => new Date(ms).toISOString()

/** The version 2 fields of a concept entry (Part 9B), from the same evidence as its state. */
function conceptV2(
  concept: Concept,
  e: ConceptEvidence | undefined,
  state: ConceptStateResult,
  timeline: readonly TimelineEntry[],
  modesByItem: ReadonlyMap<string, ReadonlySet<string>>,
  now: number,
): Pick<ConceptEntry, 'coverage' | 'automaticCorrect' | 'limitations' | 'reviewClock'> {
  const correct = timeline.filter((t) => t.correct)
  const shown = objectivesLatestCorrect(timeline)
  const hasItems = (id: string) => concept.assessments.some((m) => m.objective === id)
  const essential = concept.objectives.filter((o) => o.relevance === 'essential')
  const missing = essential.filter((o) => hasItems(o.id) && !shown.has(o.id)).map((o) => o.id)
  const unassessable = essential.filter((o) => !hasItems(o.id)).map((o) => o.id)
  const clock = reviewClock(concept, e, now)
  const lastNew = state.retention.filter((r) => r.kind !== 'same-item').at(-1)
  const modes = [...new Set(concept.assessments.map((m) => m.id))].flatMap((id) => [...(modesByItem.get(id) ?? [])])
  const limitations: ConceptLimitation[] = []
  if (recognitionOnly(correct)) limitations.push('recognition-only')
  if (correct.length && correct.every((t) => !t.automatic)) limitations.push('self-assessed')
  if (!state.coverage.automaticAvailable) limitations.push('no-automatic')
  if (clock.familiarOnly) limitations.push('familiar-only')
  if (unassessable.length || state.limitations.length) limitations.push('curriculum-gap')
  if (modes.length && modes.every((m) => m === 'diagnostic')) limitations.push('diagnostic-sample')
  return {
    coverage: {
      essentialTotal: essential.length,
      essentialShown: state.coverage.essentialShown,
      missing: missing.slice(0, 20),
      unassessable: unassessable.slice(0, 20),
    },
    automaticCorrect: correct.filter((t) => t.automatic).length,
    limitations,
    reviewClock: {
      ...(clock.lastCorrectAt !== undefined ? { lastCorrectAt: iso(clock.lastCorrectAt) } : {}),
      lastCorrectFamiliar: clock.lastCorrectFamiliar,
      ...(lastNew ? { lastNewItemAt: iso(lastNew.at) } : {}),
      familiarOnly: clock.familiarOnly,
    },
  }
}
const round3 = (x: number) => Math.round(x * 1000) / 1000

export function buildCoachContext(input: CoachContextInput): CoachContext {
  const { snapshot, content, now } = input
  const opts = resolveOptions(input.options)
  const { caps, sections } = opts
  const settings = snapshot.settings
  const plan = settings.plan
  const goal = plan?.goalId ? GOAL_BY_ID.get(plan.goalId) : undefined
  const priorities = (plan?.priorities ?? []) as ModuleId[]

  // The same inputs the Analytics, concept and Foundations pages use (useConceptContext).
  const derived = derive(content, snapshot.attempts, settings.interviewDate, now)
  const pathEvidence = { ...derived, concepts: content.knowledgeById }
  const ctx: ConceptContext = {
    concepts: content.knowledgeById,
    evidence: derived.conceptEvidence,
    lessons: content.lessons,
    questionIds: new Set(content.questionById.keys()),
    exerciseIds: new Set(content.exerciseById.keys()),
    attempts: snapshot.attempts,
    events: snapshot.events,
    now,
  }
  const states = new Map<string, ConceptStateResult>(
    content.knowledge.map((c) => [c.id, conceptState(c, derived.conceptEvidence.get(c.id), ctx)]),
  )
  const analytics = conceptAnalytics(content.knowledge, ctx, derived.reviews)
  const foundations = foundationsOverview(content.knowledge, content.foundations, ctx)
  const inScope = (c: Concept) => inGoalScope(c, goal, content.questionById, priorities)

  // Answer counts per item, with the independence and correctness of the concept evidence.
  const answerCounts = answerCountsByItem(derived.attempts, now, derived.evidenceOptions)
  const conceptsOfItem = new Map<string, string[]>()
  for (const c of content.knowledge)
    for (const id of new Set(c.assessments.map((m) => m.id))) {
      const list = conceptsOfItem.get(id)
      if (list) list.push(c.id)
      else conceptsOfItem.set(id, [c.id])
    }

  // The session modes of each item's answers, for the diagnostic-sample limitation (v2).
  const modesByItem = new Map<string, Set<string>>()
  for (const a of derived.attempts) {
    const set = modesByItem.get(a.itemId)
    if (set) set.add(a.mode)
    else modesByItem.set(a.itemId, new Set([a.mode]))
  }

  // ---- concepts -----------------------------------------------------------------------------
  const entries: { concept: Concept; entry: ConceptEntry; lastAt: number }[] = []
  for (const concept of content.knowledge) {
    const e = derived.conceptEvidence.get(concept.id)
    const state = states.get(concept.id)!
    const counts = conceptAnswerCounts(concept, answerCounts)
    if (!counts.independent && !counts.assisted) continue
    const timeline = (e?.timeline ?? []).filter((t) => t.at <= now)
    const correct = timeline.filter((t) => t.correct)
    const dims = Object.entries(state.dimensions).sort(([a], [b]) => a.localeCompare(b))
    const lastAt = timeline.at(-1)?.at
    entries.push({
      concept,
      lastAt: lastAt ?? 0,
      entry: {
        id: concept.id,
        title: concept.title,
        state: state.state,
        reason: conceptReason(state),
        enoughEvidence: state.enoughEvidence,
        inGoalScope: inScope(concept),
        dimensions: {
          demonstrated: dims.filter(([, d]) => SHOWN_DIMENSION.has(d.state)).map(([k]) => k),
          missing: dims.filter(([, d]) => !SHOWN_DIMENSION.has(d.state)).map(([k]) => k),
        },
        counts,
        recognitionOnly: recognitionOnly(correct),
        retention: [...new Set(state.retention.map((r) => r.kind))].sort(),
        ...(lastAt !== undefined ? { lastEvidenceAt: iso(lastAt) } : {}),
        ...(state.delayedCheckDueAt !== undefined ? { nextCheckDueAt: iso(state.delayedCheckDueAt) } : {}),
        ...conceptV2(concept, e, state, timeline, modesByItem, now),
      },
    })
  }
  entries.sort(
    (a, b) =>
      STATE_ORDER[a.entry.state] - STATE_ORDER[b.entry.state] ||
      Number(b.entry.counts.confidentWrong > 0) - Number(a.entry.counts.confidentWrong > 0) ||
      Number(b.entry.inGoalScope) - Number(a.entry.inGoalScope) ||
      b.lastAt - a.lastAt ||
      a.concept.id.localeCompare(b.concept.id),
  )
  const conceptsWithEvidence = entries.filter((x) => x.entry.counts.independent > 0).length
  const insufficientEvidence = conceptsWithEvidence < MIN_CONCEPTS_WITH_EVIDENCE

  // ---- mastery ------------------------------------------------------------------------------
  const masteryFields = (m: {
    state: CoachContext['evidence']['mastery']['modules'][number]['state']
    mastery: number
    evidence: number
    stale: boolean
    selfAssessedShare: number
    itemsAttempted: number
    itemsTotal: number
  }) => ({
    state: m.state,
    mastery: round3(m.mastery),
    evidence: round3(m.evidence),
    stale: m.stale,
    selfAssessedShare: round3(m.selfAssessedShare),
    itemsAttempted: m.itemsAttempted,
    itemsTotal: m.itemsTotal,
  })
  const modules = [...derived.mastery.modules.values()]
    .filter((m) => m.itemsAttempted > 0)
    .sort((a, b) => a.module.localeCompare(b.module))
    .map((m) => ({ module: m.module, ...masteryFields(m) }))
  const attemptedSubtopics = [...derived.mastery.subtopics.values()]
    .filter((s) => s.itemsAttempted > 0)
    .sort(
      (a, b) =>
        (MASTERY_ORDER[a.state] ?? 9) - (MASTERY_ORDER[b.state] ?? 9) ||
        Number(b.stale) - Number(a.stale) ||
        a.mastery - b.mastery ||
        subtopicKey(a.module, a.subtopic).localeCompare(subtopicKey(b.module, b.subtopic)),
    )
  const subtopicCap = sections.subtopics ? caps.subtopics : 0
  const subtopics = attemptedSubtopics
    .slice(0, subtopicCap)
    .map((s) => ({ module: s.module, subtopic: s.subtopic, ...masteryFields(s) }))

  // ---- misconceptions: per item, independent answers only (differs on purpose from the whole-history Analytics count) ----
  const misconceptionItems = confidentMistakesByItem(derived.attempts, now, derived.evidenceOptions)
    .map((m) => ({
      itemId: m.itemId,
      module: m.module,
      subtopic: m.subtopic,
      conceptIds: [...(conceptsOfItem.get(m.itemId) ?? [])].sort(),
      confidentWrong: m.count,
      repeated: m.count >= 2,
      lastAt: m.lastAt,
      resolvedSince: m.resolvedSince,
    }))
    .sort(
      (a, b) =>
        Number(a.resolvedSince) - Number(b.resolvedSince) ||
        b.confidentWrong - a.confidentWrong ||
        b.lastAt - a.lastAt ||
        a.itemId.localeCompare(b.itemId),
    )
    .slice(0, caps.misconceptions)
    .map((m) => ({ ...m, lastAt: iso(m.lastAt) }))

  const weaknessItems = { misconception: 0, failed: 0, guessed: 0, uncertain: 0 }
  for (const w of derived.weaknesses)
    if (w.reason in weaknessItems) weaknessItems[w.reason as keyof typeof weaknessItems]++

  // ---- freshness ----------------------------------------------------------------------------
  let latest: number | undefined
  for (const a of snapshot.attempts) if (a.answeredAt <= now) latest = Math.max(latest ?? 0, a.answeredAt)
  for (const e of snapshot.events) if (e.at <= now) latest = Math.max(latest ?? 0, e.at)
  const daysSince = latest === undefined ? undefined : Math.floor((now - latest) / DAY)
  const isStale = daysSince !== undefined && daysSince >= STALE_AFTER_DAYS
  const freshness = {
    ...(latest !== undefined ? { latestActivityAt: iso(latest) } : {}),
    staleAfterDays: STALE_AFTER_DAYS,
    isStale,
    reason:
      daysSince === undefined
        ? 'No activity recorded yet.'
        : isStale
          ? `The last activity was ${daysSince} days ago. Earlier evidence may no longer hold; a short check refreshes it.`
          : `The last activity was ${daysSince === 0 ? 'today' : `${daysSince} days ago`}.`,
  }

  // ---- links and suggestions ----------------------------------------------------------------
  const link = (ref: ResourceRef | undefined): CoachLink | undefined => {
    if (!ref) return undefined
    const route = resourceRoute(ref)
    return route ? { ref, route } : undefined
  }
  const itemRef = (id: string): ResourceRef | undefined =>
    content.questionById.has(id)
      ? { kind: 'question', id }
      : content.exerciseById.has(id)
        ? { kind: 'exercise', id }
        : undefined
  const targetLink = (t: PlanTarget): CoachLink | undefined => {
    switch (t.kind) {
      case 'lesson':
        return content.lessonById.has(t.lessonId)
          ? link({ kind: 'lesson', id: t.segmentId ? `${t.lessonId}/${t.segmentId}` : t.lessonId })
          : undefined
      case 'primer':
        return content.primerBySubtopic.has(t.id) ? link({ kind: 'primer', id: t.id }) : undefined
      case 'exercise':
        return content.exerciseById.has(t.id) ? link({ kind: 'exercise', id: t.id }) : undefined
      case 'practice':
        return t.itemIds[0] !== undefined ? link(itemRef(t.itemIds[0])) : undefined
      case 'module': {
        const key = t.subtopic ? subtopicKey(t.module, t.subtopic) : undefined
        return key && content.primerBySubtopic.has(key) ? link({ kind: 'primer', id: key }) : undefined
      }
      case 'project':
        return content.projectById.has(t.projectId) ? link({ kind: 'project', id: t.projectId }) : undefined
      case 'resource':
        // A study-plan activity (Part 8.3): checked against the content before it was planned.
        return link(t.ref)
      default:
        return undefined
    }
  }
  const targetOut = (t: PlanTarget): CoachTarget | undefined => {
    switch (t.kind) {
      case 'lesson':
        return { kind: t.kind, ids: [t.lessonId] }
      case 'primer':
        return { kind: t.kind, ids: [t.id] }
      case 'test-out':
        return { kind: t.kind, ids: [...t.conceptIds] }
      case 'practice':
        return { kind: t.kind, ids: [...t.itemIds] }
      case 'concept':
        return { kind: t.kind, ids: [t.conceptId] }
      case 'reviews':
        return { kind: t.kind, count: t.count }
      case 'module':
        return { kind: t.kind, ids: [t.subtopic ? subtopicKey(t.module, t.subtopic) : t.module], count: t.count }
      case 'mock':
        return { kind: t.kind }
      case 'project':
        return { kind: t.kind, ids: [t.projectId] }
      case 'resource':
      case 'exercise':
        // Named by its link, which an existing exercise always has; the contract has no target
        // kind for it, so a missing one is left out rather than named.
        return undefined
    }
  }
  const withTarget = (t: CoachTarget | undefined) => (t ? { target: t } : {})
  // The daily plan's estimates (MINUTES), applied to a concept suggestion.
  const actionMinutes = (t: ConceptActionTarget): number => {
    switch (t.kind) {
      case 'lesson':
        return content.lessonById.get(t.lessonId)?.minutes ?? MINUTES.minLesson
      case 'primer':
        return MINUTES.primer
      case 'test-out':
        return MINUTES.testOut
      case 'practice':
        return t.itemIds.length * MINUTES.perQuestion
      case 'concept':
        return MINUTES.prerequisite
      case 'exercise':
        return content.exerciseById.get(t.id)?.estimatedMinutes ?? MINUTES.repair
    }
  }
  const toNext = (concept: Concept, a: ConceptAction): NextAction => {
    const l = targetLink(a.target)
    return {
      rule: a.rule,
      conceptId: concept.id,
      conceptTitle: concept.title,
      title: a.title,
      reason: a.reason,
      minutes: actionMinutes(a.target),
      ...(l ? { link: l } : withTarget(targetOut(a.target))),
    }
  }
  const pickActions = (
    concepts: readonly Concept[],
    cap: number,
    accept: (a: ConceptAction) => boolean = () => true,
  ) => {
    const out: NextAction[] = []
    const seen = new Set<string>()
    for (const c of concepts) {
      if (out.length >= cap) break
      const action = conceptActions(c, ctx).find(accept)
      if (!action) continue
      const key = JSON.stringify(action.target)
      if (seen.has(key)) continue
      seen.add(key)
      out.push(toNext(c, action))
    }
    return out
  }

  const nextActions = pickActions(
    entries.map((x) => x.concept),
    caps.nextActions,
  )
  let startingPoints: NextAction[] | undefined
  if (insufficientEvidence) {
    // Diagnostic starting points: the Foundations order, ready concepts without evidence.
    const ready = foundations.sequence
      .filter((s) => s.waitingOn.length === 0 && s.item.state.state === 'not-assessed')
      .map((s) => s.item.concept)
    const scoped = ready.filter(inScope)
    startingPoints = pickActions(scoped.length ? scoped : ready, caps.startingPoints)
  }
  let minimumNextAssessment: NextAction | undefined
  if (isStale && conceptsWithEvidence > 0) {
    const due = new Set(foundations.due.map((d) => d.item.concept.id))
    const dueConcepts = entries.filter((x) => due.has(x.concept.id)).map((x) => x.concept)
    minimumNextAssessment = pickActions(dueConcepts, 1, (a) => a.rule === 'retention-check')[0]
    const dueReviews = analytics.workload.overdue + analytics.workload.today
    if (!minimumNextAssessment && dueReviews > 0) {
      const count = Math.min(dueReviews, settings.dailyReviewCap)
      minimumNextAssessment = {
        rule: 'reviews',
        title: `Review ${count} due ${count === 1 ? 'item' : 'items'}`,
        reason: 'Spaced reviews are due. Answering them shows what has lasted since the last activity.',
        minutes: Math.max(MINUTES.minReviews, Math.round(count * MINUTES.perReview)),
        target: { kind: 'reviews', count },
      }
    }
    // Otherwise the first assessment among the suggestions; never a lesson or a reading.
    minimumNextAssessment ??= pickActions(
      entries.map((x) => x.concept),
      1,
      (a) => a.target.kind === 'test-out' || a.target.kind === 'practice',
    )[0]
  }

  // ---- today's plan, exactly as the Today page computes it ----------------------------------
  const activityOut = (a: PlanActivity) => {
    const l = targetLink(a.target)
    return {
      key: a.key,
      kind: a.kind,
      title: a.title,
      reason: a.reason,
      minutes: a.minutes,
      ...(a.conceptId ? { conceptId: a.conceptId } : {}),
      ...(a.carried ? { carried: true } : {}),
      ...(l ? { link: l } : withTarget(targetOut(a.target))),
    }
  }
  let today: CoachContext['recommendations']['today']
  if (!plan || plan.paused) {
    today = {
      available: false,
      reason: plan ? 'The learner has paused the daily plan.' : 'The learner has not set up a daily plan.',
      activities: [],
      optional: [],
      notes: [],
    }
  } else {
    const daily = planForDay({
      content,
      attempts: snapshot.attempts,
      events: snapshot.events,
      settings: plan,
      goal,
      interviewDate: settings.interviewDate,
      dailyReviewCap: settings.dailyReviewCap,
      dayStart: studyDayStart(now),
      projects: Object.fromEntries(snapshot.projects.map((p) => [p.id, p])),
      ...(settings.studyPlan ? { studyPlan: settings.studyPlan } : {}),
    })
    today = {
      available: true,
      budgetMinutes: daily.budget,
      ...(daily.horizonDays !== undefined ? { horizonDays: daily.horizonDays } : {}),
      activities: daily.activities.map(activityOut),
      optional: daily.extra.slice(0, caps.planOptional).map(activityOut),
      notes: daily.notes,
      ...(daily.schedule
        ? {
            schedule: {
              mode: daily.schedule.mode,
              reviewShare: Math.round(daily.schedule.share * 1000) / 1000,
              rule: daily.schedule.rule,
              ...(daily.schedule.reviewCap !== undefined ? { reviewCapMinutes: daily.schedule.reviewCap } : {}),
            },
          }
        : {}),
    }
  }

  // ---- activity in the window ---------------------------------------------------------------
  const windowDays = opts.historyWindowDays
  const from = now - windowDays * DAY
  const inWindow = (t: number) => t > from && t <= now
  const windowAttempts = snapshot.attempts.filter((a) => inWindow(a.answeredAt))
  const windowSummary = summarize(windowAttempts, now, derived.evidenceOptions)
  const classifiedAll = classifyEvidence(
    snapshot.attempts.filter((a) => a.itemKind !== 'flashcard' && a.answeredAt <= now),
    derived.evidenceOptions,
  )
  const windowClassified = classifiedAll.filter((c) => inWindow(c.attempt.answeredAt))
  const countBy = <T>(list: readonly T[], key: (t: T) => string) => {
    const out: Record<string, number> = {}
    for (const k of list.map(key).sort()) out[k] = (out[k] ?? 0) + 1
    return out
  }
  const windowSessions = snapshot.sessions.filter((s) => inWindow(s.startedAt))
  const windowEvents = snapshot.events.filter((e) => inWindow(e.at))
  const lessonsWith = (type: string) =>
    new Set(windowEvents.filter((e) => e.type === type && e.lessonId).map((e) => e.lessonId)).size
  const ofKind = (kind: Attempt['itemKind']) => windowAttempts.filter((a) => a.itemKind === kind)
  const reviewsNext = [...derived.reviews.values()]
    .sort((a, b) => a.dueAt - b.dueAt || a.itemId.localeCompare(b.itemId))
    .slice(0, caps.dueReviews)
    .map((r) => ({ itemId: r.itemId, dueAt: iso(r.dueAt) }))
  const projects = sections.projects
    ? [...snapshot.projects]
        .sort((a, b) => b.updatedAt - a.updatedAt || a.id.localeCompare(b.id))
        .slice(0, caps.projects)
        .map((ws) => {
          const meta = content.projectById.get(ws.projectId)
          const order = new Map(meta?.stages.map((s, i) => [s.id, i]) ?? [])
          const stages = Object.entries(ws.stages)
            .sort(([a], [b]) => (order.get(a) ?? 999) - (order.get(b) ?? 999) || a.localeCompare(b))
            .slice(0, caps.stagesPerProject)
            .map(([stageId, s]) => ({ stageId, status: s.status }))
          return {
            projectId: ws.projectId,
            ...(meta ? { title: meta.title } : {}),
            selfReported: true as const,
            finished: ws.finishedAt !== undefined,
            stages,
          }
        })
    : undefined

  // ---- preferences and untrusted text -------------------------------------------------------
  const coach = settings.coach
  const optIn = new Set(opts.includeOptional)
  const untrustedItems: { field: 'background' | 'specialization'; text: string }[] = []
  const specText = coach?.specialization?.trim()
  const specialization = specText ? content.specializations?.find((s) => s.id === specText) : undefined
  if (specText && optIn.has('specialization') && !specialization)
    untrustedItems.push({ field: 'specialization', text: specText.slice(0, 1000) })
  const background = coach?.background?.trim()
  if (background && optIn.has('background'))
    untrustedItems.push({ field: 'background', text: background.slice(0, 1000) })

  // ---- paths and specialization (curriculum preset) -----------------------------------------
  const paths = sections.paths
    ? content.paths
        .map((p) => ({ p, progress: pathProgress(p, pathEvidence) }))
        .filter((x) => x.progress.shown + x.progress.tried > 0)
        .sort((a, b) => b.progress.shown - a.progress.shown || a.p.id.localeCompare(b.p.id))
        .slice(0, caps.paths)
        .map(({ p, progress }) => ({
          id: p.id,
          title: p.title,
          shown: progress.shown,
          tried: progress.tried,
          countable: progress.countable,
        }))
    : undefined
  const specProgress =
    sections.paths && specialization && optIn.has('specialization')
      ? specializationProgress(specialization, pathEvidence)
      : undefined

  // ---- limitations --------------------------------------------------------------------------
  const listed = Math.min(entries.length, caps.concepts)
  const excludedOld = snapshot.attempts.length - derived.attempts.length
  const limitations = [
    'Evidence comes only from answers given in the Academy. Work elsewhere is invisible to it.',
    'States and mastery are application policies, not predictions of interview results.',
    'Self-assessed answers rest on the learner’s own judgement.',
    'Minutes are rough estimates.',
    ...(insufficientEvidence
      ? ['Too little independent evidence to judge strengths or weaknesses. Not assessed is not weak.']
      : []),
    ...(isStale ? [`The last activity was ${daysSince} days ago; earlier evidence may be out of date.`] : []),
    ...(!plan ? ['No daily plan is set up, so there is no plan for today.'] : []),
    ...(excludedOld > 0
      ? [`${excludedOld} answers on deleted items or on older revisions of items are not counted.`]
      : []),
    ...(opts.maxConcepts > DETAIL_CAPS[opts.detail].concepts
      ? [`The concept cap was raised to ${opts.maxConcepts}; the context may exceed its size budget.`]
      : []),
    ...(entries.length > listed ? [`${listed} of ${entries.length} concepts with evidence are listed.`] : []),
    ...(projects?.length ? ['Project progress is reported by the learner and is never evidence.'] : []),
  ]

  const context: CoachContext = {
    format: COACH_FORMAT,
    schemaVersion: COACH_SCHEMA_VERSION,
    metadata: {
      appVersion: input.appVersion,
      ...(input.curriculumVersion !== undefined ? { curriculumVersion: input.curriculumVersion } : {}),
      ...(input.snapshotRevision !== undefined ? { snapshotRevision: input.snapshotRevision } : {}),
      ...(input.lastSyncedAt !== undefined ? { lastSyncedAt: iso(input.lastSyncedAt) } : {}),
      generatedAt: iso(now),
      evaluatedAt: iso(now),
      // Study days and streaks use the device's local time zone (studyDayStart, summarize).
      timezoneOffsetMinutes: -new Date(now).getTimezoneOffset(),
      dataVersion: snapshot.dataVersion,
      freshness,
      preset: opts.preset,
      detail: opts.detail,
      historyWindowDays: windowDays,
      limitations,
    },
    preferences: {
      ...(plan?.goalId ? { goal: { id: plan.goalId, ...(goal ? { title: goal.title } : {}) } } : {}),
      ...(plan?.targetRole ? { targetRole: plan.targetRole } : {}),
      ...(plan ? { roleEmphasis: ROLE_PROFILES[plan.targetRole ?? 'senior'].summary, planMode: plan.mode ?? 'mixed' } : {}),
      ...(plan ? { priorities: [...plan.priorities] } : {}),
      ...(plan ? { minutesPerDay: plan.minutes, daysPerWeek: plan.daysPerWeek } : {}),
      ...(plan ? { balance: plan.balance, foundations: plan.foundations } : {}),
      ...(plan?.paused ? { planPaused: true } : {}),
      ...(settings.interviewDate ? { interviewDate: settings.interviewDate } : {}),
      ...(specialization && optIn.has('specialization') ? { specialization: specialization.id } : {}),
      background: { provided: Boolean(background), included: Boolean(background && optIn.has('background')) },
    },
    evidence: {
      insufficientEvidence,
      conceptsWithEvidence,
      conceptsTotal: content.knowledge.length,
      concepts: entries.slice(0, caps.concepts).map((x) => x.entry),
      conceptsOmitted: entries.length - listed,
      mastery: { modules, subtopics, subtopicsOmitted: attemptedSubtopics.length - subtopics.length },
      misconceptions: {
        confidentWrongAnswers: derived.summary.misconceptions,
        correctGuesses: derived.summary.correctGuesses,
        confidenceOutcomes: { ...derived.summary.confidenceOutcomes },
        items: misconceptionItems,
      },
      prerequisiteGaps: foundations.gaps.slice(0, caps.prerequisiteGaps).map((g) => ({
        conceptId: g.concept.id,
        conceptTitle: g.concept.title,
        prerequisiteId: g.prerequisite.id,
        prerequisiteTitle: g.prerequisite.title,
        reason: g.reason,
      })),
      weaknesses: {
        conceptsNeedingPractice: [...states.values()].filter((s) => s.state === 'needs-practice').length,
        items: weaknessItems,
      },
      notAssessed: {
        concepts: [...states.values()].filter((s) => s.state === 'not-assessed').length,
        subtopicsUntested: [...derived.mastery.subtopics.values()].filter((s) => s.state === 'untested').length,
        note: 'No independent answer yet. This says nothing either way about what the learner knows.',
      },
      recognisedNotRecalled: analytics.recognisedNotRecalled.slice(0, caps.recognised).map((c) => c.id),
      retention: { ...analytics.retention },
      ...(sections.learningEvaluation
        ? {
            learningEvaluation: learningEvaluation({
              concepts: content.knowledge,
              lessons: content.lessons,
              attempts: derived.attempts,
              events: snapshot.events,
              evidenceOptions: derived.evidenceOptions,
              now,
            }).phases,
          }
        : {}),
      ...(paths ? { paths } : {}),
      ...(specProgress && specialization
        ? {
            specialization: {
              id: specialization.id,
              title: specialization.title,
              conceptsShown: specProgress.concepts.shown,
              conceptsTried: specProgress.concepts.tried,
              conceptsTotal: specProgress.concepts.total,
              ...(specProgress.next !== undefined ? { nextStage: specProgress.next } : {}),
            },
          }
        : {}),
    },
    activity: {
      independentEvidence: false,
      note: 'Study activity only. Sessions, lessons and minutes show effort, not what was learned.',
      windowDays,
      from: iso(from),
      to: iso(now),
      sessions: {
        started: windowSessions.length,
        submitted: windowSessions.filter((s) => s.status === 'submitted').length,
        abandoned: windowSessions.filter((s) => s.status === 'abandoned').length,
        active: windowSessions.filter((s) => s.status === 'active').length,
        byMode: countBy(windowSessions, (s) => s.mode),
      },
      activeMinutes: Math.round(windowSummary.totalActiveMs / 60_000),
      studyDays: windowSummary.studyDays,
      attempts: {
        total: windowAttempts.length,
        independent: windowClassified.filter((c) => c.independent).length,
        assisted: windowClassified.filter((c) => !c.independent).length,
        selfAssessed: windowSummary.selfAssessedAttempts,
        byKind: countBy(windowAttempts, (a) => a.itemKind),
      },
      reviews: {
        overdue: analytics.workload.overdue,
        today: analytics.workload.today,
        nextDays: [...analytics.workload.nextDays],
        next: reviewsNext,
      },
      lessons: { opened: lessonsWith('lesson-started'), completed: lessonsWith('lesson-completed') },
      exercises: { attempts: ofKind('exercise').length, correct: ofKind('exercise').filter(isCorrect).length },
      incidents: { attempts: ofKind('incident').length },
      designs: {
        attempts: ofKind('design').length,
        workspaces: snapshot.designs.filter((d) => inWindow(d.updatedAt)).length,
      },
      ...(projects ? { projects } : {}),
    },
    recommendations: {
      durationsAreEstimates: true,
      note: 'Minutes are rough estimates. Suggestions follow the Academy’s rules; the learner decides.',
      today,
      nextActions,
      ...(startingPoints ? { startingPoints } : {}),
      ...(minimumNextAssessment ? { minimumNextAssessment } : {}),
    },
    ...(untrustedItems.length ? { untrusted: { warning: UNTRUSTED_WARNING, items: untrustedItems } } : {}),
  }
  return context
}

/** The context as JSON text, as it is shared. */
export function coachContextToJson(context: CoachContext): string {
  return JSON.stringify(context)
}

/**
 * Part 9A (P9A.10): the state's reason with the objective coverage and the curriculum limitations,
 * inside the schema's existing `reason` field (v1, at most 600 characters), so no new field is needed.
 */
const COACH_REASON_MAX = 600

export function conceptReason(state: ConceptStateResult): string {
  const { coverage } = state
  const parts = [state.reason]
  if (coverage.essentialAssessable)
    parts.push(`Essential objectives shown: ${coverage.essentialShown} of ${coverage.essentialAssessable}.`)
  parts.push(...state.limitations)
  const text = parts.join(' ')
  if (text.length <= COACH_REASON_MAX) return text
  // Never cut a surrogate pair in half (the limit counts UTF-16 code units, as zod does).
  let cut = text.slice(0, COACH_REASON_MAX - 1)
  if (/[\uD800-\uDBFF]$/.test(cut)) cut = cut.slice(0, -1)
  return `${cut.trimEnd()}…`
}
