/**
 * Part 9B (P9B.3): deterministic performance guards for CI. Wall-clock budgets are measured by the
 * benchmark (`npm run bench`), not here: CI machines vary. Instead these count how often the
 * history is read. The arrays are wrapped in a Proxy that counts element reads, so a change that
 * makes an "all concepts" view scan the whole history once per concept again (Part 9A's
 * O(concepts × attempts)) fails here, whatever the machine.
 */
import { describe, expect, it } from 'vitest'
import { learningEvaluation } from '@/domain/analytics/evaluation'
import { foundationsOverview } from '@/domain/concepts/foundations'
import { conceptActions, type ConceptContext } from '@/domain/concepts/next'
import { conceptState } from '@/domain/concepts/states'
import { planForDay } from '@/domain/plan/daily'
import { clearDerivedCache, derive, deriveShared } from '@/domain/replay'
import { DEFAULT_PLAN_SETTINGS } from '@/domain/types'
import { GOAL_BY_ID } from '@/content/goals'
import { syntheticHistory } from '../../../bench/synthetic/learners'
import * as frozenNext from './frozen/next'
import { testContent } from '../../helpers'

const NOW = Date.UTC(2026, 11, 1, 12)

/** A copy of `list` whose element reads are counted in `counter.reads`. */
function counted<T>(list: readonly T[], counter: { reads: number }): T[] {
  return new Proxy([...list], {
    get(target, key, receiver) {
      if (typeof key === 'string' && /^\d+$/.test(key)) counter.reads++
      return Reflect.get(target, key, receiver) as unknown
    },
  })
}

describe('operation counts (Part 9B guards)', async () => {
  const content = await testContent()
  const { attempts, events } = syntheticHistory(content, 'consistent', 3000, NOW, 21)
  const derived = derive(content, attempts, undefined, NOW)
  const C = content.knowledge.length

  function context() {
    const counters = { attempts: { reads: 0 }, events: { reads: 0 }, lessons: { reads: 0 } }
    const ctx: ConceptContext = {
      concepts: content.knowledgeById,
      evidence: derived.conceptEvidence,
      lessons: counted(content.lessons, counters.lessons),
      questionIds: new Set(content.questionById.keys()),
      attempts: counted(derived.attempts, counters.attempts),
      events: counted(events, counters.events),
      now: NOW,
    }
    return { ctx, counters }
  }

  it('the next actions of every concept read the history a bounded number of times, not once per concept', () => {
    const { ctx, counters } = context()
    for (const c of content.knowledge) conceptActions(c, ctx)
    const A = derived.attempts.length
    // Part 9A read every attempt for every concept: C × A reads.
    expect(counters.attempts.reads).toBeLessThanOrEqual(3 * A)
    expect(counters.attempts.reads).toBeLessThan((C * A) / 20)
    expect(counters.events.reads).toBeLessThanOrEqual(3 * events.length + C)
    expect(counters.lessons.reads).toBeLessThanOrEqual(3 * content.lessons.length + C)
    // The guard is real: the Part 9A implementation does not meet it.
    const old = context()
    for (const c of content.knowledge) frozenNext.conceptActions(c, old.ctx)
    expect(old.counters.attempts.reads).toBeGreaterThan(3 * A)
  })

  it('the state of every concept reads lessons and events a bounded number of times', () => {
    const { ctx, counters } = context()
    for (const c of content.knowledge) conceptState(c, derived.conceptEvidence.get(c.id), ctx)
    expect(counters.events.reads).toBeLessThanOrEqual(3 * events.length + C)
    expect(counters.lessons.reads).toBeLessThanOrEqual(3 * content.lessons.length + C)
  })

  it('the Foundations overview and the learning evaluation stay linear in the history', () => {
    const { ctx, counters } = context()
    foundationsOverview(content.knowledge, content.foundations, ctx)
    const A = derived.attempts.length
    expect(counters.attempts.reads).toBeLessThanOrEqual(3 * A)
    const evalAttempts = { reads: 0 }
    learningEvaluation({
      concepts: content.knowledge,
      lessons: content.lessons,
      attempts: counted(derived.attempts, evalAttempts),
      events,
      evidenceOptions: derived.evidenceOptions,
      now: NOW,
    })
    expect(evalAttempts.reads).toBeLessThanOrEqual(4 * A)
  })

  it('the daily plan derives the history before the day once, and reuses it the same day', () => {
    clearDerivedCache()
    const before = attempts.filter((a) => a.answeredAt < NOW)
    const first = deriveShared(content, before, undefined, NOW)
    // A new array with the same attempts (as after a re-render or a new answer today): the same result object.
    expect(deriveShared(content, [...before], undefined, NOW)).toBe(first)
    // A different history is derived again, and is not mistaken for the remembered one.
    const other = deriveShared(content, before.slice(1), undefined, NOW)
    expect(other).not.toBe(first)
    expect(other.attempts.length).toBe(first.attempts.length - 1)
    // Every other input is part of the key (Part 9B review): a later time, an interview date, other
    // content and one attempt swapped at the same length are each derived afresh.
    expect(deriveShared(content, before, undefined, NOW + 1)).not.toBe(first)
    expect(deriveShared(content, before, '2027-01-15', NOW)).not.toBe(first)
    expect(deriveShared({ ...content }, before, undefined, NOW)).not.toBe(first)
    const swapped = [...before]
    swapped[0] = { ...before[0]!, hintsUsed: before[0]!.hintsUsed + 1 }
    const derivedSwapped = deriveShared(content, swapped, undefined, NOW)
    expect(derivedSwapped).toEqual(derive(content, swapped, undefined, NOW))
    // planForDay goes through it: the same plan twice in a row.
    const plan = () =>
      planForDay({
        content,
        attempts,
        events,
        settings: { ...DEFAULT_PLAN_SETTINGS, goalId: 'java-backend' },
        goal: GOAL_BY_ID.get('java-backend'),
        interviewDate: undefined,
        dailyReviewCap: 30,
        dayStart: NOW,
      })
    expect(plan()).toEqual(plan())
  })
})
