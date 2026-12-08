/**
 * Part 5.1 (P5.1.6): when the browser asks to save data, the app does not download itself for
 * offline use on its own; Settings says so and offers to do it.
 */
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { saveDataRequested } from '@/app/background'
import { OfflineCard } from '@/features/settings/OfflineCard'

function stubBrowser(saveData: boolean) {
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: { controller: null, addEventListener: () => undefined, removeEventListener: () => undefined },
  })
  Object.defineProperty(navigator, 'connection', { configurable: true, value: { saveData } })
}

afterEach(() => {
  cleanup()
  Reflect.deleteProperty(navigator, 'serviceWorker')
  Reflect.deleteProperty(navigator, 'connection')
})

describe('offline storage and Save-Data', () => {
  it('offers to store the app when the browser asks to save data', async () => {
    stubBrowser(true)
    expect(saveDataRequested()).toBe(true)
    render(<OfflineCard />)
    expect(screen.getByText(/asks sites to save data/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Store for offline use' }))
    // Tests run a development build, where the worker is never registered.
    expect(await screen.findByText(/could not be stored here/)).toBeInTheDocument()
  })

  it('stores it in the background otherwise, with no button', () => {
    stubBrowser(false)
    render(<OfflineCard />)
    expect(screen.getByText(/stored in the background on the first visit/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Store for offline use' })).not.toBeInTheDocument()
  })
})
