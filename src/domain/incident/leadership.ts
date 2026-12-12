/**
 * The learner's leadership rehearsal for an incident: their own role plan, impact estimate,
 * decision log, stakeholder updates, escalation note and follow-up actions, plus the criteria
 * they ticked after seeing the references.
 *
 * Stored in the incident session state under `leadership`, so export, import, merge and the cloud
 * snapshot carry it with the rest of the run. It is self-assessed rehearsal: nothing here reaches
 * the incident score, the attempt, confidence, mastery or the planner.
 *
 * Every text field and every list is capped, and the whole value has a budget of 64 KiB per run,
 * so that one run adds a bounded number of bytes (docs/verification/part7b/leadership-persistence.md).
 *
 * The format is closed: `sanitizeLeadership` keeps only the fields below and drops any other key.
 * A future version that adds fields must first change it to preserve unknown keys, or an older
 * copy of the app reading newer data would silently remove them.
 */
import {
  INCIDENT_ROLES,
  STAKEHOLDER_AUDIENCES,
  type IncidentRole,
  type IncidentScenario,
  type StakeholderAudience,
} from '@/domain/content/schema'

export const LEADERSHIP_CAPS = {
  /** Escalation note and impact assumptions. */
  longText: 2000,
  /** Answers to one update question, decisions, alternatives, risks, actions, role tasks. */
  text: 500,
  /** Names, owners, times, units and range ends. */
  short: 120,
  /** Decision log entries, follow-up actions and ticked criteria. */
  list: 8,
  /** Length of an id (decision, follow-up or rubric criterion). */
  id: 64,
} as const

/** The most UTF-8 bytes the `leadership` key may add to one run's session (see `leadershipBytes`). */
export const LEADERSHIP_BUDGET_BYTES = 64 * 1024

export const UPDATE_QUESTIONS = [
  { id: 'whatHappened', label: 'What happened', hint: 'In terms this audience understands.' },
  { id: 'impact', label: 'Impact', hint: 'Who is affected, how badly, since when.' },
  { id: 'currentState', label: 'Current state', hint: 'Getting worse, stable or recovering.' },
  { id: 'actions', label: 'What we are doing', hint: 'The current action and why.' },
  { id: 'nextUpdate', label: 'Next update', hint: 'A time, even when nothing changes.' },
  { id: 'unknowns', label: 'What we do not know yet', hint: 'Open questions, stated plainly.' },
] as const
export type UpdateQuestion = (typeof UPDATE_QUESTIONS)[number]['id']
export type StakeholderUpdate = { [K in UpdateQuestion]?: string | undefined }

export interface RolePlan {
  who?: string | undefined
  task?: string | undefined
}
export interface ImpactEstimate {
  metric?: string | undefined
  low?: string | undefined
  high?: string | undefined
  unit?: string | undefined
  assumptions?: string | undefined
}
export interface DecisionEntry {
  id: string
  at?: string | undefined
  decision?: string | undefined
  alternatives?: string | undefined
  risk?: string | undefined
}
export interface FollowUpAction {
  id: string
  action?: string | undefined
  owner?: string | undefined
}

export interface LeadershipState {
  roles?: Partial<Record<IncidentRole, RolePlan>> | undefined
  impact?: ImpactEstimate | undefined
  decisions?: DecisionEntry[] | undefined
  updates?: Partial<Record<StakeholderAudience, StakeholderUpdate>> | undefined
  escalation?: string | undefined
  followUps?: FollowUpAction[] | undefined
  /** When the learner submitted their own work; the references are shown from then on. */
  submittedAt?: number | undefined
  /** Self-assessment against the incident's leadership rubric. Stored, never scored. */
  rubric?: Record<string, boolean> | undefined
}

export const ROLE_LABEL: Record<IncidentRole, string> = {
  'incident-commander': 'Incident commander',
  'operations-lead': 'Operations (technical) lead',
  'communications-lead': 'Communications lead',
  scribe: 'Scribe',
  'subject-matter-expert': 'Subject-matter experts',
  'business-owner': 'Business owner',
}
export const AUDIENCE_LABEL: Record<StakeholderAudience, string> = {
  engineering: 'Engineering',
  support: 'Support',
  'customer-success': 'Customer success',
  product: 'Product',
  executives: 'Executives',
  customers: 'External customers',
}

// ---------------------------------------------------------------------------
// Sanitising: every value read or written goes through these, so caps always hold.
// ---------------------------------------------------------------------------

