import { loadContent, type ContentIndex } from '@/content/repository'
import type { Difficulty, ModuleId } from '@/domain/content/schema'
import type { Attempt, Confidence, Grading } from '@/domain/types'

export const HOUR = 3_600_000
export const DAY = 24 * HOUR
/** A fixed reference time (2026-03-02 10:00 UTC) so date-dependent tests are stable. */
export const T0 = Date.UTC(2026, 2, 2, 10, 0, 0)

let contentPromise: Promise<ContentIndex> | undefined
/** The real content bank, loaded once per test file. */
export function testContent(): Promise<ContentIndex> {
  contentPromise ??= loadContent()
  return contentPromise
}

let counter = 0
export function makeAttempt(overrides: Partial<Attempt> & { itemId: string }): Attempt {
  counter += 1
  const answeredAt = overrides.answeredAt ?? T0
  const grading: Grading = overrides.grading ?? { kind: 'auto', raw: 1, correct: true }
  return {
    id: `a-${counter}`,
    itemKind: 'question',
    itemRev: 1,
    module: 'concurrency' as ModuleId,
    subtopic: 'memory-model',
    difficulty: 'intermediate' as Difficulty,
    sessionId: 's-1',
    mode: 'practice',
    startedAt: answeredAt - 60_000,
    feedbackAt: answeredAt,
    activeMs: 60_000,
    response: null,
    confidence: 'knew' as Confidence,
    hintsUsed: 0,
    revealed: false,
    ...overrides,
    answeredAt,
    grading,
  }
}
