/** Deterministic presentation order: the same session always shows the same shuffle. */
import { emptyResponse } from './assess'
import type { Question } from './content/schema'
import { createRng } from './rng'
import type { Response } from './types'

/** Order in which options (or right-hand items, or blank options) are displayed. */
export function displayOrder<T extends { id: string }>(items: readonly T[], seed: string, shuffle: boolean): T[] {
  return shuffle ? createRng(seed).shuffle(items) : [...items]
}

export function shouldShuffle(question: Question, sessionShuffles: boolean): boolean {
  return sessionShuffles && question.flags?.shuffle !== false
}

/** The response a question starts with. Ordering questions start in a shuffled order that is not the answer. */
export function initialResponse(question: Question, seed: string): Response {
  if (question.interaction !== 'ordering') return emptyResponse(question)
  const ids = question.items.map((i) => i.id)
  let order = createRng(`${seed}:${question.id}:order`).shuffle(ids)
  if (order.every((id, i) => id === question.order[i])) order = [...order.slice(1), order[0]!]
  return { interaction: 'ordering', order }
}
