import { getDerived, useApp } from '@/app/store'
import { now } from '@/domain/clock'
import { MOCK } from '@/domain/constants'
import type { ModuleId, Question } from '@/domain/content/schema'
import { createRng, newSeed } from '@/domain/rng'
import { buildMock, type MockBlock, type MockDuration } from '@/domain/sessions/mock'
import type { SessionRecord } from '@/domain/types'
import { startSession } from '../session/engine'

export interface MockState {
  blocks: MockBlock[]
  phase: 'interview' | 'review' | 'done'
  current: number
  /** How many follow-ups have been asked, per question id. */
  asked: Record<string, number>
  /** A second person asks the questions and marks the answers; this screen is theirs and shows the rubric from the start. */
  interviewer?: boolean
}

/** Stands in for the answer text when the candidate answered aloud. */
export const SPOKEN_ANSWER = 'Answered aloud; marked by the interviewer.'

export function mockStateOf(session: SessionRecord): MockState {
  return session.state as unknown as MockState
}

const CONFIG = { feedback: 'delayed', shuffleOptions: false, hintsAllowed: false } as const

export function startMock(minutes: MockDuration, modules: ModuleId[], interviewer = false): { ok: true; session: SessionRecord } | { ok: false; reason: string } {
  const content = useApp.getState().content
  if (!content) return { ok: false, reason: 'Content is still loading.' }
  const derived = getDerived()
  const seed = newSeed()
  const plan = buildMock(content.questions, derived.history, derived.mastery, minutes, createRng(seed), now(), { modules })
  if (!plan.blocks.length) return { ok: false, reason: 'No open questions match this selection.' }
  const state: MockState = { blocks: plan.blocks, phase: 'interview', current: 0, asked: {}, ...(interviewer ? { interviewer: true } : {}) }
  const session = startSession({
    mode: 'mock',
    title: interviewer ? `${minutes}-minute mock interview with an interviewer` : `${minutes}-minute mock interview`,
    itemIds: plan.blocks.map((b) => b.itemId),
    config: { ...CONFIG, summary: `${plan.blocks.length} questions with follow-ups`, params: { minutes, modules } },
    seed,
    durationSeconds: plan.durationSeconds,
    state: state as unknown as Record<string, unknown>,
  })
  return { ok: true, session }
}

/** A rehearsal built from a fixed list of open questions, such as an accelerated-track interview scenario. */
export function startScriptedMock(title: string, questions: readonly Question[]): { ok: true; session: SessionRecord } | { ok: false; reason: string } {
  const open = questions.filter((q) => q.interaction === 'open')
  if (!open.length) return { ok: false, reason: 'This scenario has no open questions.' }
  const blocks: MockBlock[] = open.map((q, i) => {
    const followUps = Math.min(MOCK.maxFollowUps, q.followUps.length)
    return { itemId: q.id, role: i === 0 ? 'warm-up' : q.module === 'leadership' ? 'behavioural' : 'deep-dive', budgetSeconds: q.estimatedSeconds + followUps * MOCK.secondsPerFollowUp, followUps }
  })
  const seconds = Math.ceil(blocks.reduce((s, b) => s + b.budgetSeconds, 0) / 60 / 5) * 5 * 60
  const state: MockState = { blocks, phase: 'interview', current: 0, asked: {} }
  const session = startSession({
    mode: 'mock',
    title,
    itemIds: blocks.map((b) => b.itemId),
    config: { ...CONFIG, summary: `Scenario rehearsal: ${blocks.length} questions`, params: { scripted: true } },
    durationSeconds: seconds,
    state: state as unknown as Record<string, unknown>,
  })
  return { ok: true, session }
}
