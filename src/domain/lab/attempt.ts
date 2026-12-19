/**
 * The attempt a System Design Studio save records (Part 9A, P9A.5).
 *
 * A design is saved as one attempt per workspace. Saving again after changing the design updates
 * that attempt's score and response, but keeps the time it was first answered and first given
 * feedback: those are facts about when the learner did the work, and the evidence model reads them
 * (the 18-hour repeat window, delayed retention evidence). Moving them forward on a re-save would
 * let the same design count as a later, delayed answer. The time of the latest save is kept in
 * `response.updatedAt`.
 */
import type { SystemDesignScenario } from '@/domain/content/schema'
import type { Attempt, DesignWorkspace } from '@/domain/types'
import type { LabScore } from './score'
import { recordedMode } from '@/domain/studio/stages'

export interface DesignSaveInput {
  scenario: SystemDesignScenario
  ws: DesignWorkspace
  score: LabScore
  /** The attempt saved earlier from this workspace, if any. */
  previous: Attempt | undefined
  id: string
  time: number
  judgment: { assessor: string; ticked: number; total: number }
  decisions: number
}

export function buildDesignAttempt(input: DesignSaveInput): Attempt {
  const { scenario, ws, score, previous, time } = input
  const answeredAt = previous?.answeredAt ?? time
  return {
    id: input.id,
    itemId: scenario.id,
    itemKind: 'design',
    itemRev: scenario.rev,
    module: 'system-design',
    subtopic: 'full-designs',
    difficulty: scenario.difficulty,
    sessionId: `lab:${scenario.id}`,
    mode: 'lab',
    startedAt: ws.startedAt,
    answeredAt,
    feedbackAt: previous?.feedbackAt ?? ws.revealedAt ?? time,
    // Wall-clock time is a poor proxy for a lab spread over days; cap it at twice the estimate.
    activeMs: Math.min(time - ws.startedAt, scenario.estimatedMinutes * 2 * 60_000),
    response: {
      capacityAnswers: ws.capacityAnswers,
      checklist: score.checklist,
      overriddenChecks: ws.overriddenChecks,
      rubricTicked: score.rubricTicked,
      rubricTotal: score.rubricTotal,
      studioMode: recordedMode(ws),
      // Recorded for the learner's history; not part of the score.
      judgment: input.judgment,
      decisions: input.decisions,
      ...(previous ? { updatedAt: time } : {}),
    },
    grading: { kind: 'blended', raw: score.score, correct: false },
    // Chosen before the reveal (data version 5). A workspace revealed before it was asked
    // keeps `uncertain`, as attempts always recorded; nothing is inferred.
    confidence: ws.confidence ?? 'uncertain',
    hintsUsed: 0,
    revealed: false,
  }
}
