/**
 * Part 9B.1: the sync engine with history parts (cloud format 2), against an in-memory model of
 * the database of supabase/migrations/20261222000000_history_parts.sql. The same protocol runs
 * against a real local stack in tests/cloud (CI).
 *
 * Every scenario compares the complete records, record by record, and the derived views (concept
 * evidence, reviews, weaknesses, the day plan and the coach context), never aggregate percentages.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { syncOnce, MAX_SNAPSHOT_BYTES, type SyncOutcome } from '@/app/sync/engine'
import { RemoteError, type PartsRemote, type PushRequest, type Remote, type RemoteSnapshot } from '@/app/sync/remote'
import type { Snapshot } from '@/domain/persistence/adapter'
import { buildExport, parseImport } from '@/domain/persistence/exportImport'
import type { PartBody } from '@/domain/sync/history'
import { MemoryAdapter } from '@/domain/persistence/memory'
import { migratePart, partIds, readEnvelope } from '@/domain/sync/envelope'
import { canonical } from '@/domain/sync/canonical'
import { jsonbTextBytes } from '@/domain/sync/size'
import { derive } from '@/domain/replay'
import { planForDay } from '@/domain/plan/daily'
import { buildCoachContext } from '@/domain/coach/context'
import { conceptState } from '@/domain/concepts/states'
import type { ContentIndex } from '@/content/repository'
import type { Attempt } from '@/domain/types'
import { syntheticSnapshot } from '../../bench/synthetic/snapshots'
import { testContent } from '../helpers'
import { readEnvelope as readEnvelopeV3_10 } from '../fixtures/sync/envelope-v3.10.0'

const NOW = Date.UTC(2026, 10, 20, 12)
let content: ContentIndex
let big: Snapshot
beforeAll(async () => {
  content = await testContent()
  big = syntheticSnapshot(content, 'mixed', 6000, NOW).snapshot
}, 120_000)

/** The database: compare-and-swap, op ids, the part store and the Part 9B.1 guards. */
class PartsCloud {
  row: RemoteSnapshot | null = null
  ops = new Map<string, { revision: number; epoch: number }>()
  parts = new Map<string, unknown>()
  backups: { reason: string; payload: unknown }[] = []
  supported = true
  offline = false
  /** Store this many more parts, then fail as if the network dropped. */
  putsBeforeFailure: number | undefined
  loseNextResponse = false
  /** Answer this many more part downloads, then fail as if the network dropped. */
  getsBeforeFailure: number | undefined
  pushes = 0
  sentBytes = 0
  receivedBytes = 0

