/**
 * Part 9A (P9A.2): what one attempt can be evidence of. A pure classification of each stored
 * attempt by assistance, assessment method and outcome, used by concept evidence, concept states,
 * misconceptions and everything built on them, so that no consumer keeps its own definition.
 * The model is described in docs/LEARNING_EVIDENCE_MODEL.md.
 *
 * - Assistance that the Academy records: a hint, guided lesson practice, guided System Design
 *   Studio work, common starting hypotheses shown during an incident, and a repeat within 18 hours
 *   of feedback on the same item. Help the Academy cannot see (a search, a colleague) is not
 *   detected and is never claimed to be.
 * - Method: automatic (a choice or numeric answer), executable (a Code Lab exercise run against
 *   tests), self (the learner's own rubric grading) and blended (a design or an incident).
 *   Only automatic and executable answers can confirm a concept automatically.
 * - A blended score is not one capability. A design is evidence of the learner's own reasoning
 *   (self-assessed). An incident is evidence of diagnosis only when the root cause was found
 *   with enough of the scenario's key evidence collected; its mitigation and fix are reported
 *   by the incident's own breakdown, not as concept evidence.
 *
 * Nothing here is stored. Old attempts are classified by what they recorded; what they did not
 * record (the mode of a design saved before Part 7A) is reported as unknown, never guessed.
 */
import { incidentKeySteps } from '@/content/meta'
import { INDEPENDENCE_WINDOW_MS, LAB_AUTO_SHARE } from '@/domain/constants'
import type { IncidentScenario } from '@/domain/content/schema'
import { attemptScore, effectiveConfidence } from '@/domain/scoring'
import type { Attempt } from '@/domain/types'

/** A correct answer scores at least this after confidence and hints. A guess (0.25) never reaches it. */
export const DEMONSTRATED_SCORE = 0.7
/**
 * Share of an incident's key evidence that must have been collected for a correct root cause to
 * count as a diagnosis rather than a pick from the list. Engineering choice (docs/LEARNING_EVIDENCE_MODEL.md).
 */
export const DIAGNOSIS_KEY_EVIDENCE_SHARE = 0.5

export type Assistance = 'hint' | 'guided' | 'repeat' | 'starters' | 'resubmitted'
export type Method = 'automatic' | 'executable' | 'self' | 'design' | 'incident'

export const ASSISTANCE_LABEL: Record<Assistance, string> = {
  hint: 'a hint was used',
  guided: 'guided practice',
  repeat: 'repeated within 18 hours of seeing the answer',
  starters: 'common starting hypotheses were shown',
  resubmitted: 'the same code as an earlier passing submission',
}

export const METHOD_LABEL: Record<Method, string> = {
  automatic: 'graded automatically',
  executable: 'checked by tests',
  self: 'self-assessed',
  design: 'design, mostly self-assessed',
  incident: 'incident diagnosis',
}

/** Content facts an incident attempt is judged against: the acceptable step ids for each key step. */
export interface IncidentEvidenceMeta {
  keySteps: string[][]
}

/**
 * Content facts the classification needs: build them with `evidenceOptions(content)`. Every caller
 * passes them (Part 9A review): without them an incident run would be judged by its root cause
 * alone, and open questions would count as gradable automatically. Tests without incidents or
 * open questions may pass `{}`, which states that explicitly.
 */
export interface EvidenceOptions {
  incidents?: ReadonlyMap<string, IncidentEvidenceMeta>
  /** Questions the learner grades (open answers). Without it every question counts as gradable automatically. */
  openQuestions?: ReadonlySet<string>
}

export interface EvidenceFact {
  attempt: Attempt
  method: Method
  /** Recorded assistance. Empty means none was recorded, not that none was used. */
  assistance: Assistance[]
  /** Whether part of the assistance is unknown (a design saved before its mode was recorded). */
  assistanceUnknown: boolean
  /** No recorded assistance: counts as independent evidence. */
  independent: boolean
  /** Correct by the rule of its method (see `correctFor`). */
  correct: boolean
  /** Graded without the learner's own judgement: can confirm a concept automatically. */
  automatic: boolean
  /** The first attempt recorded on the item. */
  first: boolean
}

export function methodOf(attempt: Attempt): Method {
  if (attempt.itemKind === 'design') return 'design'
  if (attempt.itemKind === 'incident') return 'incident'
  if (attempt.itemKind === 'exercise') return 'executable'
  return attempt.grading.kind === 'auto' ? 'automatic' : 'self'
}

