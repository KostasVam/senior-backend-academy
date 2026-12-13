/** Part 8.2 (P8.2.6): Copy for my Coach previews, copies and says so; nothing is sent. */
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { resetNavModeCache, setNavMode } from '@/app/navMode'
import { updateSettings } from '@/app/store'
import { DEFAULT_PLAN_SETTINGS } from '@/domain/types'
import { testContent } from '../helpers'
import { bootApp, renderAt } from './harness'

beforeEach(async () => {
  localStorage.clear()
  await bootApp()
})

describe('Copy for my Coach', () => {
  it('previews an interview request on a question page, copies it and says it was copied, not sent', async () => {
    const content = await testContent()
    const q = content.questions[0]!
    const user = userEvent.setup()
    const fetches: unknown[] = []
    const original = globalThis.fetch
    globalThis.fetch = ((...args: unknown[]) => {
      fetches.push(args)
      return original(...(args as Parameters<typeof fetch>))
    }) as typeof fetch
    try {
      renderAt(`/question/${q.id}`)
      await user.click(
        await screen.findByRole(
          'button',
          { name: 'Copy for my Coach: practise this as an interview question' },
          { timeout: 5000 },
        ),
      )
      const box = screen.getByRole('group', { name: 'Copy for my Coach: practise this as an interview question' })
      const preview = within(box).getByRole('textbox', { name: 'Request for your coach' })
      expect((preview as HTMLTextAreaElement).value).toContain(`Academy id: ${q.id}`)
      expect(within(box).getByText(/The Academy sends nothing/)).toBeInTheDocument()
      await user.click(within(box).getByRole('button', { name: 'Copy' }))
      expect(await navigator.clipboard.readText()).toBe((preview as HTMLTextAreaElement).value)
      expect(within(box).getByRole('status')).toHaveTextContent(
        'Copied. Paste it into your AI assistant; nothing has been sent.',
      )
      expect(fetches).toEqual([])
    } finally {
      globalThis.fetch = original
    }
  })

  it('names the chosen AI client, and appears on the Home only for a learner who chose one', async () => {
    resetNavModeCache()
    setNavMode('guided')
    updateSettings({ plan: { ...DEFAULT_PLAN_SETTINGS } })
    const first = renderAt('/')
    await screen.findByRole('heading', { level: 1 }, { timeout: 5000 })
    expect(screen.queryByRole('button', { name: /Copy for my Coach/ })).not.toBeInTheDocument()
    first.unmount()
    updateSettings({ coach: { preferredClient: 'claude', shareWithConnector: false } })
    const user = userEvent.setup()
    renderAt('/')
    await user.click(
      await screen.findByRole('button', { name: 'Copy for my Coach: what should I study next?' }, { timeout: 5000 }),
    )
    expect(screen.getByText(/paste it into Claude yourself/)).toBeInTheDocument()
  })

  it('is offered on a concept page and on My Progress', async () => {
    const one = renderAt('/concepts/java-hashmap')
    expect(
      await screen.findByRole('button', { name: 'Copy for my Coach: explain this concept' }, { timeout: 5000 }),
    ).toBeInTheDocument()
    one.unmount()
    renderAt('/progress')
    expect(
      await screen.findByRole('button', { name: 'Copy for my Coach: review my week' }, { timeout: 5000 }),
    ).toBeInTheDocument()
  })
})
