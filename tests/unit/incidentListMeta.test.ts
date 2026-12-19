/**
 * What the incident list shows before any incident is loaded (P7B.6): the optional leadership
 * marker, derived at build time like `lab`, and what to prepare, derived from the links other
 * content makes to the incident. Both come from start-up data only.
 */
import { describe, expect, it } from 'vitest'
import generated from 'virtual:content-meta'
import { projectMeta } from '@/content/meta'
import { loadMeta } from '@/content/repository'
import { incidentPreparation } from '@/domain/concepts/integration'
import { testContent } from '../helpers'

describe('incident list metadata', () => {
  it('flags exactly the incidents that have a leadership rehearsal, without copying it', async () => {
    const content = await testContent()
    const withLeadership = content.incidents.filter((i) => i.leadership).map((i) => i.id)
    expect(withLeadership.length).toBeGreaterThanOrEqual(3)
    const meta = projectMeta(content)
    expect(meta.incidents.filter((i) => i.leadership).map((i) => i.id)).toEqual(withLeadership)
    for (const i of meta.incidents) {
      if (i.leadership) expect(i.leadership).toEqual({})
      else expect('leadership' in i).toBe(false)
    }
    expect(generated.incidents.filter((i) => i.leadership).map((i) => i.id)).toEqual(withLeadership)
  })

  it('keeps only metadata in the start-up index: an exact key set, with lab and leadership as empty markers', async () => {
    const content = await testContent()
    const full = new Map(content.incidents.map((i) => [i.id, i]))
    // keySteps (Part 9A): the step ids an incident diagnosis is judged against, for concept evidence.
    const required = ['budgetMinutes', 'difficulty', 'id', 'keySteps', 'module', 'rev', 'review', 'subtopic', 'tags', 'title']
    for (const i of generated.incidents) {
      const source = full.get(i.id)!
      const expected = [
        ...required,
        ...(source.lab ? ['lab'] : []),
        ...(source.leadership ? ['leadership'] : []),
      ].sort()
      expect(Object.keys(i).sort(), i.id).toEqual(expected)
      expect(Object.keys(i.review), i.id).toEqual(['status'])
      if (source.lab) expect(i.lab, i.id).toEqual({})
      if (source.leadership) expect(i.leadership, i.id).toEqual({})
    }
  })

  it('names lessons that link an incident and the prerequisites of the concepts that assess it', async () => {
    const meta = await loadMeta()
    for (const inc of meta.incidents) {
      const prep = incidentPreparation(inc.id, meta)
      for (const l of prep.lessons) expect(l.resources).toContainEqual({ kind: 'incident', id: inc.id })
      const assessing = new Set(
        meta.knowledge
          .filter((c) => c.assessments.some((a) => a.kind === 'incident' && a.id === inc.id))
          .map((c) => c.id),
      )
      for (const p of prep.prerequisites) expect(assessing.has(p.id)).toBe(false)
    }
    // Every Part 7B incident has something to prepare with.
    for (const id of [
      'incident-thread-pool-starvation',
      'incident-kafka-hot-partition',
      'incident-lease-expiry-stale-writer',
      'incident-migration-lock-queue',
      'incident-event-schema-semantic-break',
      'incident-stale-reads-after-failover',
    ]) {
      const prep = incidentPreparation(id, meta)
      expect(prep.lessons.length + prep.prerequisites.length, id).toBeGreaterThan(0)
    }
  })
})
