/**
 * Kafka consumer groups: partition assignment, positions, committed offsets, lag and
 * rebalancing, for one topic.
 *
 * Modelled:
 * - each partition is consumed by at most one member of the group; members beyond the number
 *   of partitions get nothing;
 * - a member reads from its position and commits explicitly; lag is the log end offset minus
 *   the committed offset;
 * - a rebalance (on join, graceful leave, or a crashed member's session timeout) is eager:
 *   every partition is revoked and reassigned with the range strategy, and every new owner
 *   starts from the committed offset, so records processed but not committed are read again;
 * - a crashed member keeps its partitions until its session times out, and they stall.
 *
 * Simplified: no cooperative rebalancing, no static membership, no auto-commit, no commit in a
 * rebalance listener, members sorted by name, processing happens at poll time. Pure.
 */
import type { SimModel } from './core'
import type { SimDefinition } from './registry'

export const CONSUMER_NAMES = ['c1', 'c2', 'c3', 'c4', 'c5'] as const
export type ConsumerName = (typeof CONSUMER_NAMES)[number]

export interface GroupConfig {
  partitions: number
  /** Records each poll processes per partition. */
  maxPollRecords: number
  /** Members already in the group when the scenario starts. */
  initialMembers: ConsumerName[]
  /** Records already in each partition. */
  initialRecords: number
}

export interface Member {
  name: ConsumerName
  alive: boolean
}

export interface GroupState {
  /** Log end offset of each partition. */
  leo: number[]
  /** Committed offset of each partition (the next record the group will read after a rebalance). */
  committed: number[]
  /** Position of the current owner in each partition; null when nobody owns it. */
  position: (number | null)[]
  members: Member[]
  /** Owner of each partition; null when the group is empty. */
  owner: (ConsumerName | null)[]
  /** How many times each offset of each partition has been processed. */
  processed: number[][]
  generation: number
  maxPollRecords: number
}

export type GroupAction =
  | { type: 'produce'; partition: number; count: number }
  | { type: 'produce-all'; count: number }
  | { type: 'join'; member: ConsumerName }
  | { type: 'leave'; member: ConsumerName }
  | { type: 'crash'; member: ConsumerName }
  | { type: 'session-timeout'; member: ConsumerName }
  | { type: 'poll'; member: ConsumerName }
  | { type: 'commit'; member: ConsumerName }

export interface GroupObservation {
  lag: number[]
  totalLag: number
  idle: ConsumerName[]
  /** Partitions owned by a crashed member: nobody reads them until its session times out. */
  stalled: number[]
  /** Offsets processed more than once, per partition. */
  duplicates: number[]
}

/** Range assignment for one topic: members sorted by name, the first `P mod C` get one extra. */
export function rangeAssign(partitions: number, members: readonly ConsumerName[]): (ConsumerName | null)[] {
  const sorted = [...members].sort()
  const owner: (ConsumerName | null)[] = Array.from({ length: partitions }, () => null)
  if (!sorted.length) return owner
  const base = Math.floor(partitions / sorted.length)
  const extra = partitions % sorted.length
  let p = 0
  sorted.forEach((m, i) => {
    const n = base + (i < extra ? 1 : 0)
    for (let k = 0; k < n; k++) owner[p++] = m
  })
  return owner
}

const partitionsOf = (s: GroupState, m: ConsumerName) => s.owner.flatMap((o, p) => (o === m ? [p] : []))

function rebalance(s: GroupState, members: Member[], why: string): { state: GroupState; events: string[] } {
  const owner = rangeAssign(
    s.leo.length,
    members.map((m) => m.name),
  )
  const state: GroupState = {
    ...s,
    members,
    owner,
    // Eager rebalance: every new owner starts from the committed offset.
    position: owner.map((o, p) => (o ? s.committed[p]! : null)),
    generation: s.generation + 1,
  }
  const events = [
    `${why}: the group rebalances (generation ${state.generation}); every partition is revoked and reassigned.`,
  ]
  for (const m of members) {
    const ps = partitionsOf(state, m.name)
    events.push(
      ps.length ? `${m.name} gets ${ps.map((p) => `P${p}`).join(', ')}` : `${m.name} gets no partition and stays idle`,
    )
  }
  const reread = owner.flatMap((o, p) => (o && s.position[p] !== null && s.position[p]! > s.committed[p]! ? [p] : []))
  if (reread.length)
    events.push(
      `Uncommitted progress is discarded on ${reread.map((p) => `P${p}`).join(', ')}: reading restarts at the committed offset.`,
    )
  return { state, events }
}

