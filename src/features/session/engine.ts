/**
 * Session mechanics shared by topic practice, the diagnostic, exams and the
 * weakness trainer: creating a session, turning a draft answer into an
 * immutable attempt, and submitting.
 */
import { getDerived, recordAttempts, saveSession, useApp } from '@/app/store'
import type { ContentIndex } from '@/content/repository'
import { assess, isAnswered } from '@/domain/assess'
import { newId, now } from '@/domain/clock'
import type { Question } from '@/domain/content/schema'
import { initialResponse } from '@/domain/presentation'
import { newSeed } from '@/domain/rng'
import { attemptScore } from '@/domain/scoring'
import type { Attempt, AttemptContext, Confidence, DraftAnswer, SessionConfig, SessionRecord, StudyMode } from '@/domain/types'
import type { Outcome } from '@/ui/question/Feedback'

export function startSession(input: {
  mode: StudyMode
  title: string
  itemIds: string[]
  config: SessionConfig
  seed?: string
  durationSeconds?: number
  state?: Record<string, unknown>
}): SessionRecord {
  const t = now()
  const session: SessionRecord = {
    id: newId(),
    mode: input.mode,
    status: 'active',
    seed: input.seed ?? newSeed(),
    title: input.title,
    config: input.config,
    itemIds: input.itemIds,
    cursor: 0,
    answers: {},
    startedAt: t,
    updatedAt: t,
    ...(input.durationSeconds ? { deadlineAt: t + input.durationSeconds * 1000 } : {}),
    ...(input.state ? { state: input.state } : {}),
  }
  return saveSession(session)
}

export function draftOf(session: SessionRecord, question: Question): DraftAnswer {
  return session.answers[question.id] ?? { hintsUsed: 0, activeMs: 0 }
}

export function responseOf(session: SessionRecord, question: Question) {
  const draft = session.answers[question.id]
  return draft?.response && draft.response.interaction === question.interaction ? draft.response : initialResponse(question, session.seed)
}

export function patchDraft(session: SessionRecord, question: Question, patch: Partial<DraftAnswer>): SessionRecord {
  const previous = draftOf(session, question)
  const next: DraftAnswer = { ...previous, startedAt: previous.startedAt ?? now(), ...patch }
  return saveSession({ ...session, answers: { ...session.answers, [question.id]: next } })
}

/** An ordering question counts as answered only once the learner has touched it. */
/**
 * Whether the learner has given an answer. An ordering question starts in a
 * shuffled order, so it counts as answered once it has been moved or once a
 * confidence has been chosen for the order as shown.
 */
export function draftAnswered(question: Question, draft: DraftAnswer | undefined): boolean {
  if (!draft) return false
  if (question.interaction === 'ordering') return Boolean(draft.response) || (draft.confidence !== undefined && draft.confidence !== 'did-not-know')
  return Boolean(draft.response) && isAnswered(question, draft.response)
}

/** The lesson stage a session was started for, if any. Lesson practice sessions carry it in their parameters. */
export function lessonContextOf(session: SessionRecord): AttemptContext | undefined {
  const { lessonId, segmentId, stage } = session.config.params as { lessonId?: unknown; segmentId?: unknown; stage?: unknown }
  if (typeof lessonId !== 'string' || typeof segmentId !== 'string') return undefined
  if (stage !== 'diagnostic' && stage !== 'guided' && stage !== 'recall' && stage !== 'application' && stage !== 'transfer') return undefined
  return { lessonId, segmentId, stage }
}

/** Whether a choice question in this session is asked recall-first. */
export function isRecallFirst(session: SessionRecord, question: Question): boolean {
  if (question.interaction === 'open') return false
  const { recallFirst, recallItems } = session.config.params as { recallFirst?: unknown; recallItems?: unknown }
  return recallFirst === true || (Array.isArray(recallItems) && recallItems.includes(question.id))
}

