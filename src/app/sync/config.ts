/**
 * Cloud sync configuration (docs/SYNC_ARCHITECTURE.md, section 3). Both values are public: a
 * Vite build embeds them, so anyone can read them. The publishable key acts as the `anon` role,
 * under row-level security. A secret or service-role key must never be configured here.
 *
 * This module is imported at start-up, so it must not import the Supabase client.
 */
export interface SyncConfig {
  url: string
  publishableKey: string
}

declare global {
  interface ImportMetaEnv {
    readonly VITE_SUPABASE_URL?: string
    readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string
  }
}

interface SyncEnv {
  readonly VITE_SUPABASE_URL?: string | undefined
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string | undefined
}

/**
 * The two values by name. Using `import.meta.env` as a whole would make Vite inline every `VITE_`
 * variable into this start-up module, including ones only lazy pages need (`VITE_MCP_URL`).
 */
const builtEnv = (): SyncEnv => ({
  VITE_SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL,
  VITE_SUPABASE_PUBLISHABLE_KEY: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
})

/** The configuration built into this site, or undefined: then the site is local-only. */
export function syncConfig(env: SyncEnv = builtEnv()): SyncConfig | undefined {
  const url = env.VITE_SUPABASE_URL?.trim()
  const publishableKey = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  if (!url || !publishableKey) return undefined
  // A privileged key in a public build would bypass every ownership check. Refuse to use one.
  if (/^sb_secret_/.test(publishableKey) || /service_role/.test(atobSafe(publishableKey.split('.')[1] ?? '')))
    return undefined
  return { url: url.replace(/\/+$/, ''), publishableKey }
}

function atobSafe(part: string): string {
  try {
    return atob(part.replace(/-/g, '+').replace(/_/g, '/'))
  } catch {
    return ''
  }
}

/** Where the OAuth provider sends the learner back: the site root, without query or hash. */
export function siteRoot(base: string = document.baseURI): string {
  const url = new URL('./', base)
  url.search = ''
  url.hash = ''
  return url.href
}
