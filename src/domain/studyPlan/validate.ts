/**
 * Part 8.3: validation of a study-plan proposal (docs/AI_STUDY_PLAN_CONTRACT.md, "Validation").
 *
 * Pure and deterministic: the proposal text, the content index, the learner's facts and the goal ids
 * in, errors and warnings out. Errors block adoption; warnings explain and leave the choice to the
 * learner. Nothing in a proposal is treated as evidence, and missing evidence is never called a
 * weakness: it is "not yet shown on your own".
 */
import type { MetaIndex } from '@/content/repository'
import { dayNumber, dayString, studyDays } from './dates'
import type { LearnerFacts } from './facts'
import {
  MAX_PROPOSAL_BYTES,
  PROPOSAL_FORMAT,
  PROPOSAL_REF_PATTERN,
  PROPOSAL_SCHEMA_VERSION,
  ProposalSchema,
  SUPPORTED_REF_KINDS,
  type Proposal,
  type ProposalActivity,
  type SupportedRefKind,
} from './schema'
import { studyTargetKey, studyTargetRoute, targetFacts, type ResourceTargetKind, type StudyTarget } from './target'

export interface Issue {
  code: string
  message: string
  /** Where in the proposal, as a dotted path. */
  path?: string
  activityId?: string
}

export interface ResolvedActivity {
  id: string
  order: number
  required: boolean
  purpose: ProposalActivity['purpose']
  /** The proposal's estimate. */
  minutes: number
  /** The Academy's estimate, when it has one. */
  academyMinutes?: number
  why?: string
  objective?: string
  conceptIds: string[]
  prerequisites: string[]
  target: StudyTarget
  key: string
  /** The Academy's title, never the proposal's text. */
  title: string
  route?: string
  /** Concepts the content says the target teaches or assesses. */
  contentConcepts: string[]
  contentPrerequisites: string[]
}

export interface PlanWindow {
  /** Day numbers (days since 1970-01-01). */
  start: number
  /** Exclusive. */
  end: number
  studyDays: number[]
}

export interface ValidationResult {
  proposal?: Proposal
  errors: Issue[]
  warnings: Issue[]
  /** In plan order. */
  activities: ResolvedActivity[]
  window?: PlanWindow
}

export interface ValidationContext {
  content: MetaIndex
  facts: LearnerFacts
  goalIds: ReadonlySet<string>
}

const MAX_SCHEMA_ISSUES = 12
const STALE_CONTEXT_DAYS = 7
const DAY_MS = 86_400_000
/** As many activities as the daily planner places on its largest budget. */
const MAX_ACTIVITIES_PER_DAY = 4

/** Parses and validates the pasted or uploaded text. */
export function validateProposalText(raw: string, ctx: ValidationContext): ValidationResult {
  const fail = (code: string, message: string): ValidationResult => ({
    errors: [{ code, message }],
    warnings: [],
    activities: [],
  })
  if (new TextEncoder().encode(raw).length > MAX_PROPOSAL_BYTES)
    return fail(
      'too-large',
      `The text is larger than ${MAX_PROPOSAL_BYTES / 1024} KiB. A plan proposal is much smaller.`,
    )
  let json: unknown
  try {
    json = JSON.parse(raw)
  } catch {
    return fail('not-json', 'This is not valid JSON. Copy the whole proposal, from the first { to the last }.')
  }
  if (!json || typeof json !== 'object' || Array.isArray(json))
    return fail('not-object', 'This is not a study-plan proposal: it should be one JSON object.')
  const format = (json as { format?: unknown }).format
  if (format === 'sba-progress')
    return fail(
      'progress-file',
      'This is a full progress backup, not a study plan. Import it in Settings; it was not opened here.',
    )
  if (format === 'sba-coach-context')
    return fail(
      'coach-context',
      'This is an AI Coach summary (what the Academy shares with an AI), not a study plan. Nothing was changed.',
    )
  if (format !== PROPOSAL_FORMAT)
    return fail('unknown-format', `This is not a study-plan proposal: its "format" should be "${PROPOSAL_FORMAT}".`)
  const version = (json as { schemaVersion?: unknown }).schemaVersion
  if (version !== PROPOSAL_SCHEMA_VERSION)
    return fail(
      'unsupported-version',
      `This Academy reads study-plan proposals of schema version ${PROPOSAL_SCHEMA_VERSION}; this one says ${JSON.stringify(version)}.`,
    )
  const parsed = ProposalSchema.safeParse(json)
  if (!parsed.success)
    return {
      errors: parsed.error.issues.slice(0, MAX_SCHEMA_ISSUES).map((i) => ({
        code: 'schema',
        message: i.message,
        path: i.path.map(String).join('.') || '(top level)',
      })),
      warnings: [],
      activities: [],
    }
  return validateProposal(parsed.data, ctx)
}

