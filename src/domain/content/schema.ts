/**
 * Content schema, version 1.
 *
 * Every learning item is validated against these Zod schemas at test and CI time.
 * TypeScript types are inferred from the schemas, so there is one source of truth.
 * Bump CONTENT_SCHEMA_VERSION when a change is not backward compatible for authors.
 */
import { z } from 'zod'

export const CONTENT_SCHEMA_VERSION = 1

// ---------------------------------------------------------------------------
// Vocabulary
// ---------------------------------------------------------------------------

export const MODULE_IDS = [
  'java-jvm',
  'collections-streams',
  'concurrency',
  'spring-hibernate',
  'python',
  'databases',
  'kafka',
  'rabbitmq',
  'redis-caching',
  'distributed-systems',
  'system-design',
  'architecture-ddd',
  'design-patterns',
  'networking-api',
  'infrastructure',
  'security',
  'testing',
  'sre',
  'algorithms',
  'financial',
  'leadership',
] as const
export const ModuleIdSchema = z.enum(MODULE_IDS)
export type ModuleId = z.infer<typeof ModuleIdSchema>

export const DIFFICULTIES = ['foundational', 'intermediate', 'advanced', 'expert'] as const
export const DifficultySchema = z.enum(DIFFICULTIES)
export type Difficulty = z.infer<typeof DifficultySchema>

/** The pedagogical label shown to the learner. */
export const FORMATS = [
  'single-choice',
  'multiple-choice',
  'true-false',
  'predict-output',
  'identify-bug',
  'concurrency-issue',
  'complexity',
  'estimation',
  'sql-analysis',
  'execution-plan',
  'logs-metrics',
  'complete-code',
  'match-concepts',
  'order-steps',
  'compare-approaches',
  'open-ended',
  'case-study',
] as const
export const FormatSchema = z.enum(FORMATS)
export type Format = z.infer<typeof FormatSchema>

/** How the item is answered. Renderers and assessment strategies are keyed by this. */
export const INTERACTIONS = [
  'single',
  'multi',
  'boolean',
  'fill-blanks',
  'matching',
  'ordering',
  'line-select',
  'numeric',
  'open',
] as const
export type Interaction = (typeof INTERACTIONS)[number]

/** Which interactions each format may use. Enforced by the content validator. */
export const FORMAT_INTERACTIONS: Record<Format, readonly Interaction[]> = {
  'single-choice': ['single'],
  'multiple-choice': ['multi'],
  'true-false': ['boolean'],
  'predict-output': ['single', 'multi'],
  'identify-bug': ['single', 'multi', 'line-select'],
  'concurrency-issue': ['single', 'multi', 'line-select'],
  complexity: ['single', 'numeric'],
  estimation: ['numeric', 'single'],
  'sql-analysis': ['single', 'multi', 'line-select'],
  'execution-plan': ['single', 'multi'],
  'logs-metrics': ['single', 'multi'],
  'complete-code': ['fill-blanks'],
  'match-concepts': ['matching'],
  'order-steps': ['ordering'],
  'compare-approaches': ['single', 'multi', 'matching', 'open'],
  'open-ended': ['open'],
  'case-study': ['open'],
}

export const LANGUAGES = [
  'java',
  'python',
  'sql',
  'yaml',
  'json',
  'bash',
  'properties',
  'xml',
  'plaintext',
] as const
export const LanguageSchema = z.enum(LANGUAGES)
export type Language = z.infer<typeof LanguageSchema>

// ---------------------------------------------------------------------------
// Shared building blocks
// ---------------------------------------------------------------------------

const ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/
/** Stable, never reused. Lowercase letters, digits and single hyphens. */
export const ItemIdSchema = z.string().regex(ID_PATTERN, 'ids are lowercase kebab-case')
const LocalIdSchema = z.string().regex(/^[a-z0-9][a-z0-9-]*$/, 'local ids are lowercase kebab-case')

/**
 * Restricted Markdown: paragraphs, **bold**, *italic*, `inline code`, links,
 * bullet and numbered lists, and fenced code blocks. Rendered to React elements,
 * never to raw HTML.
 */
const Md = z.string().trim().min(1)
const ShortText = z.string().trim().min(1)

export const ReferenceSchema = z
  .strictObject({
    title: ShortText,
    /** For books, only when the publisher offers the full text free online (for example the Google SRE books). */
    url: z.url().startsWith('https://').optional(),
    kind: z.enum(['official', 'spec', 'paper', 'book', 'article', 'talk']),
    /** Chapter or section. Required for a book without a free full-text link. */
    locator: ShortText.optional(),
  })
  .refine((r) => r.kind !== 'book' || Boolean(r.locator) || Boolean(r.url), {
    message: 'a book reference needs a locator (chapter or section) or a link to the free full text',
  })
export type Reference = z.infer<typeof ReferenceSchema>

