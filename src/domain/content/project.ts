/**
 * Engineering projects (Part 6): specifications for software the learner builds in their own
 * development environment. See docs/PROJECTS_ARCHITECTURE.md.
 *
 * A project is not an item: nothing about it is graded, and the Academy cannot see the
 * learner's code. The specification says what to build, which concepts it practises, which
 * stages it has and which automated tests decide each acceptance criterion. The tests ship in
 * the downloadable artifacts (projects/<id>/ at the repository root); their verification
 * record is written by `npm run content:projects` from an actual run, never by hand.
 *
 * Knowledge enters mastery only through the review questions and other ordinary items, which
 * the concept registry maps in its `assessments` as for any other item.
 */
import { z } from 'zod'
import { ConceptIdSchema, ResourceRefSchema } from './knowledge'
import { ItemIdSchema, ReferenceSchema, ReviewSchema } from './schema'

const ShortText = z.string().trim().min(1)
const Md = z.string().trim().min(1)
const Id = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'ids are lowercase kebab-case')
/** Stable local ids for requirements, criteria and tasks: `fr-1`, `ac-eviction`. */
const LocalId = z.string().regex(/^[a-z0-9][a-z0-9-]*$/, 'local ids are lowercase kebab-case')
/** A test name as it appears in the shipped suite: `LruCacheTest.evictsLeastRecentlyUsed`. */
const TestName = z.string().regex(/^[A-Za-z_][\w.:/[\]-]*$/, 'a test name without spaces')

export const PROJECT_DOMAINS = [
  'foundations',
  'backend',
  'distributed',
  'event-driven',
  'maritime',
  'telemetry',
  'platform',
] as const
/** `infrastructure`: Dockerfiles, manifests, pipelines and Terraform, checked by pytest harnesses that drive real tools (Part 7E). */
export const PROJECT_LANGUAGES = ['java', 'python', 'infrastructure'] as const
/** 1: foundations and applied data structures; 2: applied backend; 3: senior engineering. */
export const PROJECT_LEVELS = [1, 2, 3] as const
export const ASSISTANCE_LEVELS = ['guided', 'independent', 'challenge'] as const
export type AssistanceLevel = (typeof ASSISTANCE_LEVELS)[number]

/** What kind of evidence an acceptance criterion's tests give about the supplied reference. */
export const CRITERION_KINDS = [
  'example',
  'functional',
  'boundary',
  'concurrency',
  'integration',
  'failure',
  'performance',
] as const

/**
 * Independent assessment after a project: existing items of six kinds, so that the learner shows
 * the knowledge somewhere other than in the project's own code.
 */
export const ASSESSMENT_KINDS = ['recall', 'mechanism', 'implementation', 'diagnosis', 'trade-off', 'transfer'] as const
export type AssessmentKind = (typeof ASSESSMENT_KINDS)[number]

/** Review dimensions for the learner's self-review. Projects pick the ones that apply. */
export const REVIEW_DIMENSIONS = [
  'correctness',
  'invariants',
  'error-handling',
  'testing',
  'readability',
  'modularity',
  'dependencies',
  'security',
  'performance',
  'concurrency',
  'reliability',
  'observability',
  'documentation',
  'architecture',
] as const
export type ReviewDimension = (typeof REVIEW_DIMENSIONS)[number]

const Range = z
  .strictObject({ min: z.number().positive(), max: z.number().positive() })
  .refine((r) => r.min <= r.max, { message: 'min must not exceed max' })

const Objective = z.strictObject({ concept: ConceptIdSchema, objective: Id })

const Statement = z.strictObject({ id: LocalId, text: ShortText.max(400) })

/** A resource reference with why it helps here. Project and stage references are allowed. */
const Linked = z.strictObject({ ref: ResourceRefSchema, why: ShortText.max(300) })

