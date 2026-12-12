/** Part 8.1 (P8.1.1): the pure parts of the OAuth consent page (src/oauth/consent.ts). */
import { describe, expect, it } from 'vitest'
import { authorizationIdOf, consentAddress, describeScopes, safeRedirect, SHARED } from '../../src/oauth/consent'

describe('consent page helpers', () => {
  it('accepts only https redirects, or http on the local machine', () => {
    expect(safeRedirect('https://claude.ai/api/mcp/auth_callback?code=x')).toBe(
      'https://claude.ai/api/mcp/auth_callback?code=x',
    )
    expect(safeRedirect('http://localhost:4173/cb?code=x')).toBe('http://localhost:4173/cb?code=x')
    for (const bad of [
      'http://evil.example/cb',
      'javascript:alert(1)',
      'data:text/html,x',
      '//evil.example',
      'not a url',
    ])
      expect(safeRedirect(bad), bad).toBeUndefined()
  })

  it('reads only a well-formed authorization id, and builds the return address without other parameters', () => {
    expect(authorizationIdOf('?authorization_id=abc-123')).toBe('abc-123')
    expect(authorizationIdOf('?authorization_id=<script>')).toBeUndefined()
    expect(authorizationIdOf('')).toBeUndefined()
    expect(consentAddress('https://x.example/repo/oauth/consent/?code=1&authorization_id=a#h', 'a')).toBe(
      'https://x.example/repo/oauth/consent/?authorization_id=a',
    )
  })

  it('describes scopes and says the account record is readable', () => {
    expect(describeScopes('email openid')).toEqual([
      'email: your e-mail address',
      'openid: confirm who you are (an identifier for your account)',
    ])
    expect(describeScopes('custom')).toEqual(['custom: not described by the Academy'])
    expect(SHARED.join(' ')).toMatch(/e-mail address and your sign-in profile/)
  })
})