/**
 * Removes C0 control characters other than tab and line feed, DEL, and unpaired UTF-16 surrogates.
 * They have no place in typed prose, and removing them keeps the JSON size at most 3 bytes per
 * character (a control character would be written as a 6-byte escape).
 */
function stripUnsafe(s: string): string {
  let out = ''
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    if ((c < 32 && c !== 9 && c !== 10) || c === 127) continue
    if (c >= 0xd800 && c <= 0xdbff) {
      const next = s.charCodeAt(i + 1)
      if (next >= 0xdc00 && next <= 0xdfff) {
        out += s[i]! + s[i + 1]!
        i++
      }
      continue
    }
    if (c >= 0xdc00 && c <= 0xdfff) continue
    out += s[i]!
  }
  return out
}

/** Removes unsafe characters and cuts to `max` UTF-16 code units without splitting a surrogate pair. */
export function capText(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined
  let s = stripUnsafe(value)
  if (s.length > max) {
    s = s.slice(0, max)
    if (/[\uD800-\uDBFF]$/.test(s)) s = s.slice(0, -1)
  }
  return s
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const ID = /^[a-z0-9][a-z0-9-]*$/

function capId(value: unknown): string | undefined {
  return typeof value === 'string' && value.length <= LEADERSHIP_CAPS.id && ID.test(value) ? value : undefined
}

/** Copies the listed keys, capped; drops anything else and every empty result. */
function pick<K extends string>(raw: unknown, caps: Record<K, number>): Partial<Record<K, string>> | undefined {
  if (!isObj(raw)) return undefined
  const out: Partial<Record<K, string>> = {}
  for (const key of Object.keys(caps) as K[]) {
    const v = capText(raw[key], caps[key])
    if (v !== undefined) out[key] = v
  }
  return Object.keys(out).length ? out : undefined
}

const C = LEADERSHIP_CAPS
const ROLE_CAPS = { who: C.short, task: C.text }
const IMPACT_CAPS = { metric: C.short, low: C.short, high: C.short, unit: C.short, assumptions: C.longText }
const DECISION_CAPS = { at: C.short, decision: C.text, alternatives: C.text, risk: C.text }
const FOLLOW_UP_CAPS = { action: C.text, owner: C.short }
const UPDATE_CAPS: Record<UpdateQuestion, number> = {
  whatHappened: C.text,
  impact: C.text,
  currentState: C.text,
  actions: C.text,
  nextUpdate: C.short,
  unknowns: C.text,
}

function sanitizeList<T extends { id: string }>(raw: unknown, caps: Record<string, number>): T[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const out: T[] = []
  const seen = new Set<string>()
  for (const entry of raw) {
    if (out.length >= C.list) break
    if (!isObj(entry)) continue
    const id = capId(entry.id)
    if (!id || seen.has(id)) continue
    seen.add(id)
    out.push({ id, ...pick(entry, caps) } as T)
  }
  return out
}

/**
 * Reads leadership state from a saved session. Anything that does not fit the shape or the caps is
 * cut or dropped, so data from an old session, an import or another device never breaks the panel.
 * A session without the key gives an empty state.
 */
export function sanitizeLeadership(
  raw: unknown,
  /** Audiences the incident lists; updates for any other audience are dropped. */
  audiences: readonly StakeholderAudience[] = STAKEHOLDER_AUDIENCES,
): LeadershipState {
  if (!isObj(raw)) return {}
  const out: LeadershipState = {}
  if (isObj(raw.roles)) {
    const roles: Partial<Record<IncidentRole, RolePlan>> = {}
    for (const r of INCIDENT_ROLES) {
      const v = pick(raw.roles[r], ROLE_CAPS)
      if (v) roles[r] = v
    }
    out.roles = roles
  }
  const impact = pick(raw.impact, IMPACT_CAPS)
  if (impact) out.impact = impact
  const decisions = sanitizeList<DecisionEntry>(raw.decisions, DECISION_CAPS)
  if (decisions) out.decisions = decisions
  if (isObj(raw.updates)) {
    const updates: Partial<Record<StakeholderAudience, StakeholderUpdate>> = {}
    for (const a of STAKEHOLDER_AUDIENCES) {
      if (!audiences.includes(a)) continue
      const v = pick(raw.updates[a], UPDATE_CAPS)
      if (v) updates[a] = v
    }
    out.updates = updates
  }
  const escalation = capText(raw.escalation, C.longText)
  if (escalation !== undefined) out.escalation = escalation
  const followUps = sanitizeList<FollowUpAction>(raw.followUps, FOLLOW_UP_CAPS)
  if (followUps) out.followUps = followUps
  if (typeof raw.submittedAt === 'number' && Number.isFinite(raw.submittedAt)) out.submittedAt = raw.submittedAt
  if (isObj(raw.rubric)) {
    const rubric: Record<string, boolean> = {}
    for (const [k, v] of Object.entries(raw.rubric)) {
      if (Object.keys(rubric).length >= C.list) break
      const id = capId(k)
      if (id && typeof v === 'boolean') rubric[id] = v
    }
    out.rubric = rubric
  }
  return fitBudget(out)
}

/** Every string field of a state, in display order, as get and set pairs. */
function stringSlots(state: LeadershipState): { get: () => string; set: (v: string) => void }[] {
  const slots: { get: () => string; set: (v: string) => void }[] = []
  const walk = (node: unknown) => {
    if (Array.isArray(node)) node.forEach(walk)
    else if (isObj(node))
      for (const key of Object.keys(node)) {
        if (key === 'id' || key === 'rubric') continue
        const v = node[key]
        if (typeof v === 'string') slots.push({ get: () => node[key] as string, set: (x) => (node[key] = x) })
        else walk(v)
      }
  }
  walk(state)
  return slots
}

/** The longest prefix of `value` (within `max`) for which `fits` holds, by binary search. */
function longestFitting(value: string, fits: (v: string) => boolean): string {
  if (fits(value)) return value
  let lo = 0
  let hi = value.length
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2)
    if (fits(capText(value, mid)!)) lo = mid
    else hi = mid - 1
  }
  return capText(value, lo)!
}

