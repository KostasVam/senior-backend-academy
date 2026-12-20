/**
 * Part 9B (AI-049): the review clock runs from the latest correct answer, whatever the question.
 * `reviewClock` says when only familiar questions keep it going. Transparency only: the state is
 * the same with or without it.
 */
import { describe, expect, it } from 'vitest'
import { computeConceptEvidence } from '@/domain/concepts/evidence'
import { conceptState, reviewClock } from '@/domain/concepts/states'
import type { Attempt } from '@/domain/types'
import { DAY, HOUR, makeAttempt, T0, testContent } from '../helpers'

const START = T0 + 10 * DAY
const at = (itemId: string, when: number) => makeAttempt({ itemId, answeredAt: when, startedAt: when - 60_000 })

describe('review clock transparency (AI-049)', async () => {
  const content = await testContent()
  const hashmap = content.knowledgeById.get('java-hashmap')!
  const demonstrated = [at('collections-map-001', START), at('collections-choice-004', START + HOUR / 2), at('collections-map-002', START + HOUR)]
  const clock = (attempts: Attempt[], now: number) => reviewClock(hashmap, computeConceptEvidence([hashmap], attempts, now, {}).get(hashmap.id), now)

  it('says nothing before the concept is demonstrated', () => {
    expect(clock([], START)).toEqual({ lastCorrectFamiliar: false, correctSince: 0, familiarOnly: false })
    expect(clock([at('collections-map-001', START)], START + HOUR).familiarOnly).toBe(false)
  })

  it('names a clock kept going only by questions answered before', () => {
    const attempts = [...demonstrated, at('collections-map-001', START + 8 * DAY), at('collections-map-002', START + 20 * DAY)]
    const now = START + 20 * DAY + HOUR
    expect(clock(attempts, now)).toEqual({ lastCorrectAt: START + 20 * DAY, lastCorrectFamiliar: true, correctSince: 2, familiarOnly: true })
    // The state itself is not changed by it.
    const e = computeConceptEvidence([hashmap], attempts, now, {}).get(hashmap.id)
    expect(conceptState(hashmap, e, { events: [], lessons: content.lessons, now }).state).toBe('demonstrated')
  })

  it('is not familiar-only once a question not seen before is answered correctly', () => {
    const fresh = hashmap.assessments.find((m) => m.kind === 'question' && !['collections-map-001', 'collections-map-002', 'collections-choice-004'].includes(m.id))
    if (!fresh) return
    const attempts = [...demonstrated, at('collections-map-001', START + 8 * DAY), at(fresh.id, START + 9 * DAY)]
    const c = clock(attempts, START + 9 * DAY + HOUR)
    expect(c.familiarOnly).toBe(false)
    expect(c.lastCorrectFamiliar).toBe(false)
  })
})
