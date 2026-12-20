/**
 * Part 9B (P9B.5): differential tests. Every engine function Part 9B made faster is compared,
 * on the same inputs, with its Part 9A implementation (frozen in ./frozen): the results must be
 * exactly equal, states, reasons, actions, sequences and tallies included.
 *
 * Inputs: the real curriculum with the ten synthetic learner distributions, a synthetic
 * curriculum, and adversarial histories (out-of-order and simultaneous answers, stale
 * revisions, hints, reveals, guided answers, lessons studied, overrides, diagnostics, Test Out).
 */
import { describe, expect, it } from 'vitest'
import type { MetaIndex } from '@/content/repository'
import { derive } from '@/domain/replay'
import { conceptState } from '@/domain/concepts/states'
import { conceptActions, lessonsTeaching, type ConceptContext } from '@/domain/concepts/next'
import { foundationsOverview } from '@/domain/concepts/foundations'
import { learningEvaluation } from '@/domain/analytics/evaluation'
import type { Attempt, LearningEvent } from '@/domain/types'
import * as frozenStates from './frozen/states'
import * as frozenNext from './frozen/next'
import * as frozenFoundations from './frozen/foundations'
import * as frozenEvaluation from './frozen/evaluation'
import { DISTRIBUTIONS, syntheticHistory } from '../../../bench/synthetic/learners'
import { rng } from '../../../bench/synthetic/rng'
import { syntheticCurriculum } from '../../../bench/synthetic/curriculum'
import { metaIndexOf } from '../../../bench/suites/engine'
import { DAY, testContent } from '../../helpers'

const NOW = Date.UTC(2026, 11, 1, 12)

function compareAll(content: MetaIndex, attempts: readonly Attempt[], events: readonly LearningEvent[], now: number): number {
  const derived = derive(content, attempts, undefined, now)
  // Fresh arrays per side, so that neither side can reuse the other's remembered lookups.
  const ctxNew: ConceptContext = {
    concepts: content.knowledgeById,
    evidence: derived.conceptEvidence,
    lessons: [...content.lessons],
    questionIds: new Set(content.questionById.keys()),
    attempts: [...derived.attempts],
    events: [...events],
    now,
  }
  const ctxOld: ConceptContext = { ...ctxNew, lessons: [...content.lessons], attempts: [...derived.attempts], events: [...events] }
  let compared = 0
  for (const c of content.knowledge) {
    const e = derived.conceptEvidence.get(c.id)
    expect(conceptState(c, e, ctxNew), `state of ${c.id}`).toEqual(frozenStates.conceptState(c, e, ctxOld))
    expect(conceptActions(c, ctxNew), `actions of ${c.id}`).toEqual(frozenNext.conceptActions(c, ctxOld))
    expect(lessonsTeaching(c.id, ctxNew.lessons)).toEqual(frozenNext.lessonsTeaching(c.id, ctxOld.lessons))
    compared++
  }
  expect(foundationsOverview(content.knowledge, content.foundations, ctxNew)).toEqual(
    frozenFoundations.foundationsOverview(content.knowledge, content.foundations, ctxOld),
  )
  const evalInput = { concepts: content.knowledge, lessons: content.lessons, attempts: derived.attempts, events, evidenceOptions: derived.evidenceOptions, now }
  expect(learningEvaluation(evalInput)).toEqual(frozenEvaluation.learningEvaluation({ ...evalInput, attempts: [...derived.attempts] }))
  return compared
}

/** Lesson events and overrides around the history, so that study windows and quiet periods apply. */
function eventsFor(content: MetaIndex, attempts: readonly Attempt[], seed: number): LearningEvent[] {
  const r = rng(seed)
  const events: LearningEvent[] = []
  for (const a of attempts) {
    if (!r.chance(0.08) || !content.lessons.length) continue
    const lesson = r.pick(content.lessons)
    const concept = lesson.objectives[0]!.concept
    const type = r.pick(['lesson-started', 'segment-completed', 'example-viewed', 'lesson-completed', 'recommendation-overridden'] as const)
    events.push({
      id: `ev-${events.length}`,
      type,
      at: a.answeredAt - r.int(3) * 3_600_000,
      lessonId: lesson.id,
      conceptId: concept,
      ...(type === 'recommendation-overridden' ? { rule: r.pick(['no-evidence', 'objectives-open', 'retention-check', 'prerequisite-gap']), reason: 'bench' } : {}),
    })
  }
  return events
}

