/**
 * Part 6.1 (P6.1.1): the pure three-way merge used by cloud sync, its tombstones, the settings
 * split and the cloud envelope.
 */
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { DATA_VERSION, type Snapshot } from '@/domain/persistence/adapter'
import { parseImport } from '@/domain/persistence/exportImport'
import { derive } from '@/domain/replay'
import { contentHash, extends_, sameValue } from '@/domain/sync/canonical'
import { buildEnvelope, readEnvelope } from '@/domain/sync/envelope'
import { mergeSnapshots3, mergeTombstones, tombstoneFor, type MergeInput } from '@/domain/sync/merge'
import { splitSettings } from '@/domain/sync/settings'
import type { Attempt, Story } from '@/domain/types'
import { testContent } from '../helpers'
import v4 from '../fixtures/exports/v4.json'
import v5 from '../fixtures/exports/v5.json'

const golden = (): Snapshot => structuredClone(parseImport(JSON.stringify(v5)).snapshot)
const attempt = (s: Snapshot, id: string, answeredAt: number): Attempt => ({
  ...structuredClone(s.attempts[0]!),
  id,
  answeredAt,
  feedbackAt: answeredAt,
  startedAt: answeredAt - 1000,
})
const story = (id: string, title: string): Story => ({
  id,
  title,
  themes: [],
  situation: 's',
  task: 't',
  action: 'a',
  result: 'r',
  reflection: '',
  rehearsals: [],
  createdAt: 1,
  updatedAt: 1,
})
const merge = (input: MergeInput) => mergeSnapshots3(input)
const ids = (list: readonly { id: string }[]) => list.map((x) => x.id).sort()

describe('canonical comparison', () => {
  it('ignores key order and undefined properties', () => {
    expect(sameValue({ a: 1, b: { c: 2, d: undefined } }, { b: { c: 2 }, a: 1 })).toBe(true)
    expect(contentHash({ a: 1, b: 2 })).toBe(contentHash({ b: 2, a: 1 }))
    expect(contentHash({ a: 1 })).not.toBe(contentHash({ a: 2 }))
  })
  it('recognises a copy that only adds fields', () => {
    expect(extends_({ a: 1, r: { t: 'x', s: 1 } }, { a: 1, r: { t: 'x' } })).toBe(true)
    expect(extends_({ a: 1 }, { a: 2 })).toBe(false)
  })
})

describe('three-way merge: immutable records', () => {
  it('keeps every attempt and event created on either device, once', () => {
    const base = golden()
    const local = golden()
    const remote = golden()
    local.attempts.push(attempt(base, 'a-local', 1775100000000))
    remote.attempts.push(attempt(base, 'a-remote', 1775200000000))
    remote.events.push({
      id: 'e-remote',
      type: 'lesson-completed',
      at: 1775200000000,
      lessonId: 'x',
    } as Snapshot['events'][number])
    const r = merge({ base, local, remote })
    expect(r.conflicts).toEqual([])
    expect(ids(r.snapshot.attempts)).toEqual(ids([...base.attempts, { id: 'a-local' }, { id: 'a-remote' }]))
    expect(r.snapshot.events.filter((e) => e.id === 'e-remote')).toHaveLength(1)
    // Syncing the same thing again changes nothing.
    const again = merge({ base: r.snapshot, local: r.snapshot, remote: r.snapshot })
    expect(again.snapshot).toEqual(r.snapshot)
  })

  it('takes the copy that gained a field (a recall self-rating), with or without a base', () => {
    const base = golden()
    const local = golden()
    const remote = golden()
    local.attempts[0] = { ...local.attempts[0]!, recall: { text: 'x', dontKnow: false, at: 5, selfRating: 1 } }
    remote.attempts[0] = { ...remote.attempts[0]!, recall: { text: 'x', dontKnow: false, at: 5 } }
    for (const b of [base, undefined]) {
      const r = merge({ base: b, local, remote })
      expect(r.conflicts).toEqual([])
      expect(r.snapshot.attempts[0]!.recall?.selfRating).toBe(1)
    }
  })

  it('reports the same id with different content as an integrity conflict and keeps both copies', () => {
    const base = golden()
    const local = golden()
    const remote = golden()
    const [x, y] = (['knew', 'uncertain', 'guessed', 'did-not-know'] as const).filter(
      (c) => c !== base.attempts[0]!.confidence,
    )
    local.attempts[0] = { ...local.attempts[0]!, confidence: x! }
    remote.attempts[0] = { ...remote.attempts[0]!, confidence: y! }
    const r = merge({ base, local, remote })
    expect(r.conflicts).toHaveLength(1)
    expect(r.conflicts[0]).toMatchObject({ kind: 'attempt', reason: 'integrity', id: base.attempts[0]!.id })
    expect((r.conflicts[0]!.remote as Attempt).confidence).toBe(y)
    expect(r.snapshot.attempts[0]!.confidence).toBe(x)
  })

  it('never removes an attempt because one side lacks it', () => {
    const base = golden()
    const local = golden()
    const remote = golden()
    remote.attempts = remote.attempts.slice(1)
    expect(ids(merge({ base, local, remote }).snapshot.attempts)).toEqual(ids(base.attempts))
  })
})

