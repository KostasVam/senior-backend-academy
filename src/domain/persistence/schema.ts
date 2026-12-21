/** Zod schemas for persisted data. Used when importing a file and after a migration. */
import { z } from 'zod'
import { ArchGraphSchema, DifficultySchema, ModuleIdSchema, REGISTER_CATEGORIES, REGISTER_KINDS } from '@/domain/content/schema'
import { ACCEPTANCE_REPORTS, GROUP_KINDS, PROJECT_STAGE_STATUSES, WORKFLOW_STEP_KINDS } from '@/domain/types'
import { MAX_STUDY_PLAN_BYTES, PURPOSES, WEEKDAYS } from '@/domain/studyPlan/constants'

const ConfidenceSchema = z.enum(['knew', 'uncertain', 'guessed', 'did-not-know'])
const ModeSchema = z.enum(['diagnostic', 'practice', 'weakness', 'mock', 'exam', 'flashcards', 'lab', 'incident', 'code', 'test-out'])
const Timestamp = z.number().finite().nonnegative()
const RecallSchema = z.object({
  text: z.string(),
  dontKnow: z.boolean(),
  at: Timestamp,
  selfRating: z.union([z.literal(0), z.literal(0.5), z.literal(1)]).optional(),
})

export const AttemptSchema = z.object({
  id: z.string().min(1),
  itemId: z.string().min(1),
  itemKind: z.enum(['question', 'design', 'incident', 'flashcard', 'exercise']),
  itemRev: z.number().int().positive(),
  module: ModuleIdSchema,
  subtopic: z.string(),
  difficulty: DifficultySchema,
  sessionId: z.string(),
  mode: ModeSchema,
  startedAt: Timestamp,
  answeredAt: Timestamp,
  feedbackAt: Timestamp,
  activeMs: z.number().finite().nonnegative(),
  response: z.unknown(),
  grading: z.object({ kind: z.enum(['auto', 'self', 'blended']), raw: z.number().min(0).max(1), correct: z.boolean() }),
  confidence: ConfidenceSchema,
  hintsUsed: z.number().int().nonnegative(),
  revealed: z.boolean(),
  context: z
    .object({
      lessonId: z.string().min(1),
      segmentId: z.string().min(1),
      stage: z.enum(['diagnostic', 'guided', 'recall', 'application', 'transfer']),
    })
    .optional(),
  recall: RecallSchema.optional(),
})

const DraftAnswerSchema = z.object({
  response: z.unknown().optional(),
  confidence: ConfidenceSchema.optional(),
  hintsUsed: z.number().int().nonnegative(),
  startedAt: Timestamp.optional(),
  answeredAt: Timestamp.optional(),
  activeMs: z.number().finite().nonnegative(),
  flagged: z.boolean().optional(),
  attemptId: z.string().optional(),
  revealed: z.boolean().optional(),
  referenceShownAt: Timestamp.optional(),
  recall: RecallSchema.optional(),
})

export const SessionRecordSchema = z.object({
  id: z.string().min(1),
  mode: ModeSchema,
  status: z.enum(['active', 'submitted', 'abandoned']),
  seed: z.string(),
  title: z.string(),
  config: z.object({
    feedback: z.enum(['immediate', 'delayed']),
    shuffleOptions: z.boolean(),
    hintsAllowed: z.boolean(),
    summary: z.string(),
    params: z.record(z.string(), z.unknown()),
  }),
  itemIds: z.array(z.string()),
  cursor: z.number().int().nonnegative(),
  answers: z.record(z.string(), DraftAnswerSchema),
  state: z.record(z.string(), z.unknown()).optional(),
  startedAt: Timestamp,
  deadlineAt: Timestamp.optional(),
  submittedAt: Timestamp.optional(),
  updatedAt: Timestamp,
})

export const ItemStateSchema = z.object({
  itemId: z.string().min(1),
  bookmarked: z.boolean(),
  note: z.string().optional(),
  suspended: z.boolean().optional(),
  // Optional, so exports from before reports existed stay valid without a data-version bump.
  report: z.object({ text: z.string(), rev: z.number().int().positive().optional(), at: Timestamp }).optional(),
  updatedAt: Timestamp,
})

// Graphs drawn by the learner may be mid-edit (empty labels), so only the shape is checked.
const LooseGraphSchema = z.object({
  nodes: z.array(z.object({ id: z.string(), kind: z.string(), label: z.string(), instances: z.number().optional(), pos: z.tuple([z.number(), z.number()]) })),
  edges: z.array(z.object({ id: z.string(), from: z.string(), to: z.string(), kind: z.string(), label: z.string().optional() })),
})
void ArchGraphSchema