const member = (s: GroupState, m: ConsumerName) => s.members.find((x) => x.name === m)

export const consumerGroupModel: SimModel<GroupConfig, GroupState, GroupAction, GroupObservation> = {
  id: 'kafka-consumer-groups',

  init(config) {
    const P = config.partitions
    const members = config.initialMembers.map((name) => ({ name, alive: true }))
    const owner = rangeAssign(
      P,
      members.map((m) => m.name),
    )
    return {
      leo: Array.from({ length: P }, () => config.initialRecords),
      committed: Array.from({ length: P }, () => 0),
      position: owner.map((o) => (o ? 0 : null)),
      members,
      owner,
      processed: Array.from({ length: P }, () => Array.from({ length: config.initialRecords }, () => 0)),
      generation: 1,
      maxPollRecords: config.maxPollRecords,
    }
  },

  apply(s, a) {
    switch (a.type) {
      case 'produce':
      case 'produce-all': {
        const targets = a.type === 'produce' ? [a.partition] : s.leo.map((_, p) => p)
        if (targets.some((p) => p < 0 || p >= s.leo.length)) return { ok: false, reason: 'No such partition.' }
        const leo = [...s.leo]
        const processed = s.processed.map((x) => [...x])
        for (const p of targets) {
          leo[p]! += a.count
          for (let i = 0; i < a.count; i++) processed[p]!.push(0)
        }
        return {
          ok: true,
          state: { ...s, leo, processed },
          events: [
            `A producer appends ${a.count} record${a.count === 1 ? '' : 's'} to ${targets.map((p) => `P${p}`).join(', ')}.`,
          ],
        }
      }
      case 'join': {
        if (member(s, a.member)) return { ok: false, reason: `${a.member} is already in the group.` }
        return { ok: true, ...rebalance(s, [...s.members, { name: a.member, alive: true }], `${a.member} joins`) }
      }
      case 'leave': {
        const m = member(s, a.member)
        if (!m?.alive) return { ok: false, reason: `${a.member} is not a live member.` }
        return {
          ok: true,
          ...rebalance(
            s,
            s.members.filter((x) => x.name !== a.member),
            `${a.member} leaves gracefully`,
          ),
        }
      }
      case 'crash': {
        const m = member(s, a.member)
        if (!m?.alive) return { ok: false, reason: `${a.member} is not a live member.` }
        const ps = partitionsOf(s, a.member)
        return {
          ok: true,
          state: { ...s, members: s.members.map((x) => (x.name === a.member ? { ...x, alive: false } : x)) },
          events: [
            `${a.member} crashes without leaving the group. ${ps.length ? `${ps.map((p) => `P${p}`).join(', ')} stall` : 'It owned nothing'} until its session times out.`,
          ],
        }
      }
      case 'session-timeout': {
        const m = member(s, a.member)
        if (!m || m.alive) return { ok: false, reason: `${a.member} has not crashed.` }
        return {
          ok: true,
          ...rebalance(
            s,
            s.members.filter((x) => x.name !== a.member),
            `${a.member}'s session times out and the coordinator removes it`,
          ),
        }
      }
      case 'poll': {
        const m = member(s, a.member)
        if (!m?.alive) return { ok: false, reason: `${a.member} is not a live member.` }
        const ps = partitionsOf(s, a.member)
        if (!ps.length) return { ok: false, reason: `${a.member} owns no partition, so it has nothing to read.` }
        const position = [...s.position]
        const processed = s.processed.map((x) => [...x])
        const events: string[] = []
        for (const p of ps) {
          const from = position[p]!
          const to = Math.min(from + s.maxPollRecords, s.leo[p]!)
          for (let o = from; o < to; o++) processed[p]![o]!++
          position[p] = to
          const again = processed[p]!.slice(from, to).filter((n) => n > 1).length
          events.push(
            to > from
              ? `${a.member} processes P${p} offsets ${from}–${to - 1}${again ? ` (${again} of them for the second time or more)` : ''}.`
              : `${a.member} finds nothing new on P${p}.`,
          )
        }
        return { ok: true, state: { ...s, position, processed }, events }
      }
      case 'commit': {
        const m = member(s, a.member)
        if (!m?.alive) return { ok: false, reason: `${a.member} is not a live member.` }
        const ps = partitionsOf(s, a.member)
        if (!ps.length) return { ok: false, reason: `${a.member} owns no partition.` }
        const committed = [...s.committed]
        for (const p of ps) committed[p] = s.position[p]!
        return {
          ok: true,
          state: { ...s, committed },
          events: [`${a.member} commits ${ps.map((p) => `P${p} at ${committed[p]}`).join(', ')}.`],
        }
      }
    }
  },

  observe(s) {
    const lag = s.leo.map((e, p) => e - s.committed[p]!)
    const dead = new Set(s.members.filter((m) => !m.alive).map((m) => m.name))
    return {
      lag,
      totalLag: lag.reduce((a, b) => a + b, 0),
      idle: s.members.filter((m) => m.alive && !s.owner.includes(m.name)).map((m) => m.name),
      stalled: s.owner.flatMap((o, p) => (o && dead.has(o) ? [p] : [])),
      duplicates: s.processed.map((offsets) => offsets.filter((n) => n > 1).length),
    }
  },

  invariants(s) {
    const out: string[] = []
    const names = new Set(s.members.map((m) => m.name))
    s.owner.forEach((o, p) => {
      if (o && !names.has(o)) out.push(`P${p} is owned by ${o}, which is not in the group`)
      if (!o && s.members.length) out.push(`P${p} has no owner although the group has members`)
      if (s.committed[p]! > s.leo[p]!) out.push(`P${p} is committed beyond its end`)
      const pos = s.position[p]
      if (o && (pos === null || pos === undefined || pos < s.committed[p]! || pos > s.leo[p]!))
        out.push(`P${p} has a position outside committed..end`)
      if (s.processed[p]!.length !== s.leo[p]) out.push(`P${p} tracks the wrong number of records`)
    })
    return out
  },

  actions(s) {
    const out: GroupAction[] = [{ type: 'produce-all', count: 3 }]
    for (const m of s.members) {
      if (m.alive) {
        if (s.owner.includes(m.name)) out.push({ type: 'poll', member: m.name }, { type: 'commit', member: m.name })
        out.push({ type: 'leave', member: m.name }, { type: 'crash', member: m.name })
      } else out.push({ type: 'session-timeout', member: m.name })
    }
    const next = CONSUMER_NAMES.find((n) => !member(s, n))
    if (next) out.push({ type: 'join', member: next })
    return out
  },

  describe(a) {
    switch (a.type) {
      case 'produce':
        return `Produce ${a.count} to P${a.partition}`
      case 'produce-all':
        return `Produce ${a.count} to every partition`
      case 'join':
        return `${a.member} joins`
      case 'leave':
        return `${a.member} leaves`
      case 'crash':
        return `${a.member} crashes`
      case 'session-timeout':
        return `${a.member}'s session times out`
      case 'poll':
        return `${a.member} polls and processes`
      case 'commit':
        return `${a.member} commits`
    }
  },
}

