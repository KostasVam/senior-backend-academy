/**
 * Part 9B.1: history parts kept on the device (src/domain/persistence/idb.ts, memory.ts). Each
 * profile keeps its own; a part survives a reload; pruning keeps exactly the parts named; the
 * learner data and the sync state are never touched by the part store.
 */
import { describe, expect, it } from 'vitest'
import type { PersistenceAdapter, Snapshot } from '@/domain/persistence/adapter'
import { databaseName, IndexedDbAdapter } from '@/domain/persistence/idb'
import { MemoryAdapter } from '@/domain/persistence/memory'
import { parseImport } from '@/domain/persistence/exportImport'
import { partId, type PartBody } from '@/domain/sync/history'
import v5 from '../fixtures/exports/v5.json'

const golden = (): Snapshot => structuredClone(parseImport(JSON.stringify(v5)).snapshot)
const body = (n: number): PartBody => ({ partFormat: 1, dataVersion: 6, attempts: [{ ...golden().attempts[0]!, id: `p${n}` }], events: [], sessions: [] })
const part = async (n: number) => ({ id: await partId(body(n)), body: body(n) })

describe.each([
  ['memory', (_name: string) => Promise.resolve(new MemoryAdapter(golden()) as PersistenceAdapter)],
  [
    'indexeddb',
    async (name: string) => {
      const a = await IndexedDbAdapter.open(name)
      await a.replaceAll(golden())
      return a as PersistenceAdapter
    },
  ],
] as const)('%s adapter: the part store', (kind, open) => {
  it('stores parts, returns only those asked for, and leaves learner data and the generation alone', async () => {
    const a = await open(`parts-${Math.random()}`)
    const before = await a.readForSync()
    const [p1, p2] = [await part(1), await part(2)]
    await a.putParts([p1, p2])
    const got = await a.getParts([p1.id, 'f'.repeat(64)])
    expect([...got.keys()]).toEqual([p1.id])
    expect(got.get(p1.id)).toEqual(p1.body)
    const after = await a.readForSync()
    expect(after.generation).toBe(before.generation)
    expect(after.snapshot).toEqual(before.snapshot)
    expect(after.sync).toEqual(before.sync)
  })

  it('prunes every part not named, and keeps the named ones', async () => {
    const a = await open(`parts-${Math.random()}`)
    const ps = await Promise.all([1, 2, 3].map(part))
    await a.putParts(ps)
    await a.pruneParts(new Set([ps[1]!.id]))
    expect([...(await a.getParts(ps.map((p) => p.id))).keys()]).toEqual([ps[1]!.id])
  })

  it.runIf(kind === 'indexeddb')('keeps parts across a reload, and one profile never sees another profile’s parts', async () => {
    const one = databaseName(`user-${Math.random()}`)
    const two = databaseName(`user-${Math.random()}`)
    const a = await open(one)
    const p = await part(7)
    await a.putParts([p])
    const reopened = await IndexedDbAdapter.open(one)
    expect((await reopened.getParts([p.id])).get(p.id)).toEqual(p.body)
    const other = await open(two)
    expect((await other.getParts([p.id])).size).toBe(0)
  })
})
