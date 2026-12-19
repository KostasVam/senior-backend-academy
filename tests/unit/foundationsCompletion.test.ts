import { describe, expect, it } from 'vitest'
import { buildTestOut } from '@/domain/concepts/testOut'
import { FOUNDATION_DOMAINS } from '@/domain/content/knowledge'
import { substanceByConcept, topicStatus } from '@/domain/content/substance'
import { createRng } from '@/domain/rng'
import { testContent } from '../helpers'

/**
 * Part 4.1 acceptance: the foundations curriculum is usable across every domain. These checks
 * read the content as it is, so they fail if later content changes break a domain's path.
 */
describe('foundations curriculum completion', () => {
  it('gives every domain a diagnostic path: at least two concepts Test Out can check', async () => {
    const content = await testContent()
    const substance = substanceByConcept(content.knowledge, content.lessons, new Set(content.questionById.keys()))
    for (const d of FOUNDATION_DOMAINS) {
      const testable = content.knowledge.filter((c) => c.domain === d.id && substance.get(c.id)?.testOut)
      expect(testable.length, d.id).toBeGreaterThanOrEqual(2)
      // A first domain Test Out draws distinct questions, one session for the whole domain.
      const plan = buildTestOut(testable, content.questionById, [], Date.UTC(2026, 11, 7), createRng(d.id), {})
      expect(plan.itemIds.length, d.id).toBeGreaterThanOrEqual(4)
      expect(new Set(plan.itemIds).size).toBe(plan.itemIds.length)
      expect(plan.recallItems.length, d.id).toBeGreaterThan(0)
    }
  })

  it('assesses and teaches every essential objective', async () => {
    const content = await testContent()
    const substance = substanceByConcept(content.knowledge, content.lessons)
    const missing: string[] = []
    for (const c of content.knowledge) {
      const assessed = new Set(c.assessments.map((a) => a.objective))
      for (const o of c.objectives)
        if (o.relevance === 'essential' && !assessed.has(o.id)) missing.push(`${c.id}/${o.id}: no assessment`)
      if (c.objectives.some((o) => o.relevance === 'essential') && !substance.get(c.id)?.instruction)
        missing.push(`${c.id}: nothing teaches it`)
    }
    expect(missing).toEqual([])
  })

  it('leaves no checklist topic silently uncovered: each is mapped or deferred with a reason', async () => {
    const content = await testContent()
    const substance = substanceByConcept(content.knowledge, content.lessons)
    const open = content.foundations
      .filter((t) => topicStatus(t, substance) === 'open')
      .map((t) => `${t.domain}/${t.id}`)
    expect(open).toEqual([])
  })
})
