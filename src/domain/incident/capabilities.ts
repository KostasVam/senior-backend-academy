/**
 * Part 9A (P9A.6): an incident run as separate capabilities. The 100-point score adds them up; the
 * evidence model does not. A good mitigation with a wrong diagnosis is a partial run, and concept
 * evidence reads only the diagnosis (docs/LEARNING_EVIDENCE_MODEL.md §2.3).
 */
import { DIAGNOSIS_KEY_EVIDENCE_SHARE } from '@/domain/evidence/classify'
import type { IncidentScore } from './score'

export type CapabilityOutcome = 'shown' | 'partial' | 'not-shown'
export type Capability = 'investigation' | 'diagnosis' | 'mitigation' | 'fix'

export interface IncidentCapabilities {
  outcomes: Record<Capability, CapabilityOutcome>
  /** Whether the run counts as a correct diagnosis for concept evidence. */
  diagnosisEvidence: boolean
  /** One plain sentence on the run as a whole. */
  summary: string
}

export const CAPABILITY_LABEL: Record<Capability, string> = {
  investigation: 'Investigation',
  diagnosis: 'Diagnosis',
  mitigation: 'Mitigation',
  fix: 'Permanent fix',
}

export function incidentCapabilities(score: IncidentScore): IncidentCapabilities {
  const keyShare = score.keyStepsTotal ? score.keyStepsTaken / score.keyStepsTotal : 1
  const share = (x: number, max: number): CapabilityOutcome => (x >= max ? 'shown' : x > 0 ? 'partial' : 'not-shown')
  const outcomes: Record<Capability, CapabilityOutcome> = {
    investigation: keyShare === 1 ? 'shown' : keyShare >= DIAGNOSIS_KEY_EVIDENCE_SHARE ? 'partial' : 'not-shown',
    diagnosis: score.verdict === 'root' ? 'shown' : score.verdict === 'contributing' ? 'partial' : 'not-shown',
    mitigation: share(score.mitigation, 20),
    fix: share(score.fix, 20),
  }
  const diagnosisEvidence = score.verdict === 'root' && keyShare >= DIAGNOSIS_KEY_EVIDENCE_SHARE
  const actedWell = outcomes.mitigation === 'shown' || outcomes.fix === 'shown'
  const summary =
    score.verdict === 'root'
      ? diagnosisEvidence
        ? 'Root cause found from the key evidence.'
        : 'Root cause chosen, but without enough of the key evidence to show it was diagnosed rather than picked.'
      : actedWell
        ? 'Mitigated well, but the diagnosis needs work: the evidence points to a different root cause.'
        : 'The diagnosis needs work: the evidence points to a different root cause.'
  return { outcomes, diagnosisEvidence, summary }
}
