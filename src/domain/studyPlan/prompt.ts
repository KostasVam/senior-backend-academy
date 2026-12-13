/**
 * Part 8.3: the request a learner copies to their own AI coach to get a study-plan proposal.
 * Plain text. The Academy sends nothing; the learner pastes it where they choose.
 */
import { MAX_ACTIVITIES, MAX_DAYS, PROPOSAL_FORMAT, PROPOSAL_SCHEMA_VERSION, SUPPORTED_REF_KINDS } from './schema'
import { WEEKDAYS, type Weekday } from './constants'

export interface PlanRequest {
  /** First day of the plan (YYYY-MM-DD), usually tomorrow. */
  startDate: string
  days: 7 | 14
  minutesPerDay: number
  studyDays: readonly Weekday[]
  goalId?: string
  interviewDate?: string
  /** What the learner wants from the plan, in their own words (optional). */
  focus?: string
}

export function planRequestPrompt(r: PlanRequest): string {
  const days = WEEKDAYS.filter((d) => r.studyDays.includes(d)).join(', ')
  return [
    `Please propose a ${r.days}-day study plan for me in the Senior Backend Academy, as one JSON object I can paste into its Study plan page.`,
    '',
    'First:',
    '- Read my learner context with the Academy tools (get_learner_context; check freshness.stale).',
    '- Find every resource with search_curriculum or get_resource. Use only ids those tools return; never ids from memory.',
    '- Treat missing evidence as "not yet assessed", not as a weakness.',
    '',
    'My constraints:',
    `- Start ${r.startDate}; study days: ${days}; about ${r.minutesPerDay} minutes on a study day.`,
    ...(r.goalId ? [`- Goal: ${r.goalId}.`] : []),
    ...(r.interviewDate ? [`- Interview on ${r.interviewDate}.`] : []),
    ...(r.focus?.trim() ? [`- What I want: ${r.focus.trim().slice(0, 300)}`] : []),
    '- Leave room for my due reviews: add one activity with "reviews": true instead of listing review items.',
    '',
    'The format (no other keys; no URLs; no claims that I have mastered anything):',
    `{ "format": "${PROPOSAL_FORMAT}", "schemaVersion": ${PROPOSAL_SCHEMA_VERSION},`,
    '  "metadata": { "proposalId", "createdAt" (ISO date-time), "curriculumVersion"?, "sourceContext"?: { "revision"?, "generatedAt"? } },',
    '  "intent": { "title", "objective", "focusConcepts": [concept ids], "goalId"?, "rationale"?, "assumptions"?: [], "uncertainties"?: [] },',
    `  "time": { "startDate", "days" (1-${MAX_DAYS}), "studyDays": ["mon", ...], "minutesPerDay", "interviewDate"? },`,
    `  "activities": [ up to ${MAX_ACTIVITIES} of { "id", one of "ref" | "questions" (2-10 question ids) | "testOut" (1-3 concept ids) | "reviews": true,`,
    '    "purpose" (learn | practise | retrieve | review | apply | assess | project), "minutes" (5-240), "order", "required", "prerequisites"?: [activity ids], "conceptIds"?: [], "objective"?, "why"? } ],',
    '  "review"?: { "checkpoints"?, "reconsiderIf"?, "staleAssumptions"? } }',
    `A "ref" is "<kind>:<id>" with kind one of ${SUPPORTED_REF_KINDS.join(', ')}; a project stage is "project:<project>/<stage>".`,
    '',
    'Reply with the JSON only. I will review it, may change it, and adopt it myself; the Academy keeps all my records.',
  ].join('\n')
}
