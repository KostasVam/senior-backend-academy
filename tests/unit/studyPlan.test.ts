/**
 * Part 8.3 (P8.3.1): the study-plan proposal contract, its validation and the learner's edits.
 * Scenarios from the brief: C (invalid schema), D (unknown resource), E (curriculum version),
 * F (time budget), G (stale context), U (malicious or oversized), V and W (the two importers keep
 * each other's files out).
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { GOAL_BY_ID } from '@/content/goals'
import type { ContentIndex } from '@/content/repository'
import { ID_PATTERN, REF_PATTERN } from '@/domain/coach/catalogue/search'
import { ImportError, parseImport } from '@/domain/persistence/exportImport'
import { adoptProposal, canMove, move, removeOptional, setRequired, setStudyDays } from '@/domain/studyPlan/adopt'
import { dayNumber, dayString, studyDate, studyDays, weekdayOf } from '@/domain/studyPlan/dates'
import { FOURTEEN_DAY_EXAMPLE, SEVEN_DAY_EXAMPLE } from '@/domain/studyPlan/examples'
import { learnerFacts, type LearnerFacts } from '@/domain/studyPlan/facts'
import { repairReport } from '@/domain/studyPlan/repair'
import { MAX_PROPOSAL_BYTES, PROPOSAL_ID_PATTERN, PROPOSAL_REF_PATTERN, type Proposal } from '@/domain/studyPlan/schema'
import { validateProposal, validateProposalText, type ValidationContext } from '@/domain/studyPlan/validate'
import { DEFAULT_PLAN_SETTINGS, DEFAULT_SETTINGS, type Attempt, type LearningEvent } from '@/domain/types'
import goldenV5 from '../fixtures/exports/v5.json'
import sevenDayJson from '../fixtures/studyPlan/seven-day.json'
import fourteenDayJson from '../fixtures/studyPlan/fourteen-day.json'
import { makeAttempt, testContent } from '../helpers'

/** Sunday 13 December 2026, 10:00 local time: the examples start the next day. */
const NOW = new Date(2026, 11, 13, 10, 0, 0).getTime()
let content: ContentIndex

beforeAll(async () => {
  content = await testContent()
})

function ctx(
  over: Partial<LearnerFacts> = {},
  minutes = 60,
  attempts: Attempt[] = [],
  events: LearningEvent[] = [],
): ValidationContext {
  const facts = learnerFacts({
    content,
    attempts,
    events,
    settings: { ...DEFAULT_SETTINGS, plan: { ...DEFAULT_PLAN_SETTINGS, minutes, goalId: 'java-backend' } },
    now: NOW,
    siteCurriculumVersion: '194e9ce00f5b45ec',
  })
  return { content, facts: { ...facts, ...over }, goalIds: new Set(GOAL_BY_ID.keys()) }
}

const text = (p: unknown) => JSON.stringify(p)
const clone = <T>(x: T): T => structuredClone(x)
const codes = (issues: { code: string }[]) => issues.map((i) => i.code)

