/**
 * One register holding a number in binary: an 8-bit two's complement integer (Java `byte`), an
 * IEEE 754 binary32 float (Java `float`) or binary64 double (Java `double`).
 *
 * The arithmetic is the browser's own IEEE 754 arithmetic: binary64 is JavaScript's number, and
 * binary32 results are rounded with Math.fround, which gives the correctly rounded float result
 * for one addition of two floats. Integers wrap modulo 256, as a Java `byte` does when an
 * addition is assigned back to it. Exact decimal expansions are computed from the bits with
 * BigInt. The scenario outcomes were also checked against Java (OpenJDK 17, BigDecimal).
 *
 * Simplified: one register, addition only, round-to-nearest-even only, and decimal literals are
 * first parsed to binary64 and then rounded to binary32 (double rounding, which can differ from
 * direct rounding for rare literals; the literals in the scenarios are unaffected). Pure.
 */
import type { SimModel } from './core'
import type { SimDefinition } from './registry'

export type NumberFormat = 'int8' | 'float32' | 'float64'
export const FORMAT_LABEL: Record<NumberFormat, string> = {
  int8: '8-bit integer (Java byte)',
  float32: '32-bit float (Java float)',
  float64: '64-bit double (Java double)',
}

export interface NumbersConfig {
  format: NumberFormat
}

export interface NumbersState {
  format: NumberFormat
  value: number
  /** The decimal the learner last asked for: what the register "should" hold. */
  intended: string
  overflowed: boolean
  steps: number
}

export type NumbersAction =
  { type: 'set'; literal: string } | { type: 'add'; literal: string } | { type: 'flip'; bit: number }

export type NumberKind = 'integer' | 'zero' | 'normal' | 'subnormal' | 'infinity' | 'nan'

export interface NumbersObservation {
  bits: string
  /** Field boundaries for display: name and bit count, in order. */
  fields: { name: string; bits: string }[]
  kind: NumberKind
  /** Exact decimal value of what is stored. */
  exact: string
  /** Whether the stored value is exactly the intended decimal. */
  exactMatch: boolean
  /** Unbiased exponent for floats. */
  exponent: number | null
}

const WIDTH: Record<NumberFormat, number> = { int8: 8, float32: 32, float64: 64 }

const wrap8 = (n: number) => ((((Math.trunc(n) + 128) % 256) + 256) % 256) - 128

/** Normalises a decimal literal: no leading or trailing zeros, no plus sign. */
export function normaliseDecimal(lit: string): string {
  const m = /^\s*([+-])?(\d*)(?:\.(\d*))?\s*$/.exec(lit)
  if (!m || (!m[2] && !m[3])) return lit.trim()
  const int = (m[2] ?? '').replace(/^0+(?=\d)/, '') || '0'
  const frac = (m[3] ?? '').replace(/0+$/, '')
  const body = frac ? `${int}.${frac}` : int
  return m[1] === '-' && body !== '0' ? `-${body}` : body
}

/** The exact decimal value of a binary64 number (every binary32 value is one too). */
export function exactDecimal(x: number): string {
  if (Number.isNaN(x)) return 'NaN'
  if (!Number.isFinite(x)) return x > 0 ? 'Infinity' : '-Infinity'
  if (x === 0) return Object.is(x, -0) ? '-0' : '0'
  const dv = new DataView(new ArrayBuffer(8))
  dv.setFloat64(0, x)
  const hi = dv.getUint32(0)
  const lo = dv.getUint32(4)
  const sign = hi >>> 31 ? '-' : ''
  const biased = (hi >>> 20) & 0x7ff
  let mant = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo)
  let e: number
  if (biased === 0) e = -1074
  else {
    mant |= 1n << 52n
    e = biased - 1075
  }
  if (e >= 0) return sign + (mant << BigInt(e)).toString()
  const k = -e
  const digits = (mant * 5n ** BigInt(k)).toString().padStart(k + 1, '0')
  const frac = digits.slice(-k).replace(/0+$/, '')
  return sign + digits.slice(0, -k) + (frac ? `.${frac}` : '')
}

