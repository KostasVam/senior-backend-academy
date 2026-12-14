/**
 * Every system design scenario is part of the curriculum graph (Part 7A, GAP-DESIGN-LINKAGE).
 * Designs carry no concept field: the registry's concept `assessments` say which concepts a design
 * assesses, so each design must be assessed by at least two concepts. Project links to designs must
 * resolve, and the pairs a project and a design are written around must stay linked.
 */
import { describe, expect, it } from 'vitest'
import { testContent } from '../helpers'

/** Projects whose scale or domain a design deliberately extends. */
const PROJECT_DESIGN_LINKS: [project: string, design: string][] = [
  ['ferry-reservation', 'design-ticket-booking'],
  ['ferry-reservation', 'design-multi-region-ferry-platform'],
  ['rate-limiter', 'design-rate-limiter'],
  ['event-pipeline', 'design-idempotency-service'],
  ['event-pipeline', 'design-event-driven-ecommerce'],
]

describe('design linkage', () => {
  it('every design is assessed by at least two concepts', async () => {
    const c = await testContent()
    const thin = c.designs
      .map((d) => {
        const concepts = new Set(
          c.knowledge.filter((k) => k.assessments.some((a) => a.kind === 'design' && a.id === d.id)).map((k) => k.id),
        )
        return { id: d.id, n: concepts.size }
      })
      .filter((x) => x.n < 2)
    expect(thin).toEqual([])
  })

  it('every design a project links to exists', async () => {
    const c = await testContent()
    const refs = c.projects.flatMap((p) =>
      JSON.stringify(p)
        .match(/"kind":"design","id":"[a-z0-9-]+"/g)
        ?.map((m) => ({ project: p.id, design: m.slice(m.lastIndexOf(':') + 2, -1) })) ?? [],
    )
    expect(refs.length).toBeGreaterThan(0)
    expect(refs.filter((r) => !c.designById.has(r.design))).toEqual([])
  })

  it.each(PROJECT_DESIGN_LINKS)('project %s links to %s', async (project, design) => {
    const c = await testContent()
    const p = c.projects.find((x) => x.id === project)
    expect(p, project).toBeDefined()
    expect(c.designById.has(design)).toBe(true)
    expect(JSON.stringify(p)).toContain(`"kind":"design","id":"${design}"`)
  })
})
