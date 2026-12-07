/**
 * Registry entries for interactive visualizers: what a visualizer teaches, what it assumes and
 * leaves out, its prediction challenges and the independent check that produces evidence.
 *
 * The simulation itself lives in `src/domain/sim/<module>.ts`; an entry names its guided
 * scenarios by id. `tests/unit/visualizers.test.ts` replays every scenario, checks the model's
 * invariants after each step, and confirms that each prediction's answer key is what the
 * simulation actually does next.
 */
import { z } from 'zod'
import { ConceptIdSchema } from './knowledge'
import { ItemIdSchema, ReferenceSchema, ReviewSchema } from './schema'

const ShortText = z.string().trim().min(1)
const Md = z.string().trim().min(1)
const Id = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'ids are lowercase kebab-case')

export const VISUALIZER_AREAS = ['backend', 'foundations'] as const

export const PredictionSchema = z.strictObject({
  id: Id,
  scenario: Id,
  /** The prediction is asked before this action of the scenario runs (0 is the first). */
  beforeStep: z.number().int().min(0),
  prompt: Md.max(400),
  options: z
    .array(z.strictObject({ id: Id, text: ShortText.max(200) }))
    .min(2)
    .max(5),
  answer: Id,
  /** Shown after the learner commits: why the simulation did what it did. */
  explanation: Md.max(800),
})
export type Prediction = z.infer<typeof PredictionSchema>

export const VisualizerSchema = z.strictObject({
  id: Id,
  title: ShortText.max(90),
  area: z.enum(VISUALIZER_AREAS),
  summary: Md.max(400),
  /** The concept objectives the visualizer illustrates. */
  objectives: z.array(z.strictObject({ concept: ConceptIdSchema, objective: Id })).min(1),
  level: z.number().int().min(1).max(5),
  minutes: z.number().int().min(3).max(60),
  /** Concepts to know first. */
  prerequisites: z.array(ConceptIdSchema).default([]),
  /** What the learner will be able to explain afterwards. */
  learn: z.array(ShortText.max(200)).min(2).max(6),
  /** What must be true for the model's behaviour to match the real system. */
  assumptions: z.array(ShortText.max(300)).min(1),
  /** What the model leaves out or makes simpler than the real system. */
  simplifications: z.array(ShortText.max(300)).min(1),
  /** The product versions or standards the behaviour is modelled on, when that matters. */
  versions: ShortText.max(200).optional(),
  /** Guided scenario ids, in teaching order; each must exist in the model. */
  scenarios: z.array(Id).min(1),
  predictions: z.array(PredictionSchema).min(1),
  /** Questions in the bank that check the idea independently, through the ordinary attempt pipeline. */
  checks: z.array(ItemIdSchema).min(1),
  /**
   * Where the idea is used in a realistic setting: a design scenario, an incident or a code
   * exercise, with what the learner should transfer. Optional: only where it really applies.
   */
  apply: z
    .array(
      z.strictObject({
        kind: z.enum(['design', 'incident', 'exercise']),
        id: ItemIdSchema,
        why: ShortText.max(300),
      }),
    )
    .max(4)
    .default([]),
  references: z.array(ReferenceSchema).min(1),
  review: ReviewSchema,
})
export type Visualizer = z.infer<typeof VisualizerSchema>
export type VisualizerInput = z.input<typeof VisualizerSchema>

/** Typed authoring helper; `npm run content:validate` parses and cross-checks entries. */
export const defineVisualizer = (v: VisualizerInput): Visualizer =>
  ({ ...v, prerequisites: v.prerequisites ?? [], apply: v.apply ?? [] }) as Visualizer