export function toBits(format: NumberFormat, value: number): string {
  if (format === 'int8') return (value & 0xff).toString(2).padStart(8, '0')
  const dv = new DataView(new ArrayBuffer(8))
  if (format === 'float32') {
    dv.setFloat32(0, value)
    return dv.getUint32(0).toString(2).padStart(32, '0')
  }
  dv.setFloat64(0, value)
  return dv.getUint32(0).toString(2).padStart(32, '0') + dv.getUint32(4).toString(2).padStart(32, '0')
}

export function fromBits(format: NumberFormat, bits: string): number {
  if (format === 'int8') return wrap8(parseInt(bits, 2))
  const dv = new DataView(new ArrayBuffer(8))
  if (format === 'float32') {
    dv.setUint32(0, parseInt(bits, 2))
    return dv.getFloat32(0)
  }
  dv.setUint32(0, parseInt(bits.slice(0, 32), 2))
  dv.setUint32(4, parseInt(bits.slice(32), 2))
  return dv.getFloat64(0)
}

const round = (format: NumberFormat, x: number) => (format === 'float32' ? Math.fround(x) : x)

const parse = (lit: string): number | null => {
  const t = lit.trim()
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(t)) return null
  return Number(t)
}

/** The decimal sum of two literals, digit by digit, for the intended value. */
function addDecimal(a: string, b: string): string {
  const split = (s: string) => {
    const n = normaliseDecimal(s)
    const neg = n.startsWith('-')
    const [i, f = ''] = (neg ? n.slice(1) : n).split('.')
    return { neg, i: i!, f }
  }
  const x = split(a)
  const y = split(b)
  const scale = Math.max(x.f.length, y.f.length)
  const big = (p: { neg: boolean; i: string; f: string }) => (p.neg ? -1n : 1n) * BigInt(p.i + p.f.padEnd(scale, '0'))
  const sum = big(x) + big(y)
  const neg = sum < 0n
  const digits = (neg ? -sum : sum).toString().padStart(scale + 1, '0')
  const out = scale ? `${digits.slice(0, -scale)}.${digits.slice(-scale)}` : digits
  return normaliseDecimal((neg ? '-' : '') + out)
}