export const RubricCriterionSchema = z.strictObject({
  id: LocalIdSchema,
  text: ShortText,
  /** Relative importance within the rubric. */
  weight: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  /** `must`: expected of any competent answer. `senior` / `staff`: depth signals. */
  level: z.enum(['must', 'senior', 'staff']),
})
export type RubricCriterion = z.infer<typeof RubricCriterionSchema>

export const FollowUpSchema = z.strictObject({
  prompt: Md,
  difficulty: DifficultySchema,
  /** What a strong answer covers. Shown as a self-assessment checklist. */
  keyPoints: z.array(ShortText).min(2),
  /** Required on `open` questions, which feed mock interviews. */
  modelAnswer: Md.optional(),
})
export type FollowUp = z.infer<typeof FollowUpSchema>

export const VersionNoteSchema = z.strictObject({
  tech: ShortText,
  /** Human-readable range, for example "17+", "3.x", "PostgreSQL 13 to 17". */
  range: ShortText,
  note: ShortText.optional(),
})

/**
 * What a review actually checked. Recorded per review so that "reviewed" never claims more
 * than was done.
 * - `key`: the answer key; `distractors`: why each wrong option is wrong;
 * - `explanation`, `rubric`, `references`: those fields were read for accuracy;
 * - `claims`: factual claims were checked against the cited primary sources;
 * - `compiled`, `executed`, `output`: code was compiled, run, and its output compared;
 * - `versions`: version-specific statements were checked for the stated versions.
 */
export const REVIEW_CHECKS = ['key', 'distractors', 'explanation', 'rubric', 'references', 'claims', 'compiled', 'executed', 'output', 'versions'] as const
export type ReviewCheck = (typeof REVIEW_CHECKS)[number]
/** Who reviewed. A second model's reading is not independent verification against sources. */
export const REVIEWERS = ['author', 'second-model', 'human'] as const

export const ReviewSchema = z.strictObject({
  status: z.enum(['draft', 'reviewed', 'verified']),
  /** `executed`: snippet output was produced by really running it. */
  method: z.enum(['executed', 'docs', 'reasoning']).optional(),
  on: z.iso.date(),
  /** Entries recorded before these fields existed omit them; they keep their original meaning. */
  checks: z.array(z.enum(REVIEW_CHECKS)).optional(),
  by: z.enum(REVIEWERS).optional(),
  /** `npm run content:fingerprint -- <id>` at review time. Validation fails if the item changed since. */
  fingerprint: z.string().regex(/^[0-9a-f]{16}$/).optional(),
  /** What the review did not cover, in a sentence or two. */
  limitations: z.string().min(1).max(400).optional(),
})

// ---------------------------------------------------------------------------
// Architecture graphs (System Design Lab, incident context)
// ---------------------------------------------------------------------------

export const NODE_KINDS = [
  'client',
  'api-gateway',
  'load-balancer',
  'service',
  'sql-db',
  'nosql-db',
  'redis',
  'kafka',
  'rabbitmq',
  'worker',
  'object-storage',
  'cdn',
  'monitoring',
  'replica',
  'shard',
  'external',
] as const
export const NodeKindSchema = z.enum(NODE_KINDS)
export type NodeKind = z.infer<typeof NodeKindSchema>

export const EDGE_KINDS = [
  'sync',
  'async-publish',
  'consume',
  'replication',
  'cache',
  'cdc',
  'shard-of',
  'observes',
] as const
export const EdgeKindSchema = z.enum(EDGE_KINDS)
export type EdgeKind = z.infer<typeof EdgeKindSchema>

export const ArchNodeSchema = z.strictObject({
  id: LocalIdSchema,
  kind: NodeKindSchema,
  label: ShortText,
  /** Number of instances the node represents; 2 or more counts as redundant. */
  instances: z.number().int().positive().optional(),
  pos: z.tuple([z.number(), z.number()]),
})
export const ArchEdgeSchema = z.strictObject({
  id: LocalIdSchema,
  from: LocalIdSchema,
  to: LocalIdSchema,
  kind: EdgeKindSchema,
  label: z.string().optional(),
})
export const ArchGraphSchema = z.strictObject({
  nodes: z.array(ArchNodeSchema),
  edges: z.array(ArchEdgeSchema),
})
export type ArchNode = z.infer<typeof ArchNodeSchema>
export type ArchEdge = z.infer<typeof ArchEdgeSchema>
export type ArchGraph = z.infer<typeof ArchGraphSchema>

// ---------------------------------------------------------------------------
// Exhibits: evidence attached to a question or an incident
// ---------------------------------------------------------------------------

const exhibitBase = {
  id: LocalIdSchema,
  title: ShortText.optional(),
  /** The command whose (simulated) output this is, shown as such. Nothing is ever executed. */
  command: ShortText.optional(),
}

