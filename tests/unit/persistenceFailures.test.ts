/**
 * Part 9B (P9B.10): what the learner is told when storage fails, and repeated imports. Cloud sync
 * scenarios (two devices, interrupted and repeated pushes, another account's profile, an
 * unreachable cloud, the size limit) are in syncEngine.test.ts; two tabs in tests/e2e/tabs.spec.ts.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { bootstrap, openProfile, recordAttempts, reloadFromStorage, updateSettings, useApp, writesSettled } from '@/app/store'
import { MemoryAdapter } from '@/domain/persistence/memory'
import { mergeSnapshots } from '@/domain/persistence/exportImport'
import type { Snapshot } from '@/domain/persistence/adapter'
import { makeAttempt, testContent } from '../helpers'

/** A browser whose storage is full: every write is refused as IndexedDB refuses it. */
class FullAdapter extends MemoryAdapter {
  override putAttempts(): Promise<void> {
    return Promise.reject(new DOMException('The quota has been exceeded.', 'QuotaExceededError'))
  }
  override putSettings(): Promise<void> {
    return Promise.reject(new DOMException('The quota has been exceeded.', 'QuotaExceededError'))
  }
  override patchSettings(): Promise<void> {
    return Promise.reject(new DOMException('The quota has been exceeded.', 'QuotaExceededError'))
  }
}

afterEach(() => useApp.setState({ saveError: null }))

describe('storage failures', () => {
  it('a refused write is shown as not saved, never as saved', async () => {
    const content = await testContent()
    await bootstrap({ adapter: new FullAdapter(), content })
    recordAttempts([makeAttempt({ itemId: content.questions[0]!.id })])
    await writesSettled()
    expect(useApp.getState().saveError).toMatch(/storage for this site is full, so this change was not saved/)
    // The answer stays on screen for this visit, so the learner can export it.
    expect(useApp.getState().attempts).toHaveLength(1)
  })

  it('a refused settings write is reported too', async () => {
    const content = await testContent()
    await bootstrap({ adapter: new FullAdapter(), content })
    updateSettings({ theme: 'dark' })
    await writesSettled()
    expect(useApp.getState().saveError).toMatch(/not saved/)
  })

  it('switching to another profile finishes this one’s writes first and shows only the other one', async () => {
    const content = await testContent()
    const first = new MemoryAdapter()
    await bootstrap({ adapter: first, content })
    const attempt = makeAttempt({ itemId: content.questions[0]!.id })
    recordAttempts([attempt])
    // No wait: the switch itself must not lose the pending write.
    const second = new MemoryAdapter()
    await openProfile('user-2', second)
    expect((await first.readForSync()).snapshot.attempts.map((a) => a.id)).toEqual([attempt.id])
    expect(useApp.getState().attempts).toEqual([])
    expect((await second.readForSync()).snapshot.attempts).toEqual([])
  })
})

describe('repeated imports', () => {
  it('merging the same file twice changes nothing the second time', async () => {
    const content = await testContent()
    const base: Snapshot = (await new MemoryAdapter().readForSync()).snapshot
    const file: Snapshot = {
      ...base,
      attempts: [makeAttempt({ itemId: content.questions[0]!.id }), makeAttempt({ itemId: content.questions[1]!.id })],
    }
    const once = mergeSnapshots(base, file)
    const twice = mergeSnapshots(once, file)
    expect(twice).toEqual(once)
    expect(twice.attempts).toHaveLength(2)
  })
})

/** Storage whose reads wait until `release` is called, so a test can act while a read is running. */
class SlowReads extends MemoryAdapter {
  private gate: (() => void) | undefined
  reads = 0
  release(): void {
    this.gate?.()
  }
  override async readForSync() {
    this.reads++
    // As an IndexedDB read-only transaction: what it returns is fixed when it starts.
    const read = structuredClone(await super.readForSync())
    if (this.reads === 1) await new Promise<void>((resolve) => (this.gate = resolve))
    return read
  }
}

describe('reloading what is stored', () => {
  it('a change made while the stored data was being read is kept, on screen and in storage', async () => {
    const content = await testContent()
    const slow = new SlowReads()
    await bootstrap({ adapter: slow, content })
    const reload = reloadFromStorage({ otherTab: true })
    await new Promise((r) => setTimeout(r, 10))
    // The learner changes something in this tab while the other tab's change is being read.
    updateSettings({ theme: 'dark' })
    slow.release()
    await reload
    expect(useApp.getState().settings.theme).toBe('dark')
    await writesSettled()
    expect((await slow.readForSync()).snapshot.settings.theme).toBe('dark')
    // The read was repeated instead of showing the one that missed the change.
    expect(slow.reads).toBeGreaterThanOrEqual(3)
  })

  // Part 9B review (wave 2).
  it('a read of the profile that was open is dropped when another profile opens meanwhile', async () => {
    const content = await testContent()
    const slow = new SlowReads()
    await bootstrap({ adapter: slow, content })
    await recordAttempts([makeAttempt({ id: 'old-profile', itemId: 'collections-map-001' })])
    await writesSettled()
    const reload = reloadFromStorage({ otherTab: true })
    await new Promise((r) => setTimeout(r, 10))
    await openProfile('someone-else', new MemoryAdapter())
    slow.release()
    await reload
    expect(useApp.getState().attempts).toEqual([])
  })

  it('a reload that keeps meeting local changes tries again later instead of giving up', async () => {
    const content = await testContent()
    const busy = new (class extends MemoryAdapter {
      reads = 0
      override async readForSync() {
        this.reads++
        const read = structuredClone(await super.readForSync())
        // For the first three reads the learner changes something while the read runs.
        if (this.reads <= 3) updateSettings({ theme: this.reads % 2 ? 'dark' : 'light' })
        return read
      }
    })()
    await bootstrap({ adapter: busy, content })
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const shown = useApp.getState().attempts
      // Another tab stores an answer.
      await busy.putAttempts([makeAttempt({ id: 'from-the-other-tab', itemId: 'collections-map-001' })])
      const first = reloadFromStorage({ otherTab: true })
      await vi.advanceTimersByTimeAsync(1_000)
      await first
      expect(useApp.getState().attempts).toBe(shown)
      await vi.advanceTimersByTimeAsync(5_000)
      expect(useApp.getState().attempts.map((a) => a.id)).toContain('from-the-other-tab')
    } finally {
      vi.useRealTimers()
    }
  })
})

