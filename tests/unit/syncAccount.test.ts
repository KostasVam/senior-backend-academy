/**
 * Part 6.1 (P6.1.5): configuration checks, the OAuth callback detection, and local profiles on
 * a first sign-in: never merged without the learner's choice, the anonymous profile always kept.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { bootstrap, currentAdapter, recordAttempts, useApp, writesSettled } from '@/app/store'
import { readProfiles } from '@/app/profile'
import { adoptAccount, anonymousSummary, isKnownAccount, leaveAccount, resumeAccount } from '@/app/sync/account'
import { hasAuthCallback } from '@/app/sync/auth'
import { siteRoot, syncConfig } from '@/app/sync/config'
import type { Snapshot } from '@/domain/persistence/adapter'
import { parseImport } from '@/domain/persistence/exportImport'
import { databaseName, IndexedDbAdapter } from '@/domain/persistence/idb'
import { testContent } from '../helpers'
import v5 from '../fixtures/exports/v5.json'

const golden = (): Snapshot => structuredClone(parseImport(JSON.stringify(v5)).snapshot)

describe('sync configuration', () => {
  it('is absent unless both public values are set', () => {
    expect(syncConfig({})).toBeUndefined()
    expect(syncConfig({ VITE_SUPABASE_URL: 'https://abcdefghijklmnopqrst.supabase.co' })).toBeUndefined()
    expect(
      syncConfig({
        VITE_SUPABASE_URL: 'https://abcdefghijklmnopqrst.supabase.co/',
        VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_x',
      }),
    ).toEqual({
      url: 'https://abcdefghijklmnopqrst.supabase.co',
      publishableKey: 'sb_publishable_x',
    })
  })

  it('refuses a privileged key, so a misconfigured build stays local-only', () => {
    const url = 'https://abcdefghijklmnopqrst.supabase.co'
    expect(syncConfig({ VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_abc' })).toBeUndefined()
    const serviceRole = `x.${btoa(JSON.stringify({ role: 'service_role' }))}.y`
    expect(syncConfig({ VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: serviceRole })).toBeUndefined()
  })

  it('returns to the site root, without query or route', () => {
    expect(siteRoot('https://user.github.io/senior-backend-academy/?code=x#/settings')).toBe(
      'https://user.github.io/senior-backend-academy/',
    )
  })

  it('recognises an OAuth result only in the query string', () => {
    expect(hasAuthCallback('?code=abc')).toBe(true)
    expect(hasAuthCallback('?error=access_denied&error_description=x')).toBe(true)
    expect(hasAuthCallback('')).toBe(false)
  })
})

describe('local profiles on sign-in', () => {
  afterEach(() => localStorage.clear())

  async function startAnonymous() {
    const content = await testContent()
    const anon = await IndexedDbAdapter.open(databaseName(undefined))
    await anon.replaceAll(golden())
    anon.close()
    localStorage.clear()
    await bootstrap({ content })
    expect(currentAdapter().profile).toBeUndefined()
  }

  it('keeps the account separate: an empty profile opens, the anonymous one is untouched', async () => {
    await startAnonymous()
    const id = `sep-${Math.random()}`
    await adoptAccount({ id, label: 'learner' }, 'separate')
    expect(currentAdapter().profile).toBe(id)
    expect(useApp.getState().attempts).toEqual([])
    expect(isKnownAccount(id)).toBe(true)
    await leaveAccount(false)
    expect(currentAdapter().profile).toBeUndefined()
    expect(useApp.getState().attempts).toHaveLength(golden().attempts.length)
  })

  it('links: copies this device’s progress into the account and keeps the anonymous copy', async () => {
    await startAnonymous()
    expect((await anonymousSummary()).attempts).toBe(golden().attempts.length)
    const id = `link-${Math.random()}`
    await adoptAccount({ id, label: 'learner' }, 'link')
    expect(
      useApp
        .getState()
        .attempts.map((a) => a.id)
        .sort(),
    ).toEqual(
      golden()
        .attempts.map((a) => a.id)
        .sort(),
    )
    // A new answer goes to the account's profile only.
    recordAttempts([{ ...golden().attempts[0]!, id: 'account-only' }])
    await writesSettled()
    await leaveAccount(false)
    expect(useApp.getState().attempts.map((a) => a.id)).not.toContain('account-only')
    await resumeAccount(id)
    expect(useApp.getState().attempts.map((a) => a.id)).toContain('account-only')
  })

  it('removes the account’s local copy only when asked, and never the anonymous profile', async () => {
    await startAnonymous()
    const id = `rm-${Math.random()}`
    await adoptAccount({ id, label: 'learner' }, 'link')
    await leaveAccount(true)
    expect(readProfiles().accounts.map((a) => a.id)).not.toContain(id)
    const reopened = await IndexedDbAdapter.open(databaseName(id))
    expect((await reopened.load()).attempts).toEqual([])
    reopened.close()
    expect(useApp.getState().attempts).toHaveLength(golden().attempts.length)
    await expect(resumeAccount(id)).rejects.toThrow()
  })
})