/** What a metric measures. It decides how the series may be read and combined. */
export const METRIC_MEASURES = ['count', 'rate', 'percentage', 'duration', 'percentile', 'gauge', 'counter'] as const
export type MetricMeasure = (typeof METRIC_MEASURES)[number]
export const MARKER_KINDS = ['deploy', 'config', 'alert', 'event'] as const
export const LOG_SOURCES = ['application', 'database', 'kubernetes', 'broker', 'deployment', 'auth'] as const
export const LOG_LEVELS = ['TRACE', 'DEBUG', 'INFO', 'WARN', 'ERROR', 'FATAL'] as const
export type LogLevel = (typeof LOG_LEVELS)[number]
/** Wall-clock time of a log line: HH:MM, HH:MM:SS or HH:MM:SS.mmm. */
export const ClockTimeSchema = z.string().regex(/^\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?$/, 'times are HH:MM[:SS[.mmm]]')

export const ExhibitSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    ...exhibitBase,
    kind: z.literal('code'),
    language: LanguageSchema,
    code: z.string().min(1),
    /**
     * Set only when `code` is a complete runnable program (a Java file with a
     * `main` method, or a Python script). `npm run content:snippets` runs it and
     * compares standard output with this value. Never shown to the learner.
     */
    expectedOutput: z.string().optional(),
    /** Minimum runtime the program needs, when newer than Java 17 or Python 3.11. */
    requires: z.enum(['java21', 'python3.12', 'python3.13']).optional(),
  }),
  z.strictObject({
    ...exhibitBase,
    kind: z.literal('table'),
    columns: z.array(ShortText).min(1),
    rows: z.array(z.array(z.union([z.string(), z.number()]))).min(1),
    caption: ShortText.optional(),
  }),
  z.strictObject({
    ...exhibitBase,
    kind: z.literal('series'),
    /** X axis label, for example "minutes since 14:00". */
    xLabel: ShortText,
    unit: ShortText,
    series: z
      .array(
        z.strictObject({
          name: ShortText,
          points: z.array(z.tuple([z.number(), z.number()])).min(2),
        }),
      )
      .min(1)
      .max(4),
    markers: z
      .array(z.strictObject({ x: z.number(), label: ShortText, kind: z.enum(MARKER_KINDS).optional() }))
      .optional(),
    /** What the values are: a rate, a percentile, a cumulative counter and so on. */
    measure: z.enum(METRIC_MEASURES).optional(),
    /** What the metric is and how it is collected, without interpreting the incident. */
    description: ShortText.optional(),
    thresholds: z.array(z.strictObject({ y: z.number(), label: ShortText })).max(3).optional(),
  }),
  z.strictObject({
    ...exhibitBase,
    kind: z.literal('logs'),
    source: z.enum(LOG_SOURCES),
    entries: z
      .array(
        z.strictObject({
          at: ClockTimeSchema,
          service: ShortText,
          level: z.enum(LOG_LEVELS),
          message: z.string().trim().min(1),
          traceId: ShortText.optional(),
          attrs: z.record(z.string(), z.string()).optional(),
          /** A stack trace or a multi-line continuation, shown on request. */
          detail: z.string().min(1).optional(),
        }),
      )
      .min(1),
  }),
  z.strictObject({
    ...exhibitBase,
    kind: z.literal('trace'),
    spans: z
      .array(
        z.strictObject({
          id: LocalIdSchema,
          parent: LocalIdSchema.optional(),
          service: ShortText,
          op: ShortText,
          startMs: z.number().nonnegative(),
          durMs: z.number().nonnegative(),
          error: z.boolean().optional(),
          /** Status as the span recorded it, for example "HTTP 503" or "timeout". */
          status: ShortText.optional(),
          /** Retry attempt number, when the span is a retry of an earlier call. */
          attempt: z.number().int().min(1).optional(),
        }),
      )
      .min(1),
    traceId: ShortText.optional(),
  }),
  z.strictObject({
    ...exhibitBase,
    kind: z.literal('deploys'),
    entries: z
      .array(
        z.strictObject({ at: ShortText, service: ShortText, version: ShortText, summary: ShortText }),
      )
      .min(1),
  }),
  z.strictObject({ ...exhibitBase, kind: z.literal('diagram'), graph: ArchGraphSchema }),
])
export type Exhibit = z.infer<typeof ExhibitSchema>

// ---------------------------------------------------------------------------
// Questions
// ---------------------------------------------------------------------------

export const OptionSchema = z.strictObject({
  id: LocalIdSchema,
  text: Md,
  /** Why this option is right or wrong. Required for every option. */
  rationale: Md,
})
export type Option = z.infer<typeof OptionSchema>

const CodeSchema = z.strictObject({ language: LanguageSchema, code: z.string().min(1) })

