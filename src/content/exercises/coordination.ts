import { code, defineExercises } from '@/content/define'

/**
 * Leases and fencing tokens on a virtual clock. The scripts are deterministic interleavings:
 * a worker sends a write and pauses before it lands, a worker restarts under the same name,
 * a granted lease is never used. The scheduler and the scripts are trusted setup code.
 */
const LEASE_SETUP = code`
  TTL = 10


  class Clock:
      """A virtual clock: time moves only when the script says so."""

      def __init__(self):
          self.now = 0

      def advance(self, seconds):
          self.now += seconds


  def new_lease():
      return {'holder': None, 'expires': 0, 'token': 0}


  def new_store():
      return {'data': {}, 'max_token': 0}


  def renew(lease, client, token, now, ttl):
      if lease['holder'] == client and lease['token'] == token and now < lease['expires']:
          lease['expires'] = now + ttl
          return True
      return False


  def run(script, names=None):
      """Runs a script of steps on a virtual clock and returns what happened.

      Steps: ('advance', s), ('acquire', w), ('renew', w), ('write', w, key, value),
      ('send', w, key, value) puts the request in flight, ('deliver', w) hands the oldest
      in-flight request of w to the store. names maps a worker to the client name it reports.
      """
      names = names or {}
      clock, lease, store = Clock(), new_lease(), new_store()
      tokens, in_flight, log = {}, {}, []
      for step in script:
          op = step[0]
          if op == 'advance':
              clock.advance(step[1])
              continue
          who = step[1]
          client = names.get(who, who)
          if op == 'acquire':
              tokens[who] = acquire(lease, client, clock.now, TTL)
              log.append((who, 'acquire', tokens[who]))
          elif op == 'renew':
              log.append((who, 'renew', renew(lease, client, tokens.get(who), clock.now, TTL)))
          elif op in ('send', 'write'):
              token = tokens.get(who)
              if token is None or not may_send(dict(lease), client, token, clock.now):
                  log.append((who, op, 'not sent'))
                  continue
              request = {'key': step[2], 'value': step[3], 'token': token, 'client': client}
              if op == 'write':
                  log.append((who, 'write', store_write(store, dict(request))))
              else:
                  in_flight.setdefault(who, []).append(request)
                  log.append((who, 'send', 'in flight'))
          elif op == 'deliver':
              log.append((who, 'deliver', store_write(store, dict(in_flight[who].pop(0)))))
      return {'log': log, 'data': dict(store['data'])}


  def writes(pairs):
      """Writes (token, value) pairs to one key of a fresh store; returns the results and the final value."""
      store = new_store()
      results = [store_write(store, {'key': 'k', 'value': v, 'token': t, 'client': 'c'}) for t, v in pairs]
      return results, store['data'].get('k')


  def grants(steps):
      """Runs (client, now) acquire calls on one lease; returns the tokens (None when refused)."""
      lease = new_lease()
      return [acquire(lease, client, now, TTL) for client, now in steps]


  # Worker a takes the lease, sends its write, then pauses (GC) for 30 s before the write lands.
  PAUSED = [
      ('acquire', 'a'), ('advance', 2), ('send', 'a', 'report', 'from-a'),
      ('advance', 30), ('acquire', 'b'), ('write', 'b', 'report', 'from-b'), ('deliver', 'a'),
  ]
  # a renews successfully at t=8, sends at t=9, then pauses; the renewal does not help.
  RENEWED = [
      ('acquire', 'a'), ('advance', 8), ('renew', 'a'), ('advance', 1), ('send', 'a', 'report', 'from-a'),
      ('advance', 25), ('acquire', 'b'), ('write', 'b', 'report', 'from-b'), ('deliver', 'a'),
  ]
  # The old incarnation of worker-0 was paused; worker-0 restarted under the same name and took the lease.
  RESTART = [
      ('acquire', 'old'), ('advance', 15), ('acquire', 'new'), ('write', 'new', 'report', 'fresh'),
      ('write', 'old', 'report', 'stale'),
  ]
  RESTART_NAMES = {'old': 'worker-0', 'new': 'worker-0'}
  # b is granted a lease and never writes; c writes; a's write from before both lands last.
  SKIPPED = [
      ('acquire', 'a'), ('send', 'a', 'report', 'from-a'), ('advance', 12), ('acquire', 'b'),
      ('advance', 12), ('acquire', 'c'), ('write', 'c', 'report', 'from-c'), ('deliver', 'a'),
  ]
  # No conflict: a writes twice within its lease, b takes over after expiry and writes.
  HANDOVER = [
      ('acquire', 'a'), ('write', 'a', 'report', 'a1'), ('advance', 3), ('write', 'a', 'report', 'a2'),
      ('advance', 10), ('acquire', 'b'), ('write', 'b', 'report', 'b1'),
  ]
`

