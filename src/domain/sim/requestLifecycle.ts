/**
 * Where the time goes in one HTTPS request, from name lookup to the last byte of the response.
 *
 * Modelled, with the round-trip counts the protocols define:
 * - DNS: a cache miss costs one query to the resolver (dnsMs); a hit costs nothing until the
 *   record expires;
 * - TCP: the three-way handshake costs one round trip before the client can send (RFC 9293);
 * - TLS: a full TLS 1.3 handshake costs one round trip (RFC 8446), a full TLS 1.2 handshake two
 *   (RFC 5246);
 * - HTTP: the request takes half a round trip to arrive and the response half a round trip to
 *   return; a persistent (keep-alive) connection lets the next request skip DNS, TCP and TLS
 *   (RFC 9112);
 * - server side: a reverse proxy forwards the request, the application works, and it borrows a
 *   connection from a fixed-size database pool, waiting when every connection is in use.
 *
 * Simplified: fixed latencies with no variance, packet loss or bandwidth limits; one resolver
 * query stands for whatever recursion the resolver does; no TCP Fast Open, TLS session
 * resumption or 0-RTT, and no HTTP/2 or HTTP/3 (QUIC combines the transport and TLS handshakes);
 * other requests appear only as pool connections that are busy until a given time. Pure.
 */
import type { SimModel } from './core'
import type { SimDefinition } from './registry'

export interface RequestConfig {
  rttMs: number
  dnsMs: number
  tls: '1.2' | '1.3'
  appMs: number
  dbMs: number
  proxyMs: number
  /** When each database connection becomes free; times before the start mean free now. */
  poolBusyUntil: number[]
}

export type StageId = 'dns' | 'tcp' | 'tls' | 'request' | 'proxy' | 'app' | 'pool-wait' | 'db' | 'response'

export const STAGE_LABEL: Record<StageId, string> = {
  dns: 'DNS lookup',
  tcp: 'TCP handshake',
  tls: 'TLS handshake',
  request: 'Request travels to the server',
  proxy: 'Reverse proxy forwards it',
  app: 'Application code',
  'pool-wait': 'Wait for a database connection',
  db: 'Database query',
  response: 'Response travels back',
}

export const CLIENT_SIDE: StageId[] = ['dns', 'tcp', 'tls', 'request', 'response']

export interface Segment {
  stage: StageId
  start: number
  ms: number
}

export interface RequestRun {
  n: number
  planned: StageId[]
  done: Segment[]
}

export interface RequestState {
  config: RequestConfig
  clock: number
  dnsCached: boolean
  connected: boolean
  pool: number[]
  requests: RequestRun[]
}

export type RequestAction =
  { type: 'next' } | { type: 'new-request' } | { type: 'close-connection' } | { type: 'dns-expires' }

export interface RequestObservation {
  current: RequestRun | null
  totalMs: number
  clientMs: number
  serverMs: number
  roundTrips: number
  inProgress: boolean
}

function plan(s: Pick<RequestState, 'dnsCached' | 'connected'>): StageId[] {
  return [
    ...(s.connected ? [] : [...(s.dnsCached ? [] : (['dns'] as const)), 'tcp' as const, 'tls' as const]),
    'request',
    'proxy',
    'app',
    'pool-wait',
    'db',
    'response',
  ]
}

const roundTrips = (s: RequestState, segs: Segment[]) =>
  segs.reduce(
    (a, g) =>
      a +
      (g.stage === 'tcp'
        ? 1
        : g.stage === 'tls'
          ? s.config.tls === '1.3'
            ? 1
            : 2
          : g.stage === 'request' || g.stage === 'response'
            ? 0.5
            : 0),
    0,
  )

const inProgress = (s: RequestState) => {
  const r = s.requests.at(-1)
  return !!r && r.done.length < r.planned.length
}