const Text = z.string()
/** The Studio's decision record; project workspaces reuse it unchanged. */
const DecisionSchema = z.object({
  id: z.string().min(1),
  title: Text,
  status: z.enum(['proposed', 'accepted', 'superseded']),
  context: Text,
  problem: Text,
  constraints: Text,
  chosen: Text,
  alternatives: Text,
  reasoning: Text,
  consequences: Text,
  risks: Text,
  openQuestions: Text,
  revisitWhen: Text,
  phase: z.enum(['baseline', 'revision']),
  injectionId: z.string().optional(),
  supersedes: z.string().optional(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
})
const StudioSchema = z.object({
  mode: z.enum(['guided', 'interview']),
  interviewStartedAt: Timestamp.optional(),
  guidanceUsedAt: Timestamp.optional(),
  baselineLockedAt: Timestamp.optional(),
  register: z.array(
    z.object({
      id: z.string().min(1),
      kind: z.enum(REGISTER_KINDS),
      category: z.enum(REGISTER_CATEGORIES),
      text: Text,
      rationale: Text,
      status: z.enum(['active', 'withdrawn']),
      history: z.array(z.object({ text: Text, rationale: Text, at: Timestamp })),
      createdAt: Timestamp,
      updatedAt: Timestamp,
    }),
  ),
  challenges: z.record(z.string(), z.object({ note: Text, at: Timestamp })),
  notes: z.record(z.string(), Text),
  calcs: z.array(
    z.object({
      id: z.string().min(1),
      calculator: z.string().min(1),
      label: Text,
      inputs: z.record(z.string(), z.object({ value: z.number().finite(), unit: z.string() })),
      note: Text,
      createdAt: Timestamp,
      updatedAt: Timestamp,
    }),
  ),
  nodeNotes: z.record(
    z.string(),
    z.object({ owner: Text.optional(), replication: Text.optional(), partitioning: Text.optional(), throughput: Text.optional(), note: Text.optional() }),
  ),
  edgeNotes: z.record(
    z.string(),
    z.object({ protocol: Text.optional(), mode: z.enum(['sync', 'async']).optional(), data: Text.optional(), throughput: Text.optional(), note: Text.optional() }),
  ),
  groups: z.array(z.object({ id: z.string().min(1), kind: z.enum(GROUP_KINDS), label: Text, nodes: z.array(z.string()) })),
  workflows: z.array(
    z.object({
      id: z.string().min(1),
      title: Text,
      steps: z.array(z.object({ id: z.string().min(1), kind: z.enum(WORKFLOW_STEP_KINDS), from: z.string(), to: z.string(), text: Text })),
      createdAt: Timestamp,
      updatedAt: Timestamp,
    }),
  ),
  decisions: z.array(DecisionSchema),
  assessor: z.enum(['self', 'interviewer']).optional(),
})

export const DesignWorkspaceSchema = z.object({
  id: z.string().min(1),
  scenarioId: z.string().min(1),
  scenarioRev: z.number().int().positive(),
  phase: z.enum(['draft', 'baseline-locked', 'revealed']),
  sectionAnswers: z.record(z.string(), z.string()),
  capacityAnswers: z.record(z.string(), z.number()),
  capacityLocked: z.array(z.string()),
  graph: LooseGraphSchema,
  injections: z.record(
    z.string(),
    z.object({
      graph: LooseGraphSchema,
      explanation: z.string(),
      alreadyHandled: z.boolean(),
      rubric: z.record(z.string(), z.boolean()).optional(),
      analysis: z.object({ symptoms: Text, mitigation: Text, correction: Text, tradeoffs: Text }).optional(),
    }),
  ),
  overriddenChecks: z.array(z.string()),
  selfAssessment: z.record(z.string(), z.boolean()),
  startedAt: Timestamp,
  updatedAt: Timestamp,
  attemptId: z.string().optional(),
  revealedAt: Timestamp.optional(),
  studio: StudioSchema.optional(),
  confidence: ConfidenceSchema.optional(),
})

/**
 * Project workspaces (data version 5). Text only, with limits: no source code, repository or
 * binary is stored. The limits are generous for notes and a pasted test summary.
 */
const Note = z.string().max(20_000)
const Short = z.string().max(500)
const Count = z.number().int().nonnegative().optional()
export const ProjectWorkspaceSchema = z.object({
  id: z.string().min(1),
  projectId: z.string().min(1),
  projectRev: z.number().int().positive(),
  templateVersion: z.string().max(40),
  assistance: z.enum(['guided', 'independent', 'challenge']),
  stages: z.record(
    z.string(),
    z.object({
      status: z.enum(PROJECT_STAGE_STATUSES),
      tasks: z.array(z.string().max(80)),
      hints: z.array(z.string().max(80)),
      note: Note,
      updatedAt: Timestamp,
    }),
  ),
  acceptance: z.record(z.string(), z.object({ report: z.enum(ACCEPTANCE_REPORTS), note: Note, at: Timestamp })),
  testReports: z
    .array(
      z.object({
        id: z.string().min(1),
        stageId: z.string().optional(),
        command: Short,
        passed: Count,
        failed: Count,
        skipped: Count,
        output: z.string().max(100_000),
        at: Timestamp,
      }),
    )
    .max(500),
  decisions: z.array(DecisionSchema).max(200),
  observations: z
    .array(
      z.object({
        id: z.string().min(1),
        kind: z.enum(['failure', 'performance']),
        experimentId: z.string().optional(),
        stageId: z.string().optional(),
        title: Short,
        expected: Note,
        observed: Note,
        explanation: Note,
        scope: z.enum(['microbenchmark', 'load-test', 'production']).optional(),
        details: z.record(z.string().max(40), Note).optional(),
        metrics: z
          .array(
            z.object({
              name: Short,
              unit: z.string().max(40),
              predicted: z.number().finite().optional(),
              measured: z.number().finite().optional(),
            }),
          )
          .max(20)
          .optional(),
        createdAt: Timestamp,
        updatedAt: Timestamp,
      }),
    )
    .max(500),
  review: z
    .array(
      z.object({
        id: z.string().min(1),
        kind: z.enum(['strength', 'concern', 'improvement']).optional(),
        dimension: z.string().max(40),
        severity: z.enum(['note', 'minor', 'major']),
        text: Note,
        resolution: Note,
        status: z.enum(['open', 'resolved', 'accepted']),
        createdAt: Timestamp,
        updatedAt: Timestamp,
      }),
    )
    .max(500),
  interview: z.record(z.string(), Note),
  repositoryUrl: z.string().max(500).optional(),
  portfolio: z.array(z.string().max(40)).max(40).optional(),
  referenceViewedAt: Timestamp.optional(),
  startedAt: Timestamp,
  updatedAt: Timestamp,
  finishedAt: Timestamp.optional(),
  limitations: Note.optional(),
})

export const StorySchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  themes: z.array(z.string()),
  situation: z.string(),
  task: z.string(),
  action: z.string(),
  result: z.string(),
  reflection: z.string(),
  rehearsals: z.array(z.object({ at: Timestamp, seconds: z.number().nonnegative() })),
  createdAt: Timestamp,
  updatedAt: Timestamp,
})

