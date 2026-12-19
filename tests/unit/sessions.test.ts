import { describe, expect, it } from 'vitest'
import { CURRICULUM } from '@/content/curriculum'
import { DIAGNOSTIC } from '@/domain/constants'
import { derive } from '@/domain/replay'
import { createRng } from '@/domain/rng'
import { buildDiagnostic, diagnosticReport, isDiagnosticEligible } from '@/domain/sessions/diagnostic'
import { buildExam } from '@/domain/sessions/exam'
import { buildCards, buildDeck } from '@/domain/sessions/flashcards'
import { buildMock } from '@/domain/sessions/mock'
import { buildPractice } from '@/domain/sessions/practice'
import { recommend } from '@/domain/sessions/recommend'
import { buildWeaknessSession, rankWeaknesses } from '@/domain/sessions/weakness'
import { DAY, makeAttempt, T0, testContent } from '../helpers'

describe('diagnostic', async () => {
  const content = await testContent()
  const empty = derive(content, [], undefined, T0)

  it.each(DIAGNOSTIC.sizes)('builds exactly %i distinct auto-graded items', (size) => {
    const plan = buildDiagnostic(content.questions, empty.history, size, createRng('seed'), T0)
    expect(plan.itemIds).toHaveLength(size)
    expect(new Set(plan.itemIds).size).toBe(size)
    for (const id of plan.itemIds) expect(isDiagnosticEligible(content.questionById.get(id)!)).toBe(true)
  })

  it('reports at domain level for 20 items and module level for more', () => {
    expect(buildDiagnostic(content.questions, empty.history, 20, createRng('s'), T0).level).toBe('domain')
    expect(buildDiagnostic(content.questions, empty.history, 40, createRng('s'), T0).level).toBe('module')
  })

  it('covers every module with eligible questions at 60 items', () => {
    const plan = buildDiagnostic(content.questions, empty.history, 60, createRng('s'), T0)
    const modules = new Set(plan.itemIds.map((id) => content.questionById.get(id)!.module))
    const eligibleModules = CURRICULUM.filter((m) => content.questions.some((q) => q.module === m.id && isDiagnosticEligible(q)))
    expect(modules.size).toBe(eligibleModules.length)
    const ineligible = CURRICULUM.filter((m) => !eligibleModules.includes(m)).map((m) => m.id)
    expect(plan.notAssessed).toEqual(ineligible)
  })

  it('is deterministic for a seed', () => {
    const a = buildDiagnostic(content.questions, empty.history, 40, createRng('fixed'), T0)
    const b = buildDiagnostic(content.questions, empty.history, 40, createRng('fixed'), T0)
    expect(a.itemIds).toEqual(b.itemIds)
  })

  it('reports a correct guess as a gap, not as knowledge', () => {
    const plan = buildDiagnostic(content.questions, empty.history, 20, createRng('r'), T0)
    const [first, second] = plan.itemIds
    const attempts = [
      makeAttempt({ itemId: first!, confidence: 'guessed', mode: 'diagnostic' }),
      makeAttempt({ itemId: second!, confidence: 'knew', mode: 'diagnostic' }),
    ]
    const report = diagnosticReport(plan, content.questionById, attempts)
    expect(report.correct).toBe(2)
    expect(report.confidentCorrect).toBe(1)
    const gaps = report.groups.flatMap((g) => g.gaps)
    expect(gaps.find((g) => g.itemId === first)?.reason).toBe('guessed')
    expect(gaps.some((g) => g.itemId === second)).toBe(false)
    // P9A.13 review: the 18 questions not answered are no evidence either way, so they are not gaps.
    expect(gaps).toHaveLength(1)
    expect(report.groups.flatMap((g) => g.skipped)).toHaveLength(18)
    // Two answers are too few to conclude anything for any group, gap or not.
    expect(report.groups.filter((g) => g.conclusion === 'no-gap-seen')).toEqual([])
  })

  it('counts an unsure correct answer as correct but not as confident', () => {
    const plan = buildDiagnostic(content.questions, empty.history, 20, createRng('r'), T0)
    const report = diagnosticReport(plan, content.questionById, [makeAttempt({ itemId: plan.itemIds[0]!, confidence: 'uncertain', mode: 'diagnostic' })])
    expect(report.correct).toBe(1)
    expect(report.confidentCorrect).toBe(0)
  })
})

describe('exam and practice', async () => {
  const content = await testContent()
  const empty = derive(content, [], undefined, T0)

  it('honours module and difficulty filters and computes a duration', () => {
    const plan = buildExam(content.questions, empty.history, { count: 10, modules: ['kafka'], difficulties: ['advanced', 'expert'] }, createRng('e'), T0)
    expect(plan.itemIds.length).toBeGreaterThan(0)
    for (const id of plan.itemIds) {
      const q = content.questionById.get(id)!
      expect(q.module).toBe('kafka')
      expect(['advanced', 'expert']).toContain(q.difficulty)
      expect(q.interaction).not.toBe('open')
    }
    expect(plan.durationSeconds).toBeGreaterThan(0)
    expect(buildExam(content.questions, empty.history, { count: 10, minutes: 25 }, createRng('e'), T0).durationSeconds).toBe(25 * 60)
  })

  it('puts unattempted practice questions first', () => {
    const module = content.questions.filter((q) => q.module === 'databases')
    const seen = makeAttempt({ itemId: module[0]!.id, module: 'databases', subtopic: module[0]!.subtopic })
    const derived = derive(content, [seen], undefined, T0 + DAY)
    const ids = buildPractice(content.questions, derived.history, { module: 'databases', count: module.length, includeOpen: true }, createRng('p'))
    expect(ids).toHaveLength(module.length)
    expect(ids[ids.length - 1]).toBe(module[0]!.id)
  })
})

