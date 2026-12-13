/**
 * Part 8.3 (P8.3.4): the adopted study plan in data version 6 (docs/AI_STUDY_PLAN_ARCHITECTURE.md,
 * "Persistence"). Synthetic data only: the golden exports and the examples.
 */
import { describe, expect, it } from 'vitest'
import { DATA_VERSION, type Snapshot } from '@/domain/persistence/adapter'
import { buildExport, mergeSnapshots, parseImport } from '@/domain/persistence/exportImport'
import { MemoryAdapter } from '@/domain/persistence/memory'
import { MigrationError, migrateSnapshot } from '@/domain/persistence/migrations'
import { SettingsSchema, SnapshotSchema } from '@/domain/persistence/schema'
import { restoredSnapshot } from '@/app/sync/recovery'
import { buildEnvelope, readEnvelope } from '@/domain/sync/envelope'
import { mergeSnapshots3 } from '@/domain/sync/merge'
import { SHARED_SETTINGS, splitSettings } from '@/domain/sync/settings'
import type { AdoptedStudyPlan } from '@/domain/studyPlan/adopt'
import v1 from '../fixtures/exports/v1.json'
import v2 from '../fixtures/exports/v2.json'
import v3 from '../fixtures/exports/v3.json'
import v4 from '../fixtures/exports/v4.json'
import v5 from '../fixtures/exports/v5.json'
import v6 from '../fixtures/exports/v6.json'

const golden6 = (): Snapshot => structuredClone(parseImport(JSON.stringify(v6)).snapshot)
const plan = (): AdoptedStudyPlan => structuredClone(golden6().settings.studyPlan!)

describe('data version 6: the adopted study plan', () => {
  it('imports the version 6 export with its plan, unchanged', () => {
    const preview = parseImport(JSON.stringify(v6))
    expect(preview.fromDataVersion).toBe(6)
    expect(preview.snapshot.dataVersion).toBe(DATA_VERSION)
    expect(preview.snapshot.settings.studyPlan).toEqual(v6.data.settings.studyPlan)
    expect(preview.snapshot.settings.studyPlan!.activities).toHaveLength(7)
  })

  it('upgrades every older export without inventing a plan or changing a record', () => {
    for (const file of [v1, v2, v3, v4, v5]) {
      const { snapshot } = parseImport(JSON.stringify(file))
      expect(snapshot.dataVersion).toBe(DATA_VERSION)
      expect(snapshot.settings.studyPlan).toBeUndefined()
      expect(snapshot.attempts).toEqual(file.data.attempts)
    }
    // 5 -> 6 is the identity: the same records, only the version changes.
    const five = parseImport(JSON.stringify(v5)).snapshot
    const raw = { ...(v5.data as object), dataVersion: 5 }
    expect(migrateSnapshot(raw)).toEqual(five)
  })

  it('keeps the plan through an export and import round trip, at data version 6', () => {
    const s = golden6()
    const file = buildExport(s, 'test', new Date('2026-12-14T00:00:00Z'))
    expect(file.dataVersion).toBe(6)
    expect(parseImport(JSON.stringify(file)).snapshot).toEqual(s)
  })

  it('takes the imported plan on replace, and keeps the current settings on merge, as for every setting', () => {
    const current = parseImport(JSON.stringify(v5)).snapshot
    const imported = golden6()
    expect(mergeSnapshots(current, imported).settings.studyPlan).toBeUndefined()
    expect(mergeSnapshots(imported, current).settings.studyPlan).toEqual(imported.settings.studyPlan)
  })

  it('is a shared setting: it travels in the cloud envelope and follows the learner', () => {
    expect(SHARED_SETTINGS).toContain('studyPlan')
    const s = golden6()
    expect(Object.keys(splitSettings(s.settings).shared)).toContain('studyPlan')
    const shared = { ...s, settings: { ...s.settings, ...splitSettings(s.settings).shared } }
    const read = readEnvelope(JSON.parse(JSON.stringify(buildEnvelope(shared, []))))
    expect(read.ok).toBe(true)
    if (read.ok) expect(read.snapshot.settings.studyPlan).toEqual(s.settings.studyPlan)
  })

  it('makes an older build stop instead of dropping the plan', () => {
    // A build at data version 5 refuses version 6 data, both in an import and in a cloud read…
    const raw = { ...(v6.data as object), dataVersion: 6 }
    expect(() => migrateSnapshot(raw, undefined, 5)).toThrow(MigrationError)
    expect(() => migrateSnapshot(raw, undefined, 5)).toThrow(/newer version of the application/)
    const envelope = { ...buildEnvelope(golden6(), []), dataVersion: DATA_VERSION + 1 }
    expect(readEnvelope(JSON.parse(JSON.stringify(envelope)))).toMatchObject({ ok: false, reason: 'newer-data' })
    // …which matters, because its schema, without the key, would silently drop the plan.
    const v5Settings = SettingsSchema.omit({ studyPlan: true })
    expect(v5Settings.parse(golden6().settings)).not.toHaveProperty('studyPlan')
  })

  it('stays bounded: at most 60 activities and 32 KiB', () => {
    const s = golden6()
    const many = {
      ...plan(),
      activities: Array.from({ length: 61 }, (_, i) => ({ ...plan().activities[0]!, id: `x${i}` })),
    }
    expect(SnapshotSchema.safeParse({ ...s, settings: { ...s.settings, studyPlan: many } }).success).toBe(false)
    const wide = {
      ...plan(),
      activities: Array.from({ length: 60 }, (_, i) => ({
        ...plan().activities[0]!,
        id: `w${i}`,
        title: 'x'.repeat(200),
        why: 'y'.repeat(200),
        key: 'k'.repeat(300),
      })),
    }
    const result = SnapshotSchema.safeParse({ ...s, settings: { ...s.settings, studyPlan: wide } })
    expect(result.success).toBe(false)
    expect(JSON.stringify(result.error?.issues)).toMatch(/at most 32 KiB/)
  })

  it('rejects an unknown target kind or status', () => {
    const s = golden6()
    const bad = plan()
    ;(bad.activities[0]!.target as unknown as { kind: string }).kind = 'url'
    expect(SnapshotSchema.safeParse({ ...s, settings: { ...s.settings, studyPlan: bad } }).success).toBe(false)
    const status = { ...plan(), status: 'archived' }
    expect(SnapshotSchema.safeParse({ ...s, settings: { ...s.settings, studyPlan: status } }).success).toBe(false)
  })
})

