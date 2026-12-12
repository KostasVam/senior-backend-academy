/**
 * Part 7B (P7B.2): the optional leadership layer of the Incident Lab and the extended postmortem.
 * Leadership is self-assessed rehearsal: these tests also pin that it never reaches the score,
 * the attempt or mastery, and that the existing persistence paths carry it unchanged.
 */
import { describe, expect, it } from 'vitest'
import { checkLeadership, type Finding } from '@/content-tools/validate'
import { IncidentScenarioSchema, type IncidentLeadership, type IncidentScenario } from '@/domain/content/schema'
import { buildIncidentAttempt, type IncidentAttemptInput } from '@/domain/incident/attempt'
import {
  canSubmitLeadership,
  capText,
  LEADERSHIP_BUDGET_BYTES,
  LEADERSHIP_CAPS,
  leadershipBytes,
  leadershipReducer,
  leadershipRevealed,
  sanitizeLeadership,
  UPDATE_QUESTIONS,
  worstCaseLeadership,
  type LeadershipState,
} from '@/domain/incident/leadership'
import {
  buildPostmortemMarkdown,
  CORE_POSTMORTEM_FIELDS,
  POSTMORTEM_FIELDS,
  POSTMORTEM_RUBRIC,
} from '@/domain/incident/review'
import { scoreIncident } from '@/domain/incident/score'
import { DATA_VERSION, type Snapshot } from '@/domain/persistence/adapter'
import { buildExport, mergeSnapshots, parseImport } from '@/domain/persistence/exportImport'
import { buildEnvelope, readEnvelope } from '@/domain/sync/envelope'
import { mergeSnapshots3 } from '@/domain/sync/merge'
import type { SessionRecord } from '@/domain/types'
import { T0, testContent } from '../helpers'
import v5 from '../fixtures/exports/v5.json'

const content = await testContent()
const pilot = content.incidentById.get('incident-retry-storm-cascade')!
const lead = pilot.leadership!
/** Incidents that carry a leadership block: the pilot, then the new incidents that were written with one. */
const WITH_LEADERSHIP = [
  'incident-retry-storm-cascade',
  'incident-lease-expiry-stale-writer',
  'incident-migration-lock-queue',
  'incident-stale-reads-after-failover',
  'incident-event-schema-semantic-break',
]

/** A complete update for one audience, so the work can be submitted. */
function withUpdate(state: LeadershipState = {}, audience: 'support' | 'engineering' = 'support'): LeadershipState {
  return UPDATE_QUESTIONS.reduce(
    (s, q) => leadershipReducer(s, { type: 'update', audience, field: q.id, value: `${q.label} text` }),
    state,
  )
}

describe('leadership schema', () => {
  it('is present on the pilot and the listed incidents only, and optional', () => {
    expect(lead).toBeDefined()
    expect(
      content.incidents
        .filter((i) => i.leadership)
        .map((i) => i.id)
        .sort(),
    ).toEqual([...WITH_LEADERSHIP].sort())
    const { leadership: _drop, ...without } = pilot
    expect(IncidentScenarioSchema.safeParse(without).success).toBe(true)
  })

  it('rejects empty strings, over-long text and unknown keys', () => {
    const parse = (l: unknown) => IncidentScenarioSchema.safeParse({ ...pilot, leadership: l }).success
    expect(parse(lead)).toBe(true)
    expect(parse({ ...lead, escalation: [{ ...lead.escalation[0]!, when: '   ' }] })).toBe(false)
    expect(parse({ ...lead, escalation: [{ ...lead.escalation[0]!, why: 'x'.repeat(1601) }] })).toBe(false)
    expect(parse({ ...lead, rubric: [{ ...lead.rubric[0]!, criterion: 'x'.repeat(241) }] })).toBe(false)
    expect(parse({ ...lead, extra: true })).toBe(false)
    expect(parse({ ...lead, referenceUpdates: [{ ...lead.referenceUpdates[0]!, audience: 'board' }] })).toBe(false)
  })
})

