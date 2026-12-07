import type { GroupKind, RegisterCategory, RegisterKind, WorkflowStepKind } from '@/domain/types'
import type { DecisionField } from '@/domain/studio/decisions'

export const REGISTER_KIND_LABEL: Record<RegisterKind, string> = {
  requirement: 'Requirement',
  exclusion: 'Out of scope',
  assumption: 'Assumption',
  constraint: 'Constraint',
}

export const REGISTER_CATEGORY_LABEL: Record<RegisterCategory, string> = {
  behaviour: 'Behaviour',
  traffic: 'Traffic',
  'data-volume': 'Data volume',
  availability: 'Availability',
  latency: 'Latency',
  consistency: 'Consistency',
  security: 'Security',
  compliance: 'Compliance',
  recovery: 'Recovery',
  cost: 'Cost',
  other: 'Other',
}

export const GROUP_KIND_LABEL: Record<GroupKind, string> = {
  trust: 'Trust boundary',
  consistency: 'Consistency boundary',
  failure: 'Failure domain',
  ownership: 'Ownership',
}

export const STEP_KIND_LABEL: Record<WorkflowStepKind, string> = {
  request: 'Request',
  response: 'Response',
  transaction: 'Database transaction',
  message: 'Asynchronous message',
  retry: 'Retry',
  timeout: 'Timeout',
  compensation: 'Compensation',
  failure: 'Failure branch',
}

export const DECISION_FIELD_LABEL: Record<DecisionField, string> = {
  context: 'Context',
  problem: 'Problem',
  constraints: 'Constraints',
  chosen: 'Chosen approach',
  alternatives: 'Alternatives considered',
  reasoning: 'Reasoning',
  consequences: 'Consequences',
  risks: 'Risks',
  openQuestions: 'Open questions',
  revisitWhen: 'Revisit when',
}