const questionBase = {
  id: ItemIdSchema,
  /** Bump only when the answer key changes; older attempts then stop counting toward mastery. */
  rev: z.number().int().positive().default(1),
  module: ModuleIdSchema,
  subtopic: LocalIdSchema,
  tags: z.array(LocalIdSchema).min(1),
  difficulty: DifficultySchema,
  format: FormatSchema,
  /** Short label for lists and search results. Must not give away the answer. */
  title: ShortText.max(90),
  prompt: Md,
  exhibits: z.array(ExhibitSchema).optional(),
  explanation: Md.min(120),
  productionImplications: Md.min(60),
  misconceptions: z
    .array(z.strictObject({ claim: ShortText, correction: Md }))
    .min(1),
  /** How a strong candidate would say it aloud in an interview. */
  modelAnswer: Md.min(120),
  followUps: z.array(FollowUpSchema).min(1),
  /** Concepts the learner should already know, as short phrases. */
  prerequisites: z.array(ShortText),
  versions: z.array(VersionNoteSchema),
  references: z.array(ReferenceSchema).min(1),
  hints: z.array(Md).optional(),
  /** Realistic time for a prepared candidate. */
  estimatedSeconds: z.number().int().min(20).max(1800),
  flags: z
    .strictObject({
      /** Set false to keep the item out of diagnostics or exams. */
      diagnostic: z.boolean().optional(),
      exam: z.boolean().optional(),
      /** Set false when option order carries meaning. */
      shuffle: z.boolean().optional(),
    })
    .optional(),
  review: ReviewSchema,
}

export const QuestionSchema = z.discriminatedUnion('interaction', [
  z.strictObject({
    ...questionBase,
    interaction: z.literal('single'),
    options: z.array(OptionSchema).min(3).max(6),
    answer: LocalIdSchema,
  }),
  z.strictObject({
    ...questionBase,
    interaction: z.literal('multi'),
    options: z.array(OptionSchema).min(4).max(7),
    answer: z.array(LocalIdSchema).min(1),
  }),
  z.strictObject({
    ...questionBase,
    interaction: z.literal('boolean'),
    /** The prompt is a statement; `answer` says whether it is true. */
    answer: z.boolean(),
  }),
  z.strictObject({
    ...questionBase,
    interaction: z.literal('fill-blanks'),
    /** Code containing `{{blankId}}` placeholders. */
    template: CodeSchema,
    blanks: z
      .array(
        z.strictObject({
          id: LocalIdSchema,
          options: z.array(OptionSchema).min(2).max(6),
          answer: LocalIdSchema,
        }),
      )
      .min(1),
  }),
  z.strictObject({
    ...questionBase,
    interaction: z.literal('matching'),
    left: z.array(z.strictObject({ id: LocalIdSchema, text: Md })).min(3),
    /** May contain distractors that match nothing. */
    right: z.array(z.strictObject({ id: LocalIdSchema, text: Md })).min(3),
    /** left id -> right id */
    pairs: z.record(LocalIdSchema, LocalIdSchema),
  }),
  z.strictObject({
    ...questionBase,
    interaction: z.literal('ordering'),
    items: z.array(z.strictObject({ id: LocalIdSchema, text: Md })).min(3).max(8),
    /** Item ids in the correct order. */
    order: z.array(LocalIdSchema).min(3),
  }),
  z.strictObject({
    ...questionBase,
    interaction: z.literal('line-select'),
    snippet: CodeSchema,
    /** 1-based line numbers the learner must select (all of them, and no others). */
    answer: z.array(z.number().int().positive()).min(1),
    /** Notes for tempting but wrong lines, keyed by line number. */
    lineNotes: z.record(z.string().regex(/^\d+$/), Md).optional(),
  }),
  z.strictObject({
    ...questionBase,
    interaction: z.literal('numeric'),
    unit: ShortText,
    expected: z.number(),
    /** Full credit within this percentage of `expected`. */
    fullWithinPct: z.number().min(0).max(100),
    /** Half credit within this multiplicative factor (2 means between half and double). */
    partialWithinFactor: z.number().min(1).optional(),
  }),
  z.strictObject({
    ...questionBase,
    interaction: z.literal('open'),
    rubric: z.array(RubricCriterionSchema).min(3),
    /** Statements that would worry an interviewer. */
    redFlags: z.array(ShortText).min(1),
  }),
])
export type Question = z.infer<typeof QuestionSchema>
export type QuestionInput = z.input<typeof QuestionSchema>
export type QuestionOf<I extends Interaction> = Extract<Question, { interaction: I }>

// ---------------------------------------------------------------------------
// Flashcard concepts (authored). Misconception cards are derived from questions.
// ---------------------------------------------------------------------------

export const ConceptCardSchema = z.strictObject({
  id: ItemIdSchema,
  module: ModuleIdSchema,
  subtopic: LocalIdSchema,
  front: Md,
  back: Md,
  tags: z.array(LocalIdSchema),
})
export type ConceptCard = z.infer<typeof ConceptCardSchema>

// ---------------------------------------------------------------------------
// System Design Lab
// ---------------------------------------------------------------------------

export const SECTION_KEYS = [
  'problem',
  'functional',
  'nonFunctional',
  'workload',
  'capacity',
  'api',
  'dataModel',
  'architecture',
  'technology',
  'scaling',
  'consistency',
  'failure',
  'security',
  'monitoring',
  'cost',
] as const
export type SectionKey = (typeof SECTION_KEYS)[number]

