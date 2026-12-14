/**
 * Part 7A enriches existing designs. Learner workspaces key their answers, ticks and notes by
 * content ids (section rubric criteria, capacity steps, checks, injections and their criteria,
 * studio statements, decisions and judgment), and `studio.challenges` refers to capacity givens by
 * position (`given-<n>`). The fixture records every such id as of v3.6.0, before Part 7A. Enrichment
 * may only add: every recorded id still exists, givens keep their order, answer keys and revisions
 * are unchanged (a changed `rev` would drop earlier attempts from mastery).
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { testContent } from '../helpers'
import { earlierSelfAssessment, GENERAL_JUDGMENT } from '@/domain/studio/decisions'
import type { DecisionRecord } from '@/domain/types'

interface Snapshot {
  rev: number
  sectionRubric: Record<string, string[]>
  givens: string[]
  capacitySteps: [string, number][]
  checks: string[]
  injections: Record<string, string[]>
  statements: string[]
  decisions: Record<string, string[]>
  judgment: string[]
}

const before = JSON.parse(
  readFileSync(resolve(process.cwd(), 'tests/fixtures/designs/pre-7a-ids.json'), 'utf8'),
) as Record<string, Snapshot>

/**
 * Designs whose revision was bumped on purpose because a review found an existing rubric
 * criterion wrong (plan decision 1, docs/PART7A_PLAN.md). Older attempts stop counting
 * toward mastery for these only; every id below must still resolve.
 */
const REVISED: Record<string, number> = {
  // Part 7A cross-design review: rubric `no-double` rewarded "no double charge" as an
  // absolute invariant, which the design's own reference rejects.
  'design-payment-processing': 2,
}

describe('enriching a design keeps every id a learner workspace may refer to', async () => {
  const content = await testContent()
  for (const [id, snap] of Object.entries(before)) {
    it(id, () => {
      const d = content.designById.get(id)
      expect(d, 'a design is never removed').toBeDefined()
      if (!d) return
      expect(d.rev).toBe(REVISED[id] ?? snap.rev)
      for (const [key, ids] of Object.entries(snap.sectionRubric)) {
        const now = d.sections[key as keyof typeof d.sections].rubric.map((c) => c.id)
        for (const c of ids) expect(now, `${key}:${c}`).toContain(c)
      }
      expect(d.capacity.givens.slice(0, snap.givens.length).map((g) => g.label)).toEqual(snap.givens)
      for (const [step, expected] of snap.capacitySteps)
        expect(d.capacity.steps.find((s) => s.id === step)?.expected, step).toBe(expected)
      for (const c of snap.checks) expect(d.checks.map((x) => x.id)).toContain(c)
      for (const [inj, crits] of Object.entries(snap.injections)) {
        const now = d.injections.find((i) => i.id === inj)
        expect(now, inj).toBeDefined()
        for (const c of crits)
          expect(
            now?.rubric.map((x) => x.id),
            `${inj}:${c}`,
          ).toContain(c)
      }
      const studio = d.studio
      for (const st of snap.statements) expect(studio?.statements.map((x) => x.id)).toContain(st)
      for (const [dec, crits] of Object.entries(snap.decisions)) {
        const now = studio?.decisions.find((x) => x.id === dec)
        expect(now, dec).toBeDefined()
        for (const c of crits) expect(now?.rubric.map((x) => x.id)).toContain(c)
      }
      for (const j of snap.judgment) expect(studio?.judgment.map((x) => x.id)).toContain(j)
    })
  }
})

describe('earlier self-assessment against the general criteria', async () => {
  const content = await testContent()
  const record = { id: 'r1', title: 'Lease store' } as DecisionRecord
  const ticks = {
    'judgment:consistency': true,
    'judgment:failures': false,
    'adr:r1:context': true,
    'adr:r2:cost': true,
  }

  it('is returned for an enriched scenario, only for what was ticked, and only for existing records', () => {
    const enriched = [...content.designs].find((d) => d.studio)!
    const e = earlierSelfAssessment(enriched, ticks, [record])
    expect(e?.judgment.map((c) => c.id)).toEqual(['consistency'])
    expect(e?.records).toHaveLength(1)
    expect(e?.records[0]!.criteria.map((c) => c.id)).toEqual(['context'])
  })

  it('is nothing for a scenario without its own criteria, or when nothing was ticked', () => {
    const basic = [...content.designs].find((d) => !d.studio)
    if (basic) expect(earlierSelfAssessment(basic, ticks, [record])).toBeUndefined()
    const enriched = [...content.designs].find((d) => d.studio)!
    expect(earlierSelfAssessment(enriched, {}, [record])).toBeUndefined()
  })

  it('scenario criteria never reuse a general id, so earlier ticks cannot be mistaken for new ones', () => {
    const general = new Set(GENERAL_JUDGMENT.map((c) => c.id))
    for (const d of content.designs)
      for (const c of d.studio?.judgment ?? []) expect(general.has(c.id), `${d.id}:${c.id}`).toBe(false)
  })
})