export const LearningEventSchema = z.object({
  id: z.string().min(1),
  type: z.enum([
    'lesson-started',
    'segment-completed',
    'example-viewed',
    'hint-used',
    'recall-attempted',
    'activity-skipped',
    'review-completed',
    'lesson-completed',
    'recommendation-overridden',
    'plan-activity-skipped',
    'plan-activity-replaced',
    'plan-activity-postponed',
    'plan-activity-completed',
    'visualizer-scenario-completed',
    'visualizer-prediction',
    'project-started',
    'project-stage-started',
    'project-stage-implemented',
    'project-acceptance-reviewed',
    'project-test-report-recorded',
    'project-review-recorded',
    'project-hint-viewed',
    'project-reference-viewed',
    'project-finished',
    'project-session',
  ]),
  at: Timestamp,
  lessonId: z.string().optional(),
  segmentId: z.string().optional(),
  conceptId: z.string().optional(),
  itemId: z.string().optional(),
  reason: z.string().max(500).optional(),
  /** For a recommendation override: the rule whose suggestion was set aside. */
  rule: z.string().max(60).optional(),
  /** For a daily plan action: the key of the planned activity. */
  activity: z.string().max(300).optional(),
  visualizerId: z.string().max(80).optional(),
  scenarioId: z.string().max(80).optional(),
  predictionId: z.string().max(80).optional(),
  correct: z.boolean().optional(),
  projectId: z.string().max(80).optional(),
  stageId: z.string().max(80).optional(),
  minutes: z.number().int().positive().max(600).optional(),
})

const StudyTargetSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('lesson'), lessonId: z.string().max(80), segmentId: z.string().max(80).optional() }),
  z.object({ kind: z.literal('primer'), id: z.string().max(161) }),
  z.object({ kind: z.literal('practice'), itemIds: z.array(z.string().max(80)).min(1).max(10) }),
  z.object({ kind: z.literal('test-out'), conceptIds: z.array(z.string().max(80)).min(1).max(3) }),
  z.object({ kind: z.literal('concept'), conceptId: z.string().max(80) }),
  z.object({ kind: z.literal('project'), projectId: z.string().max(80), stageId: z.string().max(80) }),
  z.object({
    kind: z.literal('resource'),
    ref: z.object({ kind: z.enum(['exercise', 'design', 'incident', 'visualizer']), id: z.string().max(80) }),
  }),
  z.object({ kind: z.literal('reviews') }),
])

