/**
 * Part 9B.1: history parts against the local Supabase stack (CI). Synthetic users and synthetic
 * learner data only; tests/cloud/globalSetup.ts refuses any non-local URL.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { MAX_SNAPSHOT_BYTES, syncOnce } from '@/app/sync/engine'
import { supabaseRemote } from '@/app/sync/remote'
import { loadRawContent, type RawContent } from '@/content/repository'
import type { Snapshot } from '@/domain/persistence/adapter'
import { MemoryAdapter } from '@/domain/persistence/memory'
import { buildEnvelope, partIds } from '@/domain/sync/envelope'
import { canonical } from '@/domain/sync/canonical'
import { jsonbTextBytes } from '@/domain/sync/size'
import { syntheticSnapshot } from '../../bench/synthetic/snapshots'
import { testUser } from './helpers'

const NOW = Date.UTC(2026, 10, 20, 12)
let raw: RawContent
let big: Snapshot
beforeAll(async () => {
  raw = await loadRawContent()
  big = syntheticSnapshot(raw, 'mixed', 7000, NOW).snapshot
}, 120_000)

const emptyLike = (s: Snapshot): Snapshot => ({ ...structuredClone(s), attempts: [], events: [], sessions: [], itemState: [], designs: [], projects: [], stories: [] })
async function sameRecords(a: MemoryAdapter, b: MemoryAdapter) {
  const [x, y] = [await a.load(), await b.load()]
  for (const kind of ['attempts', 'events', 'sessions', 'itemState', 'designs'] as const) {
    const key = (r: { id?: string; itemId?: string }) => r.id ?? r.itemId ?? ''
    const left = new Map((x[kind] as { id?: string }[]).map((r) => [key(r), canonical(r)]))
    const right = new Map((y[kind] as { id?: string }[]).map((r) => [key(r), canonical(r)]))
    expect(right.size, kind).toBe(left.size)
    for (const [id, v] of left) expect(right.get(id), `${kind} ${id}`).toBe(v)
  }
}

describe('history parts with the local database', () => {
  it('stores a history past 5 MiB in parts; a second device receives every record; one more answer sends only the head', async () => {
    expect(jsonbTextBytes(buildEnvelope(big, []))).toBeGreaterThan(MAX_SNAPSHOT_BYTES)
    const user = await testUser('parts')
    const remote = supabaseRemote(user.client)
    expect(await remote.parts!.supported()).toBe(true)
    const a = new MemoryAdapter(structuredClone(big))
    expect(await syncOnce(a, remote, { userId: user.id, consent: true, now: () => NOW })).toMatchObject({ kind: 'up-to-date' })
    const pulled = await remote.pull()
    expect((pulled!.payload as { syncFormat: number }).syncFormat).toBe(2)
    const ids = partIds(pulled!.payload)
    expect(ids.length).toBeGreaterThan(3)
    const b = new MemoryAdapter(emptyLike(big))
    expect(await syncOnce(b, remote, { userId: user.id, consent: true, now: () => NOW })).toMatchObject({ kind: 'up-to-date' })
    await sameRecords(a, b)
    await a.putAttempts([{ ...structuredClone(big.attempts.at(-1)!), id: 'one-more', answeredAt: NOW - 1 }])
    expect(await syncOnce(a, remote, { userId: user.id, now: () => NOW })).toMatchObject({ kind: 'up-to-date' })
    expect(partIds((await remote.pull())!.payload)).toEqual(ids)
  }, 180_000)

  it('measures the size of a payload exactly as the database does', async () => {
    const user = await testUser('size')
    const remote = supabaseRemote(user.client)
    const small = syntheticSnapshot(raw, 'freetext', 300, NOW, 11).snapshot
    const envelope = buildEnvelope(small, [])
    await remote.push({ expectedRevision: 0, expectedEpoch: 0, opId: crypto.randomUUID(), envelope })
    // The second write backs up the first; the backup lists the size the database computed for it.
    await remote.push({ expectedRevision: 1, expectedEpoch: 1, opId: crypto.randomUUID(), envelope: buildEnvelope({ ...small, attempts: [] }, []) })
    const [backup] = await remote.listBackups()
    expect(backup!.sizeBytes).toBe(jsonbTextBytes(envelope))
  }, 60_000)

  it('another account cannot read a part, even knowing its id', async () => {
    const owner = await testUser('owner')
    const other = await testUser('other')
    const a = new MemoryAdapter(structuredClone(big))
    await syncOnce(a, supabaseRemote(owner.client), { userId: owner.id, consent: true, now: () => NOW })
    const ids = partIds((await supabaseRemote(owner.client).pull())!.payload)
    expect(await supabaseRemote(other.client).parts!.get(ids.slice(0, 4))).toEqual([])
    const { data } = await other.client.from('history_parts').select('id')
    expect(data ?? []).toEqual([])
  }, 180_000)
})
