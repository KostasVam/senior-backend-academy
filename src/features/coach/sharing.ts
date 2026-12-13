/**
 * The Coach page's sharing actions, shared by "Share with my AI connector" and "AI access and
 * privacy". The sharing code (src/app/coach/share.ts) is loaded only when one of them runs.
 */
import { updateSettings, useApp } from '@/app/store'
import type { CoachSettings } from '@/domain/types'

export function setCoach(
  current: CoachSettings | undefined,
  patch: { [K in keyof CoachSettings]?: CoachSettings[K] | undefined },
) {
  const next: Record<string, unknown> = { ...current, ...patch }
  for (const key of Object.keys(next)) if (next[key] === undefined) delete next[key]
  updateSettings({ coach: Object.keys(next).length ? (next as CoachSettings) : undefined })
}

export const loadSharer = () => import('@/app/coach/share').then((m) => m.coachSharer())

/**
 * Switches sharing off for the account, as the switch does: forgets the consent here and deletes the
 * stored summary. Resolves to whether the deletion reached the cloud.
 */
export async function stopSharing(): Promise<boolean> {
  setCoach(useApp.getState().settings.coach, { shareWithConnector: undefined, consentAt: undefined })
  try {
    return await (await loadSharer()).turnOff()
  } catch {
    return false
  }
}
