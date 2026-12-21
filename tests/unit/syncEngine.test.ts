/**
 * Part 6.1 (P6.1.6): the sync engine against an in-memory model of the cloud functions
 * (supabase/migrations). The same scenarios run against a real local stack in tests/cloud.
 */
import { describe, expect, it } from 'vitest'
import { syncOnce, type SyncOutcome } from '@/app/sync/engine'
import { RemoteError, type PushRequest, type Remote, type RemoteSnapshot } from '@/app/sync/remote'
import type { Snapshot } from '@/domain/persistence/adapter'
import { parseImport } from '@/domain/persistence/exportImport'
import { MemoryAdapter } from '@/domain/persistence/memory'
import { tombstoneFor } from '@/domain/sync/merge'
import type { Attempt } from '@/domain/types'
import v5 from '../fixtures/exports/v5.json'

const golden = (): Snapshot => structuredClone(parseImport(JSON.stringify(v5)).snapshot)
const empty = (): Snapshot => ({
  ...golden(),
  attempts: [],
  events: [],
  sessions: [],
  itemState: [],
  designs: [],
  projects: [],
  stories: [],
})
const attempt = (id: string, at = 1775100000000): Attempt => ({
  ...structuredClone(golden().attempts[0]!),
  id,
  answeredAt: at,
  feedbackAt: at,
  startedAt: at - 1000,
})

/** The database's behaviour: compare-and-swap on (revision, epoch), idempotent op ids, epochs. */
class FakeCloud {
  row: RemoteSnapshot | null = null
  ops = new Map<string, { revision: number; epoch: number }>()
  pushes = 0
  offline = false
  /** Commit the next push, then fail as if its response were lost. */
  loseNextResponse = false
  beforePull: (() => Promise<void>) | undefined
  /** The database's own size check, when set lower than the client's (its bytes are counted its own way). */
  maxBytes: number | undefined

  remote(): Remote {
    return {
      pull: async () => {
        if (this.offline) throw new RemoteError('network')
        await this.beforePull?.()
        return this.row && structuredClone(this.row)
      },
      push: async (r: PushRequest) => {
        if (this.offline) throw new RemoteError('network')
        const done = this.ops.get(r.opId)
        if (done) return done
        if (this.maxBytes !== undefined && JSON.stringify(r.envelope).length > this.maxBytes) throw new RemoteError('snapshot_too_large')
        if (!this.row) {
          if (r.expectedRevision !== 0) throw new RemoteError('stale_revision')
        } else {
          if (this.row.epoch !== r.expectedEpoch) throw new RemoteError('epoch_mismatch')
          if (this.row.revision !== r.expectedRevision) throw new RemoteError('stale_revision')
          if (r.envelope.dataVersion < this.row.dataVersion) throw new RemoteError('data_version_downgrade')
        }
        const revision = (this.row?.revision ?? 0) + 1
        const epoch = this.row?.epoch ?? 1
        this.row = { revision, epoch, dataVersion: r.envelope.dataVersion, payload: structuredClone(r.envelope) }
        this.ops.set(r.opId, { revision, epoch })
        this.pushes++
        if (this.loseNextResponse) {
          this.loseNextResponse = false
          throw new RemoteError('network')
        }
        return { revision, epoch }
      },
    }
  }

  /** A backup restore: an earlier payload committed as a new revision of the same epoch. */
  restore(payload: unknown) {
    this.row = { ...this.row!, revision: this.row!.revision + 1, payload: structuredClone(payload) }
  }

  deleteAll() {
    this.row = null
    this.ops.clear()
  }

  reset() {
    this.row = {
      revision: (this.row?.revision ?? 0) + 1,
      epoch: (this.row?.epoch ?? 1) + 1,
      dataVersion: 5,
      payload: null,
    }
    this.ops.clear()
  }
}

