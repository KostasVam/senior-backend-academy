import { describe, expect, it } from 'vitest'
import { DATA_VERSION, type Snapshot } from '@/domain/persistence/adapter'
import { buildExport, ImportError, mergeSnapshots, parseImport } from '@/domain/persistence/exportImport'
import { IndexedDbAdapter } from '@/domain/persistence/idb'
import { MemoryAdapter } from '@/domain/persistence/memory'
import { MIGRATIONS, MigrationError, migrateSnapshot } from '@/domain/persistence/migrations'
import golden from '../fixtures/exports/v1.json'

const goldenText = JSON.stringify(golden)

describe('golden exports', () => {
  it('has a golden export for every data version up to the current one', () => {
    // When DATA_VERSION goes up, add tests/fixtures/exports/v<N>.json and a migration from N-1.
    expect(DATA_VERSION).toBe(1)
    for (let v = 1; v < DATA_VERSION; v++) expect(MIGRATIONS[v]).toBeTypeOf('function')
  })

  it('imports the version 1 export without loss', () => {
    const preview = parseImport(goldenText)
    expect(preview.fromDataVersion).toBe(1)
    expect(preview.counts).toEqual({ attempts: 2, sessions: 1, bookmarks: 1, notes: 1, designs: 1, stories: 0 })
    expect(preview.snapshot.settings.interviewDate).toBe('2026-04-15')
    expect(preview.snapshot.attempts[0]!.response).toEqual({ interaction: 'single', choice: 'b' })
    expect(preview.firstAttemptAt).toBe(1772442090000)
  })
})

describe('import validation', () => {
  it('rejects text that is not JSON or not a progress file', () => {
    expect(() => parseImport('{not json')).toThrow(ImportError)
    expect(() => parseImport(JSON.stringify({ hello: 'world' }))).toThrow(/not a Senior Backend Academy progress file/)
  })

  it('refuses data from a newer version of the app', () => {
    const newer = { ...golden, dataVersion: DATA_VERSION + 1 }
    expect(() => parseImport(JSON.stringify(newer))).toThrow(/newer version/)
  })

  it('reports the first invalid field', () => {
    const broken = structuredClone(golden) as { data: { attempts: { grading: { raw: number } }[] } }
    broken.data.attempts[0]!.grading.raw = 3
    expect(() => parseImport(JSON.stringify(broken))).toThrow(/attempts\.0\.grading\.raw/)
  })
})

describe('migrations', () => {
  it('runs each step in order and validates the result', () => {
    const v0to = {
      1: (s: Record<string, unknown>) => ({ ...s, renamed: true }),
    }
    const base = { ...parseImport(goldenText).snapshot } as unknown as Record<string, unknown>
    // Pretend the stored data is one version older and needs a no-op step.
    const migrated = migrateSnapshot({ ...base, dataVersion: 1 }, v0to, 2)
    expect(migrated.dataVersion).toBe(2)
  })

  it('fails clearly when a step is missing', () => {
    const base = parseImport(goldenText).snapshot
    expect(() => migrateSnapshot({ ...base, dataVersion: 1 }, {}, 2)).toThrow(MigrationError)
    expect(() => migrateSnapshot({ ...base, dataVersion: 0 })).toThrow(/no valid version/)
  })
})

describe('export and merge', () => {
  const snapshot = parseImport(goldenText).snapshot

  it('round-trips through export and import', () => {
    const file = buildExport(snapshot, '0.1.0', new Date('2026-03-11T00:00:00Z'))
    const again = parseImport(JSON.stringify(file)).snapshot
    expect(again).toEqual(snapshot)
  })

  it('unites attempts by id, keeps the newest editable records and the current settings', () => {
    const incoming: Snapshot = {
      ...snapshot,
      attempts: [...snapshot.attempts, { ...snapshot.attempts[0]!, id: 'att-3', answeredAt: snapshot.attempts[0]!.answeredAt + 1 }],
      itemState: [{ ...snapshot.itemState[0]!, note: 'newer note', updatedAt: snapshot.itemState[0]!.updatedAt + 1 }],
      designs: [{ ...snapshot.designs[0]!, phase: 'revealed', updatedAt: snapshot.designs[0]!.updatedAt - 1 }],
      settings: { theme: 'light', dailyReviewCap: 10 },
    }
    const merged = mergeSnapshots(snapshot, incoming)
    expect(merged.attempts.map((a) => a.id).sort()).toEqual(['att-1', 'att-2', 'att-3'])
    expect(merged.itemState[0]!.note).toBe('newer note')
    expect(merged.designs[0]!.phase).toBe('draft')
    expect(merged.settings.theme).toBe('dark')
    // Merging the same data twice changes nothing.
    expect(mergeSnapshots(merged, incoming).attempts).toHaveLength(3)
  })
})

describe.each([
  ['memory', () => Promise.resolve(new MemoryAdapter())],
  ['indexeddb', () => IndexedDbAdapter.open(`test-${Math.random()}`)],
] as const)('%s adapter', (_name, open) => {
  it('stores and reloads every record type', async () => {
    const snapshot = parseImport(goldenText).snapshot
    const adapter = await open()
    const empty = await adapter.load()
    expect(empty.attempts).toHaveLength(0)
    expect(empty.dataVersion).toBe(DATA_VERSION)
    await adapter.replaceAll(snapshot)
    const loaded = await adapter.load()
    expect(loaded.attempts).toHaveLength(2)
    expect(loaded.sessions[0]!.id).toBe('ses-1')
    expect(loaded.designs[0]!.graph.nodes).toHaveLength(2)
    expect(loaded.settings.theme).toBe('dark')
    await adapter.deleteSession('ses-1')
    await adapter.putItemState({ itemId: 'x', bookmarked: true, updatedAt: 1 })
    const after = await adapter.load()
    expect(after.sessions).toHaveLength(0)
    expect(after.itemState).toHaveLength(2)
  })
})