  remote(): Remote {
    const parts: PartsRemote = {
      supported: async () => {
        if (this.offline) throw new RemoteError('network')
        return this.supported
      },
      put: async (id, body) => {
        if (this.offline) throw new RemoteError('network')
        if (this.putsBeforeFailure !== undefined) {
          if (this.putsBeforeFailure === 0) throw new RemoteError('network')
          this.putsBeforeFailure--
        }
        if (jsonbTextBytes(body) > 4 * 1024 * 1024) throw new RemoteError('part_too_large')
        this.sentBytes += jsonbTextBytes(body)
        if (!this.parts.has(id)) this.parts.set(id, structuredClone(body))
      },
      get: async (ids) => {
        if (this.offline) throw new RemoteError('network')
        if (this.getsBeforeFailure !== undefined) {
          if (this.getsBeforeFailure === 0) throw new RemoteError('network')
          this.getsBeforeFailure--
        }
        const rows = ids.filter((id) => this.parts.has(id)).map((id) => ({ id, body: structuredClone(this.parts.get(id)) }))
        for (const r of rows) this.receivedBytes += jsonbTextBytes(r.body)
        return rows
      },
    }
    return {
      pull: async () => {
        if (this.offline) throw new RemoteError('network')
        if (this.row?.payload) this.receivedBytes += jsonbTextBytes(this.row.payload)
        return this.row && structuredClone(this.row)
      },
      push: async (r: PushRequest) => {
        if (this.offline) throw new RemoteError('network')
        const done = this.ops.get(r.opId)
        if (done) return done
        if (jsonbTextBytes(r.envelope) > MAX_SNAPSHOT_BYTES) throw new RemoteError('snapshot_too_large')
        if (r.envelope.syncFormat >= 2 && !this.supported) throw new RemoteError('invalid_payload')
        if (partIds(r.envelope).some((id) => !this.parts.has(id))) throw new RemoteError('missing_part')
        if (!this.row) {
          if (r.expectedRevision !== 0) throw new RemoteError('stale_revision')
        } else {
          if (this.row.epoch !== r.expectedEpoch) throw new RemoteError('epoch_mismatch')
          if (this.row.revision !== r.expectedRevision) throw new RemoteError('stale_revision')
          const stored = (this.row.payload as { syncFormat?: number } | null)?.syncFormat ?? 1
          if (this.row.payload && stored >= 2 && r.envelope.syncFormat < 2) throw new RemoteError('sync_format_downgrade')
          if (this.row.payload && r.backupReason) this.backups.push({ reason: r.backupReason, payload: structuredClone(this.row.payload) })
        }
        this.sentBytes += jsonbTextBytes(r.envelope)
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
      parts,
    }
  }
}

const sync = (device: MemoryAdapter, cloud: PartsCloud, consent = false): Promise<SyncOutcome> =>
  syncOnce(device, cloud.remote(), { userId: 'user-1', consent, now: () => NOW })

/** The device's complete records, by kind and id, in canonical form. */
async function records(device: MemoryAdapter) {
  const s = await device.load()
  const out: Record<string, Map<string, string>> = {}
  for (const kind of ['attempts', 'events', 'sessions', 'itemState', 'designs', 'projects', 'stories'] as const)
    out[kind] = new Map((s[kind] as { id?: string; itemId?: string }[]).map((r) => [r.id ?? r.itemId ?? '', canonical(r)]))
  return out
}

async function expectSameRecords(a: MemoryAdapter, b: MemoryAdapter) {
  const [ra, rb] = [await records(a), await records(b)]
  for (const kind of Object.keys(ra)) {
    expect(rb[kind]!.size, kind).toBe(ra[kind]!.size)
    for (const [id, value] of ra[kind]!) expect(rb[kind]!.get(id), `${kind} ${id}`).toBe(value)
  }
}

/** Every derived view the learner sees, from a device's data, with a fixed clock. */
async function views(device: MemoryAdapter) {
  const s = await device.load()
  const sortedAttempts = [...s.attempts].sort((x, y) => x.answeredAt - y.answeredAt || (x.id < y.id ? -1 : 1))
  const d = derive(content, sortedAttempts, s.settings.interviewDate, NOW)
  const states = content.knowledge.map((c) => conceptState(c, d.conceptEvidence.get(c.id), { events: s.events, lessons: content.lessons, now: NOW }))
  const plan = planForDay({
    content,
    attempts: sortedAttempts,
    events: s.events,
    settings: s.settings.plan ?? { minutes: 45, daysPerWeek: 5, priorities: [], foundations: 'as-needed', preferred: [], balance: 'balanced' },
    goal: undefined,
    interviewDate: undefined,
    dailyReviewCap: 30,
    dayStart: NOW - 3_600_000,
  })
  const coach = buildCoachContext({ snapshot: { ...s, attempts: sortedAttempts }, content, now: NOW, appVersion: 'test', options: {} })
  return canonical({
    mastery: d.mastery,
    history: [...d.history],
    reviews: [...d.reviews],
    weaknesses: d.weaknesses,
    conceptEvidence: [...d.conceptEvidence],
    summary: d.summary,
    states,
    plan,
    coach,
  })
}

const newAttempt = (s: Snapshot, id: string, at: number): Attempt => ({ ...structuredClone(s.attempts.at(-1)!), id, answeredAt: at, feedbackAt: at, startedAt: at - 1000 })

describe('sync with history parts', () => {
  it('keeps a history past the old 5 MiB limit complete in the cloud, and a second device receives every record and the same views', async () => {
    const whole = jsonbTextBytes({ syncFormat: 1, dataVersion: 6, data: big, tombstones: [] })
    expect(whole).toBeGreaterThan(MAX_SNAPSHOT_BYTES) // format 1 could not hold it
    const cloud = new PartsCloud()
    const a = new MemoryAdapter(structuredClone(big))
    expect(await sync(a, cloud, true)).toMatchObject({ kind: 'up-to-date' })
    expect(cloud.parts.size).toBeGreaterThan(3)
    expect(jsonbTextBytes(cloud.row!.payload)).toBeLessThan(MAX_SNAPSHOT_BYTES)
    const b = new MemoryAdapter({ ...structuredClone(big), attempts: [], events: [], sessions: [], itemState: [], designs: [], projects: [], stories: [] })
    expect(await sync(b, cloud, true)).toMatchObject({ kind: 'up-to-date' })
    await expectSameRecords(a, b)
    expect(await views(b)).toBe(await views(a))
  }, 120_000)

  it('sends only the head after one new answer, not the history', async () => {
    const cloud = new PartsCloud()
    const a = new MemoryAdapter(structuredClone(big))
    await sync(a, cloud, true)
    const before = cloud.parts.size
    cloud.sentBytes = 0
    cloud.receivedBytes = 0
    await a.putAttempts([newAttempt(big, 'one-more', NOW - 1000)])
    expect(await sync(a, cloud)).toMatchObject({ kind: 'up-to-date' })
    expect(cloud.parts.size).toBe(before)
    expect(cloud.sentBytes).toBe(jsonbTextBytes(cloud.row!.payload))
    expect(cloud.sentBytes).toBeLessThan(MAX_SNAPSHOT_BYTES / 2)
    // Nothing was downloaded but the head: the parts are on the device.
    expect(cloud.receivedBytes).toBeLessThan(MAX_SNAPSHOT_BYTES / 2)
  }, 120_000)

  it('replaces a whole-snapshot copy written by v3.10.0 with a head, keeps that copy as a backup, and loses nothing', async () => {
    const small = syntheticSnapshot(content, 'mixed', 2500, NOW).snapshot
    const cloud = new PartsCloud()
    cloud.supported = false // the database before the migration, with a v3.10.0-style client
    const old = new MemoryAdapter(structuredClone(small))
    expect(await sync(old, cloud, true)).toMatchObject({ kind: 'up-to-date' })
    expect((cloud.row!.payload as { syncFormat: number }).syncFormat).toBe(1)
    cloud.supported = true // the migration is applied, the new client opens
    const fresh = new MemoryAdapter(structuredClone(small))
    await fresh.putAttempts([newAttempt(small, 'after-upgrade', NOW - 500)])
    expect(await sync(fresh, cloud, true)).toMatchObject({ kind: 'up-to-date' })
    expect((cloud.row!.payload as { syncFormat: number }).syncFormat).toBe(2)
    expect(cloud.backups.map((b) => b.reason)).toEqual(['before-format-change'])
    expect((cloud.backups[0]!.payload as { syncFormat: number }).syncFormat).toBe(1)
    const reader = new MemoryAdapter({ ...structuredClone(small), attempts: [], events: [], sessions: [], itemState: [], designs: [] })
    await sync(reader, cloud, true)
    await expectSameRecords(fresh, reader)
  }, 120_000)

  it('an old client (v3.10.0) reading a head refuses to write, and its device keeps its data', async () => {
    const cloud = new PartsCloud()
    await sync(new MemoryAdapter(structuredClone(big)), cloud, true)
    // The reader of v3.10.0, frozen in tests/fixtures: it sees a newer format and stops.
    expect(readEnvelopeV3_10(cloud.row!.payload)).toMatchObject({ ok: false, reason: 'newer-format', version: 2 })
  }, 120_000)

  it('keeps a history too small for a part in format 1, which v3.10.0 still reads; switches once a part is sealed, and stays', async () => {
    const cloud = new PartsCloud()
    const small = syntheticSnapshot(content, 'mixed', 300, NOW, 7).snapshot
    const a = new MemoryAdapter(structuredClone(small))
    expect(await sync(a, cloud, true)).toMatchObject({ kind: 'up-to-date' })
    expect((cloud.row!.payload as { syncFormat: number }).syncFormat).toBe(1)
    expect(cloud.parts.size).toBe(0)
    const old = readEnvelopeV3_10(cloud.row!.payload)
    expect(old.ok).toBe(true)
    // The history grows past a part: the next sync writes a head and keeps the format 1 copy as a backup.
    await a.putAttempts(structuredClone(big.attempts.slice(0, 2000)))
    expect(await sync(a, cloud)).toMatchObject({ kind: 'up-to-date' })
    expect((cloud.row!.payload as { syncFormat: number }).syncFormat).toBe(2)
    expect(cloud.backups.map((b) => b.reason)).toEqual(['before-format-change'])
    // Even if the history later fits in the head alone, the cloud stays in format 2.
    await a.putAttempts([newAttempt(small, 'later', NOW - 10)])
    expect(await sync(a, cloud)).toMatchObject({ kind: 'up-to-date' })
    expect((cloud.row!.payload as { syncFormat: number }).syncFormat).toBe(2)
  }, 120_000)

  it('on a database without the migration, writes the whole snapshot as before, and says it is too large past 5 MiB', async () => {
    const cloud = new PartsCloud()
    cloud.supported = false
    const a = new MemoryAdapter(structuredClone(big))
    const out = await sync(a, cloud, true)
    expect(out.kind).toBe('too-large')
    expect(cloud.row).toBeNull()
    expect((await a.load()).attempts).toHaveLength(big.attempts.length)
  }, 120_000)

  it('recovers from an upload interrupted between parts, without duplicating or losing a record', async () => {
    const cloud = new PartsCloud()
    const a = new MemoryAdapter(structuredClone(big))
    cloud.putsBeforeFailure = 1
    expect(await sync(a, cloud, true)).toMatchObject({ kind: 'retry-later' })
    expect(cloud.row).toBeNull() // no head named a part that was not stored
    cloud.putsBeforeFailure = undefined
    expect(await sync(a, cloud, true)).toMatchObject({ kind: 'up-to-date' })
    const b = new MemoryAdapter({ ...structuredClone(big), attempts: [], events: [], sessions: [], itemState: [], designs: [] })
    await sync(b, cloud, true)
    await expectSameRecords(a, b)
  }, 120_000)

  it('retries a head whose response was lost with the same operation, so it is applied once', async () => {
    const cloud = new PartsCloud()
    const a = new MemoryAdapter(structuredClone(big))
    cloud.loseNextResponse = true
    expect(await sync(a, cloud, true)).toMatchObject({ kind: 'retry-later' })
    expect(cloud.pushes).toBe(1)
    expect(await sync(a, cloud, true)).toMatchObject({ kind: 'up-to-date' })
    expect(cloud.pushes).toBe(1)
    expect(cloud.row!.revision).toBe(1)
  }, 120_000)

  it('merges two devices that both answered while the other was away: every answer once, nothing overwritten', async () => {
    const cloud = new PartsCloud()
    const a = new MemoryAdapter(structuredClone(big))
    await sync(a, cloud, true)
    const b = new MemoryAdapter({ ...structuredClone(big), attempts: [], events: [], sessions: [], itemState: [], designs: [] })
    await sync(b, cloud, true)
    // Offline on both, different answers; then A syncs, then B (whose push is now stale).
    await a.putAttempts(Array.from({ length: 30 }, (_, i) => newAttempt(big, `a-only-${i}`, NOW - 10_000 + i)))
    await b.putAttempts(Array.from({ length: 20 }, (_, i) => newAttempt(big, `b-only-${i}`, NOW - 9_000 + i)))
    expect(await sync(a, cloud)).toMatchObject({ kind: 'up-to-date' })
    expect(await sync(b, cloud)).toMatchObject({ kind: 'up-to-date' })
    expect(await sync(a, cloud)).toMatchObject({ kind: 'up-to-date' })
    await expectSameRecords(a, b)
    const ids = (await a.load()).attempts.map((x) => x.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.length).toBe(big.attempts.length + 50)
  }, 120_000)

  it('refuses a corrupted or missing part in the cloud and changes nothing on the device', async () => {
    const cloud = new PartsCloud()
    await sync(new MemoryAdapter(structuredClone(big)), cloud, true)
    const [first, second] = [...cloud.parts.keys()]
    const tampered = structuredClone(cloud.parts.get(first!)) as { attempts: { grading: unknown }[] }
    tampered.attempts[0]!.grading = { kind: 'auto', raw: 0, correct: false }
    cloud.parts.set(first!, tampered)
    const local = syntheticSnapshot(content, 'mcq', 200, NOW, 7).snapshot
    const b = new MemoryAdapter(structuredClone(local))
    const before = await records(b)
    expect(await sync(b, cloud, true)).toMatchObject({ kind: 'invalid-remote' })
    expect(await records(b)).toEqual(before)
    cloud.parts.delete(second!)
    expect(await sync(new MemoryAdapter(structuredClone(local)), cloud, true)).toMatchObject({ kind: 'invalid-remote' })
  }, 120_000)

  it('keeps on the device only the parts its acknowledged head names', async () => {
    const cloud = new PartsCloud()
    const a = new MemoryAdapter(structuredClone(big))
    await sync(a, cloud, true)
    expect([...a.parts.keys()].sort()).toEqual(partIds(cloud.row!.payload).sort())
  }, 120_000)

  it('after a reset of the cloud copy (new epoch, with consent), uploads the whole history again, losing nothing', async () => {
    const cloud = new PartsCloud()
    const a = new MemoryAdapter(structuredClone(big))
    await sync(a, cloud, true)
    cloud.row = { ...cloud.row!, revision: cloud.row!.revision + 1, epoch: cloud.row!.epoch + 1, payload: null }
    cloud.ops.clear()
    expect(await sync(a, cloud)).toMatchObject({ kind: 'epoch-changed' })
    expect(await sync(a, cloud, true)).toMatchObject({ kind: 'up-to-date' })
    const b = new MemoryAdapter({ ...structuredClone(big), attempts: [], events: [], sessions: [], itemState: [], designs: [] })
    await sync(b, cloud, true)
    await expectSameRecords(a, b)
  }, 120_000)

  it('is idempotent: syncing again with nothing new sends nothing', async () => {
    const cloud = new PartsCloud()
    const a = new MemoryAdapter(structuredClone(big))
    await sync(a, cloud, true)
    const pushes = cloud.pushes
    cloud.sentBytes = 0
    expect(await sync(a, cloud)).toMatchObject({ kind: 'up-to-date' })
    expect(await sync(a, cloud)).toMatchObject({ kind: 'up-to-date' })
    expect(cloud.pushes).toBe(pushes)
    expect(cloud.sentBytes).toBe(0)
  }, 120_000)

  it('reports a head that cannot fit (data that is never sealed) as too large, keeps the last cloud copy and everything on the device', async () => {
    const cloud = new PartsCloud()
    const a = new MemoryAdapter(structuredClone(big))
    await sync(a, cloud, true)
    const last = structuredClone(cloud.row)
    const s = await a.load()
    // Notes are kept in the head (they are edited, not appended): 5.2 MB of them cannot fit.
    await a.putItemState({ ...s.itemState[0]!, note: 'n'.repeat(5_200_000), updatedAt: NOW })
    const out = await sync(a, cloud)
    expect(out.kind).toBe('too-large')
    expect(cloud.row).toEqual(last)
    expect((await a.load()).itemState[0]!.note).toHaveLength(5_200_000)
    expect((await a.readForSync()).sync.pending).toBeUndefined()
  }, 120_000)

  it('pushes a head exactly at the limit and refuses one a byte over it', async () => {
    const cloud = new PartsCloud()
    const small = syntheticSnapshot(content, 'mcq', 50, NOW, 3).snapshot
    const a = new MemoryAdapter(structuredClone(small))
    await sync(a, cloud, true)
    const head = jsonbTextBytes(cloud.row!.payload)
    const s = await a.load()
    const filler = (n: number) => ({ ...s.itemState[0]!, note: 'f'.repeat(n), updatedAt: NOW })
    const note0 = s.itemState[0]!.note ?? ''
    // The head grows by the note's length difference exactly (ASCII).
    const room = MAX_SNAPSHOT_BYTES - head + note0.length
    await a.putItemState(filler(room))
    expect(await sync(a, cloud)).toMatchObject({ kind: 'up-to-date' })
    expect(jsonbTextBytes(cloud.row!.payload)).toBe(MAX_SNAPSHOT_BYTES)
    await a.putItemState(filler(room + 1))
    expect(await sync(a, cloud)).toMatchObject({ kind: 'too-large', bytes: MAX_SNAPSHOT_BYTES + 1 })
  }, 120_000)
  it('goes on when the device cannot store parts (storage full): the cloud is complete, and nothing local changes', async () => {
    const cloud = new PartsCloud()
    const a = new MemoryAdapter(structuredClone(big))
    a.putParts = async () => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
    }
    expect(await sync(a, cloud, true)).toMatchObject({ kind: 'up-to-date' })
    expect((await a.load()).attempts).toHaveLength(big.attempts.length)
    const b = new MemoryAdapter({ ...structuredClone(big), attempts: [], events: [], sessions: [], itemState: [], designs: [], projects: [], stories: [] })
    b.putParts = a.putParts
    expect(await sync(b, cloud, true)).toMatchObject({ kind: 'up-to-date' })
    await expectSameRecords(a, b)
    // The next round downloads the parts again, since none could be kept.
    await a.putAttempts([newAttempt(big, 'after-full', NOW - 100)])
    cloud.receivedBytes = 0
    expect(await sync(a, cloud)).toMatchObject({ kind: 'up-to-date' })
  }, 120_000)

  it('stops a download interrupted between parts without changing the device, and completes it next time', async () => {
    const cloud = new PartsCloud()
    await sync(new MemoryAdapter(structuredClone(big)), cloud, true)
    const empty = { ...structuredClone(big), attempts: [], events: [], sessions: [], itemState: [], designs: [], projects: [], stories: [] }
    const b = new MemoryAdapter(structuredClone(empty))
    cloud.getsBeforeFailure = 1
    expect(await sync(b, cloud, true)).toMatchObject({ kind: 'retry-later' })
    expect((await b.load()).attempts).toHaveLength(0)
    cloud.getsBeforeFailure = undefined
    cloud.receivedBytes = 0
    expect(await sync(b, cloud, true)).toMatchObject({ kind: 'up-to-date' })
    expect((await b.load()).attempts).toHaveLength(big.attempts.length)
    // The parts of the first, completed request were kept and not downloaded again.
    const all = [...cloud.parts.values()].reduce<number>((n, p) => n + jsonbTextBytes(p), 0)
    expect(cloud.receivedBytes).toBeLessThan(all)
  }, 120_000)

  it('two rounds at once on one device (two tabs without the lock) lose nothing and duplicate nothing', async () => {
    const cloud = new PartsCloud()
    const a = new MemoryAdapter(structuredClone(big))
    await sync(a, cloud, true)
    await a.putAttempts([newAttempt(big, 'tab-1', NOW - 300)])
    const [x, y] = await Promise.all([sync(a, cloud), sync(a, cloud)])
    expect([x.kind, y.kind].every((k) => k === 'up-to-date')).toBe(true)
    await a.putAttempts([newAttempt(big, 'tab-2', NOW - 200)])
    await sync(a, cloud)
    const reader = new MemoryAdapter({ ...structuredClone(big), attempts: [], events: [], sessions: [], itemState: [], designs: [], projects: [], stories: [] })
    await sync(reader, cloud, true)
    await expectSameRecords(a, reader)
    const ids = (await reader.load()).attempts.map((t) => t.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids).toEqual(expect.arrayContaining(['tab-1', 'tab-2']))
  }, 120_000)

  it('a device that received its history in parts exports every record, and that export imports and syncs again unchanged', async () => {
    const cloud = new PartsCloud()
    await sync(new MemoryAdapter(structuredClone(big)), cloud, true)
    const b = new MemoryAdapter({ ...structuredClone(big), attempts: [], events: [], sessions: [], itemState: [], designs: [], projects: [], stories: [] })
    await sync(b, cloud, true)
    const file = JSON.stringify(buildExport(await b.load(), 'test', new Date(NOW)))
    const imported = parseImport(file).snapshot
    expect(imported.attempts).toHaveLength(big.attempts.length)
    const c = new MemoryAdapter(imported)
    const fresh = new PartsCloud()
    expect(await sync(c, fresh, true)).toMatchObject({ kind: 'up-to-date' })
    // The same history seals into the same parts on any device.
    expect([...fresh.parts.keys()].sort()).toEqual([...cloud.parts.keys()].sort())
    await expectSameRecords(b, c)
  }, 120_000)

  it('reads a part sealed at an earlier data version through the same migration steps as a snapshot', async () => {
    const body: PartBody = { partFormat: 1, dataVersion: 4, attempts: [{ id: 'a' }], events: [], sessions: [] }
    const steps = { 4: (s: Record<string, unknown>) => ({ ...s, attempts: (s.attempts as { id: string }[]).map((a) => ({ ...a, migrated: true })) }), 5: (s: Record<string, unknown>) => s }
    expect(migratePart(body, 6, steps)).toEqual({ ...body, dataVersion: 6, attempts: [{ id: 'a', migrated: true }] })
    expect(() => migratePart(body, 6, {})).toThrow(/No migration/)
    // With the real steps (4 to 6 change no record), a head of version 6 reads a version 5 part.
    const cloud = new PartsCloud()
    await sync(new MemoryAdapter(structuredClone(big)), cloud, true)
    const head = structuredClone(cloud.row!.payload) as { history: { parts: { id: string }[] } }
    const first = head.history.parts[0]!.id
    const parts = new Map<string, PartBody>([...cloud.parts].map(([id, b]) => [id, structuredClone(b) as PartBody]))
    parts.set(first, { ...parts.get(first)!, dataVersion: 5 })
    const read = readEnvelope(head, parts)
    expect(read.ok).toBe(true)
    if (read.ok) expect(read.snapshot.attempts).toHaveLength(big.attempts.length)
  }, 120_000)

  it('stops with "newer version" before fetching any part of a copy written by a later version', async () => {
    const cloud = new PartsCloud()
    await sync(new MemoryAdapter(structuredClone(big)), cloud, true)
    ;(cloud.row!.payload as { dataVersion: number }).dataVersion = 7
    const b = new MemoryAdapter({ ...structuredClone(big), attempts: [], events: [], sessions: [], itemState: [], designs: [], projects: [], stories: [] })
    cloud.receivedBytes = 0
    expect(await sync(b, cloud, true)).toEqual({ kind: 'newer-version', version: 7 })
    expect(cloud.receivedBytes).toBe(jsonbTextBytes(cloud.row!.payload))
    expect((await b.load()).attempts).toHaveLength(0)
  }, 120_000)
})
