/**
 * Part 9A, P9A.1: the previous review's findings A to H, reproduced against the v3.8.0
 * implementation with production functions and real curriculum items. No logic is mocked.
 *
 * At the baseline every test here asserted the behaviour as found (the defect). Each one was
 * then changed to the expected behaviour in the commit that fixed it; the finding ids (AI-xxx)
 * are those of docs/ASSESSMENT_INTEGRITY_AUDIT.md.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { GOAL_BY_ID } from '@/content/goals'
import type { ContentIndex } from '@/content/repository'
import { confidentMistakesByItem, summarize } from '@/domain/analytics/selectors'
import { computeConceptEvidence, evidenceCorrect, hasIndependentSuccess } from '@/domain/concepts/evidence'
import { conceptShown, conceptState, isShown, shownStatus } from '@/domain/concepts/states'
import { classifyEvidence, designEvidenceScore, evidenceOptions, isConfidentMistake } from '@/domain/evidence/classify'
import { summarizeChecks, type CheckResult } from '@/domain/lab/checks'
import { buildIncidentAttempt } from '@/domain/incident/attempt'
import { classifyAttempts, isCorrect } from '@/domain/scoring'
import { historyByItem } from '@/domain/analytics/selectors'
import { buildDiagnostic, diagnosticFollowUp, diagnosticReport, isDiagnosticEligible } from '@/domain/sessions/diagnostic'
import { createRng } from '@/domain/rng'
import { SEVEN_DAY_EXAMPLE } from '@/domain/studyPlan/examples'
import { learnerFacts } from '@/domain/studyPlan/facts'
import { validateProposal } from '@/domain/studyPlan/validate'
import { adoptProposal, type AdoptedActivity } from '@/domain/studyPlan/adopt'
import { planDay, targetExists } from '@/domain/studyPlan/progress'
import { studyDayStart } from '@/domain/srs'
import { planForDay } from '@/domain/plan/daily'
import { DEFAULT_PLAN_SETTINGS, DEFAULT_SETTINGS, type Attempt, type LearningEvent } from '@/domain/types'
import { DAY, HOUR, makeAttempt, T0, testContent } from '../../helpers'

let content: ContentIndex
beforeAll(async () => {
  content = await testContent()
})

const START = T0 + 10 * DAY
const concept = (id: string) => content.knowledgeById.get(id)!
const stateOf = (id: string, attempts: Attempt[], now: number, events: LearningEvent[] = []) =>
  conceptState(concept(id), computeConceptEvidence([concept(id)], attempts, now, {}).get(id), {
    events,
    lessons: content.lessons,
    now,
  })
const at = (itemId: string, when: number, extra: Partial<Attempt> = {}) =>
  makeAttempt({ itemId, answeredAt: when, startedAt: when - 60_000, feedbackAt: when, ...extra })
/** A design attempt as LabPage records it: one blended score, no mode in `context`. */
const design = (itemId: string, when: number, raw: number) =>
  at(itemId, when, { itemKind: 'design', mode: 'lab', grading: { kind: 'blended', raw, correct: false } })

describe('A (AI-001): Demonstrated needs every essential objective the curriculum can assess', () => {
  it('hash-partitioning: two items on one of three essential objectives are not enough', () => {
    // distsys-scaling-001 and sysdesign-scaling-005 both assess hp-remap; hp-ring and hp-skew are untouched.
    const s = stateOf('hash-partitioning', [at('distsys-scaling-001', START), at('sysdesign-scaling-005', START + HOUR)], START + 2 * HOUR)
    expect(s.state).toBe('learning')
    expect(s.reason).toMatch(/1 of 3 essential objectives shown/)
    expect(s.coverage).toMatchObject({ essentialAssessable: 3, essentialShown: 1 })
  })

  it('authentication-and-authorization: one of four essential objectives is not enough', () => {
    const s = stateOf(
      'authentication-and-authorization',
      [at('security-identity-005', START), at('security-attacks-014', START + HOUR)],
      START + 2 * HOUR,
    )
    expect(s.state).toBe('learning')
    expect(s.reason).toMatch(/essential objectives shown/)
  })

  it('an essential objective without any item is a curriculum limitation, never a requirement', () => {
    const c = concept('hash-partitioning')
    const withGap = { ...c, objectives: [...c.objectives, { id: 'hp-new', level: 2 as const, text: 'New.', relevance: 'essential' as const }] }
    const e = computeConceptEvidence([withGap], [], START, {}).get(c.id)
    const s = conceptState(withGap, e, { events: [], lessons: content.lessons, now: START })
    expect(s.coverage.essentialWithoutItems).toEqual(['hp-new'])
    expect(s.limitations.join(' ')).toMatch(/gap in the curriculum/)
  })
})

