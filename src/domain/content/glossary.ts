/**
 * The glossary of abbreviations and alternate terms, used by search. An entry expands a term
 * and points to the registry concepts and modules that explain it; it does not define the
 * concept itself (the concept summary does). A term that means different things in different
 * areas has one entry per meaning, each with its context.
 */
import { z } from 'zod'
import { ConceptIdSchema } from './knowledge'
import { ModuleIdSchema } from './schema'

const ShortText = z.string().trim().min(1)

export const GlossaryTermSchema = z.strictObject({
  /** As written, for example `MVCC` or `CI/CD`. */
  term: ShortText.max(24),
  /** What the letters stand for, or the fuller name. */
  expansion: ShortText.max(100),
  /** The area in which the term has this meaning, for example "Kafka" or "Databases". */
  context: ShortText.max(60),
  concepts: z.array(ConceptIdSchema).default([]),
  modules: z.array(ModuleIdSchema).default([]),
  /** Only when the term is easy to confuse: what it does not mean here. */
  note: ShortText.max(240).optional(),
})
export type GlossaryTermInput = z.input<typeof GlossaryTermSchema>
export type GlossaryTerm = z.infer<typeof GlossaryTermSchema>

export function defineGlossary(terms: GlossaryTermInput[]): GlossaryTerm[] {
  return terms.map((t) => ({ ...t, concepts: t.concepts ?? [], modules: t.modules ?? [] }))
}
