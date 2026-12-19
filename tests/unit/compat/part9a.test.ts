/**
 * Part 9A (P9A.11): compatibility of the evidence model with stored progress. Every golden export
 * (data versions 1 to 6) is classified and derived without change to its facts; the derivation is
 * deterministic and does not depend on the order attempts are stored in; old design attempts
 * without a recorded Studio mode stay independent and say the assistance is unknown; and progress
 * mixing old and Part 9A attempts survives an export and import round trip. Synthetic data only.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import type { ContentIndex } from '@/content/repository'
import { conceptState } from '@/domain/concepts/states'
import { classifyEvidence, evidenceOptions } from '@/domain/evidence/classify'
import { buildDesignAttempt } from '@/domain/lab/attempt'
import { scoreLab } from '@/domain/lab/score'
import { DATA_VERSION } from '@/domain/persistence/adapter'
import { buildExport, parseImport } from '@/domain/persistence/exportImport'
import { derive } from '@/domain/replay'
import { createRng } from '@/domain/rng'
import type { Attempt, DesignWorkspace } from '@/domain/types'
import v1 from '../../fixtures/exports/v1.json'
import v2 from '../../fixtures/exports/v2.json'
import v3 from '../../fixtures/exports/v3.json'
import v4 from '../../fixtures/exports/v4.json'
import v5 from '../../fixtures/exports/v5.json'
import v6 from '../../fixtures/exports/v6.json'
import { DAY, HOUR, testContent } from '../../helpers'

const GOLDEN = { 1: v1, 2: v2, 3: v3, 4: v4, 5: v5, 6: v6 } as const

let content: ContentIndex
beforeAll(async () => {
  content = await testContent()
})

const snapshotOf = (file: unknown) => parseImport(JSON.stringify(file)).snapshot
const nowAfter = (attempts: readonly Attempt[]) => Math.max(...attempts.map((a) => a.answeredAt)) + 3 * DAY

describe('Part 9A keeps stored progress readable', () => {
  it('does not raise the data version', () => {
    expect(DATA_VERSION).toBe(6)
  })

  it.each(Object.entries(GOLDEN))('version %s: deriving leaves the stored attempts unchanged', (_v, file) => {
    const { attempts } = snapshotOf(file)
    const before = structuredClone(attempts)
    derive(content, attempts, undefined, nowAfter(attempts))
    classifyEvidence(attempts, evidenceOptions(content))
    expect(attempts).toEqual(before)
  })

  it.each(Object.entries(GOLDEN))('version %s: concept evidence and states do not depend on storage order', (_v, file) => {
    const { attempts, events } = snapshotOf(file)
    const now = nowAfter(attempts)
    const shuffled = createRng(`order-${_v}`).shuffle([...attempts])
    const a = derive(content, attempts, undefined, now)
    const b = derive(content, shuffled, undefined, now)
    expect(b.conceptEvidence).toEqual(a.conceptEvidence)
    for (const [id, e] of a.conceptEvidence) {
      const concept = content.knowledgeById.get(id)!
      const ctx = { events, lessons: content.lessons, now }
      expect(conceptState(concept, b.conceptEvidence.get(id), ctx)).toEqual(conceptState(concept, e, ctx))
    }
  })

  it.each(Object.entries(GOLDEN))('version %s: the same history gives the same derivation twice', (_v, file) => {
    const { attempts } = snapshotOf(file)
    const now = nowAfter(attempts)
    expect(derive(content, attempts, undefined, now)).toEqual(derive(content, attempts, undefined, now))
  })

  it('stored design attempts keep their recorded mode; one saved before modes were recorded is independent, assistance unknown', () => {
    // Each file on its own: v5 and v6 hold the same design attempt, which together would be a repeat.
    const designs = snapshotOf(v6).attempts.filter((a) => a.itemKind === 'design')
    expect(designs.length).toBeGreaterThan(0)
    for (const fact of classifyEvidence(designs, evidenceOptions(content))) {
      const mode = (fact.attempt.response as { studioMode?: string }).studioMode
      expect(fact).toMatchObject({ method: 'design', automatic: false, independent: mode !== 'guided', assistanceUnknown: mode === undefined })
    }
    const before = designs.map((a) => {
      const { studioMode: _drop, ...response } = a.response as { studioMode?: string }
      return { ...a, response } as Attempt
    })
    for (const fact of classifyEvidence(before, evidenceOptions(content)))
      expect(fact).toMatchObject({ method: 'design', automatic: false, independent: true, assistanceUnknown: true })
  })
})

describe('progress that mixes old and Part 9A attempts', () => {
  it('round-trips through export and import, keeping the new fields', () => {
    const snapshot = snapshotOf(v6)
    const scenario = content.designById.get('design-bank-transfer')!
    const start = nowAfter(snapshot.attempts)
    const ws: DesignWorkspace = {
      id: scenario.id,
      scenarioId: scenario.id,
      scenarioRev: scenario.rev,
      phase: 'revealed',
      sectionAnswers: {},
      capacityAnswers: {},
      capacityLocked: [],
      graph: { nodes: [], edges: [] } as unknown as DesignWorkspace['graph'],
      injections: {},
      overriddenChecks: [],
      selfAssessment: {},
      startedAt: start,
      updatedAt: start,
      revealedAt: start + HOUR,
      studio: { mode: 'guided' } as NonNullable<DesignWorkspace['studio']>,
    }
    const build = (time: number, previous?: Attempt) =>
      buildDesignAttempt({
        scenario,
        ws,
        score: scoreLab(scenario, ws),
        previous,
        id: 'p9a-design',
        time,
        judgment: { assessor: 'self', ticked: 0, total: 0 },
        decisions: 0,
      })
    const resaved = build(start + 2 * DAY, build(start + 2 * HOUR))
    const mixed = { ...snapshot, attempts: [...snapshot.attempts, resaved] }
    const again = parseImport(JSON.stringify(buildExport(mixed, 'test', new Date('2026-12-19T00:00:00Z')))).snapshot
    expect(again).toEqual(mixed)
    const fact = classifyEvidence(again.attempts, evidenceOptions(content)).find((f) => f.attempt.id === 'p9a-design')!
    expect(fact).toMatchObject({ assistance: ['guided'], independent: false })
    expect(fact.attempt.answeredAt).toBe(start + 2 * HOUR)
  })
})
