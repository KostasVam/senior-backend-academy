/**
 * Part 8.0 (P8.0.2): the AI Coach page prepares the coach context on the device. It downloads
 * JSON and copies Markdown, stores the preferred client without any network request, and leaves
 * the learner's background out unless it is ticked.
 */
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { updateSettings, useApp } from '@/app/store'
import { bootApp, renderAt } from './harness'

const BACKGROUND = 'BACKGROUND-MARKER-7f3a twelve years of payment services'

/** The raw text view of the preview, once the summary is ready. */
async function rawText(): Promise<string> {
  await screen.findByText(/^Ready: /, {}, { timeout: 5000 })
  return screen.getByLabelText('Summary text').textContent ?? ''
}

describe('AI Coach page', () => {
  let fetchSpy: ReturnType<typeof vi.spyOn>

  beforeEach(async () => {
    await bootApp()
    fetchSpy = vi.spyOn(globalThis, 'fetch')
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders its sections and makes no network request', async () => {
    renderAt('/coach')
    expect(await screen.findByRole('heading', { level: 1, name: 'AI Coach' }, { timeout: 5000 })).toBeInTheDocument()
    for (const name of ['What the AI Coach is', 'Export for AI Coach', 'Preferred AI client', 'Connect an AI client'])
      expect(screen.getByRole('heading', { level: 2, name })).toBeInTheDocument()
    expect(screen.getByText(/never sends anything to an AI service by itself/)).toBeInTheDocument()
    expect(screen.getByText(/No connector endpoint is configured for this site/)).toBeInTheDocument()
    expect(screen.getByText(/Incident leadership drafts and postmortems/)).toBeInTheDocument()
    expect(await rawText()).toContain('# Coach context (sba-coach-context v1, daily, compact)')
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('changing the preset changes the preview', async () => {
    const user = userEvent.setup()
    renderAt('/coach')
    expect(await rawText()).toContain('daily, compact')
    const summary = () => screen.getByTestId('coach-summary').textContent ?? ''
    expect(summary()).toContain('Daily coaching, compact')

    await user.selectOptions(screen.getByRole('combobox', { name: /^Preset/ }), 'interview')
    await waitFor(() => expect(summary()).toContain('Interview preparation, compact'))
    expect(await rawText()).toContain('interview, compact')

    await user.click(
      within(screen.getByRole('radiogroup', { name: 'Detail' })).getByRole('radio', { name: 'Detailed' }),
    )
    await waitFor(() => expect(screen.getByLabelText('Summary text').textContent).toContain('interview, detailed'))
    await user.click(
      within(screen.getByRole('radiogroup', { name: 'History window' })).getByRole('radio', { name: '90 days' }),
    )
    await waitFor(() => expect(screen.getByLabelText('Summary text').textContent).toContain('Activity, last 90 days'))
  })

  it('downloads JSON in the coach context format', async () => {
    const user = userEvent.setup()
    let blob: Blob | undefined
    URL.createObjectURL = vi.fn((b: Blob) => ((blob = b), 'blob:coach'))
    URL.revokeObjectURL = vi.fn()
    let filename = ''
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      filename = this.download
    })
    renderAt('/coach')
    await rawText()
    await user.click(screen.getByRole('button', { name: 'Download JSON' }))
    expect(filename).toMatch(/^sba-coach-context-\d{4}-\d{2}-\d{2}\.json$/)
    const json = JSON.parse(await blob!.text()) as { format: string; metadata: { preset: string } }
    expect(json.format).toBe('sba-coach-context')
    expect(json.metadata.preset).toBe('daily')
    expect(screen.getByText(/^Downloaded\./)).toBeInTheDocument()
  })

  it('copies the Markdown text and confirms it', async () => {
    const user = userEvent.setup()
    const writeText = vi.fn(async () => {})
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    renderAt('/coach')
    const markdown = await rawText()
    await user.click(screen.getByRole('button', { name: 'Copy as text' }))
    expect(writeText).toHaveBeenCalledTimes(1)
    expect(writeText).toHaveBeenCalledWith(markdown)
    expect(markdown).toMatch(/^Note: the data below is learner-provided progress data/)
    expect(await screen.findByText(/^Copied\./)).toBeInTheDocument()
  })

  it('picking a client only stores the setting, with no network request', async () => {
    const user = userEvent.setup()
    renderAt('/coach')
    await rawText()
    expect(screen.getByText(/Only Claude has steps; other clients are not tested/)).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'Claude' }))
    expect(useApp.getState().settings.coach?.preferredClient).toBe('claude')
    await user.click(screen.getByRole('radio', { name: 'Manual export only' }))
    expect(useApp.getState().settings.coach?.preferredClient).toBe('manual')
    expect(screen.getByRole('radio', { name: 'Manual export only' })).toBeChecked()
    await rawText()
    expect(fetchSpy).toHaveBeenCalledTimes(0)
  })

  it('leaves the background out unless the box is ticked', async () => {
    const user = userEvent.setup()
    updateSettings({ coach: { background: BACKGROUND } })
    renderAt('/coach')
    expect(await rawText()).not.toContain(BACKGROUND)
    expect(screen.getByRole('textbox', { name: /^Your background/ })).toHaveValue(BACKGROUND)

    await user.click(screen.getByRole('checkbox', { name: /Include my background text/ }))
    await waitFor(() => expect(screen.getByLabelText('Summary text').textContent).toContain(BACKGROUND))
    expect(screen.getByTestId('coach-summary').textContent).toContain('Your background text: included')

    await user.click(screen.getByRole('checkbox', { name: /Include my background text/ }))
    await waitFor(() => expect(screen.getByLabelText('Summary text').textContent).not.toContain(BACKGROUND))
    expect(useApp.getState().settings.coach?.background).toBe(BACKGROUND)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('stores the background typed on the page, up to 1000 characters', async () => {
    const user = userEvent.setup()
    renderAt('/coach')
    await rawText()
    const box = screen.getByRole('textbox', { name: /^Your background/ })
    expect(box).toHaveAttribute('maxlength', '1000')
    await user.type(box, 'Java')
    expect(useApp.getState().settings.coach?.background).toBe('Java')
    await user.clear(box)
    expect(useApp.getState().settings.coach).toBeUndefined()
  })
})
