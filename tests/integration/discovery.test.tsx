/** Part 8.2 (P8.2.5): My Progress and discovery in the app. */
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { testContent } from '../helpers'
import { bootApp, renderAt } from './harness'

beforeEach(async () => {
  localStorage.clear()
  await bootApp()
})

describe('My Progress', () => {
  it('shows eight counts with their detail views, and no readiness percentage', async () => {
    renderAt('/progress')
    const counts = await screen.findByRole('region', { name: 'Your record' }, { timeout: 5000 })
    const items = within(counts).getAllByRole('listitem')
    expect(items).toHaveLength(8)
    for (const item of items) expect(within(item).getByRole('link')).toBeInTheDocument()
    expect(within(counts).getByText('Shown on your own').nextElementSibling).toHaveTextContent(/^0 of \d+ concepts$/)
    expect(counts.textContent).not.toMatch(/%/)
    expect(screen.getByRole('heading', { name: 'Detailed views' })).toBeInTheDocument()
  })
})

describe('discovery', () => {
  it('browses by concept without words and groups the results by what they are for', async () => {
    const content = await testContent()
    const concept = content.knowledge.find((c) => c.assessments.some((a) => a.kind === 'question'))!
    renderAt(`/search?concept=${concept.id}&group=intent`)
    expect(await screen.findByRole('heading', { name: /^Understand \(\d+\)$/ }, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /^Practise \(\d+\)$/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: concept.title })).toHaveAttribute('href', `/concepts/${concept.id}`)
  })

  it('narrows by time and says that only estimated content remains', async () => {
    const user = userEvent.setup()
    const { router } = renderAt('/search')
    await user.selectOptions(await screen.findByLabelText('Time', {}, { timeout: 5000 }), '20')
    expect(router.state.location.search).toContain('minutes=20')
    expect(screen.getByText(/Time keeps only what has an estimate/)).toBeInTheDocument()
    expect(screen.getByText(/^\d+\+? results$/)).toBeInTheDocument()
  })

  it('is one click from the Learn hub', async () => {
    renderAt('/learn')
    expect(await screen.findByRole('link', { name: /Find a topic/ }, { timeout: 5000 })).toHaveAttribute(
      'href',
      '/search?group=intent',
    )
  })
})