describe('B (AI-002, AI-004): a design is not automatic evidence', () => {
  it('kafka-partitions-ordering: two design attempts alone do not demonstrate it', () => {
    const s = stateOf(
      'kafka-partitions-ordering',
      [design('design-vessel-tracking', START, 0.75), design('design-event-driven-ecommerce', START + HOUR, 0.75)],
      START + 2 * HOUR,
    )
    expect(s.state).toBe('learning')
  })

  it('one design attempt is correct so far for the concepts it maps to, but shows none of them', () => {
    const ids = [...content.knowledgeById.values()]
      .filter((k) => k.assessments.some((m) => m.id === 'design-bank-transfer'))
      .map((k) => k.id)
    expect(ids.length).toBe(4)
    const ev = computeConceptEvidence(ids.map(concept), [design('design-bank-transfer', START, 0.72)], START + HOUR, {})
    for (const id of ids) {
      expect(ev.get(id)!.timeline[0]).toMatchObject({ method: 'design', automatic: false })
      expect(conceptShown(concept(id), ev.get(id), START + HOUR)).toBe(false)
    }
  })

  it('overridden checks are self-declared: the evidence score counts them as failed', () => {
    const check = (id: string, passed: boolean) =>
      ({ check: { id, severity: 'required', label: id }, passed }) as unknown as CheckResult
    const results = [check('a', true), check('b', false), check('c', false)]
    // The Studio still shows the learner's overrides as accepted.
    expect(summarizeChecks(results, ['b', 'c']).fraction).toBe(1)
    const checklist = summarizeChecks(results, ['b', 'c'])
    // Capacity 1 and the overridden checklist 1 give an automatic part of 1; every rubric criterion ticked.
    const raw = 0.4 * 1 + 0.6 * 0.85 * 1
    const a = at('design-bank-transfer', START, {
      itemKind: 'design',
      mode: 'lab',
      grading: { kind: 'blended', raw, correct: false },
      response: { checklist, overriddenChecks: ['b', 'c'], studioMode: 'interview' },
    })
    // Without the overrides the checklist is 1/3: the automatic part drops from 1 to 2/3.
    expect(designEvidenceScore(a)).toBeCloseTo(raw - 0.2 * (1 - 1 / 3))
  })
})

describe('C (AI-008): an incident is correct only with the right diagnosis', () => {
  const scenario = () => content.incidents.find((i) => i.id === 'incident-hikari-pool-exhaustion')!
  const run = (steps: string[], hypothesisId: string) =>
    buildIncidentAttempt(
      scenario(),
      { id: 's', startedAt: START - HOUR },
      {
        steps,
        hypothesisId,
        mitigationIds: ['disable-feature'],
        fixIds: ['move-call-out', 'timeouts-breaker', 'leak-detection', 'review-rule'],
        hypothesisText: '',
      },
      { attemptId: `inc-${hypothesisId}-${steps.length}`, time: START, activeMs: 600_000 },
    )
  const options = () => evidenceOptions(content)

  it('hikari-pool-exhaustion: full investigation, wrong hypothesis, good mitigation and fixes score 0.70 but are not correct', () => {
    const attempt = run(['check-pool', 'check-db', 'trace'], 'pool-too-small')
    expect(attempt.grading).toMatchObject({ kind: 'blended', raw: 0.7, correct: false })
    expect(isCorrect(attempt)).toBe(false)
    expect(evidenceCorrect(attempt, options())).toBe(false)
    const ev = computeConceptEvidence([concept('db-connection-pool')], [attempt], START + HOUR, options()).get('db-connection-pool')!
    expect(ev.timeline[0]).toMatchObject({ correct: false, objective: 'dbpool-exhaustion', method: 'incident' })
  })

  it('the right root cause with the key evidence collected is a correct diagnosis', () => {
    const attempt = run(['check-pool', 'check-db', 'trace'], 'tx-external-call')
    expect(evidenceCorrect(attempt, options())).toBe(true)
  })

  it('the right root cause picked without collecting the key evidence is not', () => {
    const attempt = run(['kafka'], 'tx-external-call')
    expect(attempt.grading.correct).toBe(true)
    expect(evidenceCorrect(attempt, options())).toBe(false)
  })
})

