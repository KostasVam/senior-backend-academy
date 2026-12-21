/**
 * Part 9B (P9B.6, AI-033): the scheduling simulator over the real curriculum. Every policy,
 * learner, length of day and horizon; results are scheduling behaviour, not retention.
 *
 *   npm run bench -- --suite schedule --profile real
 */
import { loadRawContent } from '@/content/repository'
import { POLICIES, SIM_LEARNERS, simConcepts, simulate, type SimResult } from '@/domain/plan/simulate'

export const HORIZONS = [30, 90, 180] as const
export const BUDGETS = [5, 10, 15, 30, 45, 60, 90] as const

export async function run(): Promise<{ suite: string; results: SimResult[]; markdown: string }> {
  const raw = await loadRawContent()
  const concepts = simConcepts(raw)
  const results: SimResult[] = []
  for (const days of HORIZONS)
    for (const minutes of BUDGETS)
      for (const learner of SIM_LEARNERS)
        for (const policy of POLICIES) results.push(simulate({ concepts, policy, learner, days, minutes, seed: 7 }))
  return { suite: 'schedule', results, markdown: report(results, concepts.length) }
}

function report(results: SimResult[], concepts: number): string {
  const lines = [
    `Concepts in the real curriculum: ${concepts}. Learners: ${SIM_LEARNERS.map((l) => `${l.id} (success ${l.success}, ${l.daysPerWeek} days a week, backlog ${l.backlog})`).join('; ')}.`,
    '',
  ]
  for (const days of HORIZONS) {
    lines.push(`## ${days} days`, '', '| Learner | Minutes | Policy | New concepts | Reviews done | Backlog end (max) | Max review delay (days) | Review-starved days | Longest gap without new | Unused min | Over budget |', '| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |')
    for (const r of results.filter((x) => x.days === days))
      lines.push(`| ${r.learner} | ${r.minutes} | ${r.policy} | ${r.conceptsIntroduced} | ${r.reviewsDone} | ${r.backlogEnd} (${r.backlogMax}) | ${r.maxReviewDelayDays} | ${r.reviewStarvedDays} | ${r.longestNewGap} | ${r.unusedMinutes} | ${r.budgetViolations} |`)
    lines.push('')
  }
  return lines.join('\n')
}
