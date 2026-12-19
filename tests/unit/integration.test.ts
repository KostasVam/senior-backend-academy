import { describe, expect, it } from 'vitest'
import type { KnowledgePath } from '@/domain/content/explorer'
import { validateExplorer } from '@/content-tools/explorer'
import { validateVisualizers } from '@/content-tools/visualizers'
import { pathReviews, pathProgress, pathVisualizers } from '@/domain/concepts/paths'
import { applicationsFor, labConnections, lessonsFor, pathsUsing, visualizersOf } from '@/domain/concepts/integration'
import type { ReviewState } from '@/domain/srs'
import { testContent } from '../helpers'

const review = { status: 'draft' as const, on: '2026-12-08' }

describe('labs connected to the concept registry', () => {
  it('derives lessons, applications and paths for every visualizer from the registry', async () => {
    const content = await testContent()
    const byId = new Map(content.knowledge.map((c) => [c.id, c]))
    expect(content.visualizers.length).toBeGreaterThan(0)
    for (const v of content.visualizers) {
      // Every concept a visualizer illustrates lists it back.
      for (const o of v.objectives) expect(visualizersOf(o.concept, content.visualizers)).toContain(v)
      for (const l of lessonsFor(v, content.lessons))
        expect(l.objectives.some((o) => v.objectives.some((x) => x.concept === o.concept))).toBe(true)
      for (const a of applicationsFor(v, byId)) expect(['design', 'incident', 'exercise']).toContain(a.kind)
    }
  })

  it('prefers a visualizer’s own applications, and falls back to non-question assessments of its concepts', async () => {
    const content = await testContent()
    const byId = new Map(content.knowledge.map((c) => [c.id, c]))
    const v = content.visualizers[0]!
    const own = { ...v, apply: [{ kind: 'incident' as const, id: 'incident-x', why: 'Look at the same thing.' }] }
    expect(applicationsFor(own, byId)).toEqual([{ kind: 'incident', id: 'incident-x', why: 'Look at the same thing.' }])
    const fallback = applicationsFor({ ...v, apply: [] }, byId)
    expect(fallback.every((a) => a.why === undefined)).toBe(true)
    expect(new Set(fallback.map((a) => `${a.kind}:${a.id}`)).size).toBe(fallback.length)
  })

  it('connects an incident to the concepts that assess it, their prerequisites and the paths through it', async () => {
    const content = await testContent()
    const concept = content.knowledge.find((c) => c.assessments.some((a) => a.kind === 'incident'))!
    const incident = concept.assessments.find((a) => a.kind === 'incident')!.id
    const path: KnowledgePath = {
      id: 'p',
      title: 'P',
      goal: 'G',
      audience: 'A',
      review,
      steps: [{ kind: 'incident', ref: incident, why: 'w' }],
    }
    const c = labConnections('incident', incident, { ...content, paths: [path] })
    expect(c.concepts).toContain(concept)
    expect(c.paths).toEqual([path])
    const own = new Set(c.concepts.map((x) => x.id))
    expect(c.prerequisites.every((p) => !own.has(p.id))).toBe(true)
  })

  it('rejects applications that do not exist', async () => {
    const content = await testContent()
    const v = content.visualizers[0]!
    const out: string[] = []
    validateVisualizers(
      { ...content, visualizers: [{ ...v, apply: [{ kind: 'design', id: 'design-nope', why: 'w' }] }] as never[] },
      (f) => out.push(f.message),
    )
    expect(out).toContain('unknown design "design-nope" in apply')
  })
})

describe('visualizer steps on knowledge paths', () => {
  it('are study, never evidence, and must name a visualizer that exists', async () => {
    const content = await testContent()
    const v = content.visualizers[0]!
    const path: KnowledgePath = {
      id: 'p',
      title: 'P',
      goal: 'G',
      audience: 'A',
      review,
      steps: [
        { kind: 'visualizer', ref: v.id, why: 'w' },
        { kind: 'question', ref: 'q', why: 'w' },
      ],
    }
    expect(pathProgress(path, { conceptEvidence: new Map(), history: new Map(), concepts: new Map(), computedAt: 0 }).statuses).toEqual(['reading', 'none'])
    expect(pathVisualizers(path)).toEqual([v.id])
    expect(pathsUsing(v.id, [path])).toEqual([path])
    const out: string[] = []
    validateExplorer(
      {
        ...content,
        paths: [
          {
            ...path,
            steps: [
              ...path.steps,
              { kind: 'concept', ref: 'mvcc', why: 'w' },
              { kind: 'concept', ref: 'tcp-connection', why: 'w' },
              { kind: 'visualizer', ref: 'no-such-visualizer', why: 'w' },
            ],
          },
        ],
      } as never,
      (f) => out.push(f.message),
    )
    expect(out, out.join('; ')).toContain('unknown visualizer "no-such-visualizer"')
  })

  it('reports delayed retrieval from the replayed schedule only', () => {
    const path: KnowledgePath = {
      id: 'p',
      title: 'P',
      goal: 'G',
      audience: 'A',
      review,
      steps: [
        { kind: 'concept', ref: 'mvcc', why: 'w' },
        { kind: 'question', ref: 'q1', why: 'w' },
        { kind: 'question', ref: 'q2', why: 'w' },
        { kind: 'question', ref: 'q3', why: 'w' },
      ],
    }
    const r = (itemId: string, dueAt: number) => ({ itemId, dueAt }) as ReviewState
    const reviews = new Map([
      ['q1', r('q1', 100)],
      ['q2', r('q2', 500)],
      ['mvcc', r('mvcc', 0)],
    ])
    expect(pathReviews(path, reviews, 200)).toEqual({ scheduled: 2, dueNow: 1, nextDueAt: 500 })
    expect(pathReviews(path, new Map(), 200)).toEqual({ scheduled: 0, dueNow: 0, nextDueAt: undefined })
  })
})
