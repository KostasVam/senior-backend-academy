/**
 * The connector endpoint the Coach page shows (Part 8.1, P8.1.3), from the build variable
 * `VITE_MCP_URL`. It is a public URL, not a secret. The page only displays it for the learner to
 * copy into an AI client; the site never requests it, so the Content Security Policy needs no
 * `connect-src` entry for it.
 *
 * A build fails on a value that is not a plain https URL, so a mistyped variable cannot reach the
 * public site. Unset or empty means "not configured for this site".
 */
export function checkMcpUrl(value: string | undefined): string | undefined {
  const raw = value?.trim()
  if (!raw) return undefined
  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    throw new Error(`VITE_MCP_URL must be an https URL, not ${raw}`)
  }
  if (parsed.protocol !== 'https:') throw new Error(`VITE_MCP_URL must be an https URL, not ${raw}`)
  if (parsed.username || parsed.password || parsed.search || parsed.hash)
    throw new Error('VITE_MCP_URL must not contain credentials, a query or a fragment')
  return parsed.href
}