describe('D (AI-010, AI-011): an answer given with a hint is assisted', () => {
  it('one hint with "I knew it" keeps its practice score and its independence for mastery and SRS, but is assisted evidence', () => {
    const a = at('java-contracts-005', START, { hintsUsed: 1 })
    expect(classifyAttempts([a])[0]!.independent).toBe(true)
    const [fact] = classifyEvidence([a], {})
    expect(fact).toMatchObject({ independent: false, assistance: ['hint'], correct: true })
  })

  it('two hinted answers do not demonstrate a concept', () => {
    const s = stateOf(
      'object-equality-hashing',
      [at('java-contracts-001', START, { hintsUsed: 1 }), at('java-contracts-007', START + HOUR, { hintsUsed: 1 })],
      START + 2 * HOUR,
    )
    expect(s.state).toBe('learning')
    expect(s.reason).toMatch(/hints, guided practice/)
  })

  it('a correct answer given with two hints and "I knew it" is not a confident mistake', () => {
    const a = at('java-contracts-005', START, { hintsUsed: 2 })
    expect(a.grading.correct).toBe(true)
    expect(classifyEvidence([a], {}).some(isConfidentMistake)).toBe(false)
    expect(confidentMistakesByItem([a], START + HOUR, {})).toEqual([])
  })
})

describe('E (AI-012, AI-013, AI-014): one definition of shown, everywhere', () => {
  it('one correct answer is correct so far, but the concept is not shown', () => {
    const attempts = [at('distsys-scaling-001', START)]
    const ev = computeConceptEvidence([concept('hash-partitioning')], attempts, START + HOUR, {}).get('hash-partitioning')
    expect(hasIndependentSuccess(ev)).toBe(true)
    expect(shownStatus(concept('hash-partitioning'), ev, START + HOUR)).toBe('tried')
    expect(stateOf('hash-partitioning', attempts, START + HOUR).state).toBe('learning')
  })

  it('a self-rated recall is recall evidence, not a correct answer on the concept', () => {
    const a = at('distsys-scaling-004', START, {
      grading: { kind: 'auto', raw: 0, correct: false },
      recall: { text: 'x', dontKnow: false, selfRating: 1 },
    } as Partial<Attempt>)
    const ev = computeConceptEvidence([concept('hash-partitioning')], [a], START + HOUR, {}).get('hash-partitioning')!
    expect(hasIndependentSuccess(ev)).toBe(false)
    expect(ev.byDimension.recall).toMatchObject({ independentCorrect: 1, selfAssessed: 1 })
  })

  it('shown agrees with the concept state for every concept, on a mixed history', () => {
    const attempts = [
      at('distsys-scaling-001', START),
      at('sysdesign-scaling-005', START + HOUR),
      at('java-contracts-001', START),
      at('java-contracts-007', START + HOUR),
      at('collections-map-001', START),
      at('collections-choice-004', START + HOUR),
      at('collections-map-002', START + 2 * HOUR),
    ]
    const now = START + DAY
    const ev = computeConceptEvidence(content.knowledge, attempts, now, {})
    for (const c of content.knowledge) {
      const s = conceptState(c, ev.get(c.id), { events: [], lessons: content.lessons, now })
      expect(conceptShown(c, ev.get(c.id), now), c.id).toBe(isShown(s.state))
    }
  })
})