/** Validates a parsed proposal, also after the learner's edits. */
export function validateProposal(proposal: Proposal, ctx: ValidationContext): ValidationResult {
  const { content, facts } = ctx
  const errors: Issue[] = []
  const warnings: Issue[] = []

  // ---- concepts and goal ------------------------------------------------------------------------
  const knownConcept = (id: string) => content.knowledgeById.has(id)
  proposal.intent.focusConcepts.forEach((id, i) => {
    if (!knownConcept(id))
      errors.push({ code: 'unknown-concept', message: `Unknown concept "${id}".`, path: `intent.focusConcepts.${i}` })
  })
  if (proposal.intent.goalId && !ctx.goalIds.has(proposal.intent.goalId))
    errors.push({ code: 'unknown-goal', message: `Unknown goal "${proposal.intent.goalId}".`, path: 'intent.goalId' })

  // ---- activities -------------------------------------------------------------------------------
  const seen = new Set<string>()
  const indexed = proposal.activities.map((a, index) => ({ a, index }))
  indexed.sort((x, y) => x.a.order - y.a.order || x.index - y.index)
  const position = new Map(indexed.map(({ a }, i) => [a.id, i]))
  const activities: ResolvedActivity[] = []
  for (const { a, index } of indexed) {
    const path = `activities.${index}`
    if (seen.has(a.id)) {
      errors.push({
        code: 'duplicate-id',
        message: `Two activities have the id "${a.id}".`,
        path: `${path}.id`,
        activityId: a.id,
      })
      continue
    }
    seen.add(a.id)
    for (const c of a.conceptIds ?? [])
      if (!knownConcept(c))
        errors.push({
          code: 'unknown-concept',
          message: `Unknown concept "${c}".`,
          path: `${path}.conceptIds`,
          activityId: a.id,
        })
    for (const p of a.prerequisites ?? []) {
      const at = position.get(p)
      if (at === undefined)
        errors.push({
          code: 'unknown-prerequisite',
          message: `"${a.id}" needs "${p}", which is not an activity of this plan.`,
          path: `${path}.prerequisites`,
          activityId: a.id,
        })
      else if (at >= position.get(a.id)!)
        errors.push({
          code: 'prerequisite-order',
          message: `"${a.id}" needs "${p}", which does not come before it.`,
          path: `${path}.prerequisites`,
          activityId: a.id,
        })
    }
    const target = resolveTarget(a)
    if ('code' in target) {
      errors.push({ ...target, path: `${path}.${target.path ?? 'ref'}`, activityId: a.id })
      continue
    }
    const known = targetFacts(target, content)
    if (!known) {
      errors.push({
        code: 'unknown-resource',
        message: `"${a.id}": ${describe(a)} is not in this Academy's curriculum. It may have been renamed or removed; ask your coach to look it up again.`,
        path,
        activityId: a.id,
      })
      continue
    }
    if (target.kind === 'test-out')
      for (const c of target.conceptIds)
        if (!content.knowledgeById.get(c)?.assessments.length)
          errors.push({
            code: 'no-assessment',
            message: `"${a.id}": the concept "${c}" has no questions to test out with.`,
            path: `${path}.testOut`,
            activityId: a.id,
          })
    const route = studyTargetRoute(target)
    activities.push({
      id: a.id,
      order: a.order,
      required: a.required,
      purpose: a.purpose,
      minutes: a.minutes,
      ...(known.minutes !== undefined ? { academyMinutes: known.minutes } : {}),
      ...(a.why ? { why: a.why } : {}),
      ...(a.objective ? { objective: a.objective } : {}),
      conceptIds: [...(a.conceptIds ?? [])],
      prerequisites: [...(a.prerequisites ?? [])],
      target,
      key: studyTargetKey(target),
      title: known.title,
      ...(route ? { route } : {}),
      contentConcepts: known.concepts,
      contentPrerequisites: known.prerequisites,
    })
  }

  // ---- dates ------------------------------------------------------------------------------------
  const today = dayNumber(facts.today)!
  const start = dayNumber(proposal.time.startDate)
  let window: PlanWindow | undefined
  if (start === undefined)
    errors.push({
      code: 'bad-date',
      message: `"${proposal.time.startDate}" is not a calendar date.`,
      path: 'time.startDate',
    })
  else if (start < today - 14)
    errors.push({
      code: 'start-too-old',
      message: 'The plan started more than 14 days ago. Ask your coach for a current plan.',
      path: 'time.startDate',
    })
  else if (start > today + 60)
    errors.push({
      code: 'start-too-far',
      message: 'The plan starts more than 60 days from now.',
      path: 'time.startDate',
    })
  else if (start + proposal.time.days <= today)
    errors.push({
      code: 'plan-ended',
      message: `The plan ended on ${dayString(start + proposal.time.days - 1)}.`,
      path: 'time',
    })
  else {
    const days = studyDays(start, proposal.time.days, proposal.time.studyDays)
    if (!days.length)
      errors.push({
        code: 'no-study-days',
        message: 'None of the chosen weekdays falls inside the plan.',
        path: 'time.studyDays',
      })
    else window = { start, end: start + proposal.time.days, studyDays: days }
  }
  const interview = proposal.time.interviewDate
  if (interview !== undefined) {
    const n = dayNumber(interview)
    if (n === undefined)
      errors.push({ code: 'bad-date', message: `"${interview}" is not a calendar date.`, path: 'time.interviewDate' })
    else if (start !== undefined && n < start)
      errors.push({
        code: 'interview-before-start',
        message: 'The interview date is before the plan starts.',
        path: 'time.interviewDate',
      })
  }
  const reviewBy = proposal.metadata.reviewBy
  if (reviewBy !== undefined && dayNumber(reviewBy) === undefined)
    errors.push({ code: 'bad-date', message: `"${reviewBy}" is not a calendar date.`, path: 'metadata.reviewBy' })

  if (errors.length) return { proposal, errors, warnings, activities, ...(window ? { window } : {}) }

  // ---- educational warnings ---------------------------------------------------------------------
  const w = window!
  const remaining = w.studyDays.filter((d) => d >= today)
  const daysLeft = Math.max(1, remaining.length)
  if (w.start < today)
    warnings.push({
      code: 'started-earlier',
      message: `The plan started on ${dayString(w.start)}. Adopted today, it has ${remaining.length} study ${remaining.length === 1 ? 'day' : 'days'} left.`,
    })
  const budget = facts.minutesPerDay ?? proposal.time.minutesPerDay
  if (facts.minutesPerDay === undefined)
    warnings.push({
      code: 'no-daily-plan',
      message: `Today's planner is not set up yet. Adopting can set it up with ${proposal.time.minutesPerDay} minutes on a study day; you can change that later.`,
    })
  else if (facts.minutesPerDay !== proposal.time.minutesPerDay)
    warnings.push({
      code: 'budget-differs',
      message: `The proposal assumes ${proposal.time.minutesPerDay} minutes a day; your plan settings say ${facts.minutesPerDay}. Today keeps your ${facts.minutesPerDay} unless you change it when adopting.`,
    })
  const required = activities.filter((a) => a.required && a.target.kind !== 'reviews')
  const requiredMinutes = required.reduce((s, a) => s + a.minutes, 0)
  if (requiredMinutes > daysLeft * budget)
    warnings.push({
      code: 'too-full',
      message: `The required activities take about ${requiredMinutes} minutes; ${daysLeft} study ${daysLeft === 1 ? 'day' : 'days'} of ${budget} minutes hold about ${daysLeft * budget}. Some will not fit; the plan will say so rather than pile them up.`,
    })
  if (activities.length / daysLeft > MAX_ACTIVITIES_PER_DAY)
    warnings.push({
      code: 'many-per-day',
      message: `About ${Math.ceil(activities.length / daysLeft)} activities a study day; Today places at most ${MAX_ACTIVITIES_PER_DAY}.`,
    })
  for (const a of activities) {
    if (
      a.academyMinutes !== undefined &&
      a.academyMinutes >= 5 &&
      (a.minutes < a.academyMinutes * 0.5 || a.minutes > a.academyMinutes * 2.5)
    )
      warnings.push({
        code: 'estimate-off',
        activityId: a.id,
        message: `"${a.title}": the proposal says ${a.minutes} minutes; the Academy estimates about ${a.academyMinutes}.`,
      })
  }
  const byKey = new Map<string, ResolvedActivity>()
  for (const a of activities) {
    const first = byKey.get(a.key)
    if (first && a.purpose !== 'review' && a.purpose !== 'retrieve' && a.target.kind !== 'reviews')
      warnings.push({
        code: 'repeated',
        activityId: a.id,
        message: `"${a.title}" appears twice without a review or retrieval purpose.`,
      })
    if (!first) byKey.set(a.key, a)
  }
  for (const a of activities)
    if (doneBefore(a.target, facts))
      warnings.push({
        code: 'already-done',
        activityId: a.id,
        message: `"${a.title}" was done before. Keeping it is fine if you mean to revisit it.`,
      })
  // Part 9A (AI-021 to AI-023): a prerequisite is met by evidence (a shown concept) or by an
  // earlier activity that teaches it. Naming a concept as a focus is an intention, not coverage, and
  // an optional activity may be skipped, so it covers prerequisites only of other optional ones.
  const coveredByRequired = new Set<string>()
  const coveredByAny = new Set<string>()
  const titles = (ids: string[]) =>
    ids
      .slice(0, 3)
      .map((c) => content.knowledgeById.get(c)?.title ?? c)
      .join(', ')
  for (const a of activities) {
    const covered = a.required ? coveredByRequired : coveredByAny
    const open = a.contentPrerequisites.filter((c) => !covered.has(c))
    const noEvidence = open.filter((c) => {
      const state = facts.conceptState(c)
      return state === 'not-assessed' || state === 'learning'
    })
    const needsPractice = open.filter((c) => facts.conceptState(c) === 'needs-practice')
    if (noEvidence.length)
      warnings.push({
        code: 'missing-prerequisite',
        activityId: a.id,
        message: `"${a.title}" builds on ${titles(noEvidence)}, not yet shown on your own and not taught by an earlier ${
          a.required ? 'required ' : ''
        }activity in the plan. That is not a weakness, only no evidence yet; a primer first may help.`,
      })
    if (needsPractice.length)
      warnings.push({
        code: 'missing-prerequisite',
        activityId: a.id,
        message: `"${a.title}" builds on ${titles(needsPractice)}, where your latest answer was not correct. Practising ${
          needsPractice.length === 1 ? 'it' : 'them'
        } first may help.`,
      })
    for (const c of [...a.conceptIds, ...a.contentConcepts]) {
      coveredByAny.add(c)
      if (a.required) coveredByRequired.add(c)
    }
  }
  const perDay = requiredMinutes / daysLeft
  if (facts.dueReviews > 0 && facts.dueReviews * 1.5 + perDay > budget)
    warnings.push({
      code: 'reviews-room',
      message: `${facts.dueReviews} ${facts.dueReviews === 1 ? 'review is' : 'reviews are'} due now. Due reviews come before the plan in Today, so the plan may move more slowly at first.`,
    })
  if (proposal.intent.goalId && facts.goalId && proposal.intent.goalId !== facts.goalId)
    warnings.push({
      code: 'goal-differs',
      message: `The proposal is for the goal "${proposal.intent.goalId}"; your plan settings have "${facts.goalId}". Adopting keeps your goal.`,
    })
  const interviewDay = dayNumber(proposal.time.interviewDate ?? facts.interviewDate ?? '')
  if (interviewDay !== undefined && interviewDay < w.end + 3)
    warnings.push({
      code: 'interview-close',
      message: `An interview on ${dayString(interviewDay)} falls in or right after the plan. Close to it, Today brings in only repair, reviews and rehearsal, whatever the plan says.`,
    })
  if (proposal.time.interviewDate && facts.interviewDate && proposal.time.interviewDate !== facts.interviewDate)
    warnings.push({
      code: 'interview-differs',
      message: `The proposal's interview date (${proposal.time.interviewDate}) differs from yours (${facts.interviewDate}). Adopting keeps yours.`,
    })
  const source = proposal.metadata.sourceContext
  if (!source)
    warnings.push({
      code: 'no-context',
      message:
        'The proposal does not say which progress summary it was based on, so the Academy cannot tell how current it is.',
    })
  else {
    const generated = source.generatedAt ? Date.parse(source.generatedAt) : undefined
    if (generated !== undefined && facts.now - generated > STALE_CONTEXT_DAYS * DAY_MS)
      warnings.push({
        code: 'stale-context',
        message: `It was based on a progress summary from ${new Date(generated).toISOString().slice(0, 10)}, more than ${STALE_CONTEXT_DAYS} days ago. Your progress may have changed since.`,
      })
    if (source.revision !== undefined && facts.cloudRevision !== undefined && source.revision < facts.cloudRevision)
      warnings.push({
        code: 'context-behind',
        message: `It was based on synced revision ${source.revision}; your progress is now at revision ${facts.cloudRevision}. Recent work is not reflected in it.`,
      })
  }
  const version = proposal.metadata.curriculumVersion
  if (version && facts.siteCurriculumVersion && version !== facts.siteCurriculumVersion)
    warnings.push({
      code: 'curriculum-differs',
      message: `It was written for curriculum version ${version}; this Academy has ${facts.siteCurriculumVersion}. Every activity was checked again against the current curriculum.`,
    })
  else if (!facts.siteCurriculumVersion)
    warnings.push({
      code: 'curriculum-unchecked',
      message:
        'The site curriculum version could not be read (offline or a local build). Every activity was checked against the curriculum on this device.',
    })
  if (reviewBy !== undefined && dayNumber(reviewBy)! < today)
    warnings.push({
      code: 'review-date-passed',
      message: `The proposal asked to be reviewed by ${reviewBy}, which has passed.`,
    })

  return { proposal, errors, warnings, activities, window: w }
}