describe('three-way merge: editable records', () => {
  it('keeps a change made on one side only', () => {
    const base = golden()
    const local = golden()
    const remote = golden()
    remote.itemState[0] = { ...remote.itemState[0]!, note: 'cloud note', updatedAt: 9 }
    const r = merge({ base, local, remote })
    expect(r.conflicts).toEqual([])
    expect(r.snapshot.itemState[0]!.note).toBe('cloud note')
  })

  it('combines independent changes to different fields', () => {
    const base = golden()
    const local = golden()
    const remote = golden()
    local.itemState[0] = { ...local.itemState[0]!, bookmarked: false, updatedAt: 10 }
    remote.itemState[0] = { ...remote.itemState[0]!, note: 'cloud note', updatedAt: 11 }
    const r = merge({ base, local, remote })
    expect(r.conflicts).toEqual([])
    expect(r.snapshot.itemState[0]).toMatchObject({ bookmarked: false, note: 'cloud note', updatedAt: 11 })
  })

  it('reports two different edits of the same note as a conflict and loses neither', () => {
    const base = golden()
    const local = golden()
    const remote = golden()
    local.itemState[0] = { ...local.itemState[0]!, note: 'from laptop', bookmarked: false, updatedAt: 10 }
    remote.itemState[0] = { ...remote.itemState[0]!, note: 'from desktop', updatedAt: 11 }
    const r = merge({ base, local, remote })
    expect(r.conflicts).toHaveLength(1)
    expect(r.conflicts[0]).toMatchObject({ kind: 'itemState', reason: 'both-changed', fields: ['note'] })
    expect(r.snapshot.itemState[0]!.note).toBe('from laptop')
    expect((r.conflicts[0]!.remote as { note: string }).note).toBe('from desktop')
    // The compatible change (the bookmark) is in the proposed merge.
    expect(r.conflicts[0]!.proposed).toMatchObject({ bookmarked: false, note: 'from laptop' })
  })

  it('merges project records by id and reports a stage edited differently on both sides', () => {
    const base = golden()
    const local = golden()
    const remote = golden()
    const lp = local.projects[0]!
    const rp = remote.projects[0]!
    lp.testReports.push({ id: 'tr-local', command: 'mvn test', output: '', at: 20 })
    rp.observations.push({
      id: 'ob-remote',
      kind: 'performance',
      title: 't',
      expected: 'e',
      observed: 'o',
      explanation: 'x',
      createdAt: 21,
      updatedAt: 21,
    })
    lp.updatedAt = 20
    rp.updatedAt = 21
    const ok = merge({ base, local, remote })
    expect(ok.conflicts).toEqual([])
    expect(ok.snapshot.projects[0]!.testReports.map((t) => t.id)).toContain('tr-local')
    expect(ok.snapshot.projects[0]!.observations.map((o) => o.id)).toContain('ob-remote')

    const stage = Object.keys(lp.stages)[0]!
    lp.stages[stage] = { ...lp.stages[stage]!, note: 'laptop', updatedAt: 30 }
    rp.stages[stage] = { ...rp.stages[stage]!, note: 'desktop', updatedAt: 31 }
    const bad = merge({ base, local, remote })
    expect(bad.conflicts).toHaveLength(1)
    expect(bad.conflicts[0]!.fields).toEqual([`stages.${stage}`])
    expect(bad.snapshot.projects[0]!.stages[stage]!.note).toBe('laptop')
  })

  it('treats a changed design graph on both sides as a conflict, not a deep merge', () => {
    const base = golden()
    const local = golden()
    const remote = golden()
    local.designs[0]!.graph = { ...local.designs[0]!.graph, nodes: [] }
    remote.designs[0]!.graph = { ...remote.designs[0]!.graph, edges: [] }
    const r = merge({ base, local, remote })
    expect(r.conflicts.map((c) => c.fields)).toEqual([['graph']])
  })

  it('unites story rehearsals', () => {
    const base = golden()
    base.stories = [story('s1', 'Outage')]
    const local = structuredClone(base)
    const remote = structuredClone(base)
    local.stories[0]!.rehearsals.push({ at: 100, seconds: 60 })
    remote.stories[0]!.rehearsals.push({ at: 200, seconds: 90 })
    const r = merge({ base, local, remote })
    expect(r.conflicts).toEqual([])
    expect(r.snapshot.stories[0]!.rehearsals).toHaveLength(2)
  })
})

