/**
 * Validation for learning goals (src/content/goals.ts): each goal must parse, and everything it
 * names (concepts, the staged track) must exist in the content. A goal is a view over the one
 * registry, so a dangling reference would silently shrink its scope.
 */
import { GOALS } from '@/content/goals'
import type { RawContent } from '@/content/repository'
import { GoalSchema, type Goal } from '@/domain/content/goal'

interface Finding {
  level: 'error' | 'warning'
  where: string
  message: string
}

export function validateGoals(
  raw: RawContent,
  add: (f: Finding) => void,
  options: { partial?: boolean } = {},
  goals: readonly unknown[] = GOALS,
): void {
  const parsed: Goal[] = []
  goals.forEach((g, i) => {
    const r = GoalSchema.safeParse(g)
    if (r.success) parsed.push(r.data)
    else
      add({
        level: 'error',
        where: `goal #${i}`,
        message: r.error.issues.map((x) => `${x.path.join('.')}: ${x.message}`).join('; '),
      })
  })
  const seen = new Set<string>()
  for (const g of parsed) {
    if (seen.has(g.id)) add({ level: 'error', where: `goal:${g.id}`, message: 'duplicate goal id' })
    seen.add(g.id)
  }
  if (options.partial) return
  const concepts = new Set(raw.knowledge.map((c) => c.id))
  const tracks = new Set(raw.tracks.map((t) => t.id))
  for (const g of parsed) {
    const error = (message: string) => add({ level: 'error', where: `goal:${g.id}`, message })
    for (const id of g.scope.concepts ?? []) if (!concepts.has(id)) error(`unknown concept "${id}" in scope`)
    for (const id of Object.keys(g.relevance ?? {}))
      if (!concepts.has(id)) error(`unknown concept "${id}" in relevance`)
    if (g.trackId && !tracks.has(g.trackId)) error(`unknown track "${g.trackId}"`)
    if (g.kind === 'interview' && !g.horizonDays && !g.usePriorities)
      error('an interview goal needs horizonDays, or usePriorities with the interview date from the settings')
    if (g.kind === 'scope' && g.horizonDays) error('only an interview goal has a horizon')
  }
}
