/**
 * Skill drills: the question bank cut by the skill a question exercises
 * rather than by topic. A drill is a filter, so new content joins automatically.
 */
import type { ItemHistory } from './analytics/selectors'
import type { QuestionMeta } from '@/content/meta'
import type { Rng } from './rng'

export interface DrillDef {
  id: string
  title: string
  text: string
  match(q: QuestionMeta): boolean
}

const formats =
  (...list: QuestionMeta['format'][]) =>
  (q: QuestionMeta) =>
    list.includes(q.format)

export const DRILLS: DrillDef[] = [
  { id: 'code-review', title: 'Code review', text: 'Read code as a reviewer and mark every line that must not be merged. Some drills are a whole pull request with several defects.', match: formats('identify-bug', 'concurrency-issue') },
  { id: 'evidence', title: 'Read the evidence', text: 'Thread dumps, GC logs, execution plans, metrics and logs: say what the artefact shows and what to do next.', match: formats('logs-metrics', 'execution-plan', 'sql-analysis') },
  { id: 'low-level-design', title: 'Low-level design', text: 'Design the classes and interfaces for a component, then compare with a rubric. Open questions, best answered aloud or on paper first.', match: (q) => q.tags.includes('low-level-design') },
  { id: 'predict', title: 'Predict the output', text: 'Run the code in your head. Every expected output was produced by really running the snippet.', match: formats('predict-output') },
  { id: 'estimation', title: 'Estimation', text: 'Capacity and sizing questions with tolerance bands. For unlimited practice with fresh numbers, use the generator below.', match: formats('estimation') },
  { id: 'trade-offs', title: 'Compare approaches', text: 'Two or more reasonable designs: pick the one that fits the stated constraints and say what it costs.', match: formats('compare-approaches') },
  { id: 'complexity', title: 'Complexity', text: 'Time and space cost of code and data structures as they behave in a real service.', match: formats('complexity') },
]

export interface DrillStatus {
  drill: DrillDef
  total: number
  attempted: number
  /** Of the attempted, how many were right the last time. */
  correct: number
}

export function drillStatus(questions: readonly QuestionMeta[], history: ReadonlyMap<string, ItemHistory>): DrillStatus[] {
  return DRILLS.map((drill) => {
    const members = questions.filter((q) => drill.match(q))
    const seen = members.map((q) => history.get(q.id)).filter((h) => h !== undefined)
    return { drill, total: members.length, attempted: seen.length, correct: seen.filter((h) => h.lastCorrect).length }
  }).filter((s) => s.total > 0)
}

/** Picks questions for one sitting: never attempted first, then last answered wrong, then the ones not seen for longest. */
export function pickDrillQuestions(drill: DrillDef, questions: readonly QuestionMeta[], history: ReadonlyMap<string, ItemHistory>, count: number, rng: Rng): string[] {
  const members = rng.shuffle(questions.filter((q) => drill.match(q)))
  const rank = (q: QuestionMeta): number => {
    const h = history.get(q.id)
    return !h ? 0 : h.lastCorrect ? 2 : 1
  }
  return members
    .map((q) => ({ q, rank: rank(q), last: history.get(q.id)?.last.answeredAt ?? 0 }))
    .sort((a, b) => a.rank - b.rank || a.last - b.last)
    .slice(0, count)
    .map((x) => x.q.id)
}