function toAttempt(session: SessionRecord, question: Question, draft: DraftAnswer, feedbackAt: number, options: { revealed?: boolean; confidence?: Confidence } = {}): Attempt {
  const response = draft.response && draft.response.interaction === question.interaction ? draft.response : initialResponse(question, session.seed)
  const revealed = Boolean(options.revealed)
  const result = revealed ? { raw: 0, correct: false, kind: question.interaction === 'open' ? ('self' as const) : ('auto' as const) } : assess(question, response)
  const answeredAt = draft.answeredAt ?? feedbackAt
  return {
    id: draft.attemptId ?? newId(),
    itemId: question.id,
    itemKind: 'question',
    itemRev: question.rev,
    module: question.module,
    subtopic: question.subtopic,
    difficulty: question.difficulty,
    sessionId: session.id,
    mode: session.mode,
    startedAt: draft.startedAt ?? answeredAt,
    answeredAt,
    feedbackAt,
    activeMs: Math.round(draft.activeMs),
    response,
    grading: { kind: result.kind, raw: result.raw, correct: result.correct },
    confidence: options.confidence ?? draft.confidence ?? (revealed ? 'did-not-know' : 'uncertain'),
    hintsUsed: draft.hintsUsed,
    revealed,
    ...(lessonContextOf(session) ? { context: lessonContextOf(session)! } : {}),
    ...(draft.recall ? { recall: draft.recall } : {}),
  }
}

/** Records the learner's comparison of their recall with the explanation, after feedback. */
export function rateRecall(attempt: Attempt, rating: 0 | 0.5 | 1): void {
  if (!attempt.recall) return
  recordAttempts([{ ...attempt, recall: { ...attempt.recall, selfRating: rating } }])
}

/** Immediate feedback: grades one answer, records the attempt and marks the draft as graded. */
export function gradeNow(session: SessionRecord, question: Question, options: { revealed?: boolean } = {}): { session: SessionRecord; attempt: Attempt } {
  const t = now()
  const draft = { ...draftOf(session, question), answeredAt: draftOf(session, question).answeredAt ?? t }
  // For open questions the learner saw the reference before assessing themselves.
  const feedbackAt = question.interaction === 'open' && draft.referenceShownAt ? draft.referenceShownAt : t
  const attempt = toAttempt(session, question, draft, feedbackAt, options)
  recordAttempts([attempt])
  const next = saveSession({
    ...session,
    answers: { ...session.answers, [question.id]: { ...draft, attemptId: attempt.id, confidence: attempt.confidence, ...(options.revealed ? { revealed: true } : {}) } },
  })
  return { session: next, attempt }
}

/** Delayed feedback: grades every answered item at once. Unanswered items produce no attempt. */
export function submitAll(session: SessionRecord, content: ContentIndex): SessionRecord {
  const t = now()
  const attempts: Attempt[] = []
  const answers = { ...session.answers }
  for (const id of session.itemIds) {
    const question = content.questionById.get(id)
    const draft = answers[id]
    if (!question || !draft || draft.attemptId) continue
    const gaveUp = draft.confidence === 'did-not-know' && !draftAnswered(question, draft)
    if (!draftAnswered(question, draft) && !gaveUp) continue
    const attempt = toAttempt(session, question, { ...draft, answeredAt: draft.answeredAt ?? t }, t, { revealed: gaveUp })
    attempts.push(attempt)
    answers[id] = { ...draft, attemptId: attempt.id, confidence: attempt.confidence }
  }
  recordAttempts(attempts)
  return saveSession({ ...session, answers, status: 'submitted', submittedAt: t })
}

export function finishSession(session: SessionRecord): SessionRecord {
  return session.status === 'active' ? saveSession({ ...session, status: 'submitted', submittedAt: now() }) : session
}

export function attemptsOfSession(sessionId: string): Attempt[] {
  return useApp.getState().attempts.filter((a) => a.sessionId === sessionId)
}

export function outcomeOf(attempt: Attempt): Outcome {
  return {
    kind: attempt.grading.kind,
    raw: attempt.grading.raw,
    correct: attempt.grading.correct,
    confidence: attempt.confidence,
    revealed: attempt.revealed,
    hintsUsed: attempt.hintsUsed,
    score: attemptScore(attempt),
  }
}

export function activeSessions(mode: StudyMode): SessionRecord[] {
  return Object.values(useApp.getState().sessions)
    .filter((s) => s.mode === mode && s.status === 'active')
    .sort((a, b) => b.updatedAt - a.updatedAt)
}

export { getDerived }
