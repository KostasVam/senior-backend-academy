/**
 * Authentication for cloud sync (docs/SYNC_ARCHITECTURE.md, section 13): GitHub OAuth through
 * Supabase Auth with PKCE. Loaded only on demand, so a local-only learner never downloads the
 * client or contacts the service.
 *
 * Sessions are kept by supabase-js in localStorage under AUTH_STORAGE_KEY. A static site has no
 * HttpOnly cookie: script running on this origin could read the token (docs/SYNC_THREAT_MODEL.md).
 * The token is never logged, exported or sent to the Code Lab runner.
 */
import { createClient, type Session, type SupabaseClient, type User } from '@supabase/supabase-js'
import { siteRoot, syncConfig } from './config'

export const AUTH_STORAGE_KEY = 'sba-auth'

let client: SupabaseClient | undefined

export function authClient(): SupabaseClient {
  const config = syncConfig()
  if (!config) throw new Error('Cloud sync is not configured for this site.')
  client ??= createClient(config.url, config.publishableKey, {
    auth: {
      flowType: 'pkce',
      // The callback is handled explicitly below, so that a code is exchanged only at the site root.
      detectSessionInUrl: false,
      persistSession: true,
      autoRefreshToken: true,
      storageKey: AUTH_STORAGE_KEY,
    },
  })
  return client
}

export interface Account {
  id: string
  /** The GitHub login, or the e-mail address, as the provider reported it. */
  label: string
}

export function accountOf(user: User): Account {
  const meta = user.user_metadata as { user_name?: unknown; preferred_username?: unknown }
  const login =
    typeof meta.user_name === 'string'
      ? meta.user_name
      : typeof meta.preferred_username === 'string'
        ? meta.preferred_username
        : undefined
  return { id: user.id, label: login ?? user.email ?? 'Signed-in account' }
}

/**
 * Starts GitHub sign-in. No scope is requested beyond the provider's default identity scopes:
 * the Academy needs to know who you are, not your repositories or organisations.
 */
export async function signInWithGitHub(): Promise<void> {
  const { error } = await authClient().auth.signInWithOAuth({ provider: 'github', options: { redirectTo: siteRoot() } })
  if (error) throw new Error(`GitHub sign-in could not start: ${error.message}`)
}

/** True when the address carries an OAuth result (a code or an error) in its query string. */
export function hasAuthCallback(search: string = location.search): boolean {
  const params = new URLSearchParams(search)
  return params.has('code') || params.has('error_description') || params.has('error')
}

export type CallbackResult = { ok: true; account: Account } | { ok: false; error: string }

/**
 * Exchanges the OAuth code for a session and removes the query from the address, so a reload
 * never reuses it. The verifier needed for the exchange is in this browser only.
 */
export async function completeSignIn(search: string = location.search): Promise<CallbackResult> {
  const params = new URLSearchParams(search)
  history.replaceState(history.state, '', siteRoot() + location.hash)
  const problem = params.get('error_description') ?? params.get('error')
  if (problem) return { ok: false, error: `GitHub sign-in did not complete: ${problem}` }
  const code = params.get('code')
  if (!code) return { ok: false, error: 'The sign-in address had no code.' }
  const { data, error } = await authClient().auth.exchangeCodeForSession(code)
  if (error || !data.user) {
    return {
      ok: false,
      error: `Sign-in failed: ${error?.message ?? 'no user'}. Start again from Settings; an interrupted sign-in can be retried.`,
    }
  }
  return { ok: true, account: accountOf(data.user) }
}

/** The stored session, without a network request. Offline start-up works from it. */
export async function storedSession(): Promise<Session | null> {
  const { data } = await authClient().auth.getSession()
  return data.session
}

/** Asks the service whether the session is still valid: false when it expired or was revoked. */
export async function sessionIsValid(): Promise<boolean | 'offline'> {
  try {
    const { data, error } = await authClient().auth.getUser()
    if (error) return error.status === undefined || error.status >= 500 ? 'offline' : false
    return !!data.user
  } catch {
    return 'offline'
  }
}

/** Signs out on this device only; other devices stay signed in. Local progress is not touched. */
export async function signOutHere(): Promise<void> {
  await authClient().auth.signOut({ scope: 'local' })
}

export function onAuthChange(listener: (session: Session | null) => void): () => void {
  const { data } = authClient().auth.onAuthStateChange((_event, session) => listener(session))
  return () => data.subscription.unsubscribe()
}
