/**
 * Part 9B.1: sealing history into parts and reconstructing it (src/domain/sync/history.ts). The
 * complete records are compared record by record, never only counts or derived percentages.
 */
import { describe, expect, it } from 'vitest'
import {
  partition,
  PART_MAX_RECORDS,
  reconstruct,
  SETTLE_MS,
  verifyPart,
  type PartBody,
  type PartRef,
} from '@/domain/sync/history'
import { canonical } from '@/domain/sync/canonical'
import { jsonbTextBytes } from '@/domain/sync/size'

const DAY = 86_400_000
const T0 = Date.UTC(2026, 0, 1)

type Rec = Record<string, unknown>
const attempt = (i: number, at = T0 + i * 60_000): Rec => ({
  id: `a-${String(i).padStart(6, '0')}`,
  answeredAt: at,
  response: { interaction: 'open', text: `answer ${i} ${'x'.repeat(i % 50)}` },
  grading: { kind: 'auto', raw: 1, correct: true },
})
const event = (i: number, at: number): Rec => ({ id: `e-${i}`, type: 'lesson-started', at })
const session = (i: number, at: number, status = 'submitted'): Rec => ({ id: `s-${i}`, status, updatedAt: at, answers: { q: { hintsUsed: 0 } } })

function history(n: number, end = T0 + n * 60_000) {
  return {
    attempts: Array.from({ length: n }, (_, i) => attempt(i)),
    events: Array.from({ length: Math.floor(n / 10) }, (_, i) => event(i, T0 + i * 600_000)),
    sessions: [...Array.from({ length: Math.floor(n / 20) }, (_, i) => session(i, T0 + i * 1_200_000)), session(99_999, end, 'active')],
    itemState: [{ itemId: 'q1', bookmarked: true, updatedAt: T0 }],
  }
}

const byId = (xs: unknown[]) => new Map(xs.map((x) => [(x as Rec).id as string, canonical(x)]))
function expectSameRecords(a: Record<string, unknown[]>, b: Record<string, unknown[]>) {
  for (const kind of ['attempts', 'events', 'sessions']) {
    const left = byId(a[kind]!)
    const right = byId(b[kind]!)
    expect(right.size).toBe(left.size)
    for (const [id, value] of left) expect(right.get(id), `${kind} ${id}`).toBe(value)
  }
}

async function seal(data: ReturnType<typeof history>, kept: PartRef[] = [], bodies = new Map<string, PartBody>()) {
  const out = await partition(data, kept, bodies)
  const all = new Map(bodies)
  for (const p of out.sealed) all.set(p.ref.id, p.body)
  return { ...out, all }
}

