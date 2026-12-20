/**
 * Part 6.1 (P6.1.2): local profiles, the write generation, tombstones on delete and the sync store,
 * with portable exports unchanged.
 */
import { openDB } from 'idb'
import { afterEach, describe, expect, it } from 'vitest'
import {
  bootstrap,
  currentAdapter,
  deleteDesign,
  deleteStory,
  reloadFromStorage,
  saveStory,
  useApp,
  writesSettled,
} from '@/app/store'
import { activeProfile, readProfiles, writeProfiles } from '@/app/profile'
import type { PersistenceAdapter, Snapshot } from '@/domain/persistence/adapter'
import { buildExport, parseImport } from '@/domain/persistence/exportImport'
import { databaseName, IndexedDbAdapter } from '@/domain/persistence/idb'
import { MemoryAdapter } from '@/domain/persistence/memory'
import { tombstoneFor } from '@/domain/sync/merge'
import { emptyStory } from '@/domain/stories'
import { testContent } from '../helpers'
import v5 from '../fixtures/exports/v5.json'

const golden = (): Snapshot => structuredClone(parseImport(JSON.stringify(v5)).snapshot)

const ADAPTERS: [string, () => Promise<PersistenceAdapter>][] = [
  ['memory', () => Promise.resolve(new MemoryAdapter())],
  ['indexeddb', () => IndexedDbAdapter.open(`sync-${Math.random()}`)],
]

describe.each(ADAPTERS)('%s adapter: generation and sync store', (_name, open) => {
  it('applies a settings change on top of what is stored, keeping the rest (Part 9B)', async () => {
    const a = await open()
    await a.putSettings({ ...golden().settings, theme: 'dark', interviewDate: '2026-04-15', dailyReviewCap: 30 })
    await a.patchSettings({ theme: 'light', interviewDate: undefined })
    const { settings } = (await a.readForSync()).snapshot
    expect(settings.theme).toBe('light')
    expect(settings.dailyReviewCap).toBe(30)
    expect('interviewDate' in settings).toBe(false)
  })

  it('increments the generation on every learner-data write', async () => {
    const a = await open()
    const s = golden()
    const gen = async () => (await a.readForSync()).generation
    expect(await gen()).toBe(0)
    await a.replaceAll(s)
    const steps: (() => Promise<void>)[] = [
      () => a.putAttempts([s.attempts[0]!]),
      () => a.putEvents([s.events[0]!]),
      () => a.putSession(s.sessions[0]!),
      () => a.putItemState(s.itemState[0]!),
      () => a.putDesign(s.designs[0]!),
      () => a.putProject(s.projects[0]!),
      () => a.putStories([]),
      () => a.putSettings(s.settings),
      () => a.patchSettings({ theme: 'light' }),
      () => a.deleteSession(s.sessions[0]!.id),
      () => a.deleteDesign(s.designs[0]!.id),
      () => a.deleteProject(s.projects[0]!.id),
    ]
    let expected = await gen()
    for (const step of steps) {
      await step()
      expect(await gen()).toBe(++expected)
    }
  })

  it('records tombstones with deletions, outside the portable snapshot', async () => {
    const a = await open()
    const s = golden()
    await a.replaceAll(s)
    const design = s.designs[0]!
    await a.deleteDesign(design.id, tombstoneFor('design', design, 1))
    const story = { ...emptyStory('st-1', 1), title: 'x' }
    await a.putStories([], [tombstoneFor('story', story, 2)])
    const { snapshot, sync } = await a.readForSync()
    expect(sync.tombstones.map((t) => `${t.kind}:${t.id}`)).toEqual([`design:${design.id}`, 'story:st-1'])
    const file = JSON.stringify(buildExport(snapshot, 'test', new Date(0)))
    expect(file).not.toContain('tombstone')
    expect(parseImport(file).snapshot).toEqual(await a.load())
  })

  it('applies a sync result only if no learner write happened since it was read', async () => {
    const a = await open()
    const s = golden()
    await a.replaceAll(s)
    const read = await a.readForSync()
    const merged = { ...read.snapshot, attempts: [...read.snapshot.attempts, { ...s.attempts[0]!, id: 'from-cloud' }] }
    // A learner write in between: the sync result must not be applied over it.
    await a.putItemState({ ...s.itemState[0]!, note: 'typed meanwhile' })
    expect(await a.commitSync(read.generation, { tombstones: [] }, merged)).toBe(false)
    expect((await a.load()).attempts.map((x) => x.id)).not.toContain('from-cloud')
    expect((await a.load()).itemState[0]!.note).toBe('typed meanwhile')

    const again = await a.readForSync()
    const meta = { userId: 'u1', enabled: true, revision: 3, epoch: 1, syncedGeneration: again.generation }
    expect(await a.commitSync(again.generation, { meta }, { ...again.snapshot, attempts: merged.attempts })).toBe(true)
    const after = await a.readForSync()
    expect(after.snapshot.attempts.map((x) => x.id)).toContain('from-cloud')
    expect(after.sync.meta).toEqual(meta)
    // Sync writes do not count as learner changes.
    expect(after.generation).toBe(again.generation)
    expect(await a.commitSync(after.generation, { meta: undefined })).toBe(true)
    expect((await a.readForSync()).sync.meta).toBeUndefined()
  })
})