describe('leadership validator rules', () => {
  const exhibits = new Set(pilot.evidence.map((e) => e.exhibit.id))
  const check = (l: IncidentLeadership): string[] => {
    const out: Finding[] = []
    checkLeadership(pilot.id, l, exhibits, (f) => out.push(f))
    return out.map((f) => f.message)
  }

  it('accepts the pilot', () => {
    expect(check(lead)).toEqual([])
  })

  it('requires the core roles, unique roles and minimum counts', () => {
    expect(check({ ...lead, roles: lead.roles.filter((r) => r.role !== 'incident-commander') })).toContainEqual(
      expect.stringMatching(/"incident-commander" must be described/),
    )
    expect(check({ ...lead, roles: [...lead.roles, lead.roles[0]!] })).toContainEqual(
      expect.stringMatching(/described twice/),
    )
    expect(check({ ...lead, roles: lead.roles.slice(0, 3) })).toContainEqual(expect.stringMatching(/at least 4 roles/))
    expect(check({ ...lead, rubric: lead.rubric.slice(0, 2) })).toContainEqual(
      expect.stringMatching(/at least 4 self-assessment criteria/),
    )
    expect(check({ ...lead, impactData: lead.impactData.slice(0, 1) })).toContainEqual(
      expect.stringMatching(/at least 3 impact facts/),
    )
  })

  it('checks ids, exhibit references, audiences and ranges', () => {
    const fact = { ...lead.impactData[0]!, exhibit: 'no-such-exhibit' }
    expect(check({ ...lead, impactData: [fact, ...lead.impactData.slice(1)] })).toContainEqual(
      expect.stringMatching(/unknown exhibit "no-such-exhibit"/),
    )
    expect(check({ ...lead, rubric: [...lead.rubric, lead.rubric[0]!] })).toContainEqual(
      expect.stringMatching(/duplicate rubric id/),
    )
    expect(check({ ...lead, referenceUpdates: [...lead.referenceUpdates, lead.referenceUpdates[0]!] })).toContainEqual(
      expect.stringMatching(/duplicate reference update id/),
    )
    expect(check({ ...lead, stakeholders: lead.stakeholders.filter((s) => s.audience !== 'support') })).toContainEqual(
      expect.stringMatching(/not a listed stakeholder/),
    )
    const e = lead.referenceImpact.estimates[0]!
    expect(
      check({ ...lead, referenceImpact: { ...lead.referenceImpact, estimates: [{ ...e, low: e.high + 1 }] } }),
    ).toContainEqual(expect.stringMatching(/low value above its high value/))
  })
})

describe('pilot content', () => {
  it('shows the arithmetic of its impact figures, and the figures follow from the cited facts', () => {
    const fact = (id: string) => lead.impactData.find((f) => f.id === id)!.value
    const failed = lead.referenceImpact.estimates.find((e) => e.id === 'failed-cart-requests')!
    expect(Math.round((fact('gateway-error-rate') / 100) * fact('user-rate-normal') * 1020)).toBe(261120)
    expect(fact('cart-failed-calls') * 1020).toBe(416160)
    expect(failed.low).toBe(260000)
    expect(failed.high).toBe(420000)
    expect(failed.arithmetic).toContain('261,120')
    expect(failed.arithmetic).toContain('416,160')
    const share = lead.referenceImpact.estimates.find((e) => e.id === 'failing-share')!
    expect(Math.round((408 / (40 + 72 + 408)) * 100)).toBe(share.high)
  })

  it('keeps the answer key: verdicts, effects, fix qualities and rev are unchanged', () => {
    expect(pilot.rev).toBe(1)
    expect(Object.fromEntries(pilot.hypotheses.map((h) => [h.id, h.verdict]))).toEqual({
      'retry-amplification': 'root',
      'db-switchover': 'contributing',
      'db-degraded': 'wrong',
      'traffic-surge': 'wrong',
      'inventory-regression': 'wrong',
      network: 'wrong',
    })
    expect(Object.fromEntries(pilot.mitigations.map((m) => [m.id, m.effect]))).toEqual({
      'shed-load': 'resolves',
      'disable-retries': 'resolves',
      'scale-inventory': 'neutral',
      'rolling-restart': 'neutral',
      'raise-timeouts': 'harmful',
      'fail-back': 'harmful',
    })
    expect(Object.fromEntries(pilot.fixes.map((f) => [f.id, f.quality]))).toEqual({
      'retry-budget-one-layer': 'root',
      'deadline-propagation': 'defense',
      'circuit-breakers': 'defense',
      'server-load-shedding': 'defense',
      autoscale: 'cosmetic',
      'more-retries': 'harmful',
    })
    expect(pilot.review).toMatchObject({ status: 'reviewed', on: '2026-12-12', by: 'second-model' })
    expect(pilot.review.limitations).toMatch(/not evidence of professional leadership/)
  })
})

