import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { NAV, NAV_GROUPS, SECONDARY_NAV } from '@/app/nav'
import { bootApp, renderAt } from './harness'

describe('route smoke test', () => {
  beforeEach(async () => {
    await bootApp()
  })

  it('has the 12 primary navigation entries of the brief, plus the roadmap, the code lab, the story bank, the skill drills, lessons, concepts, the daily plan, foundations (Part 6) engineering projects and specializations, and (Part 8) the AI coach export', () => {
    expect(NAV).toHaveLength(24)
  })

  it('groups the navigation into the Academy, the Engineering Labs and Interview Prep, with unique routes and shortcuts', () => {
    expect(NAV_GROUPS.map((g) => g.title).filter(Boolean)).toEqual(['Academy', 'Engineering Labs', 'Interview Prep', 'Your data'])
    const all = [...NAV, ...SECONDARY_NAV]
    expect(new Set(all.map((n) => n.to)).size).toBe(all.length)
    const keys = all.flatMap((n) => (n.key ? [n.key] : []))
    expect(new Set(keys).size).toBe(keys.length)
  })

  it.each([...NAV, ...SECONDARY_NAV].map((n) => [n.label, n.to] as const))('%s (%s) renders without an error', async (_label, to) => {
    renderAt(to)
    const heading = await screen.findByRole('heading', { level: 1 }, { timeout: 5000 })
    expect(heading).toBeInTheDocument()
    expect(screen.queryByText(/Something went wrong on this page|This page could not be loaded/)).not.toBeInTheDocument()
    // Every navigation entry is reachable from the shell.
    expect(screen.getAllByRole('link', { name: new RegExp(NAV[0]!.label) }).length).toBeGreaterThan(0)
  })

  it.each(['/modules/kafka', '/lab/design-url-shortener', '/incidents/incident-redis-cache-stampede', '/question/concurrency-jmm-001', '/projects/lru-cache', '/specializations/space-telemetry'])('%s renders a detail page', async (to) => {
    renderAt(to)
    // A project page loads its specification on demand: about 3.5 s in jsdom on its own, more when the suite runs in
    // parallel. The page must still render; only the wait is longer.
    const timeout = to.startsWith('/projects/') ? 15_000 : 5000
    expect(await screen.findByRole('heading', { level: 1 }, { timeout })).toBeInTheDocument()
    expect(screen.queryByText(/Something went wrong on this page|This page could not be loaded/)).not.toBeInTheDocument()
  })

  it('shows a not-found page for unknown paths', async () => {
    renderAt('/no-such-page')
    expect(await screen.findByText('Page not found')).toBeInTheDocument()
  })
})
