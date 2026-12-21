/**
 * Part 9B (P9B.9): coach context schema version 2. A superset of version 1: readers accept both,
 * the v2 fields are required in version 2 and forbidden in version 1, and a version 1 copy of a
 * version 2 context is exactly the version 1 context of the same data.
 */
import { describe, expect, it } from 'vitest'
import { buildCoachContext } from '@/domain/coach/context'
import {
  COACH_SCHEMA_VERSION,
  CONCEPT_LIMITATIONS,
  CoachContextSchema,
  toVersion1,
  versionIssues,
  VersionedCoachContextSchema,
  type CoachContext,
} from '@/domain/coach/schema'
import { DATA_VERSION, type Snapshot } from '@/domain/persistence/adapter'
import { DEFAULT_PLAN_SETTINGS, DEFAULT_SETTINGS, type Attempt } from '@/domain/types'
import { sampleCoachContext } from '../fixtures/coachContext'
import { DAY, makeAttempt, T0, testContent } from '../helpers'

const content = await testContent()
const NOW = T0 + 40 * DAY

function snapshot(attempts: Attempt[], plan = true): Snapshot {
  return {
    dataVersion: DATA_VERSION,
    attempts,
    sessions: [],
    itemState: [],
    designs: [],
    stories: [],
    events: [],
    projects: [],
    settings: { ...DEFAULT_SETTINGS, ...(plan ? { plan: { ...DEFAULT_PLAN_SETTINGS, targetRole: 'staff' as const } } : {}) },
  }
}

function history(): Attempt[] {
  const items = content.questions.filter((q) => q.interaction !== 'open').slice(0, 80)
  return items.flatMap((q, i) => [
    makeAttempt({ id: `a${i}`, itemId: q.id, answeredAt: T0 + i * 3_600_000, itemRev: q.rev }),
    makeAttempt({ id: `b${i}`, itemId: q.id, answeredAt: T0 + 30 * DAY + i * 3_600_000, itemRev: q.rev, ...(i % 5 === 0 ? { grading: { kind: 'auto' as const, raw: 0, correct: false } } : {}) }),
  ])
}

const build = (attempts: Attempt[], detail: 'compact' | 'detailed' = 'detailed', plan = true): CoachContext =>
  buildCoachContext({ snapshot: snapshot(attempts, plan), content, now: NOW, appVersion: '0.0.0', options: { detail } })

