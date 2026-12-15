import type { ProjectMeta } from '@/content/meta'
import type { AcceptanceReport, ProjectStageStatus } from '@/domain/types'

export const PROJECT_LEVEL_LABEL: Record<ProjectMeta['level'], string> = {
  1: 'Foundations',
  2: 'Applied backend',
  3: 'Senior engineering',
}

export const PROJECT_LANGUAGE_LABEL: Record<ProjectMeta['language'], string> = {
  java: 'Java',
  python: 'Python',
  infrastructure: 'Infrastructure (Docker, Kubernetes, Terraform)',
}

export function hoursLabel(h: { min: number; max: number }): string {
  return h.min === h.max ? `about ${h.min} hours` : `${h.min} to ${h.max} hours`
}

export const STAGE_STATUS_LABEL: Record<ProjectStageStatus, string> = {
  'not-started': 'Not started',
  'in-progress': 'In progress',
  'implementation-reported': 'Implementation reported',
  'self-review-recorded': 'Self-review recorded',
  finished: 'Finished',
}

export const ACCEPTANCE_REPORT_LABEL: Record<AcceptanceReport, string> = {
  unchecked: 'Not checked yet',
  'reported-met': 'I report it met',
  'reported-unmet': 'I report it not met',
  'not-applicable': 'Not applicable to my design',
}