interface DesignResponse {
  studioMode?: unknown
  checklist?: { fraction?: unknown; requiredTotal?: unknown; antiPatternsTotal?: unknown; requiredPassed?: unknown; antiPatternsAvoided?: unknown }
  overriddenChecks?: unknown
}

const num = (x: unknown): number | undefined => (typeof x === 'number' && Number.isFinite(x) ? x : undefined)

/**
 * A design score with the learner's overrides counted as failed checks. An override ("my design
 * handles this differently") is the learner's own claim; it is shown, but it is not an automatic
 * pass. Overrides are only offered on failed checks, so each one adds a failed check back.
 */
export function designEvidenceScore(attempt: Attempt): number {
  const r = (attempt.response ?? {}) as DesignResponse
  const overridden = Array.isArray(r.overriddenChecks) ? r.overriddenChecks.length : 0
  const c = r.checklist
  const fraction = num(c?.fraction)
  if (!overridden || fraction === undefined) return attempt.grading.raw
  const passed = (num(c?.requiredPassed) ?? 0) + (num(c?.antiPatternsAvoided) ?? 0)
  const total = (num(c?.requiredTotal) ?? 0) + (num(c?.antiPatternsTotal) ?? 0) + overridden
  const adjusted = total ? passed / total : 0
  // The automatic part is the mean of capacity credit and the checklist fraction.
  return Math.max(0, attempt.grading.raw - (LAB_AUTO_SHARE / 2) * (fraction - adjusted))
}

/** Studio mode as recorded: guided, interview, or unknown for designs saved before it was. */
export function designMode(attempt: Attempt): 'guided' | 'interview' | 'unknown' {
  const mode = ((attempt.response ?? {}) as DesignResponse).studioMode
  return mode === 'guided' || mode === 'interview' ? mode : 'unknown'
}

interface IncidentResponse {
  steps?: unknown
  startersShown?: unknown
}

/** Share of the scenario's key evidence the run collected, or undefined without the scenario. */
export function incidentKeyEvidence(attempt: Attempt, meta: IncidentEvidenceMeta | undefined): number | undefined {
  if (!meta) return undefined
  if (!meta.keySteps.length) return 1
  const steps = (attempt.response as IncidentResponse | null)?.steps
  const taken = new Set(Array.isArray(steps) ? steps.filter((s): s is string => typeof s === 'string') : [])
  return meta.keySteps.filter((ids) => ids.some((id) => taken.has(id))).length / meta.keySteps.length
}

/**
 * Whether the attempt is a correct answer for evidence:
 * - automatic: fully correct (`grading.correct`: partial credit is not a correct answer) and
 *   scoring at least DEMONSTRATED_SCORE after confidence and hints, so a guess never counts;
 * - executable: the tests passed. Failed submissions before passing are iteration against test
 *   feedback; they lower the practice score, but they do not make the solution wrong;
 * - self: scoring at least DEMONSTRATED_SCORE (the self-assessment cap applies);
 * - design: the score with overrides counted as failed, at least DEMONSTRATED_SCORE;
 * - incident: the root cause found (`grading.correct`), with at least half of the key evidence
 *   collected when the scenario is known. The aggregate score is not used: a good mitigation
 *   does not make a wrong diagnosis right.
 */
export function correctFor(attempt: Attempt, options: EvidenceOptions): boolean {
  if (attempt.revealed) return false
  switch (methodOf(attempt)) {
    case 'automatic':
      return attempt.grading.correct && attemptScore(attempt) >= DEMONSTRATED_SCORE
    case 'executable':
      return attempt.grading.correct
    case 'design':
      return designEvidenceScore(attempt) >= DEMONSTRATED_SCORE
    case 'incident': {
      if (!attempt.grading.correct) return false
      const share = incidentKeyEvidence(attempt, options.incidents?.get(attempt.itemId))
      return share === undefined || share >= DIAGNOSIS_KEY_EVIDENCE_SHARE
    }
    default:
      return attemptScore(attempt) >= DEMONSTRATED_SCORE
  }
}

/** Assistance recorded on the attempt itself (not the repeat window, which needs the history). */
export function recordedAssistance(attempt: Attempt): { assistance: Assistance[]; unknown: boolean } {
  const assistance: Assistance[] = []
  let unknown = false
  if (attempt.hintsUsed > 0) assistance.push('hint')
  if (attempt.context?.stage === 'guided') assistance.push('guided')
  if (attempt.itemKind === 'design') {
    const mode = designMode(attempt)
    if (mode === 'guided') assistance.push('guided')
    if (mode === 'unknown') unknown = true
  }
  if (attempt.itemKind === 'incident' && (attempt.response as IncidentResponse | null)?.startersShown === true)
    assistance.push('starters')
  return { assistance, unknown }
}

