/**
 * Opt-in developer diagnostics (Part 9B, P9B.12). Off unless the browser has
 * `localStorage['sba:diagnostics'] = '1'` (set it in the developer tools, reload). When on,
 * timings and loading, sync, storage and coach-share outcomes are written to this browser's
 * console, and nowhere else: there is no telemetry, nothing is sent or stored.
 *
 * Details are numbers, booleans and short identifiers by type: never answers, notes, stories or
 * any other learner text. A call site passes counts, ids of content items and error names only.
 */
type Detail = string | number | boolean | undefined

let enabled: boolean | undefined

export function diagnosticsEnabled(): boolean {
  if (enabled === undefined) {
    try {
      enabled = globalThis.localStorage?.getItem('sba:diagnostics') === '1'
    } catch {
      enabled = false
    }
  }
  return enabled
}

/** For tests: read the flag again. */
export function resetDiagnostics(): void {
  enabled = undefined
}

export function diagnose(topic: string, details: Readonly<Record<string, Detail>> = {}): void {
  if (!diagnosticsEnabled()) return
  console.info(`[sba:${topic}]`, details)
}
