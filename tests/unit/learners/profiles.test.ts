/**
 * Part 9A (P9A.12): fourteen synthetic learners. Each test builds a history on real curriculum
 * items, states the educational interpretation it expects, and checks what the Academy derives:
 * the concept state and its reason, what the concept page suggests next, the daily plan where it
 * matters, and what the Coach context says. docs/LEARNING_EVIDENCE_MODEL.md, "Synthetic learners",
 * describes each profile.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { GOAL_BY_ID } from '@/content/goals'
import type { ContentIndex } from '@/content/repository'
import { buildTestOut } from '@/domain/concepts/testOut'
import { conceptState, isShown } from '@/domain/concepts/states'
import type { ConceptEvidence } from '@/domain/concepts/evidence'
import type { Concept } from '@/domain/content/knowledge'
import { summarizeChecks, type CheckResult } from '@/domain/lab/checks'
import { buildIncidentAttempt } from '@/domain/incident/attempt'
import { incidentCapabilities } from '@/domain/incident/capabilities'
import { scoreIncident } from '@/domain/incident/score'
import { parseImport, buildExport } from '@/domain/persistence/exportImport'
import { planForDay } from '@/domain/plan/daily'
import { createRng } from '@/domain/rng'
import { studyDayStart } from '@/domain/srs'
import { mergeSnapshots3 } from '@/domain/sync/merge'
import { DEFAULT_PLAN_SETTINGS, type Attempt } from '@/domain/types'
import { testContent } from '../../helpers'
import { answer, answers, DAY, demonstrationSet, HOUR, itemsOf, snapshotOf, START, view } from './builder'

let content: ContentIndex
beforeAll(async () => {
  content = await testContent()
})

const conceptStateOf = (concept: Concept, e: ConceptEvidence | undefined, now: number) =>
  conceptState(concept, e, { events: [], lessons: content.lessons, now })

const planFor = (attempts: Attempt[], goalId: string, now: number) =>
  planForDay({
    content,
    attempts,
    events: [],
    settings: { ...DEFAULT_PLAN_SETTINGS, minutes: 60, goalId },
    goal: GOAL_BY_ID.get(goalId),
    interviewDate: undefined,
    dailyReviewCap: 30,
    dayStart: studyDayStart(now),
  })

describe('synthetic learners', () => {
  it('1. the beginner: no evidence is not weakness', () => {
    const v = view(content, 'db-connection-pool', [], START)
    expect(v.state.state).toBe('not-assessed')
    expect(v.shown).toBe('none')
    expect(v.rules).toContain('no-evidence')
    expect(v.coach.evidence.insufficientEvidence).toBe(true)
    expect(v.coachEntry).toBeUndefined()
    // Untested items are practice candidates, never reported as weakness.
    expect(v.derived.weaknesses.length).toBeGreaterThan(0)
    expect(v.derived.weaknesses.every((w) => w.reason === 'untested')).toBe(true)
    expect(v.coach.evidence.weaknesses.items).toEqual({ misconception: 0, failed: 0, guessed: 0, uncertain: 0 })
    expect(planFor([], 'production-engineering', START).activities.map((a) => a.kind)).not.toContain('repair')
  })

  it('2. the experienced engineer: one Test Out demonstrates what they already know', () => {
    const c = content.knowledgeById.get('db-connection-pool')!
    const plan = buildTestOut([c], content.questionById, [], START, createRng('experienced'), {})
    expect(plan.tooFewItems).toEqual([])
    const attempts = answers(content, plan.itemIds, START)
    const v = view(content, c.id, attempts, START + plan.itemIds.length * HOUR)
    expect(v.state.state).toBe('demonstrated')
    expect(v.shown).toBe('shown')
    expect(v.coachEntry).toMatchObject({ state: 'demonstrated' })
  })

  it('3. the memorizer: the same question right every day is not a demonstrated concept, nor transfer', () => {
    const item = itemsOf(content, 'db-connection-pool', { automatic: true })[0]!
    const attempts = [0, 1, 2, 3, 4, 5].map((d) => answer(content, item, START + d * DAY))
    const v = view(content, 'db-connection-pool', attempts, START + 6 * DAY)
    expect(v.state.state).toBe('learning')
    expect(v.state.enoughEvidence).toBe(false)
    expect(isShown(v.state.state)).toBe(false)
    expect(v.state.retention).toEqual([])
    expect(['demonstrated', 'needs-review']).not.toContain(v.state.dimensions.transfer?.state)

    // Once demonstrated, a delayed answer on a familiar question is shown but is not retention.
    const set = demonstrationSet(content, 'db-connection-pool')
    const shown = answers(content, set, START)
    const later = answer(content, set[0]!, START + 10 * DAY)
    const after = view(content, 'db-connection-pool', [...shown, later], START + 10 * DAY + HOUR)
    expect(after.state.state).toBe('demonstrated')
    expect(after.state.retention.map((r) => r.kind)).toEqual(['same-item'])
  })

  it('4. the hint-dependent learner: practice credit, no claim of independent understanding', () => {
    const set = demonstrationSet(content, 'db-connection-pool')
    const attempts = answers(content, set, START, { hints: 1 })
    const v = view(content, 'db-connection-pool', attempts, START + DAY)
    expect(v.state.state).toBe('learning')
    expect(v.state.reason).toMatch(/Only assisted answers so far/)
    expect(v.coachEntry?.counts).toMatchObject({ independent: 0 })
    expect(v.coachEntry!.counts.assisted).toBe(set.length)
    // Mastery and the review schedule still count the answers, with the hint factor applied.
    const q = content.questionById.get(set[0]!)!
    expect(v.derived.mastery.items.get(set[0]!)?.quality ?? 0).toBeGreaterThan(0)
    expect(v.derived.mastery.subtopics.get(`${q.module}/${q.subtopic}`)?.itemsAttempted ?? 0).toBeGreaterThan(0)
  })

  it('5. the overconfident learner: confident mistakes get targeted repair', () => {
    const [a, b] = itemsOf(content, 'db-connection-pool', { automatic: true })
    const attempts = [answer(content, a!, START, { correct: false }), answer(content, b!, START + DAY, { correct: false }), answer(content, a!, START + 2 * DAY, { correct: false })]
    const now = START + 3 * DAY
    const v = view(content, 'db-connection-pool', attempts, now)
    expect(v.state.state).toBe('needs-practice')
    expect(v.rules[0]).toBe('misconception')
    expect(v.coachEntry!.counts.confidentWrong).toBe(3)
    expect(v.derived.weaknesses.some((w) => w.reason === 'misconception')).toBe(true)
    expect(planFor(attempts, 'production-engineering', now).activities.map((x) => x.kind)).toContain('repair')
  })

  it('6. the underconfident learner: right but unsure is demonstrated, and calibration says so', () => {
    const set = demonstrationSet(content, 'db-connection-pool')
    const attempts = answers(content, set, START, { confidence: 'uncertain' })
    const v = view(content, 'db-connection-pool', attempts, START + DAY)
    expect(v.state.state).toBe('demonstrated')
    expect(v.derived.summary.calibration.find((r) => r.confidence === 'uncertain')).toMatchObject({
      attempts: set.length,
      correct: set.length,
      accuracy: 1,
    })
  })

  it('7. the generous self-grader: perfect self-assessments do not outweigh failed automatic answers', () => {
    const auto = itemsOf(content, 'idempotency', { automatic: true })
    const self = itemsOf(content, 'idempotency', { automatic: false })
    expect(self.length).toBeGreaterThan(1)
    const attempts = [
      ...answers(content, auto, START, { correct: false, confidence: 'uncertain' }),
      ...answers(content, self, START + DAY),
    ]
    const v = view(content, 'idempotency', attempts, START + 2 * DAY)
    expect(isShown(v.state.state)).toBe(false)
    expect(v.coachEntry!.counts.selfAssessed).toBe(self.length)
    expect(v.state.coverage.essentialShown).toBeLessThan(v.state.coverage.essentialAssessable)
  })

  it('8. the weak architect with a correct diagram: structure passes, judgement is not shown', () => {
    const check = (id: string) => ({ check: { id, severity: 'required', label: id }, passed: true }) as unknown as CheckResult
    const checklist = summarizeChecks([check('a'), check('b'), check('c')], [])
    // Every structural check passes; the rubric (reasoning) is ticked at 20%.
    const raw = 0.4 * 1 + 0.6 * 0.85 * 0.2
    const design = answer(content, itemsOf(content, 'rate-limiting', { automatic: true })[0]!, START, {
      extra: {
        itemId: 'design-rate-limiter',
        itemKind: 'design',
        mode: 'lab',
        grading: { kind: 'blended', raw, correct: false },
        response: { checklist, overriddenChecks: [], studioMode: 'interview' },
      },
    })
    const v = view(content, 'rate-limiting', [design], START + HOUR)
    expect(v.state.state).not.toBe('demonstrated')
    const e = v.derived.conceptEvidence.get('rate-limiting')!
    expect(e.timeline[0]).toMatchObject({ method: 'design', automatic: false, correct: false })
    expect(e.objectivesDemonstrated).not.toContain('rl-shared-state')
  })

  it('9. the effective mitigator: mitigation shown, diagnosis not, and no diagnosis evidence', () => {
    const scenario = content.incidents.find((i) => i.id === 'incident-hikari-pool-exhaustion')!
    const run = { steps: ['check-pool', 'check-db', 'trace'], hypothesisId: 'pool-too-small', mitigationIds: ['disable-feature'], fixIds: [] }
    const capabilities = incidentCapabilities(scoreIncident(scenario, run))
    expect(capabilities.outcomes.mitigation).toBe('shown')
    expect(capabilities.outcomes.diagnosis).toBe('not-shown')
    const attempt = buildIncidentAttempt(scenario, { id: 'mit', startedAt: START - HOUR }, { ...run, hypothesisText: '' }, { attemptId: 'mit-1', time: START, activeMs: 600_000 })
    const v = view(content, 'db-connection-pool', [attempt], START + HOUR)
    const e = v.derived.conceptEvidence.get('db-connection-pool')!
    expect(e.timeline[0]).toMatchObject({ method: 'incident', correct: false, objective: 'dbpool-exhaustion' })
    expect(e.objectivesDemonstrated).toEqual([])
  })

  it('10. the learner who forgets: review after three weeks, practice after delayed errors', () => {
    const set = demonstrationSet(content, 'db-connection-pool')
    const shown = answers(content, set, START)
    const quiet = view(content, 'db-connection-pool', shown, START + 22 * DAY)
    expect(quiet.state.state).toBe('needs-review')
    expect(quiet.rules).toContain('retention-check')
    expect(quiet.shown).toBe('shown')
    const errors = answers(content, set, START + 30 * DAY, { correct: false })
    const after = view(content, 'db-connection-pool', [...shown, ...errors], START + 31 * DAY)
    expect(after.state.state).toBe('needs-practice')
    expect(after.coachEntry).toMatchObject({ state: 'needs-practice' })
  })

  it('11. the learner who transfers: an unseen question in a new context, a week after demonstrating, is retention', () => {
    const concept = [...content.knowledgeById.values()].find((k) => {
      const transfer = itemsOf(content, k.id, { automatic: true, dimension: 'transfer' })
      if (!transfer.length) return false
      const set = demonstrationSet(content, k.id, new Set(transfer))
      return set.length >= 2 && view(content, k.id, answers(content, set, START), START + DAY).state.state === 'demonstrated'
    })!
    const transfer = itemsOf(content, concept.id, { automatic: true, dimension: 'transfer' })
    const set = demonstrationSet(content, concept.id, new Set(transfer))
    const attempts = [...answers(content, set, START), answer(content, transfer[0]!, START + 8 * DAY)]
    const v = view(content, concept.id, attempts, START + 8 * DAY + HOUR)
    expect(v.state.state).toBe('retained')
    expect(v.state.retention.map((r) => r.kind)).toContain('new-context')
    expect(v.coachEntry!.retention).toContain('new-context')
  })

  it('12. the returning learner: answers to a revised question stay stored, stop counting, and a fresh check is offered', () => {
    const q = content.questions.find((x) => x.rev > 1 && x.interaction !== 'open')!
    const concept = [...content.knowledgeById.values()].find((k) => k.assessments.some((m) => m.id === q.id))!
    const old = answer(content, q.id, START, { extra: { itemRev: q.rev - 1 } })
    const stored = [old]
    const v = view(content, concept.id, stored, START + 90 * DAY)
    expect(stored).toEqual([old])
    expect(v.derived.attempts).toEqual([])
    expect(v.state.state).toBe('not-assessed')
    expect(v.rules).toContain('no-evidence')
  })

  it('13. the learner studying limited material: a thin curriculum is a limitation, never a penalty', () => {
    // java-hashmap: each essential objective has a single question.
    const set = demonstrationSet(content, 'java-hashmap')
    const v = view(content, 'java-hashmap', answers(content, set, START), START + DAY)
    expect(v.state.state).toBe('demonstrated')
    // An essential objective with no question at all is named, and does not block.
    const c = content.knowledgeById.get('java-hashmap')!
    const extended = { ...c, objectives: [...c.objectives, { id: 'jh-new', level: 2 as const, text: 'New.', relevance: 'essential' as const }] }
    const s = conceptStateOf(extended, v.derived.conceptEvidence.get(c.id), START + DAY)
    expect(s.state).toBe('demonstrated')
    expect(s.limitations.join(' ')).toMatch(/gap in the curriculum/)
  })

  it('14. the multi-device learner: merged histories give the same conclusions in any order', () => {
    const set = demonstrationSet(content, 'db-connection-pool')
    const a = snapshotOf(answers(content, set.slice(0, 1), START))
    const b = snapshotOf(answers(content, set.slice(1), START + DAY))
    const ab = mergeSnapshots3({ base: undefined, local: a, remote: b }).snapshot
    const ba = mergeSnapshots3({ base: undefined, local: b, remote: a }).snapshot
    const now = START + 2 * DAY
    const x = view(content, 'db-connection-pool', ab.attempts, now)
    const y = view(content, 'db-connection-pool', ba.attempts, now)
    expect(y.state).toEqual(x.state)
    expect(x.state.state).toBe('demonstrated')
    const imported = parseImport(JSON.stringify(buildExport(ab, 'test', new Date(now)))).snapshot
    expect(view(content, 'db-connection-pool', imported.attempts, now).state).toEqual(x.state)
  })
})
