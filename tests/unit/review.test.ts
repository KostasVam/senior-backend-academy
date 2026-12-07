import { describe, expect, it } from 'vitest'
import { fingerprint } from '@/content-tools/fingerprint'
import { checkReview, type Finding } from '@/content-tools/validate'
import { ReviewSchema } from '@/domain/content/schema'

const findings = (item: { review?: unknown; [k: string]: unknown }): string[] => {
  const out: Finding[] = []
  checkReview('item-1', item, (f) => out.push(f))
  return out.map((f) => f.message)
}

describe('review records', () => {
  it('accepts records written before checks existed, with their old meaning', () => {
    expect(ReviewSchema.safeParse({ status: 'reviewed', method: 'reasoning', on: '2026-01-01' }).success).toBe(true)
    expect(findings({ id: 'item-1', review: { status: 'reviewed', method: 'reasoning', on: '2026-01-01' } })).toEqual([])
  })

  it('rejects "reviewed" with nothing checked', () => {
    expect(findings({ review: { status: 'reviewed', on: '2026-01-01', checks: [] } })).toEqual([expect.stringMatching(/empty list of checks/)])
  })

  it('rejects code checks on an item without code', () => {
    const messages = findings({ prompt: 'What is a deadlock?', review: { status: 'reviewed', on: '2026-01-01', checks: ['key', 'compiled'] } })
    expect(messages).toEqual([expect.stringMatching(/claims "compiled" but the item has no code/)])
  })

  it('accepts code checks when the item has code', () => {
    expect(findings({ snippet: { language: 'java', code: 'class A {}' }, review: { status: 'reviewed', on: '2026-01-01', checks: ['compiled', 'executed', 'output'] } })).toEqual([])
  })

  it('does not let a second model verify', () => {
    expect(findings({ review: { status: 'verified', on: '2026-01-01', by: 'second-model', checks: ['key', 'claims'] } })).toEqual([expect.stringMatching(/not verification/)])
  })

  it('requires "verified" to rest on sources or execution', () => {
    expect(findings({ review: { status: 'verified', on: '2026-01-01', by: 'human', checks: ['key', 'distractors'] } })).toEqual([expect.stringMatching(/needs a check against sources/)])
  })

  it('detects an edit after the review through the fingerprint', () => {
    const item = { id: 'item-1', prompt: 'Original wording', review: { status: 'reviewed', on: '2026-01-01', checks: ['key'], fingerprint: '' } }
    item.review.fingerprint = fingerprint(item)
    expect(findings(item)).toEqual([])
    expect(findings({ ...item, prompt: 'Edited wording' })).toEqual([expect.stringMatching(/changed after it was reviewed/)])
  })
})

describe('fingerprint', () => {
  it('ignores key order and the review record', () => {
    expect(fingerprint({ a: 1, b: [1, { c: 2, d: 3 }], review: { status: 'draft' } })).toBe(fingerprint({ b: [1, { d: 3, c: 2 }], a: 1 }))
  })

  it('changes when the content changes', () => {
    expect(fingerprint({ a: 'x' })).not.toBe(fingerprint({ a: 'y' }))
    expect(fingerprint({ a: 'x' })).toMatch(/^[0-9a-f]{16}$/)
  })
})
