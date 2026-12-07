/**
 * A hash table with separate chaining, following java.util.HashMap for String keys.
 *
 * Modelled as in OpenJDK (checked against OpenJDK 17, see docs/PART5_PLAN.md):
 * - the key's hash is String.hashCode (h = 31·h + c over the characters, in 32-bit arithmetic);
 * - HashMap spreads it as h ^ (h >>> 16) and picks the bucket with spread & (capacity − 1), so the
 *   capacity is always a power of two;
 * - a new entry is appended to its bucket's chain; a lookup walks the chain comparing the stored
 *   hash first and then the key;
 * - the default capacity is 16 and the load factor 0.75: when an insert makes the size exceed
 *   capacity × 0.75, the table doubles and every entry moves to its index in the new table.
 *
 * Simplified: the table exists from the start (HashMap allocates it on the first put); chains
 * are never converted to trees (HashMap converts a chain to a tree when a bucket that already holds 8 entries gets another and the capacity is at least 64, and resizes instead in a smaller table);
 * values are not shown beyond a version number. Pure.
 */
import type { SimModel } from './core'
import type { SimDefinition } from './registry'

export interface HashConfig {
  capacity: number
  loadFactor: number
}

export interface Entry {
  key: string
  hash: number
  version: number
}

export interface HashState {
  buckets: Entry[][]
  size: number
  loadFactor: number
  resizes: number
  /** The last lookup or insert: which bucket, and which entries it examined. */
  probe: { op: 'put' | 'get' | 'remove'; key: string; bucket: number; examined: string[]; found: boolean } | null
}

export type HashAction = { type: 'put'; key: string } | { type: 'get'; key: string } | { type: 'remove'; key: string }

export interface HashObservation {
  capacity: number
  threshold: number
  loadFactorNow: number
  longestChain: number
  /** Buckets holding more than one entry. */
  collisions: number
}

/** Java's String.hashCode. */
export function javaStringHash(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0
  return h
}

/** HashMap's spread and index. */
export const spread = (h: number) => (h ^ (h >>> 16)) | 0
export const bucketIndex = (h: number, capacity: number) => spread(h) & (capacity - 1)

const threshold = (s: { buckets: unknown[]; loadFactor: number }) => Math.floor(s.buckets.length * s.loadFactor)

const isPowerOfTwo = (n: number) => Number.isInteger(n) && n > 0 && (n & (n - 1)) === 0

function rehash(buckets: Entry[][], capacity: number): Entry[][] {
  const out: Entry[][] = Array.from({ length: capacity }, () => [])
  for (const chain of buckets) for (const e of chain) out[bucketIndex(e.hash, capacity)]!.push(e)
  return out
}

function find(s: HashState, key: string) {
  const hash = javaStringHash(key)
  const bucket = bucketIndex(hash, s.buckets.length)
  const examined: string[] = []
  for (const e of s.buckets[bucket]!) {
    examined.push(e.key)
    if (e.hash === hash && e.key === key) return { hash, bucket, examined, entry: e }
  }
  return { hash, bucket, examined, entry: null }
}

export const hashModel: SimModel<HashConfig, HashState, HashAction, HashObservation> = {
  id: 'hash-tables',

  init(config) {
    const capacity = isPowerOfTwo(config.capacity) ? config.capacity : 16
    return {
      buckets: Array.from({ length: capacity }, () => []),
      size: 0,
      loadFactor: config.loadFactor,
      resizes: 0,
      probe: null,
    }
  },

  apply(s, a) {
    if (!a.key) return { ok: false, reason: 'Give a key.' }
    const f = find(s, a.key)
    const where = `hash ${f.hash}, spread ${spread(f.hash)}, bucket ${f.bucket} of ${s.buckets.length}`
    const walked = f.examined.length
      ? `It examines ${f.examined.length} entr${f.examined.length === 1 ? 'y' : 'ies'} in that chain (${f.examined.join(', ')}).`
      : 'The bucket is empty.'
    switch (a.type) {
      case 'get':
        return {
          ok: true,
          state: { ...s, probe: { op: 'get', key: a.key, bucket: f.bucket, examined: f.examined, found: !!f.entry } },
          events: [`get("${a.key}"): ${where}. ${walked} ${f.entry ? 'Found.' : 'Not found.'}`],
        }
      case 'remove': {
        if (!f.entry)
          return {
            ok: true,
            state: { ...s, probe: { op: 'remove', key: a.key, bucket: f.bucket, examined: f.examined, found: false } },
            events: [`remove("${a.key}"): ${where}. ${walked} Not found; nothing changes.`],
          }
        const buckets = s.buckets.map((c, i) => (i === f.bucket ? c.filter((e) => e.key !== a.key) : c))
        return {
          ok: true,
          state: {
            ...s,
            buckets,
            size: s.size - 1,
            probe: { op: 'remove', key: a.key, bucket: f.bucket, examined: f.examined, found: true },
          },
          events: [`remove("${a.key}"): ${where}. ${walked} The entry is unlinked from the chain.`],
        }
      }
      case 'put': {
        if (f.entry) {
          const buckets = s.buckets.map((c, i) =>
            i === f.bucket ? c.map((e) => (e.key === a.key ? { ...e, version: e.version + 1 } : e)) : c,
          )
          return {
            ok: true,
            state: {
              ...s,
              buckets,
              probe: { op: 'put', key: a.key, bucket: f.bucket, examined: f.examined, found: true },
            },
            events: [
              `put("${a.key}"): ${where}. ${walked} The key is already there, so its value is replaced and the size stays ${s.size}.`,
            ],
          }
        }
        let buckets = s.buckets.map((c, i) => (i === f.bucket ? [...c, { key: a.key, hash: f.hash, version: 1 }] : c))
        const size = s.size + 1
        const events = [
          `put("${a.key}"): ${where}. ${walked} The new entry is appended${f.examined.length ? ', so this bucket now holds a chain of colliding keys' : ''}.`,
        ]
        let resizes = s.resizes
        if (size > threshold(s)) {
          const capacity = buckets.length * 2
          buckets = rehash(buckets, capacity)
          resizes++
          events.push(
            `The size is now ${size}, above the threshold ${threshold(s)} (${s.buckets.length} × ${s.loadFactor}). The table doubles to ${capacity} buckets and every entry is placed again by spread & ${capacity - 1}.`,
          )
        }
        return {
          ok: true,
          state: {
            ...s,
            buckets,
            size,
            resizes,
            probe: {
              op: 'put',
              key: a.key,
              bucket: bucketIndex(f.hash, buckets.length),
              examined: f.examined,
              found: false,
            },
          },
          events,
        }
      }
    }
  },

  observe(s) {
    const capacity = s.buckets.length
    return {
      capacity,
      threshold: threshold(s),
      loadFactorNow: s.size / capacity,
      longestChain: Math.max(0, ...s.buckets.map((c) => c.length)),
      collisions: s.buckets.filter((c) => c.length > 1).length,
    }
  },

  invariants(s) {
    const out: string[] = []
    if (!isPowerOfTwo(s.buckets.length)) out.push('the capacity is not a power of two')
    const all = s.buckets.flat()
    if (all.length !== s.size) out.push('the size does not match the number of entries')
    if (new Set(all.map((e) => e.key)).size !== all.length) out.push('a key is stored twice')
    s.buckets.forEach((c, i) => {
      for (const e of c) if (bucketIndex(e.hash, s.buckets.length) !== i) out.push(`${e.key} is in the wrong bucket`)
    })
    if (s.size > threshold(s)) out.push('the size exceeds the threshold without a resize')
    return out
  },

  actions(s) {
    const keys = [
      'Aa',
      'BB',
      'AaAa',
      'BBBB',
      'apple',
      'pear',
      'user:42',
      ...Array.from({ length: 14 }, (_, i) => `k${i + 1}`),
    ]
    const present = new Set(s.buckets.flat().map((e) => e.key))
    return [
      ...keys.filter((k) => !present.has(k)).map((key) => ({ type: 'put' as const, key })),
      ...[...present].flatMap((key) => [
        { type: 'get' as const, key },
        { type: 'remove' as const, key },
      ]),
    ]
  },

  describe(a) {
    return `${a.type}("${a.key}")`
  },
}

