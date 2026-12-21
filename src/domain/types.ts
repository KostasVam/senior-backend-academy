/** Records persisted on the learner's device. They hold raw facts only; every score is derived. */
import type { AdoptedStudyPlan } from '@/domain/studyPlan/adopt'
import type { ArchGraph, Difficulty, ModuleId, RegisterCategory, RegisterKind, SectionKey } from './content/schema'

export type Confidence = 'knew' | 'uncertain' | 'guessed' | 'did-not-know'
export const CONFIDENCES: readonly Confidence[] = ['knew', 'uncertain', 'guessed', 'did-not-know']

export type StudyMode = 'diagnostic' | 'practice' | 'weakness' | 'mock' | 'exam' | 'flashcards' | 'lab' | 'incident' | 'code' | 'test-out'
export type ItemKind = 'question' | 'design' | 'incident' | 'flashcard' | 'exercise'

/** The learner's answer, by interaction. */
export type Response =
  | { interaction: 'single'; choice: string | null }
  | { interaction: 'multi'; choices: string[] }
  | { interaction: 'boolean'; value: boolean | null }
  | { interaction: 'fill-blanks'; values: Record<string, string> }
  | { interaction: 'matching'; pairs: Record<string, string> }
  | { interaction: 'ordering'; order: string[] }
  | { interaction: 'line-select'; lines: number[] }
  | { interaction: 'numeric'; value: number | null }
  | {
      interaction: 'open'
      text: string
      /** Follow-up answers by index (mock interviews). */
      followUps?: Record<string, string>
      /** Rubric criteria the learner ticked after seeing the reference. */
      rubric?: Record<string, boolean>
      /** Follow-up key points ticked, keyed `${followUpIndex}:${pointIndex}`. */
      followUpPoints?: Record<string, boolean>
    }

export interface Grading {
  /** `auto`: deterministic. `self`: rubric self-assessment. `blended`: a final score mixing both. */
  kind: 'auto' | 'self' | 'blended'
  /** Correctness between 0 and 1, before confidence and hints are applied. */
  raw: number
  /** True only for a fully correct automatic result. */
  correct: boolean
}

/** Where an attempt was made when it was part of a lesson. Absent for every other attempt. */
export interface AttemptContext {
  lessonId: string
  segmentId: string
  /**
   * The lesson stage. `guided` attempts are assisted: they are kept and shown, but they are
   * never independent evidence, however well they go.
   */
  stage: 'diagnostic' | 'guided' | 'recall' | 'application' | 'transfer'
}

/** An answer written from memory before the options of a choice question were shown. */
export interface RecallRecord {
  /** The learner's own words. Empty when they said they did not know. */
  text: string
  dontKnow: boolean
  /** When the options were revealed. */
  at: number
  /** The learner's comparison with the explanation after feedback: 1 matched, 0.5 partly, 0 not. Absent when not rated. */
  selfRating?: 0 | 0.5 | 1
}

export interface Attempt {
  id: string
  itemId: string
  itemKind: ItemKind
  /** Revision of the item's answer key at the time of the attempt. */
  itemRev: number
  /** Snapshot of the item's classification, so history survives content changes. */
  module: ModuleId
  subtopic: string
  difficulty: Difficulty
  sessionId: string
  mode: StudyMode
  startedAt: number
  answeredAt: number
  /** When the learner saw the correct answer. Equals the submit time in exams and diagnostics. */
  feedbackAt: number
  /** Time the item was on screen in a visible tab. */
  activeMs: number
  response: unknown
  grading: Grading
  confidence: Confidence
  hintsUsed: number
  /** The learner gave up and revealed the answer. */
  revealed: boolean
  context?: AttemptContext
  /** Present when the question was asked recall-first. Graded separately from the choice that followed. */
  recall?: RecallRecord
}

export interface DraftAnswer {
  response?: Response
  confidence?: Confidence
  hintsUsed: number
  startedAt?: number
  answeredAt?: number
  activeMs: number
  flagged?: boolean
  /** Attempt written for this answer, once graded. */
  attemptId?: string
  revealed?: boolean
  /** Open questions: when the reference answer was shown, before self-assessment. */
  referenceShownAt?: number
  /** Recall-first questions: the answer from memory, once the options have been revealed. */
  recall?: RecallRecord
}

