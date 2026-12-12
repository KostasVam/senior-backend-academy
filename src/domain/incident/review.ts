/**
 * Incident review: feedback by dimension, and the postmortem. Four dimensions come from the
 * deterministic 100-point score (what the scenario can judge objectively from choices); the
 * other three are judgment, ticked against a transparent rubric by the learner or someone
 * acting as interviewer, and never added to the score.
 */
import type { IncidentScenario, RubricCriterion } from '@/domain/content/schema'
import { capText, leadershipMarkdown, type LeadershipState } from './leadership'

export const REVIEW_DIMENSIONS = [
  { id: 'efficiency', label: 'Diagnostic efficiency', kind: 'scored' },
  { id: 'evidence', label: 'Evidence quality', kind: 'judgment' },
  { id: 'reasoning', label: 'Root-cause reasoning', kind: 'both' },
  { id: 'mitigation', label: 'Mitigation appropriateness', kind: 'scored' },
  { id: 'recovery', label: 'Recovery verification', kind: 'judgment' },
  { id: 'fix', label: 'Long-term corrective action', kind: 'scored' },
  { id: 'communication', label: 'Communication', kind: 'judgment' },
] as const
export type JudgmentDimension = 'evidence' | 'reasoning' | 'recovery' | 'communication'

/** Used when an incident has no rubric of its own for a dimension. */
export const GENERAL_INCIDENT_RUBRIC: Record<
  Exclude<JudgmentDimension, 'communication'>,
  readonly RubricCriterion[]
> = {
  evidence: [
    {
      id: 'specific',
      text: 'Cited what specific evidence showed, not only that it was looked at',
      weight: 2,
      level: 'must',
    },
    {
      id: 'contradiction',
      text: 'Noticed evidence that contradicted an early hypothesis and changed course',
      weight: 2,
      level: 'senior',
    },
    {
      id: 'correlation',
      text: 'Separated correlation in time from a demonstrated mechanism',
      weight: 1,
      level: 'senior',
    },
  ],
  reasoning: [
    { id: 'mechanism', text: 'The written diagnosis names a mechanism, not just a symptom', weight: 3, level: 'must' },
    {
      id: 'alternative',
      text: 'Explains why the most plausible alternative is less likely',
      weight: 2,
      level: 'senior',
    },
    { id: 'falsifier', text: 'States what evidence would change the conclusion', weight: 1, level: 'staff' },
  ],
  recovery: [
    {
      id: 'signals',
      text: 'Named the signals that show recovery and the baseline to compare them with',
      weight: 2,
      level: 'must',
    },
    { id: 'separate', text: 'Kept service recovery apart from root-cause elimination', weight: 2, level: 'must' },
    {
      id: 'invariants',
      text: 'Checked that business invariants held (no lost, duplicated or stuck work)',
      weight: 2,
      level: 'senior',
    },
  ],
}

/** The rubric for a judgment dimension: the incident's own if it has one, else the general one. */
export function rubricFor(scenario: IncidentScenario, dim: JudgmentDimension): readonly RubricCriterion[] {
  if (dim === 'communication') return scenario.notesRubric
  return scenario.lab?.rubric?.[dim] ?? GENERAL_INCIDENT_RUBRIC[dim]
}

/** Tick keys are `<dimension>:<criterion id>`, kept apart from the score. */
export function judgmentTally(scenario: IncidentScenario, ticks: Readonly<Record<string, boolean>>) {
  return (['evidence', 'reasoning', 'recovery', 'communication'] as const).map((dim) => {
    const rubric = rubricFor(scenario, dim)
    const total = rubric.reduce((s, c) => s + c.weight, 0)
    const ticked = rubric.filter((c) => ticks[`${dim}:${c.id}`]).reduce((s, c) => s + c.weight, 0)
    return { dim, ticked, total }
  })
}

/**
 * Postmortem sections. The ids of the first fourteen are stable, so postmortems saved before
 * Part 7B still render. Sections marked `optional` were added for causal analysis
 * (GAP-REL-RCA-POSTMORTEM-WRITING): they are not counted as missing and are exported only when written.
 */
