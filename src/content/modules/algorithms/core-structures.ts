import { code, defineQuestions } from '@/content/define'

export default defineQuestions('algorithms', 'core-structures', [
  {
    id: 'algorithms-structures-001',
    tags: ['heap', 'hash-table', 'balanced-tree', 'bfs', 'stack', 'data-structure-choice'],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Matching backend requirements to data structures',
    prompt:
      'Match each requirement with the structure or traversal that satisfies it **most directly**, including the stated constraints. Two entries on the right are not used.',
    left: [
      {
        id: 'top-k',
        text: 'From a stream of millions of request timings, keep the 100 slowest seen so far, using memory proportional to 100.',
      },
      {
        id: 'floor',
        text: 'Among 2 million fee thresholds that are inserted and deleted at runtime, find the greatest threshold that is less than or equal to a given amount.',
      },
      {
        id: 'exact',
        text: 'On every request, look up a session by its exact token. No ordering or range queries are ever needed.',
      },
      {
        id: 'hops',
        text: 'In a service call graph, find the smallest number of calls that lead from service A to service B.',
      },
      {
        id: 'unwind',
        text: 'A workflow has completed steps 1 to 5 and step 6 fails. Run the compensation of each completed step, most recent first.',
      },
    ],
    right: [
      { id: 'min-heap', text: 'Min-heap bounded to a fixed number of elements' },
      { id: 'tree', text: 'Balanced search tree (sorted map)' },
      { id: 'hash', text: 'Hash table' },
      { id: 'bfs', text: 'Breadth-first search with a FIFO queue' },
      { id: 'stack', text: 'Stack (LIFO)' },
      { id: 'dfs', text: 'Depth-first search' },
      { id: 'linked-list', text: 'Singly linked list' },
    ],
    pairs: {
      'top-k': 'min-heap',
      floor: 'tree',
      exact: 'hash',
      hops: 'bfs',
      unwind: 'stack',
    },
    explanation:
      '- **Top 100 of a stream: bounded min-heap.** The heap holds the 100 largest values seen so far, with the *smallest of them* at the root. A new value is compared with the root; if it is larger, it replaces it. Each element costs O(log 100), memory stays at 100 entries, and nothing is ever sorted in full. It is a *min*-heap because the element you need fast access to is the weakest current member.\n- **Greatest key ≤ x with updates: balanced search tree.** A sorted structure answers floor, ceiling and range queries in O(log n) and keeps doing so under inserts and deletes (`TreeMap.floorEntry` in Java). A hash table cannot answer "nearest key" at all.\n- **Exact-key lookup: hash table.** Expected O(1) per lookup. Paying O(log n) for an ordering nobody uses is waste.\n- **Fewest hops: breadth-first search.** BFS visits nodes in order of distance from the start, so the first time it reaches B it has found a shortest path in an unweighted graph. Depth-first search finds *a* path, with no guarantee about its length.\n- **Undo in reverse order: stack.** Last in, first out is exactly "compensate the most recent step first".\n\nA singly linked list offers neither fast lookup nor ordering by key, and is rarely the right answer on modern hardware.',
    productionImplications:
      'Most performance problems that are blamed on "slow code" are a structure used against its grain: a list searched by value, a hash map iterated to find the nearest key, a full sort to obtain ten items. Ask what the dominant operation is and which structure makes that operation cheap. The standard libraries cover these cases: `PriorityQueue`, `TreeMap`, `HashMap` and `ArrayDeque` in Java; `heapq`, `dict`, `collections.deque` in Python, where the standard library has no balanced tree and a sorted list with `bisect` is the usual substitute for read-mostly data.',
    misconceptions: [
      {
        claim: 'To keep the K largest items you need a max-heap.',
        correction:
          'A max-heap of everything works but stores all n items. A min-heap of size K is enough, because the only item you ever need to evict is the smallest of the current top K.',
      },
      {
        claim: 'A hash table is always the better choice than a tree because O(1) beats O(log n).',
        correction:
          'Only for exact-match access. Ordered iteration, range scans, and floor or ceiling lookups need a sorted structure, and a tree also has predictable worst-case behaviour.',
      },
    ],
    modelAnswer:
      'I match by the dominant operation. Top hundred of a stream is a min-heap capped at a hundred, because I only need to know and replace the weakest of the current best, at log hundred per element. Greatest threshold at or below an amount, with updates, is a sorted map, so a balanced tree with a floor lookup. Exact session lookup is a hash table; ordering would be wasted work. Fewest hops in an unweighted graph is breadth-first search, because it reaches nodes in order of distance. And compensating in reverse order is a stack. Depth-first search and a linked list do not fit any of them: DFS does not give shortest paths, and a linked list gives neither lookup nor order.',
    followUps: [
      {
        prompt: 'For the top-100 problem, compare the bounded heap with sorting everything and taking the first 100.',
        difficulty: 'intermediate',
        keyPoints: [
          'Heap: O(n log k) time, O(k) memory, works on a stream of unknown length',
          'Full sort: O(n log n) time, O(n) memory, needs all the data at once',
          'For k close to n, or small n, sorting is simpler and just as good',
          'Selection algorithms (quickselect) give O(n) average when all data is in memory and the order within the top k does not matter',
        ],
      },
      {
        prompt: 'The thresholds change only once a day but are queried 50,000 times per second. Would you still use a tree?',
        difficulty: 'advanced',
        keyPoints: [
          'A sorted array with binary search has the same O(log n) lookups with far better cache locality and less memory',
          'Rebuild it on change and publish the new array atomically (immutable snapshot)',
          'Readers then need no locking at all',
          'The tree earns its cost only when updates are frequent',
        ],
      },
      {
        prompt: 'The call graph has edge weights (latency). Does breadth-first search still find the best route?',
        difficulty: 'advanced',
        keyPoints: [
          'No: BFS minimises the number of edges, not the sum of weights',
          'Dijkstra\'s algorithm with a priority queue handles non-negative weights in O((V + E) log V)',
          'Negative weights require Bellman-Ford',
          'This is another use of the heap: always expand the closest unexplored node',
        ],
      },
    ],
    prerequisites: ['Big O notation', 'Basic collections'],
    versions: [],
    references: [
      { title: 'PriorityQueue (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/PriorityQueue.html', kind: 'official' },
      { title: 'TreeMap (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/TreeMap.html', kind: 'official' },
      { title: 'Python standard library: heapq', url: 'https://docs.python.org/3/library/heapq.html', kind: 'official' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'algorithms-structures-002',
    tags: ['binary-search', 'lower-bound', 'loop-invariant', 'off-by-one'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'A boundary search that sometimes never returns',
    prompt:
      'A log-segment index uses this method to find where to start reading: the first entry whose timestamp is at or after `target`. The array is sorted ascending. In production some lookups never return and keep a CPU core at 100%.\n\nSelect the **one line** that causes this.',
    snippet: {
      language: 'java',
      code: code`
        /** Index of the first entry with timestamp >= target, or ts.length if there is none. */
        static int firstAtOrAfter(long[] ts, long target) {
            int lo = 0;
            int hi = ts.length;                 // exclusive
            while (lo < hi) {
                int mid = lo + (hi - lo) / 2;
                if (ts[mid] < target) {
                    lo = mid;
                } else {
                    hi = mid;
                }
            }
            return lo;
        }
      `,
    },
    answer: [8],
    lineNotes: {
      '4': 'Correct for a half-open range. Starting at `ts.length` is what allows the method to return "no such entry" as `ts.length`.',
      '5': '`lo < hi` is the right condition for a half-open range: the loop ends when the range is empty and `lo` is the answer.',
      '6': 'This is the overflow-safe way to compute the midpoint. It rounds down, which matters for the line that is wrong.',
      '7': 'Strictly less-than is right for "first entry at or after". Using `<=` would find the first entry strictly after the target.',
      '10': 'Correct. `mid` satisfies the condition and may itself be the answer, so it must stay inside the range: `hi = mid`, not `mid - 1`.',
    },
    explanation:
      'Line 8 must be `lo = mid + 1`.\n\nThe search keeps a half-open range `[lo, hi)` with the invariant: every index before `lo` holds a value **less than** the target, and every index from `hi` onward holds a value **at or after** it. The answer is where the two regions meet.\n\nWhen `ts[mid] < target`, index `mid` belongs to the left region, so the range can shrink to `[mid + 1, hi)`. Writing `lo = mid` keeps an index that has already been ruled out. That is harmless while the range is large, but the midpoint rounds **down**: once `hi - lo == 1`, `mid` equals `lo`, and `lo = mid` changes nothing. The loop spins forever.\n\nFor example with `ts = {10, 20}` and `target = 25`: `lo=0, hi=2` gives `mid=1`, `20 < 25`, so `lo=1`. Then `mid=1` again, `lo=1` again, without end. Lookups whose answer is index 0 happen to terminate, which is why only *some* requests hang.\n\nThe general rule: **every branch must make the range strictly smaller.** With a midpoint that rounds down, the branch that moves `lo` must use `mid + 1`.',
    productionImplications:
      'Boundary searches are everywhere in backends: offset and time indexes, pagination cursors, range partitions, rate tables, version lookups. Their bugs are input-dependent, so they pass casual tests and then hang or mis-read for specific data. Prefer library routines where they fit, but know their contracts: `Arrays.binarySearch` returns `-(insertionPoint) - 1` when the key is absent, and with duplicates makes no promise about which match it returns, so it is not a "first at or after" search. Python\'s `bisect_left` is. Test a hand-written search against a linear scan on generated inputs, including empty arrays, one and two elements, duplicates, and targets below and above every element.',
    misconceptions: [
      {
        claim: 'If a binary search returns correct results in tests, its loop is correct.',
        correction:
          'Termination is a separate property. A search can be right whenever it returns and still loop forever on inputs where the range stops shrinking.',
      },
      {
        claim: '`Arrays.binarySearch` finds the first occurrence of a value.',
        correction: 'With duplicates it may return any matching index. Finding the first or last occurrence needs a boundary search like this one.',
      },
    ],
    modelAnswer:
      'The line that sets lo to mid is wrong; it has to be mid plus one. The loop maintains a half-open range where everything left of lo is below the target. When the element at mid is below the target, mid itself is excluded, so lo moves past it. With lo equal to mid, and a midpoint that rounds down, a range of size one never shrinks: mid equals lo and the assignment does nothing, so the loop spins. The other branch is right as written, because there mid may be the answer and has to stay in range. I check these loops by asking of each branch whether the range gets strictly smaller, and I test them against a linear scan with generated inputs.',
    followUps: [
      {
        prompt: 'Why is the midpoint written as `lo + (hi - lo) / 2` and not `(lo + hi) / 2`?',
        difficulty: 'intermediate',
        keyPoints: [
          'lo + hi can exceed Integer.MAX_VALUE for arrays larger than about a billion elements and wrap to a negative number',
          'The result is a negative index and an ArrayIndexOutOfBoundsException',
          'lo + (hi - lo) / 2 cannot overflow; (lo + hi) >>> 1 is an equivalent alternative',
          'The JDK itself had this defect in Arrays.binarySearch for years',
        ],
      },
      {
        prompt: 'Change the requirement to "the last entry with timestamp at or before the target". How do you get it with the least risk?',
        difficulty: 'advanced',
        keyPoints: [
          'Find the first entry strictly after the target (same loop with <= in the comparison) and subtract one',
          'A result of -1 means no entry qualifies and must be handled by the caller',
          'Reusing one well-tested lower-bound loop is safer than writing a mirrored variant',
          'A mirrored variant that assigns lo = mid needs the midpoint to round up, or it has this same infinite loop',
        ],
      },
      {
        prompt: 'How would you test this method so that the defect could not have reached production?',
        difficulty: 'advanced',
        keyPoints: [
          'Property-based test comparing against a linear scan over random sorted arrays and random targets',
          'Explicit edge cases: empty, single element, two elements, all equal, target below all and above all',
          'A timeout on the test, since the failure mode is non-termination',
          'Exhaustive testing of all small arrays over a small value range is cheap and finds this immediately',
        ],
      },
    ],
    prerequisites: ['Binary search', 'Loop invariants', 'Integer division'],
    versions: [],
    references: [
      { title: 'Arrays.binarySearch (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Arrays.html', kind: 'official' },
      { title: 'Python standard library: bisect', url: 'https://docs.python.org/3/library/bisect.html', kind: 'official' },
      { title: 'Programming Pearls (Bentley)', kind: 'book', locator: 'Column 4, Writing Correct Programs' },
    ],
    hints: ['Take a range with exactly one element left, `hi - lo == 1`. What is `mid`?', 'Which branch fails to make the range smaller in that case?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-06' },
  },
  {
    id: 'algorithms-structures-003',
    tags: ['topological-sort', 'dependency-graph', 'bfs', 'dfs', 'cycle-detection'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'Ordering a deployment by service dependencies',
    prompt:
      'A deployment orchestrator receives a manifest of about 3,000 services. Each service lists the services it depends on. The orchestrator must start every service only after all of its dependencies are running, start as many services in parallel as is safe, and reject a manifest that cannot be ordered, telling the author why.\n\nDescribe the algorithm and data structures you would use, what they cost, and how an invalid manifest is reported.',
    rubric: [
      { id: 'model', text: 'Models the manifest as a directed graph and states that a valid order is a topological order, which exists exactly when the graph has no cycle', weight: 3, level: 'must' },
      { id: 'algorithm', text: 'Describes a concrete algorithm: Kahn\'s algorithm with in-degree counts and a queue, or depth-first search emitting nodes in post-order', weight: 3, level: 'must' },
      { id: 'cycle', text: 'Explains how a cycle is detected: nodes left with unmet dependencies in Kahn\'s algorithm, or an edge to an in-progress node in DFS', weight: 3, level: 'must' },
      { id: 'cost', text: 'States the cost as linear in services plus dependency edges, with adjacency lists and a hash map from name to node', weight: 2, level: 'must' },
      { id: 'parallel', text: 'Derives parallelism from the ready set: every service whose dependencies are all running may start, and completions release dependants', weight: 2, level: 'senior' },
      { id: 'report', text: 'Reports the actual cycle as a path of service names, and separately reports unknown dependencies and self-dependencies', weight: 2, level: 'senior' },
      { id: 'robust', text: 'Considers robustness: iterative traversal for deep chains, and a deterministic order for reproducible plans', weight: 1, level: 'senior' },
      { id: 'failure', text: 'Handles runtime failure: dependants of a failed service are not started, independent services continue, and the run can be resumed', weight: 2, level: 'staff' },
      { id: 'tradeoff', text: 'Justifies the choice between the breadth-first and depth-first formulations in terms of scheduling and error reporting', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Sorts services by their number of dependencies and starts them in that order',
      'Starts services in the order a depth-first search first visits them',
      'Relies on start-up timeouts at runtime to discover cycles',
      'Cannot say what happens when the manifest contains a cycle',
      'Starts one service at a time without considering parallelism',
    ],
    explanation:
      '**Model.** Services are nodes; "A depends on B" is a directed edge from B to A (B must come first). A valid start order is a **topological order** of this graph, and one exists if and only if the graph is acyclic.\n\n**Kahn\'s algorithm (breadth-first formulation).** For each service, count its unmet dependencies (its in-degree). Put every service with a count of zero into a queue. Repeatedly take one out, emit it, and decrement the count of each service that depends on it; any that reaches zero joins the queue. With adjacency lists this is O(V + E). If the queue empties before all services were emitted, the remaining ones are on or behind a **cycle**.\n\nThis formulation maps directly onto parallel execution. The queue *is* the set of services that are safe to start now. Start all of them; when a service reports healthy, decrement its dependants and start those that become ready. Total deployment time is then governed by the longest dependency chain, not by the number of services.\n\n**Depth-first formulation.** Visit each node, recurse into its dependencies first, and emit the node afterwards (post-order). Mark nodes as unvisited, in progress or done. An edge to an *in-progress* node is a back edge, and the current recursion stack from that node onward is the cycle. This gives the best error message.\n\n**Validation and reporting.** Before ordering, check that every dependency names a known service and that no service depends on itself. For a cycle, print the path: `billing → ledger → audit → billing`. A message that only says "cycle detected" in a manifest of 3,000 services is not actionable.\n\n**Practicalities.** Use an explicit stack rather than recursion if chains can be thousands deep. Make the output deterministic, for example by ordering the ready set by name, so that the same manifest produces the same plan. When a service fails to start, everything that transitively depends on it is skipped and reported, and unrelated services continue.',
    productionImplications:
      'The same structure appears in build systems, database migration tools, workflow engines, infrastructure-as-code planners and bean initialisation in dependency-injection containers. The algorithm is rarely the hard part. The details decide whether the tool is usable: validating the manifest when it is submitted and not at three in the morning during a release, error messages that name the cycle, deterministic plans that can be reviewed and diffed, and resumability after a partial failure. At 3,000 nodes the linear algorithms run in milliseconds, so clarity matters more than optimisation.',
    misconceptions: [
      {
        claim: 'A depth-first search visits nodes in dependency order.',
        correction:
          'The order of first visit (pre-order) is not a valid order. The order in which nodes *finish* (post-order, with edges pointing from a service to its dependencies) is.',
      },
      {
        claim: 'Starting the services with the fewest dependencies first gives a valid order.',
        correction:
          'A service with one dependency may depend on a service with five. Only "all of my dependencies are already running" is a safe criterion.',
      },
    ],
    modelAnswer:
      'I would treat the manifest as a directed graph and compute a topological order, which exists only if there is no cycle. I would build a map from service name to its list of dependants and an in-degree count per service, the number of dependencies not yet running. Everything with a count of zero can start immediately, in parallel. Each time a service becomes healthy I decrement the counts of its dependants and start those that reach zero. That is Kahn\'s algorithm run as an event-driven scheduler; it is linear in services plus edges, and the total time is the longest dependency chain.\n\nValidation happens before anything starts. I check for unknown names and self-dependencies, and I run the ordering as a dry run: if some services never reach zero, there is a cycle. To report it I run a depth-first search with three states over the leftover services; when I hit a node that is still in progress, the stack from that node is the cycle, and I print it as a chain of names.\n\nFor robustness I keep the traversal iterative so a deep chain cannot overflow the stack, and I order the ready set by name so the plan is reproducible. If a service fails at runtime, I mark everything downstream of it as skipped, let unrelated services continue, and make the run resumable from the recorded state.',
    followUps: [
      {
        prompt: 'You could start services in "waves" (everything ready now, wait for all of them, then the next wave) or event-driven as described. What is the difference in total deployment time?',
        difficulty: 'advanced',
        keyPoints: [
          'Waves wait for the slowest service of each level before starting anything of the next',
          'Event-driven starts a service as soon as its own dependencies are healthy',
          'Event-driven total time equals the longest path weighted by start-up times (the critical path)',
          'Waves are simpler to reason about and to display, at the price of idle time',
        ],
        modelAnswer:
          'With waves, every level is as slow as its slowest member, and a service that depends only on something fast still waits for unrelated slow services in the same wave. Event-driven scheduling starts each service the moment its own dependencies are healthy, so the total time is the critical path: the longest chain when each service is weighted by its start-up time. For 3,000 services with a few slow ones that difference can be large. I would implement event-driven and still show levels in the plan output, because they are easier for people to read.',
      },
      {
        prompt: 'How exactly do you produce the list of services that form the cycle?',
        difficulty: 'advanced',
        keyPoints: [
          'DFS with three colours: unvisited, in progress (on the current path), done',
          'Keep the current path in an explicit stack or parent map',
          'An edge to an in-progress node closes a cycle: take the path from that node to the current one and append the node again',
          'Restrict the search to the nodes Kahn\'s algorithm could not emit, and report one cycle at a time or a bounded number',
        ],
        modelAnswer:
          'I run a depth-first search over the services that could not be ordered, with three states per node: not visited, on the current path, and finished. I keep the current path as a stack. When I follow an edge to a node that is on the current path, I have found a back edge: the cycle is the part of the stack from that node up to where I am, plus that node again to close it. I print that as a chain of names. There can be many cycles, so I report the first one or a small number, since fixing one often removes others.',
      },
      {
        prompt: 'Five of the 3,000 services have a new version. How do you compute what must be restarted, and in which order?',
        difficulty: 'expert',
        keyPoints: [
          'Decide the policy first: whether dependants must restart when a dependency changes',
          'If so, the affected set is everything reachable from the changed services along dependant edges: a BFS or DFS on the reversed dependency graph',
          'Order the affected set topologically, using the order of the full graph restricted to that set',
          'Unaffected services act as already-running dependencies',
          'Rolling restarts and compatibility between versions usually matter more than the graph computation',
        ],
        modelAnswer:
          'First I would pin down the policy, because the graph only tells me who could be affected: do dependants need a restart when a dependency changes, or only the changed services themselves? If dependants do, I walk the graph in the direction of the dependants from the five changed services; a breadth-first search collects everything reachable. That is the affected set. I then take the topological order of the whole graph and keep only the affected services, which gives a valid order for the subset, and treat everything else as already running. In practice I would challenge the need to restart dependants at all: with backward-compatible interfaces and rolling restarts, the changed services can usually be replaced alone.',
      },
    ],
    prerequisites: ['Directed graphs', 'Breadth-first and depth-first search', 'Queues and stacks'],
    versions: [],
    references: [
      { title: 'Introduction to Algorithms (Cormen, Leiserson, Rivest, Stein)', kind: 'book', locator: 'Elementary Graph Algorithms: depth-first search and topological sort' },
      { title: 'Algorithms, 4th edition (Sedgewick, Wayne)', kind: 'book', locator: 'Section 4.2, Directed Graphs: topological sort and cycle detection' },
    ],
    estimatedSeconds: 600,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
])
