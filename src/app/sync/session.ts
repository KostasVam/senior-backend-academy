/**
 * The signed-in side of cloud sync, loaded on demand (index.ts). Handles the OAuth callback, the
 * first sign-in on a device, session restore (also offline), expiry and sign-out.
 */
import { currentAdapter } from '@/app/store'
import { readProfiles } from '../profile'
import { adoptAccount, isKnownAccount, leaveAccount, resumeAccount, type FirstSignInChoice } from './account'
import {
  completeSignIn,
  hasAuthCallback,
  onAuthChange,
  sessionIsValid,
  signInWithGitHub,
  signOutHere,
  storedSession,
  type Account,
} from './auth'
import { startScheduler, stopScheduler, syncNow } from './scheduler'
import { setSyncStatus, useSyncStatus } from './status'

let started = false

export async function startSession(): Promise<void> {
  if (started) return
  started = true
  if (hasAuthCallback()) {
    const result = await completeSignIn()
    if (!result.ok) {
      setSyncStatus({ state: currentAdapter().profile ? 'auth-required' : 'local-only', message: result.error })
    } else if (isKnownAccount(result.account.id)) {
      if (currentAdapter().profile !== result.account.id) await resumeAccount(result.account.id)
      setSyncStatus({ account: result.account, message: undefined })
    } else {
      // Never open another profile without the learner's choice.
      setSyncStatus({ firstSignIn: result.account, state: 'reconcile-required', message: undefined })
      location.hash = '#/settings'
      return
    }
  }
  await restore()
  onAuthChange((session) => {
    const profile = currentAdapter().profile
    if (!session && profile)
      setSyncStatus({
        state: 'auth-required',
        message:
          'Your sign-in has ended. Sign in again to resume syncing; your progress keeps being saved on this device.',
      })
  })
}

/** Restores the open account profile's session from storage; works offline. */
async function restore(): Promise<void> {
  const profile = currentAdapter().profile
  if (!profile) {
    setSyncStatus({ state: 'local-only', account: undefined })
    return
  }
  const account = readProfiles().accounts.find((a) => a.id === profile)
  const session = await storedSession()
  if (!session || session.user.id !== profile) {
    setSyncStatus({
      account,
      state: 'auth-required',
      message: 'Sign in again to resume syncing. Your progress keeps being saved on this device.',
    })
    return
  }
  setSyncStatus({ account, state: 'connecting' })
  const valid = await sessionIsValid()
  if (valid === false) {
    setSyncStatus({
      state: 'auth-required',
      message:
        'Your sign-in has expired or was revoked. Sign in again to resume syncing; nothing on this device is lost.',
    })
    return
  }
  const { sync } = await currentAdapter().adapter.readForSync()
  if (!sync.meta?.enabled) {
    setSyncStatus({
      enabled: false,
      state: valid === 'offline' ? 'offline' : 'disabled',
      conflicts: sync.conflicts.length,
    })
    return
  }
  setSyncStatus({
    enabled: true,
    state: valid === 'offline' ? 'offline' : 'pending',
    lastSyncAt: sync.meta.lastSyncAt,
    revision: sync.meta.revision,
    usage: sync.meta.cloud,
    conflicts: sync.conflicts.length,
  })
  startScheduler()
}

/**
 * Turns sync on for the open account profile, with the learner's explicit consent to upload this
 * profile's progress. Also used to continue after a cloud reset (a new epoch).
 */
export async function enableSync(): Promise<void> {
  const outcome = await syncNow({ consent: true })
  if (outcome && outcome.kind !== 'auth-required' && outcome.kind !== 'needs-consent') {
    setSyncStatus({ enabled: true })
    startScheduler()
  }
}

/** Stops syncing this profile. Local progress and the cloud copy are both kept. */
export async function disableSync(): Promise<void> {
  stopScheduler()
  const { adapter } = currentAdapter()
  for (;;) {
    const { generation, sync } = await adapter.readForSync()
    if (!sync.meta) break
    if (await adapter.commitSync(generation, { meta: { ...sync.meta, enabled: false }, pending: undefined })) break
  }
  setSyncStatus({ enabled: false, state: 'disabled', message: undefined })
}

export async function signIn(): Promise<void> {
  await signInWithGitHub()
}

/** The learner's choice on a first sign-in on this device. */
export async function chooseFirstSignIn(choice: FirstSignInChoice | 'cancel'): Promise<void> {
  const account = useSyncStatus.getState().firstSignIn
  if (!account) return
  setSyncStatus({ firstSignIn: undefined })
  stopScheduler()
  if (choice === 'cancel') {
    await signOutHere()
    setSyncStatus({ state: currentAdapter().profile ? 'auth-required' : 'local-only' })
    return
  }
  await adoptAccount(account, choice)
  setSyncStatus({ account })
  await restore()
}

/** Signs out on this device and returns to the anonymous profile. */
export async function signOut(removeLocalCopy: boolean): Promise<void> {
  stopScheduler()
  await signOutHere()
  await leaveAccount(removeLocalCopy)
  setSyncStatus({
    account: undefined,
    enabled: undefined,
    state: 'local-only',
    message: undefined,
    conflicts: 0,
    lastSyncAt: undefined,
    revision: undefined,
    usage: undefined,
  })
}

export type { Account }
