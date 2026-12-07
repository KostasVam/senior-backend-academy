/**
 * Two transactions on a few integer rows, under PostgreSQL's isolation levels.
 *
 * Modelled (each behaviour was observed on PostgreSQL 17.2; see docs/PART5_PLAN.md):
 * - read committed takes a snapshot per statement; repeatable read and serializable take one at
 *   the first statement of the transaction, not at BEGIN;
 * - an UPDATE takes the row's write lock; a second writer waits for the holder. When the holder
 *   commits, a read committed waiter re-reads the newly committed row and applies its change to
 *   it, while a repeatable read or serializable waiter fails with a serialization error. When
 *   the holder rolls back, the waiter proceeds;
 * - under repeatable read and serializable, updating a row that a concurrent transaction has
 *   already committed a change to fails at once;
 * - serializable adds a check for read/write dependencies: when two concurrent transactions
 *   each read a row the other writes, the one that commits second fails.
 *
 * Simplified: two transactions, single-row statements, no predicate (range) reads, no SELECT
 * FOR UPDATE, no read-only optimisations, and the serializable check covers only the
 * two-transaction cycle. PostgreSQL's SSI tracks more and can also fail earlier or with false
 * positives. Pure.
 */
import type { SimModel } from './core'
import type { SimDefinition } from './registry'

export const LEVELS = ['read-committed', 'repeatable-read', 'serializable'] as const
export type Level = (typeof LEVELS)[number]
export const LEVEL_LABEL: Record<Level, string> = {
  'read-committed': 'Read committed',
  'repeatable-read': 'Repeatable read',
  serializable: 'Serializable',
}

export type TxName = 'T1' | 'T2'
export const TXS: readonly TxName[] = ['T1', 'T2']

export interface IsolationConfig {
  level: Level
  rows: Record<string, number>
}

export type TxStatus = 'not-started' | 'active' | 'waiting' | 'failed' | 'committed' | 'rolled-back'

/** An UPDATE: `add` is `SET v = v + delta` in SQL; `set` writes a value the application computed. */
export type Write = { row: string; op: 'add'; delta: number } | { row: string; op: 'set'; value: number }

export interface Tx {
  status: TxStatus
  /** Commit sequence number visible to the transaction (repeatable read and serializable). */
  snapshot: number | null
  /** Rows this transaction has changed, with the new values, not yet visible to others. */
  writes: Record<string, number>
  /** Rows read, for the serializable check. */
  reads: string[]
  /** What the application last saw for each row it read. */
  seen: Record<string, number>
  waitingFor: { holder: TxName; write: Write } | null
  error: string | null
  /** Sequence number of its commit. */
  committedAt: number | null
  /** Rows it wrote, kept after commit for the serializable check. */
  wrote: string[]
}

export interface IsolationState {
  level: Level
  /** Committed versions of each row, oldest first; `at` is the commit sequence number. */
  versions: Record<string, { value: number; at: number }[]>
  seq: number
  tx: Record<TxName, Tx>
}

export type IsolationAction =
  | { type: 'begin'; tx: TxName }
  | { type: 'read'; tx: TxName; row: string }
  | { type: 'add'; tx: TxName; row: string; delta: number }
  | { type: 'set-from-read'; tx: TxName; row: string; delta: number }
  | { type: 'set'; tx: TxName; row: string; value: number }
  | { type: 'commit'; tx: TxName }
  | { type: 'rollback'; tx: TxName }

export interface IsolationObservation {
  committed: Record<string, number>
  /** What each running transaction would read for each row now. */
  view: Record<TxName, Record<string, number> | null>
  lockHolder: Record<string, TxName | null>
}

const other = (t: TxName): TxName => (t === 'T1' ? 'T2' : 'T1')
const latest = (s: IsolationState, row: string) => s.versions[row]!.at(-1)!
const visible = (s: IsolationState, row: string, snapshot: number) =>
  [...s.versions[row]!].reverse().find((v) => v.at <= snapshot)!

const CONCURRENT_UPDATE = 'ERROR: could not serialize access due to concurrent update'
const RW_DEPENDENCIES = 'ERROR: could not serialize access due to read/write dependencies among transactions'

function newTx(): Tx {
  return {
    status: 'not-started',
    snapshot: null,
    writes: {},
    reads: [],
    seen: {},
    waitingFor: null,
    error: null,
    committedAt: null,
    wrote: [],
  }
}