export const SectionSchema = z.strictObject({
  /** Shown before submission: the situation and what the learner should produce. */
  brief: Md,
  /** Questions the learner answers in writing. Empty for purely informational sections. */
  prompts: z.array(ShortText),
  /** Revealed after submission. One sound answer, not the only one. */
  reference: Md,
  rubric: z.array(RubricCriterionSchema),
})
export type Section = z.infer<typeof SectionSchema>

const SelectorSchema = z.strictObject({
  kind: z.union([NodeKindSchema, z.array(NodeKindSchema).min(1)]),
})
export type Selector = z.infer<typeof SelectorSchema>

/** Declarative structural rules evaluated on the learner's diagram. */
export type Check =
  | { t: 'count'; sel: Selector; min?: number | undefined; max?: number | undefined }
  | { t: 'edge'; from: Selector; to: Selector; kinds?: EdgeKind[] | undefined }
  | { t: 'no-edge'; from: Selector; to: Selector }
  | { t: 'path'; from: Selector; to: Selector }
  | { t: 'all-paths-through'; from: Selector; to: Selector; through: Selector }
  | { t: 'redundant'; sel: Selector }
  | { t: 'no-orphans' }
  | { t: 'any'; of: Check[] }
  | { t: 'all'; of: Check[] }
  | { t: 'not'; of: Check }

export const CheckSchema: z.ZodType<Check> = z.lazy(() =>
  z.discriminatedUnion('t', [
    z.strictObject({
      t: z.literal('count'),
      sel: SelectorSchema,
      min: z.number().int().nonnegative().optional(),
      max: z.number().int().nonnegative().optional(),
    }),
    z.strictObject({
      t: z.literal('edge'),
      from: SelectorSchema,
      to: SelectorSchema,
      kinds: z.array(EdgeKindSchema).optional(),
    }),
    z.strictObject({ t: z.literal('no-edge'), from: SelectorSchema, to: SelectorSchema }),
    z.strictObject({ t: z.literal('path'), from: SelectorSchema, to: SelectorSchema }),
    z.strictObject({
      t: z.literal('all-paths-through'),
      from: SelectorSchema,
      to: SelectorSchema,
      through: SelectorSchema,
    }),
    z.strictObject({ t: z.literal('redundant'), sel: SelectorSchema }),
    z.strictObject({ t: z.literal('no-orphans') }),
    z.strictObject({ t: z.literal('any'), of: z.array(CheckSchema).min(2) }),
    z.strictObject({ t: z.literal('all'), of: z.array(CheckSchema).min(2) }),
    z.strictObject({ t: z.literal('not'), of: CheckSchema }),
  ]),
)

export const StructuralCheckSchema = z.strictObject({
  id: LocalIdSchema,
  title: ShortText,
  check: CheckSchema,
  severity: z.enum(['required', 'recommended', 'anti-pattern']),
  /** Why the rule matters, shown whether it passes or fails. */
  rationale: Md,
})
export type StructuralCheck = z.infer<typeof StructuralCheckSchema>

export const INJECTION_KINDS = [
  'traffic-10x',
  'broker-unavailable',
  'hot-partition',
  'cache-expiry-storm',
  'connection-pool-exhaustion',
  'service-crash',
  'partial-deployment',
  'retry-amplification',
  'resource-saturation',
  'duplicate-delivery',
  'db-primary-failure',
  'kafka-consumer-lag',
  'network-partition',
  'redis-unavailable',
  'duplicate-financial-events',
  'replication-lag',
  'incompatible-migration',
  'slow-downstream',
  'processed-not-committed',
  'region-failure',
  'cross-tenant-exposure',
  'signing-key-rotation',
] as const
export const InjectionKindSchema = z.enum(INJECTION_KINDS)
export type InjectionKind = z.infer<typeof InjectionKindSchema>

export const CapacityStepSchema = z.strictObject({
  id: LocalIdSchema,
  prompt: Md,
  unit: ShortText,
  expected: z.number(),
  fullWithinPct: z.number().min(0).max(100),
  partialWithinFactor: z.number().min(1).optional(),
  /** The worked calculation, revealed after the step is locked in. */
  worked: Md,
})
export type CapacityStep = z.infer<typeof CapacityStepSchema>

export const DesignVariantSchema = z.strictObject({
  id: LocalIdSchema,
  title: ShortText,
  graph: ArchGraphSchema,
  whenToPrefer: Md,
  tradeoffs: Md,
})
export type DesignVariant = z.infer<typeof DesignVariantSchema>

export const InjectionSchema = z.strictObject({
  id: LocalIdSchema,
  kind: InjectionKindSchema,
  /** What just happened, in scenario terms. */
  narrative: Md,
  /** What the learner must decide or change. */
  ask: Md,
  /** What happens to the reference design, and how it should adapt. */
  reference: Md,
  rubric: z.array(RubricCriterionSchema).min(2),
  /** Tempting reactions that make things worse. */
  wrongTurns: z.array(z.strictObject({ text: ShortText, why: Md })).min(1),
  /** Structured failure reasoning (System Design Studio pilots). */
  studio: z
    .strictObject({
      /** Shown before the learner answers. */
      initialState: Md,
      trigger: Md,
      symptoms: Md,
      /** Components involved, in the scenario's own words. */
      components: z.array(ShortText).min(1),
      /** Revealed with the reference. */
      reasoning: Md,
      mitigation: Md,
      correction: Md,
      tradeoffs: Md,
    })
    .optional(),
})
export type Injection = z.infer<typeof InjectionSchema>

