/**
 * Part 8.3: the study-plan proposal contract, `sba-study-plan-proposal` version 1
 * (docs/AI_STUDY_PLAN_CONTRACT.md).
 *
 * A proposal comes from outside the Academy (an AI coach, or a person) and is untrusted. Every
 * object is strict, so an unknown key is an error rather than silently dropped; every string and
 * list is bounded; nothing in it is a URL, code or a claim about evidence. Text is shown as plain
 * text, never rendered as HTML or Markdown.
 */
import { z } from 'zod'

export const PROPOSAL_FORMAT = 'sba-study-plan-proposal'
export const PROPOSAL_SCHEMA_VERSION = 1
/** Checked on the raw text, before it is parsed. */
export const MAX_PROPOSAL_BYTES = 64 * 1024
export const MAX_ACTIVITIES = 60
export const MAX_DAYS = 14

/** The same as the curriculum catalogue's REF_PATTERN and ID_PATTERN (a test keeps them equal). */
export const PROPOSAL_REF_PATTERN = /^([a-z-]{1,20}):([a-z0-9][a-z0-9-]{0,79}(\/[a-z0-9][a-z0-9-]{0,79})?)$/
export const PROPOSAL_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,79}(\/[a-z0-9][a-z0-9-]{0,79})?$/

export const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const
export type Weekday = (typeof WEEKDAYS)[number]

export const PURPOSES = ['learn', 'practise', 'retrieve', 'review', 'apply', 'assess', 'project'] as const
export type Purpose = (typeof PURPOSES)[number]

/** The resource kinds a proposal may name with `ref`, and what each becomes in Today. */
export const SUPPORTED_REF_KINDS = [
  'lesson',
  'primer',
  'question',
  'exercise',
  'design',
  'incident',
  'visualizer',
  'project',
  'concept',
] as const
export type SupportedRefKind = (typeof SUPPORTED_REF_KINDS)[number]

const text = (max: number) => z.string().trim().min(1).max(max)
const optionalText = (max: number) => z.string().trim().max(max)
const id = z.string().regex(PROPOSAL_ID_PATTERN, 'an Academy id: lowercase letters, digits and hyphens')
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'a date as YYYY-MM-DD')
const dateTime = z.iso.datetime({ offset: true })

const ActivitySchema = z
  .strictObject({
    id: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/, '1-40 letters, digits, dots, underscores or hyphens'),
    ref: z.string().max(200).optional(),
    questions: z.array(id).min(2).max(10).optional(),
    testOut: z.array(id).min(1).max(3).optional(),
    reviews: z.literal(true).optional(),
    objective: optionalText(300).optional(),
    conceptIds: z.array(id).max(8).optional(),
    purpose: z.enum(PURPOSES),
    minutes: z.number().int().min(5).max(240),
    prerequisites: z.array(z.string().max(40)).max(10).optional(),
    order: z.number().int().min(1).max(999),
    required: z.boolean(),
    why: optionalText(300).optional(),
  })
  .refine(
    (a) => [a.ref, a.questions, a.testOut, a.reviews].filter((x) => x !== undefined).length === 1,
    'exactly one of ref, questions, testOut or reviews',
  )

export const ProposalSchema = z.strictObject({
  format: z.literal(PROPOSAL_FORMAT),
  schemaVersion: z.literal(PROPOSAL_SCHEMA_VERSION),
  metadata: z.strictObject({
    proposalId: z
      .string()
      .regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/, '1-80 letters, digits, dots, underscores or hyphens'),
    createdAt: dateTime,
    curriculumVersion: z.string().max(80).optional(),
    sourceContext: z
      .strictObject({
        revision: z.number().int().min(0).optional(),
        generatedAt: dateTime.optional(),
      })
      .optional(),
    reviewBy: date.optional(),
  }),
  intent: z.strictObject({
    title: text(120),
    objective: text(600),
    focusConcepts: z.array(id).max(12),
    goalId: z.string().max(60).optional(),
    targetLevel: z.number().int().min(1).max(4).optional(),
    rationale: optionalText(1500).optional(),
    assumptions: z.array(text(300)).max(8).optional(),
    uncertainties: z.array(text(300)).max(8).optional(),
  }),
  time: z.strictObject({
    startDate: date,
    days: z.number().int().min(1).max(MAX_DAYS),
    studyDays: z
      .array(z.enum(WEEKDAYS))
      .min(1)
      .max(7)
      .refine((d) => new Set(d).size === d.length, 'each weekday once'),
    minutesPerDay: z.number().int().min(5).max(480),
    interviewDate: date.optional(),
  }),
  activities: z.array(ActivitySchema).min(1).max(MAX_ACTIVITIES),
  review: z
    .strictObject({
      checkpoints: z.array(text(300)).max(6).optional(),
      reconsiderIf: z.array(text(300)).max(6).optional(),
      staleAssumptions: z.array(text(300)).max(6).optional(),
    })
    .optional(),
})

export type Proposal = z.infer<typeof ProposalSchema>
export type ProposalActivity = Proposal['activities'][number]
