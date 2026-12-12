/** Part 8.1 (P8.1.3): the build-time check of `VITE_MCP_URL`, and that it never widens the CSP. */
import { describe, expect, it } from 'vitest'
import { contentSecurityPolicy } from '../../build/csp.ts'
import { checkMcpUrl } from '../../build/mcpUrl.ts'

const ENDPOINT = 'https://abcdefghijklmnopqrst.supabase.co/functions/v1/academy-mcp'

describe('VITE_MCP_URL', () => {
  it('is optional: unset or blank means not configured', () => {
    expect(checkMcpUrl(undefined)).toBeUndefined()
    expect(checkMcpUrl('')).toBeUndefined()
    expect(checkMcpUrl('   ')).toBeUndefined()
  })

  it('accepts a plain https URL', () => {
    expect(checkMcpUrl(` ${ENDPOINT} `)).toBe(ENDPOINT)
  })

  it('rejects anything that is not a plain https URL', () => {
    for (const bad of [
      'http://abcdefghijklmnopqrst.supabase.co/functions/v1/academy-mcp',
      'javascript:alert(1)',
      'academy-mcp',
      'ftp://example.com/mcp',
      'https://user:pw@example.com/mcp',
      'https://example.com/mcp?token=x',
      'https://example.com/mcp#x',
    ])
      expect(() => checkMcpUrl(bad), bad).toThrow(/VITE_MCP_URL/)
  })

  it('is not part of any Content Security Policy: the site never requests it', () => {
    expect(contentSecurityPolicy()).not.toContain('academy-mcp')
  })
})
