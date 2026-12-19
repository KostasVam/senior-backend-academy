/**
 * Topic mastery.
 *
 * For each item i with at least one independent attempt:
 *   Q_i  weighted mean of its last three independent attempt scores (0.6, 0.3, 0.1, newest first)
 *   W_i  difficulty weight (1, 2, 3, 4)
 *   f_i  freshness = 2 ^ (−days since last independent attempt / H_i),
 *        H_i = clamp(2 × review interval, 21, 120) days
 *
 * For a subtopic s:
 *   E_s = Σ W_i f_i                     evidence held
 *   T_s = min(Σ W over ALL items in s, 16)  evidence needed
 *   evidence    κ_s = min(1, E_s / T_s)
 *   proficiency P_s = Σ W_i f_i Q_i / E_s
 *   mastery     M_s = P_s × κ_s
 *
 * Consequences: repeating one easy question can never lift a subtopic beyond
 * that question's share (1/16, about 6%); adding content beyond the target does
 * not lower existing scores; "untested", "thin evidence", "stale" and "weak"
 * are different states.
 *
 * These numbers describe study progress. They do not predict interview results.
 */
import { CURRICULUM, subtopicKey } from '@/content/curriculum'
import type { MetaIndex } from '@/content/repository'
import {
  DAY_MS,
  DIFFICULTY_WEIGHT,
  EVIDENCE_TARGET_WEIGHT,
  FRESHNESS_MAX_HALF_LIFE_DAYS,
  FRESHNESS_MIN_HALF_LIFE_DAYS,
  MASTERY_THRESHOLDS,
  RECENT_ATTEMPT_WEIGHTS,
} from './constants'
import { DIFFICULTIES, type Difficulty, type ModuleId } from './content/schema'
import { attemptScore, classifyAttempts } from './scoring'
import type { ReviewState } from './srs'
import type { Attempt, ItemKind } from './types'

export interface CatalogItem {
  id: string
  kind: Exclude<ItemKind, 'flashcard'>
  module: ModuleId
  subtopic: string
  difficulty: Difficulty
  rev: number
  title: string
}

/** Everything that can earn mastery: questions, design scenarios, incidents and code exercises. */
export function buildCatalog(index: Pick<MetaIndex, 'questions' | 'designs' | 'incidents'> & Partial<Pick<MetaIndex, 'exercises'>>): CatalogItem[] {
  return [
    ...index.questions.map((q): CatalogItem => ({ id: q.id, kind: 'question', module: q.module, subtopic: q.subtopic, difficulty: q.difficulty, rev: q.rev, title: q.title })),
    ...index.designs.map((d): CatalogItem => ({ id: d.id, kind: 'design', module: 'system-design', subtopic: 'full-designs', difficulty: d.difficulty, rev: d.rev, title: d.title })),
    ...index.incidents.map((i): CatalogItem => ({ id: i.id, kind: 'incident', module: i.module, subtopic: i.subtopic, difficulty: i.difficulty, rev: i.rev, title: i.title })),
    ...(index.exercises ?? []).map((e): CatalogItem => ({ id: e.id, kind: 'exercise', module: e.module, subtopic: e.subtopic, difficulty: e.difficulty, rev: e.rev, title: e.title })),
  ]
}

export type MasteryState = 'no-content' | 'untested' | 'thin' | 'weak' | 'developing' | 'strong'

export interface ItemEvidence {
  itemId: string
  /** Q_i */
  quality: number
  freshness: number
  weight: number
  lastIndependentAt: number
  independentAttempts: number
  selfAssessed: boolean
}

export interface SubtopicMastery {
  module: ModuleId
  subtopic: string
  state: MasteryState
  /** P_s, or 0 when untested. */
  proficiency: number
  /** κ_s */
  evidence: number
  /** M_s */
  mastery: number
  /** True when time, not wrong answers, has removed a substantial share of the evidence. */
  stale: boolean
  itemsTotal: number
  itemsAttempted: number
  /**
   * Highest difficulty at which some item has quality of at least 0.75. Named apart from the
   * concept state Demonstrated, which means something else (Part 9A, AI-026).
   */
  highestDifficultyWell?: Difficulty
  /** Share of the evidence that comes from self-assessed answers. */
  selfAssessedShare: number
}