export const REGISTER_KINDS = ['requirement', 'exclusion', 'assumption', 'constraint'] as const
export type RegisterKind = (typeof REGISTER_KINDS)[number]
export const REGISTER_CATEGORIES = ['behaviour', 'traffic', 'data-volume', 'availability', 'latency', 'consistency', 'security', 'compliance', 'recovery', 'cost', 'other'] as const
export type RegisterCategory = (typeof REGISTER_CATEGORIES)[number]

/** A requirement, exclusion, assumption or constraint the scenario itself states. */
export const ScenarioStatementSchema = z.strictObject({
  id: LocalIdSchema,
  kind: z.enum(REGISTER_KINDS),
  category: z.enum(REGISTER_CATEGORIES),
  text: ShortText,
})

export const ScenarioStudioSchema = z.strictObject({
  statements: z.array(ScenarioStatementSchema).min(1),
  /** Reference invariants, revealed with the reference. */
  invariants: z.array(Md).min(1),
  /** Reference critical workflows as numbered steps, revealed with the reference. */
  workflows: z.array(z.strictObject({ title: ShortText, steps: z.array(ShortText).min(2) })).min(1),
  /** Decisions worth recording in this scenario, with what a sound record considers. */
  decisions: z
    .array(
      z.strictObject({
        id: LocalIdSchema,
        topic: ShortText,
        /** Revealed with the reference: what a sound record weighs. Not an answer key. */
        considerations: Md,
        rubric: z.array(RubricCriterionSchema).min(2),
      }),
    )
    .min(2),
  /** Scenario-specific architectural judgment, assessed by the learner or an interviewer. */
  judgment: z.array(RubricCriterionSchema).min(4),
})
export type ScenarioStudio = z.infer<typeof ScenarioStudioSchema>

export const SystemDesignScenarioSchema = z.strictObject({
  id: ItemIdSchema,
  rev: z.number().int().positive().default(1),
  title: ShortText.max(90),
  summary: ShortText,
  difficulty: DifficultySchema,
  tags: z.array(LocalIdSchema).min(1),
  /** Modules whose knowledge this scenario exercises, besides system design. */
  relatedModules: z.array(ModuleIdSchema),
  estimatedMinutes: z.number().int().min(20).max(120),
  sections: z.strictObject(
    Object.fromEntries(SECTION_KEYS.map((k) => [k, SectionSchema])) as Record<
      SectionKey,
      typeof SectionSchema
    >,
  ),
  capacity: z.strictObject({
    givens: z.array(z.strictObject({ label: ShortText, value: ShortText })).min(2),
    steps: z.array(CapacityStepSchema).min(2),
  }),
  /** The first variant is the primary reference; the others are valid alternatives. */
  variants: z.array(DesignVariantSchema).min(2),
  /** Evaluated on the learner's diagram. The primary reference must pass every required check. */
  checks: z.array(StructuralCheckSchema).min(4),
  injections: z.array(InjectionSchema).min(3),
  followUps: z.array(FollowUpSchema).min(2),
  references: z.array(ReferenceSchema).min(1),
  review: ReviewSchema,
  /** System Design Studio enrichment. Scenarios without it use the general Studio workflow. */
  studio: ScenarioStudioSchema.optional(),
})
export type SystemDesignScenario = z.infer<typeof SystemDesignScenarioSchema>

// ---------------------------------------------------------------------------
// Production Incident Lab
// ---------------------------------------------------------------------------

export const EVIDENCE_CATEGORIES = [
  'logs',
  'db-metrics',
  'kafka-metrics',
  'resources',
  'traces',
  'config',
  'code',
  'deploys',
  'jvm',
  'kubernetes',
] as const
export const EvidenceCategorySchema = z.enum(EVIDENCE_CATEGORIES)
export type EvidenceCategory = z.infer<typeof EvidenceCategorySchema>

export const EvidenceSchema = z.strictObject({
  category: EvidenceCategorySchema,
  exhibit: ExhibitSchema,
  /** One line telling the learner what they are looking at, without interpreting it. */
  caption: ShortText,
})
export type Evidence = z.infer<typeof EvidenceSchema>

/** What a diagnostic step does, shown beside it. It names the kind of action, never its value. */
export const ACTION_KINDS = [
  'metrics',
  'logs',
  'traces',
  'deploys',
  'thread-dump',
  'db-sessions',
  'query-plan',
  'broker',
  'config',
  'pools',
  'limits',
  'other',
] as const