describe('the contract', () => {
  it('uses the same reference and id patterns as the curriculum catalogue (search_curriculum)', () => {
    expect(PROPOSAL_REF_PATTERN.source).toBe(REF_PATTERN.source)
    expect(PROPOSAL_ID_PATTERN.source).toBe(ID_PATTERN.source)
  })

  it('accepts the seven- and fourteen-day examples against the current curriculum, without errors', () => {
    const seven = validateProposalText(text(SEVEN_DAY_EXAMPLE), ctx())
    expect(seven.errors).toEqual([])
    expect(seven.activities).toHaveLength(SEVEN_DAY_EXAMPLE.activities.length)
    expect(seven.window?.studyDays).toHaveLength(5)
    const fourteen = validateProposalText(text(FOURTEEN_DAY_EXAMPLE), ctx({}, 120))
    expect(fourteen.errors).toEqual([])
    expect(fourteen.window?.studyDays).toHaveLength(10)
  })

  it('names activities with the Academy’s own titles and routes, never the proposal’s text', () => {
    const r = validateProposal(SEVEN_DAY_EXAMPLE, ctx())
    const lesson = r.activities.find((a) => a.id === 'a2')!
    expect(lesson.title).toBe(content.lessonById.get('hash-tables-and-hashmap')!.title)
    expect(lesson.route).toBe('/lessons/hash-tables-and-hashmap')
    expect(lesson.key).toBe('lesson:hash-tables-and-hashmap')
    expect(r.activities.find((a) => a.id === 'a5')!.target).toEqual({ kind: 'reviews' })
    expect(r.activities.find((a) => a.id === 'a6')!.target).toEqual({ kind: 'test-out', conceptIds: ['java-hashmap'] })
  })

  it('is deterministic', () => {
    expect(validateProposalText(text(FOURTEEN_DAY_EXAMPLE), ctx({}, 120))).toEqual(
      validateProposalText(text(FOURTEEN_DAY_EXAMPLE), ctx({}, 120)),
    )
  })
})

describe('C: structurally invalid proposals are rejected with their paths', () => {
  it('reports a missing section, a wrong type and an unknown key', () => {
    const p = clone(SEVEN_DAY_EXAMPLE) as Record<string, unknown>
    delete p.intent
    ;(p.time as Record<string, unknown>).days = 'seven'
    ;(p.metadata as Record<string, unknown>).mastered = ['java-hashmap']
    const r = validateProposalText(text(p), ctx())
    expect(codes(r.errors).every((c) => c === 'schema')).toBe(true)
    const paths = r.errors.map((e) => e.path)
    expect(paths).toContain('intent')
    expect(paths).toContain('time.days')
    expect(paths).toContain('metadata')
    expect(r.activities).toEqual([])
  })

  it('refuses claims of evidence, scores or URLs as fields', () => {
    for (const extra of [{ mastery: 0.9 }, { assessment: { score: 100 } }, { url: 'https://example.com' }]) {
      const p = clone(SEVEN_DAY_EXAMPLE)
      Object.assign(p.activities[0]!, extra)
      expect(validateProposalText(text(p), ctx()).errors[0]?.code).toBe('schema')
    }
  })

  it('needs exactly one target per activity', () => {
    const p = clone(SEVEN_DAY_EXAMPLE)
    p.activities[0]!.questions = ['java-contracts-005', 'java-contracts-007']
    expect(validateProposalText(text(p), ctx()).errors.map((e) => e.message)).toContain(
      'exactly one of ref, questions, testOut or reviews',
    )
  })

  it('refuses another format or schema version, naming the version it reads', () => {
    expect(validateProposalText(text({ ...SEVEN_DAY_EXAMPLE, format: 'other' }), ctx()).errors[0]!.code).toBe(
      'unknown-format',
    )
    const v2 = validateProposalText(text({ ...SEVEN_DAY_EXAMPLE, schemaVersion: 2 }), ctx())
    expect(v2.errors[0]!.code).toBe('unsupported-version')
    expect(v2.errors[0]!.message).toMatch(/schema version 1/)
  })

  it('refuses text that is not JSON or not one object', () => {
    expect(validateProposalText('{ "format": ', ctx()).errors[0]!.code).toBe('not-json')
    expect(validateProposalText('[1,2]', ctx()).errors[0]!.code).toBe('not-object')
    expect(validateProposalText('null', ctx()).errors[0]!.code).toBe('not-object')
  })
})