export interface SessionConfig {
  feedback: 'immediate' | 'delayed'
  shuffleOptions: boolean
  hintsAllowed: boolean
  /** Free-form description of how the session was built, shown in history. */
  summary: string
  /** Mode-specific parameters, kept for the report. */
  params: Record<string, unknown>
}

export interface SessionRecord {
  id: string
  mode: StudyMode
  status: 'active' | 'submitted' | 'abandoned'
  seed: string
  title: string
  config: SessionConfig
  itemIds: string[]
  cursor: number
  answers: Record<string, DraftAnswer>
  /** Mode-specific state (mock interview phase, incident investigation). */
  state?: Record<string, unknown>
  startedAt: number
  deadlineAt?: number
  submittedAt?: number
  updatedAt: number
}

export interface ItemState {
  itemId: string
  bookmarked: boolean
  note?: string
  /** Flashcards the learner chose not to see again. */
  suspended?: boolean
  /** A problem the learner reported with this item (wrong key, unclear wording), to send to the maintainer. */
  report?: ItemReport
  updatedAt: number
}

export interface ItemReport {
  text: string
  /** The item's `rev` when reported, so a later fix can be told apart from the reported version. */
  rev?: number
  at: number
}

export interface InjectionWork {
  graph: ArchGraph
  explanation: string
  /** The learner claims the baseline design already handles this. */
  alreadyHandled: boolean
  rubric?: Record<string, boolean>
  /** Structured failure reasoning (System Design Studio, data version 4). */
  analysis?: InjectionAnalysis
}

export interface InjectionAnalysis {
  symptoms: string
  mitigation: string
  correction: string
  tradeoffs: string
}

// ---------------------------------------------------------------------------
// System Design Studio (data version 4). Every field is optional on the workspace,
// so a workspace written before version 4 is a valid Studio workspace with nothing recorded.
// ---------------------------------------------------------------------------

export type { RegisterCategory, RegisterKind }

/** A requirement, exclusion, assumption or constraint the learner wrote. Never presented as a scenario fact. */
export interface RegisterEntry {
  id: string
  kind: RegisterKind
  category: RegisterCategory
  text: string
  /** Why the learner holds it; for an assumption, what changes if it turns out wrong. */
  rationale: string
  status: 'active' | 'withdrawn'
  /** Earlier wordings, oldest first. Revising an entry appends the previous wording here. */
  history: { text: string; rationale: string; at: number }[]
  createdAt: number
  updatedAt: number
}

/** The learner questions a statement the scenario makes. The statement itself is unchanged. */
export interface Challenge {
  note: string
  at: number
}

/** One capacity-workbench calculation. Results are derived from the inputs, never stored. */
export interface CapacityCalc {
  id: string
  calculator: string
  label: string
  inputs: Record<string, { value: number; unit: string }>
  note: string
  createdAt: number
  updatedAt: number
}

export interface NodeAnnotation {
  owner?: string
  replication?: string
  partitioning?: string
  throughput?: string
  note?: string
}

export interface EdgeAnnotation {
  protocol?: string
  mode?: 'sync' | 'async'
  data?: string
  throughput?: string
  note?: string
}

export const GROUP_KINDS = ['trust', 'consistency', 'failure', 'ownership'] as const
export type GroupKind = (typeof GROUP_KINDS)[number]

/** A boundary drawn around components: a trust zone, a transaction, a failure domain, a team. */
export interface DiagramGroup {
  id: string
  kind: GroupKind
  label: string
  nodes: string[]
}

export const WORKFLOW_STEP_KINDS = ['request', 'response', 'transaction', 'message', 'retry', 'timeout', 'compensation', 'failure'] as const
export type WorkflowStepKind = (typeof WORKFLOW_STEP_KINDS)[number]

/** A critical workflow as an ordered list of interactions between diagram components. */
export interface DesignWorkflow {
  id: string
  title: string
  steps: { id: string; kind: WorkflowStepKind; from: string; to: string; text: string }[]
  createdAt: number
  updatedAt: number
}