export const AcceptanceCriterionSchema = z.strictObject({
  id: LocalId,
  kind: z.enum(CRITERION_KINDS),
  /** The requirement or invariant ids this criterion checks. */
  covers: z.array(LocalId).min(1),
  text: ShortText.max(400),
  /** Test names in the shipped suite that decide it. Empty only for a documented manual experiment. */
  tests: z.array(TestName),
  expected: ShortText.max(400),
  /** How it is checked: automated test, integration test with a real service, manual experiment. */
  method: ShortText.max(300),
  limitations: ShortText.max(400).optional(),
})
export type AcceptanceCriterion = z.infer<typeof AcceptanceCriterionSchema>

export const ExperimentSchema = z.strictObject({
  id: LocalId,
  kind: z.enum(['failure', 'performance']),
  title: ShortText.max(120),
  /** The state the system must be in first. */
  setup: Md.max(1200),
  hypothesis: ShortText.max(400),
  /** What to do, bounded: local services only, a fixed duration or count. */
  steps: z.array(ShortText.max(400)).min(1),
  expected: ShortText.max(600),
  /** How to restore the environment afterwards. */
  cleanup: ShortText.max(400),
})
export type Experiment = z.infer<typeof ExperimentSchema>

export const ProjectStageSchema = z.strictObject({
  id: LocalId,
  title: ShortText.max(90),
  /** Hours. */
  hours: Range,
  /** Stages that must come first. Stages without a dependency between them can be done in parallel. */
  dependsOn: z.array(LocalId).default([]),
  /** Study stages that experienced engineers may skip; implementation stages are never optional. */
  optional: z.boolean().default(false),
  goal: Md.max(800),
  objectives: z.array(Objective).default([]),
  tasks: z.array(Statement).min(1),
  deliverables: z.array(ShortText.max(300)).min(1),
  /** Acceptance criterion ids decided in this stage. */
  acceptance: z.array(LocalId).default([]),
  /** Revealed one at a time, in guided mode or on request. */
  hints: z.array(Statement).default([]),
  /** Guided mode only: worked steps and an implementation order. */
  guidance: Md.max(3000).optional(),
  resources: z.array(Linked).default([]),
  mistakes: z.array(ShortText.max(400)).default([]),
  experiments: z.array(ExperimentSchema).default([]),
  /** Questions in the bank to answer after the stage, as ordinary attempts. */
  questions: z.array(ItemIdSchema).default([]),
  completion: Md.max(800),
})
export type ProjectStage = z.infer<typeof ProjectStageSchema>

export const ArtifactSchema = z.strictObject({
  /** Semantic version of the archive; any change to its files needs a new version. */
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  /** Directory under projects/<id>/, relative. */
  source: z.enum(['starter', 'reference']),
  /** The commands documented in the archive's README, shown on the page. */
  build: ShortText.max(300),
  test: ShortText.max(300),
})

