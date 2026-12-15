/**
 * Schema of the Part 6.2 competency audit data.
 *
 * This is a curriculum-planning artifact. The application never imports it: it is not a concept
 * registry, not a mastery model and not part of start-up metadata. It is checked by
 * `npm run audit:competencies`.
 */
import { z } from 'zod'

export const FAMILY_IDS = [
  'CSF',
  'LANG',
  'CONC',
  'FWK',
  'DB',
  'DIST',
  'MSG',
  'NET',
  'ARCH',
  'SD',
  'SEC',
  'TEST',
  'INFRA',
  'REL',
  'PERF',
  'DEL',
  'LEAD',
  'STAFF',
] as const
export const familyId = z.enum(FAMILY_IDS)

/** Educational dimensions of the specification, section 12. */
export const DIMENSIONS = {
  A: 'Explanation',
  B: 'Worked example',
  C: 'Independent recall',
  D: 'Applied reasoning',
  E: 'Implementation',
  F: 'Diagnosis',
  G: 'Design judgment',
  H: 'Transfer',
  I: 'Communication',
  J: 'Organizational application',
} as const
export type Dimension = keyof typeof DIMENSIONS
export const dimension = z.enum(Object.keys(DIMENSIONS) as [Dimension, ...Dimension[]])

/**
 * Coverage states of the specification, section 13. Categorical: not a scale, never summed.
 * `implementation` means an implementation opportunity is available; `external` means the
 * dimension requires professional experience the Academy cannot observe.
 */
export const STATES = {
  'n/a': 'Not applicable',
  missing: 'Missing',
  mentioned: 'Mentioned only',
  introduced: 'Introduced',
  taught: 'Substantively taught',
  assessed: 'Independently assessed',
  practised: 'Practised in a realistic scenario',
  implementation: 'Implementation opportunity available',
  external: 'Requires external professional experience',
  'not-inspected': 'Not yet inspected',
} as const
export type State = keyof typeof STATES
export const state = z.enum(Object.keys(STATES) as [State, ...State[]])

export const ROLES = ['mid', 'senior', 'lead', 'staff'] as const
export const role = z.enum(ROLES)

/** How a record was established. */
export const confidence = z.enum(['inspected', 'sampled', 'automated-only', 'not-inspected'])
export const importance = z.enum(['essential', 'important', 'specialist'])

const competencyIdPattern = /^C-[A-Z]+-[A-Z0-9]+(?:-[A-Z0-9]+)*$/
export const competencyId = z.string().regex(competencyIdPattern)
export const gapId = z.string().regex(/^GAP-[A-Z]+-[A-Z0-9]+(?:-[A-Z0-9]+)*$/)

export const family = z.strictObject({
  id: familyId,
  title: z.string().min(3),
  scope: z.string().min(20),
  boundaries: z.string().optional(),
  sources: z.array(z.string()).min(1),
})

export const competency = z.strictObject({
  id: competencyId,
  family: familyId,
  title: z.string().min(8),
  description: z.string().min(30),
  /** What a learner who has it can be seen to do. */
  observable: z.string().min(20),
  /** Where this competency ends and an overlapping one begins (Part 7.0 consolidation). */
  boundary: z.string().min(30).optional(),
  prerequisites: z.array(competencyId),
  related: z.array(competencyId),
  importance,
  /** The role at which the competency is normally expected in full. */
  expectedFrom: role,
  /** How expectations differ by role: depth, complexity, autonomy, scope, ownership, influence, time horizon. */
  expectations: z.strictObject({
    mid: z.string().optional(),
    senior: z.string(),
    lead: z.string().optional(),
    staff: z.string(),
  }),
  /** Source ids from sources.json. */
  sources: z.array(z.string()).min(1),
  /** Concept ids from src/content/knowledge/concepts. */
  concepts: z.array(z.string()),
  coverage: z
    .record(dimension, state)
    .refine((c) => Object.keys(DIMENSIONS).every((d) => d in c), 'every dimension A-J needs a state (n/a included)'),
  confidence,
  gaps: z.array(gapId),
  next: z.string(),
})

