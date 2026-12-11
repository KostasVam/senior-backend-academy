/**
 * Part 6.1 (P6.1.6): the sync engine against the local Supabase stack. Synthetic users and
 * fixture data only; tests/cloud/globalSetup.ts refuses any non-local URL.
 */
import { describe, expect, it } from 'vitest'
import { syncOnce } from '@/app/sync/engine'
import { RemoteError, supabaseRemote, type Remote } from '@/app/sync/remote'
import type { Snapshot } from '@/domain/persistence/adapter'
import { parseImport } from '@/domain/persistence/exportImport'
import { MemoryAdapter } from '@/domain/persistence/memory'
import type { Attempt } from '@/domain/types'
import v5 from '../fixtures/exports/v5.json'
import { testUser } from './helpers'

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
const attempt = (id: string): Attempt => ({ ...structuredClone(golden().attempts[0]!), id })
const ids = async (d: MemoryAdapter) => (await d.load()).attempts.map((a) => a.id).sort()

describe('sync engine with the local database', () => {
  it('two devices converge, and concurrent pushes never overwrite each other', async () => {
    const user = await testUser('engine')
    const remote = supabaseRemote(user.client)
    const a = new MemoryAdapter(golden())
    const b = new MemoryAdapter(empty())
    expect(await syncOnce(a, remote, { userId: user.id, consent: true })).toMatchObject({
      kind: 'up-to-date',
      revision: 1,
    })
    expect(await syncOnce(b, remote, { userId: user.id, consent: true })).toMatchObject({
      kind: 'up-to-date',
      applied: true,
    })
    await a.putAttempts([attempt('race-a')])
    await b.putAttempts([attempt('race-b')])
    const [ra, rb] = await Promise.all([
      syncOnce(a, remote, { userId: user.id }),
      syncOnce(b, remote, { userId: user.id }),
    ])
    expect([ra.kind, rb.kind]).toEqual(['up-to-date', 'up-to-date'])
    await syncOnce(a, remote, { userId: user.id })
    await syncOnce(b, remote, { userId: user.id })
    expect(await ids(a)).toEqual(await ids(b))
    expect(await ids(a)).toEqual(expect.arrayContaining(['race-a', 'race-b']))
  })

  it('a push whose response was lost is committed once', async () => {
    const user = await testUser('lost')
    const real = supabaseRemote(user.client)
    let lose = false
    const flaky: Remote = {
      pull: () => real.pull(),
      push: async (r) => {
        const result = await real.push(r)
        if (lose) {
          lose = false
          throw new RemoteError('network')
        }
        return result
      },
    }
    const a = new MemoryAdapter(golden())
    await syncOnce(a, flaky, { userId: user.id, consent: true })
    await a.putAttempts([attempt('lost-response')])
    lose = true
    expect(await syncOnce(a, flaky, { userId: user.id })).toMatchObject({ kind: 'retry-later' })
    expect(await syncOnce(a, flaky, { userId: user.id })).toMatchObject({ kind: 'up-to-date', revision: 2 })
    expect((await real.pull())!.revision).toBe(2)
  })
})
