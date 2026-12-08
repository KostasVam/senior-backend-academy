/**
 * The concept registry: concepts as first-class learning units.
 *
 * - A concept says what should be understood, at which level, what it builds on and
 *   which existing resources teach or assess it. It does not repeat their text.
 * - Which items assess a concept is recorded here, not in the question files. Each
 *   pair (item, concept) names one learning objective and the evidence dimensions that
 *   the item really exercises for that concept. An item gives evidence only for what
 *   its objective covers, never for every concept it happens to mention.
 * - The foundations checklist records, for each topic of the foundations curriculum,
 *   what the existing content offered when it was audited and which concepts now
 *   cover it.
 *
 * See docs/PART4_PLAN.md for the design and docs/LEARNING_SCIENCE.md for the rationale.
 */
import { z } from 'zod'
import { ModuleIdSchema, ReferenceSchema, ReviewSchema, VersionNoteSchema } from './schema'

const Md = z.string().trim().min(1)
const ShortText = z.string().trim().min(1)
const LocalId = z.string().regex(/^[a-z0-9][a-z0-9-]*$/, 'ids are lowercase kebab-case')
export const ConceptIdSchema = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'concept ids are lowercase kebab-case')

/** The sixteen domains of the foundations curriculum. A concept has exactly one primary domain. */
export const FOUNDATION_DOMAINS = [
  { id: 'discrete-math', title: 'Discrete mathematics and logic' },
  { id: 'computer-architecture', title: 'Computer architecture' },
  { id: 'operating-systems', title: 'Operating systems' },
  { id: 'data-structures', title: 'Data structures' },
  { id: 'algorithms', title: 'Algorithms and complexity' },
  { id: 'programming', title: 'Programming and object-oriented fundamentals' },
  { id: 'java', title: 'Java fundamentals' },
  { id: 'python', title: 'Python fundamentals' },
  { id: 'networking', title: 'Networking' },
  { id: 'databases', title: 'Database fundamentals' },
  { id: 'web-backend', title: 'Web and backend fundamentals' },
  { id: 'software-engineering', title: 'Software engineering' },
  { id: 'testing', title: 'Testing and quality' },
  { id: 'linux-infrastructure', title: 'Linux and infrastructure' },
  { id: 'security', title: 'Security and cryptography' },
  { id: 'distributed-systems', title: 'Distributed systems' },
] as const
export type FoundationDomainId = (typeof FOUNDATION_DOMAINS)[number]['id']
export const FOUNDATION_DOMAIN_IDS = FOUNDATION_DOMAINS.map((d) => d.id) as [FoundationDomainId, ...FoundationDomainId[]]
export const FoundationDomainSchema = z.enum(FOUNDATION_DOMAIN_IDS)

/**
 * Learning levels describe objectives, not people. A learner can show level 3 in one
 * concept and level 1 in another; the application never labels the person.
 */
export const LEVELS = [1, 2, 3, 4] as const
export type Level = (typeof LEVELS)[number]
export const LEVEL_LABEL: Record<Level, string> = {
  1: 'Foundations',
  2: 'Applied engineering',
  3: 'Engineering judgment',
  4: 'Systems expertise',
}
export const LevelSchema = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)])

/**
 * Kinds of evidence about a concept. They are categories for keeping different kinds of
 * evidence apart, not calibrated psychological measurements. `retention` is never
 * declared by content: it is derived from delayed, independent attempts.
 */
export const EVIDENCE_DIMENSIONS = [
  'recognition',
  'recall',
  'mechanism',
  'application',
  'troubleshooting',
  'transfer',
  'communication',
  'retention',
] as const
export type EvidenceDimension = (typeof EVIDENCE_DIMENSIONS)[number]
export const DIMENSION_LABEL: Record<EvidenceDimension, string> = {
  recognition: 'Recognition',
  recall: 'Recall',
  mechanism: 'Mechanism',
  application: 'Application',
  troubleshooting: 'Troubleshooting',
  transfer: 'Transfer',
  communication: 'Communication',
  retention: 'Retention',
}
export const DECLARABLE_DIMENSIONS = EVIDENCE_DIMENSIONS.filter((d) => d !== 'retention') as Exclude<EvidenceDimension, 'retention'>[]
export type DeclarableDimension = Exclude<EvidenceDimension, 'retention'>
const DeclarableDimensionSchema = z.enum(DECLARABLE_DIMENSIONS as [DeclarableDimension, ...DeclarableDimension[]])

