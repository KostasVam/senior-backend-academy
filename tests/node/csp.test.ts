/** Part 6.1 (P6.1.4): the two documents' policies and the check on the configured sync origin. */
import { describe, expect, it } from 'vitest'
import { cloudOrigin, contentSecurityPolicy } from '../../build/csp.ts'

const directive = (policy: string, name: string) =>
  policy
    .split(';')
    .map((d) => d.trim().split(/\s+/))
    .find(([n]) => n === name)
    ?.slice(1)

describe('Content Security Policy', () => {
  it('allows only this site by default, which is the runner document’s policy', () => {
    const policy = contentSecurityPolicy()
    expect(directive(policy, 'connect-src')).toEqual(["'self'"])
    expect(directive(policy, 'script-src')).toEqual(["'self'", "'wasm-unsafe-eval'"])
    expect(policy).not.toMatch(/'unsafe-eval'|\*|https?:/)
  })

  it('adds exactly the configured origin to the app’s connect-src and nothing else', () => {
    const policy = contentSecurityPolicy(['https://abcdefghijklmnopqrst.supabase.co'])
    expect(directive(policy, 'connect-src')).toEqual(["'self'", 'https://abcdefghijklmnopqrst.supabase.co'])
    expect(directive(policy, 'script-src')).toEqual(["'self'", "'wasm-unsafe-eval'"])
    expect(directive(policy, 'worker-src')).toEqual(["'self'", 'blob:'])
  })

  it('accepts a hosted project or a local stack as the sync origin, and nothing broader', () => {
    expect(cloudOrigin(undefined)).toBeUndefined()
    expect(cloudOrigin('https://abcdefghijklmnopqrst.supabase.co/')).toBe('https://abcdefghijklmnopqrst.supabase.co')
    expect(cloudOrigin('http://127.0.0.1:54321')).toBe('http://127.0.0.1:54321')
    for (const bad of [
      'https://evil.example',
      'http://abcdefghijklmnopqrst.supabase.co',
      'https://*.supabase.co',
      'https://x.supabase.co.evil.example',
    ])
      expect(() => cloudOrigin(bad), bad).toThrow()
  })
})