export const mapping = z
  .strictObject({
    competency: competencyId,
    /** `<kind>:<id>` as listed in generated/inventory.json. */
    resource: z.string().regex(/^[a-z-]+:.+$/),
    /** Empty only for a recognition-only item, which supports no dimension state. */
    dimensions: z.array(dimension),
    /** What the resource actually teaches or assesses for this competency. */
    teaches: z.string().min(15),
    mode: z.enum(['guided', 'independent']),
    limits: z.string().optional(),
    confidence: z.enum(['semantic', 'automated']),
    /** The item only checks recognition of a term, definition or fact (Part 7.0). */
    recognitionOnly: z.boolean().optional(),
  })
  .refine(
    (m) => (m.recognitionOnly ? m.dimensions.length === 0 : m.dimensions.length > 0),
    'a recognition-only mapping has no dimensions; any other mapping has at least one',
  )

export const GAP_TYPES = {
  G1: 'Missing topic',
  G2: 'Tested but not taught',
  G3: 'Taught but not assessed',
  G4: 'Recognition only',
  G5: 'Theory without implementation',
  G6: 'Theory without production diagnosis',
  G7: 'Happy-path bias',
  G8: 'Insufficient transfer',
  G9: 'Missing architectural judgment',
  G10: 'Missing Staff-level scope',
  G11: 'Weak review provenance',
  G12: 'Duplicate or redundant coverage',
  G13: 'Incorrect or misleading mapping',
  G14: 'Requires real-world evidence',
} as const
export const gapType = z.enum(Object.keys(GAP_TYPES) as [keyof typeof GAP_TYPES, ...(keyof typeof GAP_TYPES)[]])

export const PRIORITIES = ['critical', 'high', 'medium', 'low', 'deferred', 'outside-scope'] as const
/** Interventions of the specification, section 37. Prefer the smallest effective one. */
export const INTERVENTIONS = [
  'extend-concept',
  'add-concept',
  'improve-primer',
  'add-lesson',
  'improve-worked-example',
  'add-recall-assessment',
  'improve-question',
  'add-transfer-question',
  'add-code-exercise',
  'add-visualizer',
  'enrich-design',
  'add-design',
  'enrich-incident',
  'add-incident',
  'extend-project',
  'add-project',
  'add-written-exercise',
  'add-staff-case-study',
  'external-reading',
  'workplace-practice',
] as const
export const PHASES = ['7A', '7B', '7C', '7D', 'backlog', 'none'] as const
/** Where a gap is implemented. Part 7.0 delivers the prerequisites shared by several phases. */
export const HOMES = ['7.0', '7A', '7B', '7C', '7D', '7E', 'backlog', 'none'] as const
/** Lifecycle of a gap after Part 6.2 (Part 7 specification, section 46). */
export const GAP_STATUSES = [
  'confirmed',
  'in-progress',
  'partially-addressed',
  'addressed',
  'withdrawn',
  'deferred',
  'awaiting-verification',
] as const

export const gap = z.strictObject({
  id: gapId,
  title: z.string().min(8),
  types: z.array(gapType).min(1),
  competencies: z.array(competencyId).min(1),
  roles: z.array(role).min(1),
  /** What the Academy already offers for these competencies. */
  existing: z.string().min(15),
  /** The educational dimensions that are missing or weak. */
  missing: z.array(dimension).min(1),
  evidence: z.string().min(30),
  /** Supporting resources inspected to establish the gap, as `<kind>:<id>`. */
  inspected: z.array(z.string()),
  priority: z.enum(PRIORITIES),
  rationale: z.string().min(20),
  interventions: z.array(z.enum(INTERVENTIONS)).min(1),
  proposal: z.string().min(15),
  /** The proposal that first assigned the gap; kept stable so the proposals stay linked. */
  phase: z.enum(PHASES),
  /** Where the gap is implemented, when it differs from `phase`. */
  home: z.enum(HOMES).optional(),
  status: z.enum(GAP_STATUSES),
  /** Resources delivered against this gap, as `<kind>:<id>`, and what they changed. */
  delivered: z.array(z.string()).optional(),
  statusNote: z.string().optional(),
  dependsOn: z.array(gapId),
  acceptance: z.string().min(15),
  /** How the new material would have to be technically verified. */
  verification: z.string().min(10),
  complexity: z.enum(['small', 'medium', 'large']),
  limitations: z.string().optional(),
  confidence: z.enum(['inspected', 'sampled', 'automated-only']),
})

/** What one audit group read, so that uninspected resources can be reported. */
export const inspection = z.strictObject({
  group: z.string(),
  method: z.string().min(30),
  /** Resources whose bodies were read, as `<kind>:<id>`. */
  inspected: z.array(z.string()),
  notes: z.string().optional(),
})

export type Family = z.infer<typeof family>
export type Competency = z.infer<typeof competency>
export type Mapping = z.infer<typeof mapping>
export type Gap = z.infer<typeof gap>
