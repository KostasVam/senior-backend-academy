import { DAY_MS } from '@/domain/constants'
import { DIFFICULTIES, type Difficulty } from '@/domain/content/schema'
import type { QuestionMeta } from '@/content/meta'
import type { ItemHistory } from '@/domain/analytics/selectors'
import type { Rng } from '@/domain/rng'

/** Largest-remainder apportionment of `total` seats by weight, with a floor and a per-key cap. */
export function apportion<K extends string>(
  total: number,
  entries: readonly { key: K; weight: number; cap: number }[],
  floor = 0,
): Map<K, number> {
  const result = new Map<K, number>(entries.map((e) => [e.key, Math.min(floor, e.cap)]))
  let remaining = total - [...result.values()].reduce((a, b) => a + b, 0)
  if (remaining < 0) {
    // More floors than seats: give one seat at a time to the heaviest entries.
    for (const e of entries) result.set(e.key, 0)
    remaining = total
    for (const e of [...entries].sort((a, b) => b.weight - a.weight)) {
      if (remaining <= 0) break
      if (e.cap > 0) {
        result.set(e.key, 1)
        remaining--
      }
    }
    return result
  }
  while (remaining > 0) {
    const open = entries.filter((e) => (result.get(e.key) ?? 0) < e.cap)
    if (!open.length) break
    const weightSum = open.reduce((sum, e) => sum + e.weight, 0) || 1
    const quotas = open.map((e) => ({ e, exact: (remaining * e.weight) / weightSum }))
    let given = 0
    for (const q of quotas) {
      const room = q.e.cap - (result.get(q.e.key) ?? 0)
      const add = Math.min(room, Math.floor(q.exact))
      if (add > 0) {
        result.set(q.e.key, (result.get(q.e.key) ?? 0) + add)
        given += add
      }
    }
    remaining -= given
    if (remaining <= 0) break
    const byRemainder = quotas
      .filter((q) => (result.get(q.e.key) ?? 0) < q.e.cap)
      .sort((a, b) => b.exact - Math.floor(b.exact) - (a.exact - Math.floor(a.exact)) || b.e.weight - a.e.weight)
    if (!byRemainder.length) break
    let handed = 0
    for (const q of byRemainder) {
      if (remaining <= 0) break
      result.set(q.e.key, (result.get(q.e.key) ?? 0) + 1)
      remaining--
      handed++
    }
    if (!handed && !given) break
  }
  return result
}

/**
 * Picks `count` questions from a pool: spread over subtopics, steered toward a
 * difficulty mix, preferring items never attempted and avoiding recent ones.
 */
export function pickSpread<Q extends QuestionMeta>(
  pool: readonly Q[],
  count: number,
  options: {
    rng: Rng
    history: ReadonlyMap<string, ItemHistory>
    now: number
    difficultyMix: readonly number[]
    avoidRecentDays: number
    exclude?: ReadonlySet<string>
  },
): Q[] {
  const { rng, history, now, difficultyMix, avoidRecentDays, exclude } = options
  const candidates = rng.shuffle(pool.filter((q) => !exclude?.has(q.id)))
  const fallback = rng.shuffle(pool.filter((q) => exclude?.has(q.id)))
  const picked: Q[] = []
  const pickedByDifficulty: Record<Difficulty, number> = { foundational: 0, intermediate: 0, advanced: 0, expert: 0 }
  const subtopics = rng.shuffle([...new Set(pool.map((q) => q.subtopic))])
  const remaining = new Set(candidates.map((q) => q.id))
  let turn = 0

  const score = (q: Q): number => {
    const h = history.get(q.id)
    const recent = h && now - h.last.answeredAt < avoidRecentDays * DAY_MS
    const target = (difficultyMix[DIFFICULTIES.indexOf(q.difficulty)] ?? 0) * count
    return (h ? 0 : 3) + (recent ? 0 : 1) + (target - pickedByDifficulty[q.difficulty])
  }

  while (picked.length < count && remaining.size) {
    const subtopic = subtopics[turn % subtopics.length]
    turn++
    let options = candidates.filter((q) => remaining.has(q.id) && q.subtopic === subtopic)
    if (!options.length) {
      if (turn > subtopics.length * (count + 1)) options = candidates.filter((q) => remaining.has(q.id))
      else if (subtopics.every((s) => !candidates.some((q) => remaining.has(q.id) && q.subtopic === s))) break
      else continue
    }
    let best = options[0]!
    let bestScore = score(best)
    for (const q of options) {
      const s = score(q)
      if (s > bestScore) {
        best = q
        bestScore = s
      }
    }
    picked.push(best)
    pickedByDifficulty[best.difficulty]++
    remaining.delete(best.id)
  }
  for (const q of fallback) {
    if (picked.length >= count) break
    picked.push(q)
  }
  return picked
}
