/**
 * The OAuth 2.1 consent page (Part 8.1, P8.1.1; docs/MCP_SETUP.md, docs/AUTHORIZATION_GATE.md).
 *
 * Supabase Auth's OAuth server sends the learner here (site URL + `/oauth/consent/`) with an
 * `authorization_id`. This is a second static document, not a route of the app: the app uses a
 * hash router, and GitHub Pages serves no fallback, so a real file has to exist at this path for
 * the redirect (whose query comes before any hash) to land on.
 *
 * The page reuses the Academy's own session (the same supabase-js storage key). Without one it
 * signs in with GitHub first and comes back here. It then shows who is asking, for what, what is
 * shared and what never is, and records the decision with the documented supabase-js API
 * (`auth.oauth.getAuthorizationDetails`, `approveAuthorization`, `denyAuthorization`).
 *
 * Everything is rendered with textContent, so a client name cannot inject markup. The page refuses
 * to work inside a frame, because a meta-tag CSP cannot set frame-ancestors (clickjacking).
 */
import './consent.css'
import { accountOf, authClient } from '@/app/sync/auth'
import { syncConfig } from '@/app/sync/config'

/** Authorization ids are opaque tokens; anything else is refused before it reaches the API. */
const AUTHORIZATION_ID = /^[A-Za-z0-9._~-]{1,256}$/

export const SCOPE_TEXT: Record<string, string> = {
  openid: 'confirm who you are (an identifier for your account)',
  email: 'your e-mail address',
  profile: 'your profile name and picture from your sign-in',
  phone: 'your phone number, if your account has one',
  offline_access: 'stay connected until you revoke access',
}

export const SHARED = [
  'Your coach summary only: the minimized learning summary (format sba-coach-context) that the Academy builds on your device while sharing is switched on in the AI Coach page.',
  'The revision number and time of your last cloud sync, so the coach can tell whether the summary is current.',
  'Your account record: your e-mail address and your sign-in profile (the client can read it with its token).',
]

export const NEVER_SHARED = [
  'Your full progress snapshot and its backups.',
  'Your notes, stories, design and project text, answers and drafts.',
  'Your password, sessions and sign-in tokens.',
  'Anything of another learner.',
]

export const PROVIDER_NOTICE =
  'The AI provider processes what it reads and may retain it under its own terms. The connection is read-only: it cannot change, reset or delete anything. You can revoke access at any time; an access token already issued stays valid for up to one hour. Switching sharing off deletes the summary at once.'

export function authorizationIdOf(search: string): string | undefined {
  const id = new URLSearchParams(search).get('authorization_id') ?? ''
  return AUTHORIZATION_ID.test(id) ? id : undefined
}

/** This page's address with only the authorization id: where GitHub sign-in returns to. */
export function consentAddress(href: string, authorizationId: string): string {
  const url = new URL(href)
  url.search = new URLSearchParams({ authorization_id: authorizationId }).toString()
  url.hash = ''
  return url.href
}

/** Where Auth may send the browser next: https, or http on the local machine only. */
export function safeRedirect(value: string): string | undefined {
  try {
    const url = new URL(value)
    if (url.protocol === 'https:') return url.href
    if (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) return url.href
  } catch {
    // not a URL
  }
  return undefined
}

export function describeScopes(scope: string): string[] {
  const scopes = scope.split(/\s+/).filter(Boolean)
  return scopes.map((s) => (SCOPE_TEXT[s] ? `${s}: ${SCOPE_TEXT[s]}` : `${s}: not described by the Academy`))
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text?: string,
  className?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  if (text !== undefined) node.textContent = text
  if (className) node.className = className
  return node
}

function list(items: string[]): HTMLUListElement {
  const ul = el('ul')
  for (const item of items) ul.append(el('li', item))
  return ul
}

function show(root: HTMLElement, ...nodes: Node[]) {
  root.replaceChildren(el('h1', 'Connect an AI coach'), ...nodes)
  root.querySelector('h1')?.setAttribute('tabindex', '-1')
}

function problem(root: HTMLElement, message: string) {
  const box = el('section', undefined, 'error')
  box.setAttribute('role', 'alert')
  box.append(el('p', message))
  show(root, box)
}

