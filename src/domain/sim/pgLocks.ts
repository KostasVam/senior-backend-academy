/**
 * Row locks, lock waits and deadlocks between up to three transactions, after PostgreSQL.
 *
 * Modelled (observed on PostgreSQL 17.2; see docs/PART5_PLAN.md):
 * - `FOR SHARE` locks are compatible with each other; `FOR UPDATE` (and UPDATE) conflicts with
 *   any other lock on the row. A conflicting request waits; locks are released when the
 *   transaction commits or rolls back, and waiters are then granted in the order they arrived;
 * - a waiting transaction is not an error, and a wait without a cycle ends when the holder ends;
 * - a deadlock is not detected when the cycle forms. After `deadlock_timeout` (1 s by default) a
 *   waiting transaction checks for a cycle; if it is in one, it fails with "deadlock detected"
 *   and its locks are released. In the experiments, the transaction in the cycle that had waited longest
 *   (whose timeout expired first) was the one aborted. PostgreSQL does not promise which one.
 *
 * Simplified: only row locks in two modes (no FOR NO KEY UPDATE or FOR KEY SHARE, no table
 * locks), first-come waiting without PostgreSQL's queue-jumping rules, and the timeout is an
 * explicit step rather than a clock. Pure.
 */
import type { SimModel } from './core'
import type { SimDefinition } from './registry'

export type LockTx = 'T1' | 'T2' | 'T3'
export type LockMode = 'share' | 'update'

export interface LocksConfig {
  transactions: LockTx[]
  rows: string[]
}

export type LockTxStatus = 'not-started' | 'active' | 'waiting' | 'failed' | 'committed' | 'rolled-back'

export interface LockTxState {
  status: LockTxStatus
  holds: Record<string, LockMode>
  waiting: { row: string; mode: LockMode; since: number } | null
  error: string | null
}

export interface LocksState {
  rows: string[]
  order: LockTx[]
  tx: Partial<Record<LockTx, LockTxState>>
  /** Logical time, advanced by each request, to order waits. */
  clock: number
}

export type LocksAction =
  | { type: 'begin'; tx: LockTx }
  | { type: 'lock'; tx: LockTx; row: string; mode: LockMode }
  | { type: 'commit'; tx: LockTx }
  | { type: 'rollback'; tx: LockTx }
  | { type: 'deadlock-timeout' }

export interface LocksObservation {
  /** Who waits for whom. */
  waitsFor: { from: LockTx; to: LockTx; row: string }[]
  /** Transactions in a waits-for cycle, if there is one. */
  cycle: LockTx[]
  holders: Record<string, { tx: LockTx; mode: LockMode }[]>
}

const DEADLOCK = 'ERROR: deadlock detected'
const conflicts = (a: LockMode, b: LockMode) => a === 'update' || b === 'update'

function txs(s: LocksState): [LockTx, LockTxState][] {
  return s.order.map((n) => [n, s.tx[n]!])
}

/** Transactions whose locks on `row` conflict with `mode` requested by `by`. */
function blockers(s: LocksState, by: LockTx, row: string, mode: LockMode): LockTx[] {
  return txs(s)
    .filter(
      ([n, t]) =>
        n !== by && (t.status === 'active' || t.status === 'waiting') && t.holds[row] && conflicts(t.holds[row]!, mode),
    )
    .map(([n]) => n)
}

function waitsFor(s: LocksState): LocksObservation['waitsFor'] {
  return txs(s).flatMap(([n, t]) =>
    t.status === 'waiting' && t.waiting
      ? blockers(s, n, t.waiting.row, t.waiting.mode).map((to) => ({ from: n, to, row: t.waiting!.row }))
      : [],
  )
}

/** The cycle through `start` in the waits-for graph, if any. */
function cycleThrough(s: LocksState, start: LockTx): LockTx[] {
  const edges = waitsFor(s)
  const path: LockTx[] = []
  const visit = (n: LockTx): boolean => {
    if (path.includes(n)) return n === start
    path.push(n)
    for (const e of edges.filter((x) => x.from === n)) if (visit(e.to)) return true
    path.pop()
    return false
  }
  return visit(start) ? path : []
}

