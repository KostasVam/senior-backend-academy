/**
 * Primers: a short orientation for each subtopic, read before practising it.
 * A primer says what matters and what interviewers probe; it is not a substitute
 * for the reading list, which the roadmap shows next to it.
 */
import { z } from 'zod'
import { ModuleIdSchema, ReviewSchema } from './schema'

const Md = z.string().trim().min(1)

export const PrimerSchema = z.strictObject({
  module: ModuleIdSchema,
  subtopic: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
  /** The subtopic in one or two short paragraphs: what it is about and why it matters in production. */
  summary: Md.min(200).max(1400),
  /** The facts and mechanisms to be able to explain without notes. */
  keyPoints: z.array(Md.max(420)).min(4).max(8),
  /** Mistakes experienced engineers still make here. */
  pitfalls: z.array(Md.max(420)).min(2).max(5),
  /** What a senior or staff interviewer probes, and what a strong answer shows. */
  interviewAngle: Md.min(80).max(700),
  review: ReviewSchema,
})
export type Primer = z.infer<typeof PrimerSchema>