export async function main(root: HTMLElement): Promise<void> {
  if (window.top !== window.self) {
    problem(root, 'This page cannot be used inside another page. Open it directly in your browser.')
    return
  }
  if (!syncConfig()) {
    problem(root, 'Cloud sync is not configured for this site, so it cannot connect an AI coach.')
    return
  }
  const authorizationId = authorizationIdOf(location.search)
  if (!authorizationId) {
    problem(root, 'This address has no valid authorization request. Start again from your AI client.')
    return
  }
  const here = consentAddress(location.href, authorizationId)
  const client = authClient()

  // Back from GitHub sign-in: exchange the code, then drop it from the address.
  const params = new URLSearchParams(location.search)
  if (params.has('code') || params.has('error')) {
    history.replaceState(null, '', here)
    // A fixed message: the error text in the address is attacker-controllable.
    if (params.has('error')) {
      problem(root, 'GitHub sign-in did not complete. Start again from your AI client.')
      return
    }
    const { error } = await client.auth.exchangeCodeForSession(params.get('code') ?? '')
    if (error) {
      problem(root, 'Sign-in failed. Start again from your AI client.')
      return
    }
  }

  // The session must be valid at the service, not only stored.
  const { data: userData, error: userError } = await client.auth.getUser()
  if (userError || !userData.user) {
    const button = el('button', 'Sign in with GitHub', 'primary')
    button.type = 'button'
    button.addEventListener('click', async () => {
      button.disabled = true
      const { error } = await client.auth.signInWithOAuth({ provider: 'github', options: { redirectTo: here } })
      if (error) problem(root, 'GitHub sign-in could not start. Try again.')
    })
    const actions = el('div', undefined, 'actions')
    actions.append(button)
    show(root, el('p', 'Sign in to the Academy with GitHub first. You will come back to this page to decide.'), actions)
    return
  }

  const { data, error } = await client.auth.oauth.getAuthorizationDetails(authorizationId)
  if (error || !data) {
    problem(root, 'This authorization request is unknown or has expired. Start again from your AI client.')
    return
  }
  if (!('authorization_id' in data)) {
    // Already decided for this client and these scopes: Auth gives the address to continue to.
    const next = safeRedirect(data.redirect_url)
    if (next) location.replace(next)
    else problem(root, "The client's return address is not allowed. Start again from your AI client.")
    return
  }

  const clientName = data.client.name || 'An unnamed client'
  let redirectHost = ''
  try {
    redirectHost = new URL(data.redirect_uri).host
  } catch {
    redirectHost = 'an unknown address'
  }
  const scopes = describeScopes(data.scope)

  const request = el('section')
  request.append(
    el('h2', 'Who is asking'),
    el('p', `${clientName} wants to connect to your Academy account (${accountOf(userData.user).label}).`),
    el('p', `After your decision you return to ${redirectHost}.`),
    el('h2', 'Requested sign-in scopes'),
    scopes.length ? list(scopes) : el('p', 'No sign-in scopes.'),
  )
  const shared = el('section')
  shared.append(el('h2', 'What it can read'), list(SHARED))
  const never = el('section')
  never.append(el('h2', 'What is never shared'), list(NEVER_SHARED))
  const notice = el('p', PROVIDER_NOTICE)

  const approve = el('button', `Allow ${clientName}`, 'primary')
  const deny = el('button', 'Deny')
  approve.type = 'button'
  deny.type = 'button'
  const decide = async (choice: 'approve' | 'deny') => {
    approve.disabled = true
    deny.disabled = true
    // Without skipBrowserRedirect, supabase-js sends the browser to the client's redirect URL.
    const result =
      choice === 'approve'
        ? await client.auth.oauth.approveAuthorization(authorizationId)
        : await client.auth.oauth.denyAuthorization(authorizationId)
    if (result.error) problem(root, 'Your decision could not be recorded. Start again from your AI client.')
  }
  approve.addEventListener('click', () => void decide('approve'))
  deny.addEventListener('click', () => void decide('deny'))
  const actions = el('div', undefined, 'actions')
  actions.append(approve, deny)
  show(root, request, shared, never, notice, actions)
}

const root = document.getElementById('consent')
if (root) void main(root).catch(() => problem(root, 'Something went wrong. Start again from your AI client.'))