/** Grants waiting requests that no longer conflict, oldest first. */
function grantWaiters(s: LocksState): { state: LocksState; events: string[] } {
  let state = s
  const events: string[] = []
  const waiting = txs(state)
    .filter(([, t]) => t.status === 'waiting')
    .sort(([, a], [, b]) => a.waiting!.since - b.waiting!.since)
  for (const [n] of waiting) {
    const t = state.tx[n]!
    const w = t.waiting!
    if (blockers(state, n, w.row, w.mode).length) continue
    state = {
      ...state,
      tx: { ...state.tx, [n]: { ...t, status: 'active', waiting: null, holds: { ...t.holds, [w.row]: w.mode } } },
    }
    events.push(`${n} stops waiting and gets its ${w.mode === 'share' ? 'share' : 'update'} lock on ${w.row}.`)
  }
  return { state, events }
}

function end(
  s: LocksState,
  n: LockTx,
  status: LockTxStatus,
  error: string | null,
): { state: LocksState; events: string[] } {
  const t = s.tx[n]!
  return grantWaiters({ ...s, tx: { ...s.tx, [n]: { ...t, status, holds: {}, waiting: null, error } } })
}

export const locksModel: SimModel<LocksConfig, LocksState, LocksAction, LocksObservation> = {
  id: 'locks-deadlocks',

  init(config) {
    return {
      rows: config.rows,
      order: config.transactions,
      tx: Object.fromEntries(
        config.transactions.map((n) => [n, { status: 'not-started', holds: {}, waiting: null, error: null }]),
      ),
      clock: 0,
    }
  },

  apply(s, a) {
    if (a.type === 'deadlock-timeout') {
      const waiting = txs(s)
        .filter(([, t]) => t.status === 'waiting')
        .sort(([, x], [, y]) => x.waiting!.since - y.waiting!.since)
      if (!waiting[0]) return { ok: false, reason: 'Nobody is waiting, so no deadlock check runs.' }
      // Every waiter has its own timer. The first whose check finds itself in a cycle aborts; a longer
      // waiter that is not in the cycle (it only waits for a member) finds nothing and keeps waiting.
      const [n] = waiting.find(([m]) => cycleThrough(s, m).length) ?? waiting[0]
      const cycle = cycleThrough(s, n)
      if (!cycle.length)
        return {
          ok: true,
          state: s,
          events: [
            `${n} has waited for deadlock_timeout and checks the waits-for graph: no cycle, so it keeps waiting.`,
          ],
        }
      const out = end(s, n, 'failed', DEADLOCK)
      return {
        ok: true,
        state: out.state,
        events: [
          `${n} is the longest waiter in the cycle, so its deadlock_timeout expires first. It checks and finds the cycle ${[...cycle, cycle[0]].join(' → ')}.`,
          `${n} fails with ${DEADLOCK}; its locks are released.`,
          ...out.events,
        ],
      }
    }
    const t = s.tx[a.tx]
    if (!t) return { ok: false, reason: `${a.tx} is not part of this scenario.` }
    switch (a.type) {
      case 'begin':
        if (t.status !== 'not-started') return { ok: false, reason: `${a.tx} has already begun.` }
        return {
          ok: true,
          state: { ...s, tx: { ...s.tx, [a.tx]: { ...t, status: 'active' } } },
          events: [`${a.tx} begins.`],
        }
      case 'lock': {
        if (t.status !== 'active') return { ok: false, reason: `${a.tx} cannot run a statement now (${t.status}).` }
        if (!s.rows.includes(a.row)) return { ok: false, reason: `There is no row ${a.row}.` }
        const held = t.holds[a.row]
        if (held === 'update' || held === a.mode)
          return { ok: false, reason: `${a.tx} already holds that lock on ${a.row}.` }
        const sql = a.mode === 'share' ? 'FOR SHARE' : 'FOR UPDATE'
        const by = blockers(s, a.tx, a.row, a.mode)
        const clock = s.clock + 1
        if (by.length)
          return {
            ok: true,
            state: {
              ...s,
              clock,
              tx: { ...s.tx, [a.tx]: { ...t, status: 'waiting', waiting: { row: a.row, mode: a.mode, since: clock } } },
            },
            events: [
              `${a.tx} asks for ${a.row} ${sql}, which conflicts with ${by.join(' and ')}: ${a.tx} waits. No error yet.`,
            ],
          }
        return {
          ok: true,
          state: { ...s, clock, tx: { ...s.tx, [a.tx]: { ...t, holds: { ...t.holds, [a.row]: a.mode } } } },
          events: [`${a.tx} locks ${a.row} ${sql}${held ? ' (upgrading its share lock)' : ''}.`],
        }
      }
      case 'commit': {
        if (t.status !== 'active') return { ok: false, reason: `${a.tx} cannot commit now (${t.status}).` }
        const out = end(s, a.tx, 'committed', null)
        return { ok: true, state: out.state, events: [`${a.tx} commits and releases its locks.`, ...out.events] }
      }
      case 'rollback': {
        if (t.status !== 'active' && t.status !== 'failed' && t.status !== 'waiting')
          return { ok: false, reason: `${a.tx} has nothing to roll back.` }
        const out = end(s, a.tx, 'rolled-back', t.error)
        return {
          ok: true,
          state: out.state,
          events: [
            t.status === 'failed'
              ? `${a.tx} rolls back, ending the failed transaction.`
              : `${a.tx} rolls back and releases its locks.`,
            ...out.events,
          ],
        }
      }
    }
  },

  observe(s) {
    const edges = waitsFor(s)
    let cycle: LockTx[] = []
    for (const [n] of txs(s)) {
      cycle = cycleThrough(s, n)
      if (cycle.length) break
    }
    const holders = Object.fromEntries(
      s.rows.map((r) => [
        r,
        txs(s)
          .filter(([, t]) => (t.status === 'active' || t.status === 'waiting') && t.holds[r])
          .map(([tx, t]) => ({ tx, mode: t.holds[r]! })),
      ]),
    )
    return { waitsFor: edges, cycle, holders }
  },

  invariants(s) {
    const out: string[] = []
    for (const r of s.rows) {
      const hs = txs(s).filter(([, t]) => (t.status === 'active' || t.status === 'waiting') && t.holds[r])
      for (let i = 0; i < hs.length; i++)
        for (let j = i + 1; j < hs.length; j++)
          if (conflicts(hs[i]![1].holds[r]!, hs[j]![1].holds[r]!))
            out.push(`${hs[i]![0]} and ${hs[j]![0]} hold conflicting locks on ${r}`)
    }
    for (const [n, t] of txs(s)) {
      if (t.status === 'waiting' && !blockers(s, n, t.waiting!.row, t.waiting!.mode).length)
        out.push(`${n} waits although nothing blocks it`)
      if (t.status !== 'active' && t.status !== 'waiting' && Object.keys(t.holds).length)
        out.push(`${n} has ended but still holds locks`)
    }
    return out
  },

  actions(s) {
    const out: LocksAction[] = []
    for (const [n, t] of txs(s)) {
      if (t.status === 'not-started') out.push({ type: 'begin', tx: n })
      if (t.status === 'active') {
        for (const row of s.rows) {
          if (!t.holds[row]) out.push({ type: 'lock', tx: n, row, mode: 'share' })
          if (t.holds[row] !== 'update') out.push({ type: 'lock', tx: n, row, mode: 'update' })
        }
        out.push({ type: 'commit', tx: n })
      }
      if (t.status === 'active' || t.status === 'waiting' || t.status === 'failed')
        out.push({ type: 'rollback', tx: n })
    }
    if (txs(s).some(([, t]) => t.status === 'waiting')) out.push({ type: 'deadlock-timeout' })
    return out
  },

  describe(a) {
    switch (a.type) {
      case 'begin':
        return `${a.tx}: BEGIN`
      case 'lock':
        return `${a.tx}: lock ${a.row} ${a.mode === 'share' ? 'FOR SHARE' : 'FOR UPDATE'}`
      case 'commit':
        return `${a.tx}: COMMIT`
      case 'rollback':
        return `${a.tx}: ROLLBACK`
      case 'deadlock-timeout':
        return 'deadlock_timeout expires'
    }
  },
}