describe('D: references the Academy does not have, or cannot plan', () => {
  it('rejects an unknown or removed resource without substituting another', () => {
    const p = clone(SEVEN_DAY_EXAMPLE)
    p.activities[1]!.ref = 'lesson:hash-tables-the-sequel'
    const r = validateProposalText(text(p), ctx())
    expect(codes(r.errors)).toEqual(['unknown-resource'])
    expect(r.errors[0]!.activityId).toBe('a2')
    expect(r.activities.map((a) => a.id)).not.toContain('a2')
  })

  it('rejects unsupported kinds, malformed refs, a project without a stage and unknown concepts or goals', () => {
    const p = clone(SEVEN_DAY_EXAMPLE)
    p.activities[0]!.ref = 'flashcard:java-hashmap'
    p.activities[1]!.ref = 'https://example.com/lesson'
    p.activities[6]!.ref = 'project:lru-cache'
    p.activities[2]!.conceptIds = ['no-such-concept']
    p.intent.goalId = 'become-famous'
    const r = validateProposalText(text(p), ctx())
    expect(codes(r.errors).sort()).toEqual([
      'bad-ref',
      'project-stage',
      'unknown-concept',
      'unknown-goal',
      'unsupported-kind',
    ])
  })

  it('rejects duplicate ids and prerequisites that are unknown or come later', () => {
    const p = clone(SEVEN_DAY_EXAMPLE)
    p.activities[3]!.id = 'a3'
    p.activities[0]!.prerequisites = ['a2']
    p.activities[4]!.prerequisites = ['zz']
    // a6 also needed a4, which is now a second "a3".
    expect(codes(validateProposalText(text(p), ctx()).errors).sort()).toEqual([
      'duplicate-id',
      'prerequisite-order',
      'unknown-prerequisite',
      'unknown-prerequisite',
    ])
  })
})

describe('dates', () => {
  it('counts calendar days independent of daylight saving', () => {
    // Europe changes the clocks on 28 March and 31 October 2027.
    expect(studyDays(dayNumber('2027-03-22')!, 14, ['mon', 'tue', 'wed', 'thu', 'fri']).map(dayString)).toEqual([
      '2027-03-22',
      '2027-03-23',
      '2027-03-24',
      '2027-03-25',
      '2027-03-26',
      '2027-03-29',
      '2027-03-30',
      '2027-03-31',
      '2027-04-01',
      '2027-04-02',
    ])
    expect(weekdayOf(dayNumber('2027-10-31')!)).toBe('sun')
    expect(dayNumber('2026-02-30')).toBeUndefined()
    expect(dayNumber('2026-13-01')).toBeUndefined()
  })

  it('uses the study day with its 04:00 rollover for "today"', () => {
    expect(studyDate(new Date(2026, 11, 14, 3, 0).getTime())).toBe('2026-12-13')
    expect(studyDate(new Date(2026, 11, 14, 5, 0).getTime())).toBe('2026-12-14')
  })

  it('rejects impossible dates, plans that ended, windows without study days and an interview before the start', () => {
    const at = (time: Partial<Proposal['time']>) =>
      codes(
        validateProposalText(text({ ...SEVEN_DAY_EXAMPLE, time: { ...SEVEN_DAY_EXAMPLE.time, ...time } }), ctx())
          .errors,
      )
    expect(at({ startDate: '2026-02-30' })).toEqual(['bad-date'])
    expect(at({ startDate: '2026-11-01' })).toEqual(['start-too-old'])
    expect(at({ startDate: '2027-06-01' })).toEqual(['start-too-far'])
    expect(at({ startDate: '2026-12-05', days: 7 })).toEqual(['plan-ended'])
    expect(at({ startDate: '2026-12-19', days: 2 })).toEqual(['no-study-days'])
    expect(at({ interviewDate: '2026-12-01' })).toEqual(['interview-before-start'])
  })

  it('accepts a plan that started a few days ago, and says how many study days are left', () => {
    const r = validateProposalText(
      text({ ...SEVEN_DAY_EXAMPLE, time: { ...SEVEN_DAY_EXAMPLE.time, startDate: '2026-12-09' } }),
      ctx(),
    )
    expect(r.errors).toEqual([])
    expect(r.warnings.find((w) => w.code === 'started-earlier')!.message).toMatch(/2 study days left/)
  })
})

