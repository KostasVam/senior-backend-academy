/** Part 9B (P9B.12): developer diagnostics are off unless asked for, and stay in the console. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { diagnose, diagnosticsEnabled, resetDiagnostics } from '@/domain/diagnostics'
import { timed } from '@/domain/perf'

afterEach(() => {
  localStorage.removeItem('sba:diagnostics')
  resetDiagnostics()
  vi.restoreAllMocks()
})

describe('developer diagnostics', () => {
  it('are off by default and log nothing', () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {})
    expect(diagnosticsEnabled()).toBe(false)
    diagnose('x', { n: 1 })
    timed('work', () => 1)
    expect(info).not.toHaveBeenCalled()
  })

  it('log timings and events to the console when the flag is set', () => {
    localStorage.setItem('sba:diagnostics', '1')
    resetDiagnostics()
    const info = vi.spyOn(console, 'info').mockImplementation(() => {})
    const fetch = vi.spyOn(globalThis, 'fetch')
    timed('work', () => 1)
    diagnose('sync-too-large', { bytes: 6, limit: 5 })
    expect(info).toHaveBeenCalledWith('[sba:timing]', expect.objectContaining({ name: 'work' }))
    expect(info).toHaveBeenCalledWith('[sba:sync-too-large]', { bytes: 6, limit: 5 })
    expect(fetch).not.toHaveBeenCalled()
  })
})