describe('deletions and tombstones', () => {
  it('applies a deletion when the other side did not change the record', () => {
    const base = golden()
    const local = golden()
    const remote = golden()
    local.designs = local.designs.slice(1)
    const r = merge({ base, local, remote })
    expect(r.conflicts).toEqual([])
    expect(ids(r.snapshot.designs)).toEqual(ids(local.designs))
    expect(r.stats.deleted).toBe(1)
  })

  it('reports a deletion against an edit and keeps the edited copy', () => {
    const base = golden()
    const local = golden()
    const remote = golden()
    const deleted = local.designs.shift()!
    remote.designs[0] = { ...remote.designs[0]!, sectionAnswers: { functional: 'more' }, updatedAt: 99 }
    const r = merge({ base, local, remote })
    expect(r.conflicts).toHaveLength(1)
    expect(r.conflicts[0]).toMatchObject({ kind: 'design', id: deleted.id, reason: 'deleted-and-edited' })
    expect(r.conflicts[0]!.local).toBeUndefined()
    expect(ids(r.snapshot.designs)).toContain(deleted.id)
  })

  it('does not restore a deleted record from a device without a common base', () => {
    const cloud = golden()
    const stale = golden()
    const removed = cloud.designs.shift()!
    const tomb = tombstoneFor('design', removed, 50)
    const r = merge({ base: undefined, local: stale, remote: cloud, remoteTombstones: [tomb] })
    expect(ids(r.snapshot.designs)).not.toContain(removed.id)
    expect(r.tombstones).toEqual([tomb])
  })

  it('keeps new work under the id of a deleted record (a design started again)', () => {
    const cloud = golden()
    const device = golden()
    const removed = cloud.designs.shift()!
    device.designs[0] = { ...device.designs[0]!, startedAt: 777, updatedAt: 777 }
    const r = merge({
      base: undefined,
      local: device,
      remote: cloud,
      remoteTombstones: [tombstoneFor('design', removed, 50)],
    })
    expect(ids(r.snapshot.designs)).toContain(removed.id)
  })

  it('unites tombstones without duplicates, in a stable order', () => {
    const t1 = { kind: 'story' as const, id: 'b', hash: '00000000000001', at: 5 }
    const t2 = { kind: 'story' as const, id: 'a', hash: '00000000000002', at: 3 }
    expect(mergeTombstones([t1, t2], [{ ...t1, at: 2 }])).toEqual([t2, { ...t1, at: 2 }])
  })
})

describe('settings', () => {
  it('shares study settings and keeps device settings local', () => {
    const base = golden()
    const local = golden()
    const remote = golden()
    local.settings.theme = 'light'
    remote.settings.theme = 'dark'
    remote.settings.interviewDate = '2027-01-10'
    const r = merge({ base, local, remote })
    expect(r.conflicts).toEqual([])
    expect(r.snapshot.settings).toMatchObject({ theme: 'light', interviewDate: '2027-01-10' })
    expect(Object.keys(splitSettings(r.snapshot.settings).device)).toContain('theme')
  })

  it('reports different changes to the same shared setting', () => {
    const base = golden()
    const local = golden()
    const remote = golden()
    local.settings.interviewDate = '2027-02-01'
    remote.settings.interviewDate = '2027-03-01'
    const r = merge({ base, local, remote })
    expect(r.conflicts).toMatchObject([{ kind: 'settings', fields: ['interviewDate'] }])
    expect(r.snapshot.settings.interviewDate).toBe('2027-02-01')
  })
})