export const POSTMORTEM_FIELDS = [
  { id: 'summary', label: 'Incident summary', hint: 'Two or three sentences a reader outside the team understands.' },
  {
    id: 'context',
    label: 'Context',
    hint: 'What the system and the team looked like beforehand: load, recent changes, planned work, who was on call.',
    optional: true,
  },
  {
    id: 'timeline',
    label: 'Timeline',
    hint: 'Key moments with times: start, detection, escalation, mitigation, recovery.',
  },
  { id: 'impact', label: 'User impact', hint: 'Who was affected, how, for how long, and how you know.' },
  {
    id: 'trigger',
    label: 'Trigger',
    hint: 'The event that set it off. A trigger is often harmless on its own; say why it was not this time.',
    optional: true,
  },
  {
    id: 'mechanism',
    label: 'Mechanism',
    hint: 'How the trigger became user impact, step by step, and what kept it going.',
    optional: true,
  },
  { id: 'rootCause', label: 'Technical root cause', hint: 'The mechanism, in system terms.' },
  {
    id: 'contributing',
    label: 'Contributing factors',
    hint: 'System conditions and process weaknesses that made it possible or worse: defaults, missing tests, missing limits, review gaps.',
  },
  {
    id: 'missingSafeguards',
    label: 'Missing safeguards',
    hint: 'Limits, alerts, tests or reviews that would have stopped or shortened it, and why they were not in place.',
    optional: true,
  },
  {
    id: 'detection',
    label: 'Detection',
    hint: 'How it was noticed, how long that took, and what would have caught it sooner.',
  },
  {
    id: 'detectionDelay',
    label: 'Detection delay',
    hint: 'Time from the start of impact to the first page or report, and what made it that long.',
    optional: true,
  },
  { id: 'mitigation', label: 'Mitigation', hint: 'What restored service and its side effects.' },
  {
    id: 'mitigationDelay',
    label: 'Mitigation delay',
    hint: 'Time from detection to mitigation, and what slowed it: diagnosis, access, approvals, rollout time.',
    optional: true,
  },
  { id: 'recovery', label: 'Recovery', hint: 'How recovery was verified, and any data or work that needed repair.' },
  {
    id: 'uncertainty',
    label: 'Uncertainty',
    hint: 'What is still unknown or assumed, and what evidence would confirm or change the analysis.',
    optional: true,
  },
  { id: 'wentWell', label: 'What went well', hint: '' },
  { id: 'wentPoorly', label: 'What went poorly', hint: '' },
  {
    id: 'corrective',
    label: 'Corrective actions',
    hint: 'Changes that remove this cause, each with an owner role and a way to verify it.',
  },
  { id: 'preventive', label: 'Preventive actions', hint: 'Changes that stop this class of problem.' },
  {
    id: 'monitoring',
    label: 'Monitoring improvements',
    hint: 'Alerts, dashboards or traces that would shorten detection or diagnosis.',
  },
  { id: 'followUp', label: 'Follow-up verification', hint: 'How and when you will check that the actions worked.' },
] as const
export type PostmortemField = (typeof POSTMORTEM_FIELDS)[number]['id']

/** True for the causal-analysis sections added in Part 7B. */
export const isOptionalPostmortemField = (f: (typeof POSTMORTEM_FIELDS)[number]): boolean =>
  'optional' in f && f.optional
/** Length cap of each optional causal-analysis section (the fourteen older sections keep no cap). */
export const OPTIONAL_POSTMORTEM_CAP = 2000

/** The stored value of a postmortem section: optional sections are sanitised and capped. */
export function postmortemValue(f: (typeof POSTMORTEM_FIELDS)[number], value: string): string {
  return isOptionalPostmortemField(f) ? (capText(value, OPTIONAL_POSTMORTEM_CAP) ?? '') : value
}

/** The fourteen sections every postmortem has; the progress count and the export always include them. */
export const CORE_POSTMORTEM_FIELDS = POSTMORTEM_FIELDS.filter((f) => !isOptionalPostmortemField(f))

/** What a sound postmortem does, ticked by the learner or an interviewer. */
export const POSTMORTEM_RUBRIC: readonly RubricCriterion[] = [
  {
    id: 'blameless',
    text: 'Blameless: describes decisions and conditions, not who is at fault',
    weight: 2,
    level: 'must',
  },
  {
    id: 'system',
    text: 'Connects the technical cause to system conditions and process weaknesses',
    weight: 3,
    level: 'must',
  },
  { id: 'impact', text: 'States user impact concretely, with duration and evidence', weight: 2, level: 'must' },
  {
    id: 'actions',
    text: 'Corrective and preventive actions are specific, owned and verifiable',
    weight: 2,
    level: 'senior',
  },
  { id: 'detection', text: 'Says how detection and diagnosis could have been faster', weight: 1, level: 'senior' },
  {
    id: 'evidence',
    text: 'Evidence: each claim rests on a metric, log, trace or timeline entry, cited specifically',
    weight: 2,
    level: 'must',
  },
  {
    id: 'causal',
    text: 'Causal reasoning: separates trigger, mechanism and contributing conditions instead of naming one root cause or human error',
    weight: 3,
    level: 'senior',
  },
  {
    id: 'mitigation',
    text: 'Mitigation quality: says why the mitigation worked, what it cost, and what a faster one would have needed',
    weight: 2,
    level: 'senior',
  },
  {
    id: 'recovery',
    text: 'Recovery verification: names the signals and baselines that showed recovery, apart from the cause being gone',
    weight: 2,
    level: 'senior',
  },
  {
    id: 'communication',
    text: 'Communication: says who was told what and when, and what to change in how updates were given',
    weight: 1,
    level: 'senior',
  },
  {
    id: 'uncertainty',
    text: 'Uncertainty: states what is still unknown or assumed, and how it will be resolved',
    weight: 1,
    level: 'senior',
  },
]

/**
 * The postmortem as Markdown: every core section (empty ones marked), the optional causal-analysis
 * sections that were written, and the leadership rehearsal when there is any.
 */
export function buildPostmortemMarkdown(
  scenario: IncidentScenario,
  postmortem: Readonly<Partial<Record<PostmortemField, string>>>,
  exportedAt: Date,
  leadership?: LeadershipState,
): string {
  const lines = [
    `# Postmortem: ${scenario.title}`,
    '',
    `Practice postmortem for a fictional incident, written in Senior Backend Academy. Exported ${exportedAt.toISOString().slice(0, 10)}.`,
    '',
  ]
  for (const f of POSTMORTEM_FIELDS) {
    const text = postmortemValue(f, postmortem[f.id] ?? '').trim()
    if (!text && isOptionalPostmortemField(f)) continue
    lines.push(`## ${f.label}`, '', text || '_Not written._', '')
  }
  lines.push(...leadershipMarkdown(scenario, leadership))
  return lines.join('\n')
}