describe('E: curriculum versions', () => {
  it('re-checks every reference and says so when the versions differ', () => {
    const p = clone(SEVEN_DAY_EXAMPLE)
    p.metadata.curriculumVersion = '0000000000000000'
    const r = validateProposalText(text(p), ctx())
    expect(r.errors).toEqual([])
    expect(codes(r.warnings)).toContain('curriculum-differs')
    p.activities[1]!.ref = 'lesson:removed-lesson'
    expect(codes(validateProposalText(text(p), ctx()).errors)).toEqual(['unknown-resource'])
  })

  it('says when the site version could not be read (offline), and still checks against this device', () => {
    const facts = ctx()
    const { siteCurriculumVersion: _drop, ...offline } = facts.facts
    const r = validateProposal(SEVEN_DAY_EXAMPLE, { ...facts, facts: offline })
    expect(r.errors).toEqual([])
    expect(codes(r.warnings)).toContain('curriculum-unchecked')
  })
})

describe('F: time budget and the learner’s settings', () => {
  it('explains a plan that does not fit, and a budget different from the learner’s', () => {
    const p = clone(SEVEN_DAY_EXAMPLE)
    p.time.minutesPerDay = 20
    for (const a of p.activities) a.minutes = Math.min(240, a.minutes * 4)
    const r = validateProposalText(text(p), ctx({}, 30))
    expect(r.errors).toEqual([])
    expect(codes(r.warnings)).toEqual(expect.arrayContaining(['too-full', 'budget-differs', 'estimate-off']))
    expect(r.warnings.find((w) => w.code === 'too-full')!.message).toMatch(/rather than pile them up/)
  })

  it('offers to set up the planner for a learner without a daily plan', () => {
    const base = ctx()
    const { minutesPerDay: _m, goalId: _g, ...noPlan } = base.facts
    expect(codes(validateProposal(SEVEN_DAY_EXAMPLE, { ...base, facts: noPlan }).warnings)).toContain('no-daily-plan')
  })

  it('warns when due reviews leave little room, and about a goal or interview that differs', () => {
    const p = clone(SEVEN_DAY_EXAMPLE)
    p.intent.goalId = 'python-backend'
    p.time.interviewDate = '2026-12-22'
    const r = validateProposal(p, ctx({ dueReviews: 40, interviewDate: '2026-12-21' }))
    expect(codes(r.warnings)).toEqual(
      expect.arrayContaining(['reviews-room', 'goal-differs', 'interview-close', 'interview-differs']),
    )
  })
})

describe('G: stale learning context', () => {
  it('warns about an old summary or one behind the synced revision, and about a missing source', () => {
    const p = clone(SEVEN_DAY_EXAMPLE)
    p.metadata.sourceContext = { revision: 400, generatedAt: '2026-11-30T09:00:00Z' }
    const r = validateProposal(p, ctx({ cloudRevision: 420 }))
    expect(codes(r.warnings)).toEqual(expect.arrayContaining(['stale-context', 'context-behind']))
    delete p.metadata.sourceContext
    expect(codes(validateProposal(p, ctx()).warnings)).toContain('no-context')
  })
})

describe('educational warnings never turn missing evidence into a weakness', () => {
  it('names prerequisites without evidence as "not yet shown", only when the plan does not cover them first', () => {
    const r = validateProposal(SEVEN_DAY_EXAMPLE, ctx())
    const missing = r.warnings.filter((w) => w.code === 'missing-prerequisite')
    expect(missing.length).toBeGreaterThan(0)
    for (const w of missing) {
      expect(w.message).toMatch(/not yet shown on your own/)
      expect(w.message).toMatch(/not a weakness/)
      // Equality is covered by the primer before the lesson.
      expect(w.message).not.toMatch(/Equality and hash codes/)
    }
  })

  it('allows revisiting work already done, and warns about repeats without a review purpose', () => {
    const attempts = ['java-contracts-005', 'java-contracts-007', 'java-contracts-008'].map((itemId, i) =>
      makeAttempt({ itemId, answeredAt: NOW - (i + 2) * 86_400_000 }),
    )
    const p = clone(SEVEN_DAY_EXAMPLE)
    p.activities.push({ ...p.activities[3]!, id: 'again', order: 8, purpose: 'practise', required: false })
    const r = validateProposal(p, ctx({}, 60, attempts))
    expect(r.errors).toEqual([])
    expect(r.warnings.filter((w) => w.code === 'already-done').map((w) => w.activityId)).toEqual(['a3'])
    expect(r.warnings.filter((w) => w.code === 'repeated').map((w) => w.activityId)).toEqual(['again'])
  })
})

