/**
 * Part 8.1 (P8.1.3): what the Coach page's connection section shows. Loaded with the lazy Coach
 * page only, never at start-up.
 *
 * - The connector endpoint comes from the build variable `VITE_MCP_URL`, checked at build time by
 *   build/mcpUrl.ts. It is a public URL. The page displays it for copying and never requests it.
 * - The Project instructions are docs/COACHING_PROTOCOL.md, between its markers, so there is one copy.
 */
import protocolDoc from '../../../docs/COACHING_PROTOCOL.md?raw'

declare global {
  interface ImportMetaEnv {
    readonly VITE_MCP_URL?: string
  }
}

/** The configured endpoint, or undefined: then the connector is not configured for this site. */
export function mcpEndpoint(
  env: { readonly VITE_MCP_URL?: string | undefined } = { VITE_MCP_URL: import.meta.env.VITE_MCP_URL },
): string | undefined {
  const raw = env.VITE_MCP_URL?.trim()
  if (!raw) return undefined
  try {
    const url = new URL(raw)
    // The build refuses anything else; this keeps a test or development value honest too.
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) return undefined
    return url.href
  } catch {
    return undefined
  }
}

/** The text to paste into a Claude Project's instructions (docs/COACHING_PROTOCOL.md). */
export const COACHING_PROTOCOL: string = (() => {
  const match = /<!-- protocol:start -->\r?\n([\s\S]*?)<!-- protocol:end -->/.exec(protocolDoc)
  return (match?.[1] ?? '').trim()
})()

/** Claude's OAuth redirect URL for a custom connector with "Your own OAuth client" (Claude Help Center). */
export const CLAUDE_CALLBACK = 'https://claude.ai/api/mcp/auth_callback'

/** Steps for adding the connector in Claude, as plain text for copying. */
export function claudeSteps(endpoint: string | undefined): string[] {
  return [
    'In Claude, open Customize > Connectors, choose "+ Add", then "Add custom connector". On a Team or Enterprise plan an owner adds it under Organization settings > Connectors.',
    endpoint
      ? `Enter the remote MCP server URL: ${endpoint}`
      : 'Enter the remote MCP server URL. This site has no endpoint configured, so ask the site owner for it.',
    `For the sign-in method choose OAuth, then "Your own OAuth client", and enter the client ID the site owner gives you. The owner registers ${CLAUDE_CALLBACK} as its redirect URL.`,
    'Add the connector, then connect it. On the Academy consent screen, sign in with your Academy account, check what is shared, and allow.',
    'Create a Claude Project and paste the Project instructions (the button below copies them) into its instructions.',
    'In a chat in that Project, enable the connector from the "+" menu under Connectors, and ask, for example: "I have 45 minutes. What should I study?"',
  ]
}
