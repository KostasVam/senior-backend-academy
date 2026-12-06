/**
 * System Design Lab scoring.
 *
 *   automatic part  = mean of (capacity exercise credit, structural checklist fraction)
 *   self-assessed   = weighted share of rubric criteria ticked across all sections and injections
 *   score           = 0.4 × automatic + 0.6 × 0.85 × self-assessed
 *
 * The automatic part can only see numbers and connections. It is shown as a
 * checklist, never as a judgement of design quality.
 */
import { numericCredit, rubricFraction } from '@/domain/assess'
import { LAB_AUTO_SHARE, SELF_ASSESSMENT_CAP } from '@/domain/constants'
import { SECTION_KEYS, type RubricCriterion, type SystemDesignScenario } from '@/domain/content/schema'
import type { DesignWorkspace } from '@/domain/types'
import { evaluateChecks, summarizeChecks, type CheckResult, type ChecklistSummary } from './checks'

export interface CapacityResult {
  stepId: string
  answered: boolean
  credit: number
}

export function gradeCapacity(scenario: SystemDesignScenario, answers: Record<string, number>): CapacityResult[] {
  return scenario.capacity.steps.map((step) => {
    const value = answers[step.id]
    const answered = value !== undefined && Number.isFinite(value)
    return {
      stepId: step.id,
      answered,
      credit: answered ? numericCredit(value, step.expected, step.fullWithinPct, step.partialWithinFactor) : 0,
    }
  })
}

export interface LabScore {
  capacity: CapacityResult[]
  capacityFraction: number
  checks: CheckResult[]
  checklist: ChecklistSummary
  automatic: number
  selfAssessed: number
  rubricTicked: number
  rubricTotal: number
  score: number
}

/** Every rubric criterion of a scenario, keyed the way the workspace stores ticks. */
export function allRubricCriteria(scenario: SystemDesignScenario): { key: string; criterion: RubricCriterion }[] {
  const out: { key: string; criterion: RubricCriterion }[] = []
  for (const sectionKey of SECTION_KEYS) {
    for (const criterion of scenario.sections[sectionKey].rubric) out.push({ key: `${sectionKey}:${criterion.id}`, criterion })
  }
  for (const injection of scenario.injections) {
    for (const criterion of injection.rubric) out.push({ key: `injection:${injection.id}:${criterion.id}`, criterion })
  }
  return out
}

export function scoreLab(scenario: SystemDesignScenario, workspace: DesignWorkspace): LabScore {
  const capacity = gradeCapacity(scenario, workspace.capacityAnswers)
  const capacityFraction = capacity.length ? capacity.reduce((sum, c) => sum + c.credit, 0) / capacity.length : 0
  const checks = evaluateChecks(workspace.graph, scenario.checks)
  const checklist = summarizeChecks(checks, workspace.overriddenChecks)
  // Anti-pattern rules pass vacuously on an empty canvas, so an empty diagram earns no checklist credit.
  const checklistFraction = workspace.graph.nodes.length ? checklist.fraction : 0
  const automatic = (capacityFraction + checklistFraction) / 2

  const criteria = allRubricCriteria(scenario)
  const selfAssessed = rubricFraction(
    criteria.map((c) => ({ ...c.criterion, id: c.key })),
    workspace.selfAssessment,
  )
  return {
    capacity,
    capacityFraction,
    checks,
    checklist,
    automatic,
    selfAssessed,
    rubricTicked: criteria.filter((c) => workspace.selfAssessment[c.key]).length,
    rubricTotal: criteria.length,
    score: LAB_AUTO_SHARE * automatic + (1 - LAB_AUTO_SHARE) * SELF_ASSESSMENT_CAP * selfAssessed,
  }
}