export const ProjectSchema = z.strictObject({
  id: Id,
  /** Goes up when requirements or acceptance criteria change meaning. */
  rev: z.number().int().positive(),
  title: ShortText.max(90),
  summary: Md.max(400),
  /** Why it matters: what the learner understands after building it. */
  purpose: Md.max(1200),
  domain: z.enum(PROJECT_DOMAINS),
  level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  language: z.enum(PROJECT_LANGUAGES),
  technologies: z.array(ShortText.max(40)).min(1),
  /** Hours, for the whole project. */
  hours: Range,
  prerequisites: z.array(ConceptIdSchema).default([]),
  /** Concept objectives the project practises. Practice here is not evidence. */
  objectives: z.array(Objective).min(1),
  /** Exact versions the artifacts were built and tested with. */
  toolchain: z.array(z.strictObject({ tool: ShortText.max(60), version: ShortText.max(40) })).min(1),
  environments: z.strictObject({
    /** Operating systems the verification actually ran on. */
    tested: z.array(ShortText.max(120)).min(1),
    /** Expected to work, not tested. */
    expected: z.array(ShortText.max(120)).default([]),
    /** Memory, disk and services the learner needs. */
    resources: ShortText.max(400),
  }),
  requirements: z.strictObject({
    functional: z.array(Statement).min(1),
    nonFunctional: z.array(Statement).default([]),
    /** What the project deliberately leaves out. */
    exclusions: z.array(ShortText.max(300)).default([]),
  }),
  invariants: z.array(Statement).default([]),
  /** Simplified domain assumptions, stated so that nothing is mistaken for the real thing. */
  assumptions: z.array(ShortText.max(400)).default([]),
  acceptance: z.array(AcceptanceCriterionSchema).min(1),
  /** Extra constraints for the challenge level. */
  challenges: z.array(Statement).default([]),
  setup: z.strictObject({
    prerequisites: Md.max(1500),
    check: Md.max(800),
    run: Md.max(800),
    cleanup: Md.max(800),
    troubleshooting: Md.max(2000),
  }),
  stages: z.array(ProjectStageSchema).min(1),
  starter: ArtifactSchema,
  reference: ArtifactSchema,
  /** How `npm run content:projects -- --run` builds and tests the artifacts; reports are JUnit XML. */
  runner: z.enum(['maven', 'pytest']),
  /**
   * Known incorrect implementations (projects/<id>/incorrect/<id>/, files laid over the
   * reference). The verification run confirms that the named tests reject each one.
   */
  incorrect: z
    .array(z.strictObject({ id: LocalId, mistake: ShortText.max(300), rejectedBy: z.array(TestName).min(1) }))
    .min(1),
  /**
   * Independent assessment: existing questions, Code Lab exercises, design scenarios and
   * incidents, at least one of each kind. Answers are ordinary attempts; project work is not.
   */
  assessment: z.array(z.strictObject({ kind: z.enum(ASSESSMENT_KINDS), ref: ResourceRefSchema, why: ShortText.max(300) })).min(6),
  /** Existing resources the project builds on. */
  resources: z.array(Linked).default([]),
  /** Self-review: the dimensions that apply and what to look for in each. Guidance, never a score. */
  selfReview: z
    .array(z.strictObject({ dimension: z.enum(REVIEW_DIMENSIONS), prompts: z.array(ShortText.max(300)).min(1) }))
    .min(1),
  /** Interview rehearsal prompts with what a strong answer considers. */
  interview: z
    .array(
      z.strictObject({ id: LocalId, prompt: ShortText.max(400), considerations: z.array(ShortText.max(300)).min(1) }),
    )
    .min(3),
  /** Engineering review topics: discussion, not grading. */
  discussion: z.array(z.strictObject({ topic: ShortText.max(120), points: Md.max(1500) })).min(1),
  references: z.array(ReferenceSchema).min(1),
  limitations: z.array(ShortText.max(400)).min(1),
  /** Review of the specification text. The artifacts have their own verification record. */
  review: ReviewSchema,
})
export type Project = z.infer<typeof ProjectSchema>
export type ProjectInput = z.input<typeof ProjectSchema>

/** Typed authoring helper; `npm run content:validate` parses and cross-checks projects. */
export const defineProject = (p: ProjectInput): Project => ProjectSchema.parse(p)

/** Stage ids in an order that respects dependencies (stable for independent stages), or the cycle found. */
export function stageOrder(
  stages: readonly Pick<ProjectStage, 'id' | 'dependsOn'>[],
): { order: string[] } | { cycle: string[] } {
  const byId = new Map(stages.map((s) => [s.id, s]))
  const state = new Map<string, 'open' | 'done'>()
  const order: string[] = []
  const stack: string[] = []
  const visit = (id: string): string[] | undefined => {
    if (state.get(id) === 'done') return undefined
    if (state.get(id) === 'open') return [...stack.slice(stack.indexOf(id)), id]
    state.set(id, 'open')
    stack.push(id)
    for (const dep of byId.get(id)?.dependsOn ?? []) {
      if (!byId.has(dep)) continue
      const cycle = visit(dep)
      if (cycle) return cycle
    }
    stack.pop()
    state.set(id, 'done')
    order.push(id)
    return undefined
  }
  for (const s of stages) {
    const cycle = visit(s.id)
    if (cycle) return { cycle }
  }
  return { order }
}
