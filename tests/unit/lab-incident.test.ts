import { describe, expect, it } from 'vitest'
import type { ArchGraph } from '@/domain/content/schema'
import { INCIDENT_SCORE } from '@/domain/constants'
import { scoreIncident } from '@/domain/incident/score'
import { evaluateCheck, evaluateChecks, graphProblems, summarizeChecks } from '@/domain/lab/checks'
import { allRubricCriteria, gradeCapacity, scoreLab } from '@/domain/lab/score'
import type { DesignWorkspace } from '@/domain/types'
import { addEdge, addNode, moveNode, parseGraphJson, removeNodes, updateEdge, updateNode } from '@/features/lab/graphOps'
import { testContent } from '../helpers'

const graph: ArchGraph = {
  nodes: [
    { id: 'c', kind: 'client', label: 'Client', pos: [0, 0] },
    { id: 'g', kind: 'api-gateway', label: 'Gateway', pos: [1, 0] },
    { id: 's', kind: 'service', label: 'Service', instances: 3, pos: [2, 0] },
    { id: 'd', kind: 'sql-db', label: 'DB', pos: [3, 0] },
    { id: 'r', kind: 'sql-db', label: 'Replica', pos: [3, 1] },
  ],
  edges: [
    { id: 'e1', from: 'c', to: 'g', kind: 'sync' },
    { id: 'e2', from: 'g', to: 's', kind: 'sync' },
    { id: 'e3', from: 's', to: 'd', kind: 'sync' },
    { id: 'e4', from: 'd', to: 'r', kind: 'replication' },
  ],
}

describe('structural checks', () => {
  it('evaluates each rule type', () => {
    expect(evaluateCheck(graph, { t: 'count', sel: { kind: 'sql-db' }, min: 2 })).toBe(true)
    expect(evaluateCheck(graph, { t: 'edge', from: { kind: 'client' }, to: { kind: 'api-gateway' }, kinds: ['sync'] })).toBe(true)
    expect(evaluateCheck(graph, { t: 'edge', from: { kind: 'client' }, to: { kind: 'api-gateway' }, kinds: ['async-publish'] })).toBe(false)
    expect(evaluateCheck(graph, { t: 'no-edge', from: { kind: 'client' }, to: { kind: 'sql-db' } })).toBe(true)
    expect(evaluateCheck(graph, { t: 'path', from: { kind: 'client' }, to: { kind: 'sql-db' } })).toBe(true)
    expect(evaluateCheck(graph, { t: 'all-paths-through', from: { kind: 'client' }, to: { kind: 'sql-db' }, through: { kind: 'api-gateway' } })).toBe(true)
    expect(evaluateCheck(graph, { t: 'redundant', sel: { kind: 'service' } })).toBe(true)
    expect(evaluateCheck(graph, { t: 'no-orphans' })).toBe(true)
    expect(evaluateCheck(graph, { t: 'not', of: { t: 'count', sel: { kind: 'redis' }, min: 1 } })).toBe(true)
  })

  it('detects a bypass around a required hop', () => {
    const bypass = addEdge(graph, 'c', 's', 'sync')
    expect(evaluateCheck(bypass, { t: 'all-paths-through', from: { kind: 'client' }, to: { kind: 'sql-db' }, through: { kind: 'api-gateway' } })).toBe(false)
  })

  it('reports dangling edges and duplicate ids', () => {
    const broken: ArchGraph = { nodes: [...graph.nodes, graph.nodes[0]!], edges: [...graph.edges, { id: 'x', from: 'c', to: 'missing', kind: 'sync' }] }
    expect(graphProblems(broken).length).toBeGreaterThanOrEqual(2)
    expect(graphProblems(graph)).toEqual([])
  })

  it('leaves overridden checks out of the checklist', () => {
    const checks = [
      { id: 'a', title: 'A', severity: 'required', rationale: 'r', check: { t: 'count', sel: { kind: 'redis' }, min: 1 } },
      { id: 'b', title: 'B', severity: 'required', rationale: 'r', check: { t: 'no-orphans' } },
    ] as const
    const results = evaluateChecks(graph, checks as never)
    expect(summarizeChecks(results).fraction).toBe(0.5)
    expect(summarizeChecks(results, ['a']).fraction).toBe(1)
  })
})