describe('leadership state: reducer and caps', () => {
  it('caps every text field and every list', () => {
    let s: LeadershipState = {}
    s = leadershipReducer(s, { type: 'escalation', value: 'e'.repeat(10_000) })
    s = leadershipReducer(s, { type: 'role', role: 'scribe', field: 'who', value: 'w'.repeat(500) })
    s = leadershipReducer(s, { type: 'impact', field: 'assumptions', value: 'a'.repeat(9_000) })
    s = leadershipReducer(s, { type: 'update', audience: 'support', field: 'impact', value: 'i'.repeat(5_000) })
    expect(s.escalation).toHaveLength(LEADERSHIP_CAPS.longText)
    expect(s.roles?.scribe?.who).toHaveLength(LEADERSHIP_CAPS.short)
    expect(s.impact?.assumptions).toHaveLength(LEADERSHIP_CAPS.longText)
    expect(s.updates?.support?.impact).toHaveLength(LEADERSHIP_CAPS.text)
    for (let i = 0; i < 20; i++) {
      s = leadershipReducer(s, { type: 'add-decision', id: `d-${i}` })
      s = leadershipReducer(s, { type: 'add-follow-up', id: `f-${i}` })
    }
    expect(s.decisions).toHaveLength(LEADERSHIP_CAPS.list)
    expect(s.followUps).toHaveLength(LEADERSHIP_CAPS.list)
    s = leadershipReducer(s, { type: 'decision', id: 'd-0', field: 'risk', value: 'r'.repeat(2_000) })
    expect(s.decisions![0]!.risk).toHaveLength(LEADERSHIP_CAPS.text)
    s = leadershipReducer(s, { type: 'remove-decision', id: 'd-0' })
    expect(s.decisions).toHaveLength(LEADERSHIP_CAPS.list - 1)
    for (let i = 0; i < 20; i++) s = leadershipReducer(s, { type: 'tick', id: `c-${i}`, checked: true })
    expect(Object.keys(s.rubric!)).toHaveLength(LEADERSHIP_CAPS.list)
  })

  it('removes control characters and unpaired surrogates, and never splits a pair', () => {
    expect(capText('a\u0000b\u0007c\td\ne\u007f', 100)).toBe('abc\td\ne')
    expect(capText('x\ud800y\udc00z', 100)).toBe('xyz')
    expect(capText('ab\u{1f600}', 3)).toBe('ab')
    expect(capText(42, 10)).toBeUndefined()
  })

  it('submits only with one update that answers all six questions, and only once', () => {
    const partial = leadershipReducer({}, { type: 'update', audience: 'support', field: 'impact', value: 'x' })
    expect(canSubmitLeadership(partial)).toBe(false)
    expect(leadershipReducer(partial, { type: 'submit', at: 5 }).submittedAt).toBeUndefined()
    const done = leadershipReducer(withUpdate(), { type: 'submit', at: 5 })
    expect(done.submittedAt).toBe(5)
    expect(leadershipReducer(done, { type: 'submit', at: 9 }).submittedAt).toBe(5)
  })

  it('reveals references only after submission, and only in the debrief', () => {
    const done = leadershipReducer(withUpdate(), { type: 'submit', at: 5 })
    expect(leadershipRevealed(withUpdate(), 'debrief')).toBe(false)
    expect(leadershipRevealed(done, 'investigate')).toBe(false)
    expect(leadershipRevealed(done, 'diagnose')).toBe(false)
    expect(leadershipRevealed(done, 'recover')).toBe(false)
    expect(leadershipRevealed(done, 'debrief')).toBe(true)
  })

  it('reads old sessions without the key, and cuts foreign or oversized data', () => {
    expect(sanitizeLeadership(undefined)).toEqual({})
    expect(sanitizeLeadership('nonsense')).toEqual({})
    const raw = {
      escalation: 'e'.repeat(9_000),
      decisions: Array.from({ length: 30 }, (_, i) => ({ id: `d-${i}`, decision: 'x', junk: 1 })),
      updates: { support: { impact: 3, actions: 'ok' }, board: { impact: 'x' } },
      roles: { scribe: { who: 'me' }, captain: { who: 'x' } },
      rubric: { 'a-b': true, 'Not An Id': true, c: 'yes' },
      submittedAt: 'now',
      other: 1,
    }
    const s = sanitizeLeadership(raw)
    expect(s.escalation).toHaveLength(LEADERSHIP_CAPS.longText)
    expect(s.decisions).toHaveLength(LEADERSHIP_CAPS.list)
    expect(s.decisions![0]).toEqual({ id: 'd-0', decision: 'x' })
    expect(s.updates).toEqual({ support: { actions: 'ok' } })
    expect(s.roles).toEqual({ scribe: { who: 'me' } })
    expect(s.rubric).toEqual({ 'a-b': true })
    expect(s).not.toHaveProperty('submittedAt')
    expect(s).not.toHaveProperty('other')
  })

  it('keeps updates only for the audiences the incident lists', () => {
    const audiences = lead.stakeholders.map((x) => x.audience)
    expect(audiences).not.toContain('customer-success')
    const raw = { updates: { support: { impact: 'a' }, 'customer-success': { impact: 'b' } } }
    expect(sanitizeLeadership(raw, audiences).updates).toEqual({ support: { impact: 'a' } })
    const refused = leadershipReducer(
      {},
      { type: 'update', audience: 'customer-success', field: 'impact', value: 'x' },
      audiences,
    )
    expect(refused).toEqual({})
  })

  it('bounds one run by the 64 KiB budget, which is tighter than the field caps', () => {
    const worst = worstCaseLeadership()
    // Recorded in docs/verification/part7b/leadership-persistence.md.
    expect(leadershipBytes(worst)).toBe(128_937)
    const read = sanitizeLeadership(worst)
    expect(leadershipBytes(read)).toBeLessThanOrEqual(LEADERSHIP_BUDGET_BYTES)
    expect(leadershipBytes(read)).toBeGreaterThan(LEADERSHIP_BUDGET_BYTES - 16)
    expect(read.roles).toEqual(worst.roles)
    expect(read.submittedAt).toBe(worst.submittedAt)
  })

  it('cuts an edit that would exceed the budget to what still fits, and refuses new entries', () => {
    const full = sanitizeLeadership(worstCaseLeadership())
    const emptied = leadershipReducer(full, { type: 'escalation', value: '' })
    const room = LEADERSHIP_BUDGET_BYTES - leadershipBytes(emptied)
    expect(room).toBeGreaterThan(0)
    const next = leadershipReducer(emptied, { type: 'escalation', value: 'abc'.repeat(LEADERSHIP_CAPS.longText) })
    expect(leadershipBytes(next)).toBeLessThanOrEqual(LEADERSHIP_BUDGET_BYTES)
    expect(next.escalation!.length).toBeGreaterThan(0)
    expect(next.escalation!.length).toBeLessThanOrEqual(room)
    const tight = leadershipReducer(next, { type: 'escalation', value: next.escalation! + '中'.repeat(100) })
    expect(leadershipBytes(tight)).toBeLessThanOrEqual(LEADERSHIP_BUDGET_BYTES)
    const fewer = leadershipReducer(full, { type: 'remove-decision', id: full.decisions![0]!.id })
    const atBudget = leadershipReducer(fewer, { type: 'escalation', value: '中'.repeat(LEADERSHIP_CAPS.longText) })
    expect(leadershipReducer(atBudget, { type: 'add-decision', id: 'new-one' })).toBe(atBudget)
  })
})

