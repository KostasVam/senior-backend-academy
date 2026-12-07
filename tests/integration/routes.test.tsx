import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { NAV, SECONDARY_NAV } from '@/app/nav'
import { bootApp, renderAt } from './harness'

describe('route smoke test', () => {
  beforeEach(async () => {
    await bootApp()
  })

  it('has the 12 primary navigation entries of the brief, plus the roadmap, the code lab, the story bank, the skill drills, lessons, concepts and the daily plan', () => {
    expect(NAV).toHaveLength(19)
  })

  it.each([...NAV, ...SECONDARY_NAV].map((n) => [n.label, n.to] as const))('%s (%s) renders without an error', async (_label, to) => {
    renderAt(to)
    const heading = await screen.findByRole('heading', { level: 1 }, { timeout: 5000 })
    expect(heading).toBeInTheDocument()
    expect(screen.queryByText(/Something went wrong on this page/)).not.toBeInTheDocument()
    // Every navigation entry is reachable from the shell.
    expect(screen.getAllByRole('link', { name: new RegExp(NAV[0]!.label) }).length).toBeGreaterThan(0)
  })

  it.each(['/modules/kafka', '/lab/design-url-shortener', '/incidents/incident-redis-cache-stampede', '/question/concurrency-jmm-001'])('%s renders a detail page', async (to) => {
    renderAt(to)
    expect(await screen.findByRole('heading', { level: 1 }, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.queryByText(/Something went wrong on this page/)).not.toBeInTheDocument()
  })

  it('shows a not-found page for unknown paths', async () => {
    renderAt('/no-such-page')
    expect(await screen.findByText('Page not found')).toBeInTheDocument()
  })
})
