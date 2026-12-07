/** Zod schemas for persisted data. Used when importing a file and after a migration. */
import { z } from 'zod'
import { ArchGraphSchema, DifficultySchema, ModuleIdSchema } from '@/domain/content/schema'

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
    }),
  ),
  overriddenChecks: z.array(z.string()),
  selfAssessment: z.record(z.string(), z.boolean()),
  startedAt: Timestamp,
  updatedAt: Timestamp,
  attemptId: z.string().optional(),
  revealedAt: Timestamp.optional(),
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
        ]),
      ),
      balance: z.enum(['theory', 'balanced', 'practice']),
      paused: z.boolean().optional(),
    })
    .optional(),
})

export const SnapshotSchema = z.object({
  dataVersion: z.number().int().positive(),
  attempts: z.array(AttemptSchema),
  sessions: z.array(SessionRecordSchema),
  itemState: z.array(ItemStateSchema),
  designs: z.array(DesignWorkspaceSchema),
  stories: z.array(StorySchema).default([]),
  events: z.array(LearningEventSchema).default([]),
  settings: SettingsSchema,
})

export const ExportFileSchema = z.object({
  format: z.literal('sba-progress'),
  dataVersion: z.number().int().positive(),
  appVersion: z.string(),
  exportedAt: z.string(),
  data: z.unknown(),
})