describe('U: malicious or oversized input', () => {
  it('rejects text over 64 KiB before parsing it', () => {
    const big = `{"format":"sba-study-plan-proposal","x":"${'a'.repeat(MAX_PROPOSAL_BYTES)}"}`
    expect(codes(validateProposalText(big, ctx()).errors)).toEqual(['too-large'])
  })

  it('rejects prototype keys and deep nesting as unknown fields', () => {
    const proto = text(SEVEN_DAY_EXAMPLE).replace('"metadata":{', '"metadata":{"__proto__":{"polluted":true},')
    expect(codes(validateProposalText(proto, ctx()).errors)).toContain('schema')
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
    const nested = text({
      ...SEVEN_DAY_EXAMPLE,
      review: { checkpoints: [JSON.parse('['.repeat(500) + ']'.repeat(500))] },
    })
    expect(codes(validateProposalText(nested, ctx()).errors)).toContain('schema')
  })

  it('keeps markup in text as text: it is data, shown as typed, and the titles come from the Academy', () => {
    const p = clone(SEVEN_DAY_EXAMPLE)
    p.intent.title = '<img src=x onerror="alert(1)"> **bold**'
    p.activities[1]!.why = '<script>alert(1)</script>'
    const r = validateProposal(p, ctx())
    expect(r.errors).toEqual([])
    expect(r.activities[1]!.title).not.toMatch(/</)
    expect(adoptProposal(r, { id: 'p1', now: NOW }).title).toBe('<img src=x onerror="alert(1)"> **bold**')
  })

  it('bounds every list: more than 60 activities, 14 days or 12 focus concepts are refused', () => {
    const many = clone(SEVEN_DAY_EXAMPLE)
    many.activities = Array.from({ length: 61 }, (_, i) => ({
      ...SEVEN_DAY_EXAMPLE.activities[4]!,
      id: `r${i}`,
      order: i + 1,
    }))
    expect(codes(validateProposalText(text(many), ctx()).errors)).toEqual(['schema'])
    expect(
      codes(
        validateProposalText(text({ ...SEVEN_DAY_EXAMPLE, time: { ...SEVEN_DAY_EXAMPLE.time, days: 15 } }), ctx())
          .errors,
      ),
    ).toEqual(['schema'])
  })
})

describe('V and W: the progress importer and the study-plan importer keep each other’s files out', () => {
  const golden = JSON.stringify(goldenV5)

  it('V: the progress import refuses a proposal by name, and imports nothing', () => {
    expect(() => parseImport(text(SEVEN_DAY_EXAMPLE))).toThrow(ImportError)
    expect(() => parseImport(text(SEVEN_DAY_EXAMPLE))).toThrow(/study-plan proposal/)
  })

  it('W: the study-plan import refuses a progress backup and a coach summary by name', () => {
    expect(validateProposalText(golden, ctx()).errors.map((e) => e.code)).toEqual(['progress-file'])
    expect(validateProposalText(text({ format: 'sba-coach-context', schemaVersion: 1 }), ctx()).errors[0]!.code).toBe(
      'coach-context',
    )
  })
})

