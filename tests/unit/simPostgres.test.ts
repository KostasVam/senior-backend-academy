/**
 * The PostgreSQL models against the experiments recorded in docs/PART5_PLAN.md (PostgreSQL 17.2,
 * two or three concurrent psql sessions). Each test replays the same interleaving in the model
 * and expects what the server did.
 */
import { describe, expect, it } from 'vitest'
import { replay } from '@/domain/sim/core'
import { isolationModel as iso, type IsolationAction, type Level } from '@/domain/sim/pgIsolation'
import { locksModel as locks, type LocksAction } from '@/domain/sim/pgLocks'

const last = (level: Level, rows: Record<string, number>, actions: IsolationAction[]) => {
  const out = replay(iso, { config: { level, rows }, actions })
  expect(out.error).toBeUndefined()
  expect(out.broken).toBeUndefined()
  return out.frames.at(-1)!.state
}

describe('isolation model reproduces the PostgreSQL experiments', () => {
  const lostUpdate: IsolationAction[] = [
    { type: 'begin', tx: 'T1' },
    { type: 'read', tx: 'T1', row: 'x' },
    { type: 'begin', tx: 'T2' },
    { type: 'read', tx: 'T2', row: 'x' },
    { type: 'set-from-read', tx: 'T1', row: 'x', delta: 10 },
    { type: 'commit', tx: 'T1' },
    { type: 'set-from-read', tx: 'T2', row: 'x', delta: -10 },
  ]
  it('E1: read committed loses the first update; repeatable read fails the second writer', () => {
    const rc = last('read-committed', { x: 100 }, [...lostUpdate, { type: 'commit', tx: 'T2' }])
    expect(iso.observe(rc).committed['x']).toBe(90)
    const rr = last('repeatable-read', { x: 100 }, lostUpdate)
    expect(rr.tx.T2.error).toBe('ERROR: could not serialize access due to concurrent update')
    expect(iso.observe(rr).committed['x']).toBe(110)
  })

  it('E2: a second read sees a newer commit only under read committed', () => {
    const actions: IsolationAction[] = [
      { type: 'begin', tx: 'T1' },
      { type: 'read', tx: 'T1', row: 'x' },
      { type: 'begin', tx: 'T2' },
      { type: 'add', tx: 'T2', row: 'x', delta: 50 },
      { type: 'commit', tx: 'T2' },
      { type: 'read', tx: 'T1', row: 'x' },
    ]
    expect(last('read-committed', { x: 100 }, actions).tx.T1.seen['x']).toBe(150)
    expect(last('repeatable-read', { x: 100 }, actions).tx.T1.seen['x']).toBe(100)
  })

  const blockedIncrement = (end: 'commit' | 'rollback'): IsolationAction[] => [
    { type: 'begin', tx: 'T1' },
    { type: 'begin', tx: 'T2' },
    { type: 'add', tx: 'T1', row: 'x', delta: 10 },
    { type: 'add', tx: 'T2', row: 'x', delta: 5 },
    { type: end, tx: 'T1' },
  ]
  it('E4, E5, E5b: a waiting increment re-reads (read committed), fails (repeatable read) or proceeds after a rollback', () => {
    const rc = last('read-committed', { x: 100 }, [...blockedIncrement('commit'), { type: 'commit', tx: 'T2' }])
    expect(iso.observe(rc).committed['x']).toBe(115)
    expect(last('repeatable-read', { x: 100 }, blockedIncrement('commit')).tx.T2.status).toBe('failed')
    const rb = last('repeatable-read', { x: 100 }, [...blockedIncrement('rollback'), { type: 'commit', tx: 'T2' }])
    expect(iso.observe(rb).committed['x']).toBe(105)
  })

  it('E3: write skew commits under repeatable read; serializable fails the second committer', () => {
    const skew: IsolationAction[] = [
      { type: 'begin', tx: 'T1' },
      { type: 'begin', tx: 'T2' },
      { type: 'read', tx: 'T1', row: 'a' },
      { type: 'read', tx: 'T1', row: 'b' },
      { type: 'read', tx: 'T2', row: 'a' },
      { type: 'read', tx: 'T2', row: 'b' },
      { type: 'set', tx: 'T1', row: 'a', value: 0 },
      { type: 'set', tx: 'T2', row: 'b', value: 0 },
      { type: 'commit', tx: 'T1' },
      { type: 'commit', tx: 'T2' },
    ]
    expect(iso.observe(last('repeatable-read', { a: 1, b: 1 }, skew)).committed).toEqual({ a: 0, b: 0 })
    const ser = last('serializable', { a: 1, b: 1 }, skew)
    expect(ser.tx.T1.status).toBe('committed')
    expect(ser.tx.T2.error).toBe('ERROR: could not serialize access due to read/write dependencies among transactions')
    expect(iso.observe(ser).committed).toEqual({ a: 0, b: 1 })
  })

  it('E8: repeatable read takes its snapshot at the first statement, not at BEGIN', () => {
    const s = last('repeatable-read', { x: 100 }, [
      { type: 'begin', tx: 'T1' },
      { type: 'begin', tx: 'T2' },
      { type: 'set', tx: 'T2', row: 'x', value: 777 },
      { type: 'commit', tx: 'T2' },
      { type: 'read', tx: 'T1', row: 'x' },
    ])
    expect(s.tx.T1.seen['x']).toBe(777)
  })

  it('F1: a failed transaction releases its row locks at once', () => {
    // T2 fails on x (changed after its snapshot) while holding y; T1 can then update y without waiting.
    const s = last('repeatable-read', { x: 100, y: 1 }, [
      { type: 'begin', tx: 'T1' },
      { type: 'begin', tx: 'T2' },
      { type: 'add', tx: 'T2', row: 'y', delta: 1 },
      { type: 'add', tx: 'T1', row: 'x', delta: 1 },
      { type: 'commit', tx: 'T1' },
      { type: 'add', tx: 'T2', row: 'x', delta: 1 },
    ])
    expect(s.tx.T2.status).toBe('failed')
    expect(iso.observe(s).lockHolder['y']).toBeNull()
  })
})

