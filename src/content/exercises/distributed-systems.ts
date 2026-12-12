import { code, defineExercises } from '@/content/define'

/** Distributed-systems practice for the Code Lab. Histories are fictional and built by trusted setup code. */

/**
 * Builds the clocks of a fixed history with its own reference rules, so the expected
 * relations do not depend on the learner's code. Three processes A, B and C:
 *
 *   a1 local, a2 send m1, a3 local            (A)
 *   b1 local, b2 receive m1, b3 send m2       (B)
 *   c1 local, c2 receive m2                   (C)
 */
const HISTORY = code`
  def _tick(clock, node):
      out = dict(clock)
      out[node] = out.get(node, 0) + 1
      return out


  def _join(a, b):
      return {n: max(a.get(n, 0), b.get(n, 0)) for n in set(a) | set(b)}


  def _history():
      clocks, now, sent = {}, {'A': {}, 'B': {}, 'C': {}}, {}
      script = [
          ('a1', 'A', 'local', None), ('a2', 'A', 'send', 'm1'), ('b1', 'B', 'local', None),
          ('b2', 'B', 'receive', 'm1'), ('c1', 'C', 'local', None), ('b3', 'B', 'send', 'm2'),
          ('c2', 'C', 'receive', 'm2'), ('a3', 'A', 'local', None),
      ]
      for name, node, kind, message in script:
          if kind == 'receive':
              now[node] = _tick(_join(now[node], sent[message]), node)
          else:
              now[node] = _tick(now[node], node)
          if kind == 'send':
              sent[message] = now[node]
          clocks[name] = now[node]
      return clocks


  H = _history()
`