const withinBudget = (state: LeadershipState) => leadershipBytes(state) <= LEADERSHIP_BUDGET_BYTES

/** Cuts text from the last fields first until the state fits the per-run budget. */
function fitBudget(state: LeadershipState): LeadershipState {
  if (withinBudget(state)) return state
  const copy = structuredClone(state)
  const slots = stringSlots(copy)
  for (let i = slots.length - 1; i >= 0 && !withinBudget(copy); i--) {
    const slot = slots[i]!
    slot.set(
      longestFitting(slot.get(), (v) => {
        slot.set(v)
        return withinBudget(copy)
      }),
    )
  }
  return copy
}

// ---------------------------------------------------------------------------
// Reducer
// ---------------------------------------------------------------------------

export type LeadershipAction =
  | { type: 'role'; role: IncidentRole; field: keyof RolePlan; value: string }
  | { type: 'impact'; field: keyof ImpactEstimate; value: string }
  | { type: 'add-decision'; id: string }
  | { type: 'decision'; id: string; field: Exclude<keyof DecisionEntry, 'id'>; value: string }
  | { type: 'remove-decision'; id: string }
  | { type: 'update'; audience: StakeholderAudience; field: UpdateQuestion; value: string }
  | { type: 'escalation'; value: string }
  | { type: 'add-follow-up'; id: string }
  | { type: 'follow-up'; id: string; field: Exclude<keyof FollowUpAction, 'id'>; value: string }
  | { type: 'remove-follow-up'; id: string }
  | { type: 'submit'; at: number }
  | { type: 'tick'; id: string; checked: boolean }

/**
 * Applies one edit. Pure; the result always satisfies the caps and the per-run budget. An edit
 * that would exceed the budget is cut to what still fits (text) or refused (new entries).
 * With `audiences`, updates for an audience the incident does not list are refused.
 */
export function leadershipReducer(
  state: LeadershipState,
  action: LeadershipAction,
  audiences: readonly StakeholderAudience[] = STAKEHOLDER_AUDIENCES,
): LeadershipState {
  if (action.type === 'update' && !audiences.includes(action.audience)) return state
  const next = applyAction(state, action)
  if (next === state || withinBudget(next)) return next
  if ('value' in action) {
    const value = longestFitting(action.value, (v) => withinBudget(applyAction(state, { ...action, value: v })))
    const cut = applyAction(state, { ...action, value })
    if (withinBudget(cut)) return cut
  }
  return state
}