/** An architecture decision record. */
export interface DecisionRecord {
  id: string
  title: string
  status: 'proposed' | 'accepted' | 'superseded'
  context: string
  problem: string
  constraints: string
  chosen: string
  alternatives: string
  reasoning: string
  consequences: string
  risks: string
  openQuestions: string
  revisitWhen: string
  /** `baseline` when written before the baseline was locked; `revision` afterwards. */
  phase: 'baseline' | 'revision'
  /** The failure scenario that prompted a revision, if any. */
  injectionId?: string
  /** The decision this one replaces. */
  supersedes?: string
  createdAt: number
  updatedAt: number
}

export interface StudioWork {
  /** Guided shows prompts, stage guidance and worked capacity solutions; interview hides them until the reveal. */
  mode: 'guided' | 'interview'
  /** When interview mode was chosen; the interview clock runs from here. */
  interviewStartedAt?: number
  /** When the baseline was locked. Work dated later is a revision, not part of the baseline. */
  baselineLockedAt?: number
  /** Set the first time an interview-mode workspace switches to guided; the saved result then records guided. */
  guidanceUsedAt?: number
  register: RegisterEntry[]
  /** Keyed by the scenario statement's id (see `scenarioStatements`). */
  challenges: Record<string, Challenge>
  /** Free text for workflow stages that have no lab section, keyed by stage id. */
  notes: Record<string, string>
  calcs: CapacityCalc[]
  nodeNotes: Record<string, NodeAnnotation>
  edgeNotes: Record<string, EdgeAnnotation>
  groups: DiagramGroup[]
  workflows: DesignWorkflow[]
  decisions: DecisionRecord[]
  /** Who ticked the judgment rubric after the reveal. */
  assessor?: 'self' | 'interviewer'
}

export interface DesignWorkspace {
  /** Equal to the scenario id: one workspace per scenario. */
  id: string
  scenarioId: string
  scenarioRev: number
  phase: 'draft' | 'baseline-locked' | 'revealed'
  sectionAnswers: Partial<Record<SectionKey, string>>
  capacityAnswers: Record<string, number>
  /** Capacity steps the learner has locked in, which reveals their worked solution. */
  capacityLocked: string[]
  graph: ArchGraph
  injections: Record<string, InjectionWork>
  /** Structural checks the learner marked "my design handles this differently". */
  overriddenChecks: string[]
  /** Rubric criteria ticked after the reveal, keyed `${sectionKey}:${criterionId}`. */
  selfAssessment: Record<string, boolean>
  startedAt: number
  updatedAt: number
  attemptId?: string
  /** When the reference was revealed; the start of the 18-hour independence window. */
  revealedAt?: number
  /** System Design Studio work (data version 4). Absent until the learner records any. */
  studio?: StudioWork
  /**
   * Confidence chosen before the reference was revealed (data version 5). Absent for
   * workspaces revealed before it was asked; their attempts keep `uncertain`, as recorded.
   */
  confidence?: Confidence
}

/**
 * Engineering projects (data version 5). Everything here is reported by the learner about
 * work done in their own environment, which the Academy cannot see. None of it is evidence;
 * see docs/PROJECTS_ARCHITECTURE.md.
 */
export const PROJECT_STAGE_STATUSES = ['not-started', 'in-progress', 'implementation-reported', 'self-review-recorded', 'finished'] as const
export type ProjectStageStatus = (typeof PROJECT_STAGE_STATUSES)[number]
export const ACCEPTANCE_REPORTS = ['unchecked', 'reported-met', 'reported-unmet', 'not-applicable'] as const
export type AcceptanceReport = (typeof ACCEPTANCE_REPORTS)[number]

export interface ProjectStageState {
  status: ProjectStageStatus
  /** Task ids the learner ticked. */
  tasks: string[]
  /** Hint ids revealed, in order. */
  hints: string[]
  note: string
  updatedAt: number
}

export interface ProjectAcceptanceState {
  report: AcceptanceReport
  note: string
  at: number
}