/**
 * Classifies attempts, oldest first. The repeat window is per item: an attempt started within
 * 18 hours of feedback on the same item is a repeat. Revealing an answer is not assistance of
 * that attempt: a revealed attempt is an honest "did not know" and is never correct.
 */
export function classifyEvidence(attempts: readonly Attempt[], options: EvidenceOptions): EvidenceFact[] {
  const sorted = [...attempts].sort((a, b) => a.answeredAt - b.answeredAt || a.id.localeCompare(b.id))
  const lastFeedback = new Map<string, number>()
  const passingCode = new Map<string, Set<string>>()
  return sorted.map((attempt) => {
    const previous = lastFeedback.get(attempt.itemId)
    lastFeedback.set(attempt.itemId, Math.max(previous ?? 0, attempt.feedbackAt))
    const { assistance, unknown } = recordedAssistance(attempt)
    if (previous !== undefined && attempt.startedAt - previous < INDEPENDENCE_WINDOW_MS) assistance.push('repeat')
    const method = methodOf(attempt)
    // A Code Lab draft keeps solved code: submitting it again unchanged shows nothing new.
    if (method === 'executable') {
      const code = submittedCode(attempt)
      const seen = passingCode.get(attempt.itemId) ?? new Set<string>()
      if (code !== undefined && seen.has(code)) assistance.push('resubmitted')
      if (code !== undefined && attempt.grading.correct) passingCode.set(attempt.itemId, seen.add(code))
    }
    return {
      attempt,
      method,
      assistance,
      assistanceUnknown: unknown,
      independent: assistance.length === 0,
      correct: correctFor(attempt, options),
      automatic: method === 'automatic' || method === 'executable',
      first: previous === undefined,
    }
  })
}

/**
 * A confident mistake: an independent wrong answer given with "I knew it", on an item the learner
 * did not grade themselves. One definition for concept evidence, analytics, the weakness trainer
 * and next actions. An answer graded right (`grading.correct`) is never a confident mistake, even
 * when it does not count as evidence: an incident's right root cause found on too little
 * evidence is an unsupported diagnosis, not a wrong one.
 */
export function isConfidentMistake(fact: Pick<EvidenceFact, 'attempt' | 'independent' | 'correct' | 'method'>): boolean {
  if (!fact.independent || fact.correct || fact.method === 'self' || fact.method === 'design') return false
  if (fact.attempt.revealed) return false
  if (fact.attempt.grading.correct) return false
  return effectiveConfidence(fact.attempt) === 'knew'
}

/**
 * The evidence options for a content index: incidents' key steps (from the full scenario or its
 * meta) and the questions graded by the learner.
 */
export function evidenceOptions(content: {
  incidents: readonly { id: string; keySteps?: string[][] | undefined; steps?: IncidentScenario['steps'] }[]
  questions: readonly { id: string; interaction: string }[]
}): EvidenceOptions {
  const incidents = new Map<string, IncidentEvidenceMeta>()
  for (const i of content.incidents) {
    const keySteps = i.keySteps ?? (i.steps ? incidentKeySteps(i.steps) : undefined)
    if (keySteps) incidents.set(i.id, { keySteps })
  }
  const openQuestions = new Set(content.questions.filter((q) => q.interaction === 'open').map((q) => q.id))
  return { incidents, openQuestions }
}

/**
 * One attempt classified on its own, without the repeat window (which needs the history). For
 * callers that look at a single latest attempt and apply the window themselves.
 */
export function classifyOne(attempt: Attempt, options: EvidenceOptions): EvidenceFact {
  const { assistance, unknown } = recordedAssistance(attempt)
  const method = methodOf(attempt)
  return {
    attempt,
    method,
    assistance,
    assistanceUnknown: unknown,
    independent: assistance.length === 0,
    correct: correctFor(attempt, options),
    automatic: method === 'automatic' || method === 'executable',
    first: false,
  }
}

function submittedCode(attempt: Attempt): string | undefined {
  const code = (attempt.response as { code?: unknown } | null)?.code
  return typeof code === 'string' ? code.trim() : undefined
}
