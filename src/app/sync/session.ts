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
  setSyncStatus({ state: valid === 'offline' ? 'offline' : 'disabled' })
}

export async function signIn(): Promise<void> {
  await signInWithGitHub()
}

/** The learner's choice on a first sign-in on this device. */
export async function chooseFirstSignIn(choice: FirstSignInChoice | 'cancel'): Promise<void> {
  const account = useSyncStatus.getState().firstSignIn
  if (!account) return
  setSyncStatus({ firstSignIn: undefined })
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
  await signOutHere()
  await leaveAccount(removeLocalCopy)
  setSyncStatus({
    account: undefined,
    state: 'local-only',
    message: undefined,
    conflicts: 0,
    lastSyncAt: undefined,
    revision: undefined,
  })
}

export type { Account }
