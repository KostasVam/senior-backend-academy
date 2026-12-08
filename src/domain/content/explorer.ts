/**
 * Content types of the Concept Explorer beyond the concept registry itself.
 *
 * - A **comparison** sets two to four commonly confused ideas side by side: the purpose they
 *   share, how each works and what it assumes, where it fits, where it stops working, how it
 *   fails, and a decision guide. The concepts it links are drawn as "commonly confused with" in
 *   the relationship graph.
 * - A **knowledge path** is an ordered route through concepts, lessons, comparisons and practice
 *   that crosses foundation domains towards one backend skill. Part 5E reuses the same type for
 *   learning journeys, adding visualizer steps. Progress on a path is read from evidence only;
 *   opening a step is not evidence.
 */
import { z } from 'zod'
import { ConceptIdSchema } from './knowledge'
import { ItemIdSchema, ReferenceSchema, ReviewSchema } from './schema'

const Md = z.string().trim().min(1)
const ShortText = z.string().trim().min(1)
const Id = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'ids are lowercase kebab-case')

export const ComparisonOptionSchema = z.strictObject({
  /** Column heading, for example "Optimistic locking". */
  label: ShortText.max(60),
  /** The concept that explains this option, when there is one. */
  concept: ConceptIdSchema.optional(),
  /** How it works, in the terms that set it apart from the others. */
  mechanism: Md.max(500),
  /** What must be true for it to work as intended. */
  assumes: Md.max(400),
  goodFor: Md.max(400),
  limits: Md.max(400),
  /** How it typically goes wrong in production. */
  failsBy: Md.max(400),
})

export const ComparisonSchema = z.strictObject({
  id: Id,
  title: ShortText.max(90),
  /** Every concept the page discusses; at least two distinct ones join the graph. */
  concepts: z.array(ConceptIdSchema).min(1).max(6),
  sharedPurpose: Md.max(500),
  /** Why the ideas are mixed up, and the question that tells them apart. */
  confusion: Md.max(500),
  options: z.array(ComparisonOptionSchema).min(2).max(4),
  decision: z
    .array(
      z.strictObject({
        when: ShortText.max(200),
        /** The `label` of one of the options. */
        prefer: ShortText.max(60),
        because: ShortText.max(300),
      }),
    )
    .min(2)
    .max(8),
  references: z.array(ReferenceSchema).min(1),
  review: ReviewSchema,
})
export type Comparison = z.infer<typeof ComparisonSchema>
export type ComparisonInput = z.input<typeof ComparisonSchema>

export const PATH_STEP_KINDS = [
  'concept',
  'lesson',
  'comparison',
  'visualizer',
  'question',
  'exercise',
  'design',
  'incident',
  /** Part 6: a project or a stage, `project` or `project/stage`. Study, never evidence. */
  'project',
] as const
export type PathStepKind = (typeof PATH_STEP_KINDS)[number]

export const PathStepSchema = z.strictObject({
  kind: z.enum(PATH_STEP_KINDS),
  /** A concept, lesson, comparison or visualizer id, or an item id, according to `kind`. */
  ref: ItemIdSchema,
  /** Why this step comes here: what it adds to the previous ones. */
  why: ShortText.max(300),
})
export type PathStep = z.infer<typeof PathStepSchema>

export const KnowledgePathSchema = z.strictObject({
  id: Id,
  title: ShortText.max(90),
  /** What the learner can do at the end. */
  goal: Md.max(400),
  /** Who it is for and what it assumes. */
  audience: ShortText.max(300),
  steps: z.array(PathStepSchema).min(4).max(20),
  review: ReviewSchema,
})
export type KnowledgePath = z.infer<typeof KnowledgePathSchema>
export type KnowledgePathInput = z.input<typeof KnowledgePathSchema>

/** Typed authoring helpers. `npm run content:validate` parses and cross-checks the content. */
export const defineComparisons = (items: ComparisonInput[]): Comparison[] => items as Comparison[]
export const definePaths = (items: KnowledgePathInput[]): KnowledgePath[] => items as KnowledgePath[]