const put = (key: string): HashAction => ({ type: 'put', key })
const get = (key: string): HashAction => ({ type: 'get', key })
const config: HashConfig = { capacity: 16, loadFactor: 0.75 }

export const definition: SimDefinition<HashConfig, HashState, HashAction, HashObservation> = {
  model: hashModel,
  scenarios: [
    {
      id: 'collision',
      title: 'Two different keys, one bucket',
      goal: 'Different keys can share a hash code; the table keeps both in one bucket and tells them apart with equals.',
      run: { config, actions: [put('apple'), put('Aa'), put('BB'), get('BB')] },
      narration: [
        'apple lands in bucket 1.',
        '"Aa" has hash code 2112 and lands in bucket 0.',
        '"BB" also has hash code 2112: same bucket, appended after "Aa".',
        'get("BB") goes to bucket 0, examines "Aa" (same hash, not equal), then finds "BB".',
      ],
    },
    {
      id: 'replace',
      title: 'Putting a key that is already there',
      goal: 'A map holds each key once: a second put replaces the value instead of adding an entry.',
      run: { config, actions: [put('user:42'), put('pear'), put('user:42')] },
      narration: [
        'user:42 has a negative hash code; the spread and mask still give a bucket between 0 and 15 (here 7).',
        'pear goes to bucket 2.',
        'put("user:42") again finds the key in bucket 7 and replaces its value; the size stays 2.',
      ],
    },
    {
      id: 'resize',
      title: 'The thirteenth entry doubles the table',
      goal: 'With 16 buckets and load factor 0.75 the threshold is 12; the insert that makes the size 13 resizes the table to 32.',
      run: { config, actions: Array.from({ length: 13 }, (_, i) => put(`k${i + 1}`)) },
      narration: [
        ...Array.from({ length: 12 }, (_, i) => `put("k${i + 1}"): size ${i + 1} of threshold 12.`),
        'put("k13"): size 13 exceeds 12, so the table doubles to 32 buckets and every entry is placed again.',
      ],
    },
    {
      id: 'long-chain',
      title: 'Many keys with the same hash code',
      goal: 'When keys collide, a lookup walks the chain: cost grows with the chain, not with the table.',
      run: { config, actions: [put('AaAa'), put('AaBB'), put('BBAa'), put('BBBB'), get('BBBB'), get('AaAa')] },
      narration: [
        'AaAa: hash code 2031744, bucket 15.',
        'AaBB: the same hash code, appended to bucket 15.',
        'BBAa: the same again.',
        'BBBB: the same again. Four entries, one bucket.',
        'get("BBBB") examines all four entries before finding it.',
        'get("AaAa") finds it at the head of the chain, after one.',
      ],
    },
  ],
  resolvers: {
    'same-bucket': (_b, after) => (after.probe!.bucket === 0 ? 'same' : 'different'),
    'replace-size': (_b, after) => String(after.size),
    'thirteenth-put': (_b, after) => (after.buckets.length === 32 ? 'resize' : 'no-resize'),
    'chain-cost': (_b, after) => String(after.probe!.examined.length),
  },
}