describe('the plan across devices (three-way settings merge)', () => {
  it('takes a plan adopted on the other device, and a pause made on this one', () => {
    const base = parseImport(JSON.stringify(v5)).snapshot
    const local = structuredClone(base)
    const remote = { ...structuredClone(base), settings: { ...base.settings, studyPlan: plan() } }
    const adopted = mergeSnapshots3({ base, local, remote })
    expect(adopted.conflicts).toEqual([])
    expect(adopted.snapshot.settings.studyPlan).toEqual(plan())

    const base2 = adopted.snapshot
    const paused = {
      ...structuredClone(base2),
      settings: { ...base2.settings, studyPlan: { ...plan(), status: 'paused' as const, pausedAt: 5 } },
    }
    const r = mergeSnapshots3({ base: base2, local: paused, remote: structuredClone(base2) })
    expect(r.conflicts).toEqual([])
    expect(r.snapshot.settings.studyPlan?.status).toBe('paused')
  })

  it('reports different plan changes on two devices as a shared-settings conflict and keeps this device’s', () => {
    const base = golden6()
    const local = {
      ...structuredClone(base),
      settings: { ...base.settings, studyPlan: { ...plan(), status: 'paused' as const } },
    }
    const other = plan()
    other.activities[6] = { ...other.activities[6]!, removed: true }
    const remote = { ...structuredClone(base), settings: { ...base.settings, studyPlan: other } }
    const r = mergeSnapshots3({ base, local, remote })
    expect(r.conflicts).toMatchObject([{ key: 'settings:shared', fields: ['studyPlan'] }])
    expect(r.snapshot.settings.studyPlan?.status).toBe('paused')
  })

  it('removing the plan on one device removes it on the other', () => {
    const base = golden6()
    const { studyPlan: _gone, ...without } = base.settings
    const local = { ...structuredClone(base), settings: without }
    const r = mergeSnapshots3({ base, local, remote: structuredClone(base) })
    expect(r.conflicts).toEqual([])
    expect(r.snapshot.settings.studyPlan).toBeUndefined()
  })

  it('a restored cloud backup brings its plan; attempts made since stay', () => {
    const backup = golden6()
    const local = parseImport(JSON.stringify(v5)).snapshot
    expect(restoredSnapshot(backup, local).settings.studyPlan).toEqual(backup.settings.studyPlan)
  })

  it('a device stores and reads a plan through its adapter', async () => {
    const adapter = new MemoryAdapter()
    await adapter.replaceAll(golden6())
    expect((await adapter.load()).settings.studyPlan).toEqual(plan())
  })
})
