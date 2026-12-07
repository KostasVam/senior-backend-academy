/**
 * The requirements register: what the scenario states, and what the learner adds.
 * Scenario statements are read-only; the learner can challenge one with a note,
 * which never changes the statement. Learner entries keep every earlier wording.
 */
import type { SystemDesignScenario } from '@/domain/content/schema'
import type { RegisterCategory, RegisterEntry, RegisterKind, StudioWork } from '@/domain/types'
import type { RegisterView } from './stages'

export interface ScenarioStatement {
  id: string
  kind: RegisterKind
  /** Absent for capacity givens, which the scenario states without a category. */
  category?: RegisterCategory
  text: string
  /** Where in the scenario the statement comes from. */
  origin: 'requirements' | 'givens'
}

/** Statements the scenario itself makes: its structured requirements, if any, and its capacity givens. */
export function scenarioStatements(scenario: SystemDesignScenario): ScenarioStatement[] {
  const declared: ScenarioStatement[] = (scenario.studio?.statements ?? []).map((s) => ({
    id: `req-${s.id}`,
    kind: s.kind,
    category: s.category,
    text: s.text,
    origin: 'requirements',
  }))
  const givens: ScenarioStatement[] = scenario.capacity.givens.map((g, i) => ({
    id: `given-${i + 1}`,
    kind: 'assumption',
    text: `${g.label}: ${g.value}`,
    origin: 'givens',
  }))
  return [...declared, ...givens]
}

export function statementInView(view: RegisterView, s: ScenarioStatement): boolean {
  if (!view.kinds.includes(s.kind)) return false
  if (s.kind === 'exclusion' || !view.categories || s.category === undefined) return true
  return view.categories.includes(s.category)
}

export interface EntryDraft {
  kind: RegisterKind
  category: RegisterCategory
  text: string
  rationale: string
}

export class RegisterError extends Error {}

function checkDraft(d: EntryDraft): EntryDraft {
  const text = d.text.trim()
  if (!text) throw new RegisterError('An entry needs a statement.')
  return { ...d, text, rationale: d.rationale.trim() }
}

export function addEntry(studio: StudioWork, draft: EntryDraft, id: string, at: number): StudioWork {
  if (studio.register.some((e) => e.id === id)) throw new RegisterError(`An entry with id ${id} already exists.`)
  const d = checkDraft(draft)
  const entry: RegisterEntry = { id, ...d, status: 'active', history: [], createdAt: at, updatedAt: at }
  return { ...studio, register: [...studio.register, entry] }
}

function replace(studio: StudioWork, id: string, f: (e: RegisterEntry) => RegisterEntry): StudioWork {
  if (!studio.register.some((e) => e.id === id)) throw new RegisterError(`No entry has the id ${id}.`)
  return { ...studio, register: studio.register.map((e) => (e.id === id ? f(e) : e)) }
}

/** Saves a new wording. The previous statement and rationale move to the history when either changed. */
export function reviseEntry(studio: StudioWork, id: string, draft: EntryDraft, at: number): StudioWork {
  const d = checkDraft(draft)
  return replace(studio, id, (e) => {
    const changed = e.text !== d.text || e.rationale !== d.rationale
    return {
      ...e,
      ...d,
      history: changed ? [...e.history, { text: e.text, rationale: e.rationale, at: e.updatedAt }] : e.history,
      updatedAt: at,
    }
  })
}

export function setEntryStatus(
  studio: StudioWork,
  id: string,
  status: RegisterEntry['status'],
  at: number,
): StudioWork {
  return replace(studio, id, (e) => (e.status === status ? e : { ...e, status, updatedAt: at }))
}

/** Records or clears (empty note) a challenge to a scenario statement. */
export function setChallenge(studio: StudioWork, statementId: string, note: string, at: number): StudioWork {
  const { [statementId]: _previous, ...rest } = studio.challenges
  const trimmed = note.trim()
  return { ...studio, challenges: trimmed ? { ...rest, [statementId]: { note: trimmed, at } } : rest }
}
