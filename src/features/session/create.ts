/** Builds and starts each kind of question session. Each returns the new session, or a reason it could not be built. */
import { getDerived, useApp } from '@/app/store'
import { moduleDef, subtopicDef } from '@/content/curriculum'
import { now } from '@/domain/clock'
import type { ModuleId } from '@/domain/content/schema'
import { createRng, newSeed } from '@/domain/rng'
import {
  buildDiagnostic,
  diagnosticFollowUp,
  type DiagnosticGroupResult,
  type DiagnosticReport,
  type DiagnosticSize,
  type FollowUpParams,
} from '@/domain/sessions/diagnostic'
import { buildExam, type ExamOptions } from '@/domain/sessions/exam'
import { buildPractice, type PracticeOptions } from '@/domain/sessions/practice'
import { buildWeaknessSession } from '@/domain/sessions/weakness'
import { buildTestOut } from '@/domain/concepts/testOut'
import { evidenceOptions } from '@/domain/evidence/classify'
import type { SessionRecord } from '@/domain/types'
import { startSession } from './engine'

export type StartResult = { ok: true; session: SessionRecord } | { ok: false; reason: string }

/** Sessions are built from the start-up metadata: ids, classification and flags are all they need. */
function content() {
  const c = useApp.getState().meta
  if (!c) throw new Error('Content is not loaded yet')
  return c
}

export function startPractice(options: PracticeOptions, feedback: 'immediate' | 'delayed'): StartResult {
  const seed = newSeed()
  // Open questions need the reference answer straight away, so they are left out when feedback is delayed.
  const effective = feedback === 'delayed' ? { ...options, includeOpen: false } : options
  const itemIds = buildPractice(content().questions, getDerived().history, effective, createRng(seed))
  if (!itemIds.length) return { ok: false, reason: 'No questions match these filters.' }
  // Recall is rated against the explanation, which delayed feedback does not show per question.
  const recallFirst = feedback === 'immediate' && Boolean(useApp.getState().settings.recallFirst)
  const scope = options.module
    ? `${moduleDef(options.module).short}${options.subtopic ? `: ${subtopicDef(options.module, options.subtopic)?.title ?? options.subtopic}` : ''}`
    : 'All modules'
  return {
    ok: true,
    session: startSession({
      mode: 'practice',
      title: `Practice · ${scope}`,
      itemIds,
      seed,
      config: {
        feedback,
        shuffleOptions: true,
        hintsAllowed: feedback === 'immediate',
        summary: `${itemIds.length} questions, ${feedback} feedback${recallFirst ? ', recall first' : ''}`,
        params: { ...options, recallFirst },
      },
    }),
  }
}

/** A practice session over an explicit list of questions (bookmarks, a diagnostic's gaps, a track scenario). */
export function startCustomPractice(title: string, itemIds: string[]): StartResult {
  const known = itemIds.filter((id) => content().questionById.has(id))
  if (!known.length) return { ok: false, reason: 'There are no questions to practise.' }
  return {
    ok: true,
    session: startSession({
      mode: 'practice',
      title,
      itemIds: known,
      config: { feedback: 'immediate', shuffleOptions: true, hintsAllowed: true, summary: `${known.length} selected questions`, params: {} },
    }),
  }
}

/**
 * Part 9A (P9A.8): an optional focused check on one group of a diagnostic report. Part 9B
 * (P9B.8): an independent check, like the diagnostic (no hints, feedback at the end), linked to
 * its diagnostic through the session params, so that the report shows its result separately.
 */
export function startDiagnosticFollowUp(
  title: string,
  group: Pick<DiagnosticGroupResult, 'key' | 'gaps'>,
  level: DiagnosticReport['level'],
  diagnostic: { id: string; itemIds: readonly string[] },
): StartResult {
  const itemIds = diagnosticFollowUp(
    group,
    level,
    content().questions,
    getDerived().history,
    new Set(diagnostic.itemIds),
    createRng(newSeed()),
    now(),
  ).filter((id) => content().questionById.has(id))
  if (!itemIds.length) return { ok: false, reason: 'There are no more automatically graded questions for this group.' }
  const params: FollowUpParams = { followUpOf: diagnostic.id, group: group.key }
  return {
    ok: true,
    session: startSession({
      mode: 'practice',
      title: `Follow-up check · ${title}`,
      itemIds,
      config: {
        feedback: 'delayed',
        shuffleOptions: true,
        hintsAllowed: false,
        summary: `${itemIds.length} questions on ${title}, after a diagnostic: feedback at the end, no hints`,
        params: { ...params },
      },
    }),
  }
}

