/**
 * Part 9B.1: a concept page loads only its own items (src/content/conceptItems.ts) instead of the
 * whole curriculum. For every concept, what the page shows must be exactly what it showed with the
 * full curriculum: the handbook (explanations, diagrams, worked examples, summaries, primers,
 * misconceptions, production notes, open questions, follow-ups, exercises, labs, incidents and the
 * views offered), the Test Out offer, the titles of its assessment items, its lessons, paths,
 * comparisons, visualizers, projects and specializations.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { metaOf } from '@/app/store'
import { conceptItems } from '@/content/conceptItems'
import { buildIndex, loadItems, loadSpecializations, type ContentIndex, type MetaIndex } from '@/content/repository'
import { subtopicKey } from '@/content/curriculum'
import { conceptHandbook } from '@/domain/concepts/handbook'
import { lessonsTeaching } from '@/domain/concepts/next'
import { comparisonsOf, pathsThrough } from '@/domain/concepts/paths'
import { visualizersOf } from '@/domain/concepts/integration'
import { canonical } from '@/domain/sync/canonical'
import { testContent } from '../helpers'

let full: ContentIndex
let meta: MetaIndex
beforeAll(async () => {
  full = await testContent()
  meta = metaOf(full)
})

/** The index a concept page would have if exactly its items were loaded, and nothing else. */
function onlyItems(conceptId: string): ContentIndex {
  const refs = conceptItems(conceptId, meta)
  const want = new Set(refs.map((r) => `${r.kind}:${r.id}`))
  const has = (kind: string, id: string) => want.has(`${kind}:${id}`)
  const loadedPrimers = full.primers.filter((p) => has('primer', subtopicKey(p.module, p.subtopic)))
  const keys = new Set(loadedPrimers.map((p) => subtopicKey(p.module, p.subtopic)))
  return buildIndex({
    ...full,
    questions: full.questions.filter((q) => has('question', q.id)),
    designs: full.designs.filter((d) => has('design', d.id)),
    incidents: full.incidents.filter((i) => has('incident', i.id)),
    exercises: full.exercises.filter((e) => has('exercise', e.id)),
    lessons: full.lessons.filter((l) => has('lesson', l.id)),
    projects: [],
    // As loadItems does: primer metadata, with the bodies of the primers asked for.
    primers: [...loadedPrimers, ...(meta.primers as ContentIndex['primers']).filter((p) => !keys.has(subtopicKey(p.module, p.subtopic)))],
    specializations: [],
  })
}

/** What the concept page renders from content, given the index it has. */
function pageOf(conceptId: string, content: ContentIndex, lists: MetaIndex | ContentIndex) {
  const concept = content.knowledgeById.get(conceptId)!
  const assessmentTitle = (m: { kind: string; id: string }) =>
    m.kind === 'question'
      ? content.questionById.get(m.id)?.title
      : m.kind === 'exercise'
        ? content.exerciseById.get(m.id)?.title
        : m.kind === 'design'
          ? content.designById.get(m.id)?.title
          : content.incidentById.get(m.id)?.title
  return canonical({
    handbook: conceptHandbook(concept, content),
    questionCount: concept.assessments.filter((m) => m.kind === 'question' && content.questionById.has(m.id)).length,
    titles: concept.assessments.map(assessmentTitle),
    lessons: lessonsTeaching(conceptId, lists.lessons).map((l) => [l.id, l.title]),
    paths: pathsThrough(conceptId, lists.paths, lists.lessons).map((p) => p.id),
    compared: comparisonsOf(conceptId, lists.comparisons).map((c) => c.id),
    visualizers: visualizersOf(conceptId, content.visualizers).map((v) => v.id),
    projects: lists.projects.filter((p) => p.objectives.some((o) => o.concept === conceptId)).map((p) => [p.id, p.title]),
  })
}

describe('a concept page with only its own items', () => {
  it('shows, for every concept, exactly what it shows with the full curriculum', () => {
    expect(full.knowledge.length).toBeGreaterThan(100)
    const different = full.knowledge.filter((c) => pageOf(c.id, onlyItems(c.id), meta) !== pageOf(c.id, full, full)).map((c) => c.id)
    expect(different).toEqual([])
  })

  it('asks for far fewer items than the curriculum holds', () => {
    const total = full.questions.length + full.lessons.length + full.exercises.length + full.designs.length + full.incidents.length + full.primers.length
    const largest = Math.max(...full.knowledge.map((c) => conceptItems(c.id, meta).length))
    expect(largest).toBeLessThan(total / 5)
  })

  it('asks for nothing for an unknown concept', () => {
    expect(conceptItems('no-such-concept', meta)).toEqual([])
  })

  it('loads through the repository what the page needs, primers with their key points', async () => {
    const withPrimer = full.knowledge.find((c) => c.resources.some((r) => r.kind === 'primer') && c.assessments.length > 0)!
    const scoped = await loadItems(conceptItems(withPrimer.id, meta), meta)
    expect(pageOf(withPrimer.id, scoped, meta)).toBe(pageOf(withPrimer.id, full, full))
    const primerId = withPrimer.resources.find((r) => r.kind === 'primer')!.id
    expect(scoped.primerBySubtopic.get(primerId)).toEqual(full.primerBySubtopic.get(primerId))
  })

  it('lists the same specialization tracks as the full curriculum', async () => {
    expect(canonical(await loadSpecializations())).toBe(canonical(full.specializations))
  })
})