describe('history parts', () => {
  it('reconstructs exactly the complete history it was split from', async () => {
    const data = history(4500)
    const { head, manifest, all } = await seal(data)
    expect(manifest.parts.length).toBeGreaterThan(0)
    const whole = reconstruct({ ...data, ...head }, manifest, all)
    expect(whole.ok).toBe(true)
    if (whole.ok) expectSameRecords(data, whole.data as Record<string, unknown[]>)
    // Nothing was sealed twice and nothing was lost between head and parts.
    const sealedCount = manifest.parts.reduce((n, p) => n + p.attempts + p.events + p.sessions, 0)
    expect(sealedCount + head.attempts.length + head.events.length + head.sessions.length).toBe(
      data.attempts.length + data.events.length + data.sessions.length,
    )
  })

  it('seals only full parts of settled records, oldest first, and keeps the newest day and open sessions in the head', async () => {
    const data = history(2600)
    const { head, sealed } = await seal(data)
    const newest = Math.max(...data.attempts.map((a) => a.answeredAt as number))
    for (const p of sealed) {
      expect(p.ref.attempts + p.ref.events + p.ref.sessions).toBeLessThanOrEqual(PART_MAX_RECORDS)
      for (const a of p.body.attempts) expect((a as Rec).answeredAt as number).toBeLessThanOrEqual(newest - SETTLE_MS)
      expect(p.ref.bytes).toBe(jsonbTextBytes(p.body))
    }
    expect(head.sessions.some((s) => (s as Rec).status === 'active')).toBe(true)
    for (const p of sealed) expect(p.body.sessions.some((s) => (s as Rec).status === 'active')).toBe(false)
    // Oldest first: every sealed attempt is older than every attempt left in the head that had settled.
    const lastSealed = Math.max(...sealed.flatMap((p) => p.body.attempts.map((a) => (a as Rec).answeredAt as number)))
    const settledInHead = head.attempts.filter((a) => (a as Rec).answeredAt as number <= newest - SETTLE_MS)
    for (const a of settledInHead) expect((a as Rec).answeredAt as number).toBeGreaterThanOrEqual(lastSealed)
  })

  it('does not seal a history smaller than one part', async () => {
    const { sealed, head } = await seal(history(300))
    expect(sealed).toHaveLength(0)
    expect(head.attempts).toHaveLength(300)
  })

  it('is deterministic: the same history gives the same parts on every device, whatever the record order', async () => {
    const data = history(3000)
    const shuffled = { ...data, attempts: [...data.attempts].reverse(), events: [...data.events].reverse() }
    const a = await seal(data)
    const b = await seal(shuffled)
    expect(b.manifest.parts.map((p) => p.id)).toEqual(a.manifest.parts.map((p) => p.id))
  })

  it('keeps every part the cloud already holds and seals only records not in one', async () => {
    const data = history(2500)
    const first = await seal(data)
    const more = { ...data, attempts: [...data.attempts, ...Array.from({ length: 1500 }, (_, i) => attempt(2500 + i))] }
    const second = await seal(more, first.manifest.parts, first.all)
    expect(second.manifest.parts.slice(0, first.manifest.parts.length)).toEqual(first.manifest.parts)
    const whole = reconstruct({ ...more, ...second.head }, second.manifest, second.all)
    expect(whole.ok && whole.data.attempts.length).toBe(4000)
    if (whole.ok) expectSameRecords(more, whole.data as Record<string, unknown[]>)
  })

  it('sends a sealed record that changed afterwards in the head, and the changed copy wins', async () => {
    const data = history(2500)
    const first = await seal(data)
    const sealedId = (first.sealed[0]!.body.attempts[0] as Rec).id
    const changed = {
      ...data,
      attempts: data.attempts.map((a) => (a.id === sealedId ? { ...a, recall: { text: 'later', dontKnow: false, at: 1, selfRating: 1 } } : a)),
    }
    const second = await seal(changed, first.manifest.parts, first.all)
    expect(second.head.attempts.some((a) => (a as Rec).id === sealedId)).toBe(true)
    const whole = reconstruct({ ...changed, ...second.head }, second.manifest, second.all)
    if (!whole.ok) throw new Error('missing')
    expectSameRecords(changed, whole.data as Record<string, unknown[]>)
  })

  it('seals a part again without a record the learner deleted, so the deleted record leaves the cloud copy (Part 9B.1 review)', async () => {
    const data = history(4000)
    const first = await seal(data)
    const sealedSession = first.sealed.flatMap((p) => p.body.sessions)[0] as Rec
    expect(sealedSession).toBeDefined()
    const holder = first.sealed.find((p) => p.body.sessions.some((r) => (r as Rec).id === sealedSession.id))!
    const deleted = { ...data, sessions: data.sessions.filter((s) => s.id !== sealedSession.id) }
    const second = await seal(deleted, first.manifest.parts, first.all)
    // The part that held it is no longer named; the other parts are kept as they were.
    expect(second.manifest.parts.map((p) => p.id)).not.toContain(holder.ref.id)
    for (const p of first.manifest.parts) if (p.id !== holder.ref.id) expect(second.manifest.parts.map((q) => q.id)).toContain(p.id)
    expect(second.manifest.removed).toEqual([])
    // No part the new head names holds the deleted record, and every other record is still there.
    for (const ref of second.manifest.parts)
      expect(second.all.get(ref.id)!.sessions.some((r) => (r as Rec).id === sealedSession.id)).toBe(false)
    const whole = reconstruct({ ...deleted, ...second.head }, second.manifest, second.all)
    if (!whole.ok) throw new Error('missing')
    expectSameRecords(deleted, whole.data as Record<string, unknown[]>)
    // Deterministic: the same deletion on another device gives the same parts.
    const again = await seal(deleted, first.manifest.parts, first.all)
    expect(again.manifest).toEqual(second.manifest)
  })

  it('still reads a head that lists removed records (written before the review fix)', async () => {
    const data = history(4000)
    const first = await seal(data)
    const sealedSession = first.sealed.flatMap((p) => p.body.sessions)[0] as Rec
    const deleted = { ...data, sessions: data.sessions.filter((s) => s.id !== sealedSession.id) }
    const head = { ...deleted, sessions: deleted.sessions.filter((s) => !first.sealed.some((p) => p.body.sessions.some((r) => (r as Rec).id === s.id))) }
    const whole = reconstruct(
      { ...deleted, ...first.head, sessions: head.sessions.filter((s) => first.head.sessions.some((h) => (h as Rec).id === s.id)) },
      { ...first.manifest, removed: [`sessions:${sealedSession.id}`] },
      first.all,
    )
    if (!whole.ok) throw new Error('missing')
    expect(whole.data.sessions.some((s) => (s as Rec).id === sealedSession.id)).toBe(false)
    expectSameRecords(deleted, whole.data as Record<string, unknown[]>)
  })

  it('compacts: once more sealed records changed than a part holds, their parts are sealed again and the head stays small', async () => {
    const data = history(6000)
    const first = await seal(data)
    const sealedIds = new Set(first.sealed.flatMap((p) => p.body.attempts).map((a) => (a as Rec).id))
    // A few changes stay in the head.
    const few = { ...data, attempts: data.attempts.map((a, i) => (i < 10 && sealedIds.has(a.id) ? { ...a, selfRating: 'easy' } : a)) }
    const small = await seal(few, first.manifest.parts, first.all)
    expect(small.head.attempts.filter((a) => (a as Rec).selfRating).length).toBe(10)
    expect(small.sealed).toEqual([])
    // Many changes (as after a data version that rewrites records) are sealed again.
    const many = { ...data, attempts: data.attempts.map((a) => (sealedIds.has(a.id) ? { ...a, selfRating: 'easy' } : a)) }
    const compacted = await seal(many, first.manifest.parts, first.all)
    expect(compacted.head.attempts.filter((a) => (a as Rec).selfRating && sealedIds.has((a as Rec).id)).length).toBeLessThan(1000)
    const whole = reconstruct({ ...many, ...compacted.head }, compacted.manifest, compacted.all)
    if (!whole.ok) throw new Error('missing')
    expectSameRecords(many, whole.data as Record<string, unknown[]>)
  })

  it('reports the parts it cannot find instead of reconstructing a partial history', async () => {
    const data = history(2500)
    const { head, manifest } = await seal(data)
    const whole = reconstruct({ ...data, ...head }, manifest, new Map())
    expect(whole).toEqual({ ok: false, missing: manifest.parts.map((p) => p.id) })
  })

  it('refuses a part whose content does not match its id, a malformed part and a part from a newer version', async () => {
    const { sealed } = await seal(history(2500))
    const p = sealed[0]!
    expect((await verifyPart(p.ref.id, p.body)).ok).toBe(true)
    const tampered = structuredClone(p.body)
    ;(tampered.attempts[0] as Rec).grading = { kind: 'auto', raw: 0, correct: false }
    expect(await verifyPart(p.ref.id, tampered)).toMatchObject({ ok: false })
    expect(await verifyPart(p.ref.id, { partFormat: 1, attempts: 'x' })).toMatchObject({ ok: false })
    expect(await verifyPart(p.ref.id, { ...p.body, dataVersion: 99 })).toMatchObject({ ok: false })
    // Truncated: a part with records missing.
    expect(await verifyPart(p.ref.id, { ...p.body, attempts: p.body.attempts.slice(1) })).toMatchObject({ ok: false })
  })

  it('leaves a record too large for any part in the head', async () => {
    const data = history(1200)
    data.attempts[0] = { ...data.attempts[0]!, response: { interaction: 'open', text: 'y'.repeat(4_300_000) } }
    const { head, sealed } = await seal(data)
    expect(head.attempts.some((a) => (a as Rec).id === data.attempts[0]!.id)).toBe(true)
    for (const p of sealed) expect(p.body.attempts.some((a) => (a as Rec).id === data.attempts[0]!.id)).toBe(false)
  })

  it('cuts a part by size before it reaches the record limit', async () => {
    const data = history(3000)
    data.attempts = data.attempts.map((a) => ({ ...a, response: { interaction: 'open', text: `${a.id} ${'z'.repeat(3000)}` } }))
    const { sealed } = await seal(data)
    expect(sealed.length).toBeGreaterThan(1)
    for (const p of sealed) expect(p.ref.bytes).toBeLessThanOrEqual(1024 * 1024 + 4000)
    expect(sealed[0]!.ref.attempts).toBeLessThan(PART_MAX_RECORDS)
    void DAY
  })
})
