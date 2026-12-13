/**
 * Which settings follow the learner across devices and which stay on one device
 * (docs/SYNC_ARCHITECTURE.md, "Settings").
 *
 * Shared: what the learner is studying for and how they plan it. Device: how this browser looks
 * and what it did locally. A setting not listed in either list is device-specific, so a new
 * setting never starts syncing by accident.
 */
import type { Settings } from '@/domain/types'

export const SHARED_SETTINGS = [
  'interviewDate',
  'dailyReviewCap',
  'activeTrackId',
  'recallFirst',
  'plan',
  // Part 8.3: the adopted study plan, one atomic value. Data version 6 keeps older builds from
  // syncing (they would drop it), see docs/AI_STUDY_PLAN_ARCHITECTURE.md.
  'studyPlan',
] as const
export const DEVICE_SETTINGS = ['theme', 'lastExportAt'] as const

export type SharedSettings = Partial<Pick<Settings, (typeof SHARED_SETTINGS)[number]>>
export type DeviceSettings = Partial<Omit<Settings, (typeof SHARED_SETTINGS)[number]>>

export function splitSettings(settings: Settings): { shared: SharedSettings; device: DeviceSettings } {
  const shared: Record<string, unknown> = {}
  const device: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(settings)) {
    if (value === undefined) continue
    if ((SHARED_SETTINGS as readonly string[]).includes(key)) shared[key] = value
    else device[key] = value
  }
  return { shared: shared as SharedSettings, device: device as DeviceSettings }
}