/**
 * An adopted study plan (Part 8.3, docs/AI_STUDY_PLAN_ARCHITECTURE.md). Added in data version 6:
 * a shared setting, so older builds must stop rather than drop it. Activity progress is not stored
 * here; it comes from attempts and events.
 */
export const StudyPlanSchema = z
  .object({
    id: z.string().min(1).max(80),
    proposalId: z.string().min(1).max(80),
    status: z.enum(['active', 'paused', 'completed']),
    adoptedAt: Timestamp,
    pausedAt: Timestamp.optional(),
    completedAt: Timestamp.optional(),
    title: z.string().max(120),
    objective: z.string().max(600),
    goalId: z.string().max(60).optional(),
    focusConcepts: z.array(z.string().max(80)).max(12),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    days: z.number().int().min(1).max(14),
    studyDays: z.array(z.enum(WEEKDAYS)).min(1).max(7),
    minutesPerDay: z.number().int().min(5).max(480),
    curriculumVersion: z.string().max(80).optional(),
    sourceRevision: z.number().int().min(0).optional(),
    sourceGeneratedAt: z.string().max(40).optional(),
    activities: z
      .array(
        z.object({
          id: z.string().min(1).max(40),
          key: z.string().min(1).max(300),
          target: StudyTargetSchema,
          title: z.string().max(200),
          minutes: z.number().int().min(1).max(240),
          required: z.boolean(),
          purpose: z.enum(PURPOSES),
          prerequisites: z.array(z.string().max(40)).max(10),
          conceptIds: z.array(z.string().max(80)).max(8),
          why: z.string().max(200).optional(),
          removed: z.boolean().optional(),
        }),
      )
      .max(60),
    previous: z
      .object({
        title: z.string().max(120),
        adoptedAt: Timestamp,
        endedAt: Timestamp,
        done: z.number().int().min(0),
        total: z.number().int().min(0),
      })
      .optional(),
  })
  .refine((p) => new TextEncoder().encode(JSON.stringify(p)).length <= MAX_STUDY_PLAN_BYTES, {
    message: `a study plan is at most ${MAX_STUDY_PLAN_BYTES / 1024} KiB`,
  })

export const SettingsSchema = z.object({
  theme: z.enum(['light', 'dark', 'system']),
  interviewDate: z.string().optional(),
  dailyReviewCap: z.number().int().positive(),
  activeTrackId: z.string().optional(),
  lastExportAt: Timestamp.optional(),
  recallFirst: z.boolean().optional(),
  plan: z
    .object({
      goalId: z.string().optional(),
      minutes: z.number().int().min(5).max(480),
      daysPerWeek: z.number().int().min(1).max(7),
      targetRole: z.enum(['junior', 'mid', 'senior', 'lead', 'staff']).optional(),
      priorities: z.array(z.string()),
      foundations: z.enum(['skip', 'as-needed', 'include']),
      preferred: z.array(
        z.enum([
          'reviews',
          'repair',
          'delayed-check',
          'practice',
          'new-concept',
          'foundations',
          'transfer',
          'module-practice',
          'rehearsal',
          'project',
        ]),
      ),
      balance: z.enum(['theory', 'balanced', 'practice']),
      paused: z.boolean().optional(),
      project: z.object({ projectId: z.string().min(1).max(80), minutes: z.number().int().min(5).max(480) }).optional(),
      /** Part 9B (AI-033). Optional and additive: DATA_VERSION stays 6. */
      mode: z.enum(['mixed', 'review-only', 'new-focus']).optional(),
    })
    .optional(),
  /** The external AI coach (Part 8.0). Optional, so data version 5 files without it stay valid. */
  coach: z
    .object({
      preferredClient: z.enum(['claude', 'chatgpt', 'other', 'manual']).optional(),
      shareWithConnector: z.boolean().optional(),
      consentAt: z.string().max(40).optional(),
      shareBackground: z.boolean().optional(),
      specialization: z.string().max(120).optional(),
      background: z.string().max(1000).optional(),
    })
    .optional(),
  /** The adopted study plan (Part 8.3). Added in data version 6; a shared setting. */
  studyPlan: StudyPlanSchema.optional(),
})

export const SnapshotSchema = z.object({
  dataVersion: z.number().int().positive(),
  attempts: z.array(AttemptSchema),
  sessions: z.array(SessionRecordSchema),
  itemState: z.array(ItemStateSchema),
  designs: z.array(DesignWorkspaceSchema),
  stories: z.array(StorySchema).default([]),
  events: z.array(LearningEventSchema).default([]),
  /** Engineering project workspaces. Added in data version 5. */
  projects: z.array(ProjectWorkspaceSchema).default([]),
  settings: SettingsSchema,
})

export const ExportFileSchema = z.object({
  format: z.literal('sba-progress'),
  dataVersion: z.number().int().positive(),
  appVersion: z.string(),
  exportedAt: z.string(),
  data: z.unknown(),
})