function applyAction(state: LeadershipState, action: LeadershipAction): LeadershipState {
  switch (action.type) {
    case 'role': {
      const roles = { ...state.roles }
      roles[action.role] = { ...roles[action.role], [action.field]: capText(action.value, ROLE_CAPS[action.field]) }
      return { ...state, roles }
    }
    case 'impact':
      return {
        ...state,
        impact: { ...state.impact, [action.field]: capText(action.value, IMPACT_CAPS[action.field]) },
      }
    case 'add-decision': {
      const list = state.decisions ?? []
      const id = capId(action.id)
      if (!id || list.length >= C.list || list.some((d) => d.id === id)) return state
      return { ...state, decisions: [...list, { id }] }
    }
    case 'decision':
      return {
        ...state,
        decisions: (state.decisions ?? []).map((d) =>
          d.id === action.id ? { ...d, [action.field]: capText(action.value, DECISION_CAPS[action.field]) } : d,
        ),
      }
    case 'remove-decision':
      return { ...state, decisions: (state.decisions ?? []).filter((d) => d.id !== action.id) }
    case 'update': {
      const updates = { ...state.updates }
      updates[action.audience] = {
        ...updates[action.audience],
        [action.field]: capText(action.value, UPDATE_CAPS[action.field]),
      }
      return { ...state, updates }
    }
    case 'escalation':
      return { ...state, escalation: capText(action.value, C.longText) }
    case 'add-follow-up': {
      const list = state.followUps ?? []
      const id = capId(action.id)
      if (!id || list.length >= C.list || list.some((f) => f.id === id)) return state
      return { ...state, followUps: [...list, { id }] }
    }
    case 'follow-up':
      return {
        ...state,
        followUps: (state.followUps ?? []).map((f) =>
          f.id === action.id ? { ...f, [action.field]: capText(action.value, FOLLOW_UP_CAPS[action.field]) } : f,
        ),
      }
    case 'remove-follow-up':
      return { ...state, followUps: (state.followUps ?? []).filter((f) => f.id !== action.id) }
    case 'submit':
      return state.submittedAt !== undefined || !canSubmitLeadership(state)
        ? state
        : { ...state, submittedAt: action.at }
    case 'tick': {
      const id = capId(action.id)
      if (!id) return state
      const rubric = { ...state.rubric }
      if (!(id in rubric) && Object.keys(rubric).length >= C.list) return state
      rubric[id] = action.checked
      return { ...state, rubric }
    }
  }
}

const filled = (s: string | undefined) => Boolean(s?.trim())

/** Audiences whose update answers all six questions. */
export function completeUpdates(state: LeadershipState): StakeholderAudience[] {
  return STAKEHOLDER_AUDIENCES.filter((a) => UPDATE_QUESTIONS.every((q) => filled(state.updates?.[a]?.[q.id])))
}

/** The learner may submit once at least one stakeholder update answers all six questions. */
export function canSubmitLeadership(state: LeadershipState): boolean {
  return completeUpdates(state).length > 0
}

/**
 * The panel exists only in the debrief, after the attempt is recorded, because its briefing and
 * references discuss the cause and the fixes. References need the learner's own submission too.
 */
export function leadershipRevealed(state: LeadershipState, phase: string): boolean {
  return state.submittedAt !== undefined && phase === 'debrief'
}

export function hasLeadershipWork(state: LeadershipState): boolean {
  return (
    Object.values(state.roles ?? {}).some((r) => filled(r?.who) || filled(r?.task)) ||
    Object.values(state.impact ?? {}).some(filled) ||
    (state.decisions ?? []).some((d) => filled(d.decision) || filled(d.alternatives) || filled(d.risk)) ||
    Object.values(state.updates ?? {}).some((u) => Object.values(u ?? {}).some(filled)) ||
    filled(state.escalation) ||
    (state.followUps ?? []).some((f) => filled(f.action) || filled(f.owner))
  )
}

// ---------------------------------------------------------------------------
// Markdown, appended to the postmortem export
// ---------------------------------------------------------------------------

const block = (s: string | undefined) => s?.trim() || '_Not written._'