const sync = (
  device: MemoryAdapter,
  cloud: FakeCloud,
  extra: { consent?: boolean; userId?: string } = {},
): Promise<SyncOutcome> =>
  syncOnce(device, cloud.remote(), { userId: extra.userId ?? 'user-1', consent: extra.consent ?? false })
const ids = async (device: MemoryAdapter) => (await device.load()).attempts.map((a) => a.id).sort()

describe('sync engine', () => {
  it('does nothing until the learner agrees to upload', async () => {
    const cloud = new FakeCloud()
    const device = new MemoryAdapter(golden())
    expect(await sync(device, cloud)).toEqual({ kind: 'needs-consent' })
    expect(cloud.row).toBeNull()
  })

  it('Scenario A: a second device receives the first device’s history', async () => {
    const cloud = new FakeCloud()
    const a = new MemoryAdapter(golden())
    const b = new MemoryAdapter(empty())
    expect(await sync(a, cloud, { consent: true })).toMatchObject({ kind: 'up-to-date', revision: 1 })
    expect(await sync(b, cloud, { consent: true })).toMatchObject({ kind: 'up-to-date', applied: true })
    expect(await ids(b)).toEqual(await ids(a))
    // Nothing changed: no further write.
    const before = cloud.pushes
    expect(await sync(a, cloud)).toMatchObject({ kind: 'up-to-date' })
    expect(cloud.pushes).toBe(before)
  })

  it('Scenario A2: a fresh browser adopts the cloud’s study plan and settings without a conflict', async () => {
    // Reported from production: a browser with no progress signed in and showed "plan (deleted)".
    const cloud = new FakeCloud()
    const first = golden()
    first.settings = {
      ...first.settings,
      dailyReviewCap: 12,
      plan: { minutes: 45, daysPerWeek: 5, priorities: [], foundations: 'as-needed', preferred: [], balance: 'balanced' },
    } as Snapshot['settings']
    const a = new MemoryAdapter(first)
    const b = new MemoryAdapter({ ...empty(), settings: { theme: 'light', dailyReviewCap: 30 } })
    expect(await sync(a, cloud, { consent: true })).toMatchObject({ kind: 'up-to-date', revision: 1 })
    expect(await sync(b, cloud, { consent: true })).toMatchObject({ kind: 'up-to-date' })
    expect((await b.readForSync()).sync.conflicts).toEqual([])
    const settings = (await b.load()).settings
    expect(settings).toMatchObject({ plan: first.settings.plan, dailyReviewCap: 12, theme: 'light' })
    expect(await ids(b)).toEqual(await ids(a))
  })

  it('Scenario B: attempts made offline on two devices all survive', async () => {
    const cloud = new FakeCloud()
    const a = new MemoryAdapter(golden())
    const b = new MemoryAdapter(empty())
    await sync(a, cloud, { consent: true })
    await sync(b, cloud, { consent: true })
    await a.putAttempts([attempt('offline-a')])
    await b.putAttempts([attempt('offline-b')])
    await sync(a, cloud)
    await sync(b, cloud)
    await sync(a, cloud)
    expect(await ids(a)).toEqual(await ids(b))
    expect(await ids(a)).toEqual(expect.arrayContaining(['offline-a', 'offline-b']))
    expect(new Set(await ids(a)).size).toBe((await ids(a)).length)
  })

  it('Scenario C: two edits of one note are a conflict, and neither is lost', async () => {
    const cloud = new FakeCloud()
    const a = new MemoryAdapter(golden())
    const b = new MemoryAdapter(empty())
    await sync(a, cloud, { consent: true })
    await sync(b, cloud, { consent: true })
    const state = golden().itemState[0]!
    await a.putItemState({ ...state, note: 'laptop', updatedAt: 1 })
    await b.putItemState({ ...state, note: 'desktop', updatedAt: 2 })
    await sync(a, cloud)
    const outcome = await sync(b, cloud)
    expect(outcome).toMatchObject({ kind: 'conflicts', count: 1 })
    const { sync: records, snapshot } = await b.readForSync()
    expect(snapshot.itemState[0]!.note).toBe('desktop')
    expect((records.conflicts[0]!.remote as { note: string }).note).toBe('laptop')
  })

  it('Scenario D: compatible project changes merge; a stage edited on both is reported', async () => {
    const cloud = new FakeCloud()
    const a = new MemoryAdapter(golden())
    const b = new MemoryAdapter(empty())
    await sync(a, cloud, { consent: true })
    await sync(b, cloud, { consent: true })
    const p = golden().projects[0]!
    await a.putProject({
      ...p,
      testReports: [...p.testReports, { id: 'tr-a', command: 'mvn test', output: '', at: 5 }],
      updatedAt: 5,
    })
    await b.putProject({
      ...p,
      review: [
        ...p.review,
        {
          id: 'rv-b',
          dimension: 'tests',
          severity: 'note',
          text: 't',
          resolution: '',
          status: 'open',
          createdAt: 6,
          updatedAt: 6,
        },
      ],
      updatedAt: 6,
    })
    await sync(a, cloud)
    expect(await sync(b, cloud)).toMatchObject({ kind: 'up-to-date' })
    await sync(a, cloud)
    const merged = (await a.load()).projects[0]!
    expect(merged.testReports.map((t) => t.id)).toContain('tr-a')
    expect(merged.review.map((r) => r.id)).toContain('rv-b')

    const stage = Object.keys(p.stages)[0]!
    await a.putProject({
      ...merged,
      stages: { ...merged.stages, [stage]: { ...merged.stages[stage]!, note: 'A', updatedAt: 7 } },
      updatedAt: 7,
    })
    await b.putProject({
      ...(await b.load()).projects[0]!,
      stages: { ...merged.stages, [stage]: { ...merged.stages[stage]!, note: 'B', updatedAt: 8 } },
      updatedAt: 8,
    })
    await sync(a, cloud)
    expect(await sync(b, cloud)).toMatchObject({ kind: 'conflicts', count: 1 })
  })

  it('Scenario E: a record deleted on one device does not come back from a stale one', async () => {
    const cloud = new FakeCloud()
    const a = new MemoryAdapter(golden())
    const b = new MemoryAdapter(empty())
    await sync(a, cloud, { consent: true })
    await sync(b, cloud, { consent: true })
    const design = golden().designs[0]!
    await a.deleteDesign(design.id, tombstoneFor('design', design, 9))
    await sync(a, cloud)
    await sync(b, cloud)
    expect((await b.load()).designs.map((d) => d.id)).not.toContain(design.id)
    // A device that never synced, holding an old copy, links later: still not restored.
    const c = new MemoryAdapter(golden())
    await sync(c, cloud, { consent: true })
    expect((await c.load()).designs.map((d) => d.id)).not.toContain(design.id)
  })

  it('Scenario F: after a cloud reset, a stale device stops instead of restoring the history', async () => {
    const cloud = new FakeCloud()
    const a = new MemoryAdapter(golden())
    await sync(a, cloud, { consent: true })
    cloud.reset()
    const pushes = cloud.pushes
    expect(await sync(a, cloud)).toEqual({ kind: 'epoch-changed', remoteEpoch: 2 })
    expect(await sync(a, cloud)).toEqual({ kind: 'epoch-changed', remoteEpoch: 2 })
    expect(cloud.pushes).toBe(pushes)
    expect(cloud.row!.payload).toBeNull()
    // Only with the learner's explicit choice is this device's history uploaded again.
    expect(await sync(a, cloud, { consent: true })).toMatchObject({ kind: 'up-to-date', revision: 3 })
    expect(cloud.row!.epoch).toBe(2)
  })

  it('Scenario G: a profile that belongs to another account is never pushed', async () => {
    const cloud = new FakeCloud()
    const a = new MemoryAdapter(golden())
    await sync(a, cloud, { consent: true, userId: 'user-a' })
    const pushes = cloud.pushes
    expect(await sync(a, cloud, { consent: true, userId: 'user-b' })).toEqual({ kind: 'auth-required' })
    expect(cloud.pushes).toBe(pushes)
  })

  it('Scenario I: a push whose response was lost is applied once', async () => {
    const cloud = new FakeCloud()
    const a = new MemoryAdapter(golden())
    await sync(a, cloud, { consent: true })
    await a.putAttempts([attempt('during-outage')])
    cloud.loseNextResponse = true
    expect(await sync(a, cloud)).toMatchObject({ kind: 'retry-later' })
    expect(cloud.row!.revision).toBe(2)
    expect((await a.readForSync()).sync.pending).toBeDefined()
    expect(await sync(a, cloud)).toMatchObject({ kind: 'up-to-date', revision: 2 })
    expect(cloud.row!.revision).toBe(2)
    expect((await a.readForSync()).sync.pending).toBeUndefined()
  })

  it('Scenario J: an older app does not write over data from a newer one', async () => {
    const cloud = new FakeCloud()
    cloud.row = {
      revision: 4,
      epoch: 1,
      dataVersion: 99,
      payload: { syncFormat: 1, dataVersion: 99, data: {}, tombstones: [] },
    }
    const a = new MemoryAdapter(golden())
    expect(await sync(a, cloud, { consent: true })).toEqual({ kind: 'newer-version', version: 99 })
    expect(cloud.row.revision).toBe(4)
  })

  it('Scenario K: with the cloud unreachable, study continues and changes wait', async () => {
    const cloud = new FakeCloud()
    const a = new MemoryAdapter(golden())
    await sync(a, cloud, { consent: true })
    cloud.offline = true
    await a.putAttempts([attempt('offline-k')])
    expect(await sync(a, cloud)).toMatchObject({ kind: 'retry-later' })
    expect(await ids(a)).toContain('offline-k')
    cloud.offline = false
    expect(await sync(a, cloud)).toMatchObject({ kind: 'up-to-date', revision: 2 })
  })

  it('never applies a cloud result over a local edit made during the sync', async () => {
    const cloud = new FakeCloud()
    const a = new MemoryAdapter(golden())
    const b = new MemoryAdapter(empty())
    await sync(a, cloud, { consent: true })
    await sync(b, cloud, { consent: true })
    await a.putAttempts([attempt('from-a')])
    await sync(a, cloud)
    // While B is pulling, the learner answers a question on B.
    let once = true
    cloud.beforePull = async () => {
      if (!once) return
      once = false
      await b.putAttempts([attempt('typed-during-sync')])
    }
    expect(await sync(b, cloud)).toMatchObject({ kind: 'up-to-date' })
    expect(await ids(b)).toEqual(expect.arrayContaining(['from-a', 'typed-during-sync']))
    cloud.beforePull = undefined
    await sync(a, cloud)
    expect(await ids(a)).toContain('typed-during-sync')
  })

  it('keeps a history above the size limit on the device and says so', async () => {
    const cloud = new FakeCloud()
    const big = golden()
    big.itemState = [{ itemId: 'big', bookmarked: false, note: 'x'.repeat(5_300_000), updatedAt: 1 }]
    const a = new MemoryAdapter(big)
    expect(await sync(a, cloud, { consent: true })).toMatchObject({ kind: 'too-large' })
    expect(cloud.row).toBeNull()
    expect((await a.load()).itemState[0]!.note!.length).toBe(5_300_000)
  })

  it('a synced history that grows past the limit keeps the last cloud copy and the device history, and does not push again', async () => {
    const cloud = new FakeCloud()
    const a = new MemoryAdapter(golden())
    expect(await sync(a, cloud, { consent: true })).toMatchObject({ kind: 'up-to-date', revision: 1 })
    const before = structuredClone(cloud.row)
    await a.putAttempts([attempt('newest')])
    await a.putItemState({ itemId: 'big', bookmarked: false, note: 'x'.repeat(5_300_000), updatedAt: 2 })
    for (let round = 0; round < 3; round++) {
      // Reported as a failure every time, never as synced; nothing is sent, so nothing is retried in a loop.
      expect(await sync(a, cloud)).toMatchObject({ kind: 'too-large' })
      expect(cloud.row).toEqual(before)
      expect(cloud.pushes).toBe(1)
      expect((await a.readForSync()).sync.pending).toBeUndefined()
    }
    const local = await a.load()
    expect(local.attempts.map((x) => x.id)).toContain('newest')
    expect(local.attempts).toHaveLength(golden().attempts.length + 1)
    expect(local.itemState.find((x) => x.itemId === 'big')!.note!.length).toBe(5_300_000)
    // Another device still reads the last valid copy.
    const b = new MemoryAdapter(empty())
    expect(await sync(b, cloud, { consent: true })).toMatchObject({ kind: 'up-to-date' })
    expect((await b.load()).attempts).toHaveLength(golden().attempts.length)
  })

  it('a refusal by the database for size is reported as too large and leaves nothing pending', async () => {
    const cloud = new FakeCloud()
    const a = new MemoryAdapter(golden())
    await sync(a, cloud, { consent: true })
    const before = structuredClone(cloud.row)
    cloud.maxBytes = 1
    await a.putAttempts([attempt('newest')])
    expect(await sync(a, cloud)).toMatchObject({ kind: 'too-large' })
    expect(cloud.row).toEqual(before)
    expect((await a.readForSync()).sync.pending).toBeUndefined()
    expect((await a.load()).attempts.map((x) => x.id)).toContain('newest')
  })

  it('restoring an older cloud copy does not remove newer answers on a device', async () => {
    const cloud = new FakeCloud()
    const a = new MemoryAdapter(golden())
    await sync(a, cloud, { consent: true })
    const older = structuredClone(cloud.row!.payload)
    await a.putAttempts([attempt('after-the-backup')])
    await sync(a, cloud)
    cloud.restore(older)
    await sync(a, cloud)
    expect((await a.load()).attempts.map((x) => x.id)).toContain('after-the-backup')
    // And the merged history goes back to the cloud.
    const fresh = new MemoryAdapter(empty())
    await sync(fresh, cloud, { consent: true })
    expect((await fresh.load()).attempts.map((x) => x.id)).toContain('after-the-backup')
  })

  it('after the cloud copy is deleted, a synced device keeps its notes and asks first', async () => {
    const cloud = new FakeCloud()
    const a = new MemoryAdapter(golden())
    await sync(a, cloud, { consent: true })
    cloud.deleteAll()
    expect(await sync(a, cloud)).toEqual({ kind: 'epoch-changed', remoteEpoch: 0 })
    expect(cloud.row).toBeNull()
    expect((await a.load()).designs).toHaveLength(golden().designs.length)
    expect(await sync(a, cloud, { consent: true })).toMatchObject({ kind: 'up-to-date', revision: 1 })
    expect((await a.load()).designs).toHaveLength(golden().designs.length)
  })

  it('a restored record is not deleted again by another device’s old tombstone', async () => {
    const cloud = new FakeCloud()
    const a = new MemoryAdapter(golden())
    const b = new MemoryAdapter(empty())
    await sync(a, cloud, { consent: true })
    await sync(b, cloud, { consent: true })
    const backup = structuredClone(cloud.row!.payload)
    const design = golden().designs[0]!
    await a.deleteDesign(design.id, tombstoneFor('design', design, 9))
    await sync(a, cloud)
    await sync(b, cloud)
    expect((await b.load()).designs.map((d) => d.id)).not.toContain(design.id)
    cloud.restore(backup)
    await sync(b, cloud)
    await sync(a, cloud)
    expect((await b.load()).designs.map((d) => d.id)).toContain(design.id)
    expect((await a.load()).designs.map((d) => d.id)).toContain(design.id)
  })
})