export const numbersModel: SimModel<NumbersConfig, NumbersState, NumbersAction, NumbersObservation> = {
  id: 'binary-floating-point',

  init(config) {
    return { format: config.format, value: 0, intended: '0', overflowed: false, steps: 0 }
  },

  apply(s, a) {
    const f = s.format
    switch (a.type) {
      case 'set':
      case 'add': {
        const n = parse(a.literal)
        if (n === null) return { ok: false, reason: `${a.literal} is not a decimal number.` }
        if (f === 'int8' && !Number.isInteger(n)) return { ok: false, reason: 'A byte holds whole numbers only.' }
        const intended = a.type === 'set' ? normaliseDecimal(a.literal) : addDecimal(s.intended, a.literal)
        if (f === 'int8') {
          const raw = a.type === 'set' ? n : s.value + n
          const value = wrap8(raw)
          const overflowed = value !== raw
          return {
            ok: true,
            state: { ...s, value, intended, overflowed, steps: s.steps + 1 },
            events: [
              overflowed
                ? `${raw} does not fit in a byte (−128 to 127). The bits wrap around: the byte now holds ${value}.`
                : `The byte now holds ${value}.`,
            ],
          }
        }
        const operand = round(f, n)
        const value = a.type === 'set' ? operand : round(f, s.value + operand)
        const exact = exactDecimal(value)
        const events = [
          a.type === 'set'
            ? `${normaliseDecimal(a.literal)} is stored as the nearest ${f === 'float32' ? 'float' : 'double'}: ${exact}.`
            : `${exactDecimal(s.value)} + ${exactDecimal(operand)} is rounded to the nearest ${f === 'float32' ? 'float' : 'double'}: ${exact}.`,
        ]
        if (a.type === 'add' && value === s.value && operand !== 0)
          events.push(
            `Adding ${normaliseDecimal(a.literal)} changed nothing: it is no larger than half the gap to the next representable value, and a tie rounds to the neighbour with an even last bit.`,
          )
        if (!Number.isFinite(value))
          events.push('The result is beyond the largest finite value, so it became Infinity.')
        return {
          ok: true,
          state: { ...s, value, intended, overflowed: !Number.isFinite(value), steps: s.steps + 1 },
          events,
        }
      }
      case 'flip': {
        const width = WIDTH[f]
        if (!Number.isInteger(a.bit) || a.bit < 0 || a.bit >= width)
          return { ok: false, reason: `Bit ${a.bit} does not exist.` }
        const bits = toBits(f, s.value)
        const flipped = bits.slice(0, a.bit) + (bits[a.bit] === '1' ? '0' : '1') + bits.slice(a.bit + 1)
        const value = fromBits(f, flipped)
        const exact = exactDecimal(value)
        return {
          ok: true,
          state: {
            ...s,
            value,
            intended: Number.isFinite(value) ? exact : s.intended,
            overflowed: false,
            steps: s.steps + 1,
          },
          events: [`Bit ${a.bit + 1} from the left is flipped; the register now holds ${exact}.`],
        }
      }
    }
  },

  observe(s) {
    const bits = toBits(s.format, s.value)
    const exact = exactDecimal(s.value)
    if (s.format === 'int8')
      return {
        bits,
        fields: [
          { name: 'sign (worth −128)', bits: bits.slice(0, 1) },
          { name: 'value bits', bits: bits.slice(1) },
        ],
        kind: 'integer',
        exact,
        exactMatch: exact === s.intended,
        exponent: null,
      }
    const ew = s.format === 'float32' ? 8 : 11
    const expBits = bits.slice(1, 1 + ew)
    const biased = parseInt(expBits, 2)
    const max = (1 << ew) - 1
    const fracZero = /^0*$/.test(bits.slice(1 + ew))
    const kind: NumberKind =
      biased === max ? (fracZero ? 'infinity' : 'nan') : biased === 0 ? (fracZero ? 'zero' : 'subnormal') : 'normal'
    const bias = (1 << (ew - 1)) - 1
    return {
      bits,
      fields: [
        { name: 'sign', bits: bits.slice(0, 1) },
        { name: 'exponent', bits: expBits },
        { name: 'fraction', bits: bits.slice(1 + ew) },
      ],
      kind,
      exact,
      exactMatch: exact === s.intended,
      exponent: kind === 'normal' ? biased - bias : kind === 'subnormal' ? 1 - bias : null,
    }
  },

  invariants(s) {
    const out: string[] = []
    const back = fromBits(s.format, toBits(s.format, s.value))
    if (!Object.is(back, s.value) && !(Number.isNaN(back) && Number.isNaN(s.value)))
      out.push('the bits do not encode the stored value')
    if (s.format === 'int8' && (s.value < -128 || s.value > 127 || !Number.isInteger(s.value)))
      out.push('the byte is out of range')
    if (s.format === 'float32' && !Number.isNaN(s.value) && Math.fround(s.value) !== s.value)
      out.push('the float holds a value that is not a float')
    return out
  },

  actions(s) {
    const lits =
      s.format === 'int8'
        ? ['1', '-1', '100', '127']
        : ['0.1', '0.2', '1', '16777216', '100000000000000000000000000000000000000']
    return [
      ...lits.map((literal) => ({ type: 'add' as const, literal })),
      ...lits.map((literal) => ({ type: 'set' as const, literal })),
      { type: 'flip', bit: 0 },
      { type: 'flip', bit: WIDTH[s.format] - 1 },
    ]
  },

  describe(a) {
    if (a.type === 'flip') return a.bit === 0 ? 'Flip the leftmost bit' : `Flip bit ${a.bit + 1} from the left`
    const lit = a.literal.length > 12 ? Number(a.literal).toExponential() : a.literal
    return a.type === 'set' ? `Store ${lit}` : `Add ${lit}`
  },
}

const set = (literal: string): NumbersAction => ({ type: 'set', literal })
const add = (literal: string): NumbersAction => ({ type: 'add', literal })

