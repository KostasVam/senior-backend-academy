/**
 * Named timings in the browser's own performance timeline ("sba:" entries), read by
 * scripts/measure-startup.ts, and with opt-in diagnostics on, logged to the console
 * (domain/diagnostics.ts). Nothing is recorded anywhere else or sent anywhere.
 */
import { diagnose } from './diagnostics'

function measure(name: string, start: number): void {
  diagnose('timing', { name, ms: Math.round((performance.now() - start) * 10) / 10 })
  try {
    performance.measure(`sba:${name}`, { start, end: performance.now() })
  } catch {
    // Some test environments have no User Timing; the timing is only for measurement.
  }
}

export function timed<T>(name: string, run: () => T): T {
  const start = performance.now()
  try {
    return run()
  } finally {
    measure(name, start)
  }
}

export async function timedAsync<T>(name: string, run: () => Promise<T>): Promise<T> {
  const start = performance.now()
  try {
    return await run()
  } finally {
    measure(name, start)
  }
}

export function mark(name: string): void {
  try {
    if (performance.getEntriesByName(`sba:${name}`, 'mark').length === 0) performance.mark(`sba:${name}`)
  } catch {
    // As above.
  }
}