/** The snapshot a statement uses, taking the transaction snapshot on its first statement. */
function statementSnapshot(s: IsolationState, t: Tx): { snapshot: number; tx: Tx } {
  if (s.level === 'read-committed') return { snapshot: s.seq, tx: t }
  if (t.snapshot !== null) return { snapshot: t.snapshot, tx: t }
  return { snapshot: s.seq, tx: { ...t, snapshot: s.seq } }
}

/**
 * Row locks are held until the transaction ends. A failed statement ends the transaction's work
 * at once: PostgreSQL discards its changes and releases its locks, and only waits for the
 * client's ROLLBACK (observed on PostgreSQL 17.2).
 */
const holdsLocks = (t: Tx) => t.status === 'active' || t.status === 'waiting'

const holderOf = (s: IsolationState, row: string, except: TxName): TxName | null => {
  const o = other(except)
  return holdsLocks(s.tx[o]) && row in s.tx[o].writes ? o : null
}

/** Applies an UPDATE that is not blocked. Returns the new transaction or a failure. */
function performWrite(s: IsolationState, name: TxName, t0: Tx, w: Write): { tx: Tx; events: string[] } {
  const { snapshot, tx: t } = statementSnapshot(s, t0)
  const head = latest(s, w.row)
  if (s.level !== 'read-committed' && head.at > snapshot)
    return {
      tx: { ...t, status: 'failed', error: CONCURRENT_UPDATE, waitingFor: null },
      events: [
        `${name} tries to update ${w.row}, but a concurrent transaction committed a change to it after ${name}'s snapshot: ${CONCURRENT_UPDATE}.`,
      ],
    }
  const base =
    w.row in t.writes ? t.writes[w.row]! : s.level === 'read-committed' ? head.value : visible(s, w.row, snapshot).value
  const value = w.op === 'add' ? base + w.delta : w.value
  return {
    tx: {
      ...t,
      status: 'active',
      writes: { ...t.writes, [w.row]: value },
      wrote: [...new Set([...t.wrote, w.row])],
      waitingFor: null,
    },
    events: [
      w.op === 'add'
        ? `${name} updates ${w.row} to ${base} + ${w.delta} = ${value} and holds the row's lock until it ends.`
        : `${name} writes ${w.row} = ${value} and holds the row's lock until it ends.`,
    ],
  }
}

function write(
  s: IsolationState,
  name: TxName,
  w: Write,
): ReturnType<SimModel<IsolationConfig, IsolationState, IsolationAction>['apply']> {
  const t = s.tx[name]
  if (t.status !== 'active') return { ok: false, reason: `${name} is not running a statement now (${t.status}).` }
  const holder = holderOf(s, w.row, name)
  if (holder) {
    const { tx } = statementSnapshot(s, t)
    return {
      ok: true,
      state: { ...s, tx: { ...s.tx, [name]: { ...tx, status: 'waiting', waitingFor: { holder, write: w } } } },
      events: [
        `${name} tries to update ${w.row}, which ${holder} has changed and not yet committed: ${name} waits for ${holder}'s row lock.`,
      ],
    }
  }
  const out = performWrite(s, name, t, w)
  if (out.tx.status === 'failed') {
    const failed: IsolationState = { ...s, tx: { ...s.tx, [name]: { ...out.tx, writes: {}, wrote: [] } } }
    const woke = wakeWaiter(failed, name, false)
    return { ok: true, state: woke.state, events: [...out.events, ...woke.events] }
  }
  return { ok: true, state: { ...s, tx: { ...s.tx, [name]: out.tx } }, events: out.events }
}

/** After `ended` commits or rolls back, a transaction waiting for it resumes. */
function wakeWaiter(s: IsolationState, ended: TxName, committed: boolean): { state: IsolationState; events: string[] } {
  const name = other(ended)
  const t = s.tx[name]
  if (t.status !== 'waiting' || t.waitingFor?.holder !== ended) return { state: s, events: [] }
  const w = t.waitingFor.write
  if (committed && s.level !== 'read-committed') {
    return {
      state: {
        ...s,
        tx: {
          ...s.tx,
          [name]: { ...t, status: 'failed', error: CONCURRENT_UPDATE, waitingFor: null, writes: {}, wrote: [] },
        },
      },
      events: [
        `${name} stops waiting. The row changed under it, so it fails: ${CONCURRENT_UPDATE}. Its changes are discarded and its locks released.`,
      ],
    }
  }
  const out = performWrite(s, name, { ...t, status: 'active' }, w)
  return {
    state: { ...s, tx: { ...s.tx, [name]: out.tx } },
    events: [
      committed
        ? `${name} stops waiting and re-reads the row as ${ended} committed it.`
        : `${name} stops waiting; ${ended}'s change is gone, so nothing conflicts.`,
      ...out.events,
    ],
  }
}

