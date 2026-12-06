/** A replaceable clock, so tests can control time. */
let source: () => number = () => Date.now()

export function now(): number {
  return source()
}

export function setClock(fn: (() => number) | null): void {
  source = fn ?? (() => Date.now())
}

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
}