const count = (s: GroupState, m: ConsumerName) => partitionsOf(s, m).length
const poll = (m: ConsumerName): GroupAction => ({ type: 'poll', member: m })
const commit = (m: ConsumerName): GroupAction => ({ type: 'commit', member: m })
const join = (m: ConsumerName): GroupAction => ({ type: 'join', member: m })

export const definition: SimDefinition<GroupConfig, GroupState, GroupAction, GroupObservation> = {
  model: consumerGroupModel,
  scenarios: [
    {
      id: 'scale-out',
      title: 'Adding consumers to a four-partition topic',
      goal: 'Each partition has one owner in the group, so a group can use at most as many consumers as there are partitions.',
      run: {
        config: { partitions: 4, maxPollRecords: 3, initialMembers: ['c1'], initialRecords: 4 },
        actions: [
          poll('c1'),
          commit('c1'),
          join('c2'),
          join('c3'),
          join('c4'),
          join('c5'),
          { type: 'produce-all', count: 3 },
          poll('c1'),
        ],
      },
      narration: [
        'c1 owns all four partitions and processes three records from each.',
        'c1 commits: the group will resume at offset 3 on every partition.',
        'c2 joins. The whole group rebalances and the partitions are split between the two members.',
        'c3 joins: four partitions over three members. Range assignment gives the extra partition to the member that sorts first, so c1 gets two and c2 and c3 one each.',
        'c4 joins: now every member owns exactly one partition.',
        'c5 joins, but there is no partition left for it. It stays idle and adds no throughput.',
        'New records arrive on every partition.',
        'c1 reads only its own partition, P0, starting from the committed offset.',
      ],
    },
    {
      id: 'crash-before-commit',
      title: 'A consumer crashes before committing',
      goal: 'A crashed member keeps its partitions until its session times out, and its successor re-reads everything after the last commit.',
      run: {
        config: { partitions: 2, maxPollRecords: 4, initialMembers: ['c1', 'c2'], initialRecords: 6 },
        actions: [
          poll('c1'),
          poll('c2'),
          commit('c2'),
          { type: 'crash', member: 'c1' },
          { type: 'produce-all', count: 2 },
          { type: 'session-timeout', member: 'c1' },
          poll('c2'),
          commit('c2'),
        ],
      },
      narration: [
        'c1 processes offsets 0–3 of P0, for example by charging four orders.',
        'c2 processes offsets 0–3 of P1.',
        'c2 commits P1 at 4. c1 has not committed anything yet.',
        'c1 crashes. The group coordinator does not know yet: c1 is still the owner of P0.',
        'New records arrive. P1 is read by c2, but P0 is stuck: its lag grows.',
        'c1 misses its heartbeats for longer than the session timeout, so it is removed and the group rebalances.',
        'c2 now owns P0 and starts at its committed offset, 0. Offsets 0–3 are processed again: four orders are charged twice unless processing is idempotent.',
        'c2 commits both partitions.',
      ],
    },
    {
      id: 'commit-then-leave',
      title: 'A consumer commits, then leaves gracefully',
      goal: 'When progress is committed before the partitions move, the next owner continues where the last one stopped.',
      run: {
        config: { partitions: 2, maxPollRecords: 4, initialMembers: ['c1', 'c2'], initialRecords: 4 },
        actions: [poll('c1'), commit('c1'), { type: 'leave', member: 'c1' }, poll('c2'), commit('c2')],
      },
      narration: [
        'c1 processes offsets 0–3 of P0.',
        'c1 commits P0 at 4.',
        'c1 shuts down and leaves the group, which rebalances at once: no session timeout is needed.',
        'c2 owns both partitions. On P0 it starts at 4, so nothing is processed twice.',
        'c2 commits.',
      ],
    },
    {
      id: 'leave-without-commit',
      title: 'A consumer leaves without committing',
      goal: 'A graceful leave avoids the stall, but not the reprocessing: only the commit decides where the next owner starts.',
      run: {
        config: { partitions: 2, maxPollRecords: 4, initialMembers: ['c1', 'c2'], initialRecords: 4 },
        actions: [poll('c1'), { type: 'leave', member: 'c1' }, poll('c2'), commit('c2')],
      },
      narration: [
        'c1 processes offsets 0–3 of P0 but does not commit.',
        'c1 leaves gracefully and the group rebalances at once.',
        'c2 starts P0 at the committed offset, 0, and processes offsets 0–3 again.',
        'c2 commits.',
      ],
    },
  ],
  resolvers: {
    'c2-gets': (_before, after) => (count(after, 'c2') === 0 ? 'none' : count(after, 'c2') === 4 ? 'all' : 'half'),
    'c5-gets': (_before, after) => (count(after, 'c5') === 0 ? 'none' : 'one'),
    'p0-stalls': (_before, after) => (consumerGroupModel.observe(after).stalled.includes(0) ? 'grows' : 'taken-over'),
    'p0-restart': (before, after) =>
      after.processed[0]![0]! > before.processed[0]![0]!
        ? 'zero'
        : after.processed[0]![4]! > before.processed[0]![4]!
          ? 'four'
          : 'end',
    'graceful-duplicates': (before, after) =>
      consumerGroupModel.observe(after).duplicates[0]! > consumerGroupModel.observe(before).duplicates[0]!
        ? 'yes'
        : 'no',
  },
}