describe('weakness trainer', async () => {
  const content = await testContent()

  it('ranks confident mistakes first and skips items seen in the last 18 hours', () => {
    const qs = content.questions.filter((q) => q.interaction !== 'open').slice(0, 3)
    const attempts = [
      makeAttempt({ itemId: qs[0]!.id, module: qs[0]!.module, subtopic: qs[0]!.subtopic, confidence: 'knew', grading: { kind: 'auto', raw: 0, correct: false }, answeredAt: T0 }),
      makeAttempt({ itemId: qs[1]!.id, module: qs[1]!.module, subtopic: qs[1]!.subtopic, confidence: 'guessed', answeredAt: T0 }),
      makeAttempt({ itemId: qs[2]!.id, module: qs[2]!.module, subtopic: qs[2]!.subtopic, confidence: 'knew', grading: { kind: 'auto', raw: 0, correct: false }, answeredAt: T0 + 3 * DAY - 3_600_000 }),
    ]
    const now = T0 + 3 * DAY
    const d = derive(content, attempts, undefined, now)
    const ranked = rankWeaknesses(content.questions, d.history, d.reviews, d.mastery, now)
    expect(ranked[0]!.itemId).toBe(qs[0]!.id)
    expect(ranked[0]!.reason).toBe('misconception')
    expect(ranked.some((w) => w.itemId === qs[2]!.id)).toBe(false)
    // A correct guess comes back after two days, so by now it is also due.
    expect(['guessed', 'due']).toContain(ranked.find((w) => w.itemId === qs[1]!.id)?.reason)
  })

  it('caps a session at three items per subtopic', () => {
    const d = derive(content, [], undefined, T0)
    const ranked = rankWeaknesses(content.questions, d.history, d.reviews, d.mastery, T0)
    const ids = buildWeaknessSession(content.questions, ranked, 25, createRng('w')).map((c) => c.itemId)
    const perSubtopic = new Map<string, number>()
    for (const id of ids) {
      const q = content.questionById.get(id)!
      const k = `${q.module}/${q.subtopic}`
      perSubtopic.set(k, (perSubtopic.get(k) ?? 0) + 1)
    }
    expect(Math.max(...perSubtopic.values())).toBeLessThanOrEqual(3)
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe('mock interview', async () => {
  const content = await testContent()
  const d = derive(content, [], undefined, T0)

  it.each([30, 45, 60] as const)('plans a %i-minute interview of open questions within the time budget', (minutes) => {
    const plan = buildMock(content.questions, d.history, d.mastery, minutes, createRng('m'), T0)
    expect(plan.blocks.length).toBeGreaterThanOrEqual(3)
    for (const b of plan.blocks) expect(content.questionById.get(b.itemId)?.interaction).toBe('open')
    const planned = plan.blocks.reduce((s, b) => s + b.budgetSeconds, 0)
    expect(planned).toBeLessThanOrEqual(minutes * 60)
    expect(plan.blocks[0]!.role).toBe('warm-up')
    expect(plan.blocks.at(-1)!.role).toBe('behavioural')
    if (minutes >= 45) expect(plan.blocks.some((b) => b.role === 'design')).toBe(true)
  })
})

describe('flashcards', async () => {
  const content = await testContent()

  it('derives misconception cards from every question and respects the new-card limit', () => {
    const d = derive(content, [], undefined, T0)
    const cards = buildCards(content, d.history)
    expect(cards.filter((c) => c.source === 'concept').length).toBe(content.concepts.length)
    expect(cards.filter((c) => c.source === 'misconception').length).toBe(content.questions.reduce((s, q) => s + q.misconceptions.length, 0))
    const deck = buildDeck(cards, d.reviews, new Set(), d.history, { newLimit: 15, limit: 30 }, createRng('f'), T0)
    expect(deck.cards.length).toBeLessThanOrEqual(15)
    expect(deck.fresh).toBe(deck.cards.length)
  })

  it('adds a card for a question last answered incorrectly', () => {
    const q = content.questions.find((x) => x.interaction === 'single')!
    const wrong = makeAttempt({ itemId: q.id, module: q.module, subtopic: q.subtopic, grading: { kind: 'auto', raw: 0, correct: false } })
    const d = derive(content, [wrong], undefined, T0 + DAY)
    expect(buildCards(content, d.history).some((c) => c.source === 'failed-question' && c.questionId === q.id)).toBe(true)
  })
})

describe('recommendation ladder', async () => {
  const content = await testContent()

  it('starts with a diagnostic, then moves on once one exists', () => {
    const d0 = derive(content, [], undefined, T0)
    expect(recommend({ attempts: [], reviews: d0.reviews, weaknesses: d0.weaknesses, mastery: d0.mastery, track: content.tracks[0], now: T0 }).to).toBe('/diagnostic')
    const q = content.questions[0]!
    const attempts = [makeAttempt({ itemId: q.id, module: q.module, subtopic: q.subtopic, mode: 'diagnostic' })]
    const d1 = derive(content, attempts, undefined, T0 + DAY)
    expect(recommend({ attempts: d1.attempts, reviews: d1.reviews, weaknesses: d1.weaknesses, mastery: d1.mastery, track: content.tracks[0], now: T0 + DAY }).to).not.toBe('/diagnostic')
  })
})
