/**
 * Lessons: ordered segments that teach one or more registry concepts.
 *
 * - A lesson declares the concept objectives it serves and refers to existing items for
 *   practice and assessment. It never copies a question.
 * - Segment types follow the instructional sequence in docs/LEARNING_SCIENCE.md:
 *   explanation at several depths, diagrams, worked examples, guided practice, then
 *   independent recall, application and transfer.
 * - Not every lesson has every stage; the lesson engine picks the stages a learner needs
 *   from the evidence they already have.
 * - Reading a segment is recorded as a learning event and never counts as evidence.
 *   Guided practice is recorded as assisted. Only the independent stages produce
 *   independent evidence.
 */
import { z } from 'zod'
import { ConceptIdSchema, LevelSchema, ResourceRefSchema } from './knowledge'
import { ExhibitSchema, LanguageSchema, ReviewSchema } from './schema'

const Md = z.string().trim().min(1)
const ShortText = z.string().trim().min(1)
const LocalId = z.string().regex(/^[a-z0-9][a-z0-9-]*$/, 'ids are lowercase kebab-case')

/** The four depths of explanation. A learner can switch between those a segment provides. */
export const DEPTHS = ['refresher', 'foundational', 'mechanism', 'production'] as const
export type Depth = (typeof DEPTHS)[number]
export const DEPTH_LABEL: Record<Depth, string> = {
  refresher: 'Quick refresher',
  foundational: 'Foundational explanation',
  mechanism: 'Mechanism deep dive',
  production: 'Production application',
}

/** An existing item used inside a lesson. Only items that are scored can be practised. */
const PracticeRefSchema = z.strictObject({
  kind: z.enum(['question', 'exercise', 'design', 'incident']),
  id: z.string().min(1),
})
export type PracticeRef = z.infer<typeof PracticeRefSchema>

const CodeSchema = z.strictObject({ language: LanguageSchema, code: z.string().min(1) })

const WorkedStepSchema = z.strictObject({
  /** What is done in this step. */
  text: Md,
  /** Why the step is needed. Required: a step without its reason teaches a recipe, not a method. */
  why: Md,
  /** The state after the step: a table of values, memory contents, a timeline so far. */
  state: Md.optional(),
  code: CodeSchema.optional(),
  /** In a completion problem, the learner writes this step before it is revealed. */
  learnerCompletes: z.boolean().optional(),
})

const segmentBase = {
  id: LocalId,
  title: ShortText.max(90),
}

export const SegmentSchema = z.discriminatedUnion('type', [
  z.strictObject({
    ...segmentBase,
    type: z.literal('prerequisites'),
    /** Shown with the learner's evidence for each, and a way to study or test out of the missing ones. */
    concepts: z.array(ConceptIdSchema).min(1),
  }),
  z.strictObject({
    ...segmentBase,
    type: z.literal('diagnostic'),
    /** A short check of what the learner already knows; good results let them skip the explanation. */
    items: z.array(PracticeRefSchema).min(1).max(5),
  }),
  z.strictObject({
    ...segmentBase,
    type: z.literal('explanation'),
    /** At least one depth. Markdown. */
    depths: z
      .strictObject({ refresher: Md.optional(), foundational: Md.optional(), mechanism: Md.optional(), production: Md.optional() })
      .refine((d) => Object.values(d).some(Boolean), 'an explanation needs at least one depth'),
    /** Simplifications the text makes on purpose, so they are never mistaken for the full truth. */
    simplifications: z.array(ShortText).optional(),
  }),
  z.strictObject({
    ...segmentBase,
    type: z.literal('diagram'),
    /** What the learner should notice. Every diagram has an educational purpose. */
    purpose: Md,
    exhibit: ExhibitSchema,
    /** Full text alternative for screen readers and for anyone who prefers text. */
    alt: Md.min(40),
  }),
  z.strictObject({
    ...segmentBase,
    type: z.literal('worked-example'),
    problem: Md,
    assumptions: z.array(ShortText).min(1),
    steps: z.array(WorkedStepSchema).min(2),
    result: Md,
    /** A plausible wrong approach and why it fails. */
    incorrectApproach: z.strictObject({ approach: Md, whyItFails: Md }),
    /** The independent exercise that follows the example. */
    next: PracticeRefSchema.optional(),
  }),
  z.strictObject({
    ...segmentBase,
    type: z.literal('guided'),
    /** Practice with support visible: hints are offered and the attempt is recorded as assisted. */
    item: PracticeRefSchema,
    support: Md,
  }),
  z.strictObject({
    ...segmentBase,
    type: z.literal('recall'),
    /** A question answered from memory. A choice question is asked recall-first: the options appear only after the learner writes an answer. */
    item: PracticeRefSchema,
  }),
  z.strictObject({ ...segmentBase, type: z.literal('application'), item: PracticeRefSchema }),
  z.strictObject({
    ...segmentBase,
    type: z.literal('transfer'),
    item: PracticeRefSchema,
    /** How the context differs from the one taught, in one sentence. */
    shift: Md,
  }),
  z.strictObject({ ...segmentBase, type: z.literal('summary'), points: z.array(Md).min(2).max(8) }),
])
export type Segment = z.infer<typeof SegmentSchema>
export type SegmentType = Segment['type']

/** Stages whose attempts are independent evidence. */
export const INDEPENDENT_STAGES: readonly SegmentType[] = ['diagnostic', 'recall', 'application', 'transfer']

export const LessonSchema = z.strictObject({
  id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  title: ShortText.max(90),
  /** The concept objectives this lesson teaches, by registry id. */
  objectives: z.array(z.strictObject({ concept: ConceptIdSchema, objective: LocalId })).min(1),
  /** Target learning level. */
  level: LevelSchema,
  /** Concepts to understand first. Usually the taught concepts' prerequisites. */
  prerequisites: z.array(ConceptIdSchema),
  /** Expected duration for a learner who takes every stage. */
  minutes: z.number().int().min(5).max(120),
  segments: z.array(SegmentSchema).min(2),
  /**
   * The assessment checkpoints: independent segments that must be attempted for the lesson
   * to count as completed. Completing a lesson is a learning event, not evidence of mastery;
   * the evidence comes from the attempts themselves.
   */
  completion: z.strictObject({ attempt: z.array(LocalId).min(1) }),
  /** Further reading and resources beyond the segments. */
  resources: z.array(ResourceRefSchema).default([]),
  review: ReviewSchema,
})
export type LessonInput = z.input<typeof LessonSchema>
export type Lesson = z.infer<typeof LessonSchema>