export const isolationModel: SimModel<IsolationConfig, IsolationState, IsolationAction, IsolationObservation> = {
  id: 'transactions-isolation',

  init(config) {
    return {
      level: config.level,
      versions: Object.fromEntries(Object.entries(config.rows).map(([r, v]) => [r, [{ value: v, at: 0 }]])),
      seq: 0,
      tx: { T1: newTx(), T2: newTx() },
    }
  },

  apply(s, a) {
    const t = s.tx[a.tx]
    if ('row' in a && !(a.row in s.versions)) return { ok: false, reason: `There is no row ${a.row}.` }
    switch (a.type) {
      case 'begin':
        if (t.status !== 'not-started') return { ok: false, reason: `${a.tx} has already begun.` }
        return {
          ok: true,
          state: { ...s, tx: { ...s.tx, [a.tx]: { ...t, status: 'active' } } },
          events: [
            `${a.tx} begins at ${LEVEL_LABEL[s.level].toLowerCase()}.${s.level === 'read-committed' ? '' : ' Its snapshot is taken by its first statement, not now.'}`,
          ],
        }
      case 'read': {
        if (t.status !== 'active') return { ok: false, reason: `${a.tx} is not running a statement now (${t.status}).` }
        const { snapshot, tx } = statementSnapshot(s, t)
        const own = a.row in tx.writes
        const value = own ? tx.writes[a.row]! : visible(s, a.row, snapshot).value
        return {
          ok: true,
          state: {
            ...s,
            tx: {
              ...s.tx,
              [a.tx]: { ...tx, reads: [...new Set([...tx.reads, a.row])], seen: { ...tx.seen, [a.row]: value } },
            },
          },
          events: [
            `${a.tx} reads ${a.row} = ${value}${own ? ' (its own uncommitted change)' : s.level === 'read-committed' ? ' (latest committed value)' : ' (from its snapshot)'}.`,
          ],
        }
      }
      case 'add':
        return write(s, a.tx, { row: a.row, op: 'add', delta: a.delta })
      case 'set-from-read': {
        if (!(a.row in t.seen))
          return {
            ok: false,
            reason: `${a.tx} has not read ${a.row} yet, so the application has no value to start from.`,
          }
        return write(s, a.tx, { row: a.row, op: 'set', value: t.seen[a.row]! + a.delta })
      }
      case 'set':
        return write(s, a.tx, { row: a.row, op: 'set', value: a.value })
      case 'commit': {
        if (t.status === 'failed') return { ok: false, reason: `${a.tx} has failed; it can only roll back.` }
        if (t.status !== 'active') return { ok: false, reason: `${a.tx} cannot commit now (${t.status}).` }
        if (s.level === 'serializable') {
          const o = other(a.tx)
          const u = s.tx[o]
          const snap = t.snapshot ?? s.seq
          const concurrent = u.committedAt !== null && u.committedAt > snap
          const tReadsUWrite = t.reads.some((r) => u.wrote.includes(r))
          const uReadsTWrite = u.reads.some((r) => t.wrote.includes(r))
          if (concurrent && tReadsUWrite && uReadsTWrite) {
            return {
              ok: true,
              state: {
                ...s,
                tx: { ...s.tx, [a.tx]: { ...t, status: 'failed', error: RW_DEPENDENCIES, writes: {}, wrote: [] } },
              },
              events: [
                `${a.tx} tries to commit. It and ${o} each read a row the other changed, so no serial order explains both: ${RW_DEPENDENCIES}.`,
              ],
            }
          }
        }
        const seq = s.seq + 1
        const versions = { ...s.versions }
        for (const [row, value] of Object.entries(t.writes)) versions[row] = [...versions[row]!, { value, at: seq }]
        const committed: IsolationState = {
          ...s,
          seq,
          versions,
          tx: { ...s.tx, [a.tx]: { ...t, status: 'committed', writes: {}, committedAt: seq } },
        }
        const changed = Object.entries(t.writes)
        const woke = wakeWaiter(committed, a.tx, true)
        return {
          ok: true,
          state: woke.state,
          events: [
            `${a.tx} commits${changed.length ? `: ${changed.map(([r, v]) => `${r} = ${v}`).join(', ')} becomes visible` : ''}.`,
            ...woke.events,
          ],
        }
      }
      case 'rollback': {
        if (t.status !== 'active' && t.status !== 'failed' && t.status !== 'waiting')
          return { ok: false, reason: `${a.tx} has nothing to roll back.` }
        const rolled: IsolationState = {
          ...s,
          tx: { ...s.tx, [a.tx]: { ...t, status: 'rolled-back', writes: {}, waitingFor: null, wrote: [] } },
        }
        const woke = wakeWaiter(rolled, a.tx, false)
        return {
          ok: true,
          state: woke.state,
          events: [
            t.status === 'failed'
              ? `${a.tx} rolls back, ending the failed transaction.`
              : `${a.tx} rolls back; its changes are discarded and its locks released.`,
            ...woke.events,
          ],
        }
      }
    }
  },

  observe(s) {
    const committed = Object.fromEntries(Object.keys(s.versions).map((r) => [r, latest(s, r).value]))
    const view = Object.fromEntries(
      TXS.map((n) => {
        const t = s.tx[n]
        if (t.status !== 'active' && t.status !== 'waiting') return [n, null]
        const snap = s.level === 'read-committed' || t.snapshot === null ? s.seq : t.snapshot
        return [
          n,
          Object.fromEntries(
            Object.keys(s.versions).map((r) => [r, r in t.writes ? t.writes[r]! : visible(s, r, snap).value]),
          ),
        ]
      }),
    ) as Record<TxName, Record<string, number> | null>
    const lockHolder = Object.fromEntries(
      Object.keys(s.versions).map((r) => [r, TXS.find((n) => holdsLocks(s.tx[n]) && r in s.tx[n].writes) ?? null]),
    )
    return { committed, view, lockHolder }
  },

  invariants(s) {
    const out: string[] = []
    for (const r of Object.keys(s.versions)) {
      const holders = TXS.filter((n) => holdsLocks(s.tx[n]) && r in s.tx[n].writes)
      if (holders.length > 1) out.push(`two transactions hold the write lock on ${r}`)
      const ats = s.versions[r]!.map((v) => v.at)
      if (ats.some((a, i) => i > 0 && a <= ats[i - 1]!)) out.push(`versions of ${r} are out of order`)
    }
    for (const n of TXS) {
      const t = s.tx[n]
      if (t.status === 'waiting') {
        const h = s.tx[t.waitingFor!.holder]
        if (!holdsLocks(h)) out.push(`${n} waits for a transaction that has ended`)
      }
      if ((t.status === 'committed' || t.status === 'rolled-back') && Object.keys(t.writes).length)
        out.push(`${n} ended with pending writes`)
    }
    return out
  },

  actions(s) {
    const out: IsolationAction[] = []
    const rows = Object.keys(s.versions)
    for (const n of TXS) {
      const t = s.tx[n]
      if (t.status === 'not-started') out.push({ type: 'begin', tx: n })
      if (t.status === 'active') {
        for (const row of rows) {
          out.push({ type: 'read', tx: n, row }, { type: 'add', tx: n, row, delta: 10 })
          if (row in t.seen) out.push({ type: 'set-from-read', tx: n, row, delta: -10 })
        }
        out.push({ type: 'commit', tx: n })
      }
      if (t.status === 'active' || t.status === 'failed' || t.status === 'waiting')
        out.push({ type: 'rollback', tx: n })
    }
    return out
  },

  describe(a) {
    switch (a.type) {
      case 'begin':
        return `${a.tx}: BEGIN`
      case 'read':
        return `${a.tx}: SELECT ${a.row}`
      case 'add':
        return `${a.tx}: UPDATE ${a.row} = ${a.row} ${a.delta < 0 ? '-' : '+'} ${Math.abs(a.delta)}`
      case 'set-from-read':
        return `${a.tx}: write back what it read ${a.delta < 0 ? '-' : '+'} ${Math.abs(a.delta)}`
      case 'set':
        return `${a.tx}: UPDATE ${a.row} = ${a.value}`
      case 'commit':
        return `${a.tx}: COMMIT`
      case 'rollback':
        return `${a.tx}: ROLLBACK`
    }
  },
}

