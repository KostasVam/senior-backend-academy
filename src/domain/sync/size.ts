/**
 * Part 9B.1: the size of a payload as the database measures it.
 *
 * `push_snapshot` checks `octet_length(p_payload::text)`: the UTF-8 length of the jsonb value's
 * text form, which PostgreSQL writes with a space after every `:` and every `,` between elements
 * (docs: datatype-json.html, `{"bar": "baz", "active": false, "balance": 7.77}`). That is larger
 * than `JSON.stringify`, which has no spaces: one byte more per key and per separator. Measuring
 * `JSON.stringify` alone under-counts by about 4 to 6% on learner data, so a payload the client
 * thought fitted could still be refused (docs/PART9B1_REPORT.md, "Exact cause").
 *
 * Strings and keys are counted as JSON.stringify writes them (the same escapes as PostgreSQL for
 * quotes, backslashes and control characters). Numbers can differ in rare forms (`1e-7` is written
 * `0.0000001` by PostgreSQL); the estimate stays within a few bytes per such number.
 */

/** The largest cloud envelope (format 1) or head (format 2) the database accepts: 5 MiB, as measured here. */
export const CLOUD_HEAD_LIMIT_BYTES = 5 * 1024 * 1024
/** Above this share of the limit the storage status says the cloud copy is close to it. */
export const NEAR_LIMIT_SHARE = 0.7

const encoder = new TextEncoder()

/** UTF-8 bytes of a string as a JSON string literal, quotes included. */
function stringBytes(s: string): number {
  // Fast path: printable ASCII with nothing to escape is its own length plus the quotes.
  let ascii = true
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    if (c < 0x20 || c > 0x7e || c === 0x22 || c === 0x5c) {
      ascii = false
      break
    }
  }
  return ascii ? s.length + 2 : encoder.encode(JSON.stringify(s)).length
}

function walk(value: unknown): number {
  if (value === null) return 4
  switch (typeof value) {
    case 'string':
      return stringBytes(value)
    case 'number':
      return Number.isFinite(value) ? String(value).length : 4
    case 'boolean':
      return value ? 4 : 5
    case 'object': {
      if (Array.isArray(value)) {
        if (value.length === 0) return 2
        let n = 2 + (value.length - 1) * 2
        for (const v of value) n += v === undefined || typeof v === 'function' ? 4 : walk(v)
        return n
      }
      let n = 2
      let keys = 0
      for (const key of Object.keys(value)) {
        const v = (value as Record<string, unknown>)[key]
        if (v === undefined || typeof v === 'function') continue
        // "key": value, with the space after the colon.
        n += stringBytes(key) + 2 + walk(v)
        keys++
      }
      if (keys > 1) n += (keys - 1) * 2
      return n
    }
    default:
      return 0
  }
}

/** Bytes of `octet_length(value::jsonb::text)` in PostgreSQL. */
export function jsonbTextBytes(value: unknown): number {
  return walk(value)
}

/** Bytes of `JSON.stringify(value)` as UTF-8: what goes over the network in a request body. */
export function jsonBytes(value: unknown): number {
  return encoder.encode(JSON.stringify(value)).length
}
