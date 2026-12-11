/**
 * Part 6 (P6.10): the engineering review workbench. The rubric explains and never scores, the
 * experiment formats cover what the specification lists, decision records keep superseded
 * entries, and the review request carries only what the learner selects.
 */
import { describe, expect, it } from 'vitest'
import lru from '@/content/projects/lru-cache'
import { REVIEW_DIMENSIONS } from '@/domain/content/project'
import {
  adrTemplate,
  compareMetrics,
  decisionsMarkdown,
  DEFENCE_PROMPTS,
  FAILURE_FIELDS,
  missingFields,
  PERFORMANCE_FIELDS,
  PORTFOLIO_ITEMS,
  projectReviewPrompt,
  RUBRIC,
  REVIEW_REQUEST_WARNING,
} from '@/domain/projects/review'
import { addFinding, addObservation, addProjectDecision, setInterviewNote, startProject, supersedeProjectDecision } from '@/domain/projects/workspace'
import { emptyDecisionDraft } from '@/domain/studio/decisions'

const T = Date.UTC(2026, 11, 11, 9)

describe('the rubric', () => {
  it('explains every review dimension, without levels or a score', () => {
    for (const d of REVIEW_DIMENSIONS) {
      const e = RUBRIC[d]
      expect(e.asks).toMatch(/\?$/)
      expect(e.shows.length).toBeGreaterThan(0)
      expect(e.gaps.length).toBeGreaterThan(0)
      expect(Object.keys(e).sort()).toEqual(['asks', 'gaps', 'label', 'shows'])
    }
  })
})

describe('experiment formats', () => {
  it('cover the fields the specification lists', () => {
    expect(PERFORMANCE_FIELDS.map((f) => f.id)).toEqual([
      'workload', 'dataset', 'hardware', 'os', 'toolchain', 'configuration', 'warmup', 'duration', 'throughput', 'latency', 'errors', 'resources', 'limitations',
    ])
    expect(FAILURE_FIELDS.map((f) => f.id)).toEqual(['initial', 'hypothesis', 'failure', 'bound', 'evidence', 'mitigation', 'recovery', 'invariants', 'unresolved', 'improvements'])
  })

  it('list the fields a record does not state yet', () => {
    const missing = missingFields({ kind: 'failure', details: { failure: 'x', bound: 'y', hypothesis: ' ' } }).map((f) => f.id)
    expect(missing).toContain('hypothesis')
    expect(missing).not.toContain('failure')
    expect(missing).toHaveLength(FAILURE_FIELDS.length - 2)
  })

  it('compare predicted and measured values as arithmetic only', () => {
    const [a, b] = compareMetrics([
      { name: 'Throughput', unit: 'ops/s', predicted: 50_000, measured: 41_000 },
      { name: 'Errors', unit: '%', predicted: 0, measured: 0.5 },
      { name: 'p99', unit: 'ms', predicted: 2 },
    ])
    expect(a).toMatchObject({ ratio: 0.82 })
    expect(a!.differencePercent).toBeCloseTo(-18)
    expect(b).toMatchObject({ ratio: undefined, differencePercent: undefined })
  })
})

describe('decision records as Markdown', () => {
  it('gives a template with every field of the Academy record', () => {
    const t = adrTemplate('LRU cache')
    for (const h of ['Context', 'Problem', 'Constraints', 'Decision', 'Alternatives considered', 'Reasoning', 'Consequences', 'Risks', 'Open questions', 'Revisit when'])
      expect(t).toContain(`## ${h}\n`)
    expect(t).toContain('superseded')
  })

  it('exports superseded decisions with the one that replaced them, and says the repository is authoritative', () => {
    let ws = startProject(lru, 'independent', T)
    ws = addProjectDecision(ws, { ...emptyDecisionDraft('Use a LinkedHashMap'), chosen: 'LinkedHashMap in access order' }, 'd1', T)
    ws = supersedeProjectDecision(ws, 'd1', { ...emptyDecisionDraft('Own list and map'), status: 'accepted', chosen: 'A HashMap and a doubly linked list' }, 'd2', T + 1)
    const md = decisionsMarkdown(lru.title, ws.decisions, new Date(T))
    expect(md).toContain('## 1. Use a LinkedHashMap')
    expect(md).toContain('Status: superseded (superseded by “Own list and map”)')
    expect(md).toContain('- Replaces: “Use a LinkedHashMap”')
    expect(md).toContain('authoritative')
  })
})

describe('the review request', () => {
  it('includes the specification and rubric, and only the notes the learner selected', () => {
    let ws = startProject(lru, 'independent', T)
    ws = setInterviewNote(ws, DEFENCE_PROMPTS[0]!.id, 'A bounded cache with O(1) operations.', T)
    ws = addFinding(ws, { kind: 'strength', dimension: 'testing', severity: 'note', status: 'resolved', text: 'Model-based random test.', resolution: '' }, 'f1', T)
    ws = addObservation(ws, { kind: 'failure', title: 'No lock', expected: '', observed: 'Lost updates', explanation: '', details: { failure: 'Removed the lock', bound: '10 runs' } }, 'o1', T)
    const none = projectReviewPrompt(lru, ws, { interview: false, decisions: false, observations: false, findings: false })
    expect(none).toContain(lru.requirements.functional[0]!.text)
    expect(none).toContain(RUBRIC.correctness.asks)
    expect(none).not.toContain('O(1) operations')
    expect(none).not.toContain('Model-based')
    expect(none).not.toContain('Lost updates')
    expect(none).toMatch(/do not award a score/i)
    const all = projectReviewPrompt(lru, ws, { interview: true, decisions: true, observations: true, findings: true })
    expect(all).toContain('A bounded cache with O(1) operations.')
    expect(all).toContain('[Demonstrated strength] (testing) Model-based random test.')
    expect(all).toContain('Failure introduced: Removed the lock')
    expect(all).toContain('self-reported, not independently measured')
  })

  it('comes with a warning against credentials and private code', () => {
    expect(REVIEW_REQUEST_WARNING).toMatch(/credentials/)
    expect(REVIEW_REQUEST_WARNING).toMatch(/employer code/)
    expect(REVIEW_REQUEST_WARNING).toMatch(/private repository/)
  })
})

describe('defence and portfolio', () => {
  it('ask every project the nine defence questions, with ids that cannot collide with a project prompt', () => {
    expect(DEFENCE_PROMPTS).toHaveLength(9)
    expect(lru.interview.some((q) => DEFENCE_PROMPTS.some((d) => d.id === q.id))).toBe(false)
  })

  it('lists the portfolio items the specification names', () => {
    expect(PORTFOLIO_ITEMS).toHaveLength(14)
    expect(new Set(PORTFOLIO_ITEMS.map((i) => i.id)).size).toBe(14)
  })
})