/** A test run the learner pasted or summarised. Plain text, never rendered as HTML. */
export interface ProjectTestReport {
  id: string
  stageId?: string
  command: string
  passed?: number
  failed?: number
  skipped?: number
  /** The pasted output or a summary. */
  output: string
  at: number
}

export interface ProjectObservation {
  id: string
  kind: 'failure' | 'performance'
  /** The specification's experiment, when the observation follows one. */
  experimentId?: string
  stageId?: string
  title: string
  expected: string
  observed: string
  explanation: string
  /** Performance experiments: what kind of measurement it was (P6.10). */
  scope?: 'microbenchmark' | 'load-test' | 'production'
  /** The structured fields of the experiment format, by field id (src/domain/projects/review.ts). */
  details?: Record<string, string>
  /** Predicted and measured values, both reported by the learner. */
  metrics?: { name: string; unit: string; predicted?: number; measured?: number }[]
  createdAt: number
  updatedAt: number
}

export interface ProjectReviewFinding {
  id: string
  /** Absent on findings recorded before P6.10, which were concerns. */
  kind?: 'strength' | 'concern' | 'improvement'
  dimension: string
  severity: 'note' | 'minor' | 'major'
  text: string
  resolution: string
  status: 'open' | 'resolved' | 'accepted'
  createdAt: number
  updatedAt: number
}

export interface ProjectWorkspace {
  /** Equal to the project id: one workspace per project. */
  id: string
  projectId: string
  /** The specification revision and the starter version the learner began with. */
  projectRev: number
  templateVersion: string
  assistance: 'guided' | 'independent' | 'challenge'
  stages: Record<string, ProjectStageState>
  acceptance: Record<string, ProjectAcceptanceState>
  testReports: ProjectTestReport[]
  /** The Studio's decision record, unchanged. */
  decisions: DecisionRecord[]
  observations: ProjectObservation[]
  review: ProjectReviewFinding[]
  /** Notes per interview prompt id. */
  interview: Record<string, string>
  /** The learner's own repository. Stored as text; opened only when the learner follows it. */
  repositoryUrl?: string
  /** Portfolio checklist items the learner ticked (P6.10). The learner's own judgment. */
  portfolio?: string[]
  referenceViewedAt?: number
  startedAt: number
  updatedAt: number
  /** When the learner declared the project finished, with what they left unresolved. */
  finishedAt?: number
  limitations?: string
}

/**
 * Something the learner did that is not a graded answer: opening a lesson, reading a segment,
 * viewing a worked example, skipping an activity. Events describe study activity. They never
 * count as evidence of knowledge.
 */
export type LearningEventType =
  | 'lesson-started'
  | 'segment-completed'
  | 'example-viewed'
  | 'hint-used'
  | 'recall-attempted'
  | 'activity-skipped'
  | 'review-completed'
  | 'lesson-completed'
  | 'recommendation-overridden'
  | 'plan-activity-skipped'
  | 'plan-activity-replaced'
  | 'plan-activity-postponed'
  | 'plan-activity-completed'
  | 'visualizer-scenario-completed'
  | 'visualizer-prediction'
  // Engineering projects (data version 5): activity reported by the learner, never evidence.
  | 'project-started'
  | 'project-stage-started'
  | 'project-stage-implemented'
  | 'project-acceptance-reviewed'
  | 'project-test-report-recorded'
  | 'project-review-recorded'
  | 'project-hint-viewed'
  | 'project-reference-viewed'
  | 'project-finished'
  | 'project-session'

export interface LearningEvent {
  id: string
  type: LearningEventType
  at: number
  lessonId?: string
  segmentId?: string
  conceptId?: string
  itemId?: string
  /** For skips and overrides: the reason the learner gave. */
  reason?: string
  /** For a recommendation override: the rule whose suggestion was set aside. */
  rule?: string
  /** For a daily plan action: the key of the planned activity. */
  activity?: string
  /** For visualizer events (data version 3). Predictions are formative: never evidence. */
  visualizerId?: string
  scenarioId?: string
  predictionId?: string
  /** For a prediction: whether it matched what the simulation then did. */
  correct?: boolean
  /** For project events (data version 5). */
  projectId?: string
  stageId?: string
  /** For a planned project session: its length in minutes. */
  minutes?: number
}