describe('coach context version 2', () => {
  it('is written as version 2, with every v2 field, and validates', () => {
    const ctx = build(history())
    expect(ctx.schemaVersion).toBe(COACH_SCHEMA_VERSION)
    expect(COACH_SCHEMA_VERSION).toBe(2)
    expect(VersionedCoachContextSchema.safeParse(ctx).success).toBe(true)
    expect(ctx.evidence.concepts.length).toBeGreaterThan(0)
    for (const c of ctx.evidence.concepts) {
      expect(c.coverage!.essentialShown).toBeLessThanOrEqual(c.coverage!.essentialTotal)
      expect(c.automaticCorrect).toBeGreaterThanOrEqual(0)
      for (const l of c.limitations!) expect(CONCEPT_LIMITATIONS).toContain(l)
      expect(typeof c.reviewClock!.familiarOnly).toBe('boolean')
    }
    expect(ctx.preferences).toMatchObject({ planMode: 'mixed', roleEmphasis: expect.stringMatching(/System design/) })
  })

  it('carries the schedule of the day when reviews are due, and says nothing of it otherwise', () => {
    const due = build(history())
    expect(due.recommendations.today.schedule).toMatchObject({ mode: 'mixed', reviewShare: 0.7 })
    const none = build([])
    expect(none.recommendations.today.schedule).toBeUndefined()
    const noPlan = build(history(), 'detailed', false)
    expect(noPlan.preferences.planMode).toBeUndefined()
    expect(noPlan.recommendations.today.schedule).toBeUndefined()
  })

  // Part 9B review: the contract named an exercise target that was never written. A Code Lab
  // exercise is named by its link, in both versions.
  it('names a Code Lab exercise by its link; there is no exercise target kind', () => {
    const ctx = build(history())
    const all = [
      ...ctx.recommendations.today.activities,
      ...ctx.recommendations.today.optional,
      ...ctx.recommendations.nextActions,
      ...(ctx.recommendations.startingPoints ?? []),
    ]
    for (const a of all) if (a.link?.ref.kind === 'exercise') expect(a.target).toBeUndefined()
    const withTarget = structuredClone(ctx)
    withTarget.recommendations.nextActions = [
      {
        rule: 'objectives-open',
        conceptId: 'c',
        conceptTitle: 'C',
        title: 't',
        reason: 'r',
        minutes: 5,
        target: { kind: 'exercise', ids: ['x'] },
      } as never,
    ]
    expect(VersionedCoachContextSchema.safeParse(withTarget).success).toBe(false)
    withTarget.recommendations.nextActions[0]!.target = { kind: 'lesson', ids: ['x'] }
    expect(VersionedCoachContextSchema.safeParse(withTarget).success).toBe(true)
  })

  it('a stored version 1 context stays readable, without the v2 fields', () => {
    const v1 = sampleCoachContext({ generatedAt: T0 })
    expect(v1.schemaVersion).toBe(1)
    const parsed = VersionedCoachContextSchema.safeParse(v1)
    expect(parsed.success).toBe(true)
    expect(parsed.data!.evidence.concepts.every((c) => c.limitations === undefined)).toBe(true)
  })

  it('forbids v2 fields in version 1 and requires them in version 2', () => {
    const v2 = build(history())
    const mixed = { ...v2, schemaVersion: 1 as const }
    expect(VersionedCoachContextSchema.safeParse(mixed).success).toBe(false)
    expect(versionIssues(mixed).some((m) => /a version 2 field/.test(m))).toBe(true)
    const bare = { ...toVersion1(v2), schemaVersion: 2 as const }
    expect(VersionedCoachContextSchema.safeParse(bare).success).toBe(false)
    expect(versionIssues(bare).some((m) => /required in version 2/.test(m))).toBe(true)
    // The plain schema still parses both: the refinement is what keeps versions apart.
    expect(CoachContextSchema.safeParse(mixed).success).toBe(true)
  })

  it('refuses malformed and unknown versions and unknown fields', () => {
    const v2 = build(history(), 'compact')
    expect(VersionedCoachContextSchema.safeParse({ ...v2, schemaVersion: 3 }).success).toBe(false)
    expect(VersionedCoachContextSchema.safeParse({ ...v2, extra: true }).success).toBe(false)
    const c = v2.evidence.concepts[0]!
    const badLimit = { ...v2, evidence: { ...v2.evidence, concepts: [{ ...c, limitations: ['made-up'] }] } }
    expect(VersionedCoachContextSchema.safeParse(badLimit).success).toBe(false)
    const negative = { ...v2, evidence: { ...v2.evidence, concepts: [{ ...c, automaticCorrect: -1 }] } }
    expect(VersionedCoachContextSchema.safeParse(negative).success).toBe(false)
  })

  it('toVersion1 removes the v2 fields and nothing else', () => {
    for (const detail of ['compact', 'detailed'] as const) {
      const v2 = build(history(), detail)
      const v1 = toVersion1(v2)
      expect(VersionedCoachContextSchema.safeParse(v1).success).toBe(true)
      expect(v1.schemaVersion).toBe(1)
      // Everything version 1 has is the same: remove the v2 fields from the v2 context by hand.
      const expected = JSON.parse(JSON.stringify(v2)) as CoachContext & Record<string, unknown>
      expected.schemaVersion = 1
      delete expected.preferences.planMode
      delete expected.preferences.roleEmphasis
      delete expected.recommendations.today.schedule
      for (const c of expected.evidence.concepts) {
        delete c.coverage
        delete c.automaticCorrect
        delete c.limitations
        delete c.reviewClock
      }
      expect(JSON.parse(JSON.stringify(v1))).toEqual(expected)
      // And it does not mutate the version 2 context.
      expect(v2.schemaVersion).toBe(2)
      expect(v2.evidence.concepts.every((c) => c.limitations !== undefined)).toBe(true)
    }
  })

  it('stays within the size budgets with the v2 fields', () => {
    const attempts = history()
    const compact = new TextEncoder().encode(JSON.stringify(build(attempts, 'compact'))).length
    const detailed = new TextEncoder().encode(JSON.stringify(build(attempts, 'detailed'))).length
    expect(compact).toBeLessThanOrEqual(16_000)
    expect(detailed).toBeLessThanOrEqual(64_000)
  })
})
