/**
 * Weakness trainer: builds a session from existing questions, ranked by how
 * much the learner's history says each one is worth revisiting.
 *
 * Each candidate gets the highest priority among the reasons that apply to it
 * (see WEAKNESS_PRIORITY). A session then reserves a share for each reason
 * group so that one group cannot crowd out the others; unused share goes to
 * the highest remaining priorities.
 */
import { classifyOne, isConfidentMistake } from '@/domain/evidence/classify'
import { moduleDef, subtopicKey } from '@/content/curriculum'
import type { ItemHistory } from '@/domain/analytics/selectors'
import {
  INDEPENDENCE_WINDOW_MS,
  WEAKNESS_MAX_MODULE_SHARE,
  WEAKNESS_MAX_PER_SUBTOPIC,
  WEAKNESS_PRIORITY,
  WEAKNESS_QUOTA,
} from '@/domain/constants'
import type { QuestionMeta } from '@/content/meta'
import type { MasteryReport } from '@/domain/mastery'
import type { Rng } from '@/domain/rng'
import { effectiveConfidence, isCorrect } from '@/domain/scoring'
import { isDue, overdueRatio, type ReviewState } from '@/domain/srs'

export type WeaknessReason = 'misconception' | 'failed' | 'due' | 'guessed' | 'uncertain' | 'untested'

export const WEAKNESS_REASON_LABEL: Record<WeaknessReason, string> = {
  misconception: 'You were confident and wrong',
  failed: 'Answered incorrectly last time',
  due: 'Due for review',
  guessed: 'Correct, but a guess',
  uncertain: 'Correct, but uncertain',
  untested: 'Not attempted yet',
}

export interface WeaknessCandidate {
  itemId: string
  reason: WeaknessReason
  priority: number
}

type Group = keyof typeof WEAKNESS_QUOTA

const GROUP_OF: Record<WeaknessReason, Group> = {
  misconception: 'failed',
  failed: 'failed',
  due: 'due',
  guessed: 'lowConfidence',
  uncertain: 'lowConfidence',
  untested: 'untested',
}

export function rankWeaknesses(
  questions: readonly QuestionMeta[],
  history: ReadonlyMap<string, ItemHistory>,
  reviews: ReadonlyMap<string, ReviewState>,
  mastery: MasteryReport,
  now: number,
): WeaknessCandidate[] {
  const out: WeaknessCandidate[] = []
  for (const q of questions) {
    const h = history.get(q.id)
    const weight = moduleDef(q.module).weight
    if (!h) {
      const sub = mastery.subtopics.get(subtopicKey(q.module, q.subtopic))
      const priority =
        sub && sub.itemsAttempted > 0
          ? WEAKNESS_PRIORITY.untestedInTestedSubtopicBase + WEAKNESS_PRIORITY.untestedInTestedSubtopicBonus * (1 - sub.mastery) * Math.min(1, weight / 1.5)
          : WEAKNESS_PRIORITY.untestedSubtopic * Math.min(1, weight / 1.5)
      out.push({ itemId: q.id, reason: 'untested', priority })
      continue
    }
    // Seeing the same question again within hours trains short-term memory only.
    if (now - h.last.feedbackAt < INDEPENDENCE_WINDOW_MS) continue
    const last = h.last
    const options: WeaknessCandidate[] = []
    const correct = isCorrect(last)
    if (!correct && isConfidentMistake(classifyOne(last))) {
      options.push({ itemId: q.id, reason: 'misconception', priority: WEAKNESS_PRIORITY.misconception })
    } else if (!correct) {
      options.push({ itemId: q.id, reason: 'failed', priority: WEAKNESS_PRIORITY.failed })
    } else if (last.grading.kind === 'auto' && effectiveConfidence(last) === 'guessed') {
      options.push({ itemId: q.id, reason: 'guessed', priority: WEAKNESS_PRIORITY.guessed })
    } else if (last.confidence === 'uncertain') {
      options.push({ itemId: q.id, reason: 'uncertain', priority: WEAKNESS_PRIORITY.uncertain })
    }
    const review = reviews.get(q.id)
    if (review && isDue(review, now)) {
      options.push({
        itemId: q.id,
        reason: 'due',
        priority: WEAKNESS_PRIORITY.dueBase + WEAKNESS_PRIORITY.dueOverdueBonus * overdueRatio(review, now),
      })
    }
    const best = options.sort((a, b) => b.priority - a.priority)[0]
    if (best) out.push(best)
  }
  return out.sort((a, b) => b.priority - a.priority || a.itemId.localeCompare(b.itemId))
}

export function buildWeaknessSession(
  questions: readonly QuestionMeta[],
  ranked: readonly WeaknessCandidate[],
  count: number,
  rng: Rng,
): WeaknessCandidate[] {
  const byId = new Map(questions.map((q) => [q.id, q]))
  // Shuffle within equal priority so sessions vary, then keep priority order.
  const pool = rng.shuffle(ranked).sort((a, b) => b.priority - a.priority)
  const perSubtopic = new Map<string, number>()
  const perModule = new Map<string, number>()
  const moduleCap = count >= 10 ? Math.max(3, Math.floor(count * WEAKNESS_MAX_MODULE_SHARE)) : count
  const picked: WeaknessCandidate[] = []
  const taken = new Set<string>()

  const tryTake = (c: WeaknessCandidate): boolean => {
    const q = byId.get(c.itemId)
    if (!q || taken.has(c.itemId)) return false
    const sKey = subtopicKey(q.module, q.subtopic)
    if ((perSubtopic.get(sKey) ?? 0) >= WEAKNESS_MAX_PER_SUBTOPIC) return false
    if ((perModule.get(q.module) ?? 0) >= moduleCap) return false
    perSubtopic.set(sKey, (perSubtopic.get(sKey) ?? 0) + 1)
    perModule.set(q.module, (perModule.get(q.module) ?? 0) + 1)
    taken.add(c.itemId)
    picked.push(c)
    return true
  }

  for (const group of Object.keys(WEAKNESS_QUOTA) as Group[]) {
    let quota = Math.round(count * WEAKNESS_QUOTA[group])
    for (const c of pool) {
      if (quota <= 0 || picked.length >= count) break
      if (GROUP_OF[c.reason] === group && tryTake(c)) quota--
    }
  }
  for (const c of pool) {
    if (picked.length >= count) break
    tryTake(c)
  }

  // Order by priority, then avoid two consecutive items from the same subtopic where possible.
  const ordered = picked.sort((a, b) => b.priority - a.priority)
  for (let i = 1; i < ordered.length; i++) {
    const prev = byId.get(ordered[i - 1]!.itemId)!
    const cur = byId.get(ordered[i]!.itemId)!
    if (prev.module === cur.module && prev.subtopic === cur.subtopic) {
      const swap = ordered.findIndex((c, j) => {
        if (j <= i) return false
        const q = byId.get(c.itemId)!
        return q.module !== prev.module || q.subtopic !== prev.subtopic
      })
      if (swap > 0) {
        const tmp = ordered[i]!
        ordered[i] = ordered[swap]!
        ordered[swap] = tmp
      }
    }
  }
  return ordered
}