export default defineExercises([
  {
    id: 'exercise-py-vector-clocks',
    kind: 'python',
    module: 'distributed-systems',
    subtopic: 'consensus-coordination',
    tags: ['vector-clocks', 'causality', 'conflict-detection', 'logical-clocks'],
    difficulty: 'intermediate',
    title: 'Vector clocks: merge, compare and find conflicting writes',
    prompt: [
      'A vector clock is a dict from node name to a count. A node that is missing counts as 0, and clocks never contain zero entries. Implement four functions:',
      '',
      '- `merge(a, b)`: a new clock with every node of either clock, mapped to the larger count.',
      '- `compare(a, b)`: `\'before\'` if `a` happened before `b` (every entry of `a` is at most the entry of `b`, and the clocks differ), `\'after\'` for the reverse, `\'equal\'` for the same clock, and `\'concurrent\'` otherwise.',
      '- `receive(local, node, incoming)`: the clock of `node` after it receives a message stamped `incoming`: merge, then add one to `node`\'s own entry.',
      '- `siblings(versions)`: `versions` is a list of `(value, clock)` pairs written for one key at different replicas. Return the sorted list of values that no other version **happened after**. One value means there is no conflict; several values are concurrent writes the application must reconcile. Versions with equal clocks are the same write.',
      '',
      'Do not change the arguments. The cases also use `H`, the clocks of a fixed history of three processes:',
      '',
      '- A: `a1` local event, `a2` sends m1, `a3` local event',
      '- B: `b1` local event, `b2` receives m1, `b3` sends m2',
      '- C: `c1` local event, `c2` receives m2',
    ].join('\n'),
    starter: code`
      def merge(a, b):
          raise NotImplementedError


      def compare(a, b):
          """Return 'before', 'after', 'equal' or 'concurrent'."""
          raise NotImplementedError


      def receive(local, node, incoming):
          raise NotImplementedError


      def siblings(versions):
          raise NotImplementedError
    `,
    solution: code`
      def merge(a, b):
          return {node: max(a.get(node, 0), b.get(node, 0)) for node in set(a) | set(b)}


      def _leq(a, b):
          return all(count <= b.get(node, 0) for node, count in a.items())


      def compare(a, b):
          below, above = _leq(a, b), _leq(b, a)
          if below and above:
              return 'equal'
          if below:
              return 'before'
          if above:
              return 'after'
          return 'concurrent'


      def receive(local, node, incoming):
          out = merge(local, incoming)
          out[node] = out.get(node, 0) + 1
          return out


      def siblings(versions):
          keep = set()
          for value, clock in versions:
              if not any(compare(clock, other) == 'before' for _, other in versions):
                  keep.add(value)
          return sorted(keep)
    `,
    testSetup: HISTORY,
    cases: [
      { call: "merge({'A': 2, 'B': 1}, {'B': 3, 'C': 1})", expect: "{'A': 2, 'B': 3, 'C': 1}", example: true },
      { call: "merge({'A': 3, 'B': 1}, {'A': 1, 'C': 2})", expect: "{'A': 3, 'B': 1, 'C': 2}" },
      { call: "compare(H['a1'], H['b2'])", expect: "'before'", example: true },
      { call: "compare(H['a3'], H['b2'])", expect: "'concurrent'", example: true },
      { call: "compare(H['c2'], H['a2'])", expect: "'after'" },
      { call: "compare(H['c1'], H['a2'])", expect: "'concurrent'" },
      { call: "compare(H['b3'], dict(H['b3']))", expect: "'equal'" },
      { call: "compare({'A': 1}, {'A': 1, 'B': 1})", expect: "'before'" },
      { call: "compare({'A': 2, 'B': 1}, {'A': 1, 'B': 2})", expect: "'concurrent'" },
      { call: "compare(H['b2'], H['a3'])", expect: "'concurrent'" },
      { call: "compare({'A': 3}, {'B': 1})", expect: "'concurrent'" },
      { call: "(lambda a: (merge(a, {'B': 1}), a)[1])({'A': 1})", expect: "{'A': 1}" },
      { call: "receive({'B': 1}, 'B', {'A': 2})", expect: "{'A': 2, 'B': 2}" },
      { call: "receive(H['c1'], 'C', H['b3']) == H['c2']", expect: 'True' },
      { call: "siblings([('v1', {'A': 1}), ('v2', {'A': 2}), ('v3', {'A': 2, 'B': 1})])", expect: "['v3']" },
      { call: "siblings([('cart-x', {'A': 2, 'B': 1}), ('cart-y', {'A': 1, 'C': 1}), ('old', {'A': 1})])", expect: "['cart-x', 'cart-y']" },
      { call: "siblings([('late-clock', {'A': 3}), ('early-clock', {'A': 2, 'B': 1})])", expect: "['early-clock', 'late-clock']" },
      { call: "siblings([('same', {'A': 1}), ('same', {'A': 1})])", expect: "['same']" },
      { call: "siblings([('x', {'A': 2, 'B': 1}), ('y', {'C': 1}), ('z', {'C': 2})])", expect: "['x', 'z']" },
    ],
    hints: [
      'Treat a missing node as 0 in both directions: compare over the union of the nodes, not only the keys of the first clock.',
      '`a` is before `b` when every entry of `a` is at most the entry of `b` and at least one is smaller. If neither clock is at most the other, the events are concurrent.',
      'A version is superseded when some other version happened after it. Keep the ones that nothing supersedes; a sum or a maximum of the entries cannot tell concurrent writes apart.',
    ],
    explanation: [
      'A vector clock keeps one counter per node. A node increments its own entry at each event, sends its whole vector with a message, and on receipt takes the element-wise maximum and increments its own entry (Mattern ticks before merging; the result is the same, because no message carries a larger entry for the receiver than its own). Mattern (1989, Theorem 10), and independently Fidge (1988), state that this captures causality exactly: `e` happened before `f` if and only if `C(e) < C(f)` element-wise, and the events are concurrent if and only if neither vector is at most the other.',
      '',
      'Compare that with the other two clocks:',
      '',
      '- **Physical timestamps** order events by wall-clock readings from different machines. Skew of a few milliseconds can order a later write first, and two concurrent writes always get an order, so last-write-wins silently discards one of them.',
      '- **A Lamport clock** is a single counter with the same receive rule. Lamport\'s clock condition holds one way only: if `a` happened before `b` then `C(a) < C(b)`. The converse does not hold, so a smaller Lamport time does not prove causality, and concurrency cannot be detected. A sum of vector entries, one of the negatives, has the same weakness.',
      '- **A vector clock** decides before, after and concurrent, at the cost of one entry per node.',
      '',
      'In the history, `a3` and `b2` are concurrent even though `a3` has the larger count for A: B learned about A only up to `a2`. In `siblings`, the version stamped `{A: 3}` would win any "largest counter" rule, but `{A: 2, B: 1}` contains a write from B that `{A: 3}` never saw, so both survive and the application must reconcile them (merge a cart, ask the user, or apply a domain rule). Dynamo-style stores return such siblings to the client for exactly this reason.',
    ].join('\n'),
    references: [
      { title: 'Time, Clocks, and the Ordering of Events in a Distributed System (Lamport, 1978)', url: 'https://lamport.azurewebsites.net/pubs/time-clocks.pdf', kind: 'paper' },
      { title: 'Virtual Time and Global States of Distributed Systems (Mattern, 1989)', url: 'https://www.vs.inf.ethz.ch/publ/papers/VirtTimeGlobStates.pdf', kind: 'paper' },
      { title: 'Timestamps in Message-Passing Systems That Preserve the Partial Ordering (Fidge, 1988)', kind: 'paper', locator: 'Proceedings of the 11th Australian Computer Science Conference, pages 56 to 66' },
      { title: 'Dynamo: Amazon\'s Highly Available Key-value Store (DeCandia et al., 2007)', kind: 'paper', locator: 'Section 4.4, Data Versioning' },
    ],
    estimatedMinutes: 20,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['key', 'explanation', 'claims', 'references', 'executed', 'output'],
      limitations: 'An independent model ran content:exercises and over 30 adversarial submissions (all caught after corrections) and ran the asyncio reference in Edge and Firefox Code Labs; findings applied and re-reviewed twice. The asyncio setup uses CPython-internal loop hooks (disclosed). No human review.',
      fingerprint: '480495be8f7c3f71',
    },
    negatives: [
      {
        mistake: 'Detects before correctly but uses the sums for after, so a concurrent pair with the larger sum first looks ordered',
        code: code`
          def merge(a, b):
              return {node: max(a.get(node, 0), b.get(node, 0)) for node in set(a) | set(b)}


          def _leq(a, b):
              return all(count <= b.get(node, 0) for node, count in a.items())


          def compare(a, b):
              if _leq(a, b) and _leq(b, a):
                  return 'equal'
              if _leq(a, b):
                  return 'before'
              if sum(a.values()) > sum(b.values()):
                  return 'after'
              return 'concurrent'


          def receive(local, node, incoming):
              out = merge(local, incoming)
              out[node] = out.get(node, 0) + 1
              return out


          def siblings(versions):
              return sorted({v for v, c in versions if not any(compare(c, o) == 'before' for _, o in versions)})
        `,
      },
      {
        mistake: 'Keeps the version with the largest sum and the versions concurrent with it, even when another survivor supersedes one of them',
        code: code`
          def merge(a, b):
              return {node: max(a.get(node, 0), b.get(node, 0)) for node in set(a) | set(b)}


          def _leq(a, b):
              return all(count <= b.get(node, 0) for node, count in a.items())


          def compare(a, b):
              below, above = _leq(a, b), _leq(b, a)
              if below and above:
                  return 'equal'
              if below:
                  return 'before'
              if above:
                  return 'after'
              return 'concurrent'


          def receive(local, node, incoming):
              out = merge(local, incoming)
              out[node] = out.get(node, 0) + 1
              return out


          def siblings(versions):
              value, clock = max(versions, key=lambda v: sum(v[1].values()))
              keep = {value}
              keep |= {v for v, c in versions if compare(c, clock) == 'concurrent'}
              return sorted(keep)
        `,
      },
      {
        mistake: 'Merges by updating the first clock in place, so the caller\'s clock changes',
        code: code`
          def merge(a, b):
              for node, count in b.items():
                  a[node] = max(a.get(node, 0), count)
              return a


          def _leq(a, b):
              return all(count <= b.get(node, 0) for node, count in a.items())


          def compare(a, b):
              below, above = _leq(a, b), _leq(b, a)
              if below and above:
                  return 'equal'
              if below:
                  return 'before'
              if above:
                  return 'after'
              return 'concurrent'


          def receive(local, node, incoming):
              out = merge(dict(local), incoming)
              out[node] = out.get(node, 0) + 1
              return out


          def siblings(versions):
              return sorted({v for v, c in versions if not any(compare(c, o) == 'before' for _, o in versions)})
        `,
      },
      {
        mistake: 'Compares the sums of the entries, like a scalar clock, so concurrent events look ordered',
        code: code`
          def merge(a, b):
              return {node: max(a.get(node, 0), b.get(node, 0)) for node in set(a) | set(b)}


          def compare(a, b):
              x, y = sum(a.values()), sum(b.values())
              if x == y:
                  return 'equal'
              return 'before' if x < y else 'after'


          def receive(local, node, incoming):
              out = merge(local, incoming)
              out[node] = out.get(node, 0) + 1
              return out


          def siblings(versions):
              top = max(sum(c.values()) for _, c in versions)
              return sorted({v for v, c in versions if sum(c.values()) == top})
        `,
      },
      {
        mistake: 'Checks only the nodes of the first clock, so a missing entry is never compared',
        code: code`
          def merge(a, b):
              return {node: max(a.get(node, 0), b.get(node, 0)) for node in set(a) | set(b)}


          def compare(a, b):
              below = all(a[n] <= b.get(n, 0) for n in a)
              above = all(a[n] >= b.get(n, 0) for n in a)
              if below and above:
                  return 'equal'
              if below:
                  return 'before'
              if above:
                  return 'after'
              return 'concurrent'


          def receive(local, node, incoming):
              out = merge(local, incoming)
              out[node] = out.get(node, 0) + 1
              return out


          def siblings(versions):
              return sorted({v for v, c in versions if not any(compare(c, o) == 'before' for _, o in versions)})
        `,
      },
      {
        mistake: 'Merges by overwriting with the incoming clock instead of taking the maximum',
        code: code`
          def merge(a, b):
              return {**a, **b}


          def _leq(a, b):
              return all(count <= b.get(node, 0) for node, count in a.items())


          def compare(a, b):
              below, above = _leq(a, b), _leq(b, a)
              if below and above:
                  return 'equal'
              if below:
                  return 'before'
              if above:
                  return 'after'
              return 'concurrent'


          def receive(local, node, incoming):
              out = merge(local, incoming)
              out[node] = out.get(node, 0) + 1
              return out


          def siblings(versions):
              return sorted({v for v, c in versions if not any(compare(c, o) == 'before' for _, o in versions)})
        `,
      },
      {
        mistake: 'Receives by merging only, without counting the receive as an event of the node',
        code: code`
          def merge(a, b):
              return {node: max(a.get(node, 0), b.get(node, 0)) for node in set(a) | set(b)}


          def _leq(a, b):
              return all(count <= b.get(node, 0) for node, count in a.items())


          def compare(a, b):
              below, above = _leq(a, b), _leq(b, a)
              if below and above:
                  return 'equal'
              if below:
                  return 'before'
              if above:
                  return 'after'
              return 'concurrent'


          def receive(local, node, incoming):
              return merge(local, incoming)


          def siblings(versions):
              return sorted({v for v, c in versions if not any(compare(c, o) == 'before' for _, o in versions)})
        `,
      },
      {
        mistake: 'Resolves siblings by the largest single counter, which is last-writer-wins in disguise',
        code: code`
          def merge(a, b):
              return {node: max(a.get(node, 0), b.get(node, 0)) for node in set(a) | set(b)}


          def _leq(a, b):
              return all(count <= b.get(node, 0) for node, count in a.items())


          def compare(a, b):
              below, above = _leq(a, b), _leq(b, a)
              if below and above:
                  return 'equal'
              if below:
                  return 'before'
              if above:
                  return 'after'
              return 'concurrent'


          def receive(local, node, incoming):
              out = merge(local, incoming)
              out[node] = out.get(node, 0) + 1
              return out


          def siblings(versions):
              top = max(max(c.values()) for _, c in versions)
              return sorted({v for v, c in versions if max(c.values()) == top})
        `,
      },
      {
        mistake: 'Treats equal clocks as before, so a duplicate of the same write removes itself',
        code: code`
          def merge(a, b):
              return {node: max(a.get(node, 0), b.get(node, 0)) for node in set(a) | set(b)}


          def _leq(a, b):
              return all(count <= b.get(node, 0) for node, count in a.items())


          def compare(a, b):
              if _leq(a, b):
                  return 'before'
              if _leq(b, a):
                  return 'after'
              return 'concurrent'


          def receive(local, node, incoming):
              out = merge(local, incoming)
              out[node] = out.get(node, 0) + 1
              return out


          def siblings(versions):
              return sorted({v for v, c in versions if not any(compare(c, o) == 'before' for _, o in versions)})
        `,
      },
    ],
  },
])