/** Out-of-order and simultaneous answers, stale revisions, hints, reveals, guided answers, diagnostics and Test Out. */
function adversarial(attempts: readonly Attempt[], seed: number): Attempt[] {
  const r = rng(seed)
  const out = attempts.map((a, i) => {
    const x: Attempt = { ...a }
    if (r.chance(0.05)) x.itemRev = a.itemRev + 1
    if (r.chance(0.05)) x.revealed = true
    if (r.chance(0.05)) x.hintsUsed = 2
    if (r.chance(0.05)) x.mode = 'diagnostic'
    if (r.chance(0.05)) x.mode = 'test-out'
    if (r.chance(0.05) && i > 0) {
      x.answeredAt = attempts[i - 1]!.answeredAt
      x.feedbackAt = x.answeredAt
    }
    return x
  })
  // Shuffle a tenth of the positions: storage order is not answer order.
  for (let k = 0; k < out.length / 10; k++) {
    const i = r.int(out.length)
    const j = r.int(out.length)
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

describe('Part 9B engine changes are exact', () => {
  it('matches Part 9A for every learner distribution on the real curriculum', async () => {
    const content = await testContent()
    let compared = 0
    for (const [k, d] of DISTRIBUTIONS.entries()) {
      const { attempts, events } = syntheticHistory(content, d, 1_500, NOW)
      const allEvents = [...events, ...eventsFor(content, attempts, k)]
      for (const now of [NOW, NOW + 9 * DAY, NOW + 40 * DAY]) compared += compareAll(content, attempts, allEvents, now)
    }
    expect(compared).toBeGreaterThan(5_000)
  }, 300_000)

  it('matches Part 9A on adversarial histories', async () => {
    const content = await testContent()
    for (const [k, d] of (['consistent', 'misconceptions', 'guided-heavy', 'retries'] as const).entries()) {
      const { attempts } = syntheticHistory(content, d, 2_000, NOW)
      const mixed = adversarial(attempts, 100 + k)
      compareAll(content, mixed, eventsFor(content, mixed, 200 + k), NOW)
    }
  }, 300_000)

  it('matches Part 9A with no history at all', async () => {
    const content = await testContent()
    compareAll(content, [], [], NOW)
  })

  it('matches Part 9A on a synthetic curriculum with generated concepts, lessons and prerequisites', async () => {
    const real = await testContent()
    const raw = syntheticCurriculum(real, { name: 'diff', concepts: 400, questions: 2_500, lessons: 300, exercises: 80, attempts: 0 })
    const content = metaIndexOf(raw)
    const { attempts, events } = syntheticHistory(content, 'consistent', 3_000, NOW)
    compareAll(content, attempts, [...events, ...eventsFor(content, attempts, 7)], NOW)
  }, 300_000)

  // Part 9B review: the cases the inputs above may never produce.
  it('matches Part 9A when the indexes are reused across times, as the app reuses them', async () => {
    const content = await testContent()
    const { attempts, events } = syntheticHistory(content, 'consistent', 1_500, NOW)
    const allEvents = [...events, ...eventsFor(content, attempts, 3)]
    const derived = derive(content, attempts, undefined, NOW)
    // The same arrays at every time: the new code's remembered lookups are hit, the old code reads afresh.
    const shared = { lessons: [...content.lessons], attempts: [...derived.attempts], events: [...allEvents] }
    for (const now of [NOW, NOW + 3_600_000, NOW + 9 * DAY, NOW + 40 * DAY]) {
      const ctxNew: ConceptContext = {
        concepts: content.knowledgeById,
        evidence: derived.conceptEvidence,
        questionIds: new Set(content.questionById.keys()),
        ...shared,
        now,
      }
      const ctxOld: ConceptContext = { ...ctxNew, lessons: [...content.lessons], attempts: [...derived.attempts], events: [...allEvents] }
      for (const c of content.knowledge) {
        const e = derived.conceptEvidence.get(c.id)
        expect(conceptState(c, e, ctxNew)).toEqual(frozenStates.conceptState(c, e, ctxOld))
        expect(conceptActions(c, ctxNew)).toEqual(frozenNext.conceptActions(c, ctxOld))
      }
    }
  }, 300_000)

  it('matches Part 9A on the learning order with ties in every key and a prerequisite cycle', async () => {
    const content = await testContent()
    const inTopics = new Set(content.foundations.flatMap((t) => JSON.stringify(t).match(/"[a-z0-9-]+"/g) ?? []).map((s) => s.slice(1, -1)))
    const ids = content.knowledge.filter((c) => inTopics.has(c.id)).map((c) => c.id)
    expect(ids.length).toBeGreaterThan(10)
    const [a, b, c] = ids
    const knowledge = content.knowledge.map((k, i) => {
      // Every second concept shares one title, so that only the position can break the tie.
      const title = i % 2 === 0 ? 'Same title' : k.title
      const prerequisites = k.id === a ? [b!] : k.id === b ? [c!] : k.id === c ? [a!] : k.prerequisites
      return { ...k, title, prerequisites }
    })
    const byId = new Map(knowledge.map((k) => [k.id, k]))
    const derived = derive(content, [], undefined, NOW)
    const ctx = (): ConceptContext => ({
      concepts: byId,
      evidence: derived.conceptEvidence,
      lessons: [...content.lessons],
      questionIds: new Set(content.questionById.keys()),
      attempts: [],
      events: [],
      now: NOW,
    })
    expect(foundationsOverview(knowledge, content.foundations, ctx())).toEqual(
      frozenFoundations.foundationsOverview(knowledge, content.foundations, ctx()),
    )
  })
})