const lock = (tx: LockTx, row: string, mode: LockMode = 'update'): LocksAction => ({ type: 'lock', tx, row, mode })
const begin = (tx: LockTx): LocksAction => ({ type: 'begin', tx })
const commit = (tx: LockTx): LocksAction => ({ type: 'commit', tx })
const rollback = (tx: LockTx): LocksAction => ({ type: 'rollback', tx })
const timeout: LocksAction = { type: 'deadlock-timeout' }

export const definition: SimDefinition<LocksConfig, LocksState, LocksAction, LocksObservation> = {
  model: locksModel,
  scenarios: [
    {
      id: 'opposite-order',
      title: 'Two transfers lock the same accounts in opposite order',
      goal: 'A deadlock is a cycle of waits. It is not an error when it forms; it is found later, and one transaction is sacrificed.',
      run: {
        config: { transactions: ['T1', 'T2'], rows: ['a', 'b'] },
        actions: [
          begin('T1'),
          begin('T2'),
          lock('T1', 'a'),
          lock('T2', 'b'),
          lock('T1', 'b'),
          lock('T2', 'a'),
          timeout,
          commit('T2'),
          rollback('T1'),
        ],
      },
      narration: [
        'T1 begins a transfer from a to b.',
        'T2 begins a transfer from b to a.',
        'T1 locks a.',
        'T2 locks b.',
        'T1 asks for b and waits for T2.',
        'T2 asks for a and waits for T1. Each now waits for the other, but nothing reports it yet.',
        'After deadlock_timeout the longest waiter, T1, checks, finds the cycle and fails. T2 gets a.',
        'T2 finishes and commits.',
        'T1 rolls back. The application should retry it; locking accounts in a fixed order (say, by id) prevents the cycle.',
      ],
    },
    {
      id: 'same-order',
      title: 'Two transfers lock the accounts in the same order',
      goal: 'With one global lock order, transactions queue instead of deadlocking.',
      run: {
        config: { transactions: ['T1', 'T2'], rows: ['a', 'b'] },
        actions: [
          begin('T1'),
          begin('T2'),
          lock('T1', 'a'),
          lock('T2', 'a'),
          lock('T1', 'b'),
          commit('T1'),
          lock('T2', 'b'),
          commit('T2'),
        ],
      },
      narration: [
        'T1 begins.',
        'T2 begins.',
        'T1 locks a first.',
        'T2 also wants a first, so it waits. It holds nothing T1 needs.',
        'T1 locks b without waiting.',
        'T1 commits; T2 gets a.',
        'T2 locks b.',
        'T2 commits. A wait, but never a cycle.',
      ],
    },
    {
      id: 'three-way',
      title: 'A cycle through three transactions',
      goal: 'Cycles can be longer than two. Breaking one link lets the others finish in turn.',
      run: {
        config: { transactions: ['T1', 'T2', 'T3'], rows: ['a', 'b', 'c'] },
        actions: [
          begin('T1'),
          begin('T2'),
          begin('T3'),
          lock('T1', 'a'),
          lock('T2', 'b'),
          lock('T3', 'c'),
          lock('T1', 'b'),
          lock('T2', 'c'),
          lock('T3', 'a'),
          timeout,
          commit('T3'),
          commit('T2'),
          rollback('T1'),
        ],
      },
      narration: [
        'T1 begins.',
        'T2 begins.',
        'T3 begins.',
        'T1 locks a.',
        'T2 locks b.',
        'T3 locks c.',
        'T1 waits for b, held by T2.',
        'T2 waits for c, held by T3.',
        'T3 waits for a, held by T1: the cycle is closed.',
        'T1, the longest waiter, finds the cycle and fails. T3 gets a. T2 still waits, for T3.',
        'T3 commits; T2 gets c.',
        'T2 commits.',
        'T1 rolls back, to be retried.',
      ],
    },
    {
      id: 'share-upgrade',
      title: 'Two readers both try to upgrade their lock',
      goal: 'Taking a share lock and later updating the same row deadlocks when two transactions do it at once.',
      run: {
        config: { transactions: ['T1', 'T2'], rows: ['a'] },
        actions: [
          begin('T1'),
          begin('T2'),
          lock('T1', 'a', 'share'),
          lock('T2', 'a', 'share'),
          lock('T1', 'a'),
          lock('T2', 'a'),
          timeout,
          commit('T2'),
          rollback('T1'),
        ],
      },
      narration: [
        'T1 begins.',
        'T2 begins.',
        'T1 reads a FOR SHARE.',
        'T2 reads a FOR SHARE too: share locks do not conflict.',
        'T1 now updates a. It needs an exclusive lock, so it waits for T2’s share lock.',
        'T2 updates a as well and waits for T1’s share lock: a cycle on a single row.',
        'T1 waited longest; it finds the cycle and fails. T2 gets its update lock.',
        'T2 commits.',
        'T1 rolls back. Locking FOR UPDATE from the start would have made T2 wait instead.',
      ],
    },
  ],
  resolvers: {
    'cycle-forms': (_b, after) =>
      after.tx.T2!.status === 'waiting' ? 'waits' : after.tx.T2!.status === 'failed' ? 'error-now' : 'granted',
    'who-aborts': (_b, after) => {
      const failed = after.order.filter((n) => after.tx[n]!.status === 'failed')
      return failed.length === 1 ? failed[0]!.toLowerCase() : failed.length > 1 ? 'both' : 'none'
    },
    'same-order-deadlock': (_b, after) => (locksModel.observe(after).cycle.length ? 'yes' : 'no'),
    'after-three-way': (_b, after) => (after.tx.T2!.status === 'waiting' ? 'still-waiting' : 'proceeds'),
    'upgrade-conflict': (_b, after) => (after.tx.T1!.status === 'waiting' ? 'waits' : 'upgrades'),
  },
}
