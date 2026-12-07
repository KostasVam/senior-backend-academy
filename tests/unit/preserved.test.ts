import { describe, expect, it } from 'vitest'
import { DAY_MS } from '@/domain/constants'
import { derive } from '@/domain/replay'
import { studyDayStart } from '@/domain/srs'
import type { Attempt } from '@/domain/types'
import before from '../fixtures/derived/v1-before-part4.json'
import golden from '../fixtures/exports/v1.json'
import { testContent } from '../helpers'

/**
 * Progress made before Part 4 must mean the same after it. The expected values were derived
 * from the version 1 export by the last commit before Part 4 (61c7bc2). New content adds untested
 * items, so untested weakness candidates are not compared; everything else must match exactly.
 */
describe('progress from before Part 4', () => {
  it('derives the same statistics, mastery, reviews and weaknesses', async () => {
    const content = await testContent()
    const attempts = (golden as unknown as { data: { attempts: Attempt[] } }).data.attempts
    const d = derive(content, attempts, undefined, Date.parse(golden.exportedAt) + 86_400_000)
    const round = (x: number) => Math.round(x * 1e6) / 1e6

    expect(d.summary.total).toEqual(before.total)
    expect(d.summary.firstAttempt).toEqual(before.first)
    expect(d.summary.repeatAttempt).toEqual(before.repeat)
    expect(d.summary.misconceptions).toBe(before.misconceptions)
    expect(d.summary.calibration).toEqual(before.calibration)
    for (const [module, stats] of Object.entries(before.byModule))
      expect(d.summary.byModule[module as keyof typeof d.summary.byModule]).toEqual(stats)
    for (const [key, s] of Object.entries(before.subtopics)) {
      const now = d.mastery.subtopics.get(key)!
      expect({ m: round(now.mastery), p: round(now.proficiency), e: round(now.evidence), state: now.state }).toEqual({
        m: s.m,
        p: s.p,
        e: s.e,
        state: s.state,
      })
    }
    // Due times follow the local study-day boundary, so compare them in study days, not instants.
    const last = new Map<string, number>()
    for (const a of attempts) last.set(a.itemId, Math.max(last.get(a.itemId) ?? 0, a.answeredAt))
    const reviews = [...d.reviews].map(([k, r]) => [
      k,
      { dueDays: Math.round((r.dueAt - studyDayStart(last.get(k)!)) / DAY_MS), interval: r.intervalDays },
    ])
    expect(Object.fromEntries(reviews)).toEqual(before.reviews)
    expect(d.weaknesses.filter((w) => w.reason !== 'untested').map((w) => `${w.itemId}:${w.reason}`)).toEqual(
      before.weaknesses,
    )
  })

  it('invents no concept evidence: only the attempts on mapped items appear', async () => {
    const content = await testContent()
    const attempts = (golden as unknown as { data: { attempts: Attempt[] } }).data.attempts
    const d = derive(content, attempts, undefined, Date.parse(golden.exportedAt) + 86_400_000)
    const real = new Set(attempts.map((a) => `${a.itemId}@${a.answeredAt}`))
    const entries = [...d.conceptEvidence.values()].flatMap((e) => e.timeline)
    expect(entries.length).toBeGreaterThan(0)
    for (const t of entries) expect(real.has(`${t.itemId}@${t.at}`)).toBe(true)
  })
})
