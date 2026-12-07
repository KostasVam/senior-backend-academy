import type { RegisterCategory, RegisterKind } from '@/domain/types'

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
