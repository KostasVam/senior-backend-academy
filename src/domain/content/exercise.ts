/**
 * Code Lab exercises: tasks solved by writing SQL or Python that really runs
 * in the browser (PostgreSQL and CPython compiled to WebAssembly).
 */
import { z } from 'zod'
import { DifficultySchema, ItemIdSchema, ModuleIdSchema, ReferenceSchema, ReviewSchema } from './schema'

const Md = z.string().trim().min(1)
const ShortText = z.string().trim().min(1)
const LocalId = z.string().regex(/^[a-z0-9][a-z0-9-]*$/)

const exerciseBase = {
  id: ItemIdSchema,
  /** Bump when the task or its grading changes; older attempts then stop counting toward mastery. */
  rev: z.number().int().positive().default(1),
  module: ModuleIdSchema,
  subtopic: LocalId,
  tags: z.array(LocalId).min(1),
  difficulty: DifficultySchema,
  title: ShortText.max(90),
  prompt: Md,
  hints: z.array(Md).min(1),
  /** Shown with the reference solution: why it works, and the alternatives worth knowing. */
  explanation: Md.min(120),
  references: z.array(ReferenceSchema).min(1),
  estimatedMinutes: z.number().int().min(3).max(60),
  review: ReviewSchema,
}

export const SqlExerciseSchema = z.strictObject({
  ...exerciseBase,
  kind: z.literal('sql'),
  /** DDL and seed data, run in a fresh schema before every execution. */
  setup: z.string().min(1),
  starter: z.string(),
  solution: z.string().min(1),
  /** True when the task prescribes the row order. */
  ordered: z.boolean(),
  /**
   * For tasks that change data: a query run after the learner's statements.
   * Its result is graded instead of the result of the statements themselves.
   */
  check: z.string().min(1).optional(),
})
export type SqlExercise = z.infer<typeof SqlExerciseSchema>

export const PythonExerciseSchema = z.strictObject({
  ...exerciseBase,
  kind: z.literal('python'),
  starter: z.string().min(1),
  solution: z.string().min(1),
  /** Optional Python run before the cases (helpers such as a fake clock). */
  testSetup: z.string().optional(),
  /** Each case evaluates `call` and `expect` as Python expressions and compares them with `==`. */
  cases: z
    .array(
      z.strictObject({
        call: z.string().min(1),
        expect: z.string().min(1),
        /** Example cases run with "Run" and are shown in the task; the others run on "Submit". */
        example: z.boolean().optional(),
      }),
    )
    .min(3),
})
export type PythonExercise = z.infer<typeof PythonExerciseSchema>

export const ExerciseSchema = z.discriminatedUnion('kind', [SqlExerciseSchema, PythonExerciseSchema])
export type Exercise = z.infer<typeof ExerciseSchema>
export type ExerciseInput = z.input<typeof ExerciseSchema>