describe('every design scenario', async () => {
  const content = await testContent()

  it('has at least 15 scenarios', () => expect(content.designs.length).toBeGreaterThanOrEqual(15))

  it.each(content.designs.map((d) => [d.id, d] as const))('%s: the primary reference passes its required checks and avoids its anti-patterns', (_id, d) => {
    const primary = d.variants[0]!
    const results = evaluateChecks(primary.graph, d.checks)
    const failing = results.filter((r) => !r.passed && r.check.severity !== 'recommended').map((r) => r.check.id)
    expect(failing).toEqual([])
    for (const v of d.variants) expect(graphProblems(v.graph)).toEqual([])
  })

  it.each(content.designs.map((d) => [d.id, d] as const))('%s: the worked capacity answers earn full credit and an empty diagram fails the checklist', (_id, d) => {
    const answers = Object.fromEntries(d.capacity.steps.map((s) => [s.id, s.expected]))
    expect(gradeCapacity(d, answers).every((r) => r.credit === 1)).toBe(true)
    expect(summarizeChecks(evaluateChecks({ nodes: [], edges: [] }, d.checks)).requiredPassed).toBeLessThan(d.checks.filter((c) => c.severity === 'required').length || 1)
  })

  it('scores a complete lab run near the top and an empty one at zero', () => {
    const d = content.designs[0]!
    const base: DesignWorkspace = {
      id: d.id,
      scenarioId: d.id,
      scenarioRev: d.rev,
      phase: 'revealed',
      sectionAnswers: {},
      capacityAnswers: {},
      capacityLocked: [],
      graph: { nodes: [], edges: [] },
      injections: {},
      overriddenChecks: [],
      selfAssessment: {},
      startedAt: 0,
      updatedAt: 0,
    }
    expect(scoreLab(d, base).score).toBe(0)
    const full: DesignWorkspace = {
      ...base,
      capacityAnswers: Object.fromEntries(d.capacity.steps.map((s) => [s.id, s.expected])),
      capacityLocked: d.capacity.steps.map((s) => s.id),
      graph: d.variants[0]!.graph,
      selfAssessment: Object.fromEntries(allRubricCriteria(d).map((c) => [c.key, true])),
    }
    const score = scoreLab(d, full)
    expect(score.automatic).toBeGreaterThan(0.9)
    // Self-assessment is capped, so even a perfect run stays below 1.
    expect(score.score).toBeLessThan(1)
    expect(score.score).toBeGreaterThan(0.85)
  })
})

describe('every incident', async () => {
  const content = await testContent()

  it('has at least 10 incidents', () => expect(content.incidents.length).toBeGreaterThanOrEqual(10))

  it.each(content.incidents.map((i) => [i.id, i] as const))('%s: the ideal run scores at least 90 and a careless one scores low', (_id, inc) => {
    const ideal = scoreIncident(inc, {
      steps: inc.debrief.idealPath,
      hypothesisId: inc.hypotheses.find((h) => h.verdict === 'root')!.id,
      mitigationIds: inc.mitigations.filter((m) => m.effect === 'resolves').map((m) => m.id),
      fixIds: inc.fixes.filter((f) => f.quality === 'root' || f.quality === 'defense').map((f) => f.id),
    })
    expect(ideal.verdict).toBe('root')
    expect(ideal.overBudget).toBe(false)
    expect(ideal.total).toBeGreaterThanOrEqual(90)
    expect(ideal.total).toBeLessThanOrEqual(100)

    const careless = scoreIncident(inc, {
      steps: inc.steps.filter((s) => s.value === 'misleading' || s.value === 'low').map((s) => s.id),
      hypothesisId: inc.hypotheses.find((h) => h.verdict === 'wrong')!.id,
      mitigationIds: inc.mitigations.filter((m) => m.effect === 'harmful').map((m) => m.id),
      fixIds: inc.fixes.filter((f) => f.quality === 'harmful' || f.quality === 'cosmetic').map((f) => f.id),
    })
    expect(careless.verdict).toBe('wrong')
    expect(careless.total).toBeLessThan(30)
    expect(careless.rootCause).toBe(0)
  })

  it('caps the fix score when no fix addresses the root cause', () => {
    const inc = content.incidents[0]!
    const defenceOnly = scoreIncident(inc, { steps: [], mitigationIds: [], fixIds: inc.fixes.filter((f) => f.quality === 'defense').map((f) => f.id) })
    expect(defenceOnly.fix).toBeLessThanOrEqual(INCIDENT_SCORE.fixWithoutRootCap)
  })
})

describe('graph editing operations', () => {
  it('adds, updates, connects, moves and removes', () => {
    let g: ArchGraph = { nodes: [], edges: [] }
    const a = addNode(g, 'service', 'API')
    g = a.graph
    const b = addNode(g, 'sql-db')
    g = b.graph
    expect(g.nodes.map((n) => n.id)).toEqual([a.id, b.id])
    g = addEdge(g, a.id, b.id, 'sync', 'reads')
    // No self-loops and no duplicate edges.
    expect(addEdge(g, a.id, a.id, 'sync')).toBe(g)
    expect(addEdge(g, a.id, b.id, 'sync').edges).toHaveLength(1)
    g = updateNode(g, a.id, { label: 'Orders API', instances: 2 })
    expect(g.nodes[0]).toMatchObject({ label: 'Orders API', instances: 2 })
    g = updateEdge(g, g.edges[0]!.id, { kind: 'async-publish' })
    expect(g.edges[0]!.kind).toBe('async-publish')
    const before = g.nodes[0]!.pos
    g = moveNode(g, a.id, 10, 5)
    expect(g.nodes[0]!.pos).toEqual([before[0] + 10, before[1] + 5])
    g = removeNodes(g, [b.id])
    expect(g.nodes).toHaveLength(1)
    expect(g.edges).toHaveLength(0)
  })

  it('round-trips through JSON and rejects malformed files', () => {
    expect(parseGraphJson(JSON.stringify(graph))).toEqual(graph)
    expect(() => parseGraphJson('{"nodes": 3}')).toThrow()
    expect(() => parseGraphJson('nope')).toThrow()
  })
})
