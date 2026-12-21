/**
 * Part 6.1 (P6.1.7): backups, restore, reset and deletion against the local Supabase stack.
 * Synthetic users and fixture data only.
 */
import { describe, expect, it } from 'vitest'
import { syncOnce } from '@/app/sync/engine'
import { deleteCloudData, readBackup, resetCloud, restoreBackup } from '@/app/sync/recovery'
import { supabaseRemote } from '@/app/sync/remote'
import type { Snapshot } from '@/domain/persistence/adapter'
import { parseImport } from '@/domain/persistence/exportImport'
import { MemoryAdapter } from '@/domain/persistence/memory'
import { tombstoneFor } from '@/domain/sync/merge'
import type { Attempt } from '@/domain/types'
import v5 from '../fixtures/exports/v5.json'
import { admin, testUser } from './helpers'

const golden = (): Snapshot => structuredClone(parseImport(JSON.stringify(v5)).snapshot)
const empty = (settings: Snapshot['settings']): Snapshot => ({
  ...golden(),
  attempts: [],
  events: [],
  sessions: [],
  itemState: [],
  designs: [],
  projects: [],
  stories: [],
  settings,
})
const attempt = (id: string): Attempt => ({ ...structuredClone(golden().attempts[0]!), id })

describe('cloud recovery', () => {
  it('restores a backup as a new revision and keeps attempts made since', async () => {
    const user = await testUser('restore')
    const remote = supabaseRemote(user.client)
    const a = new MemoryAdapter(golden())
    const b = new MemoryAdapter(empty(golden().settings))
    await syncOnce(a, remote, { userId: user.id, consent: true })
    await syncOnce(b, remote, { userId: user.id, consent: true })
    const design = golden().designs[0]!
    await a.deleteDesign(design.id, tombstoneFor('design', design, 1))
    await a.putAttempts([attempt('after-backup')])
    // A conflict makes the database keep a backup of the revision before it.
    await syncOnce(a, remote, { userId: user.id })
    await syncOnce(b, remote, { userId: user.id })
    const backups = await remote.listBackups()
    const withDesign = backups.find((x) => x.revision === 1)
    if (!withDesign) {
      // The first push always records a backup (supabase/migrations: the first revision is due).
      throw new Error(`no backup of revision 1: ${JSON.stringify(backups.map((x) => [x.revision, x.reason]))}`)
    }
    expect((await readBackup(a, remote, withDesign.id)).snapshot.designs.map((d) => d.id)).toContain(design.id)
    const { revision } = await restoreBackup(a, remote, withDesign.id)
    expect(revision).toBeGreaterThan(2)
    const local = await a.load()
    expect(local.designs.map((d) => d.id)).toContain(design.id)
    expect(local.attempts.map((x) => x.id)).toContain('after-backup')
    await syncOnce(a, remote, { userId: user.id })
    await syncOnce(b, remote, { userId: user.id })
    expect((await b.load()).designs.map((d) => d.id)).toContain(design.id)
    expect((await b.load()).attempts.map((x) => x.id)).toContain('after-backup')
  })

  it('a reset stops other devices; they upload again only with consent', async () => {
    const user = await testUser('reset')
    const remote = supabaseRemote(user.client)
    const a = new MemoryAdapter(golden())
    const b = new MemoryAdapter(empty(golden().settings))
    await syncOnce(a, remote, { userId: user.id, consent: true })
    await syncOnce(b, remote, { userId: user.id, consent: true })
    expect(await resetCloud(a, remote, { keepBackup: true, clearLocal: true, empty })).toEqual({ epoch: 2 })
    expect((await a.load()).attempts).toEqual([])
    expect((await remote.pull())!.payload).toBeNull()
    expect((await remote.listBackups()).some((x) => x.reason === 'before-reset')).toBe(true)
    expect(await syncOnce(b, remote, { userId: user.id })).toEqual({ kind: 'epoch-changed', remoteEpoch: 2 })
    expect((await remote.pull())!.payload).toBeNull()
    expect(await syncOnce(a, remote, { userId: user.id })).toEqual({ kind: 'needs-consent' })
  })

  it('deletes cloud progress and backups, keeping the device’s copy', async () => {
    const user = await testUser('delete')
    const remote = supabaseRemote(user.client)
    const a = new MemoryAdapter(golden())
    await syncOnce(a, remote, { userId: user.id, consent: true })
    await deleteCloudData(a, remote)
    expect(await remote.pull()).toBeNull()
    expect(await remote.listBackups()).toEqual([])
    expect((await a.load()).attempts).toHaveLength(golden().attempts.length)
    expect(await syncOnce(a, remote, { userId: user.id })).toEqual({ kind: 'needs-consent' })
  })

  it('deletes the account and everything it owns', async () => {
    const user = await testUser('account')
    const remote = supabaseRemote(user.client)
    await syncOnce(new MemoryAdapter(golden()), remote, { userId: user.id, consent: true })
    await remote.deleteAccount()
    const { data } = await admin().auth.admin.getUserById(user.id)
    expect(data.user).toBeNull()
    const rows = await admin().from('progress').select('user_id').eq('user_id', user.id)
    expect(rows.data).toEqual([])
    const backups = await admin().from('backups').select('id').eq('user_id', user.id)
    expect(backups.data).toEqual([])
  })
})
