/**
 * Every tunable number used by scoring, mastery and scheduling lives here.
 * The "How scores work" page renders these values, so the documentation
 * cannot drift from the implementation.
 */
import type { Difficulty } from './content/schema'

export const HOUR_MS = 3_600_000
export const DAY_MS = 86_400_000

/** Weight of an item in mastery, by difficulty. */
export const DIFFICULTY_WEIGHT: Record<Difficulty, number> = {
  foundational: 1,
  intermediate: 2,
  advanced: 3,
  expert: 4,
}

/** Multiplier applied to a correct answer, by the confidence stated at submit time. */
export const CONFIDENCE_FACTOR = {
  knew: 1,
  uncertain: 0.75,
  guessed: 0.25,
  'did-not-know': 0,
} as const

/** Each hint multiplies the score by this, down to HINT_FLOOR. */
export const HINT_FACTOR = 0.75
export const HINT_FLOOR = 0.5

/** Self-assessed answers can earn at most this share of full credit. */
export const SELF_ASSESSMENT_CAP = 0.85

/** Lab score: share from deterministic checks; the rest is the capped self-assessment. */
export const LAB_AUTO_SHARE = 0.4

/** An attempt this soon after seeing feedback on the same item is not independent evidence. */
export const INDEPENDENCE_WINDOW_MS = 18 * HOUR_MS

/** A correct answer this long after an earlier one on the same concept is delayed (retention) evidence. */
export const RETENTION_GAP_MS = 7 * DAY_MS
/** A demonstrated concept needs review once its last correct answer is this old. */
export const REVIEW_AFTER_MS = 21 * DAY_MS
/** A retained concept needs review once its last correct answer is this old. */
export const REVIEW_AFTER_RETAINED_MS = 56 * DAY_MS

/** Weights of the most recent independent attempts on an item, newest first. */
export const RECENT_ATTEMPT_WEIGHTS = [0.6, 0.3, 0.1] as const

/** A subtopic counts as fully evidenced once this much item weight has been tested. */
export const EVIDENCE_TARGET_WEIGHT = 16

/** Freshness half-life bounds, in days. The half-life is twice the item's review interval. */
export const FRESHNESS_MIN_HALF_LIFE_DAYS = 21
export const FRESHNESS_MAX_HALF_LIFE_DAYS = 120

export const MASTERY_THRESHOLDS = {
  /** Below this evidence level the number is shown as "thin evidence". */
  thinEvidence: 0.25,
  /** Evidence lost to time that marks a subtopic as stale. */
  staleGap: 0.3,
  weakBelow: 0.5,
  strongFrom: 0.75,
  strongMinEvidence: 0.6,
} as const

export const SRS = {
  initialEase: 2.5,
  minEase: 1.3,
  maxEase: 2.8,
  firstIntervalDays: 1,
  secondIntervalDays: 3,
  maxIntervalDays: 60,
  /** Interval after a correct answer that was a guess. */
  guessIntervalDays: 2,
  lapseIntervalDays: 1,
  hardMultiplier: 1.2,
  /** Ease change by grade 0..5. */
  easeDelta: [-0.3, -0.2, -0.15, -0.14, 0, 0.1] as const,
  /** Intervals of at least this many days get a deterministic fuzz of plus or minus 10%. */
  fuzzFromDays: 4,
  fuzzRatio: 0.1,
  /** The study day rolls over at this local hour, so late-night reviews count for the same day. */
  dayRolloverHour: 4,
  dailyReviewCap: 30,
} as const

/** Self-assessed rubric fraction to review grade. */
export const SELF_GRADE_BANDS = { strong: 0.85, fair: 0.6, weak: 0.3 } as const

/** Priorities used by the weakness trainer. Higher is selected first. */
export const WEAKNESS_PRIORITY = {
  misconception: 100,
  failed: 80,
  dueBase: 60,
  dueOverdueBonus: 20,
  guessed: 50,
  uncertain: 40,
  untestedInTestedSubtopicBase: 30,
  untestedInTestedSubtopicBonus: 30,
  untestedSubtopic: 35,
} as const

/** Share of a weakness session reserved for each reason; unused share spills over by priority. */
export const WEAKNESS_QUOTA = { failed: 0.4, due: 0.25, lowConfidence: 0.15, untested: 0.2 } as const
export const WEAKNESS_MAX_PER_SUBTOPIC = 3
export const WEAKNESS_MAX_MODULE_SHARE = 0.4

export const DIAGNOSTIC = {
  sizes: [20, 40, 60] as const,
  maxSecondsPerItem: 180,
  /** Target difficulty mix: foundational, intermediate, advanced, expert. */
  difficultyMix: [0.2, 0.4, 0.3, 0.1] as const,
  /** Items attempted this recently are avoided when the pool allows. */
  avoidRecentDays: 14,
  /**
   * Part 9A: fewest answered questions in a group before the report says no gap was seen. Below
   * it, all-correct answers are reported as "too few questions to tell". Three is a judgement:
   * one or two lucky answers are common, three in a row much less so.
   */
  minAnswersForConclusion: 3,
  /** Questions in a focused follow-up check on one module. */
  followUpSize: 6,
} as const

export const EXAM = {
  difficultyMix: [0.1, 0.35, 0.4, 0.15] as const,
  timeFactor: 1.1,
} as const

export const MOCK = {
  durations: [30, 45, 60] as const,
  blocksByDuration: { 30: 4, 45: 6, 60: 8 } as Record<number, number>,
  secondsPerFollowUp: 120,
  maxFollowUps: 3,
  avoidRecentDays: 30,
  /** Blend of the main answer and its follow-ups in the self-assessed score. */
  mainShare: 0.6,
} as const

export const INCIDENT_SCORE = {
  investigation: 30,
  keyStepShare: 20,
  freeLowValueSteps: 2,
  lowValuePenalty: 2,
  overBudgetPenalty: 5,
  evidenceBeforeCommitBonus: 10,
  rootCause: 30,
  contributingCause: 12,
  mitigation: 20,
  fix: 20,
  fixWithoutRootCap: 10,
} as const