export interface ModuleMastery {
  module: ModuleId
  state: MasteryState
  /** Mean of subtopic mastery over subtopics that have content. */
  mastery: number
  /** Evidence-weighted proficiency over tested subtopics only. */
  proficiency: number
  evidence: number
  subtopicsWithContent: number
  subtopicsTested: number
  itemsTotal: number
  itemsAttempted: number
  stale: boolean
  selfAssessedShare: number
}

export interface MasteryReport {
  items: Map<string, ItemEvidence>
  subtopics: Map<string, SubtopicMastery>
  modules: Map<ModuleId, ModuleMastery>
  overall: { mastery: number; itemsTotal: number; itemsAttempted: number; subtopicsWithContent: number; subtopicsTested: number }
}

function classify(proficiency: number, evidence: number, attempted: number): MasteryState {
  if (!attempted) return 'untested'
  if (evidence < MASTERY_THRESHOLDS.thinEvidence) return 'thin'
  if (proficiency < MASTERY_THRESHOLDS.weakBelow) return 'weak'
  if (proficiency >= MASTERY_THRESHOLDS.strongFrom && evidence >= MASTERY_THRESHOLDS.strongMinEvidence) return 'strong'
  return 'developing'
}

function halfLifeDays(review: ReviewState | undefined): number {
  const interval = review?.intervalDays ?? 0
  return Math.min(FRESHNESS_MAX_HALF_LIFE_DAYS, Math.max(FRESHNESS_MIN_HALF_LIFE_DAYS, 2 * interval))
}

export function computeItemEvidence(
  catalog: readonly CatalogItem[],
  attempts: readonly Attempt[],
  reviews: ReadonlyMap<string, ReviewState>,
  now: number,
): Map<string, ItemEvidence> {
  const byId = new Map(catalog.map((item) => [item.id, item]))
  const scores = new Map<string, { score: number; at: number; self: boolean }[]>()
  for (const { attempt, independent } of classifyAttempts(attempts)) {
    if (!independent || attempt.itemKind === 'flashcard' || attempt.answeredAt > now) continue
    const item = byId.get(attempt.itemId)
    // Attempts against an older answer key stay in history but no longer count.
    if (!item || attempt.itemRev !== item.rev) continue
    const list = scores.get(attempt.itemId) ?? []
    list.push({ score: attemptScore(attempt), at: attempt.answeredAt, self: attempt.grading.kind === 'self' })
    scores.set(attempt.itemId, list)
  }
  const evidence = new Map<string, ItemEvidence>()
  for (const [itemId, list] of scores) {
    const item = byId.get(itemId)!
    const recent = list.slice(-RECENT_ATTEMPT_WEIGHTS.length).reverse()
    let weightSum = 0
    let quality = 0
    recent.forEach((entry, i) => {
      const w = RECENT_ATTEMPT_WEIGHTS[i]!
      weightSum += w
      quality += w * entry.score
    })
    const last = recent[0]!
    const ageDays = Math.max(0, (now - last.at) / DAY_MS)
    evidence.set(itemId, {
      itemId,
      quality: quality / weightSum,
      freshness: 2 ** (-ageDays / halfLifeDays(reviews.get(itemId))),
      weight: DIFFICULTY_WEIGHT[item.difficulty],
      lastIndependentAt: last.at,
      independentAttempts: list.length,
      selfAssessed: last.self,
    })
  }
  return evidence
}

