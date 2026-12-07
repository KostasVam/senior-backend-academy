/**
 * The number register against Java (OpenJDK 17, BigDecimal for exact values); see
 * docs/PART5_PLAN.md, P5B.5. The expected strings below are copied from that program's output.
 */
import { describe, expect, it } from 'vitest'
import { replay } from '@/domain/sim/core'
import {
  exactDecimal,
  normaliseDecimal,
  numbersModel as m,
  type NumbersAction,
  type NumberFormat,
} from '@/domain/sim/numbers'

const run = (format: NumberFormat, actions: NumbersAction[]) => {
  const out = replay(m, { config: { format }, actions })
  expect(out.error).toBeUndefined()
  expect(out.broken).toBeUndefined()
  return out.frames.at(-1)!.state
}
const set = (literal: string): NumbersAction => ({ type: 'set', literal })
const add = (literal: string): NumbersAction => ({ type: 'add', literal })

describe('number register matches Java', () => {
  it('wraps a byte and encodes −1 as all ones', () => {
    expect(run('int8', [set('120'), add('7')]).value).toBe(127)
    expect(run('int8', [set('120'), add('7'), add('1')]).value).toBe(-128)
    const minusOne = run('int8', [set('-1')])
    expect(m.observe(minusOne).bits).toBe('11111111')
    expect(run('int8', [set('-1'), { type: 'flip', bit: 0 }]).value).toBe(127)
  })

  it('stores 0.1 as the same float and double as Java', () => {
    const f = run('float32', [set('0.1')])
    expect(m.observe(f).exact).toBe('0.100000001490116119384765625')
    expect(m.observe(f).bits).toBe('111101110011001100110011001101'.padStart(32, '0'))
    expect(m.observe(f).exactMatch).toBe(false)
    expect(m.observe(run('float64', [set('0.1')])).exact).toBe(
      '0.1000000000000000055511151231257827021181583404541015625',
    )
    expect(m.observe(run('float32', [set('0.5')])).exactMatch).toBe(true)
  })

  it('adds like Java doubles and floats', () => {
    const ten = run('float64', [set('0'), ...Array.from({ length: 10 }, () => add('0.1'))])
    expect(m.observe(ten).exact).toBe('0.99999999999999988897769753748434595763683319091796875')
    expect(ten.intended).toBe('1')
    expect(m.observe(run('float64', [set('0.1'), add('0.2')])).exact).toBe(
      '0.3000000000000000444089209850062616169452667236328125',
    )
    expect(m.observe(run('float32', [set('16777216'), add('1')])).exact).toBe('16777216')
    const inf = run('float32', [
      set('100000000000000000000000000000000000000'),
      add('300000000000000000000000000000000000000'),
    ])
    expect(inf.value).toBe(Infinity)
    expect(exactDecimal(Math.fround(3.4028234663852886e38))).toBe('340282346638528859811704183484516925440')
  })

  it('classifies floats and keeps invariants on random sandbox walks', () => {
    expect(m.observe(run('float32', [set('0')])).kind).toBe('zero')
    expect(normaliseDecimal('-000.500')).toBe('-0.5')
    for (const format of ['int8', 'float32', 'float64'] as const) {
      let s = m.init({ format })
      for (let i = 0; i < 200; i++) {
        const options = m.actions(s)
        const r = m.apply(s, options[(i * 7 + 3) % options.length]!)
        expect(r.ok).toBe(true)
        if (r.ok) s = r.state
        expect(m.invariants(s)).toEqual([])
      }
    }
  })
})