const ACQUIRE = code`
  def acquire(lease, client, now, ttl):
      if lease['holder'] is not None and now < lease['expires']:
          return None
      lease['token'] += 1
      lease['holder'] = client
      lease['expires'] = now + ttl
      return lease['token']
`

const SEND_ALWAYS = code`
  def may_send(lease, client, token, now):
      return True
`

const SEND_CHECKED = code`
  def may_send(lease, client, token, now):
      return lease['holder'] == client and lease['token'] == token and now < lease['expires']
`

const STORE_FENCED = code`
  def store_write(store, request):
      if request['token'] < store['max_token']:
          return False
      store['max_token'] = request['token']
      store['data'][request['key']] = request['value']
      return True
`

const STORE_UNCHECKED = code`
  def store_write(store, request):
      store['data'][request['key']] = request['value']
      return True
`

const program = (...parts: string[]) => parts.join('\n\n\n')

export default defineExercises([
  {
    id: 'exercise-py-lease-fencing',
    kind: 'python',
    module: 'distributed-systems',
    subtopic: 'consensus-coordination',
    tags: ['leases', 'fencing-tokens', 'distributed-locking', 'process-pause'],
    difficulty: 'advanced',
    title: 'Leases and fencing tokens: make the store reject a paused owner',
    prompt: [
      'A lease service hands out an exclusive lease on a report. Workers write the report to a store. A worker can pause (a garbage-collection pause, a stalled VM) after it has sent a write and before the write reaches the store, so the write can land after its lease has expired and another worker has written. Time is a virtual clock that moves only when a script says so.',
      '',
      "Implement three functions. The lease is a dict `{'holder', 'expires', 'token'}` starting at `{'holder': None, 'expires': 0, 'token': 0}`; the store is a dict `{'data': {}, 'max_token': 0}`.",
      '',
      '- `acquire(lease, client, now, ttl)`: if the lease is held and not expired (`now < expires`), return `None`, even for the same client. Otherwise grant it: increase the fencing `token` by one, set the holder and `expires = now + ttl`, and return the new token. A lease granted at time 0 with a ttl of 10 has expired at time 10.',
      '- `store_write(store, request)`: `request` has `key`, `value`, `token` and `client`. This is the check **inside the store**. Reject a write whose token is lower than a token the store has already accepted (return `False` and change nothing). Otherwise apply it and return `True`; the same holder may write several times with its token.',
      "- `may_send(lease, client, token, now)`: the worker's own check before it sends, on a copy of the lease. It may return `True` always; a check here saves a doomed request but cannot make a write safe.",
      '',
      "The setup gives you `new_lease()`, `new_store()`, `renew(...)` and `run(script, names)`, which plays a script and returns `{'log': [...], 'data': {...}}`. The cases also use `writes(pairs)`, `grants(steps)` and fixed scripts: `PAUSED`, `RENEWED`, `RESTART` (a worker restarts under the same client name), `SKIPPED` and `HANDOVER`.",
    ].join('\n'),
    starter: code`
      def acquire(lease, client, now, ttl):
          raise NotImplementedError


      def may_send(lease, client, token, now):
          return True


      def store_write(store, request):
          raise NotImplementedError
    `,
    solution: program(
      ACQUIRE,
      code`
        def may_send(lease, client, token, now):
            # An optimisation only: it saves a doomed request; it cannot make the write safe.
            return lease['holder'] == client and lease['token'] == token and now < lease['expires']
      `,
      STORE_FENCED,
    ),
    testSetup: LEASE_SETUP,
    cases: [
      { call: "acquire(new_lease(), 'w1', 0, 10)", expect: '1', example: true },
      {
        call: "(lambda l: (acquire(l, 'w1', 3, 10), l['holder'], l['expires'], l['token']))(new_lease())",
        expect: "(1, 'w1', 13, 1)",
        example: true,
      },
      { call: "grants([('a', 0), ('b', 5), ('b', 10), ('a', 12), ('a', 25)])", expect: '[1, None, 2, None, 3]' },
      { call: "grants([('a', 0), ('a', 4)])", expect: '[1, None]' },
      { call: "writes([(1, 'v1'), (1, 'v2'), (3, 'v3')])", expect: "([True, True, True], 'v3')", example: true },
      { call: "writes([(2, 'new'), (1, 'stale')])", expect: "([True, False], 'new')", example: true },
      { call: "writes([(2, 'x'), (5, 'y'), (3, 'z'), (5, 'w')])", expect: "([True, True, False, True], 'w')" },
      { call: "writes([(3, 'a'), (1, 'b'), (2, 'c')])", expect: "([True, False, False], 'a')" },
      { call: "run(PAUSED)['data']", expect: "{'report': 'from-b'}" },
      { call: "run(PAUSED)['log'][-1]", expect: "('a', 'deliver', False)" },
      { call: "run(RENEWED)['data']", expect: "{'report': 'from-b'}" },
      { call: "[e for e in run(RENEWED)['log'] if e[1] == 'renew']", expect: "[('a', 'renew', True)]" },
      { call: "run(RESTART, RESTART_NAMES)['data']", expect: "{'report': 'fresh'}" },
      { call: "run(SKIPPED)['data']", expect: "{'report': 'from-c'}" },
      { call: "[e[2] for e in run(SKIPPED)['log'] if e[1] == 'acquire']", expect: '[1, 2, 3]' },
      { call: "run(HANDOVER)['data']", expect: "{'report': 'b1'}" },
      { call: "[e[2] for e in run(HANDOVER)['log'] if e[1] == 'write']", expect: '[True, True, True]' },
    ],
    hints: [
      'The token must grow with every grant, including grants whose holder never writes, so the store can compare any two tokens.',
      'The store remembers the largest token it has accepted. A lower token means an older lease: some later holder has already written.',
      'Equal tokens come from the same grant, so they must be accepted. Do not compare the client name: a restarted worker can report the same name with an old token.',
    ],
    explanation: [
      "The lease service guarantees only that it **grants** the lease to one client at a time. It cannot stop a client that believes it still holds the lease. In `PAUSED`, worker a sends its write at t=2 while its lease is valid, then pauses for 30 s. Its lease expires at t=10, b is granted the lease with token 2 and writes, and only then does a's write, carrying token 1, reach the store.",
      '',
      "No check on the worker's side helps, because it runs **before** the pause:",
      '',
      '- `may_send` with the full check (holder, token and expiry) returns `True` at t=2. The write lands at t=32. The gap between the check and the write is what Kleppmann describes: "You cannot fix this problem by inserting a check on the lock expiry just before writing back to storage."',
      '- Renewing does not help either. In `RENEWED`, a renews at t=8 and sends at t=9, and the renewal succeeds. The pause that follows still outlasts the lease.',
      "- Checking the holder's name is weaker still. In `RESTART`, the restarted worker reports the same name as the paused one, so a name check cannot tell the two apart.",
      '',
      "The fix is a check **at the resource**, which sees the writes in the order they arrive. The lease service increments a fencing token with every grant. The store remembers the largest token it has accepted and rejects any lower one. Kleppmann's example rejects token 33 after the store has processed a write with token 34. Chubby's sequencer works the same way: it carries the lock name, the mode and the lock generation number, and the server receiving a request is expected to check that the sequencer is still valid.",
      '',
      'Three details matter:',
      '',
      '- The comparison must be monotonic (`>=` the largest seen), not equality. Tokens skip numbers whenever a grant is never used (`SKIPPED`: token 2 never writes), and a holder writes several times with one token.',
      '- A rejected write must change nothing, including the stored maximum.',
      '- The token protects only resources that check it. An email sent or a payment made by the paused worker is not fenced. Those side effects need their own idempotency key or a check by the downstream system.',
    ].join('\n'),
    references: [
      {
        title: 'How to do distributed locking (Kleppmann, 2016)',
        url: 'https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html',
        kind: 'article',
      },
      {
        title: 'The Chubby lock service for loosely-coupled distributed systems (Burrows, OSDI 2006)',
        url: 'https://www.usenix.org/legacy/events/osdi06/tech/full_papers/burrows/burrows_html/',
        kind: 'paper',
        locator: 'Section 2.4, Locks and sequencers',
      },
      {
        title:
          'Leases: An Efficient Fault-Tolerant Mechanism for Distributed File Cache Consistency (Gray and Cheriton, 1989)',
        kind: 'paper',
        locator: 'SOSP 1989',
      },
    ],
    estimatedMinutes: 20,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked by an independent model against the JDK 21 jstack, jcmd and Thread.State docs, the Spring Boot reference and Framework docs, Kleppmann (2016) and the Chubby paper; exhibits matched line by line to the recorded JDK 21.0.5 and Spring Boot 4.2.0 output. Findings applied and re-reviewed. No human expert review.',
      fingerprint: 'ae6d3736f1ca503d',
    },
    negatives: [
      {
        mistake: 'No check at the store: every write is applied, so the paused worker overwrites the newer report',
        code: program(ACQUIRE, SEND_ALWAYS, STORE_UNCHECKED),
      },
      {
        mistake:
          "Checks only the lease holder's name before sending; a restarted worker with the same name and an old token passes",
        code: program(
          ACQUIRE,
          code`
            def may_send(lease, client, token, now):
                return lease['holder'] == client
          `,
          STORE_UNCHECKED,
        ),
      },
      {
        mistake:
          'Checks holder, token and expiry before sending but not at the store, so a write that lands after a pause is applied',
        code: program(ACQUIRE, SEND_CHECKED, STORE_UNCHECKED),
      },
      {
        mistake:
          'Compares the token for equality with the stored one instead of monotonically, so a new holder with a higher token is rejected',
        code: program(
          ACQUIRE,
          SEND_ALWAYS,
          code`
            def store_write(store, request):
                if store['max_token'] and request['token'] != store['max_token']:
                    return False
                store['max_token'] = request['token']
                store['data'][request['key']] = request['value']
                return True
          `,
        ),
      },
      {
        mistake:
          'Rejects a stale write but records its lower token as the maximum, so the next stale write is accepted',
        code: program(
          ACQUIRE,
          SEND_ALWAYS,
          code`
            def store_write(store, request):
                if request['token'] < store['max_token']:
                    store['max_token'] = request['token']
                    return False
                store['max_token'] = request['token']
                store['data'][request['key']] = request['value']
                return True
          `,
        ),
      },
      {
        mistake: "Requires a strictly greater token, so the holder's second write with the same token is rejected",
        code: program(
          ACQUIRE,
          SEND_ALWAYS,
          code`
            def store_write(store, request):
                if request['token'] <= store['max_token']:
                    return False
                store['max_token'] = request['token']
                store['data'][request['key']] = request['value']
                return True
          `,
        ),
      },
      {
        mistake:
          'Grants the lease without incrementing the token, so the stale and the new holder carry the same token',
        code: program(
          code`
            def acquire(lease, client, now, ttl):
                if lease['holder'] is not None and now < lease['expires']:
                    return None
                lease['token'] = 1
                lease['holder'] = client
                lease['expires'] = now + ttl
                return lease['token']
          `,
          SEND_ALWAYS,
          STORE_FENCED,
        ),
      },
      {
        mistake: 'Ignores expiry when granting: refuses other clients forever and re-grants to the current holder',
        code: program(
          code`
            def acquire(lease, client, now, ttl):
                if lease['holder'] is not None and lease['holder'] != client:
                    return None
                lease['token'] += 1
                lease['holder'] = client
                lease['expires'] = now + ttl
                return lease['token']
          `,
          SEND_ALWAYS,
          STORE_FENCED,
        ),
      },
    ],
  },
])
