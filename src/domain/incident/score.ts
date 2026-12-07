/**
 * Production Incident Lab scoring: 100 deterministic points.
 *
 * | Phase         | Points | Rule |
 * |---------------|--------|------|
 * | Investigation | 30     | 20 × share of key steps covered; −2 for each low-value or misleading step beyond 2; −5 if over budget; +10 if every key step was covered before committing to a cause |
 * | Root cause    | 30     | root 30, contributing 12, wrong 0 |
 * | Mitigation    | 20     | share of the effective mitigations chosen, weighted (resolves 2, reduces 1); any harmful choice scores 0 |
 * | Permanent fix | 20     | weighted share of root (2) and defence (1) fixes; capped at 10 without a root fix; cosmetic adds nothing; any harmful choice scores 0 |
 *
 * A key step is covered when it was taken, or when a step the scenario marks as substituting
 * for it was taken (another route to the same evidence). This revision, made for the Production
 * Incident Lab, changes no score of an incident without substitutes.
 *
 * Limits worth knowing: recognising a hypothesis in a list is easier than
 * forming one, step values are the author's judgement, and real responders
 * often mitigate before they understand the cause. The learner's own written
 * hypothesis and notes are self-assessed and reported separately.
 */
import { INCIDENT_SCORE } from '@/domain/constants'
import type { IncidentScenario } from '@/domain/content/schema'

export interface IncidentRun {
  /** Step ids in the order taken. */
  steps: string[]
  hypothesisId?: string | undefined
  mitigationIds: string[]
  fixIds: string[]
}

export interface IncidentScore {
  investigation: number
  rootCause: number
  mitigation: number
  fix: number
  total: number
  minutesSpent: number
  overBudget: boolean
  keyStepsTaken: number
  keyStepsTotal: number
  lowValueSteps: number
  verdict: 'root' | 'contributing' | 'wrong' | 'none'
}

export function minutesSpent(scenario: IncidentScenario, stepIds: readonly string[]): number {
  return scenario.steps.filter((s) => stepIds.includes(s.id)).reduce((sum, s) => sum + s.costMinutes, 0)
}

export function revealedEvidence(scenario: IncidentScenario, stepIds: readonly string[]): Set<string> {
  const ids = new Set(scenario.initialEvidence)
  for (const step of scenario.steps) if (stepIds.includes(step.id)) for (const id of step.reveals) ids.add(id)
  return ids
}

/** Evidence revealed by applying the chosen mitigations (recovery, or harm). */
export function mitigationEvidence(scenario: IncidentScenario, mitigationIds: readonly string[]): Set<string> {
  return new Set(scenario.mitigations.filter((m) => mitigationIds.includes(m.id)).flatMap((m) => m.evidence ?? []))
}

export function scoreIncident(scenario: IncidentScenario, run: IncidentRun): IncidentScore {
  const S = INCIDENT_SCORE
  const taken = scenario.steps.filter((s) => run.steps.includes(s.id))
  const keyTotal = scenario.steps.filter((s) => s.value === 'key').length
  const keyTaken = scenario.steps.filter(
    (k) => k.value === 'key' && taken.some((s) => s.id === k.id || s.substitutes === k.id),
  ).length
  const lowValue = taken.filter((s) => s.value === 'low' || s.value === 'misleading').length
  const spent = taken.reduce((sum, s) => sum + s.costMinutes, 0)
  const overBudget = spent > scenario.budgetMinutes

  let investigation = keyTotal ? S.keyStepShare * (keyTaken / keyTotal) : S.keyStepShare
  investigation -= Math.max(0, lowValue - S.freeLowValueSteps) * S.lowValuePenalty
  if (overBudget) investigation -= S.overBudgetPenalty
  if (keyTotal > 0 && keyTaken === keyTotal) investigation += S.evidenceBeforeCommitBonus
  investigation = Math.max(0, Math.min(S.investigation, investigation))

  const hypothesis = scenario.hypotheses.find((h) => h.id === run.hypothesisId)
  const verdict = hypothesis?.verdict ?? 'none'
  const rootCause = verdict === 'root' ? S.rootCause : verdict === 'contributing' ? S.contributingCause : 0

  const chosenMitigations = scenario.mitigations.filter((m) => run.mitigationIds.includes(m.id))
  const mitigationWeight = (effect: string) => (effect === 'resolves' ? 2 : effect === 'reduces' ? 1 : 0)
  const mitigationBest = Math.max(...scenario.mitigations.map((m) => mitigationWeight(m.effect)), 0)
  let mitigation = 0
  if (!chosenMitigations.some((m) => m.effect === 'harmful') && mitigationBest > 0) {
    // Full marks for picking the strongest available mitigation; neutral picks neither help nor hurt.
    const best = Math.max(...chosenMitigations.map((m) => mitigationWeight(m.effect)), 0)
    mitigation = S.mitigation * (best / mitigationBest)
  }

  const chosenFixes = scenario.fixes.filter((f) => run.fixIds.includes(f.id))
  const fixWeight = (quality: string) => (quality === 'root' ? 2 : quality === 'defense' ? 1 : 0)
  const fixTotal = scenario.fixes.reduce((sum, f) => sum + fixWeight(f.quality), 0)
  let fix = 0
  if (!chosenFixes.some((f) => f.quality === 'harmful') && fixTotal > 0) {
    fix = S.fix * (chosenFixes.reduce((sum, f) => sum + fixWeight(f.quality), 0) / fixTotal)
    if (!chosenFixes.some((f) => f.quality === 'root')) fix = Math.min(fix, S.fixWithoutRootCap)
  }

  const round = (n: number) => Math.round(n * 10) / 10
  return {
    investigation: round(investigation),
    rootCause,
    mitigation: round(mitigation),
    fix: round(fix),
    total: round(investigation + rootCause + mitigation + fix),
    minutesSpent: spent,
    overBudget,
    keyStepsTaken: keyTaken,
    keyStepsTotal: keyTotal,
    lowValueSteps: lowValue,
    verdict,
  }
}
