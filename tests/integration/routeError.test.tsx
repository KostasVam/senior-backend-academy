/**
 * A page whose code cannot be downloaded (offline, or replaced by a new version) is reported
 * inside the shell, so the navigation stays usable, with a way to reload.
 */
import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { isChunkLoadError } from '@/app/chunkError'
import { NAV } from '@/app/nav'
import { bootApp, renderAt } from './harness'

// The page's export fails as a failed download would; the route's lazy loader rethrows it.
vi.mock('@/features/bookmarks/BookmarksPage', () => ({
  get BookmarksPage() {
    throw new TypeError('Failed to fetch dynamically imported module: https://example.test/assets/BookmarksPage-abc.js')
  },
}))

describe('a page that cannot be loaded', () => {
  it('recognises the errors browsers give for a failed module download', () => {
    expect(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: x'))).toBe(true)
    expect(isChunkLoadError(new TypeError('Importing a module script failed.'))).toBe(true)
    expect(isChunkLoadError(new Error('error loading dynamically imported module'))).toBe(true)
    expect(isChunkLoadError(new Error('Cannot read properties of undefined'))).toBe(false)
  })

  it('is reported inside the shell with a reload, and the navigation still works', async () => {
    await bootApp()
    renderAt('/bookmarks')
    expect(await screen.findByRole('heading', { level: 1, name: 'This page could not be loaded' }, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reload the page' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: new RegExp(NAV[0]!.label) }).length).toBeGreaterThan(0)
    // The module address is kept out of the main message, under technical details.
    expect(screen.getByText('Technical details')).toBeInTheDocument()
  })
})