/** Enrichment for pilot incidents of the Production Incident Lab. */
export const IncidentLabSchema = z.strictObject({
  /** Plausible first hypotheses a responder might start from, right and wrong; offered on request. */
  startingHypotheses: z.array(ShortText).min(3),
  /** Evidence that points the wrong way at first, and why it is explainable. Shown in the debrief. */
  misleading: z.array(z.strictObject({ exhibit: LocalIdSchema, explanation: Md })).min(1),
  recovery: z.strictObject({
    /** Which signals show that service has recovered, and what to keep watching. */
    signals: Md,
    /** Whether the immediate mitigation removed the root cause, and what still has to change. */
    rootCause: Md,
  }),
  /** Incident-specific criteria for the judgment dimensions (communication uses `notesRubric`). */
  rubric: z.strictObject({
    evidence: z.array(RubricCriterionSchema).min(2),
    reasoning: z.array(RubricCriterionSchema).min(2),
    recovery: z.array(RubricCriterionSchema).min(2),
  }),
  /** Points a good postmortem of this incident makes, shown after the learner writes theirs. */
  postmortem: z.strictObject({ contributing: Md, detection: Md, actions: Md }),
})
export type IncidentLab = z.infer<typeof IncidentLabSchema>

/** Incident roles, shared by every incident; each incident describes what they mean there. */
export const INCIDENT_ROLES = [
  'incident-commander',
  'operations-lead',
  'communications-lead',
  'scribe',
  'subject-matter-expert',
  'business-owner',
] as const
export type IncidentRole = (typeof INCIDENT_ROLES)[number]

/** Audiences of incident updates. `customers` only where the incident has external impact. */
export const STAKEHOLDER_AUDIENCES = [
  'engineering',
  'support',
  'customer-success',
  'product',
  'executives',
  'customers',
] as const
export type StakeholderAudience = (typeof STAKEHOLDER_AUDIENCES)[number]

/** Length limits for leadership content, so that it stays readable beside the technical exercise. */
const LeadShort = ShortText.max(240)
const LeadText = Md.max(1600)

/**
 * Optional leadership rehearsal of an incident: roles, audiences, impact and priorities the learner
 * works with, and references revealed only after the learner submits their own leadership work.
 * Self-assessed and never scored: nothing here reaches the incident score, attempts or mastery.
 */
export const IncidentLeadershipSchema = z.strictObject({
  /** What each role does in this incident, and what limits it. */
  roles: z
    .array(
      z.strictObject({
        role: z.enum(INCIDENT_ROLES),
        responsibilities: z.array(LeadShort).min(1).max(6),
        constraints: z.array(LeadShort).min(1).max(6),
      }),
    )
    .min(1),
  /** Who needs updates, what they need from them, and how often. */
  stakeholders: z
    .array(z.strictObject({ audience: z.enum(STAKEHOLDER_AUDIENCES), needs: LeadText, cadence: LeadShort }))
    .min(1),
  /** Facts the learner can use to size the impact, each with a unit and the exhibit it comes from. */
  impactData: z
    .array(
      z.strictObject({
        id: LocalIdSchema,
        label: LeadShort,
        value: z.number().finite(),
        unit: LeadShort,
        exhibit: LocalIdSchema.optional(),
        note: LeadShort.optional(),
      }),
    )
    .min(1),
  /** The recovery decision the leads face, its options and the constraints that rank them. */
  priorities: z.strictObject({
    decision: LeadText,
    options: z.array(z.strictObject({ id: LocalIdSchema, text: LeadShort, tradeoff: LeadText })).min(2),
    constraints: z.array(LeadShort).min(1),
  }),
  /** When to escalate, to whom and why. Revealed after submission. */
  escalation: z.array(z.strictObject({ when: LeadShort, to: LeadShort, why: LeadText })).min(1),
  /** Annotated example updates, one per audience. Revealed after submission. */
  referenceUpdates: z
    .array(
      z.strictObject({
        id: LocalIdSchema,
        audience: z.enum(STAKEHOLDER_AUDIENCES),
        /** Simulated time the update is posted. */
        at: LeadShort,
        whatHappened: LeadText,
        impact: LeadText,
        currentState: LeadText,
        actions: LeadText,
        nextUpdate: LeadShort,
        unknowns: LeadText,
        /** Why this update is written the way it is. */
        annotation: LeadText,
        /** Plausible other wordings or choices, and why each is worse. */
        alternatives: z.array(z.strictObject({ text: LeadText, whyWorse: LeadText })).min(1),
      }),
    )
    .min(1),
  /** A reference impact estimate: ranges with the arithmetic behind them, and the assumptions. */
  referenceImpact: z.strictObject({
    estimates: z
      .array(
        z.strictObject({
          id: LocalIdSchema,
          label: LeadShort,
          low: z.number().finite(),
          high: z.number().finite(),
          unit: LeadShort,
          arithmetic: LeadText,
        }),
      )
      .min(1),
    assumptions: z.array(LeadShort).min(1),
  }),
  /** Descriptive self-assessment criteria. No weights: the learner ticks them and nothing is scored. */
  rubric: z.array(z.strictObject({ id: LocalIdSchema, criterion: LeadShort, looksLike: LeadText })).min(1),
})
export type IncidentLeadership = z.infer<typeof IncidentLeadershipSchema>