describe('the learner’s bounded edits', () => {
  it('removes optional activities only, and revalidates cleanly', () => {
    expect(removeOptional(SEVEN_DAY_EXAMPLE, 'a1')).toBe(SEVEN_DAY_EXAMPLE)
    const fewer = removeOptional(SEVEN_DAY_EXAMPLE, 'a7')
    expect(fewer.activities.map((a) => a.id)).not.toContain('a7')
    expect(validateProposal(fewer, ctx()).errors).toEqual([])
  })

  it('never moves an activity before its prerequisite', () => {
    expect(canMove(SEVEN_DAY_EXAMPLE, 'a2', -1)).toBe(false)
    expect(canMove(SEVEN_DAY_EXAMPLE, 'a1', 1)).toBe(false)
    expect(canMove(SEVEN_DAY_EXAMPLE, 'a3', 1)).toBe(true)
    const moved = move(SEVEN_DAY_EXAMPLE, 'a3', 1)
    expect(
      validateProposal(moved, ctx())
        .activities.map((a) => a.id)
        .slice(0, 4),
    ).toEqual(['a1', 'a2', 'a4', 'a3'])
    expect(move(SEVEN_DAY_EXAMPLE, 'a2', -1)).toBe(SEVEN_DAY_EXAMPLE)
  })

  it('keeps at least one study day, and lets the learner make an activity optional or required', () => {
    expect(setStudyDays(SEVEN_DAY_EXAMPLE, [])).toBe(SEVEN_DAY_EXAMPLE)
    const three = setStudyDays(SEVEN_DAY_EXAMPLE, ['mon', 'wed', 'fri'])
    expect(validateProposal(three, ctx()).window?.studyDays).toHaveLength(3)
    expect(setRequired(SEVEN_DAY_EXAMPLE, 'a7', true).activities[6]!.required).toBe(true)
  })
})

describe('adoption and repair', () => {
  it('adopts only a proposal without errors, keeping targets and short reasons, not the rationale', () => {
    const r = validateProposal(FOURTEEN_DAY_EXAMPLE, ctx({}, 120))
    const plan = adoptProposal(r, { id: 'plan-1', now: NOW })
    expect(plan.status).toBe('active')
    expect(plan.activities).toHaveLength(16)
    expect(plan.activities[0]).toMatchObject({ id: 'b1', key: 'lesson:java-language-semantics', required: true })
    const stored = JSON.stringify(plan)
    expect(stored).not.toContain(FOURTEEN_DAY_EXAMPLE.intent.rationale!)
    expect(stored).not.toContain(FOURTEEN_DAY_EXAMPLE.intent.assumptions![0]!)
    expect(new TextEncoder().encode(stored).length).toBeLessThan(32 * 1024)
    const broken = clone(FOURTEEN_DAY_EXAMPLE)
    broken.activities[0]!.ref = 'lesson:nope'
    expect(() => adoptProposal(validateProposal(broken, ctx()), { id: 'x', now: NOW })).toThrow()
  })

  it('writes a short repair report naming the problems and the curriculum version, never the learner’s data', () => {
    const p = clone(SEVEN_DAY_EXAMPLE)
    p.activities[1]!.ref = 'lesson:nope'
    p.activities[0]!.ref = 'flashcard:x'
    const report = repairReport(validateProposalText(text(p), ctx()), '194e9ce00f5b45ec')
    expect(report).toMatch(/194e9ce00f5b45ec/)
    expect(report).toMatch(/References this Academy does not have:\n- activities\.1: "a2": "lesson:nope"/)
    expect(report).toMatch(/Activity types that cannot be planned/)
    expect(report).toMatch(/search_curriculum/)
    expect(report).not.toMatch(/rationale|revision 412/)
    expect(report.length).toBeLessThan(3000)
  })
})

describe('the example files used outside the unit tests', () => {
  it('equal the tested examples (the end-to-end tests and the guide read them)', () => {
    expect(sevenDayJson).toEqual(SEVEN_DAY_EXAMPLE)
    expect(fourteenDayJson).toEqual(FOURTEEN_DAY_EXAMPLE)
  })
})