describe('leadership never reaches the score or the attempt', () => {
  const st: IncidentAttemptInput = {
    steps: ['deploys', 'request-rates', 'retry-metrics', 'client-config'],
    hypothesisId: 'retry-amplification',
    mitigationIds: ['shed-load'],
    fixIds: ['retry-budget-one-layer', 'deadline-propagation'],
    hypothesisText: 'Retries in three layers multiply the load.',
    recovered: 'yes',
    rootCauseGone: 'no',
    confidence: 'knew',
  }
  const leadership = leadershipReducer(withUpdate(worstCaseLeadership()), { type: 'tick', id: 'x', checked: true })
  const session: Pick<SessionRecord, 'id' | 'startedAt'> = { id: 'ses-lead', startedAt: T0 }
  const at = { attemptId: 'att-lead', time: T0 + 60_000, activeMs: 60_000 }

  it('gives an identical score and attempt with and without leadership input', () => {
    const withLead = { ...st, leadership, postmortem: { summary: 'x' } } as IncidentAttemptInput
    expect(scoreIncident(pilot, withLead)).toEqual(scoreIncident(pilot, st))
    const a = buildIncidentAttempt(pilot, session, st, at)
    const b = buildIncidentAttempt(pilot, session, withLead, at)
    expect(b).toEqual(a)
    expect(JSON.stringify(b)).not.toContain('leadership')
    expect(Object.keys(a.response as object).sort()).toEqual(
      [
        'fixIds',
        'hypothesisId',
        'hypothesisText',
        'mitigationIds',
        'notebook',
        'recovered',
        'rootCauseGone',
        'startersShown',
        'steps',
      ].sort(),
    )
  })

  it('pins the attempt to the fields it had before Part 7B', () => {
    const withLead = { ...st, leadership, postmortem: { trigger: 'x' } } as IncidentAttemptInput
    expect(buildIncidentAttempt(pilot, session, withLead, at)).toStrictEqual({
      id: 'att-lead',
      itemId: 'incident-retry-storm-cascade',
      itemKind: 'incident',
      itemRev: 1,
      module: 'distributed-systems',
      subtopic: 'resilience',
      difficulty: 'expert',
      sessionId: 'ses-lead',
      mode: 'incident',
      startedAt: T0,
      answeredAt: T0 + 60_000,
      feedbackAt: T0 + 60_000,
      activeMs: 60_000,
      response: {
        steps: ['deploys', 'request-rates', 'retry-metrics', 'client-config'],
        hypothesisId: 'retry-amplification',
        mitigationIds: ['shed-load'],
        fixIds: ['retry-budget-one-layer', 'deadline-propagation'],
        hypothesisText: 'Retries in three layers multiply the load.',
        notebook: {
          hypotheses: 0,
          byStatus: { unexplored: 0, plausible: 0, supported: 0, weakened: 0, rejected: 0, confirmed: 0 },
          revised: 0,
          citedEvidence: 0,
        },
        recovered: 'yes',
        rootCauseGone: 'no',
        startersShown: false,
      },
      grading: { kind: 'blended', raw: 0.92, correct: true },
      confidence: 'knew',
      hintsUsed: 0,
      revealed: false,
    })
  })
})

