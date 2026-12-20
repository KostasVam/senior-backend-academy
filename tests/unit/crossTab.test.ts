/**
 * Part 9B (P9B.10): tabs of one profile reload what is stored when another tab stores a change,
 * with or without cloud sync. Messages name the profile and the kind of change, never data.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { announceChange, listenForChanges } from '@/app/crossTab'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
let stop: (() => void) | undefined
afterEach(() => {
  stop?.()
  stop = undefined
})

describe('the cross-tab channel', () => {
  it('reloads a visible tab when another tab stored a change to the same profile', async () => {
    const reload = vi.fn(async () => {})
    stop = listenForChanges({ profile: () => 'user-1', reload })
    const other = new BroadcastChannel('sba-store')
    other.postMessage({ profile: 'user-1', kind: 'replace' })
    other.postMessage({ profile: 'user-1', kind: 'write' })
    await wait(500)
    expect(reload).toHaveBeenCalledTimes(1)
    other.close()
  })

  it('ignores changes to another profile', async () => {
    const reload = vi.fn(async () => {})
    stop = listenForChanges({ profile: () => undefined, reload })
    const other = new BroadcastChannel('sba-store')
    other.postMessage({ profile: 'user-2', kind: 'write' })
    await wait(500)
    expect(reload).not.toHaveBeenCalled()
    other.close()
  })

  it('announces a change with the profile and kind only, coalesced', async () => {
    stop = listenForChanges({ profile: () => undefined, reload: async () => {} })
    const other = new BroadcastChannel('sba-store')
    const received: unknown[] = []
    other.onmessage = (e) => received.push(e.data)
    announceChange(undefined, 'write')
    announceChange(undefined, 'replace')
    announceChange(undefined, 'write')
    await wait(500)
    expect(received).toEqual([{ profile: 'local', kind: 'replace' }])
    other.close()
  })

  it('reloads a hidden tab only when it is shown again', async () => {
    const reload = vi.fn(async () => {})
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    stop = listenForChanges({ profile: () => undefined, reload })
    const other = new BroadcastChannel('sba-store')
    other.postMessage({ profile: 'local', kind: 'write' })
    await wait(400)
    expect(reload).not.toHaveBeenCalled()
    visibility.mockReturnValue('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    // At once, not after the delay a visible tab waits for: a hidden tab could otherwise write its
    // old settings over the other tab's change in the meantime.
    expect(reload).toHaveBeenCalledTimes(1)
    await wait(400)
    expect(reload).toHaveBeenCalledTimes(1)
    other.close()
    visibility.mockRestore()
  })

  it('announces each profile changed within the interval, so a quick switch loses no message', async () => {
    stop = listenForChanges({ profile: () => 'user-b', reload: async () => {} })
    const other = new BroadcastChannel('sba-store')
    const received: unknown[] = []
    other.onmessage = (e) => received.push(e.data)
    announceChange('user-a', 'write')
    announceChange('user-b', 'replace')
    announceChange('user-a', 'write')
    await wait(500)
    expect(received).toEqual([
      { profile: 'user-a', kind: 'write' },
      { profile: 'user-b', kind: 'replace' },
    ])
    other.close()
  })
})
