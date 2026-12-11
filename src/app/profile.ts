/**
 * Local profiles (docs/SYNC_ARCHITECTURE.md, section 4). The anonymous profile is the original
 * database; each account that syncs on this device gets its own. The record below names the active
 * one and is read synchronously at start-up. It holds no credentials.
 */
const KEY = 'sba-profile'

export interface ProfileAccount {
  /** Supabase user id. */
  id: string
  /** What the learner sees: the GitHub login or e-mail address, as the provider reported it. */
  label: string
}

export interface ProfileRecord {
  /** The active account id, or undefined for the anonymous local profile. */
  active?: string
  accounts: ProfileAccount[]
}

export function readProfiles(): ProfileRecord {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY)
    if (!raw) return { accounts: [] }
    const parsed = JSON.parse(raw) as Partial<ProfileRecord>
    const accounts = Array.isArray(parsed.accounts)
      ? parsed.accounts.filter(
          (a): a is ProfileAccount => !!a && typeof a.id === 'string' && typeof a.label === 'string',
        )
      : []
    const record: ProfileRecord = { accounts }
    if (typeof parsed.active === 'string' && accounts.some((a) => a.id === parsed.active)) record.active = parsed.active
    return record
  } catch {
    return { accounts: [] }
  }
}

export function writeProfiles(record: ProfileRecord): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(record))
  } catch {
    // Without localStorage the anonymous profile is always used.
  }
}

export function activeProfile(): string | undefined {
  return readProfiles().active
}