describe('postmortem: extended fields and export', () => {
  it('keeps the fourteen existing ids, adds optional causal-analysis fields and self-review criteria', () => {
    expect(CORE_POSTMORTEM_FIELDS.map((f) => f.id)).toEqual([
      'summary',
      'timeline',
      'impact',
      'rootCause',
      'contributing',
      'detection',
      'mitigation',
      'recovery',
      'wentWell',
      'wentPoorly',
      'corrective',
      'preventive',
      'monitoring',
      'followUp',
    ])
    const optional = POSTMORTEM_FIELDS.filter((f) => !CORE_POSTMORTEM_FIELDS.some((c) => c.id === f.id)).map(
      (f) => f.id,
    )
    expect(optional.sort()).toEqual(
      [
        'context',
        'detectionDelay',
        'mechanism',
        'missingSafeguards',
        'mitigationDelay',
        'trigger',
        'uncertainty',
      ].sort(),
    )
    for (const id of ['blameless', 'system', 'impact', 'actions', 'detection'])
      expect(POSTMORTEM_RUBRIC.some((c) => c.id === id)).toBe(true)
    for (const id of ['evidence', 'causal', 'mitigation', 'recovery', 'communication', 'uncertainty'])
      expect(POSTMORTEM_RUBRIC.some((c) => c.id === id)).toBe(true)
  })

  it('renders a postmortem saved before Part 7B exactly as before', () => {
    const old = { summary: 'Checkout failed.', rootCause: 'Retries.', followUp: 'Check in a week.' }
    const md = buildPostmortemMarkdown(pilot, old, new Date('2026-12-08T09:00:00Z'))
    expect(md.match(/^## /gm)).toHaveLength(14)
    expect(md).toContain('## Incident summary\n\nCheckout failed.')
    expect(md).toContain('## Follow-up verification\n\nCheck in a week.')
    expect(md).not.toContain('## Trigger')
    expect(md).not.toContain('Leadership rehearsal')
  })

  it('exports the optional fields when written, and the leadership work', () => {
    let leadership = withUpdate({}, 'support')
    leadership = leadershipReducer(leadership, { type: 'role', role: 'incident-commander', field: 'who', value: 'Ana' })
    leadership = leadershipReducer(leadership, { type: 'impact', field: 'low', value: '260000' })
    leadership = leadershipReducer(leadership, { type: 'add-decision', id: 'd-1' })
    leadership = leadershipReducer(leadership, {
      type: 'decision',
      id: 'd-1',
      field: 'decision',
      value: 'Shed load at the gateway',
    })
    leadership = leadershipReducer(leadership, { type: 'add-follow-up', id: 'f-1' })
    leadership = leadershipReducer(leadership, { type: 'follow-up', id: 'f-1', field: 'action', value: 'Retry budget' })
    leadership = leadershipReducer(leadership, { type: 'submit', at: 1 })
    leadership = leadershipReducer(leadership, { type: 'tick', id: lead.rubric[0]!.id, checked: true })
    const md = buildPostmortemMarkdown(
      pilot,
      { trigger: 'A 38-second switchover.', uncertainty: 'Whether orders were duplicated.' },
      new Date('2026-12-12T09:00:00Z'),
      leadership,
    )
    expect(md).toContain('## Trigger\n\nA 38-second switchover.')
    expect(md).toContain('## Uncertainty\n\nWhether orders were duplicated.')
    expect(md).not.toContain('## Mechanism')
    expect(md).toContain('## Leadership rehearsal')
    expect(md).toContain('not evidence of professional incident leadership')
    expect(md).toContain('- **Incident commander:** Ana')
    expect(md).toContain('### Update for support')
    expect(md).toContain('- **What happened:** What happened text')
    expect(md).toContain('Shed load at the gateway')
    expect(md).toContain('Retry budget (owner: unassigned)')
    expect(md).toContain(`- [x] ${lead.rubric[0]!.criterion}`)
  })
})

describe('persistence carries the leadership key unchanged', () => {
  const leadership = leadershipReducer(withUpdate(), { type: 'submit', at: T0 })
  const snapshot = (): Snapshot => {
    const s = structuredClone(parseImport(JSON.stringify(v5)).snapshot)
    s.sessions.push({
      id: 'ses-leadership',
      mode: 'incident',
      status: 'active',
      seed: 'seed',
      title: pilot.title,
      config: { feedback: 'delayed', shuffleOptions: true, hintsAllowed: false, summary: 'Incident', params: {} },
      itemIds: [pilot.id],
      cursor: 0,
      answers: {},
      state: { phase: 'recover', steps: [], leadership },
      startedAt: T0,
      updatedAt: T0 + 1,
    })
    return s
  }
  const stateOf = (s: Snapshot) => s.sessions.find((x) => x.id === 'ses-leadership')?.state?.leadership

  it('through export and import', () => {
    const file = buildExport(snapshot(), '3.2.0', new Date(T0))
    expect(stateOf(parseImport(JSON.stringify(file)).snapshot)).toEqual(leadership)
  })

  it('through the import merge and the three-way sync merge', () => {
    const empty = structuredClone(parseImport(JSON.stringify(v5)).snapshot)
    expect(stateOf(mergeSnapshots(empty, snapshot()))).toEqual(leadership)
    expect(stateOf(mergeSnapshots(snapshot(), empty))).toEqual(leadership)
    const r = mergeSnapshots3({ base: empty, local: snapshot(), remote: empty })
    expect(r.conflicts).toEqual([])
    expect(stateOf(r.snapshot)).toEqual(leadership)
  })

  it('through the cloud envelope, without changing the format or the data version', () => {
    const env = buildEnvelope(snapshot(), [])
    expect(env.dataVersion).toBe(DATA_VERSION)
    const read = readEnvelope(JSON.parse(JSON.stringify(env)))
    expect(read.ok && stateOf(read.snapshot)).toEqual(leadership)
  })
})

describe('content without a leadership block', () => {
  it('leaves every other incident unchanged in shape', () => {
    const others: IncidentScenario[] = content.incidents.filter((i) => !WITH_LEADERSHIP.includes(i.id))
    for (const inc of others) expect(inc.leadership).toBeUndefined()
  })
})
