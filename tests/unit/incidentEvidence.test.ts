/**
 * Part 9A (P9A.6): every incident scenario against the evidence policy. A correct diagnosis needs
 * the root cause and at least half the key evidence; nothing else in a run makes it correct.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import type { ContentIndex } from '@/content/repository'
import { evidenceOptions, correctFor, classifyEvidence } from '@/domain/evidence/classify'
import { buildIncidentAttempt } from '@/domain/incident/attempt'
import { incidentCapabilities } from '@/domain/incident/capabilities'
import { scoreIncident } from '@/domain/incident/score'
import { isCorrect } from '@/domain/scoring'
import { HOUR, T0, testContent } from '../helpers'

let content: ContentIndex
beforeAll(async () => {
  content = await testContent()
})

const runOf = (id: string, steps: string[], hypothesisId: string | undefined, best: boolean, starters = false) => {
  const s = content.incidentById.get(id)!
  const mitigationIds = best ? s.mitigations.filter((m) => m.effect === 'resolves').map((m) => m.id) : []
  const fixIds = best ? s.fixes.filter((f) => f.quality === 'root' || f.quality === 'defense').map((f) => f.id) : []
  return buildIncidentAttempt(
    s,
    { id: `s-${id}`, startedAt: T0 },
    { steps, hypothesisId, mitigationIds, fixIds, hypothesisText: '', ...(starters ? { startersShownAt: T0 + 1 } : {}) },
    { attemptId: `a-${id}-${steps.length}-${hypothesisId}`, time: T0 + HOUR, activeMs: 1 },
  )
}

describe('every incident scenario', () => {
  it('has a root cause, at least one wrong hypothesis and key steps, so the policy can be applied', () => {
    expect(content.incidents.length).toBeGreaterThan(0)
    for (const s of content.incidents) {
      expect(s.hypotheses.some((h) => h.verdict === 'root'), s.id).toBe(true)
      expect(s.hypotheses.some((h) => h.verdict === 'wrong'), s.id).toBe(true)
      expect(s.steps.some((x) => x.value === 'key'), s.id).toBe(true)
    }
  })

  it('counts the root cause with every key step as a correct diagnosis, and nothing with a wrong hypothesis', () => {
    const options = evidenceOptions(content)
    for (const s of content.incidents) {
      const keys = s.steps.filter((x) => x.value === 'key').map((x) => x.id)
      const root = s.hypotheses.find((h) => h.verdict === 'root')!.id
      const wrong = s.hypotheses.find((h) => h.verdict === 'wrong')!.id
      const good = runOf(s.id, keys, root, true)
      expect(correctFor(good, options), s.id).toBe(true)
      expect(isCorrect(good), s.id).toBe(true)
      const misdiagnosed = runOf(s.id, keys, wrong, true)
      expect(correctFor(misdiagnosed, options), s.id).toBe(false)
      expect(isCorrect(misdiagnosed), s.id).toBe(false)
      const guessed = runOf(s.id, [], root, false)
      expect(correctFor(guessed, options), s.id).toBe(false)
      // The capability breakdown agrees with the evidence rule.
      const score = scoreIncident(s, { steps: keys, hypothesisId: wrong, mitigationIds: [], fixIds: [] })
      expect(incidentCapabilities(score).diagnosisEvidence, s.id).toBe(false)
    }
  })

  it('treats a run with the common starting hypotheses shown as assisted', () => {
    const s = content.incidents[0]!
    const keys = s.steps.filter((x) => x.value === 'key').map((x) => x.id)
    const root = s.hypotheses.find((h) => h.verdict === 'root')!.id
    const [fact] = classifyEvidence([runOf(s.id, keys, root, true, true)], evidenceOptions(content))
    expect(fact).toMatchObject({ independent: false, assistance: ['starters'], correct: true })
  })
})

describe('the capability breakdown', () => {
  it('says "mitigated well, diagnosis needs work" for a good mitigation with a wrong cause', () => {
    const s = content.incidentById.get('incident-hikari-pool-exhaustion')!
    const score = scoreIncident(s, {
      steps: ['check-pool', 'check-db', 'trace'],
      hypothesisId: 'pool-too-small',
      mitigationIds: ['disable-feature'],
      fixIds: ['move-call-out'],
    })
    const c = incidentCapabilities(score)
    expect(c.outcomes).toMatchObject({ investigation: 'shown', diagnosis: 'not-shown', mitigation: 'shown' })
    expect(c.summary).toMatch(/Mitigated well, but the diagnosis needs work/)
  })
})