describe('settings on a first sync without a common base', () => {
  // A fresh browser (no records, default settings) signing in to an account whose cloud profile
  // already has a study plan. Reported from production: the absent local plan showed as "deleted".
  const plan = {
    minutes: 45,
    daysPerWeek: 5,
    priorities: ['kafka'],
    foundations: 'as-needed',
    preferred: [],
    balance: 'balanced',
  } as unknown as NonNullable<Snapshot['settings']['plan']>
  const pristine = (): Snapshot => ({
    ...golden(),
    attempts: [],
    events: [],
    sessions: [],
    itemState: [],
    designs: [],
    projects: [],
    stories: [],
    settings: { theme: 'system', dailyReviewCap: 30 },
  })
  const cloud = (): Snapshot => {
    const s = golden()
    s.settings = { ...s.settings, plan, dailyReviewCap: 12, recallFirst: true }
    return s
  }

  it('adopts the cloud’s shared settings into a pristine profile, with no conflict, keeping device settings', () => {
    const local = pristine()
    local.settings.theme = 'light'
    const remote = cloud()
    const r = merge({ base: undefined, local, remote })
    expect(r.conflicts).toEqual([])
    expect(r.snapshot.settings).toMatchObject({
      plan,
      dailyReviewCap: 12,
      recallFirst: true,
      interviewDate: remote.settings.interviewDate,
      theme: 'light',
    })
    // Every cloud record is kept.
    expect(r.snapshot.attempts).toEqual(remote.attempts)
    expect(r.snapshot.events).toEqual(remote.events)
  })

  it('still reports a value set on the pristine device that competes with the cloud’s', () => {
    const local = pristine()
    local.settings.interviewDate = '2027-05-01'
    const remote = cloud()
    const r = merge({ base: undefined, local, remote })
    expect(r.conflicts).toMatchObject([{ kind: 'settings', fields: ['interviewDate'] }])
    expect(r.snapshot.settings.interviewDate).toBe('2027-05-01')
  })

  it('still reports a missing plan when this device has learning records (not pristine)', () => {
    const local = golden()
    delete local.settings.plan
    const remote = cloud()
    const r = merge({ base: undefined, local, remote })
    expect(r.conflicts).toMatchObject([{ kind: 'settings', fields: expect.arrayContaining(['plan']) }])
  })

  it('with a common base, deleting the plan on one device while the other edits it is still a conflict', () => {
    const base = cloud()
    const local = cloud()
    const remote = cloud()
    delete local.settings.plan
    remote.settings.plan = { ...plan, minutes: 60 }
    const r = merge({ base, local, remote })
    expect(r.conflicts).toMatchObject([{ kind: 'settings', fields: expect.arrayContaining(['plan']) }])
  })

  it('with a common base, deleting the plan on one device while the other left it applies the deletion', () => {
    const base = cloud()
    const local = cloud()
    const remote = cloud()
    delete local.settings.plan
    const r = merge({ base, local, remote })
    expect(r.conflicts).toEqual([])
    expect(r.snapshot.settings.plan).toBeUndefined()
  })
})

describe('cloud envelope', () => {
  it('round-trips a snapshot with its tombstones', () => {
    const s = golden()
    const t = [tombstoneFor('story', story('x', 'y'), 1)]
    const read = readEnvelope(JSON.parse(JSON.stringify(buildEnvelope(s, t))))
    expect(read).toEqual({ ok: true, snapshot: s, tombstones: t })
  })
  it('migrates an older data version and refuses a newer one', () => {
    const older = { syncFormat: 1, dataVersion: 4, data: (v4 as { data: unknown }).data, tombstones: [] }
    const read = readEnvelope(older)
    expect(read.ok && read.migratedFrom).toBe(4)
    expect(read.ok && read.snapshot.dataVersion).toBe(DATA_VERSION)
    expect(readEnvelope({ ...buildEnvelope(golden(), []), dataVersion: DATA_VERSION + 1 })).toMatchObject({
      ok: false,
      reason: 'newer-data',
    })
    // Part 9B.1: format 2 (history parts) is read; a format after it is not.
    expect(readEnvelope({ ...buildEnvelope(golden(), []), syncFormat: 3 })).toMatchObject({
      ok: false,
      reason: 'newer-format',
    })
    expect(readEnvelope({ ...buildEnvelope(golden(), []), syncFormat: 2 })).toMatchObject({ ok: false, reason: 'invalid' })
    expect(readEnvelope({ nope: true })).toMatchObject({ ok: false, reason: 'invalid' })
  })
})

