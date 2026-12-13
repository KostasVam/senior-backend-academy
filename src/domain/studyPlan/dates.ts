/**
 * Calendar days for study plans. A plan is written in the learner's calendar (YYYY-MM-DD); its days
 * are counted as whole calendar days, independent of daylight-saving changes. A timestamp maps to a
 * calendar day through the Academy's study day (local time, 04:00 rollover), as everywhere else.
 */
import { studyDayStart } from '@/domain/srs'
import { WEEKDAYS, type Weekday } from './constants'

const DAY_MS = 86_400_000

/** Days since 1970-01-01 for a valid YYYY-MM-DD, or undefined (also for dates such as 2026-02-30). */
export function dayNumber(date: string): number | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!m) return undefined
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const ms = Date.UTC(y, mo - 1, d)
  const back = new Date(ms)
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return undefined
  return ms / DAY_MS
}

export function dayString(n: number): string {
  return new Date(n * DAY_MS).toISOString().slice(0, 10)
}

export function weekdayOf(n: number): Weekday {
  return WEEKDAYS[new Date(n * DAY_MS).getUTCDay()]!
}

/** The calendar day of the study day that contains `timestamp`, in local time. */
export function studyDate(timestamp: number): string {
  const start = new Date(studyDayStart(timestamp))
  const pad = (v: number) => String(v).padStart(2, '0')
  return `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}`
}

/** The study days of a plan window, as day numbers, in order. */
export function studyDays(start: number, days: number, weekdays: readonly Weekday[]): number[] {
  const on = new Set(weekdays)
  const out: number[] = []
  for (let n = start; n < start + days; n++) if (on.has(weekdayOf(n))) out.push(n)
  return out
}