describe('upgrading a structure version 3 database', () => {
  it('adds the sync store and keeps every record', async () => {
    const name = `upgrade-v3-${Math.random()}`
    const s = golden()
    const old = await openDB(name, 3, {
      upgrade(db) {
        const attempts = db.createObjectStore('attempts', { keyPath: 'id' })
        attempts.createIndex('byItem', ['itemId', 'answeredAt'])
        attempts.createIndex('bySession', 'sessionId')
        for (const st of ['sessions', 'designs', 'events', 'projects']) db.createObjectStore(st, { keyPath: 'id' })
        db.createObjectStore('itemState', { keyPath: 'itemId' })
        db.createObjectStore('kv')
        db.createObjectStore('backups', { autoIncrement: true })
      },
    })
    for (const x of s.attempts) await old.put('attempts', x)
    for (const x of s.projects) await old.put('projects', x)
    await old.put('kv', s.settings, 'settings')
    await old.put('kv', 5, 'dataVersion')
    old.close()
    const adapter = await IndexedDbAdapter.open(name)
    const read = await adapter.readForSync()
    const byId = (x: { id: string }, y: { id: string }) => x.id.localeCompare(y.id)
    expect([...read.snapshot.attempts].sort(byId)).toEqual([...s.attempts].sort(byId))
    expect(read.snapshot.projects).toEqual(s.projects)
    expect(read.generation).toBe(0)
    expect(read.sync).toEqual({ tombstones: [], conflicts: [] })
    adapter.close()
  })
})

describe('local profiles', () => {
  afterEach(() => localStorage.clear())

  it('keeps the anonymous profile in the original database and gives each account its own', () => {
    expect(databaseName(undefined)).toBe('senior-backend-academy')
    expect(databaseName('user-1')).toBe('senior-backend-academy@user-1')
  })

  it('reads a damaged or foreign profile record as the anonymous profile', () => {
    localStorage.setItem('sba-profile', '{not json')
    expect(readProfiles()).toEqual({ accounts: [] })
    localStorage.setItem('sba-profile', JSON.stringify({ active: 'ghost', accounts: [{ id: 'u1', label: 'me' }] }))
    expect(activeProfile()).toBeUndefined()
    writeProfiles({ active: 'u1', accounts: [{ id: 'u1', label: 'me' }] })
    expect(activeProfile()).toBe('u1')
  })

  it('opens the active profile database at start-up, never the anonymous one', async () => {
    const content = await testContent()
    const anon = await IndexedDbAdapter.open(databaseName(undefined))
    await anon.replaceAll(golden())
    anon.close()
    writeProfiles({ active: 'acct-9', accounts: [{ id: 'acct-9', label: 'learner' }] })
    await bootstrap({ content })
    expect(currentAdapter().profile).toBe('acct-9')
    expect(useApp.getState().attempts).toEqual([])
    localStorage.clear()
    await bootstrap({ content })
    expect(currentAdapter().profile).toBeUndefined()
    expect(useApp.getState().attempts.length).toBe(golden().attempts.length)
  })
})

describe('the store records tombstones', () => {
  it('for deleted designs and stories, and reloads what is stored', async () => {
    const content = await testContent()
    const adapter = new MemoryAdapter(golden())
    await bootstrap({ adapter, content })
    const design = Object.values(useApp.getState().designs)[0]!
    deleteDesign(design.id)
    const story = saveStory({ ...emptyStory('st-9', 1), title: 'Kept briefly' })
    await writesSettled()
    deleteStory(story.id)
    await writesSettled()
    const { sync } = await adapter.readForSync()
    expect(sync.tombstones.map((t) => t.kind).sort()).toEqual(['design', 'story'])
    await adapter.putAttempts([{ ...golden().attempts[0]!, id: 'written-elsewhere' }])
    await reloadFromStorage()
    expect(useApp.getState().attempts.map((a) => a.id)).toContain('written-elsewhere')
  })
})
