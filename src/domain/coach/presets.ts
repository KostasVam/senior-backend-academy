/**
 * Coach context presets: which optional sections each preset includes, how far back activity
 * is counted, and how many entries each list may hold in compact and detailed form. The caps
 * keep a context within its size budget whatever the size of the history
 * (docs/COACH_CONTEXT_CONTRACT.md, "Presets and size budgets").
 */
import type { CoachDetail, CoachOptionalField, CoachPreset } from './schema'

export interface PresetSections {
  /** Engineering project progress, self-reported. */
  projects: boolean
  /** Knowledge path and specialization progress. */
  paths: boolean
  /** The before/after-lessons tallies of the learning evaluation. */
  learningEvaluation: boolean
  /** Subtopic mastery rows, besides the module rows. */
  subtopics: boolean
}

export const PRESET_SECTIONS: Record<CoachPreset, PresetSections> = {
  daily: { projects: true, paths: false, learningEvaluation: false, subtopics: false },
  weekly: { projects: true, paths: false, learningEvaluation: true, subtopics: true },
  interview: { projects: false, paths: false, learningEvaluation: false, subtopics: true },
  curriculum: { projects: true, paths: true, learningEvaluation: true, subtopics: true },
}

/** Default activity window, in days, per preset. */
export const PRESET_WINDOW_DAYS: Record<CoachPreset, number> = {
  daily: 3,
  weekly: 7,
  interview: 14,
  curriculum: 28,
}

export interface DetailCaps {
  concepts: number
  subtopics: number
  misconceptions: number
  prerequisiteGaps: number
  dueReviews: number
  nextActions: number
  startingPoints: number
  planOptional: number
  recognised: number
  paths: number
  projects: number
  stagesPerProject: number
}

export const DETAIL_CAPS: Record<CoachDetail, DetailCaps> = {
  compact: {
    concepts: 6,
    subtopics: 4,
    misconceptions: 4,
    prerequisiteGaps: 3,
    dueReviews: 5,
    nextActions: 3,
    startingPoints: 3,
    planOptional: 0,
    recognised: 3,
    paths: 3,
    projects: 3,
    stagesPerProject: 6,
  },
  detailed: {
    concepts: 40,
    subtopics: 30,
    misconceptions: 15,
    prerequisiteGaps: 12,
    dueReviews: 15,
    nextActions: 8,
    startingPoints: 5,
    planOptional: 3,
    recognised: 15,
    paths: 15,
    projects: 10,
    stagesPerProject: 15,
  },
}

/** The most concepts a caller can ask for, whatever the detail. */
export const MAX_CONCEPTS_LIMIT = 200
export const MAX_WINDOW_DAYS = 365

export interface CoachOptions {
  preset: CoachPreset
  detail: CoachDetail
  historyWindowDays: number
  /** Learner-authored fields to include, always marked untrusted. Nothing by default. */
  includeOptional: readonly CoachOptionalField[]
  maxConcepts: number
}

export interface ResolvedOptions extends CoachOptions {
  sections: PresetSections
  caps: DetailCaps
}

export function resolveOptions(options: Partial<CoachOptions> = {}): ResolvedOptions {
  const preset = options.preset ?? 'weekly'
  const detail = options.detail ?? 'compact'
  const caps = DETAIL_CAPS[detail]
  const clamp = (n: number | undefined, fallback: number, max: number) =>
    n === undefined || !Number.isFinite(n) ? fallback : Math.min(max, Math.max(1, Math.floor(n)))
  // Compact keeps its budget: it never lists more concepts than its default.
  const maxConcepts = clamp(
    options.maxConcepts,
    caps.concepts,
    detail === 'compact' ? caps.concepts : MAX_CONCEPTS_LIMIT,
  )
  return {
    preset,
    detail,
    historyWindowDays: clamp(options.historyWindowDays, PRESET_WINDOW_DAYS[preset], MAX_WINDOW_DAYS),
    includeOptional: [...new Set(options.includeOptional ?? [])].sort(),
    maxConcepts,
    sections: PRESET_SECTIONS[preset],
    caps: { ...caps, concepts: maxConcepts },
  }
}
