/**
 * Part 6.1 (P6.1.3): the real API of a local Supabase stack, called the way a browser (or an
 * attacker holding the public key) would. Complements supabase/tests (pgTAP).
 */
import { describe, expect, it } from 'vitest'
import { anon, envelope, push, stack, testUser } from './helpers'

describe('access control through the public API', () => {
  it('refuses anonymous reads, writes and calls', async () => {
    const a = anon()
    const read = await a.from('progress').select('*')
    expect(read.error?.code).toBe('42501')
    expect((await push(a, 0, 0, crypto.randomUUID(), envelope(1))).error).not.toBeNull()
    expect((await a.rpc('pull_snapshot')).error).not.toBeNull()
    expect((await a.rpc('delete_my_account')).error).not.toBeNull()
  })

  it('keeps each user to their own rows, whatever the request says', async () => {
    const userA = await testUser('a')
    const userB = await testUser('b')
    expect((await push(userA.client, 0, 0, crypto.randomUUID(), envelope(1))).error).toBeNull()
    expect((await push(userA.client, 1, 1, crypto.randomUUID(), envelope(2))).error).toBeNull()

    expect((await userB.client.from('progress').select('*')).data).toEqual([])
    expect((await userB.client.rpc('pull_snapshot')).data).toEqual([])
    expect((await userB.client.from('backups').select('*')).data).toEqual([])
    const forged = await userB.client
      .from('progress')
      .insert({ user_id: userA.id, revision: 1, data_version: 5, payload: {}, size_bytes: 2 })
    expect(forged.error?.code).toBe('42501')
    const update = await userB.client.from('progress').update({ payload: {} }).eq('user_id', userA.id).select()
    expect(update.data ?? []).toEqual([])
    const del = await userB.client.from('backups').delete().eq('user_id', userA.id).select()
    expect(del.data ?? []).toEqual([])
    // A's data is intact.
    const mine = await userA.client.rpc('pull_snapshot')
    expect(mine.data?.[0]).toMatchObject({ revision: 2, epoch: 1 })
  })

  it('does not expose the private helpers', async () => {
    const user = await testUser('p')
    const res = await fetch(`${stack().url}/rest/v1/rpc/take_backup`, {
      method: 'POST',
      headers: {
        apikey: stack().publishableKey,
        Authorization: `Bearer ${user.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: '{}',
    })
    expect(res.ok).toBe(false)
  })
})

describe('the write protocol', () => {
  it('lets exactly one of two concurrent writers win', async () => {
    const user = await testUser('c')
    expect((await push(user.client, 0, 0, crypto.randomUUID(), envelope(1))).error).toBeNull()
    const results = await Promise.all([
      push(user.client, 1, 1, crypto.randomUUID(), envelope(2)),
      push(user.client, 1, 1, crypto.randomUUID(), envelope(3)),
      push(user.client, 1, 1, crypto.randomUUID(), envelope(4)),
    ])
    const ok = results.filter((r) => !r.error)
    expect(ok).toHaveLength(1)
    for (const r of results.filter((x) => x.error)) expect(r.error?.message).toBe('stale_revision')
    expect((await user.client.rpc('pull_snapshot')).data?.[0].revision).toBe(2)
  })

  it('applies a retried operation once when the first response was lost', async () => {
    const user = await testUser('l')
    const op = crypto.randomUUID()
    // The first request commits; pretend its response never arrived.
    await push(user.client, 0, 0, op, envelope(1))
    const retry = await push(user.client, 0, 0, op, envelope(1))
    expect(retry.error).toBeNull()
    expect(retry.data).toEqual([{ revision: 1, epoch: 1 }])
    expect((await user.client.rpc('pull_snapshot')).data?.[0].revision).toBe(1)
  })

  it('refuses a stale epoch after a reset, and a newer-format write cannot be downgraded', async () => {
    const user = await testUser('r')
    await push(user.client, 0, 0, crypto.randomUUID(), envelope(1, 6))
    expect((await push(user.client, 1, 1, crypto.randomUUID(), envelope(2, 5))).error?.message).toBe(
      'data_version_downgrade',
    )
    expect((await user.client.rpc('reset_progress', { p_expected_epoch: 1, p_keep_backup: true })).error).toBeNull()
    expect((await push(user.client, 2, 1, crypto.randomUUID(), envelope(3, 6))).error?.message).toBe('epoch_mismatch')
    const backups = await user.client.rpc('list_backups')
    expect(backups.data?.map((b: { reason: string }) => b.reason)).toEqual(['before-reset'])
  })

  it('refuses a snapshot over the size limit', async () => {
    const user = await testUser('s')
    const big = { ...envelope(1), data: { attempts: [], filler: 'x'.repeat(5_300_000) } }
    expect((await push(user.client, 0, 0, crypto.randomUUID(), big)).error?.message).toBe('snapshot_too_large')
  })

  it('deletes the account and everything with it', async () => {
    const user = await testUser('d')
    await push(user.client, 0, 0, crypto.randomUUID(), envelope(1))
    expect((await user.client.rpc('delete_my_account')).error).toBeNull()
    const again = await user.client.rpc('pull_snapshot')
    // The access token may still be valid until it expires, but nothing is left to read.
    expect(again.data ?? []).toEqual([])
  })
})
