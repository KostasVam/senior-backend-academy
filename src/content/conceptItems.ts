/**
 * Part 9B.1: the item bodies a concept page shows, from the start-up metadata alone, so that the
 * page loads those files and not the whole curriculum (router: `concepts/:id`).
 *
 * The page's handbook (src/domain/concepts/handbook.ts) reads: the lessons that teach the concept
 * (their explanations, diagrams, worked examples and summaries), the lesson segments the handbook
 * index assigns to it, its primers, and its assessment items. Everything else on the page comes
 * from the metadata. tests/unit/conceptLoading.test.ts checks, for every concept, that the page's
 * content is the same as with the full curriculum.
 */
import type { BodyRef } from './meta'
import type { MetaIndex } from './repository'

export function conceptItems(conceptId: string, meta: MetaIndex): BodyRef[] {
  const concept = meta.knowledgeById.get(conceptId)
  if (!concept) return []
  const refs = new Map<string, BodyRef>()
  const add = (ref: BodyRef) => refs.set(`${ref.kind}:${ref.id}`, ref)
  for (const a of concept.assessments) add({ kind: a.kind, id: a.id })
  for (const r of concept.resources) if (r.kind === 'primer') add({ kind: 'primer', id: r.id })
  for (const l of meta.lessons) if (l.objectives.some((o) => o.concept === conceptId)) add({ kind: 'lesson', id: l.id })
  for (const entry of meta.handbook) {
    if (entry.concept !== conceptId) continue
    for (const ref of entry.segments) add({ kind: 'lesson', id: ref.split('/')[0] ?? '' })
  }
  return [...refs.values()].filter((r) => r.id !== '')
}
