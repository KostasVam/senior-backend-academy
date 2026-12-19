/**
 * Part 9A (P9A.15): the cost of deriving progress, evidence included, from large synthetic
 * histories (10k, 50k and 100k attempts on real questions). Bounds are generous, because CI
 * machines vary; the measured numbers are printed for docs/PART9A_REPORT.md.
 */
import { describe, expect, it } from 'vitest'
import { classifyEvidence, evidenceOptions } from '@/domain/evidence/classify'
import { derive } from '@/domain/replay'
import type { Attempt, Confidence } from '@/domain/types'
import { makeAttempt, testContent } from '../helpers'

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!
function time(fn: () => unknown, runs = 3): number {
  const out: number[] = []
  for (let i = 0; i < runs; i++) {
    const t = performance.now()
    fn()
    out.push(performance.now() - t)
  }
  return median(out)
}

const CONFIDENCES: Confidence[] = ['knew', 'knew', 'uncertain', 'guessed']
const START = Date.UTC(2025, 0, 1, 9)
const SPAN = 700 * 86_400_000

function history(questions: { id: string; rev: number; module: string; subtopic: string; difficulty: string }[], n: number): Attempt[] {
  const out: Attempt[] = []
  for (let i = 0; i < n; i++) {
    const q = questions[(i * 7919) % questions.length]!
    const at = START + Math.floor((i / n) * SPAN)
    const correct = (i * 31) % 10 < 7
    out.push(
      makeAttempt({
        id: `perf-${i}`,
        itemId: q.id,
        itemRev: q.rev,
        module: q.module as Attempt['module'],
        subtopic: q.subtopic,
        difficulty: q.difficulty as Attempt['difficulty'],
        answeredAt: at,
        startedAt: at - 60_000,
        feedbackAt: at,
        confidence: CONFIDENCES[i % CONFIDENCES.length]!,
        hintsUsed: i % 13 === 0 ? 1 : 0,
        grading: { kind: 'auto', raw: correct ? 1 : 0, correct },
      }),
    )
  }
  return out
}

describe('evidence derivation performance', () => {
  it('derives 10k, 50k and 100k attempts within generous bounds', async () => {
    const content = await testContent()
    const questions = content.questions.filter((q) => q.interaction !== 'open')
    const options = evidenceOptions(content)
    const rows: string[] = []
    for (const n of [10_000, 50_000, 100_000]) {
      const attempts = history(questions, n)
      const now = START + SPAN + 86_400_000
      const classify = time(() => classifyEvidence(attempts, options))
      const full = time(() => derive(content, attempts, undefined, now), n >= 100_000 ? 1 : 3)
      rows.push(`${n} attempts: classifyEvidence ${classify.toFixed(0)} ms, derive ${full.toFixed(0)} ms`)
      expect(classify).toBeLessThan(n / 10)
      expect(full).toBeLessThan(n)
    }
    console.log(rows.join('\n'))
  }, 600_000)
})