export function leadershipMarkdown(scenario: IncidentScenario, raw: LeadershipState | undefined): string[] {
  const state = sanitizeLeadership(raw, scenario.leadership?.stakeholders.map((x) => x.audience) ?? [])
  if (!hasLeadershipWork(state)) return []
  const lines = [
    '## Leadership rehearsal',
    '',
    'Optional rehearsal, self-assessed and not scored. It is practice, not evidence of professional incident leadership.',
    '',
  ]
  const roles = INCIDENT_ROLES.filter((r) => filled(state.roles?.[r]?.who) || filled(state.roles?.[r]?.task))
  if (roles.length) {
    lines.push('### Roles', '')
    for (const r of roles) {
      const p = state.roles![r]!
      lines.push(
        `- **${ROLE_LABEL[r]}:** ${p.who?.trim() || 'unassigned'}${filled(p.task) ? `. ${p.task!.trim()}` : ''}`,
      )
    }
    lines.push('')
  }
  const im = state.impact
  if (im && Object.values(im).some(filled)) {
    lines.push('### Impact estimate', '')
    lines.push(
      `${im.metric?.trim() || 'Impact'}: ${im.low?.trim() || '?'} to ${im.high?.trim() || '?'} ${im.unit?.trim() ?? ''}`.trimEnd(),
      '',
    )
    if (filled(im.assumptions)) lines.push(`Assumptions: ${im.assumptions!.trim()}`, '')
  }
  const decisions = (state.decisions ?? []).filter((d) => filled(d.decision))
  if (decisions.length) {
    lines.push('### Decision log', '')
    for (const d of decisions) {
      lines.push(`- **${d.at?.trim() || 'time not noted'}:** ${d.decision!.trim()}`)
      if (filled(d.alternatives)) lines.push(`  - Alternatives considered: ${d.alternatives!.trim()}`)
      if (filled(d.risk)) lines.push(`  - Risk: ${d.risk!.trim()}`)
    }
    lines.push('')
  }
  for (const a of STAKEHOLDER_AUDIENCES) {
    const u = state.updates?.[a]
    if (!u || !Object.values(u).some(filled)) continue
    lines.push(`### Update for ${AUDIENCE_LABEL[a].toLowerCase()}`, '')
    for (const q of UPDATE_QUESTIONS) lines.push(`- **${q.label}:** ${block(u[q.id])}`)
    lines.push('')
  }
  if (filled(state.escalation)) lines.push('### Escalation', '', state.escalation!.trim(), '')
  const follow = (state.followUps ?? []).filter((f) => filled(f.action))
  if (follow.length) {
    lines.push('### Follow-up actions', '')
    for (const f of follow) lines.push(`- ${f.action!.trim()} (owner: ${f.owner?.trim() || 'unassigned'})`)
    lines.push('')
  }
  const rubric = scenario.leadership?.rubric ?? []
  if (state.submittedAt !== undefined && rubric.length) {
    lines.push('### Self-assessment', '')
    for (const c of rubric) lines.push(`- [${state.rubric?.[c.id] ? 'x' : ' '}] ${c.criterion}`)
    lines.push('')
  }
  return lines
}

// ---------------------------------------------------------------------------
// Worst case, for the persistence record
// ---------------------------------------------------------------------------

/**
 * The largest state the field and list caps alone would allow: every list full, every text field
 * at its cap, every character one that costs 3 bytes in UTF-8 JSON (any BMP character from U+0800
 * up), updates for all six audiences. The per-run budget then cuts it to LEADERSHIP_BUDGET_BYTES.
 */
export function worstCaseLeadership(): LeadershipState {
  const fill = (n: number) => '中'.repeat(n)
  const fillAll = <K extends string>(caps: Record<K, number>) =>
    Object.fromEntries(Object.entries(caps).map(([k, n]) => [k, fill(n as number)])) as Record<K, string>
  const id = (prefix: string, i: number) => `${prefix}-${i}`.padEnd(C.id, 'x')
  return {
    roles: Object.fromEntries(INCIDENT_ROLES.map((r) => [r, fillAll(ROLE_CAPS)])),
    impact: fillAll(IMPACT_CAPS),
    decisions: Array.from({ length: C.list }, (_, i) => ({ id: id('decision', i), ...fillAll(DECISION_CAPS) })),
    updates: Object.fromEntries(STAKEHOLDER_AUDIENCES.map((a) => [a, fillAll(UPDATE_CAPS)])),
    escalation: fill(C.longText),
    followUps: Array.from({ length: C.list }, (_, i) => ({ id: id('follow-up', i), ...fillAll(FOLLOW_UP_CAPS) })),
    submittedAt: Number.MAX_SAFE_INTEGER,
    rubric: Object.fromEntries(Array.from({ length: C.list }, (_, i) => [id('criterion', i), false])),
  }
}

/** UTF-8 bytes the `leadership` key adds to a session's JSON, including `,"leadership":`. */
export function leadershipBytes(state: LeadershipState): number {
  return new TextEncoder().encode(`,"leadership":${JSON.stringify(state)}`).length
}