describe('locks model reproduces the PostgreSQL experiments', () => {
  const run = (txs: ('T1' | 'T2' | 'T3')[], rows: string[], actions: LocksAction[]) => {
    const out = replay(locks, { config: { transactions: txs, rows }, actions })
    expect(out.error).toBeUndefined()
    expect(out.broken).toBeUndefined()
    return out.frames.at(-1)!.state
  }
  const status = (s: ReturnType<typeof run>) => Object.fromEntries(s.order.map((n) => [n, s.tx[n]!.status]))

  it('D1 and D1b: the transaction that started waiting first is the one aborted', () => {
    const base: LocksAction[] = [
      { type: 'begin', tx: 'T1' },
      { type: 'begin', tx: 'T2' },
      { type: 'lock', tx: 'T1', row: 'a', mode: 'update' },
      { type: 'lock', tx: 'T2', row: 'b', mode: 'update' },
    ]
    const t1First = run(
      ['T1', 'T2'],
      ['a', 'b'],
      [
        ...base,
        { type: 'lock', tx: 'T1', row: 'b', mode: 'update' },
        { type: 'lock', tx: 'T2', row: 'a', mode: 'update' },
        { type: 'deadlock-timeout' },
      ],
    )
    expect(status(t1First)).toEqual({ T1: 'failed', T2: 'active' })
    expect(t1First.tx.T1!.error).toBe('ERROR: deadlock detected')
    const t2First = run(
      ['T1', 'T2'],
      ['a', 'b'],
      [
        ...base,
        { type: 'lock', tx: 'T2', row: 'a', mode: 'update' },
        { type: 'lock', tx: 'T1', row: 'b', mode: 'update' },
        { type: 'deadlock-timeout' },
      ],
    )
    expect(status(t2First)).toEqual({ T1: 'active', T2: 'failed' })
  })

  it('D2: in a three-way cycle the first waiter fails and the third gets its row', () => {
    const s = run(
      ['T1', 'T2', 'T3'],
      ['a', 'b', 'c'],
      [
        { type: 'begin', tx: 'T1' },
        { type: 'begin', tx: 'T2' },
        { type: 'begin', tx: 'T3' },
        { type: 'lock', tx: 'T1', row: 'a', mode: 'update' },
        { type: 'lock', tx: 'T2', row: 'b', mode: 'update' },
        { type: 'lock', tx: 'T3', row: 'c', mode: 'update' },
        { type: 'lock', tx: 'T1', row: 'b', mode: 'update' },
        { type: 'lock', tx: 'T2', row: 'c', mode: 'update' },
        { type: 'lock', tx: 'T3', row: 'a', mode: 'update' },
        { type: 'deadlock-timeout' },
      ],
    )
    expect(status(s)).toEqual({ T1: 'failed', T2: 'waiting', T3: 'active' })
  })

  it('a long waiter outside the cycle does not stop the check: the first waiter in the cycle is aborted', () => {
    const s = run(
      ['T1', 'T2', 'T3'],
      ['b', 'c'],
      [
        { type: 'begin', tx: 'T1' },
        { type: 'begin', tx: 'T2' },
        { type: 'begin', tx: 'T3' },
        { type: 'lock', tx: 'T2', row: 'b', mode: 'update' },
        { type: 'lock', tx: 'T3', row: 'c', mode: 'update' },
        { type: 'lock', tx: 'T1', row: 'b', mode: 'update' },
        { type: 'lock', tx: 'T2', row: 'c', mode: 'update' },
        { type: 'lock', tx: 'T3', row: 'b', mode: 'update' },
        { type: 'deadlock-timeout' },
      ],
    )
    expect(status(s).T2).toBe('failed')
    expect(status(s).T1).toBe('active')
  })

  it('D3: two share locks that both upgrade deadlock; D4: a plain wait ends when the holder commits', () => {
    const d3 = run(
      ['T1', 'T2'],
      ['a'],
      [
        { type: 'begin', tx: 'T1' },
        { type: 'begin', tx: 'T2' },
        { type: 'lock', tx: 'T1', row: 'a', mode: 'share' },
        { type: 'lock', tx: 'T2', row: 'a', mode: 'share' },
        { type: 'lock', tx: 'T1', row: 'a', mode: 'update' },
        { type: 'lock', tx: 'T2', row: 'a', mode: 'update' },
      ],
    )
    expect(locks.observe(d3).cycle.sort()).toEqual(['T1', 'T2'])
    const d4 = run(
      ['T1', 'T2'],
      ['a'],
      [
        { type: 'begin', tx: 'T1' },
        { type: 'begin', tx: 'T2' },
        { type: 'lock', tx: 'T1', row: 'a', mode: 'update' },
        { type: 'lock', tx: 'T2', row: 'a', mode: 'update' },
        { type: 'deadlock-timeout' },
        { type: 'commit', tx: 'T1' },
      ],
    )
    expect(status(d4)).toEqual({ T1: 'committed', T2: 'active' })
    expect(d4.tx.T2!.holds['a']).toBe('update')
  })

  it('keeps every invariant on random walks through the sandbox actions', () => {
    for (const level of ['read-committed', 'repeatable-read', 'serializable'] as const) {
      let s = iso.init({ level, rows: { x: 1, y: 1 } })
      for (let i = 0; i < 150; i++) {
        const options = iso.actions(s)
        if (!options.length) break
        const step = iso.apply(s, options[(i * 7 + 3) % options.length]!)
        expect(step.ok).toBe(true)
        if (step.ok) s = step.state
        expect(iso.invariants(s)).toEqual([])
      }
    }
    let l = locks.init({ transactions: ['T1', 'T2', 'T3'], rows: ['a', 'b'] })
    for (let i = 0; i < 200; i++) {
      const options = locks.actions(l)
      if (!options.length) break
      const step = locks.apply(l, options[(i * 5 + 1) % options.length]!)
      expect(step.ok).toBe(true)
      if (step.ok) l = step.state
      expect(locks.invariants(l)).toEqual([])
    }
  })
})
