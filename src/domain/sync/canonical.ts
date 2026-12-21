/**
 * Canonical JSON and a content hash, used to compare records across devices without relying on
 * key order or clocks. Pure; no DOM or network.
 */

/** JSON with object keys sorted and `undefined` properties left out, so equal values give equal text. */
export function canonical(value: unknown): string {
  return JSON.stringify(sortKeys(value))
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((v) => (v === undefined ? null : sortKeys(v)))
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const key of Object.keys(value).sort()) {
      const v = (value as Record<string, unknown>)[key]
      if (v !== undefined) out[key] = sortKeys(v)
    }
    return out
  }
  return value
}

/**
 * True when `canonical(a) === canonical(b)`, decided by walking both values instead of writing them
 * (Part 9B.1: the sync compares every sealed record on each round, and writing sorted JSON for each
 * was most of its time). Values JSON would write differently than they are (a non-finite number, an
 * object with `toJSON` or a prototype other than Object's) fall back to comparing the text.
 */
export function sameValue(a: unknown, b: unknown): boolean {
  const r = walkEqual(a, b)
  return r === undefined ? canonical(a) === canonical(b) : r
}

const plain = (v: object) => {
  const proto = Object.getPrototypeOf(v) as unknown
  return (proto === Object.prototype || proto === null) && typeof (v as { toJSON?: unknown }).toJSON !== 'function'
}

/** Structural equality with canonical()'s rules, or undefined when the text must decide. */
function walkEqual(a: unknown, b: unknown): boolean | undefined {
  if (a === b) return typeof a === 'number' && !Number.isFinite(a) ? undefined : true
  if (typeof a === 'number' && !Number.isFinite(a)) return undefined
  if (typeof b === 'number' && !Number.isFinite(b)) return undefined
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') {
    if (typeof a === 'object' && a !== null && !Array.isArray(a) && !plain(a)) return undefined
    if (typeof b === 'object' && b !== null && !Array.isArray(b) && !plain(b)) return undefined
    if (typeof a === 'function' || typeof b === 'function' || typeof a === 'symbol' || typeof b === 'symbol' || typeof a === 'bigint' || typeof b === 'bigint') return undefined
    return false
  }
  if (Array.isArray(a) !== Array.isArray(b)) return Array.isArray(a) ? (plain(b) ? false : undefined) : plain(a) ? false : undefined
  if (Array.isArray(a)) {
    const y = b as unknown[]
    if (a.length !== y.length) return false
    for (let i = 0; i < a.length; i++) {
      const r = walkEqual(a[i] === undefined ? null : a[i], y[i] === undefined ? null : y[i])
      if (r !== true) return r
    }
    return true
  }
  if (!plain(a) || !plain(b)) return undefined
  const x = a as Record<string, unknown>
  const y = b as Record<string, unknown>
  let n = 0
  for (const key in x) {
    if (!Object.prototype.hasOwnProperty.call(x, key)) continue
    const v = x[key]
    if (v === undefined || typeof v === 'function' || typeof v === 'symbol') {
      if (typeof v !== 'undefined') return undefined
      continue
    }
    n++
    if (!Object.prototype.hasOwnProperty.call(y, key)) return false
    const r = walkEqual(v, y[key])
    if (r !== true) return r
  }
  let m = 0
  for (const key in y) {
    if (!Object.prototype.hasOwnProperty.call(y, key)) continue
    const v = y[key]
    if (typeof v === 'function' || typeof v === 'symbol') return undefined
    if (v !== undefined) m++
  }
  return n === m
}

/**
 * A 53-bit content hash (cyrb53) of the canonical JSON, as 14 hex digits. Not cryptographic: it
 * identifies a deleted record's content in a tombstone, and a collision would at worst remove a
 * record that equals a deleted one in hash only, which is improbable at these sizes.
 */
export function contentHash(value: unknown): string {
  const text = canonical(value)
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0')
}

/**
 * True when `big` has every property of `small` with an equal value, and possibly more.
 * Used for immutable records that gain a field after they were first written (a recall
 * self-rating added to an attempt): the copy with the added field is the later one.
 */
export function extends_(big: unknown, small: unknown): boolean {
  if (sameValue(big, small)) return true
  if (
    !big ||
    !small ||
    typeof big !== 'object' ||
    typeof small !== 'object' ||
    Array.isArray(big) ||
    Array.isArray(small)
  )
    return false
  const b = big as Record<string, unknown>
  for (const [key, v] of Object.entries(small as Record<string, unknown>)) {
    if (v === undefined) continue
    if (!(key in b) || !extends_(b[key], v)) return false
  }
  return true
}