function describe(a: ProposalActivity): string {
  if (a.ref) return `"${a.ref}"`
  if (a.questions) return `the questions ${a.questions.map((q) => `"${q}"`).join(', ')}`
  if (a.testOut) return `a test-out of ${a.testOut.map((c) => `"${c}"`).join(', ')}`
  return 'the reviews'
}

type TargetOrIssue = StudyTarget | (Issue & { path?: string })

function resolveTarget(a: ProposalActivity): TargetOrIssue {
  if (a.reviews) return { kind: 'reviews' }
  if (a.questions) return { kind: 'practice', itemIds: [...new Set(a.questions)] }
  if (a.testOut) return { kind: 'test-out', conceptIds: [...new Set(a.testOut)] }
  const ref = a.ref!
  const m = PROPOSAL_REF_PATTERN.exec(ref)
  if (!m)
    return {
      code: 'bad-ref',
      message: `"${a.id}": "${ref}" is not a reference such as lesson:hash-tables-and-hashmap.`,
    }
  const kind = m[1]!
  const id = m[2]!
  if (!(SUPPORTED_REF_KINDS as readonly string[]).includes(kind))
    return {
      code: 'unsupported-kind',
      message: `"${a.id}": "${kind}" resources cannot be planned. Supported: ${SUPPORTED_REF_KINDS.join(', ')}.`,
    }
  const [first = id, second] = id.split('/')
  switch (kind as SupportedRefKind) {
    case 'lesson':
      return second ? { kind: 'lesson', lessonId: first, segmentId: second } : { kind: 'lesson', lessonId: first }
    case 'primer':
      return second
        ? { kind: 'primer', id }
        : { code: 'bad-ref', message: `"${a.id}": a primer is named as primer:<module>/<subtopic>.` }
    case 'question':
      return { kind: 'practice', itemIds: [id] }
    case 'project':
      return second
        ? { kind: 'project', projectId: first, stageId: second }
        : { code: 'project-stage', message: `"${a.id}": name one stage of the project, as project:<project>/<stage>.` }
    case 'concept':
      return { kind: 'concept', conceptId: id }
    case 'exercise':
    case 'design':
    case 'incident':
    case 'visualizer':
      return { kind: 'resource', ref: { kind: kind as ResourceTargetKind, id } }
  }
}

function doneBefore(t: StudyTarget, facts: LearnerFacts): boolean {
  switch (t.kind) {
    case 'lesson':
      return t.segmentId
        ? facts.completedSegments.has(`${t.lessonId}/${t.segmentId}`)
        : facts.completedLessons.has(t.lessonId)
    case 'practice':
      return t.itemIds.every((id) => facts.attemptedItems.has(id))
    case 'resource':
      return t.ref.kind === 'exercise' && facts.attemptedItems.has(t.ref.id)
    default:
      return false
  }
}