describe('F (AI-015, AI-016, AI-017): one misconception rule', () => {
  it('a later independent correct answer resolves a confident mistake; one an hour after the feedback does not', () => {
    const wrong = at('java-contracts-005', START, { grading: { kind: 'auto', raw: 0, correct: false } })
    const soon = at('java-contracts-005', START + HOUR)
    expect(confidentMistakesByItem([wrong, soon], START + 2 * HOUR, {})[0]).toMatchObject({ resolvedSince: false })
    const later = at('java-contracts-005', START + DAY)
    expect(confidentMistakesByItem([wrong, later], START + 2 * DAY, {})[0]).toMatchObject({ resolvedSince: true })
    const hinted = at('java-contracts-005', START + DAY, { hintsUsed: 1 })
    expect(confidentMistakesByItem([wrong, hinted], START + 2 * DAY, {})[0]).toMatchObject({ resolvedSince: false })
  })

  it('the analytics count, the weakness trainer and the roadmap use the same predicate', () => {
    const wrongHinted = at('java-contracts-005', START, { hintsUsed: 2, grading: { kind: 'auto', raw: 0, correct: false } })
    // Assisted: not a confident mistake anywhere.
    expect(summarize([wrongHinted], START + HOUR, {}).misconceptions).toBe(0)
    expect(confidentMistakesByItem([wrongHinted], START + HOUR, {})).toEqual([])
    expect(isConfidentMistake(historyByItem([wrongHinted], {}).get('java-contracts-005')!.lastFact)).toBe(false)
    // Independent, wrong and sure: a confident mistake for all of them. The weakness trainer and
    // the roadmap read `ItemHistory.lastFact` with `isConfidentMistake`.
    const wrongSure = at('java-contracts-005', START, { grading: { kind: 'auto', raw: 0, correct: false } })
    expect(summarize([wrongSure], START + HOUR, {}).misconceptions).toBe(1)
    expect(confidentMistakesByItem([wrongSure], START + HOUR, {})).toHaveLength(1)
    expect(isConfidentMistake(historyByItem([wrongSure], {}).get('java-contracts-005')!.lastFact)).toBe(true)
  })
})

describe('G (AI-019): the diagnostic says when it has too few answers to conclude', () => {
  it('a 40-question diagnostic still asks at most three questions per module, and a module with one correct answer is "too few to tell", not "no gaps"', () => {
    const plan = buildDiagnostic(content.questions, historyByItem([], {}), 40, createRng('p9a'), START)
    const perModule = new Map<string, number>()
    for (const id of plan.itemIds) {
      const m = content.questionById.get(id)!.module
      perModule.set(m, (perModule.get(m) ?? 0) + 1)
    }
    expect(Math.max(...perModule.values())).toBeLessThanOrEqual(3)
    const first = plan.itemIds[0]!
    const report = diagnosticReport({ ...plan, itemIds: [first] }, content.questionById, [at(first, START)])
    expect(report.groups[0]).toMatchObject({ asked: 1, correct: 1, gaps: [], conclusion: 'too-few', subtopicsAsked: 1 })
    expect(report.groups[0]!.subtopicsTotal).toBeGreaterThan(1)
  })

  it('three correct answers in a module are "no gap seen"; a wrong one is a gap', () => {
    const module = content.questions.find((q) => q.interaction !== 'open')!.module
    const ids = content.questions.filter((q) => q.module === module && q.interaction !== 'open').slice(0, 3).map((q) => q.id)
    const plan = { itemIds: ids, level: 'module' as const, notAssessed: [] }
    expect(diagnosticReport(plan, content.questionById, ids.map((id, k) => at(id, START + k))).groups[0]!.conclusion).toBe('no-gap-seen')
    const oneWrong = ids.map((id, k) => at(id, START + k, k === 0 ? { grading: { kind: 'auto', raw: 0, correct: false } } : {}))
    expect(diagnosticReport(plan, content.questionById, oneWrong).groups[0]!.conclusion).toBe('gaps')
  })

  it('offers a focused follow-up: questions from the module, gap subtopics first, none already asked', () => {
    const plan = buildDiagnostic(content.questions, historyByItem([], {}), 40, createRng('p9a'), START)
    const first = plan.itemIds[0]!
    const q = content.questionById.get(first)!
    const wrongAt = at(first, START, { grading: { kind: 'auto', raw: 0, correct: false } })
    const report = diagnosticReport({ ...plan, itemIds: [first] }, content.questionById, [wrongAt])
    const group = report.groups.find((g) => g.key === q.module)!
    const ids = diagnosticFollowUp(group, 'module', content.questions, historyByItem([wrongAt], {}), new Set(plan.itemIds), createRng('f'), START + HOUR)
    expect(ids.length).toBeGreaterThan(0)
    for (const id of ids) {
      expect(content.questionById.get(id)!.module).toBe(q.module)
      expect(plan.itemIds).not.toContain(id)
    }
    const sameSubtopic = content.questions.some((x) => x.module === q.module && x.subtopic === q.subtopic && !plan.itemIds.includes(x.id) && isDiagnosticEligible(x))
    expect(sameSubtopic).toBe(true)
    expect(content.questionById.get(ids[0]!)!.subtopic).toBe(q.subtopic)
  })
})

