/**
 * Learning goals: what the learner is preparing for. A goal selects part of the one concept
 * registry and curriculum, and may change how important a concept is for that goal. It never
 * holds learning history: progress is always derived from the same attempts, whatever the goal.
 *
 * Interview relevance (essential, expected, advanced, specialist) is editorial judgement, not
 * a measured interview frequency. A goal can override it per concept, for example to make
 * garbage collection essential for a JVM-focused goal while it stays advanced elsewhere.
 */
import { z } from 'zod'
import {
  FOUNDATION_DOMAIN_IDS,
  RELEVANCE,
  RelevanceSchema,
  type Concept,
  type FoundationDomainId,
  type Relevance,
} from './knowledge'
import { ModuleIdSchema, type ModuleId } from './schema'
import type { QuestionMeta } from '@/content/meta'

export const TARGET_ROLES = ['junior', 'mid', 'senior', 'lead', 'staff'] as const
export type TargetRole = (typeof TARGET_ROLES)[number]
export const TARGET_ROLE_LABEL: Record<TargetRole, string> = {
  junior: 'Junior',
  mid: 'Mid-level',
  senior: 'Senior',
  lead: 'Lead',
  staff: 'Staff',
}
/** The highest objective level planned as new material for a target role. A choice of scope, not a judgement of the learner. */
export const ROLE_MAX_LEVEL: Record<TargetRole, 1 | 2 | 3 | 4> = { junior: 2, mid: 3, senior: 4, lead: 4, staff: 4 }

export const GoalSchema = z.strictObject({
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(3).max(80),
  summary: z.string().min(20).max(400),
  /** `scope`: a body of knowledge. `interview`: a preparation horizon over the essential and expected material. */
  kind: z.enum(['scope', 'interview']),
  scope: z.strictObject({
    /** Empty or absent with no other filter: the whole registry and curriculum. */
    domains: z.array(z.enum(FOUNDATION_DOMAIN_IDS)).optional(),
    concepts: z.array(z.string()).optional(),
    modules: z.array(ModuleIdSchema).optional(),
    /** Objectives above this level are not planned as new material. */
    maxLevel: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]).optional(),
  }),
  /** Per-concept relevance for this goal, replacing the registry's. Editorial judgement. */
  relevance: z.record(z.string(), RelevanceSchema).optional(),
  /** A staged track (src/content/tracks) that details this goal. */
  trackId: z.string().optional(),
  /** For interview goals: days until the interview. Absent: the interview date from the plan settings. */
  horizonDays: z.number().int().positive().optional(),
  /** Use the plan's priority technologies as the scope (custom interview preparation). */
  usePriorities: z.boolean().optional(),
  /** Foundation material is the point of this goal: level 1 concepts are planned as new material whatever the foundations setting. */
  foundational: z.boolean().optional(),
})
export type Goal = z.infer<typeof GoalSchema>

export const RELEVANCE_RANK: Record<Relevance, number> = Object.fromEntries(RELEVANCE.map((r, i) => [r, i])) as Record<
  Relevance,
  number
>

/** The relevance of a concept for a goal: the goal's override, else its most important objective. */
export function conceptRelevance(concept: Concept, goal: Goal | undefined): Relevance {
  const override = goal?.relevance?.[concept.id]
  if (override) return override
  const ranks = concept.objectives.map((o) => RELEVANCE_RANK[o.relevance])
  return RELEVANCE[Math.min(...ranks, RELEVANCE.length - 1)]!
}

/** The modules a concept is assessed in, through the questions mapped to it. */
export function conceptModules(concept: Concept, questions: ReadonlyMap<string, QuestionMeta>): Set<ModuleId> {
  const out = new Set<ModuleId>()
  for (const m of concept.assessments) {
    const q = m.kind === 'question' ? questions.get(m.id) : undefined
    if (q) out.add(q.module)
  }
  return out
}

/**
 * Whether a concept belongs to a goal. A concept is in scope when it is listed, or its domain
 * is, or it is assessed in one of the goal's modules. A goal with none of the three covers
 * everything. `priorities` replaces the modules for a goal that uses the plan's priorities.
 */
export function inGoalScope(
  concept: Concept,
  goal: Goal | undefined,
  questions: ReadonlyMap<string, QuestionMeta>,
  priorities: readonly ModuleId[] = [],
): boolean {
  if (!goal) return true
  const modules = goal.usePriorities ? priorities : (goal.scope.modules ?? [])
  const domains: readonly FoundationDomainId[] = goal.scope.domains ?? []
  const listed = goal.scope.concepts ?? []
  if (!modules.length && !domains.length && !listed.length) return true
  if (listed.includes(concept.id) || domains.includes(concept.domain)) return true
  if (!modules.length) return false
  const assessedIn = conceptModules(concept, questions)
  return modules.some((m) => assessedIn.has(m))
}

/** The modules a goal practises, for module-level practice. All modules when the goal names none. */
export function goalModules(
  goal: Goal | undefined,
  all: readonly ModuleId[],
  priorities: readonly ModuleId[] = [],
): ModuleId[] {
  if (!goal) return [...all]
  const modules = goal.usePriorities ? priorities : (goal.scope.modules ?? [])
  if (modules.length) return [...modules]
  return goal.scope.domains?.length || goal.scope.concepts?.length ? [] : [...all]
}
