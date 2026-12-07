/** Validation for the glossary: schema, known concepts and modules, one entry per term and context. */
import type { RawContent } from '@/content/repository'
import { GlossaryTermSchema, type GlossaryTerm } from '@/domain/content/glossary'

interface Finding {
  level: 'error' | 'warning'
  where: string
  message: string
}

export function validateGlossary(raw: RawContent, add: (f: Finding) => void): GlossaryTerm[] {
  const terms: GlossaryTerm[] = []
  raw.glossary.forEach((item, i) => {
    const parsed = GlossaryTermSchema.safeParse(item)
    const where = `glossary:${(item as { term?: string })?.term ?? `#${i}`}`
    if (parsed.success) terms.push(parsed.data)
    else for (const issue of parsed.error.issues) add({ level: 'error', where, message: `schema: ${issue.path.join('.')} ${issue.message}` })
  })
  const concepts = new Set(raw.knowledge.map((c) => c.id))
  const seen = new Set<string>()
  for (const t of terms) {
    const where = `glossary:${t.term}`
    const key = `${t.term.toLowerCase()}|${t.context.toLowerCase()}`
    if (seen.has(key)) add({ level: 'error', where, message: `"${t.term}" appears twice in the context "${t.context}"` })
    seen.add(key)
    for (const c of t.concepts) if (!concepts.has(c)) add({ level: 'error', where, message: `unknown concept "${c}"` })
    if (!t.concepts.length && !t.modules.length) add({ level: 'error', where, message: 'points to no concept and no module' })
  }
  const senses = new Map<string, number>()
  for (const t of terms) senses.set(t.term.toLowerCase(), (senses.get(t.term.toLowerCase()) ?? 0) + 1)
  for (const t of terms)
    if ((senses.get(t.term.toLowerCase()) ?? 0) > 1 && !t.note)
      add({ level: 'warning', where: `glossary:${t.term}`, message: 'the term has several meanings; add a note that tells them apart' })
  return terms
}
