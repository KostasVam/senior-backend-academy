/**
 * Part 9B (P9B.5): lookups that every per-concept computation used to rebuild by scanning the
 * whole history, once per concept. Each one is a pure function of its input array, computed
 * once per array and remembered against it (a WeakMap, so it goes when the array goes).
 *
 * These are caches of derived data, never a source of truth: nothing reads them except through
 * these functions, nothing writes them except by recomputing from the input, and an input that
 * changed length since (an array appended to in place) is recomputed. Arrays the app passes are
 * never modified in place; the length check is a guard, not a mechanism.
 */
import { INDEPENDENCE_WINDOW_MS } from '@/domain/constants'
import type { Attempt, LearningEvent } from '@/domain/types'

interface Entry<V> {
  length: number
  value: V
}

function memo<K extends readonly unknown[], V>(compute: (input: K) => V): (input: K) => V {
  const cache = new WeakMap<K, Entry<V>>()
  return (input) => {
    const hit = cache.get(input)
    if (hit && hit.length === input.length) return hit.value
    const value = compute(input)
    cache.set(input, { length: input.length, value })
    return value
  }
}

const lessonCache = new WeakMap<readonly object[], Entry<ReadonlyMap<string, readonly object[]>>>()

/** Lessons by the concepts they teach, each list in the lessons' own order, each lesson once. */
export function lessonsByConcept<L extends { objectives: readonly { concept: string }[] }>(lessons: readonly L[]): ReadonlyMap<string, readonly L[]> {
  const hit = lessonCache.get(lessons)
  if (hit && hit.length === lessons.length) return hit.value as ReadonlyMap<string, readonly L[]>
  const value = new Map<string, L[]>()
  for (const l of lessons) {
    for (const concept of new Set(l.objectives.map((o) => o.concept))) {
      const list = value.get(concept)
      if (list) list.push(l)
      else value.set(concept, [l])
    }
  }
  lessonCache.set(lessons, { length: lessons.length, value })
  return value
}

/** Events by lesson id, in their own order, for events that have one. */
export const eventsByLesson = memo((events: readonly LearningEvent[]) => {
  const out = new Map<string, LearningEvent[]>()
  for (const ev of events) {
    if (ev.lessonId === undefined) continue
    const list = out.get(ev.lessonId)
    if (list) list.push(ev)
    else out.set(ev.lessonId, [ev])
  }
  return out as ReadonlyMap<string, readonly LearningEvent[]>
})

/** Recommendation overrides by concept id, in their own order. */
export const overridesByConcept = memo((events: readonly LearningEvent[]) => {
  const out = new Map<string, LearningEvent[]>()
  for (const ev of events) {
    if (ev.type !== 'recommendation-overridden' || ev.conceptId === undefined) continue
    const list = out.get(ev.conceptId)
    if (list) list.push(ev)
    else out.set(ev.conceptId, [ev])
  }
  return out as ReadonlyMap<string, readonly LearningEvent[]>
})

const recentCache = new WeakMap<readonly Attempt[], { length: number; now: number; value: ReadonlySet<string> }>()

/**
 * Items answered (feedback shown) within the independence window before `now`: answering one
 * again now would not be independent. Remembered per (attempts, now).
 */
export function recentlyAnsweredItems(attempts: readonly Attempt[], now: number): ReadonlySet<string> {
  const hit = recentCache.get(attempts)
  if (hit && hit.length === attempts.length && hit.now === now) return hit.value
  const value = new Set(attempts.filter((a) => now - (a.feedbackAt ?? a.answeredAt) < INDEPENDENCE_WINDOW_MS).map((a) => a.itemId))
  recentCache.set(attempts, { length: attempts.length, now, value })
  return value
}
