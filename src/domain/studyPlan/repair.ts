/**
 * Part 8.3: the repair report a learner copies back to their coach when a proposal cannot be adopted.
 * Plain text, short, and only what the coach needs to write a corrected proposal. Nothing is sent.
 */
import { PROPOSAL_FORMAT, PROPOSAL_SCHEMA_VERSION, SUPPORTED_REF_KINDS } from './schema'
import type { Issue, ValidationResult } from './validate'

const MAX_LINES = 20

const HEADINGS: [string, (i: Issue) => boolean][] = [
  [
    'Not a proposal, or not readable',
    (i) =>
      [
        'too-large',
        'not-json',
        'not-object',
        'progress-file',
        'coach-context',
        'unknown-format',
        'unsupported-version',
      ].includes(i.code),
  ],
  ['Missing or invalid fields', (i) => i.code === 'schema'],
  [
    'References this Academy does not have',
    (i) => ['unknown-resource', 'unknown-concept', 'unknown-goal', 'bad-ref', 'no-assessment'].includes(i.code),
  ],
  ['Activity types that cannot be planned', (i) => ['unsupported-kind', 'project-stage'].includes(i.code)],
  ['Order and prerequisites', (i) => ['duplicate-id', 'unknown-prerequisite', 'prerequisite-order'].includes(i.code)],
  [
    'Dates',
    (i) =>
      ['bad-date', 'start-too-old', 'start-too-far', 'plan-ended', 'no-study-days', 'interview-before-start'].includes(
        i.code,
      ),
  ],
]

export function repairReport(result: ValidationResult, siteCurriculumVersion: string | undefined): string {
  const lines: string[] = [
    'The Senior Backend Academy could not adopt your study-plan proposal. Please send a corrected proposal.',
    `Format: "${PROPOSAL_FORMAT}", schemaVersion ${PROPOSAL_SCHEMA_VERSION}.`,
    siteCurriculumVersion
      ? `This Academy's curriculum version: ${siteCurriculumVersion}.`
      : "This Academy's curriculum version could not be read; look every resource up again.",
    'Look every resource up with search_curriculum or get_resource before naming it. Do not substitute a resource you have not looked up.',
    `Activities may name: ${SUPPORTED_REF_KINDS.map((k) => `${k}:<id>`).join(', ')}, or "questions", "testOut" or "reviews".`,
    '',
  ]
  let count = 0
  const errors = result.errors
  for (const [heading, match] of HEADINGS) {
    const found = errors.filter(match)
    if (!found.length) continue
    lines.push(`${heading}:`)
    for (const i of found) {
      if (count++ >= MAX_LINES) break
      lines.push(`- ${i.path ? `${i.path}: ` : ''}${i.message}`)
    }
  }
  const other = errors.filter((i) => !HEADINGS.some(([, match]) => match(i)))
  for (const i of other) if (count++ < MAX_LINES) lines.push(`- ${i.path ? `${i.path}: ` : ''}${i.message}`)
  if (errors.length > MAX_LINES) lines.push(`(${errors.length - MAX_LINES} more not listed.)`)
  const budget = result.warnings.filter((w) =>
    ['too-full', 'budget-differs', 'many-per-day', 'reviews-room'].includes(w.code),
  )
  if (budget.length) {
    lines.push('', 'Time budget:')
    for (const w of budget) lines.push(`- ${w.message}`)
  }
  return lines.join('\n')
}