export const IncidentScenarioSchema = z.strictObject({
  id: ItemIdSchema,
  rev: z.number().int().positive().default(1),
  title: ShortText.max(90),
  /** The technical area this incident teaches; attempts count toward that subtopic. */
  module: ModuleIdSchema,
  subtopic: LocalIdSchema,
  difficulty: DifficultySchema,
  tags: z.array(LocalIdSchema).min(1),
  /** The page or alert that starts the investigation. Must not name the cause. */
  alert: Md,
  context: z.strictObject({ summary: Md, graph: ArchGraphSchema }),
  timeline: z.array(z.strictObject({ at: ShortText, text: ShortText })).min(3),
  evidence: z.array(EvidenceSchema).min(5),
  /** Exhibit ids visible before any diagnostic step is taken. */
  initialEvidence: z.array(LocalIdSchema),
  /** Investigation time budget in simulated minutes. */
  budgetMinutes: z.number().int().positive(),
  steps: z
    .array(
      z.strictObject({
        id: LocalIdSchema,
        label: ShortText,
        costMinutes: z.number().int().positive(),
        /** Exhibit ids this step reveals. */
        reveals: z.array(LocalIdSchema),
        value: z.enum(['key', 'supporting', 'low', 'misleading']),
        kind: z.enum(ACTION_KINDS).optional(),
        /**
         * A key step this one can stand in for: another route to the same evidence. Taking it
         * counts as taking that key step, so a sound alternative investigation is not penalised.
         */
        substitutes: LocalIdSchema.optional(),
        /** Shown in the debrief: why this step was or was not worth the time. */
        rationale: Md,
      }),
    )
    .min(5),
  hypotheses: z
    .array(
      z.strictObject({
        id: LocalIdSchema,
        statement: ShortText,
        verdict: z.enum(['root', 'contributing', 'wrong']),
        why: Md,
      }),
    )
    .min(4),
  mitigations: z
    .array(
      z.strictObject({
        id: LocalIdSchema,
        text: ShortText,
        effect: z.enum(['resolves', 'reduces', 'neutral', 'harmful']),
        why: Md,
        /** What visibly happens after applying it, described without grading it. */
        consequence: Md.optional(),
        /** Exhibit ids revealed once it is applied: recovery evidence, or evidence of harm. */
        evidence: z.array(LocalIdSchema).optional(),
      }),
    )
    .min(4),
  fixes: z
    .array(
      z.strictObject({
        id: LocalIdSchema,
        text: ShortText,
        quality: z.enum(['root', 'defense', 'cosmetic', 'harmful']),
        why: Md,
      }),
    )
    .min(4),
  /** Self-assessment checklist for the learner's written analysis. */
  notesRubric: z.array(RubricCriterionSchema).min(3),
  debrief: z.strictObject({
    narrative: Md,
    /** Step ids of an efficient investigation, in order. */
    idealPath: z.array(LocalIdSchema).min(2),
    /** Other sound orders, each with why it works. */
    alternativePaths: z.array(z.strictObject({ steps: z.array(LocalIdSchema).min(2), note: Md })).optional(),
    prevention: Md,
    interviewAngle: Md,
  }),
  references: z.array(ReferenceSchema).min(1),
  lab: IncidentLabSchema.optional(),
  /** Optional leadership rehearsal (Part 7B). Self-assessed, never scored. */
  leadership: IncidentLeadershipSchema.optional(),
  review: ReviewSchema,
})
export type IncidentScenario = z.infer<typeof IncidentScenarioSchema>

// ---------------------------------------------------------------------------
// Study tracks
// ---------------------------------------------------------------------------

export const TrackSchema = z.strictObject({
  id: ItemIdSchema,
  title: ShortText,
  audience: Md,
  stages: z
    .array(
      z.strictObject({
        id: LocalIdSchema,
        title: ShortText,
        rationale: Md,
        focus: z
          .array(
            z.strictObject({
              module: ModuleIdSchema,
              subtopics: z.array(LocalIdSchema).optional(),
              tags: z.array(LocalIdSchema).optional(),
            }),
          )
          .min(1),
        designIds: z.array(ItemIdSchema),
        incidentIds: z.array(ItemIdSchema),
      }),
    )
    .min(1),
  interviewScenarios: z.array(
    z.strictObject({
      id: LocalIdSchema,
      title: ShortText,
      narrative: Md,
      /** Open questions to rehearse for this scenario. */
      questionIds: z.array(ItemIdSchema),
      designIds: z.array(ItemIdSchema),
      talkingPoints: z.array(ShortText).min(3),
      pitfalls: z.array(ShortText).min(2),
    }),
  ),
})
export type Track = z.infer<typeof TrackSchema>

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function isAutoGraded(q: Pick<Question, 'interaction'>): boolean {
  return q.interaction !== 'open'
}

export function followUpId(itemId: string, index: number): string {
  return `${itemId}#f${index + 1}`
}