export const requestModel: SimModel<RequestConfig, RequestState, RequestAction, RequestObservation> = {
  id: 'request-lifecycle',

  init(config) {
    const base = { config, clock: 0, dnsCached: false, connected: false, pool: [...config.poolBusyUntil] }
    return { ...base, requests: [{ n: 1, planned: plan(base), done: [] }] }
  },

  apply(s, a) {
    const c = s.config
    switch (a.type) {
      case 'next': {
        const r = s.requests.at(-1)
        if (!r || !inProgress(s)) return { ok: false, reason: 'No request is in progress.' }
        const stage = r.planned[r.done.length]!
        let ms = 0
        let note = ''
        let pool = s.pool
        let dnsCached = s.dnsCached
        let connected = s.connected
        switch (stage) {
          case 'dns':
            ms = c.dnsMs
            dnsCached = true
            note = `The name is not cached, so the client asks its resolver: ${ms} ms. The answer is cached until its TTL expires.`
            break
          case 'tcp':
            ms = c.rttMs
            connected = true
            note = `SYN out, SYN-ACK back: one round trip, ${ms} ms, before any data can be sent.`
            break
          case 'tls': {
            const trips = c.tls === '1.3' ? 1 : 2
            ms = trips * c.rttMs
            note = `A full TLS ${c.tls} handshake: ${trips} round trip${trips === 1 ? '' : 's'}, ${ms} ms, to agree keys and check the certificate.`
            break
          }
          case 'request':
            ms = c.rttMs / 2
            note = `The encrypted request crosses the network: half a round trip, ${ms} ms.`
            break
          case 'proxy':
            ms = c.proxyMs
            note = `The reverse proxy picks an application instance and forwards the request: ${ms} ms.`
            break
          case 'app':
            ms = c.appMs
            note = `A worker thread runs the handler: ${ms} ms of application code.`
            break
          case 'pool-wait': {
            const free = Math.min(...s.pool)
            ms = Math.max(0, free - s.clock)
            const i = s.pool.indexOf(free)
            pool = s.pool.map((t, j) => (j === i ? s.clock + ms + c.dbMs : t))
            note = ms
              ? `All ${s.pool.length} pool connections are in use; the thread waits ${ms} ms until one is returned, holding the request the whole time.`
              : 'A pool connection is free: no wait.'
            break
          }
          case 'db':
            ms = c.dbMs
            note = `The query runs: ${ms} ms. The connection goes back to the pool afterwards.`
            break
          case 'response':
            ms = c.rttMs / 2
            note = `The response crosses the network back to the client: ${ms} ms.`
            break
        }
        const done = [...r.done, { stage, start: s.clock, ms }]
        const finished = done.length === r.planned.length
        const total = done.reduce((x, g) => x + g.ms, 0)
        return {
          ok: true,
          state: {
            ...s,
            clock: s.clock + ms,
            pool,
            dnsCached,
            connected,
            requests: [...s.requests.slice(0, -1), { ...r, done }],
          },
          events: [`${STAGE_LABEL[stage]}: ${note}`, ...(finished ? [`Request ${r.n} complete in ${total} ms.`] : [])],
        }
      }
      case 'new-request': {
        if (inProgress(s)) return { ok: false, reason: 'Finish the current request first.' }
        const n = s.requests.length + 1
        const planned = plan(s)
        return {
          ok: true,
          state: { ...s, requests: [...s.requests, { n, planned, done: [] }] },
          events: [
            `Request ${n} starts.${s.connected ? ' The connection is still open (keep-alive), so it skips DNS, TCP and TLS.' : s.dnsCached ? ' The name is cached, but there is no open connection.' : ''}`,
          ],
        }
      }
      case 'close-connection':
        if (inProgress(s) || !s.connected) return { ok: false, reason: 'There is no idle connection to close.' }
        return {
          ok: true,
          state: { ...s, connected: false },
          events: ['The idle connection is closed; the next request needs new TCP and TLS handshakes.'],
        }
      case 'dns-expires':
        if (inProgress(s) || !s.dnsCached) return { ok: false, reason: 'There is no cached record to expire.' }
        return {
          ok: true,
          state: { ...s, dnsCached: false },
          events: ['The cached DNS record reaches its TTL and is dropped.'],
        }
    }
  },

  observe(s) {
    const current = s.requests.at(-1) ?? null
    const segs = current?.done ?? []
    const clientMs = segs.filter((g) => CLIENT_SIDE.includes(g.stage)).reduce((a, g) => a + g.ms, 0)
    const totalMs = segs.reduce((a, g) => a + g.ms, 0)
    return {
      current,
      totalMs,
      clientMs,
      serverMs: totalMs - clientMs,
      roundTrips: roundTrips(s, segs),
      inProgress: inProgress(s),
    }
  },

  invariants(s) {
    const out: string[] = []
    const all = s.requests.flatMap((r) => r.done)
    if (all.reduce((a, g) => a + g.ms, 0) !== s.clock) out.push('the clock does not equal the time spent')
    all.forEach((g, i) => {
      if (g.ms < 0) out.push('a negative duration')
      if (i > 0 && g.start !== all[i - 1]!.start + all[i - 1]!.ms) out.push('segments overlap or leave gaps')
    })
    if (s.pool.length !== s.config.poolBusyUntil.length) out.push('the pool changed size')
    for (const r of s.requests) if (r.done.some((g, i) => g.stage !== r.planned[i])) out.push('stages ran out of order')
    return out
  },

  actions(s) {
    if (inProgress(s)) return [{ type: 'next' }]
    return [
      { type: 'new-request' },
      ...(s.connected ? [{ type: 'close-connection' as const }] : []),
      ...(s.dnsCached ? [{ type: 'dns-expires' as const }] : []),
    ]
  },

  describe(a) {
    switch (a.type) {
      case 'next':
        return 'Next stage'
      case 'new-request':
        return 'Send another request'
      case 'close-connection':
        return 'Close the idle connection'
      case 'dns-expires':
        return 'Let the DNS record expire'
    }
  },
}

