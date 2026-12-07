import { describe, expect, it } from 'vitest'
import { replay, seededRandom } from '@/domain/sim/core'
import { definition, memoryModel as m, PAGE } from '@/domain/sim/processMemory'

describe('process memory model', () => {
  it('overflows on the call that exceeds the stack and frees only unreachable objects', () => {
    const byId = (id: string) => definition.scenarios.find((x) => x.id === id)!.run
    const overflow = replay(m, byId('stack-overflow')).frames
    expect(overflow.at(-2)!.state.frames).toHaveLength(16)
    expect(overflow.at(-1)!.state.errors).toEqual(['StackOverflowError'])
    expect(overflow.at(-1)!.state.frames).toHaveLength(1)
    const vr = replay(m, byId('virtual-vs-resident')).frames.at(-1)!.state
    expect(vr.objects.map((o) => o.id)).toEqual(['Buffer#3'])
    expect(m.observe(vr).residentBytes).toBe(4 * PAGE)
    expect(vr.faults).toBe(4)
  })

  it('keeps every invariant on seeded random walks', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const rand = seededRandom(seed)
      let s = m.init({ objectLabel: 'X' })
      for (let i = 0; i < 150; i++) {
        const options = m.actions(s)
        const r = m.apply(s, options[Math.floor(rand() * options.length)]!)
        expect(r.ok).toBe(true)
        if (r.ok) s = r.state
        expect(m.invariants(s)).toEqual([])
        expect(m.observe(s).residentBytes).toBeLessThanOrEqual(m.observe(s).virtualBytes)
      }
    }
  })
})