describe('replay after a merge', async () => {
  const content = await testContent()
  it('gives the same derived progress whichever device merges, and the same as a single history', () => {
    const base = golden()
    const a = golden()
    const b = golden()
    a.attempts.push(attempt(base, 'dev-a-1', 1775100000000), attempt(base, 'dev-a-2', 1775100500000))
    b.attempts.push(attempt(base, 'dev-b-1', 1775100200000))
    const onA = merge({ base, local: a, remote: b }).snapshot
    const onB = merge({ base, local: b, remote: a }).snapshot
    const single = [...a.attempts, ...b.attempts.filter((x) => x.id === 'dev-b-1')]
    const now = 1775200000000
    const d = (attempts: Attempt[]) => derive(content, attempts, base.settings.interviewDate, now)
    for (const key of ['mastery', 'reviews', 'weaknesses', 'conceptEvidence', 'summary'] as const) {
      expect(d(onA.attempts)[key], key).toEqual(d(onB.attempts)[key])
      expect(d(onA.attempts)[key], key).toEqual(d(single)[key])
    }
  })
})

describe('properties', () => {
  const g = golden()
  const pool = Array.from({ length: 12 }, (_, i) => attempt(g, `p-${i}`, 1775000000000 + i * 1000))
  const subset = fc.subarray(pool.map((_, i) => i))
  const withAttempts = (idx: number[]) => ({ ...golden(), attempts: idx.map((i) => pool[i]!) })

  it('a merge contains every attempt from either side exactly once, and merging again changes nothing', () => {
    fc.assert(
      fc.property(subset, subset, subset, (bi, li, ri) => {
        const r = merge({ base: withAttempts(bi), local: withAttempts(li), remote: withAttempts(ri) })
        const got = r.snapshot.attempts.map((a) => a.id)
        expect(new Set(got).size).toBe(got.length)
        expect(new Set(got)).toEqual(new Set([...li, ...ri].map((i) => pool[i]!.id)))
        expect(r.conflicts).toEqual([])
        const again = merge({ base: r.snapshot, local: r.snapshot, remote: withAttempts(ri) })
        expect(new Set(again.snapshot.attempts.map((a) => a.id))).toEqual(new Set(got))
      }),
    )
  })

  it('a deleted story does not come back from a stale device, and nothing is lost silently', () => {
    const stories = Array.from({ length: 6 }, (_, i) => story(`s-${i}`, `Story ${i}`))
    fc.assert(
      fc.property(fc.subarray([0, 1, 2, 3, 4, 5]), fc.boolean(), (deleted, withBase) => {
        const before = { ...golden(), stories }
        const cloud = { ...golden(), stories: stories.filter((_, i) => !deleted.includes(i)) }
        const tombs = deleted.map((i) => tombstoneFor('story', stories[i]!, 10))
        const r = merge({ base: withBase ? before : undefined, local: before, remote: cloud, remoteTombstones: tombs })
        expect(ids(r.snapshot.stories)).toEqual(ids(cloud.stories))
        expect(r.conflicts).toEqual([])
      }),
    )
  })

  it('every conflict keeps the other side’s copy', () => {
    fc.assert(
      fc.property(fc.string(), fc.string(), (x, y) => {
        fc.pre(x !== y)
        const base = golden()
        const local = golden()
        const remote = golden()
        local.itemState[0] = { ...local.itemState[0]!, note: x }
        remote.itemState[0] = { ...remote.itemState[0]!, note: y }
        const r = merge({ base, local, remote })
        const kept = [r.snapshot.itemState[0]!.note, ...r.conflicts.map((c) => (c.remote as { note?: string }).note)]
        expect(kept).toContain(x)
        expect(kept).toContain(y)
      }),
    )
  })
})