export function startDiagnostic(size: DiagnosticSize): StartResult {
  const seed = newSeed()
  const state = useApp.getState()
  const previous = new Set(
    Object.values(state.sessions)
      .filter((s) => s.mode === 'diagnostic')
      .flatMap((s) => s.itemIds),
  )
  const plan = buildDiagnostic(content().questions, getDerived().history, size, createRng(seed), now(), previous)
  if (!plan.itemIds.length) return { ok: false, reason: 'There are no automatically graded questions to build a diagnostic from.' }
  return {
    ok: true,
    session: startSession({
      mode: 'diagnostic',
      title: `Diagnostic · ${plan.itemIds.length} questions`,
      itemIds: plan.itemIds,
      seed,
      config: {
        feedback: 'delayed',
        shuffleOptions: true,
        hintsAllowed: false,
        summary: `${plan.itemIds.length} questions sampled across ${plan.level === 'domain' ? 'domains' : 'modules'}`,
        params: { size, level: plan.level, notAssessed: plan.notAssessed, allocation: plan.allocation },
      },
    }),
  }
}

export function startExam(options: ExamOptions): StartResult {
  const seed = newSeed()
  const plan = buildExam(content().questions, getDerived().history, options, createRng(seed), now())
  if (!plan.itemIds.length) return { ok: false, reason: 'No questions match these filters.' }
  return {
    ok: true,
    session: startSession({
      mode: 'exam',
      title: `Exam · ${plan.itemIds.length} questions`,
      itemIds: plan.itemIds,
      seed,
      durationSeconds: plan.durationSeconds,
      config: {
        feedback: 'delayed',
        shuffleOptions: true,
        hintsAllowed: false,
        summary: `${plan.itemIds.length} questions in ${Math.round(plan.durationSeconds / 60)} minutes`,
        params: { ...options, durationSeconds: plan.durationSeconds },
      },
    }),
  }
}

export function startWeakness(count: number, module?: ModuleId): StartResult {
  const seed = newSeed()
  const derived = getDerived()
  const questions = module ? content().questions.filter((q) => q.module === module) : content().questions
  const ranked = module ? derived.weaknesses.filter((w) => content().questionById.get(w.itemId)?.module === module) : derived.weaknesses
  const picked = buildWeaknessSession(questions, ranked, count, createRng(seed))
  if (!picked.length) return { ok: false, reason: 'Nothing needs attention right now. Items answered in the last 18 hours are left out on purpose.' }
  return {
    ok: true,
    session: startSession({
      mode: 'weakness',
      title: `Weakness trainer · ${picked.length} questions`,
      itemIds: picked.map((p) => p.itemId),
      seed,
      config: {
        feedback: 'immediate',
        shuffleOptions: true,
        hintsAllowed: true,
        summary: `${picked.length} questions chosen from your history`,
        params: { reasons: Object.fromEntries(picked.map((p) => [p.itemId, p.reason])) },
      },
    }),
  }
}

/**
 * One question answered from a lesson segment. The attempt carries the lesson context, so a
 * guided attempt is recorded as assisted. Hints are offered only in guided practice, and recall
 * steps are asked recall-first.
 */
export function startLessonPractice(input: {
  lessonId: string
  lessonTitle: string
  segmentId: string
  stage: 'diagnostic' | 'guided' | 'recall' | 'application' | 'transfer'
  itemIds: string[]
}): StartResult {
  const known = input.itemIds.filter((id) => content().questionById.has(id))
  if (!known.length) return { ok: false, reason: 'This lesson step refers to a question that no longer exists.' }
  return {
    ok: true,
    session: startSession({
      mode: 'practice',
      title: `Lesson · ${input.lessonTitle}`,
      itemIds: known,
      config: {
        feedback: 'immediate',
        shuffleOptions: true,
        hintsAllowed: input.stage === 'guided',
        summary: `Lesson step (${input.stage})`,
        params: { lessonId: input.lessonId, segmentId: input.segmentId, stage: input.stage, recallFirst: input.stage === 'recall' },
      },
    }),
  }
}

/**
 * Test Out on one or more registry concepts: a short independent check with immediate
 * feedback and no hints. Recall items are asked recall-first.
 */
export function startTestOut(conceptIds: string[]): StartResult {
  const index = content()
  const concepts = conceptIds.map((id) => index.knowledgeById.get(id)).filter((c): c is NonNullable<typeof c> => Boolean(c))
  if (!concepts.length) return { ok: false, reason: 'These concepts no longer exist.' }
  const seed = newSeed()
  const plan = buildTestOut(concepts, index.questionById, useApp.getState().attempts, now(), createRng(seed), evidenceOptions(index))
  if (!plan.itemIds.length) {
    return { ok: false, reason: 'Every question on this concept was answered in the last 18 hours. Answers that soon after feedback are not independent; try again tomorrow.' }
  }
  const names = concepts.map((c) => c.title)
  return {
    ok: true,
    session: startSession({
      mode: 'test-out',
      title: `Test Out · ${names.length > 2 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : names.join(', ')}`,
      itemIds: plan.itemIds,
      seed,
      config: {
        feedback: 'immediate',
        shuffleOptions: true,
        hintsAllowed: false,
        summary: `${plan.itemIds.length} questions on ${concepts.length} concept${concepts.length === 1 ? '' : 's'}`,
        params: { testOut: concepts.map((c) => c.id), recallItems: plan.recallItems, slots: plan.slots, tooFewItems: plan.tooFewItems },
      },
    }),
  }
}