const begin = (tx: TxName): IsolationAction => ({ type: 'begin', tx })
const read = (tx: TxName, row: string): IsolationAction => ({ type: 'read', tx, row })
const commit = (tx: TxName): IsolationAction => ({ type: 'commit', tx })

const lostUpdate = (level: Level) => ({
  config: { level, rows: { x: 100 } },
  actions: [
    begin('T1'),
    begin('T2'),
    read('T1', 'x'),
    read('T2', 'x'),
    { type: 'set-from-read', tx: 'T1', row: 'x', delta: 10 },
    commit('T1'),
    { type: 'set-from-read', tx: 'T2', row: 'x', delta: -10 },
    { type: 'rollback', tx: 'T2' },
  ] as IsolationAction[],
})
const increments = (level: Level) => ({
  config: { level, rows: { x: 100 } },
  actions: [
    begin('T1'),
    begin('T2'),
    { type: 'add', tx: 'T1', row: 'x', delta: 10 },
    { type: 'add', tx: 'T2', row: 'x', delta: 5 },
    commit('T1'),
    { type: 'rollback', tx: 'T2' },
  ] as IsolationAction[],
})
const rereads = (level: Level) => ({
  config: { level, rows: { x: 100 } },
  actions: [
    begin('T1'),
    read('T1', 'x'),
    begin('T2'),
    { type: 'add', tx: 'T2', row: 'x', delta: 50 },
    commit('T2'),
    read('T1', 'x'),
    commit('T1'),
  ] as IsolationAction[],
})
const onCall = (level: Level) => ({
  config: { level, rows: { alice: 1, bob: 1 } },
  actions: [
    begin('T1'),
    begin('T2'),
    read('T1', 'alice'),
    read('T1', 'bob'),
    read('T2', 'alice'),
    read('T2', 'bob'),
    { type: 'set', tx: 'T1', row: 'alice', value: 0 },
    { type: 'set', tx: 'T2', row: 'bob', value: 0 },
    commit('T1'),
    commit('T2'),
  ] as IsolationAction[],
})

