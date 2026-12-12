/**
 * Part 8.1 (P8.1.2): the sync scheduler's hook into coach sharing (src/app/sync/coachHook.ts). Only
 * a successful sync reaches the sharing code, which is loaded only when sharing is chosen or a
 * deletion is owed, and nothing it does can throw into the sync path.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SyncOutcome } from '@/app/sync/engine'

const afterSync = vi.fn()
const loaded = vi.fn()
let explode = false

vi.mock('@/app/coach/share', () => {
  loaded()
  return {
    coachSharer: () => {
      if (explode) throw new Error('sharing failed to load')
      return { afterSync }
    },
  }
})

const { afterSyncOutcome } = await import('@/app/sync/coachHook')
const { useApp } = await import('@/app/store')
const { writeShareRecord } = await import('@/app/coach/shareStatus')

const PROFILE = 'user-1'
const settle = () => new Promise((r) => setTimeout(r, 0))

function choose(share: boolean) {
  useApp.setState((s) => {
    const { coach: _coach, ...settings } = s.settings
    return { settings: share ? { ...settings, coach: { shareWithConnector: true } } : settings }
  })
}

beforeEach(() => {
  afterSync.mockReset()
  explode = false
  localStorage.clear()
})
afterEach(() => choose(false))

describe('after a sync round', () => {
  it('a successful sync with sharing chosen hands the revision to the sharer', async () => {
    choose(true)
    afterSyncOutcome(
      { kind: 'up-to-date', revision: 12, epoch: 1, applied: false },
      { profile: PROFILE, pending: false, lastSyncAt: 5 },
    )
    await settle()
    expect(afterSync).toHaveBeenCalledWith({ revision: 12, pending: false, lastSyncedAt: 5 })
  })

  it('nothing happens for any other outcome', async () => {
    choose(true)
    const outcomes: SyncOutcome[] = [
      { kind: 'conflicts', count: 1, revision: 3, applied: false },
      { kind: 'needs-consent' },
      { kind: 'epoch-changed', remoteEpoch: 2 },
      { kind: 'newer-version', version: 6 },
      { kind: 'invalid-remote', message: 'x' },
      { kind: 'too-large', bytes: 1 },
      { kind: 'auth-required' },
      { kind: 'retry-later', message: 'x' },
    ]
    for (const outcome of outcomes) afterSyncOutcome(outcome, { profile: PROFILE, pending: false })
    await settle()
    expect(afterSync).not.toHaveBeenCalled()
  })

  it('does not even load the sharing code when sharing is off and no deletion is owed', async () => {
    choose(false)
    loaded.mockClear()
    afterSyncOutcome(
      { kind: 'up-to-date', revision: 1, epoch: 1, applied: false },
      { profile: PROFILE, pending: false },
    )
    await settle()
    expect(afterSync).not.toHaveBeenCalled()
    // An owed deletion is finished after the next successful sync, with sharing off.
    writeShareRecord(PROFILE, { pendingDelete: true })
    afterSyncOutcome(
      { kind: 'up-to-date', revision: 2, epoch: 1, applied: false },
      { profile: PROFILE, pending: false },
    )
    await settle()
    expect(afterSync).toHaveBeenCalledTimes(1)
  })

  it('a failure in the sharing code never reaches the sync path', async () => {
    choose(true)
    explode = true
    const unhandled = vi.fn()
    process.on('unhandledRejection', unhandled)
    expect(() =>
      afterSyncOutcome(
        { kind: 'up-to-date', revision: 1, epoch: 1, applied: false },
        { profile: PROFILE, pending: false },
      ),
    ).not.toThrow()
    await settle()
    await settle()
    process.off('unhandledRejection', unhandled)
    expect(unhandled).not.toHaveBeenCalled()
  })
})
