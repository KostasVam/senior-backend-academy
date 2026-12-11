/**
 * Specializations (Part 6, P6.11): curated tracks over the one concept registry and the
 * existing curriculum. A specialization owns no questions and no concepts: its stages point at
 * registry concepts, at existing lessons, visualizers, comparisons, exercises, designs,
 * incidents and projects, and at question-bank subtopics. Its assessment is the questions the
 * registry already maps to its concepts, through Test Out and ordinary practice.
 *
 * A specialization describes learning goals. It is not a certification, and completing one
 * qualifies nobody for regulated or specialist engineering work; `boundaries` says so in each
 * track's own terms.
 */
import { z } from 'zod'
import { ConceptIdSchema } from './knowledge'
import { PATH_STEP_KINDS } from './explorer'
import { ReviewSchema } from './schema'

const ShortText = z.string().trim().min(1)
const Id = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'ids are lowercase kebab-case')
/** A question-bank subtopic, `module/subtopic`. */
const SubtopicKey = z.string().regex(/^[a-z0-9-]+\/[a-z0-9-]+$/, 'a subtopic is module/subtopic')

/**
 * A step: the knowledge-path step, except that a project step may name a stage,
 * `project/stage`, so that a track can point at the part of a project that practises it.
 */
export const SpecializationStepSchema = z
  .strictObject({
    kind: z.enum(PATH_STEP_KINDS),
    ref: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*(\/[a-z0-9]+(-[a-z0-9]+)*)?$/, 'ids are lowercase kebab-case'),
    why: ShortText.max(300),
  })
  .refine((s) => s.kind === 'project' || !s.ref.includes('/'), { message: 'only a project step may name a stage' })
export type SpecializationStep = z.infer<typeof SpecializationStepSchema>

export const SpecializationStageSchema = z.strictObject({
  id: Id,
  title: ShortText.max(90),
  summary: ShortText.max(600),
  /** Core concepts of the stage, from the registry. Their mapped questions are the stage's assessment. */
  concepts: z.array(ConceptIdSchema).min(1).max(12),
  /** Existing resources, in a recommended order: lessons, visualizers, comparisons, practice, projects. */
  steps: z.array(SpecializationStepSchema).max(16).default([]),
  /** Question-bank subtopics for topics the registry does not hold as concepts (frameworks, tools). */
  practice: z.array(SubtopicKey).max(8).default([]),
})
export type SpecializationStage = z.infer<typeof SpecializationStageSchema>

export const SpecializationSchema = z.strictObject({
  id: Id,
  /** `track`: one of the ten specializations. `extension`: the cross-track Staff pathway. */
  kind: z.enum(['track', 'extension']),
  title: ShortText.max(90),
  summary: ShortText.max(400),
  /** Who it is for. */
  audience: ShortText.max(400),
  /** Concepts to know first. Test Out can check them. */
  foundations: z.array(ConceptIdSchema).max(16).default([]),
  /** What the learner can do at the end, each starting with a verb. */
  objectives: z.array(ShortText.max(240)).min(3).max(8),
  stages: z.array(SpecializationStageSchema).min(2).max(10),
  /** Optional advanced concepts, beyond the core. */
  advanced: z.array(ConceptIdSchema).max(16).default([]),
  /** Engineering projects, or project stages (`project/stage`), relevant to the track. */
  projects: z.array(z.strictObject({ ref: z.string().min(1), why: ShortText.max(300) })).default([]),
  /** The suggested capstone project. */
  capstone: z.strictObject({ project: Id, why: ShortText.max(400) }).optional(),
  /** An existing learning goal whose scope covers the track, for the daily plan. */
  goalId: Id.optional(),
  /** What the track is not: the limits of its claims, in its own terms. */
  boundaries: z.array(ShortText.max(400)).min(1).max(6),
  review: ReviewSchema,
})
export type Specialization = z.infer<typeof SpecializationSchema>
export type SpecializationInput = z.input<typeof SpecializationSchema>

/** Typed authoring helper; `npm run content:validate` parses and cross-checks specializations. */
export const defineSpecialization = (s: SpecializationInput): Specialization => SpecializationSchema.parse(s)

/** Every core concept of a specialization, in stage order, without repeats. */
export function coreConcepts(s: Pick<Specialization, 'stages'>): string[] {
  return [...new Set(s.stages.flatMap((st) => st.concepts))]
}
