import { describe, expect, it } from 'vitest'
import { DATA_VERSION, type Snapshot } from '@/domain/persistence/adapter'
import { buildExport, ImportError, mergeSnapshots, parseImport } from '@/domain/persistence/exportImport'
import { IndexedDbAdapter } from '@/domain/persistence/idb'
import { MemoryAdapter } from '@/domain/persistence/memory'
import { MIGRATIONS, MigrationError, migrateSnapshot } from '@/domain/persistence/migrations'
import { openDB } from 'idb'
import { classifyAttempts } from '@/domain/scoring'
import golden from '../fixtures/exports/v1.json'
import goldenV2 from '../fixtures/exports/v2.json'
import goldenV3 from '../fixtures/exports/v3.json'
import goldenV4 from '../fixtures/exports/v4.json'

const goldenText = JSON.stringify(golden)

describe('golden exports', () => {
  it('has a golden export for every data version up to the current one', () => {
    // When DATA_VERSION goes up, add tests/fixtures/exports/v<N>.json and a migration from N-1.
    expect(DATA_VERSION).toBe(4)
    for (let v = 1; v < DATA_VERSION; v++) expect(MIGRATIONS[v]).toBeTypeOf('function')
  })

  it('imports the version 1 export without loss', () => {
    const preview = parseImport(goldenText)
    expect(preview.fromDataVersion).toBe(1)
    expect(preview.counts).toEqual({ attempts: 2, sessions: 1, bookmarks: 1, notes: 1, designs: 1, stories: 0, events: 0 })
    expect(preview.snapshot.settings.interviewDate).toBe('2026-04-15')
    expect(preview.snapshot.attempts[0]!.response).toEqual({ interaction: 'single', choice: 'b' })
    expect(preview.firstAttemptAt).toBe(1772442090000)
  })

  it('migrates version 1 to the current version without changing any existing record', () => {
    const preview = parseImport(goldenText)
    expect(preview.snapshot.dataVersion).toBe(DATA_VERSION)
    expect(preview.snapshot.events).toEqual([])
    // Old attempts get no lesson context and no recall: nothing is invented.
    for (const a of preview.snapshot.attempts) {
      expect(a.context).toBeUndefined()
      expect(a.recall).toBeUndefined()
    }
    expect(preview.snapshot.attempts).toEqual(golden.data.attempts)
    expect(preview.snapshot.sessions).toEqual(golden.data.sessions)
  })

  it('imports the version 2 export with events, lesson context and recall', () => {
    const preview = parseImport(JSON.stringify(goldenV2))
    expect(preview.fromDataVersion).toBe(2)
    expect(preview.counts.events).toBe(2)
    const lesson = preview.snapshot.attempts.find((a) => a.id === 'att-lesson-1')!
    expect(lesson.context).toEqual({ lessonId: 'hash-tables', segmentId: 'guided-1', stage: 'guided' })
    expect(lesson.recall?.selfRating).toBe(0.5)
    expect(preview.snapshot.events[1]!.reason).toBe('Already familiar')
  })

  it('migrates version 2 to the current version without changing any record', () => {
    const preview = parseImport(JSON.stringify(goldenV2))
    expect(preview.snapshot.dataVersion).toBe(DATA_VERSION)
    expect(preview.snapshot.events).toEqual(goldenV2.data.events)
    expect(preview.snapshot.attempts).toEqual(goldenV2.data.attempts)
    expect(preview.snapshot.designs).toEqual(goldenV2.data.designs)
  })

  it('imports the version 3 export with visualizer events, which are never attempts', () => {
    const preview = parseImport(JSON.stringify(goldenV3))
    expect(preview.fromDataVersion).toBe(3)
    const prediction = preview.snapshot.events.find((e) => e.type === 'visualizer-prediction')!
    expect(prediction).toMatchObject({ visualizerId: 'kafka-consumer-groups', predictionId: 'who-gets-p2', correct: false })
    expect(preview.snapshot.attempts).toHaveLength(goldenV2.data.attempts.length)
  })

  it('migrates version 3 design workspaces to version 4 unchanged, with no Studio work invented', () => {
    const preview = parseImport(JSON.stringify(goldenV3))
    expect(preview.snapshot.dataVersion).toBe(DATA_VERSION)
    expect(preview.snapshot.designs).toEqual(goldenV3.data.designs)
    for (const d of preview.snapshot.designs) expect(d.studio).toBeUndefined()
  })

  it('imports the version 4 export with Studio work intact', () => {
    const preview = parseImport(JSON.stringify(goldenV4))
    expect(preview.fromDataVersion).toBe(4)
    expect(preview.snapshot.designs).toEqual(goldenV4.data.designs)
    const studio = preview.snapshot.designs.find((d) => d.id === 'design-bank-transfer')!.studio!
    expect(studio.mode).toBe('interview')
    expect(studio.register[0]!.history).toHaveLength(1)
    expect(studio.challenges['given-1']!.note).toMatch(/business accounts/)
    expect(studio.decisions[0]!.phase).toBe('baseline')
    expect(preview.snapshot.designs[1]!.injections['duplicate-requests-and-confirmations']!.analysis!.mitigation).toMatch(/standby/)
  })

  it('rejects a version 4 workspace whose Studio record has an unknown register kind', () => {
    const bad = structuredClone(goldenV4) as { data: { designs: { studio?: { register: { kind: string }[] } }[] } }
    bad.data.designs[1]!.studio!.register[0]!.kind = 'wish'
    expect(() => parseImport(JSON.stringify(bad))).toThrow(ImportError)
  })

  it('never counts a guided lesson attempt as independent evidence', () => {
    const attempts = parseImport(JSON.stringify(goldenV2)).snapshot.attempts
    const guided = classifyAttempts(attempts).find((c) => c.attempt.id === 'att-lesson-1')!
    expect(guided.independent).toBe(false)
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

  it('unites learning events by id', () => {
    const v2 = parseImport(JSON.stringify(goldenV2)).snapshot
    const merged = mergeSnapshots(snapshot, v2)
    expect(merged.events.map((e) => e.id).sort()).toEqual(['evt-1', 'evt-2'])
    expect(mergeSnapshots(merged, v2).events).toHaveLength(2)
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

describe('upgrading a version 1 browser database', () => {
  it('adds the events store, keeps every record and migrates the data', async () => {
    const name = `upgrade-${Math.random()}`
    const v1 = parseImport(goldenText).snapshot
    // The structure and contents exactly as data version 1 wrote them.
    const old = await openDB(name, 1, {
      upgrade(db) {
        const attempts = db.createObjectStore('attempts', { keyPath: 'id' })
        attempts.createIndex('byItem', ['itemId', 'answeredAt'])
        attempts.createIndex('bySession', 'sessionId')
        db.createObjectStore('sessions', { keyPath: 'id' })
        db.createObjectStore('itemState', { keyPath: 'itemId' })
        db.createObjectStore('designs', { keyPath: 'id' })
        db.createObjectStore('kv')
        db.createObjectStore('backups', { autoIncrement: true })
      },
    })
    for (const a of v1.attempts) await old.put('attempts', a)
    for (const s of v1.sessions) await old.put('sessions', s)
    for (const s of v1.itemState) await old.put('itemState', s)
    for (const d of v1.designs) await old.put('designs', d)
    await old.put('kv', v1.settings, 'settings')
    await old.put('kv', 1, 'dataVersion')
    old.close()

    const adapter = await IndexedDbAdapter.open(name)
    const stored = await adapter.load()
    expect(stored.dataVersion).toBe(1)
    expect(stored.events).toEqual([])
    const migrated = migrateSnapshot(stored)
    expect(migrated.dataVersion).toBe(DATA_VERSION)
    expect(migrated.attempts).toEqual(v1.attempts)
    await adapter.replaceAll(migrated)
    await adapter.putEvents([{ id: 'e1', type: 'lesson-started', at: 5, lessonId: 'l' }])
    const after = await adapter.load()
    expect(after.dataVersion).toBe(DATA_VERSION)
    expect(after.attempts).toHaveLength(2)
    expect(after.events).toEqual([{ id: 'e1', type: 'lesson-started', at: 5, lessonId: 'l' }])
    adapter.close()
  })
})