export function computeMastery(
  catalog: readonly CatalogItem[],
  attempts: readonly Attempt[],
  reviews: ReadonlyMap<string, ReviewState>,
  now: number,
): MasteryReport {
  const items = computeItemEvidence(catalog, attempts, reviews, now)
  const bySubtopic = new Map<string, CatalogItem[]>()
  for (const item of catalog) {
    const key = subtopicKey(item.module, item.subtopic)
    const list = bySubtopic.get(key)
    if (list) list.push(item)
    else bySubtopic.set(key, [item])
  }

  const subtopics = new Map<string, SubtopicMastery>()
  const modules = new Map<ModuleId, ModuleMastery>()

  for (const moduleDef of CURRICULUM) {
    const rows: SubtopicMastery[] = []
    for (const sub of moduleDef.subtopics) {
      const key = subtopicKey(moduleDef.id, sub.id)
      const members = bySubtopic.get(key) ?? []
      const totalWeight = members.reduce((sum, m) => sum + DIFFICULTY_WEIGHT[m.difficulty], 0)
      const target = Math.min(totalWeight, EVIDENCE_TARGET_WEIGHT)
      let held = 0
      let heldUndecayed = 0
      let weighted = 0
      let selfHeld = 0
      let attempted = 0
      let highestDifficultyWell: Difficulty | undefined
      for (const member of members) {
        const e = items.get(member.id)
        if (!e) continue
        attempted++
        held += e.weight * e.freshness
        heldUndecayed += e.weight
        weighted += e.weight * e.freshness * e.quality
        if (e.selfAssessed) selfHeld += e.weight * e.freshness
        if (e.quality >= 0.75 && (!highestDifficultyWell || DIFFICULTIES.indexOf(member.difficulty) > DIFFICULTIES.indexOf(highestDifficultyWell))) {
          highestDifficultyWell = member.difficulty
        }
      }
      const evidence = target ? Math.min(1, held / target) : 0
      const undecayed = target ? Math.min(1, heldUndecayed / target) : 0
      const proficiency = held ? weighted / held : 0
      const row: SubtopicMastery = {
        module: moduleDef.id,
        subtopic: sub.id,
        state: members.length ? classify(proficiency, evidence, attempted) : 'no-content',
        proficiency,
        evidence,
        mastery: proficiency * evidence,
        stale: attempted > 0 && undecayed - evidence >= MASTERY_THRESHOLDS.staleGap,
        itemsTotal: members.length,
        itemsAttempted: attempted,
        selfAssessedShare: held ? selfHeld / held : 0,
        ...(highestDifficultyWell ? { highestDifficultyWell } : {}),
      }
      subtopics.set(key, row)
      rows.push(row)
    }

    const withContent = rows.filter((r) => r.state !== 'no-content')
    const tested = withContent.filter((r) => r.itemsAttempted > 0)
    const evidenceSum = tested.reduce((sum, r) => sum + r.evidence, 0)
    const proficiency = evidenceSum ? tested.reduce((sum, r) => sum + r.proficiency * r.evidence, 0) / evidenceSum : 0
    const evidence = withContent.length ? withContent.reduce((sum, r) => sum + r.evidence, 0) / withContent.length : 0
    const itemsAttempted = rows.reduce((sum, r) => sum + r.itemsAttempted, 0)
    modules.set(moduleDef.id, {
      module: moduleDef.id,
      state: withContent.length ? classify(proficiency, evidence, itemsAttempted) : 'no-content',
      mastery: withContent.length ? withContent.reduce((sum, r) => sum + r.mastery, 0) / withContent.length : 0,
      proficiency,
      evidence,
      subtopicsWithContent: withContent.length,
      subtopicsTested: tested.length,
      itemsTotal: rows.reduce((sum, r) => sum + r.itemsTotal, 0),
      itemsAttempted,
      stale: tested.length > 0 && tested.every((r) => r.stale),
      selfAssessedShare: evidenceSum ? tested.reduce((sum, r) => sum + r.selfAssessedShare * r.evidence, 0) / evidenceSum : 0,
    })
  }

  const all = [...subtopics.values()].filter((r) => r.state !== 'no-content')
  return {
    items,
    subtopics,
    modules,
    overall: {
      mastery: all.length ? all.reduce((sum, r) => sum + r.mastery, 0) / all.length : 0,
      itemsTotal: catalog.length,
      itemsAttempted: items.size,
      subtopicsWithContent: all.length,
      subtopicsTested: all.filter((r) => r.itemsAttempted > 0).length,
    },
  }
}

export const MASTERY_STATE_LABEL: Record<MasteryState, string> = {
  'no-content': 'No content yet',
  untested: 'Untested',
  thin: 'Thin evidence',
  weak: 'Weak',
  developing: 'Developing',
  strong: 'Strong',
}
