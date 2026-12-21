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

/**
 * What a target role emphasises in new material (Part 9B, AI-025). Transparent weights over
 * signals the content already has; a concept's role score is the sum of the weights it matches,
 * at most 1. The score only orders new material and Test Out suggestions of the same kind:
 * repair, due reviews, prerequisite gaps and foundations keep their place for every role, so a
 * Staff goal never skips foundations. Senior is the baseline the curriculum was written for, so
 * it has no weights and plans exactly as before Part 9B; junior and mid differ only in level.
 *
 * Where the content is thin for an emphasis (for example mentoring or organisational
 * influence), the score cannot invent it: `docs/PART9B_REPORT.md` lists those gaps.
 */
export interface RoleProfile {
  /** Concepts taught in these modules. */
  modules: Partial<Record<ModuleId, number>>
  /** Concepts assessed on these evidence dimensions. */
  dimensions: Partial<Record<'communication' | 'transfer' | 'troubleshooting' | 'application', number>>
  /** Concepts with an objective at level 4 (systems expertise). */
  level4: number
  /** One line for the learner: what the role adds. */
  summary: string
}

export const ROLE_PROFILES: Record<TargetRole, RoleProfile> = {
  junior: { modules: {}, dimensions: {}, level4: 0, summary: 'Foundations and applied engineering, up to level 2.' },
  mid: { modules: {}, dimensions: {}, level4: 0, summary: 'Up to engineering judgement (level 3).' },
  senior: { modules: {}, dimensions: {}, level4: 0, summary: 'The whole curriculum, in its own order.' },
  lead: {
    modules: { leadership: 1, 'architecture-ddd': 0.5, 'system-design': 0.5, sre: 0.25 },
    dimensions: { communication: 0.5 },
    level4: 0.25,
    summary: 'Leadership, architecture and explaining decisions come earlier among new material.',
  },
  staff: {
    modules: { 'system-design': 1, 'architecture-ddd': 1, 'distributed-systems': 0.75, leadership: 0.5 },
    dimensions: { transfer: 0.5, communication: 0.5 },
    level4: 0.5,
    summary: 'System design, architecture, distributed systems and transfer to new problems come earlier among new material.',
  },
}

/** How strongly a concept matches a role's emphasis: 0 to 1, with the signals that matched. */
export function roleScore(
  concept: Pick<Concept, 'modules' | 'objectives' | 'assessments'>,
  role: TargetRole,
): { score: number; signals: string[] } {
  const p = ROLE_PROFILES[role]
  const signals: string[] = []
  let score = 0
  const modules = new Set(concept.modules.map((m) => m.module))
  for (const [m, w] of Object.entries(p.modules) as [ModuleId, number][])
    if (modules.has(m)) {
      score += w
      signals.push(`module ${m}`)
    }
  const dims = new Set(concept.assessments.flatMap((a) => a.dimensions))
  for (const [d, w] of Object.entries(p.dimensions) as [string, number][])
    if (dims.has(d as never)) {
      score += w
      signals.push(`assessed on ${d}`)
    }
  if (p.level4 > 0 && concept.objectives.some((o) => o.level === 4)) {
    score += p.level4
    signals.push('a level 4 objective')
  }
  return { score: Math.min(1, score), signals }
}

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