/** The last action of these scenarios ends T2, whichever way the step before went. */
function endT2(run: { config: IsolationConfig; actions: IsolationAction[] }, failing: boolean) {
  const actions = [...run.actions]
  actions[actions.length - 1] = failing ? { type: 'rollback', tx: 'T2' } : commit('T2')
  return { ...run, actions }
}

export const definition: SimDefinition<IsolationConfig, IsolationState, IsolationAction, IsolationObservation> = {
  model: isolationModel,
  scenarios: [
    {
      id: 'lost-update-rc',
      title: 'Read, compute, write back: read committed',
      goal: 'Read committed lets two read-modify-write cycles overwrite each other: one update is silently lost.',
      run: endT2(lostUpdate('read-committed'), false),
      narration: [
        'T1 begins.',
        'T2 begins.',
        'T1 reads x = 100.',
        'T2 reads x = 100 too.',
        'The application in T1 computes 100 + 10 and writes 110.',
        'T1 commits: x is 110.',
        'The application in T2 computes 100 − 10 from what it read earlier and writes 90. Nothing stops it.',
        'T2 commits: x is 90. T1’s +10 is lost, and no error was raised.',
      ],
    },
    {
      id: 'lost-update-rr',
      title: 'Read, compute, write back: repeatable read',
      goal: 'Repeatable read refuses to overwrite a change committed after the snapshot, so the lost update becomes an error to retry.',
      run: endT2(lostUpdate('repeatable-read'), true),
      narration: [
        'T1 begins.',
        'T2 begins.',
        'T1 reads x = 100; its snapshot is taken now.',
        'T2 reads x = 100; its snapshot is taken now.',
        'T1 writes 110.',
        'T1 commits: x is 110.',
        'T2 tries to write 90, but x changed after T2’s snapshot: serialization failure.',
        'T2 rolls back. The application should retry the whole transaction, which will read 110.',
      ],
    },
    {
      id: 'increment-rc',
      title: 'Two atomic increments that collide: read committed',
      goal: 'An UPDATE that waits for a row lock re-reads the committed row in read committed, so both increments count.',
      run: endT2(increments('read-committed'), false),
      narration: [
        'T1 begins.',
        'T2 begins.',
        'T1 runs UPDATE x = x + 10 and holds the row lock.',
        'T2 runs UPDATE x = x + 5 and has to wait for T1.',
        'T1 commits; T2 wakes up, re-reads x as 110 and adds 5.',
        'T2 commits: x is 115. Doing the arithmetic in SQL avoids the lost update.',
      ],
    },
    {
      id: 'increment-rr',
      title: 'Two atomic increments that collide: repeatable read',
      goal: 'At repeatable read the waiting UPDATE cannot use a row newer than its snapshot, so it fails instead.',
      run: endT2(increments('repeatable-read'), true),
      narration: [
        'T1 begins.',
        'T2 begins.',
        'T1 runs UPDATE x = x + 10; its snapshot is taken and it holds the row lock.',
        'T2 runs UPDATE x = x + 5 and waits for T1.',
        'T1 commits; T2 stops waiting and fails, because the row changed after its snapshot.',
        'T2 rolls back; a retry would add 5 to 110.',
      ],
    },
    {
      id: 'reread-rc',
      title: 'Reading the same row twice: read committed',
      goal: 'Each statement in read committed sees what was committed before it started, so two reads in one transaction can differ.',
      run: rereads('read-committed'),
      narration: [
        'T1 begins.',
        'T1 reads x = 100.',
        'T2 begins.',
        'T2 adds 50.',
        'T2 commits: x is 150.',
        'T1 reads x again and sees 150: a non-repeatable read.',
        'T1 commits.',
      ],
    },
    {
      id: 'reread-rr',
      title: 'Reading the same row twice: repeatable read',
      goal: 'A repeatable read transaction keeps reading its snapshot, whatever others commit meanwhile.',
      run: rereads('repeatable-read'),
      narration: [
        'T1 begins.',
        'T1 reads x = 100; its snapshot is taken now.',
        'T2 begins.',
        'T2 adds 50.',
        'T2 commits: x is 150.',
        'T1 reads x again and still sees 100, from its snapshot.',
        'T1 commits.',
      ],
    },
    {
      id: 'write-skew-rr',
      title: 'Two doctors go off call: repeatable read',
      goal: 'Repeatable read does not stop write skew: each transaction checks a rule on rows the other changes.',
      run: onCall('repeatable-read'),
      narration: [
        'T1 (Alice) begins.',
        'T2 (Bob) begins.',
        'T1 reads alice = 1 (on call).',
        'T1 reads bob = 1: someone else is on call, so Alice may leave.',
        'T2 reads alice = 1.',
        'T2 reads bob = 1: Bob reasons the same way.',
        'T1 sets alice = 0.',
        'T2 sets bob = 0. Different rows, so there is no lock conflict.',
        'T1 commits.',
        'T2 commits too. Nobody is on call: the rule both checked is broken.',
      ],
    },
    {
      id: 'write-skew-serializable',
      title: 'Two doctors go off call: serializable',
      goal: 'Serializable detects that each transaction read what the other wrote, and fails the second to commit.',
      run: endT2({ ...onCall('serializable'), actions: [...onCall('serializable').actions, commit('T2')] }, true),
      narration: [
        'T1 (Alice) begins.',
        'T2 (Bob) begins.',
        'T1 reads alice = 1.',
        'T1 reads bob = 1.',
        'T2 reads alice = 1.',
        'T2 reads bob = 1.',
        'T1 sets alice = 0.',
        'T2 sets bob = 0.',
        'T1 commits.',
        'T2 tries to commit: T1 read bob, which T2 changed, and T2 read alice, which T1 changed. T2 fails.',
        'T2 rolls back. Retried, it reads alice = 0 and Bob stays on call.',
      ],
    },
  ],
  resolvers: {
    'lost-update-rc': (_b, after) =>
      after.tx.T2.status === 'failed' ? 'error' : after.tx.T2.writes['x'] === 90 ? 'overwrite' : 'other',
    'lost-update-rr': (_b, after) =>
      after.tx.T2.status === 'failed' ? 'error' : after.tx.T2.writes['x'] === 90 ? 'overwrite' : 'other',
    'increment-rc': (_b, after) =>
      after.tx.T2.status === 'failed'
        ? 'fail'
        : after.tx.T2.writes['x'] === 115
          ? 'reread'
          : after.tx.T2.writes['x'] === 105
            ? 'overwrite'
            : 'other',
    'increment-rr': (_b, after) =>
      after.tx.T2.status === 'failed'
        ? 'fail'
        : after.tx.T2.writes['x'] === 115
          ? 'reread'
          : after.tx.T2.writes['x'] === 105
            ? 'overwrite'
            : 'other',
    'reread-rc': (_b, after) => (after.tx.T1.seen['x'] === 150 ? 'new' : 'old'),
    'reread-rr': (_b, after) => (after.tx.T1.seen['x'] === 150 ? 'new' : 'old'),
    'skew-rr': (_b, after) => (after.tx.T2.status === 'committed' ? 'commits' : 'fails'),
    'skew-serializable': (_b, after) => (after.tx.T2.status === 'committed' ? 'commits' : 'fails'),
  },
}
