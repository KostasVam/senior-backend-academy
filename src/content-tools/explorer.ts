/**
 * Validation for comparisons and knowledge paths: schema, references to concepts, lessons and
 * items, consistent labels, and the promise of a path (crosses foundation domains, ends in
 * practice that produces evidence).
 */
import type { RawContent } from '@/content/repository'
import {
  ComparisonSchema,
  KnowledgePathSchema,
  type Comparison,
  type KnowledgePath,
  type PathStepKind,
} from '@/domain/content/explorer'

interface Finding {
  level: 'error' | 'warning'
  where: string
  message: string
}

const PRACTICE: ReadonlySet<PathStepKind> = new Set(['question', 'exercise', 'design', 'incident'])

function parseAll<T>(
  items: unknown[],
  schema: {
    safeParse(
      x: unknown,
    ): { success: true; data: T } | { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } }
  },
  prefix: string,
  add: (f: Finding) => void,
): T[] {
  const out: T[] = []
  items.forEach((item, i) => {
    const where = `${prefix}:${(item as { id?: string })?.id ?? `#${i}`}`
    const parsed = schema.safeParse(item)
    if (parsed.success) out.push(parsed.data)
    else
      for (const issue of parsed.error.issues)
        add({ level: 'error', where, message: `schema: ${issue.path.map(String).join('.')} ${issue.message}` })
  })
  return out
}

function duplicateIds(items: { id: string }[], prefix: string, add: (f: Finding) => void) {
  const seen = new Set<string>()
  for (const { id } of items) {
    if (seen.has(id)) add({ level: 'error', where: `${prefix}:${id}`, message: 'duplicate id' })
    seen.add(id)
  }
}

export function validateExplorer(
  raw: RawContent,
  add: (f: Finding) => void,
): { comparisons: Comparison[]; paths: KnowledgePath[] } {
  const concepts = new Map(raw.knowledge.map((c) => [c.id, c]))
  const comparisons = parseAll<Comparison>(raw.comparisons, ComparisonSchema, 'comparison', add)
  duplicateIds(comparisons, 'comparison', add)
  for (const c of comparisons) {
    const where = `comparison:${c.id}`
    const error = (message: string) => add({ level: 'error', where, message })
    for (const id of c.concepts) if (!concepts.has(id)) error(`unknown concept "${id}"`)
    if (new Set(c.concepts).size !== c.concepts.length) error('a concept is listed twice')
    const labels = c.options.map((o) => o.label)
    if (new Set(labels).size !== labels.length) error('two options have the same label')
    for (const o of c.options)
      if (o.concept && !c.concepts.includes(o.concept))
        error(`option "${o.label}" names concept "${o.concept}", which is not in the page's concepts`)
    for (const d of c.decision)
      if (!labels.includes(d.prefer)) error(`the decision guide prefers "${d.prefer}", which is not an option label`)
    for (const l of labels)
      if (!c.decision.some((d) => d.prefer === l))
        add({
          level: 'warning',
          where,
          message: `the decision guide never prefers "${l}"; say when it is the right choice`,
        })
  }

  const lessons = new Map(raw.lessons.map((l) => [l.id, l]))
  const exists: Record<PathStepKind, (id: string) => boolean> = {
    concept: (id) => concepts.has(id),
    lesson: (id) => lessons.has(id),
    comparison: (id) => comparisons.some((c) => c.id === id),
    visualizer: (id) => raw.visualizers.some((v) => (v as { id?: string }).id === id),
    question: (id) => raw.questions.some((q) => q.id === id),
    exercise: (id) => raw.exercises.some((e) => e.id === id),
    design: (id) => raw.designs.some((d) => d.id === id),
    incident: (id) => raw.incidents.some((i) => i.id === id),
    project: (id) => raw.projects.some((p) => (p as { id?: string }).id === id),
  }
  const paths = parseAll<KnowledgePath>(raw.paths, KnowledgePathSchema, 'path', add)
  duplicateIds(paths, 'path', add)
  for (const p of paths) {
    const where = `path:${p.id}`
    const error = (message: string) => add({ level: 'error', where, message })
    const seen = new Set<string>()
    const domains = new Set<string>()
    for (const s of p.steps) {
      const key = `${s.kind}:${s.ref}`
      if (seen.has(key)) error(`step ${key} appears twice`)
      seen.add(key)
      if (!exists[s.kind](s.ref)) {
        error(`unknown ${s.kind} "${s.ref}"`)
        continue
      }
      if (s.kind === 'concept') domains.add(concepts.get(s.ref)!.domain)
      if (s.kind === 'lesson')
        for (const o of lessons.get(s.ref)!.objectives) {
          const c = concepts.get(o.concept)
          if (c) domains.add(c.domain)
        }
    }
    // An item a lesson of the path practises with support is not an independent check afterwards.
    const assisted = new Set(
      p.steps
        .filter((s) => s.kind === 'lesson')
        .flatMap((s) => lessons.get(s.ref)?.segments ?? [])
        .flatMap((g) => (g.type === 'guided' ? [g.item.id] : [])),
    )
    // Every concept on the path should be assessed by practice the path offers, directly or in its lessons.
    const offered = new Set(
      p.steps.flatMap((s) =>
        PRACTICE.has(s.kind)
          ? [s.ref]
          : s.kind === 'lesson'
            ? (lessons.get(s.ref)?.segments ?? []).flatMap((g) =>
                'item' in g ? [g.item.id] : 'items' in g ? g.items.map((i) => i.id) : [],
              )
            : [],
      ),
    )
    for (const s of p.steps) {
      const c = s.kind === 'concept' ? concepts.get(s.ref) : undefined
      if (c && !c.assessments.some((a) => offered.has(a.id)))
        add({ level: 'warning', where, message: `concept ${s.ref} has no practice on this path that is mapped to it` })
    }
    for (const s of p.steps)
      if (PRACTICE.has(s.kind) && assisted.has(s.ref))
        error(
          `step ${s.kind}:${s.ref} is practised with support in a lesson of this path, so it cannot check independently here`,
        )
    if (domains.size < 2) error(`a knowledge path must cross foundation domains; it touches ${domains.size}`)
    if (!p.steps.some((s) => PRACTICE.has(s.kind)))
      error('a knowledge path must include practice that produces evidence (a question, exercise, design or incident)')
  }
  return { comparisons, paths }
}