const base: RequestConfig = { rttMs: 40, dnsMs: 30, tls: '1.3', appMs: 10, dbMs: 5, proxyMs: 1, poolBusyUntil: [0, 0] }
const next = (n: number): RequestAction[] => Array.from({ length: n }, () => ({ type: 'next' }))

export const definition: SimDefinition<RequestConfig, RequestState, RequestAction, RequestObservation> = {
  model: requestModel,
  scenarios: [
    {
      id: 'cold-tls13',
      title: 'A first request over TLS 1.3',
      goal: 'Before the first byte of a request is sent, a new client pays for DNS, TCP and TLS; on a 40 ms network that is most of the total.',
      run: { config: base, actions: next(9) },
      narration: [
        'DNS miss: ask the resolver, 30 ms.',
        'TCP handshake: one round trip, 40 ms.',
        'TLS 1.3 handshake: one round trip, 40 ms.',
        'The request travels: 20 ms.',
        'The proxy forwards it: 1 ms.',
        'The handler runs: 10 ms.',
        'A pool connection is free.',
        'The query runs: 5 ms.',
        'The response returns: 20 ms. 166 ms in all, 110 of them before the request was sent.',
      ],
    },
    {
      id: 'cold-tls12',
      title: 'The same request over TLS 1.2',
      goal: 'A full TLS 1.2 handshake needs two round trips instead of one.',
      run: { config: { ...base, tls: '1.2' }, actions: next(9) },
      narration: [
        'DNS miss: 30 ms.',
        'TCP handshake: 40 ms.',
        'TLS 1.2 handshake: two round trips, 80 ms.',
        'The request travels: 20 ms.',
        'Proxy: 1 ms.',
        'Handler: 10 ms.',
        'No pool wait.',
        'Query: 5 ms.',
        'Response: 20 ms. 206 ms in all.',
      ],
    },
    {
      id: 'keep-alive',
      title: 'A second request on a kept-alive connection',
      goal: 'Reusing the connection skips DNS, TCP and TLS: the second request costs one round trip plus server time.',
      run: { config: base, actions: [...next(9), { type: 'new-request' }, ...next(6)] },
      narration: [
        'DNS miss: 30 ms.',
        'TCP: 40 ms.',
        'TLS 1.3: 40 ms.',
        'Request: 20 ms.',
        'Proxy: 1 ms.',
        'Handler: 10 ms.',
        'No pool wait.',
        'Query: 5 ms.',
        'Response: 20 ms. The first request took 166 ms.',
        'A second request starts on the open connection.',
        'It goes straight out: 20 ms.',
        'Proxy: 1 ms.',
        'Handler: 10 ms.',
        'No pool wait.',
        'Query: 5 ms.',
        'Response: 20 ms. 56 ms in all.',
      ],
    },
    {
      id: 'pool-exhausted',
      title: 'Every database connection is busy',
      goal: 'When the pool is exhausted the request waits inside the server; the wait can dwarf the work itself.',
      run: { config: { ...base, poolBusyUntil: [300, 450] }, actions: next(9) },
      narration: [
        'DNS miss: 30 ms.',
        'TCP: 40 ms.',
        'TLS 1.3: 40 ms.',
        'Request: 20 ms.',
        'Proxy: 1 ms.',
        'Handler: 10 ms, up to t = 141 ms.',
        'Both pool connections are held by other requests; the first is returned at t = 300 ms. Wait 159 ms.',
        'Query: 5 ms.',
        'Response: 20 ms. 325 ms in all, almost half of it spent waiting for a connection.',
      ],
    },
  ],
  resolvers: {
    'tls13-trips': (_b, after) => String(after.requests.at(-1)!.done.at(-1)!.ms / after.config.rttMs),
    'tls12-trips': (_b, after) => String(after.requests.at(-1)!.done.at(-1)!.ms / after.config.rttMs),
    'second-request': (_b, after) =>
      after.requests.at(-1)!.planned[0] === 'request'
        ? 'http-only'
        : after.requests.at(-1)!.planned[0] === 'tls'
          ? 'tls-and-http'
          : 'all',
    'pool-wait': (_b, after) => String(after.requests.at(-1)!.done.at(-1)!.ms),
  },
}
