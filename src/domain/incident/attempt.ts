/**
 * The attempt recorded when an incident run is submitted. It reads only the fields listed in
 * `IncidentAttemptInput`: the leadership rehearsal and the postmortem stay in the session state and
 * never reach the attempt, its grading, confidence or anything derived from attempts.
 */
import type { IncidentScenario } from '@/domain/content/schema'
import type { Attempt, Confidence, SessionRecord } from '@/domain/types'
import { notebookSummary, type NotebookHypothesis } from './notebook'
import { scoreIncident, type IncidentRun } from './score'

export interface IncidentAttemptInput {
  steps: string[]
  hypothesisId?: string | undefined
  mitigationIds: string[]
  fixIds: string[]
  hypothesisText: string
  notebook?: NotebookHypothesis[] | undefined
  recovered?: 'yes' | 'partly' | 'no' | 'unsure' | undefined
  rootCauseGone?: 'yes' | 'no' | 'unsure' | undefined
  startersShownAt?: number | undefined
  confidence?: Confidence | undefined
}

export function incidentRun(st: IncidentAttemptInput): IncidentRun {
  return { steps: st.steps, hypothesisId: st.hypothesisId, mitigationIds: st.mitigationIds, fixIds: st.fixIds }
}

export function buildIncidentAttempt(
  scenario: IncidentScenario,
  session: Pick<SessionRecord, 'id' | 'startedAt'>,
  st: IncidentAttemptInput,
  at: { attemptId: string; time: number; activeMs: number },
): Attempt {
  const score = scoreIncident(scenario, incidentRun(st))
  return {
    id: at.attemptId,
    itemId: scenario.id,
    itemKind: 'incident',
    itemRev: scenario.rev,
    module: scenario.module,
    subtopic: scenario.subtopic,
    difficulty: scenario.difficulty,
    sessionId: session.id,
    mode: 'incident',
    startedAt: session.startedAt,
    answeredAt: at.time,
    feedbackAt: at.time,
    activeMs: at.activeMs,
    response: {
      ...incidentRun(st),
      hypothesisText: st.hypothesisText,
      notebook: notebookSummary(st.notebook ?? []),
      recovered: st.recovered ?? null,
      rootCauseGone: st.rootCauseGone ?? null,
      startersShown: st.startersShownAt !== undefined,
    },
    grading: { kind: 'blended', raw: score.total / 100, correct: score.verdict === 'root' },
    // Chosen before the debrief (data version 5). A session that reached this point before it
    // was asked records `uncertain`, as before; nothing is inferred.
    confidence: st.confidence ?? 'uncertain',
    hintsUsed: 0,
    revealed: false,
  }
}