/** Editorial judgement of how central an objective is in a general backend interview. Not a measured frequency. */
export const RELEVANCE = ['essential', 'expected', 'advanced', 'specialist'] as const
export type Relevance = (typeof RELEVANCE)[number]
export const RelevanceSchema = z.enum(RELEVANCE)
export const RELEVANCE_LABEL: Record<Relevance, string> = { essential: 'Essential', expected: 'Expected', advanced: 'Advanced', specialist: 'Specialist' }

/**
 * Every kind of educational resource a concept or a lesson can point to. Part 5 adds
 * visualizers and diagrams behind the same reference shape. Primers are referenced as
 * `module/subtopic`.
 */
export const RESOURCE_KINDS = [
  'primer',
  'lesson',
  'worked-example',
  'diagram',
  'visualizer',
  'question',
  'flashcard',
  'exercise',
  'design',
  'incident',
  /** Part 6: an engineering project, `project` or `project/stage`. Never evidence. */
  'project',
] as const
export type ResourceKind = (typeof RESOURCE_KINDS)[number]
export const ResourceRefSchema = z.strictObject({ kind: z.enum(RESOURCE_KINDS), id: z.string().min(1) })
export type ResourceRef = z.infer<typeof ResourceRefSchema>

/** Kinds whose attempts are scored and can therefore be evidence. Flashcards schedule reviews only. */
export const ASSESSABLE_KINDS = ['question', 'exercise', 'design', 'incident'] as const
export type AssessableKind = (typeof ASSESSABLE_KINDS)[number]

export const ObjectiveSchema = z.strictObject({
  id: LocalId,
  level: LevelSchema,
  /** What the learner can do, starting with a verb: "Explain why…", "Choose…". */
  text: ShortText.max(240),
  relevance: RelevanceSchema,
})
export type Objective = z.infer<typeof ObjectiveSchema>

export const AssessmentObjectiveSchema = z.strictObject({
  kind: z.enum(ASSESSABLE_KINDS),
  id: z.string().min(1),
  /** The concept objective this item gives evidence for. */
  objective: LocalId,
  /** What the item really exercises for this concept. Defaults are not assumed: list them. */
  dimensions: z.array(DeclarableDimensionSchema).min(1),
})
export type AssessmentObjective = z.infer<typeof AssessmentObjectiveSchema>

export const ConceptSchema = z.strictObject({
  id: ConceptIdSchema,
  title: ShortText.max(80),
  /** Other names a learner may search for. */
  aliases: z.array(ShortText).default([]),
  domain: FoundationDomainSchema,
  /** One or two sentences saying what the concept is. Explanations belong in primers and lessons. */
  summary: Md.min(40).max(400),
  /** Curriculum places that build on this concept. */
  modules: z.array(z.strictObject({ module: ModuleIdSchema, subtopic: LocalId.optional() })),
  objectives: z.array(ObjectiveSchema).min(1),
  /** Concepts to understand first. Must form an acyclic graph. */
  prerequisites: z.array(ConceptIdSchema).default([]),
  /** Concepts worth seeing together. May form cycles. */
  related: z.array(ConceptIdSchema).default([]),
  /** Concepts that solve the same problem differently, for discrimination practice. */
  alternatives: z.array(ConceptIdSchema).default([]),
  /** Resources that teach the concept. Assessment items go in `assessments`. */
  resources: z.array(ResourceRefSchema).default([]),
  assessments: z.array(AssessmentObjectiveSchema).default([]),
  readings: z.array(ReferenceSchema).default([]),
  versions: z.array(VersionNoteSchema).default([]),
  review: ReviewSchema,
})
export type ConceptInput = z.input<typeof ConceptSchema>
export type Concept = z.infer<typeof ConceptSchema>

/** How much the content offered for a foundations topic at the audit. */
export const COVERAGE_LEVELS = ['none', 'advanced-only', 'partial', 'foundational'] as const
export type CoverageLevel = (typeof COVERAGE_LEVELS)[number]

export const FoundationTopicSchema = z.strictObject({
  domain: FoundationDomainSchema,
  id: LocalId,
  title: ShortText,
  /** What the existing content offered at the audit, before Part 4 added anything. */
  audit: z.strictObject({
    coverage: z.enum(COVERAGE_LEVELS),
    /** Existing items that directly assess or explain the topic. */
    found: z.array(ResourceRefSchema),
    note: ShortText.max(400),
  }),
  /** Registered concepts that cover the topic. Empty means not yet modelled. */
  concepts: z.array(ConceptIdSchema).default([]),
  /**
   * Why the topic is deliberately not covered yet, for a topic with no concept. A deferred topic
   * is reported as deferred, never as covered.
   */
  deferred: ShortText.min(20).max(300).optional(),
})
export type FoundationTopicInput = z.input<typeof FoundationTopicSchema>
export type FoundationTopic = z.infer<typeof FoundationTopicSchema>