export const definition: SimDefinition<NumbersConfig, NumbersState, NumbersAction, NumbersObservation> = {
  model: numbersModel,
  scenarios: [
    {
      id: 'byte-overflow',
      title: 'A byte that overflows',
      goal: 'Fixed-width integers wrap around silently: one past the largest value is the smallest.',
      run: { config: { format: 'int8' }, actions: [set('120'), add('7'), add('1')] },
      narration: [
        'Store 120.',
        'Add 7: 127, the largest value a byte holds.',
        'Add 1: the bits wrap and the byte holds −128.',
      ],
    },
    {
      id: 'twos-complement',
      title: 'Negative numbers in two’s complement',
      goal: 'In two’s complement the top bit is worth −128, so −1 is all ones.',
      run: { config: { format: 'int8' }, actions: [set('-1'), { type: 'flip', bit: 0 }] },
      narration: [
        'Store −1: every bit is 1, that is −128 + 64 + 32 + 16 + 8 + 4 + 2 + 1.',
        'Clear the top bit: 0111 1111 is 127.',
      ],
    },
    {
      id: 'point-one-float',
      title: '0.1 as a float',
      goal: '0.1 has no finite binary expansion, so a float stores the nearest value it can.',
      run: { config: { format: 'float32' }, actions: [set('0.5'), set('0.1')] },
      narration: [
        'Store 0.5, which is 2⁻¹: stored exactly.',
        'Store 0.1: the float holds the nearest binary value, slightly above 0.1.',
      ],
    },
    {
      id: 'sum-point-one',
      title: 'Adding 0.1 ten times in a double',
      goal: 'Each addition rounds, and the errors add up: the total is not exactly 1.',
      run: { config: { format: 'float64' }, actions: [set('0'), ...Array.from({ length: 10 }, () => add('0.1'))] },
      narration: [
        'Start at 0.',
        'Add 0.1: the stored 0.1 is already slightly off.',
        'Add 0.1: 0.2.',
        'Add 0.1: the result is rounded again; it prints as 0.30000000000000004.',
        'Add 0.1.',
        'Add 0.1.',
        'Add 0.1.',
        'Add 0.1.',
        'Add 0.1.',
        'Add 0.1.',
        'Add 0.1: the total is 0.9999999999999999, not 1.',
      ],
    },
    {
      id: 'float-gap',
      title: 'Where a float cannot count by one',
      goal: 'Floats have 24 significant bits; above 2²⁴ the gap between neighbours is 2, so adding 1 is lost.',
      run: { config: { format: 'float32' }, actions: [set('16777215'), add('1'), add('1')] },
      narration: [
        'Store 16,777,215 (2²⁴ − 1): exact.',
        'Add 1: 16,777,216 = 2²⁴, still exact.',
        'Add 1 again: 16,777,217 is not a float, and rounding goes back to 16,777,216.',
      ],
    },
    {
      id: 'float-infinity',
      title: 'Beyond the largest float',
      goal: 'Floating point overflow does not wrap like integers: it becomes Infinity.',
      run: {
        config: { format: 'float32' },
        actions: [set('100000000000000000000000000000000000000'), add('300000000000000000000000000000000000000')],
      },
      narration: [
        'Store 10³⁸, below the largest float (about 3.4 × 10³⁸).',
        'Add 3 × 10³⁸: the sum exceeds the largest float and becomes Infinity.',
      ],
    },
  ],
  resolvers: {
    'byte-wrap': (_b, after) => (after.value < 0 ? `minus-${-after.value}` : String(after.value)),
    'minus-one-bits': (_b, after) => (toBits('int8', after.value) === '11111111' ? 'all-ones' : 'other'),
    'point-one-exact': (_b, after) => (numbersModel.observe(after).exactMatch ? 'exact' : 'nearest'),
    'ten-tenths': (_b, after) => (after.value === 1 ? 'one' : 'not-one'),
    'gap-add': (_b, after) => (after.value === 16777216 ? 'unchanged' : 'plus-one'),
    'float-overflow': (_b, after) =>
      after.value === Infinity ? 'infinity' : Number.isFinite(after.value) && after.value < 0 ? 'wraps' : 'max',
  },
}