export type Theme = 'light' | 'dark' | 'system'

export interface Settings {
  theme: Theme
  /** Optional interview date (ISO). Caps review intervals so everything is seen again in time. */
  interviewDate?: string
  dailyReviewCap: number
  activeTrackId?: string
  /** When progress was last exported, for the "not backed up" reminder. */
  lastExportAt?: number
  /** Topic practice asks choice questions recall-first. */
  recallFirst?: boolean
  /** The daily plan's settings. Absent until the learner sets up a plan. */
  plan?: PlanSettings
  /**
   * The external AI coach (Part 8.0). Optional and device-specific: not listed in the shared
   * sync settings, so it never syncs as a shared setting. Absent in data written before it.
   */
  coach?: CoachSettings
  /**
   * The adopted study plan (Part 8.3), from a proposal the learner reviewed and adopted. A shared
   * setting, added in data version 6. Absent until a plan is adopted.
   */
  studyPlan?: AdoptedStudyPlan
}

/** Preferences for the coach context export (src/domain/coach). None of it is evidence. */
export interface CoachSettings {
  preferredClient?: 'claude' | 'chatgpt' | 'other' | 'manual'
  /** The learner allowed a connector to read the coach context. */
  shareWithConnector?: boolean
  /** When that consent was given (ISO). */
  consentAt?: string
  /** The shared context includes the background text (in `untrusted`). Off unless the learner ticks it. */
  shareBackground?: boolean
  /** The learner's specialization, in their own words or as a specialization id. */
  specialization?: string
  /** The learner's background, in their own words. Shared only when the learner opts in, and always marked untrusted. */
  background?: string
}

export type PlanActivityKind =
  | 'reviews'
  | 'repair'
  | 'delayed-check'
  | 'practice'
  | 'new-concept'
  | 'foundations'
  | 'transfer'
  | 'module-practice'
  | 'rehearsal'
  /** The optional project block (Part 6, P6.12). Study activity, never evidence. */
  | 'project'
  /** An activity of the adopted study plan (Part 8.3). Never in `preferred`; ordered by its own tier. */
  | 'study-plan'

/** What the daily plan works from. None of it describes the learner's level. */
export interface PlanSettings {
  goalId?: string
  /** Minutes available on a study day. */
  minutes: number
  daysPerWeek: number
  targetRole?: 'junior' | 'mid' | 'senior' | 'lead' | 'staff'
  /** Modules to favour, and the scope of a custom interview goal. */
  priorities: string[]
  /** Level 1 foundation material: never as new material, only when a prerequisite needs it, or included. */
  foundations: 'skip' | 'as-needed' | 'include'
  /** Activity kinds to put first when the goal allows them. */
  preferred: PlanActivityKind[]
  balance: 'theory' | 'balanced' | 'practice'
  /** A paused plan shows nothing to do and counts nothing as missed. */
  paused?: boolean
  /** An optional block of project work within the daily minutes (Part 6, P6.12). */
  project?: { projectId: string; minutes: number }
  /**
   * How due reviews and new material share the time (Part 9B, AI-033). Absent means mixed. A
   * 3.9.0 client ignores it (it plans reviews first) and may drop it when it rewrites the settings.
   */
  mode?: 'mixed' | 'review-only' | 'new-focus'
}

export const DEFAULT_PLAN_SETTINGS: PlanSettings = {
  minutes: 30,
  daysPerWeek: 5,
  priorities: [],
  foundations: 'as-needed',
  preferred: [],
  balance: 'balanced',
}

export const DEFAULT_SETTINGS: Settings = { theme: 'system', dailyReviewCap: 30 }

/** A behavioural interview story in STAR form. The learner's own text; never part of the content bank. */
export interface Story {
  id: string
  title: string
  /** Competency themes the story can answer for (ids from domain/stories.ts). */
  themes: string[]
  situation: string
  task: string
  action: string
  result: string
  /** What you learned or would do differently: the usual follow-up. */
  reflection: string
  /** Timed spoken rehearsals, oldest first. Only the duration is kept, never the recording. */
  rehearsals: { at: number; seconds: number }[]
  createdAt: number
  updatedAt: number
}