describe('H (AI-021 to AI-024): study plans and goals', () => {
  const now = new Date(2026, 11, 13, 10).getTime()
  const factsFor = (attempts: Attempt[] = []) =>
    learnerFacts({
      content,
      attempts,
      events: [],
      settings: { ...DEFAULT_SETTINGS, plan: { ...DEFAULT_PLAN_SETTINGS, minutes: 60, goalId: 'java-backend' } },
      now,
      siteCurriculumVersion: '194e9ce00f5b45ec',
    })
  const ctxFor = (attempts: Attempt[] = []) => ({ content, facts: factsFor(attempts), goalIds: new Set(GOAL_BY_ID.keys()) })
  const missingWarnings = (proposal: typeof SEVEN_DAY_EXAMPLE, attempts: Attempt[] = []) =>
    validateProposal(proposal, ctxFor(attempts)).warnings.filter((w) => w.code === 'missing-prerequisite')

  it('naming a missing prerequisite as a focus concept no longer silences its warning (AI-021)', () => {
    const before = missingWarnings(SEVEN_DAY_EXAMPLE)
    expect(before.length).toBeGreaterThan(0)
    const missingIds = [...content.knowledgeById.values()].filter((k) => before.some((w) => w.message.includes(k.title))).map((k) => k.id)
    expect(missingIds.length).toBeGreaterThan(0)
    const proposal = structuredClone(SEVEN_DAY_EXAMPLE)
    proposal.intent.focusConcepts = [...new Set([...proposal.intent.focusConcepts, ...missingIds])].slice(0, 12)
    expect(missingWarnings(proposal)).toEqual(before)
  })

  it('a prerequisite in Needs practice is named, with its own reason (AI-022)', () => {
    const before = missingWarnings(SEVEN_DAY_EXAMPLE)
    const concept = [...content.knowledgeById.values()].find(
      (k) => before.some((w) => w.message.includes(k.title)) && k.assessments.some((m) => content.questionById.get(m.id)?.interaction === 'single'),
    )!
    const item = concept.assessments.find((m) => content.questionById.get(m.id)?.interaction === 'single')!.id
    const wrong = makeAttempt({ id: 'np', itemId: item, answeredAt: now - DAY, grading: { kind: 'auto', raw: 0, correct: false } })
    expect(factsFor([wrong]).conceptState(concept.id)).toBe('needs-practice')
    const after = missingWarnings(SEVEN_DAY_EXAMPLE, [wrong])
    expect(after.some((w) => w.message.includes(concept.title) && w.message.includes('latest answer was not correct'))).toBe(true)
  })

  it('an optional activity does not cover the prerequisites of a required one (AI-023)', () => {
    const before = missingWarnings(SEVEN_DAY_EXAMPLE)
    const concept = [...content.knowledgeById.values()].find((k) => before.some((w) => w.message.includes(k.title)))!
    const withEarlier = (required: boolean) => {
      const proposal = structuredClone(SEVEN_DAY_EXAMPLE)
      proposal.activities.unshift({ ...structuredClone(proposal.activities[0]!), id: 'z0', order: 0, required, prerequisites: [], conceptIds: [concept.id] })
      return missingWarnings(proposal).filter((w) => w.message.includes(concept.title))
    }
    expect(withEarlier(true)).toEqual([])
    expect(withEarlier(false).length).toBeGreaterThan(0)
  })

  it('a required activity never waits for an optional one; an optional one still waits for its prerequisites (AI-023)', () => {
    const result = validateProposal(SEVEN_DAY_EXAMPLE, ctxFor())
    const studyPlan = adoptProposal(result, { id: 'h', now })
    const optional = studyPlan.activities.find((a) => !a.required && a.target.kind !== 'reviews')!
    const first = studyPlan.activities.find((a) => a.required && a.prerequisites.length === 0 && a.id !== optional.id)!
    first.prerequisites = [optional.id]
    // The optional activity waits for another, unfinished activity.
    const other = studyPlan.activities.find((a) => a.id !== first.id && a.id !== optional.id && a.target.kind !== 'reviews')!
    optional.prerequisites = [other.id]
    const options = { budget: 60, exists: (a: AdoptedActivity) => targetExists(a.target, content), conceptsById: content.knowledgeById }
    const day = planDay(studyPlan, { attempts: [], events: [] }, studyDayStart(new Date(2026, 11, 14, 10).getTime()), options)
    expect(day.open.map((a) => a.id)).toContain(first.id)
    expect(day.open.map((a) => a.id)).not.toContain(optional.id)
  })

  it('AI-033, resolved in Part 9B: with 30 or more reviews due, short days keep time for new material (acceptance K\u2032)', () => {
    // Part 8.3 acceptance K ("due reviews and repair keep their priority") held reviews only on
    // every day of up to 45 minutes while a backlog lasted. Part 9B keeps reviews first but caps
    // them at about 70% of the time (docs/PART8_3_REPORT.md records the original K and why it
    // changed). "Reviews only" keeps the old behaviour exactly.
    const items = content.questions.filter((q) => q.interaction !== 'open').slice(0, 120)
    const old = items.map((q, i) => makeAttempt({ id: `r${i}`, itemId: q.id, answeredAt: new Date(2026, 10, 1, 10).getTime() + i * 60_000 }))
    const dayStart = studyDayStart(new Date(2026, 11, 14, 10).getTime())
    const day = (minutes: number, mode?: 'review-only' | 'new-focus') =>
      planForDay({
        content,
        attempts: old,
        events: [],
        settings: { ...DEFAULT_PLAN_SETTINGS, minutes, goalId: 'java-backend', ...(mode ? { mode } : {}) },
        goal: GOAL_BY_ID.get('java-backend'),
        interviewDate: undefined,
        dailyReviewCap: 30,
        dayStart,
      })
    const kinds = (minutes: number, mode?: 'review-only' | 'new-focus') => day(minutes, mode).activities.map((a) => a.kind)
    // Reviews only: the Part 9A behaviour.
    for (const minutes of [15, 30, 45]) expect(kinds(minutes, 'review-only')).toEqual(['reviews'])
    expect(kinds(60, 'review-only').length).toBeGreaterThan(1)
    // Mixed (the default): reviews first, with about 70% of the time, then new material.
    for (const minutes of [30, 45]) {
      const p = day(minutes)
      expect(p.activities.map((a) => a.kind)).toEqual(['reviews', 'new-concept'])
      const reviews = p.activities[0]!.minutes
      expect(reviews).toBeGreaterThanOrEqual(Math.floor(0.6 * minutes))
      expect(reviews).toBeLessThanOrEqual(Math.ceil(0.7 * minutes))
      expect(p.notes.some((n) => /go to reviews \(about 70%/.test(n))).toBe(true)
    }
    // A 15-minute day cannot hold both: new material comes every few days (never studied: today).
    expect(kinds(15)).toEqual(['new-concept'])
  })

  it('Cloud and Platform Engineering can be chosen as a learning goal (AI-024)', () => {
    const s = content.specializations.find((x) => x.id === 'cloud-platform-engineering')!
    expect(s.goalId).toBeDefined()
    expect(GOAL_BY_ID.has(s.goalId!)).toBe(true)
  })
})
