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
  {
    id: 'algorithms-structures-004',
    tags: ['heap', 'priority-queue', 'iteration-order'],
    difficulty: 'foundational',
    format: 'predict-output',
    interaction: 'single',
    title: 'Printing and draining a PriorityQueue',
    prompt: 'A retry scheduler keeps pending delays in a `PriorityQueue`. What does this program print?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          import java.util.PriorityQueue;

          public class Main {
              public static void main(String[] args) {
                  PriorityQueue<Integer> delays = new PriorityQueue<>();
                  for (int seconds : new int[] {5, 1, 4, 2, 3}) {
                      delays.add(seconds);
                  }
                  System.out.println(delays);
                  System.out.println(delays.peek());

                  StringBuilder drained = new StringBuilder();
                  while (!delays.isEmpty()) {
                      drained.append(delays.poll()).append(' ');
                  }
                  System.out.println(drained.toString().trim());
              }
          }
        `,
        expectedOutput: '[1, 2, 4, 5, 3]\n1\n1 2 3 4 5\n',
      },
    ],
    options: [
      {
        id: 'heap-array',
        text: '`[1, 2, 4, 5, 3]`, then `1`, then `1 2 3 4 5`',
        rationale:
          'Correct. `toString` walks the backing array, which is in heap order, not sorted order. `peek` and `poll` always return the current minimum, so draining yields sorted order.',
      },
      {
        id: 'sorted',
        text: '`[1, 2, 3, 4, 5]`, then `1`, then `1 2 3 4 5`',
        rationale:
          'The queue does not keep its elements sorted. A binary heap only guarantees that each parent is no larger than its children, which is much cheaper to maintain than full order.',
      },
      {
        id: 'fifo',
        text: '`[5, 1, 4, 2, 3]`, then `5`, then `5 1 4 2 3`, in arrival order',
        rationale: 'This is the behaviour of a FIFO queue. A `PriorityQueue` orders by the elements\' natural ordering (or a comparator), not by arrival.',
      },
      {
        id: 'array-poll',
        text: '`[1, 2, 4, 5, 3]`, then `1`, then `1 2 4 5 3`',
        rationale:
          'The first line is right, but `poll` does not follow the array. Each `poll` removes the root, moves the last element to the root and sifts it down, so the next minimum is always at the root.',
      },
    ],
    answer: 'heap-array',
    explanation:
      '`PriorityQueue` is a binary min-heap stored in an array: the children of index i are at 2i + 1 and 2i + 2, and each parent is no larger than its children.\n\nTracing the inserts (each new element is placed at the end and sifted up while it is smaller than its parent):\n\n- 5 gives `[5]`; 1 swaps with 5, giving `[1, 5]`; 4 stays, giving `[1, 5, 4]`.\n- 2 lands at index 3 under 5 and swaps with it, giving `[1, 2, 4, 5]`.\n- 3 lands at index 4 under 2 and stays: `[1, 2, 4, 5, 3]`.\n\n`toString` and the iterator walk this array in index order, and the documentation says explicitly that the iterator does not traverse the elements in any particular order. `peek` returns the root, the minimum. Each `poll` removes the root and restores the heap property in O(log n), so successive polls produce `1 2 3 4 5`.\n\nThe heap keeps just enough order to make "give me the smallest" cheap: O(log n) insert and remove, O(1) peek.',
    productionImplications:
      'Code that iterates a priority queue, streams it, or logs it and expects sorted order is wrong in a way that small tests often do not reveal, because tiny heaps are frequently sorted by accident. To process elements in priority order, poll them; to get a sorted snapshot without consuming the queue, copy it and sort the copy. The same applies to Python\'s `heapq`, where the list is in heap order and only `heappop` yields sorted order, and to `PriorityBlockingQueue` and `DelayQueue`, which are heaps as well.',
    misconceptions: [
      {
        claim: 'A priority queue keeps its elements sorted.',
        correction:
          'It keeps them in heap order, which only places the minimum at the root. Full order would make inserts O(n) in an array or need a balanced tree.',
      },
      {
        claim: 'Iterating a `PriorityQueue` with a for-each loop visits elements in priority order.',
        correction: 'The iterator walks the backing array. Only repeated `poll` (or `remove`) returns elements in priority order.',
      },
    ],
    modelAnswer:
      'It prints one, two, four, five, three in brackets, then one, then one to five in order. The priority queue is a binary heap in an array, and toString just walks the array, which is in heap order: every parent is smaller than its children, but siblings and subtrees are not sorted. Peek gives the root, which is the minimum, and each poll removes the root and re-heapifies in log n, so draining gives sorted order. If I need sorted output I poll, or copy and sort.',
    followUps: [
      {
        prompt: 'A scheduler needs to cancel arbitrary pending tasks. What does `PriorityQueue.remove(Object)` cost, and how would you make cancellation cheaper?',
        difficulty: 'intermediate',
        keyPoints: [
          '`remove(Object)` finds the element by linear search, O(n), then restores the heap in O(log n)',
          'Lazy deletion: mark the task cancelled and discard it when it reaches the root',
          'Or keep an index from task to heap position (an indexed heap) for O(log n) removal',
          'Lazy deletion needs a bound on how many cancelled entries may accumulate',
        ],
      },
      {
        prompt: 'Several threads add and poll tasks. Which structure do you use, and what does it cost under contention?',
        difficulty: 'advanced',
        keyPoints: [
          '`PriorityBlockingQueue`, or `DelayQueue` when elements become available at a time',
          'Both use a single lock around the heap, so every operation is serialised',
          'For very high rates, shard the queue or use a structure with less contention, accepting approximate global order',
          '`ConcurrentSkipListMap` or `ConcurrentSkipListSet` give a concurrent sorted structure with O(log n) operations',
        ],
      },
    ],
    prerequisites: ['Binary heaps', 'Java collections'],
    versions: [],
    references: [
      { title: 'PriorityQueue (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/PriorityQueue.html', kind: 'official' },
      { title: 'Introduction to Algorithms (Cormen, Leiserson, Rivest, Stein)', kind: 'book', locator: 'Chapter 6, Heapsort: heaps and priority queues' },
    ],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'algorithms-structures-005',
    tags: ['union-find', 'connected-components', 'graphs', 'identity-resolution'],
    difficulty: 'advanced',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Grouping customer records that share contact details',
    prompt:
      'An online shop has 2 million customer records. Each record has one to three email addresses and one to three phone numbers. Two records belong to the same person if they share any email address or phone number, and the relation is transitive: if A shares an email with B, and B shares a phone with C, then A, B and C are one person.\n\nSelect **all** approaches that produce the correct groups in near-linear time in the number of records and contact values, regardless of how the links are arranged.',
    options: [
      {
        id: 'union-find',
        text: 'Map each contact value to the first record that had it, union every later record with that value in a disjoint-set structure (path compression, union by size), and group by root.',
        rationale:
          'Correct. Each contact value causes at most one union per occurrence, and union-find with both optimisations costs nearly constant amortized time per operation (inverse Ackermann). Transitivity follows from merging sets.',
      },
      {
        id: 'bfs',
        text: 'Build a bipartite graph of records and contact values, then run breadth-first search from every unvisited record; each search finds one group.',
        rationale:
          'Correct. Records and values form a bipartite graph whose connected components are exactly the groups. The graph has O(records + values) edges, and BFS over all components is linear in its size.',
      },
      {
        id: 'pairwise',
        text: 'Compare every pair of records, union those that share a value in a disjoint-set structure with path compression, and then group by root.',
        rationale:
          'The groups are correct, but there are about 2 × 10^12 pairs. This is quadratic and infeasible at this size.',
      },
      {
        id: 'direct',
        text: 'Build a hash map from each contact value to the records that have it, and assign each record the union of the records listed under its own values.',
        rationale:
          'Linear, but wrong: it finds only direct neighbours. In the example, A is grouped with B but not with C, because A and C share nothing directly.',
      },
      {
        id: 'sort-email',
        text: 'Sort the records by their first email address and merge adjacent records with equal addresses, then do the same for the first phone number and take the union of both results.',
        rationale:
          'Fast, but it ignores second and third emails and phone numbers entirely, so records that share only a secondary value are never linked.',
      },
      {
        id: 'propagation',
        text: 'Give each record a label equal to its id, then repeatedly set every record\'s label to the smallest label among records sharing any value with it, until no label changes.',
        rationale:
          'The result is correct, but each round costs a full pass and the number of rounds grows with the longest chain of links. A chain of n records needs about n rounds, so the worst case is quadratic.',
      },
    ],
    answer: ['union-find', 'bfs'],
    explanation:
      'The records and their contact values form a graph, and a "person" is a **connected component**. Any correct algorithm must follow links transitively; any fast one must avoid comparing records with each other.\n\n**Union-find (disjoint sets).** Each record starts in its own set. Walk the records; for each contact value, look it up in a hash map. If the value was seen before, union the current record with the record stored there; otherwise store it. With **path compression** and **union by size or rank**, a sequence of m operations costs O(m α(n)), where α is the inverse Ackermann function and is at most 4 for any practical n. Finally, group records by `find(record)`.\n\n**Graph traversal.** Make the bipartite record–value graph explicit and run BFS or DFS from each unvisited record. Every record and value is visited once: linear time, at the cost of materialising the graph.\n\n**Why the others fail.** Pairwise comparison is quadratic. Looking only at the records listed under a record\'s own values stops after one hop. Sorting by one field ignores the others. Label propagation is correct but needs as many rounds as the longest chain, which is quadratic on adversarial or simply unlucky data.\n\nUnion-find also handles **incremental** input well: when a new record arrives, look up its values and union; there is no need to recompute everything.',
    productionImplications:
      'Identity resolution, account-linking for fraud detection, deduplicating suppliers, and grouping alerts by shared attributes are all connected-component problems. Two practical hazards dominate. First, normalise the values (lowercase emails, canonical phone formats) or links are missed. Second, a single shared value such as a placeholder phone number, a shop\'s own support email, or a test address links hundreds of thousands of unrelated records into one giant component. Exclude values that occur in more than a threshold number of records, and monitor the size of the largest component. At larger scale the same algorithms exist in distributed form, for example connected components in graph-processing frameworks.',
    misconceptions: [
      {
        claim: 'Grouping by a hash map of shared values is enough to find everyone who belongs together.',
        correction: 'A map gives direct neighbours only. Transitive grouping needs union-find or a graph traversal.',
      },
      {
        claim: 'Union-find operations are O(log n).',
        correction:
          'With both path compression and union by rank or size the amortized cost is O(α(n)), effectively constant. Without either optimisation trees can degenerate and operations become O(n).',
      },
    ],
    modelAnswer:
      'This is connected components, where records are linked through shared contact values. Two approaches are right and near-linear: union-find, where I map each value to the first record that had it and union later records with it, with path compression and union by size; or an explicit bipartite graph of records and values with a BFS per component. Comparing all pairs is quadratic at two million records, mapping values to records only finds direct neighbours, sorting by one email ignores most links, and label propagation is correct but needs as many rounds as the longest chain. In practice the harder part is the data: I would normalise values and exclude ones shared by huge numbers of records, because one placeholder phone number can merge half the customer base.',
    followUps: [
      {
        prompt: 'New records arrive continuously. How do you keep the groups up to date, and what happens when a record is deleted or corrected?',
        difficulty: 'advanced',
        keyPoints: [
          'Insertions are cheap with union-find: look up the new record\'s values and union',
          'Union-find cannot split sets, so deletions and corrections may require recomputing the affected component',
          'Recompute only the component containing the changed record, by traversing its record–value graph',
          'Keep group ids stable for downstream systems, for example by choosing the oldest record as the representative',
        ],
      },
      {
        prompt: 'The groups must be computed over 2 billion records in a distributed batch job. How does the approach change?',
        difficulty: 'expert',
        keyPoints: [
          'A single in-memory union-find no longer fits; use a distributed connected-components algorithm',
          'Iterative label propagation in rounds is common there, with techniques that reduce the number of rounds',
          'Partition by contact value to emit record pairs, then iterate until labels converge',
          'Exclude very frequent values first, since they create skewed partitions and giant components',
        ],
      },
    ],
    prerequisites: ['Graphs and connected components', 'Hash maps'],
    versions: [],
    references: [
      { title: 'Introduction to Algorithms (Cormen, Leiserson, Rivest, Stein)', kind: 'book', locator: 'Chapter 21 (3rd edition) or 19 (4th edition), Data Structures for Disjoint Sets' },
      { title: 'Algorithms, 4th edition (Sedgewick, Wayne)', kind: 'book', locator: 'Section 1.5, Case Study: Union-Find' },
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07', fingerprint: 'cffc83699c494cd8', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against a derivation, not a source: union-find and BFS run in near-linear time; all-pairs comparison needs about 2 x 10^12 pair checks for 2 million records; a first-email/first-phone sort ignores secondary values.' },
  },
  {
    id: 'algorithms-structures-006',
    tags: ['binary-search', 'logarithms', 'sorted-array', 'index-lookup'],
    difficulty: 'foundational',
    format: 'complexity',
    interaction: 'numeric',
    title: 'Probes needed to search a billion sorted keys',
    prompt:
      'An in-memory index holds 1,000,000,000 distinct 64-bit keys in one sorted array. A lookup uses a standard binary search for an exact key: it reads the middle element of the remaining range, compares, and continues in one half.\n\nIn the worst case, how many array elements does one lookup read?',
    unit: 'elements read',
    expected: 30,
    fullWithinPct: 3,
    partialWithinFactor: 1.2,
    explanation:
      'Each probe discards at least half of the remaining range. After k probes at most about n / 2^k candidates remain, so the search ends once 2^k exceeds n. The worst case is ⌊log2 n⌋ + 1 probes.\n\n2^29 = 536,870,912 is less than 10^9, and 2^30 = 1,073,741,824 is greater, so ⌊log2 10^9⌋ = 29 and the worst case is **30 probes**.\n\nA useful habit: 2^10 ≈ 10^3, so 10^9 ≈ 2^30. Every factor of a thousand adds about ten probes, and doubling the array adds one.\n\nThe probe count is tiny; what each probe costs is the real question. In a large array almost every probe lands on a different cache line, so a lookup costs dozens of cache misses at memory latency, far more than the comparisons. A hash table answers an exact-key lookup with an expected one or two memory accesses, and a B-tree with a fanout in the hundreds needs only about four levels for a billion keys, which is why databases use B-trees rather than binary trees on disk.',
    productionImplications:
      'Binary search over a sorted, immutable array is an excellent structure for read-mostly data: compact, cache-friendly near the end of the search, lock-free to read and trivial to rebuild and swap. It also answers range and nearest-key queries, which a hash table cannot. For very hot lookups, cache-conscious layouts (the Eytzinger or B-tree-like layouts) reduce misses further. When the same data must also support frequent inserts, a balanced tree or a B-tree pays its overhead back.',
    misconceptions: [
      {
        claim: 'Binary search on a billion elements takes about a billion divided by two steps.',
        correction: 'It halves the range every step, so it needs about log2 of a billion, which is 30.',
      },
      {
        claim: 'O(log n) lookups are always effectively free.',
        correction:
          'The count is small but each step may be a cache miss or, on disk, an I/O. That is why high-fanout structures such as B-trees are used when probes are expensive.',
      },
    ],
    modelAnswer:
      'Thirty. Each probe halves the range, and two to the thirty is just over a billion while two to the twenty-nine is about half a billion, so the worst case is twenty-nine plus one. The rule of thumb is that two to the ten is about a thousand, so a billion is about two to the thirty. The more interesting point is the cost per probe: each is probably a cache miss, so a hash table is faster for exact lookups, and a B-tree with high fanout needs only about four levels, which is what matters when a probe is a disk read.',
    followUps: [
      {
        prompt: 'The index becomes 1,000 times larger and is stored on disk with 4 KiB pages. How many page reads does a lookup need with plain binary search, and with a B-tree?',
        difficulty: 'intermediate',
        keyPoints: [
          'About 40 probes for 10^12 keys; most land on different pages, so roughly 30 or more page reads',
          'A 4 KiB page holds a few hundred keys and child pointers, so a B-tree has a fanout of a few hundred',
          'With fanout around 250, 10^12 keys need about five levels',
          'Upper levels are almost always cached, so a lookup typically costs one or two real reads',
        ],
      },
      {
        prompt: 'The keys are also updated a few times per second. What structure would you use, and how do you publish updates to readers?',
        difficulty: 'advanced',
        keyPoints: [
          'At a few updates per second, rebuilding or patching a copy and swapping a reference atomically keeps readers lock-free',
          'A full copy of a billion keys per update is too expensive; batch updates or use a two-level structure (a large immutable base plus a small sorted delta)',
          'Readers check the delta and the base; periodic merges fold the delta in, like an LSM tree',
          'A concurrent skip list or a B-tree is the alternative when updates are frequent and individual',
        ],
      },
    ],
    prerequisites: ['Binary search', 'Logarithms'],
    versions: [],
    references: [
      { title: 'Introduction to Algorithms (Cormen, Leiserson, Rivest, Stein)', kind: 'book', locator: 'Chapter 2, Getting Started (binary search exercise) and Chapter 18, B-Trees' },
      { title: 'Arrays.binarySearch (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Arrays.html', kind: 'official' },
    ],
    hints: ['After k probes, how large can the remaining range be?', 'What is 2^30, roughly?'],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'algorithms-structures-007',
    tags: ['sorting', 'stable-sort', 'multi-key-sort'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'Two consecutive sorts of a list of orders',
    prompt: 'An admin page sorts orders with the code below. What does it print?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        code: code`
          from collections import namedtuple

          Order = namedtuple("Order", "id status created")
          orders = [
              Order(1, "PAID", 3),
              Order(2, "NEW", 1),
              Order(3, "PAID", 1),
              Order(4, "NEW", 2),
              Order(5, "PAID", 2),
          ]

          by_created = sorted(orders, key=lambda o: o.created)
          result = sorted(by_created, key=lambda o: o.status)
          print([o.id for o in result])
        `,
        expectedOutput: '[2, 4, 3, 5, 1]\n',
      },
    ],
    options: [
      {
        id: 'status-then-created',
        text: '`[2, 4, 3, 5, 1]`',
        rationale:
          'Correct. The second sort groups by status, and because Python\'s sort is stable, orders with the same status keep the order of the first sort, by `created`.',
      },
      {
        id: 'created-only',
        text: '`[2, 3, 4, 5, 1]`',
        rationale: 'This is the result of the first sort alone, by `created`. The second sort reorders by status.',
      },
      {
        id: 'status-input-order',
        text: '`[2, 4, 1, 3, 5]`',
        rationale:
          'This groups by status but keeps equal statuses in their original input order. It would be the result of sorting `orders` by status directly, ignoring the first sort.',
      },
      {
        id: 'unspecified',
        text: 'It varies between runs, because the order of elements with equal keys is unspecified.',
        rationale:
          'Python guarantees that `sorted` and `list.sort` are stable: elements with equal keys keep their relative order. The output is deterministic.',
      },
    ],
    answer: 'status-then-created',
    explanation:
      'Python\'s sort (Timsort) is **stable**: when two elements compare equal under the key, they stay in the order they had before the sort.\n\nFirst sort, by `created`: created 1 gives ids 2 and 3 (input order), created 2 gives 4 and 5, created 3 gives 1. So `[2, 3, 4, 5, 1]`.\n\nSecond sort, by `status`: `"NEW"` sorts before `"PAID"`. The NEW orders, 2 and 4, keep their relative order from the first result, as do the PAID orders, 3, 5 and 1. Result: **`[2, 4, 3, 5, 1]`**, ordered by status and, within a status, by creation.\n\nThis is the classic technique for multi-key sorting: **sort by the least significant key first and the most significant key last**. The same result comes from one sort with a composite key, `key=lambda o: (o.status, o.created)`. The multi-pass form is useful when keys need different directions, for example status ascending and creation descending, which one tuple key cannot express for non-numeric fields.\n\nIn Java, `List.sort`, `Collections.sort` and `Arrays.sort` for objects are documented as stable, and `Stream.sorted` is stable for ordered streams. `Arrays.sort` for primitive arrays is not guaranteed stable, which cannot be observed for primitives anyway.',
    productionImplications:
      'Stability matters wherever users see an order: tables sorted by one column and then another, reports, and especially paginated APIs. If a sort is not total (several rows share the sort key) and the underlying order is not stable or deterministic, the same row can appear on two pages or on none. In SQL there is no stability at all: rows with equal `ORDER BY` values may come back in any order, so add a unique tie-breaker such as `id`. In application code, prefer a single composite comparator when it can express the order, because it states the intent in one place.',
    misconceptions: [
      {
        claim: 'Sorting by A and then by B gives an order by A, then B.',
        correction:
          'With a stable sort, the last sort becomes the primary key. Sorting by A then B gives an order by B, then A.',
      },
      {
        claim: 'SQL `ORDER BY` keeps rows with equal keys in insertion order.',
        correction: 'SQL defines no order among rows with equal sort keys. Add a unique column to make the order total.',
      },
    ],
    modelAnswer:
      'It prints two, four, three, five, one. Python\'s sort is stable, so the second sort by status keeps orders with equal status in the order of the first sort, by creation. The NEW orders come first, two then four, and the PAID orders follow as three, five, one. The general rule is that with stable sorts you sort by the least significant key first, and the last sort is the primary key; or you use one sort with a tuple key.',
    followUps: [
      {
        prompt: 'You need status ascending and, within a status, newest first. Show two ways to do it in Python and one in Java.',
        difficulty: 'intermediate',
        keyPoints: [
          'Python, one sort: `key=lambda o: (o.status, -o.created)` works because `created` is numeric',
          'Python, two stable sorts: by `created` with `reverse=True`, then by `status`',
          '`reverse=True` preserves stability: equal elements keep their original order',
          'Java: `Comparator.comparing(Order::status).thenComparing(Order::created, Comparator.reverseOrder())`',
        ],
      },
      {
        prompt: 'An API pages through orders sorted by status with `LIMIT` and `OFFSET`. Users report the same order appearing on two pages. Why, and how do you fix it?',
        difficulty: 'advanced',
        keyPoints: [
          'Many rows share a status, so the order within a status is undefined and may differ between queries',
          'Each page query can return a different arrangement of equal rows, so rows repeat or go missing',
          'Make the order total by adding a unique tie-breaker: `ORDER BY status, id`',
          'Prefer keyset pagination on the full sort key for stability under concurrent writes',
        ],
      },
    ],
    prerequisites: ['Sorting', 'Comparators and sort keys'],
    versions: [],
    references: [
      { title: 'Python Sorting Techniques: sort stability and complex sorts', url: 'https://docs.python.org/3/howto/sorting.html', kind: 'official' },
      { title: 'List.sort (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/List.html#sort(java.util.Comparator)', kind: 'official' },
    ],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'algorithms-structures-008',
    tags: ['bfs', 'shortest-path', 'graphs', 'deque'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'A fewest-hops search that overestimates some distances',
    prompt:
      'This function should return the fewest calls needed to get from one service to another in an unweighted call graph. On some graphs it returns a number larger than the true minimum, although it always terminates and never misses a reachable target.\n\nSelect the **one line** that causes the wrong distances.',
    snippet: {
      language: 'python',
      code: code`
        from collections import deque

        def hops(graph, start, target):
            """Fewest calls from start to target, or -1 if unreachable."""
            frontier = deque([(start, 0)])
            visited = {start}
            while frontier:
                node, dist = frontier.pop()
                if node == target:
                    return dist
                for nxt in graph.get(node, ()):
                    if nxt not in visited:
                        visited.add(nxt)
                        frontier.append((nxt, dist + 1))
            return -1
      `,
    },
    answer: [8],
    lineNotes: {
      '5': 'A `deque` is the right container for breadth-first search; the problem is which end is taken.',
      '6': 'Marking the start as visited before the loop is correct.',
      '9': 'Checking the target when it is taken from the frontier is correct for BFS, because nodes leave a FIFO frontier in order of distance.',
      '13': 'Marking a node when it is added, not when it is taken out, is the standard BFS choice and keeps each node in the frontier at most once. It is only safe because a FIFO frontier gives every node its smallest distance first.',
    },
    explanation:
      'Line 8 must be `frontier.popleft()`.\n\n`deque.pop()` removes from the **right**, the end that `append` adds to, so the frontier behaves as a stack and the search is depth-first. Breadth-first search relies on a FIFO frontier: nodes leave in the order they were discovered, which is the order of their distance from the start. That is what makes the first distance recorded for a node the smallest one.\n\nCombined with line 13, the stack is fatal. A node is marked visited when it is **first discovered**, with whatever distance the depth-first path assigned to it, and it can never be rediscovered by a shorter path.\n\nExample: `{"A": ["B", "C"], "B": ["D"], "C": ["E"], "E": ["D"]}` from A to D. The true answer is 2 (A → B → D). The stack takes C first, then E, which discovers D at distance 3 and marks it visited. When B is finally processed, D is already visited, and the function returns **3**.\n\nWith `popleft()`, B and C (distance 1) are processed before E (distance 2), D is discovered from B at distance 2, and the result is correct. BFS costs O(V + E).',
    productionImplications:
      'Shortest-hop computations appear in dependency analysis (how far is a service from a failing one), social and permission graphs, routing between regions, and "degrees of separation" features. The bug class is easy to introduce because a `deque` or `ArrayDeque` supports both ends; in Java, `ArrayDeque.push` and `pop` work at the head while `offer` adds at the tail, so mixing `offer` with `poll` is a queue but `push` with `pop` is a stack. Test graph code against a brute-force reference on small random graphs, including graphs where a short path is discovered late.',
    misconceptions: [
      {
        claim: 'Using a `deque` makes a traversal breadth-first.',
        correction:
          'A deque supports both ends. It is breadth-first only if elements are added at one end and removed at the other.',
      },
      {
        claim: 'Depth-first search finds shortest paths if you record the depth at which each node is first seen.',
        correction:
          'DFS may reach a node first along a long path. Only BFS (unweighted) or Dijkstra (non-negative weights) guarantees that the first distance assigned is the minimum.',
      },
    ],
    modelAnswer:
      'The pop on line eight. On a deque, pop takes from the right, the same end append adds to, so the frontier is a stack and the search is depth-first. Because nodes are marked visited when they are discovered, a node that is first reached along a long path keeps that distance and can never be reached again by the short path. It should be popleft, which gives a FIFO queue, so nodes come out in order of distance and the first distance recorded is the minimum.',
    followUps: [
      {
        prompt: 'Calls now have latencies, and you want the fastest route rather than the fewest hops. What changes?',
        difficulty: 'intermediate',
        keyPoints: [
          'Use Dijkstra\'s algorithm with a priority queue keyed by accumulated latency',
          'A node\'s distance is final only when it is removed from the priority queue, not when it is discovered',
          'Skip stale queue entries whose distance is larger than the best known',
          'Requires non-negative weights; cost O((V + E) log V) with a binary heap',
        ],
      },
      {
        prompt: 'The graph has 50 million nodes and you need distances between two specific nodes many times per second. How do you speed up the search?',
        difficulty: 'advanced',
        keyPoints: [
          'Bidirectional BFS: search from both ends and stop when the frontiers meet; explores far fewer nodes in graphs that branch heavily',
          'Precompute or cache answers for frequent pairs when the graph changes rarely',
          'Bound the depth if only near neighbours matter',
          'Store adjacency compactly (arrays of ints rather than objects) to make traversal cache-friendly',
        ],
      },
    ],
    prerequisites: ['Breadth-first search', 'Queues and stacks'],
    versions: [],
    references: [
      { title: 'Python standard library: collections.deque', url: 'https://docs.python.org/3/library/collections.html#collections.deque', kind: 'official' },
      { title: 'Introduction to Algorithms (Cormen, Leiserson, Rivest, Stein)', kind: 'book', locator: 'Elementary Graph Algorithms: breadth-first search and shortest paths' },
    ],
    hints: ['Which end of the deque does `append` add to, and which end does `pop` remove from?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'algorithms-structures-009',
    tags: ['heap', 'heapify', 'priority-queue', 'complexity'],
    difficulty: 'foundational',
    format: 'true-false',
    interaction: 'boolean',
    title: 'Cost of turning a list into a heap',
    prompt:
      'A job scheduler loads 10 million pending jobs at start-up and needs them in a binary min-heap ordered by due time.\n\n**Statement:** turning the unsorted list into a heap in place, as Python\'s `heapq.heapify` does, takes O(n) time, whereas inserting the same n jobs one at a time with `heappush` takes O(n log n) time in the worst case.',
    answer: true,
    explanation:
      'The statement is **true**.\n\n**One at a time.** Each `heappush` appends the element and sifts it up toward the root, up to log2 n levels. In the worst case (for example, jobs arriving in decreasing order of due time) every insert travels to the root, for O(n log n) in total.\n\n**Bottom-up heapify.** Heapify treats the array as a complete binary tree and sifts elements **down**, starting from the last parent and moving toward the root. The cost of a sift-down is the height of the node, not the depth of the tree. Half of the nodes are leaves and need no work, a quarter have height 1, an eighth height 2, and so on:\n\nn/4 × 1 + n/8 × 2 + n/16 × 3 + … < n\n\nThe sum converges, so the total is **O(n)**, at most about 2n comparisons. The Python documentation describes `heapify` as transforming the list into a heap in place, in linear time.\n\nThe difference is not just a constant: for 10 million jobs, log2 n is about 23. In OpenJDK, the `PriorityQueue` constructor that takes a collection likewise builds the heap from the whole collection at once rather than inserting element by element.',
    productionImplications:
      'When a heap is rebuilt from a snapshot (scheduler start-up, re-prioritising a backlog, building a top-K structure from a loaded batch), build it in one step instead of in a loop of inserts. Note that heapify gives a heap, not a sorted list: extracting all n elements still costs O(n log n). If only the k smallest are needed, `heapq.nsmallest` or a bounded heap is cheaper than heapifying and popping everything.',
    misconceptions: [
      {
        claim: 'Building a heap from n elements must cost O(n log n), because each element may move log n levels.',
        correction:
          'Bottom-up heapify moves each element down by at most its height, and most nodes are near the bottom. The sum of heights is O(n).',
      },
      {
        claim: 'After heapify the list is sorted.',
        correction: 'Only the heap property holds: the minimum is at index 0, and each parent is no larger than its children.',
      },
    ],
    modelAnswer:
      'True. Pushing elements one by one sifts each up as far as log n levels, so that is n log n in the worst case. Heapify works bottom-up: it sifts each parent down, and the cost is the node\'s height, not the tree\'s depth. Half the nodes are leaves with no work, a quarter move at most one level, and so on, and that series sums to less than n. So building the heap is linear. Draining it in sorted order is still n log n, so it only helps when you need the heap, not a full sort.',
    followUps: [
      {
        prompt: 'Why does sifting up from the leaves (inserting one by one) not have the same linear bound?',
        difficulty: 'intermediate',
        keyPoints: [
          'Sift-up cost is a node\'s depth, and most nodes are deep: half are leaves at depth about log n',
          'The sum of depths over a complete tree is Θ(n log n)',
          'Sift-down cost is a node\'s height, and most nodes have small height',
        ],
      },
      {
        prompt: 'You only need the 1,000 jobs due soonest out of the 10 million. Compare heapify-and-pop, a bounded heap and quickselect.',
        difficulty: 'advanced',
        keyPoints: [
          'Heapify plus 1,000 pops: O(n + k log n), simple, but needs all n in memory as a list',
          'Bounded max-heap of size k over a stream: O(n log k), O(k) memory, works without loading everything',
          'Quickselect: O(n) average to partition the k smallest, unsorted; then sort k if needed',
          'For a one-off with data already in memory, heapify or `heapq.nsmallest` is usually good enough',
        ],
      },
    ],
    prerequisites: ['Binary heaps', 'Geometric series'],
    versions: [],
    references: [
      { title: 'Python standard library: heapq', url: 'https://docs.python.org/3/library/heapq.html', kind: 'official' },
      { title: 'Introduction to Algorithms (Cormen, Leiserson, Rivest, Stein)', kind: 'book', locator: 'Chapter 6, Heapsort: building a heap' },
    ],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'algorithms-structures-010',
    tags: ['timers', 'heap', 'timing-wheel', 'scheduling', 'data-structure-choice'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'Data structures for a store of delayed jobs',
    prompt:
      'You are designing the core of a delayed-job service. At any moment it holds up to 50 million pending jobs: retries with backoff, reminder emails, payment holds that expire. Each job fires at a time between 1 second and 30 days in the future. At peak, 20,000 jobs are scheduled and 20,000 fire per second, and about 30% of jobs are cancelled before they fire. Firing up to one second late is acceptable.\n\nWhich data structures would you use to find due jobs and to cancel jobs, what do the operations cost, and how does the design survive a restart?',
    rubric: [
      { id: 'heap', text: 'Evaluates a binary heap ordered by fire time: O(log n) insert and pop-min, O(1) peek, with cancellation as the weak point', weight: 3, level: 'must' },
      { id: 'cancel', text: 'Solves cancellation explicitly: lazy deletion with a cancelled set or flag, or an index from job id to position, and notes the memory cost of lazily deleted entries at a 30% cancellation rate', weight: 3, level: 'must' },
      { id: 'lookup', text: 'Keeps a hash map from job id to job for cancellation and status queries', weight: 2, level: 'must' },
      { id: 'wheel', text: 'Proposes a timing wheel (hashed or hierarchical) that exploits the one-second tolerance: O(1) cancel and schedule on a hashed wheel (a number of steps bounded by the number of wheels on a hierarchical one), buckets per tick', weight: 2, level: 'senior' },
      { id: 'sizing', text: 'Estimates memory: 50 million jobs at roughly 100 bytes or more each is several gigabytes, which argues for keeping payloads elsewhere and only ids and times in the index', weight: 2, level: 'senior' },
      { id: 'durability', text: 'Makes the schedule durable: jobs persisted in a database or log, the in-memory index rebuilt on start-up, at-least-once firing with idempotent handlers', weight: 3, level: 'senior' },
      { id: 'partition', text: 'Partitions by job id across nodes, each owning a shard of the index, with a plan for rebalancing', weight: 2, level: 'staff' },
      { id: 'alternatives', text: 'Compares managed alternatives such as a database table indexed by fire time and polled with SKIP LOCKED, or a sorted set in Redis, with their costs', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Scans all pending jobs every second to find due ones',
      'Uses one in-memory `ScheduledExecutorService` with a task per job and no persistence',
      'Removes cancelled jobs from a binary heap by linear search without discussing the cost',
      'Assumes jobs fire exactly once without idempotent handlers',
    ],
    explanation:
      '**What the structure must do.** Insert (20,000/s), find and remove everything due (20,000/s), cancel by id (about 6,000/s), all over 50 million entries, with one-second precision.\n\n**Binary heap plus hash map.** A min-heap ordered by fire time gives O(log n) insert and pop-min; with 50 million entries that is about 26 levels per operation, comfortably fast. A hash map from job id to job serves cancellation and status lookups. Cancellation is the weak point: removing an arbitrary element from a heap needs its position. Either keep an index from job to heap position (an indexed heap, O(log n) removal), or use **lazy deletion**: mark the job cancelled in the map and discard it when it reaches the top. Lazy deletion is simple but keeps dead entries for up to 30 days, here up to 30% of the heap, so purge or rebuild periodically. Java\'s `ScheduledThreadPoolExecutor` illustrates the trade-off: cancelled tasks stay in its heap-based queue unless `setRemoveOnCancelPolicy(true)` is set.\n\n**Timing wheel.** Because one second of lateness is allowed, the exact order within a second does not matter. A **hashed timing wheel** is an array of buckets, one per tick; a job goes into the bucket for its fire time modulo the wheel size (a job more than one revolution away also carries a remaining-rounds count), and the ticker fires the current bucket. Schedule and cancel are O(1) (cancel with a doubly linked bucket list and a handle in the map). A **hierarchical** wheel (seconds, minutes, hours, days) covers 30 days with a few hundred buckets (60 + 60 + 24 + 30 = 174 here), cascading jobs to finer wheels as their time approaches; scheduling then costs O(number of wheels) and cancelling stays O(1). Kafka\'s request purgatory and Netty\'s `HashedWheelTimer` use this family of structures.\n\n**Memory.** 50 million jobs at even 100 bytes of object overhead and fields is 5 GB. Keep payloads in durable storage and only (fire time, job id) in the index, ideally in primitive arrays rather than one object per entry, and shard across nodes.\n\n**Durability and restarts.** The in-memory index is a cache of durable state. Persist each job (database table or compacted log) before acknowledging the schedule request; on start-up, rebuild the index from storage, loading only the near future eagerly if needed. Mark a job as fired after its handler succeeds; a crash in between fires it again, so handlers must be idempotent.\n\n**Simpler alternatives.** A database table with an index on `fire_at`, polled with `SELECT … WHERE fire_at <= now() ORDER BY fire_at LIMIT 500 FOR UPDATE SKIP LOCKED` by several workers, needs no custom structure; PostgreSQL documents `SKIP LOCKED` for exactly this case of several consumers reading a queue-like table. Whether it sustains 20,000 jobs per second depends on hardware, row size and index maintenance, so measure it. A Redis sorted set scored by fire time gives O(log n) `ZADD` and `ZREM` for one member, and a range query for due jobs that costs O(log n + m) for m returned members. Both are reasonable starting points; the custom in-memory index earns its complexity only at the upper end of this load.',
    productionImplications:
      'Delayed-job systems fail in recognisable ways: a backlog after downtime that fires all at once and overloads downstream services (rate-limit the catch-up), jobs that fire twice after a failover (idempotency keys), memory growth from cancelled jobs that are never purged, and clock problems when the fire time comes from another machine. Monitor the lag between scheduled and actual firing time, the number of pending and overdue jobs, and the cancellation backlog.',
    misconceptions: [
      {
        claim: 'Cancelling a task in a heap-based scheduler frees its slot immediately.',
        correction:
          'Many implementations only mark it cancelled; it stays in the heap until it reaches the top or until removal is explicitly requested, which can accumulate memory under heavy cancellation.',
      },
      {
        claim: 'A timer per job in an in-process scheduler is a delayed-job system.',
        correction: 'It loses every pending job on restart and cannot be shared across nodes. Durable storage must be the source of truth.',
      },
    ],
    modelAnswer:
      'I would first separate the source of truth from the index. Every job is written to durable storage before I acknowledge it, and the in-memory structure only holds fire time and job id, so I can rebuild it on restart. Fifty million full job objects in memory would be many gigabytes, so payloads stay in storage.\n\nFor the index, the textbook answer is a min-heap on fire time plus a hash map from job id to job, which gives log n insert and pop, about twenty-six levels here. Cancellation is the problem with a heap: thirty percent of jobs are cancelled, so I would either keep an index of heap positions or do lazy deletion, flagging the job in the map and dropping it when it surfaces, with periodic purging so dead entries do not pile up for thirty days.\n\nSince one second of lateness is fine, I would actually prefer a hierarchical timing wheel: buckets per second, minute, hour and day, constant-time cancel, scheduling in a handful of steps (one per wheel), and jobs cascade into finer wheels as they approach. I would shard by job id across nodes, fire at least once, and require idempotent handlers. And before building any of this I would check whether a table indexed by fire time and polled with SKIP LOCKED, or a Redis sorted set, is good enough, because at twenty thousand per second it might be.',
    followUps: [
      {
        prompt: 'The service was down for 20 minutes. When it comes back, 24 million jobs are overdue. What happens, and what should happen?',
        difficulty: 'advanced',
        keyPoints: [
          'A naive design fires everything at once and overloads downstream services and itself',
          'Drain the backlog at a controlled rate, oldest first, while still firing new due jobs',
          'Some jobs lose their meaning when late (expired holds, stale reminders); define a per-type policy for late firing',
          'Expose overdue count and firing lag so operators can see the catch-up',
        ],
        modelAnswer:
          'If the design just pops everything due, it fires twenty-four million jobs as fast as it can and takes down the email provider, the payment service and probably itself. I would drain the backlog at a controlled rate, oldest first, while reserving capacity for jobs that become due now, so the backlog does not delay fresh work indefinitely. I would also ask per job type whether firing late still makes sense: an expired payment hold must still be released, but a reminder that is twenty minutes late might be fine, while one that is a day late should probably be dropped. Overdue count and firing lag are the metrics that show whether the catch-up is working.',
      },
      {
        prompt: 'How does a hierarchical timing wheel handle a job due in 17 days, and what is the cost of cascading?',
        difficulty: 'expert',
        keyPoints: [
          'The job is placed in the coarsest wheel whose span covers it, for example a bucket of the day wheel',
          'When that bucket\'s time arrives, its jobs are redistributed into the hour wheel, then the minute and second wheels',
          'Each job is moved at most once per level, so the amortized cost per job is O(number of levels)',
          'Cascading happens in bursts, which can cause latency spikes; spreading the redistribution or using a delay queue for wheel buckets (as Kafka does) smooths it',
        ],
        modelAnswer:
          'With wheels for seconds, minutes, hours and days, a job seventeen days out goes into the bucket of the day wheel that covers its day. When the ticker reaches that day, all jobs in the bucket are redistributed into the hour wheel by their hour, later into the minute wheel and finally into the second wheel, where they fire. Each job moves at most once per level, so the amortized cost is constant for a fixed number of levels. The catch is that a full day bucket is redistributed at once, which is a burst of work; you can spread it out, and Kafka avoids ticking through empty buckets by putting the buckets themselves into a delay queue ordered by expiry.',
      },
    ],
    prerequisites: ['Binary heaps', 'Hash maps', 'Durable storage and idempotency'],
    versions: [],
    references: [
      { title: 'George Varghese, Tony Lauck: Hashed and Hierarchical Timing Wheels', kind: 'paper', locator: 'Proceedings of the 11th ACM Symposium on Operating Systems Principles (SOSP), 1987' },
      { title: 'ScheduledThreadPoolExecutor (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ScheduledThreadPoolExecutor.html', kind: 'official', locator: 'Class description (cancelled tasks) and setRemoveOnCancelPolicy' },
      { title: 'Netty: HashedWheelTimer (API documentation)', url: 'https://netty.io/4.1/api/io/netty/util/HashedWheelTimer.html', kind: 'official', locator: 'Class description (tick duration and precision)' },
      { title: 'Apache Kafka source: TimingWheel (server-common, util/timer)', url: 'https://github.com/apache/kafka/blob/4.0/server-common/src/main/java/org/apache/kafka/server/util/timer/TimingWheel.java', kind: 'official', locator: 'Class comment: overflow wheels, reinsertion of expired buckets, O(1) delete and O(m) insert' },
      { title: 'PostgreSQL 17: SELECT, The Locking Clause', url: 'https://www.postgresql.org/docs/17/sql-select.html#SQL-FOR-UPDATE-SHARE', kind: 'official', locator: 'SKIP LOCKED' },
      { title: 'Redis command reference: ZADD', url: 'https://redis.io/docs/latest/commands/zadd/', kind: 'official', locator: 'Complexity: O(log(N)) for each item added; ZREM is O(M*log(N)) and ZRANGE is O(log(N)+M)' },
    ],
    estimatedSeconds: 600,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'references', 'explanation', 'rubric'], limitations: 'Wheel and heap claims read against Kafka and Netty sources, Java 21 and PostgreSQL docs; the Varghese and Lauck paper was not read, and queue throughput was not measured. Judgement on alternatives was read for balance.', fingerprint: '3d06194e6f616ad1' },
  },
  {
    id: 'algorithms-structures-011',
    tags: ['array', 'contiguous-memory', 'random-access', 'insertion-cost'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'Why indexing is cheap and middle insertion is not',
    prompt:
      'An array of 4-byte integers is stored in one contiguous block of memory that starts at address `A`. The block has capacity for more than 1,000,000 elements and currently holds 1,000,000, with spare room after the last one. Which explanation of its costs is correct?',
    options: [
      {
        id: 'address-arithmetic',
        text: 'Element `i` is at address `A + 4 * i`, so reading it is one multiplication and one addition whatever the length. Inserting at index 10 keeps the elements contiguous and in order only by moving every later element one slot, which is linear in the number of elements after it.',
        rationale:
          'Correct. Equal-sized elements in one block make the address a formula in `i`. The same layout forbids gaps, so an insertion in the middle has to shift the elements behind it.',
      },
      {
        id: 'index-table',
        text: 'The runtime keeps a table of element positions, so lookup by index is a constant-time table read. Inserting in the middle is linear because the whole table must then be rebuilt.',
        rationale:
          'Arrays need no position table: the position follows from the start address, the index and the element size. The cost of insertion comes from moving the elements themselves.',
      },
      {
        id: 'realloc',
        text: 'Reading by index is constant time because the block is contiguous. Inserting in the middle is linear because a new, larger block has to be allocated and all elements copied into it on every insertion.',
        rationale:
          'The first half is right, the second is not: with spare room at the end no new block is needed, and the insertion still costs linear time because the later elements are shifted. Reallocation only happens when the block is full.',
      },
      {
        id: 'search',
        text: 'Reading by index is O(log n) because the element is located by a binary search over positions. Inserting in the middle is O(log n) as well, because only the half of the array behind the position needs to be searched.',
        rationale:
          'Binary search needs no work for index access, since the index already identifies the element, and it has nothing to do with moving elements. Both statements are wrong.',
      },
      {
        id: 'pointers',
        text: 'Each element holds the address of the next one, so reading element `i` takes constant time by following a stored shortcut, while inserting in the middle is linear because every pointer behind the new element must be updated.',
        rationale:
          'This describes a linked structure, where reaching element `i` takes `i` pointer hops. An array has no per-element pointers and gets constant-time access from its contiguous layout.',
      },
    ],
    answer: 'address-arithmetic',
    explanation:
      'An array is a block of equally sized elements laid out one after another. Because every element has the same size and there are no gaps, the address of element `i` is `start + size * i`. That is one multiplication and one addition, independent of how many elements the array holds, so reading or writing by index takes **constant time**.\n\nThe same property makes middle insertion and removal expensive. To insert at index `k` while keeping the elements contiguous and in order, the elements at indexes `k` to the end must each move one slot to the right. That is up to n - k element moves: **linear time**. Removing from the middle shifts the other way to close the gap. Inserting or removing at the end moves nothing, which is why appending is cheap.\n\nA fixed size means the block has no room to grow in place. Resizable lists such as `ArrayList` allocate a larger block and copy when they are full, but the shifting cost for a middle insertion exists even when there is spare capacity.',
    productionImplications:
      'Array-backed collections are fast for reading and appending and slow for repeated insertion at the front or in the middle: building a 100,000 element list by inserting each new element at index 0 moves billions of elements in total. Contiguous layout also gives good cache behaviour when scanning. When a workload edits the middle constantly, consider building the data in a different order, using a deque if the edits are at the ends, or batching changes and rebuilding.',
    misconceptions: [
      {
        claim: 'Inserting into an array is slow because the array has to be reallocated each time.',
        correction:
          'Reallocation happens only when the block is full. Inserting in the middle is linear even with spare capacity, because later elements must shift to keep the block contiguous.',
      },
      {
        claim: 'Access by index must search for the element, so it is O(log n) or O(n).',
        correction:
          'The position is computed from the start address, the index and the element size, in constant time.',
      },
    ],
    modelAnswer:
      'An array stores equally sized elements back to back in one block, so element i lives at the start address plus i times the element size. That is a single calculation, so access by index is constant time whatever the length. The same layout is why the middle is expensive: there can be no gap, so inserting at position k moves every element from k to the end one slot over, and removing moves them back. That is linear, and it holds even with spare capacity. Appending at the end moves nothing, so it is cheap, and reallocation only comes into play when the array is full.',
    followUps: [
      {
        prompt:
          'How many element moves does inserting 10,000 elements one by one at index 0 of an initially empty array-backed list cost in total?',
        difficulty: 'intermediate',
        keyPoints: [
          'The k-th insertion moves k - 1 elements, so the total is 0 + 1 + ... + 9,999, about 50 million moves',
          'That is quadratic in the number of insertions',
          'Appending and reversing once, or using a deque, avoids it',
        ],
      },
      {
        prompt: 'When would a linked list beat an array for middle insertion in practice?',
        difficulty: 'advanced',
        keyPoints: [
          'Only if you already hold a reference to the position; finding it by index costs a linear walk',
          'Per-node allocation and poor cache locality often make arrays faster up to large sizes',
          'Measure with realistic sizes before choosing',
        ],
      },
    ],
    prerequisites: ['Memory addresses', 'Big O notation'],
    versions: [],
    references: [
      {
        title: 'ArrayList (Java SE 21 API): resizable-array implementation, constant-time positional access',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/ArrayList.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: 'a5fc2ddb1fffec3f',
      limitations:
        'Checked against the ArrayList Javadoc, and the arithmetic was recomputed. Address arithmetic and element shifting are the standard model without a cited source. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'algorithms-structures-012',
    tags: ['hash-function', 'collisions', 'determinism', 'pigeonhole'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'What a hash function must provide for a hash table',
    prompt:
      'A team writes a non-cryptographic hash function for an in-memory hash table whose keys are customer reference strings of varying length, and the table index is derived from a 32-bit hash value. **Select all statements that are true about a hash function used for a hash table like this.**',
    options: [
      {
        id: 'deterministic',
        text: 'Equal keys always produce the same hash value while the table is in use.',
        rationale:
          'Correct. A lookup must compute the same value as the insert did, or it would search the wrong bucket and miss the entry.',
      },
      {
        id: 'fixed-range',
        text: 'The output has a fixed size, here 32 bits, however long the key is.',
        rationale:
          'Correct. A fixed range lets the value be reduced to an index into an array of buckets in constant time.',
      },
      {
        id: 'spread',
        text: 'Typical keys are spread roughly evenly over the output range.',
        rationale:
          'Correct. Clustering sends many keys to few buckets and turns constant-time operations into long scans.',
      },
      {
        id: 'collisions',
        text: 'Distinct keys will unavoidably sometimes share a hash value, because there are more possible keys than output values.',
        rationale:
          'Correct. This is the pigeonhole principle: strings of any length cannot all map to different values among 2^32. The table must therefore handle collisions.',
      },
      {
        id: 'injective',
        text: 'Different keys must always produce different hash values, otherwise the table gives wrong answers.',
        rationale:
          'No hash function with a fixed range can promise that for unbounded keys. A table stays correct under collisions because it compares the keys themselves after finding the bucket.',
      },
      {
        id: 'one-way',
        text: 'It must be a one-way function, so that the key cannot be recovered from the hash value.',
        rationale:
          'That is a requirement of cryptographic hashes. A hash table never needs to hide the key, and a fast, simple function is preferred.',
      },
      {
        id: 'same-width',
        text: 'The output must be at least as long as the key, so that no information is lost.',
        rationale:
          'Hashing deliberately maps long keys to a short value and loses information. Equality is then decided by comparing the keys.',
      },
    ],
    answer: ['deterministic', 'fixed-range', 'spread', 'collisions'],
    explanation:
      'A hash function used for data structures maps a key of any size to an integer in a fixed range. Four statements about it are true:\n\n- **Deterministic.** Equal keys give equal hash values. Java states this as part of the `hashCode` contract: equal objects must have equal hash codes, and the value must be consistent during one execution of the program.\n- **Fixed-range output.** A bounded integer can be reduced to a bucket index.\n- **Even spread.** The values for typical keys should be spread over the range, since lookup is constant-time only if the function disperses the keys properly among the buckets.\n- **Collisions are unavoidable.** With more possible keys than hash values, some different keys must share a value. The Java contract states that unequal objects are *not* required to have distinct hash codes.\n\nThe wrong options mistake a hash table hash for something else: being injective is impossible, one-way is a cryptographic property, and keeping all information contradicts the point of mapping to a small range.',
    productionImplications:
      'Because collisions are normal, the table always compares keys after finding the bucket, and a poorly spreading function (for example one that uses only the first characters of a key) degrades performance rather than correctness. Do not use a hash value as an identifier or for equality: two different keys can collide, and many hash functions are only stable within one process, so do not persist them either.',
    misconceptions: [
      {
        claim: 'A good hash function never produces collisions.',
        correction:
          'With a finite output range and an unbounded key space, collisions are guaranteed to exist. Quality means spreading keys evenly, so collisions are rare in practice, not absent.',
      },
      {
        claim: 'A hash table needs a cryptographic hash.',
        correction:
          'It needs a fast, deterministic, evenly spreading function. Cryptographic strength is for integrity or security, not for bucket selection.',
      },
    ],
    modelAnswer:
      'For a hash table I need the function to be deterministic, so equal keys always land in the same bucket, and to produce a fixed-range output such as 32 bits that I can reduce to a bucket index. It should spread typical keys evenly, because clustering turns constant-time lookups into long scans. And I have to accept collisions: there are more possible keys than hash values, so distinct keys must sometimes share one, and the table copes by comparing keys inside the bucket. It does not need to be one-way or collision-free; those are cryptographic hash concerns.',
    followUps: [
      {
        prompt: 'The hash function uses only the first four characters of the key. What goes wrong?',
        difficulty: 'intermediate',
        keyPoints: [
          'Keys with a common prefix, such as reference numbers that all start the same way, collide in one bucket',
          'Lookups degrade towards a linear scan of that bucket, though results stay correct',
          'Use every part of the key that distinguishes entries',
        ],
      },
      {
        prompt: 'Is it safe to store the hash value in a database and compare it later?',
        difficulty: 'advanced',
        keyPoints: [
          'Only if the function is specified and stable across versions and runtimes',
          'Some runtimes seed hashes per process, so values differ between runs',
          'Collisions mean equal hashes do not prove equal keys',
        ],
      },
    ],
    prerequisites: ['Hash table basics'],
    versions: [],
    references: [
      {
        title: 'Object.hashCode (Java SE 21 API): the general contract',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Object.html#hashCode()',
        kind: 'official',
      },
      {
        title:
          'HashMap (Java SE 21 API): constant-time performance assumes the hash function disperses elements properly',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/HashMap.html',
        kind: 'official',
      },
      {
        title: 'Python command line and environment: PYTHONHASHSEED (str and bytes hashes are randomly seeded by default)',
        url: 'https://docs.python.org/3/using/cmdline.html#envvar-PYTHONHASHSEED',
        kind: 'official',
      },
    ],
    estimatedSeconds: 100,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: '62ef91035b261506',
      limitations:
        'Checked against the Object.hashCode and HashMap Javadoc and the Python documentation of PYTHONHASHSEED. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'algorithms-structures-013',
    tags: ['hash-table', 'bucket', 'collision', 'chaining', 'open-addressing'],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'The vocabulary of a hash table',
    prompt:
      'A hash table stores its entries in an array and uses the hash of each key to choose where an entry goes. Match each term with its meaning in that structure. One entry on the right is not used.',
    left: [
      { id: 'bucket', text: 'Bucket' },
      { id: 'collision', text: 'Collision' },
      { id: 'chaining', text: 'Chaining' },
      { id: 'open-addressing', text: 'Open addressing' },
    ],
    right: [
      {
        id: 'slot',
        text: "A position in the table's array, chosen from the hash of the key, where an entry with that hash index is stored or first looked for",
      },
      { id: 'same-bucket', text: 'Two different keys whose hashes lead to the same bucket' },
      {
        id: 'list-per-bucket',
        text: 'Entries that share a bucket are kept together in a list or tree attached to that bucket',
      },
      {
        id: 'probe',
        text: 'An entry that finds its bucket occupied is stored in another slot of the array itself, found by a probe sequence',
      },
      { id: 'load', text: 'The ratio of stored entries to buckets that triggers the table to grow' },
    ],
    pairs: {
      bucket: 'slot',
      collision: 'same-bucket',
      chaining: 'list-per-bucket',
      'open-addressing': 'probe',
    },
    explanation:
      "In the standard model, a hash table is an **array of buckets**. To store or find a key, the table hashes the key and reduces the value to an index in the array. That slot is the key's **bucket**.\n\nA **collision** happens when two different keys lead to the same bucket. Collisions cannot be prevented, because there are far more possible keys than buckets, so every hash table needs a resolution strategy. There are two standard ones:\n\n- **Chaining** keeps all entries of a bucket together in a small collection attached to it, usually a linked list.\n- **Open addressing** keeps every entry in the array itself. If the bucket is occupied, the table tries other slots in a defined probe sequence, for example the next slot (linear probing).\n\nThe unused entry, the ratio of entries to buckets, is the **load factor**. It is a related idea: it decides when the table grows, but it does not define a bucket, a collision or how collisions are resolved.",
    productionImplications:
      'The two strategies behave differently under load. Chaining degrades gradually as chains grow, and a table can hold more entries than buckets. Open addressing needs free slots to work, so tables are kept well below full and performance falls sharply as they fill. Knowing this explains why presizing a table and a good hash function matter, and why many keys with the same hash value make lookups slow in either design.',
    misconceptions: [
      {
        claim: 'A collision means two equal keys were stored twice.',
        correction:
          'A collision is two different keys that land in the same bucket. Equal keys replace each other or are found as the same entry.',
      },
      {
        claim: 'Chaining and open addressing are two names for the same technique.',
        correction:
          'Chaining stores colliding entries outside the main array structure in a per-bucket collection. Open addressing stores all entries in the array itself and moves to other slots on collision.',
      },
    ],
    modelAnswer:
      "A hash table is an array of buckets. I hash the key, reduce the value to an array index, and that slot is the key's bucket. A collision is two different keys that map to the same bucket, which is unavoidable because there are more keys than buckets. There are two standard resolutions. With chaining, every bucket holds a list of its entries. With open addressing, an entry whose bucket is taken goes to another slot in the same array, found by probing. Load factor is related, but it only says when to grow the table.",
    followUps: [
      {
        prompt: 'What happens to lookup cost in each design as the table fills up?',
        difficulty: 'intermediate',
        keyPoints: [
          'Chaining: chains lengthen in proportion to load, so cost rises roughly linearly with load factor',
          'Open addressing: probe sequences lengthen sharply as the array approaches full, so the load limit is kept low',
          'Both are fixed by growing the table and rehashing',
        ],
      },
      {
        prompt: 'How is deletion different in open addressing?',
        difficulty: 'advanced',
        keyPoints: [
          'Emptying a slot can break a probe sequence that passed through it, so later keys become unreachable',
          'Implementations mark a deleted slot with a tombstone and clean up when rehashing',
          'Chaining simply removes the entry from its list',
        ],
      },
    ],
    prerequisites: ['Arrays', 'Hash functions'],
    versions: [],
    references: [
      {
        title: 'HashMap (Java SE 21 API): capacity as number of buckets, load factor and rehashing (chaining and open addressing are not covered by this page)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/HashMap.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: 'd38e1661b8795a9c',
      limitations:
        'Buckets, load factor and rehashing checked against the HashMap Javadoc. Chaining, open addressing and tombstones are the standard model without a cited source. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'algorithms-structures-014',
    tags: ['binary-search-tree', 'tree-height', 'degenerate-tree', 'ordering-invariant', 'lookup-cost'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'Lookup cost in a binary search tree',
    prompt:
      'A small in-memory index stores orders in a plain binary search tree (no balancing) keyed by order number. Orders are inserted in the order they arrive, with increasing numbers, and the index now holds one million of them. Which statement about the tree and the cost of a lookup is correct?',
    options: [
      {
        id: 'chain-linear',
        text: 'Left subtrees hold smaller keys, right ones larger, so a lookup costs the tree height. Increasing inserts all go right, so the tree is a chain and lookups are linear.',
        rationale:
          'Correct. The invariant lets a lookup discard one subtree at each node, so the work is the length of one root-to-node path. Height is logarithmic only when the tree is balanced, and sorted inserts into a plain tree give the worst case.',
      },
      {
        id: 'always-log',
        text: 'A lookup costs about 20 comparisons, because each comparison halves the remaining keys in any binary search tree, whatever the insertion order is.',
        rationale:
          'The halving holds only for a balanced tree. In a plain tree filled in sorted order each comparison removes a single key, not half of them.',
      },
      {
        id: 'auto-balance',
        text: 'The tree rebalances itself as keys arrive, because the ordering invariant forces nodes to spread out evenly, so lookups stay logarithmic.',
        rationale:
          'The ordering invariant says nothing about the shape. Only self-balancing variants such as red-black trees restructure themselves, and a plain tree keeps whatever shape the insertion order produces.',
      },
      {
        id: 'local-only',
        text: 'The invariant relates a node only to its direct children, so a lookup may have to search both subtrees at many levels.',
        rationale:
          'The invariant covers whole subtrees: all keys on the left are smaller and all on the right larger. That is why one comparison can safely discard one entire side.',
      },
      {
        id: 'traversal',
        text: 'A lookup needs an in-order traversal of the tree, so it costs time proportional to the number of keys even when the tree is balanced.',
        rationale:
          'Traversal visits every node, and a lookup does not. It descends one path and stops when it finds the key or reaches an empty child.',
      },
    ],
    answer: 'chain-linear',
    explanation:
      'A binary search tree stores each key in a node with up to two children, and keeps one **ordering invariant**: all keys in the left subtree are smaller than the key of the node, and all keys in the right subtree are larger. To find a key, compare it with the root and go left or right, discarding the other subtree, and repeat. A lookup therefore visits one path from the root, and its cost is proportional to the **height** of the tree.\n\nIf the tree is balanced, its height is about log2 of the number of keys, so a million keys need about 20 steps. If keys arrive in increasing order into a plain tree, each new key is larger than all earlier ones and becomes the right child of the last node. The tree is a linked list of height one million and lookups take up to a million steps. The ordering invariant says nothing about the height, so a self-balancing variant, such as the red-black tree used by Java TreeMap, rotates nodes on insertion to keep the height logarithmic.',
    productionImplications:
      'Do not write or accept a plain unbalanced tree for keys that can arrive in sorted order, such as timestamps and sequence numbers. Use a standard library sorted map such as TreeMap, which documents guaranteed log(n) get, put and remove, and treat O(log n) as a property of the balancing, not of the word tree. Inputs that are almost sorted, or an attacker choosing the keys, can degrade a naive tree.',
    misconceptions: [
      {
        claim: 'A binary search tree always has O(log n) lookups.',
        correction:
          'Lookup costs O(h) for height h. Only balanced trees have h close to log n, and a plain tree built from sorted input is a chain with h equal to n.',
      },
      {
        claim: 'The ordering invariant only relates a node to its two children.',
        correction:
          'It applies to every key in the left and right subtrees. This is what allows a lookup to skip a whole subtree with one comparison.',
      },
    ],
    modelAnswer:
      'In a binary search tree, everything in a node left subtree is smaller than the node and everything in the right subtree is larger. A lookup compares and goes one way, so its cost is proportional to the height. For a balanced tree that is logarithmic, about 20 steps for a million keys. But if keys arrive in increasing order into a plain tree, each one goes to the right, the tree degenerates into a list and a lookup is linear. That is why real implementations such as Java TreeMap use a self-balancing red-black tree.',
    followUps: [
      {
        prompt: 'How do self-balancing trees keep the height logarithmic, and what does it cost?',
        difficulty: 'intermediate',
        keyPoints: [
          'They restructure the tree with rotations during insert and delete so the height stays within a constant factor of log n',
          'Insert, delete and lookup are all O(log n) in the worst case',
          'The cost is more complex code and some extra work and bookkeeping on each update',
        ],
      },
    ],
    prerequisites: ['Big O notation', 'Recursion', 'Trees'],
    versions: [],
    references: [
      {
        title: 'TreeMap (Java SE 21 API): red-black tree and log(n) cost of get, put and remove',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/TreeMap.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: '59e96eebfedd6dc4',
      limitations:
        'Checked against the TreeMap Javadoc. Degenerate trees on sorted input are the standard model. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'algorithms-structures-015',
    tags: ['sorted-map', 'treemap', 'range-query', 'b-tree', 'hash-table'],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'What an ordered structure offers that a hash table does not',
    prompt:
      'Match each need with the structure and the feature that serves it. One entry on the right is not used.',
    left: [
      { id: 'range', text: 'Return all orders placed between two dates, in date order' },
      { id: 'nearest', text: 'Find the latest price change that started on or before a given date' },
      { id: 'disk', text: 'Keep an index of billions of keys on disk, so that a lookup reads few pages' },
      { id: 'exact', text: 'Find one session by its exact token, with no ordering needed' },
    ],
    right: [
      { id: 'r-range', text: 'A sorted map such as Java TreeMap: subMap returns a view of the entries in a key range, iterated in key order.' },
      { id: 'r-nearest', text: 'A sorted map such as Java TreeMap: floorKey returns the greatest key less than or equal to the given key.' },
      { id: 'r-btree', text: 'A B-tree: each node holds many keys, so the tree is shallow and a lookup touches few pages.' },
      { id: 'r-hash', text: 'A hash table: expected constant-time lookup of an exact key, with no order.' },
      { id: 'r-bin', text: 'A binary tree with one key per node stored on disk: the fewest page reads because each node is small.' },
    ],
    pairs: { range: 'r-range', nearest: 'r-nearest', disk: 'r-btree', exact: 'r-hash' },
    explanation:
      'A hash table finds an exact key quickly but scatters keys by hash, so it keeps no order. An ordered structure, a balanced search tree such as the red-black tree behind Java TreeMap, keeps keys sorted, and that gives three things a hash table cannot: **range queries** (subMap, headMap, tailMap return views of the entries in a range), **ordered iteration** and **nearest-key lookups** (floorKey returns the greatest key at or below the given key, ceilingKey the least key at or above it). The TreeMap Javadoc guarantees log(n) cost for containsKey, get, put and remove and states no cost for floorKey or subMap; in a balanced tree they are a logarithmic descent (standard model, not stated on that page). For exact lookups only, a hash table is simpler and usually faster.\n\nDatabases keep indexes on disk, where the cost is the number of pages read. A balanced binary tree has two children per node, so a billion keys would need around 30 levels, and each level could be a separate page read. A **B-tree** puts many keys in each node, one node per page, so the tree has few levels. PostgreSQL B-tree indexes are multi-level trees of pages, and the documentation says they handle equality and range queries and can retrieve data in sorted order, while hash indexes handle only simple equality comparisons. The one-key-per-node binary tree on disk is the unused entry: it would need the most page reads.',
    productionImplications:
      'Choose the structure by the queries you need. Use a hash map for exact lookups and a sorted map when you need ranges, sorted output or the nearest key, such as effective-dated rates or time windows. In databases, a B-tree index serves equality, range and sorted retrieval on the indexed column, and a hash index serves only equality. The page-oriented design is also why index column order and key size matter, since smaller keys mean more keys per page and fewer levels (the standard model; the PostgreSQL page does not state a fan-out).',
    misconceptions: [
      {
        claim: 'A hash table can answer a range query if you iterate its keys.',
        correction:
          'It has no order, so a range query means scanning every entry and filtering, which costs time proportional to the whole table instead of the size of the range plus a logarithmic search.',
      },
      {
        claim: 'Databases use binary trees for indexes because they are the simplest search trees.',
        correction:
          'Disk access is by page, and a binary node holds one key, so the tree would be deep. B-trees fill each page with many keys to keep the number of page reads small.',
      },
    ],
    modelAnswer:
      'A hash table gives me exact lookup but no order. A sorted map such as TreeMap keeps keys ordered, so I get range queries with subMap, ordered iteration and nearest-key lookups like floorKey, typically at logarithmic cost in a balanced tree. For databases the cost that matters is page reads, so they use B-trees: many keys per node, one node per page, a very shallow tree, instead of a binary tree that would be deep and read a page per level.',
    followUps: [
      {
        prompt: 'A billing service must find the tax rate in force on any date from a schedule of start dates. Which structure do you use and why?',
        difficulty: 'intermediate',
        keyPoints: [
          'A sorted map keyed by start date, with floorEntry or floorKey for the greatest start date at or before the given date',
          'A hash map cannot answer this without scanning, because the date asked for is rarely an existing key',
          'Handle the case of no entry, where the lookup returns null',
        ],
      },
    ],
    prerequisites: ['Hash tables', 'Binary search trees', 'Database indexes'],
    versions: [],
    references: [
      {
        title: 'TreeMap (Java SE 21 API): subMap, floorKey, ceilingKey, headMap, tailMap',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/TreeMap.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL 16 documentation: Index Types (B-tree and Hash)',
        url: 'https://www.postgresql.org/docs/16/indexes-types.html',
        kind: 'official',
        locator: 'Sections 11.2.1 and 11.2.2',
      },
      {
        title: 'PostgreSQL 16 documentation: B-Tree Structure',
        url: 'https://www.postgresql.org/docs/16/btree-implementation.html',
        kind: 'official',
        locator: 'Section 67.4.1 (the page does not state the fan-out; many keys per page is the standard model)',
      },
    ],
    estimatedSeconds: 100,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: 'd438239bd6a27140',
      limitations:
        'Checked against the TreeMap Javadoc and the PostgreSQL 16 pages on index types and the B-tree implementation. B-tree fan-out and the cost of floorKey and subMap are the standard model without a cited source. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'algorithms-structures-016',
    tags: ['deque', 'stack', 'queue', 'arraydeque', 'lifo', 'fifo'],
    difficulty: 'foundational',
    format: 'predict-output',
    interaction: 'single',
    title: 'One ArrayDeque used through its stack and queue methods',
    prompt: 'A tokenizer buffer is an `ArrayDeque` that is used through both its stack methods and its queue methods. What does this program print? The five lines are shown in order.',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          import java.util.ArrayDeque;
          import java.util.Deque;

          public class Main {
              public static void main(String[] args) {
                  Deque<String> d = new ArrayDeque<>();
                  d.push("a");
                  d.push("b");
                  d.addLast("c");
                  d.offer("d");
                  System.out.println(d);
                  System.out.println(d.pop());
                  System.out.println(d.pollLast());
                  System.out.println(d.peek());
                  System.out.println(d);
              }
          }
        `,
        expectedOutput: '[b, a, c, d]\nb\nd\na\n[a, c]\n',
      },
    ],
    options: [
      {
        id: 'push-front',
        text: '`[b, a, c, d]`, `b`, `d`, `a`, `[a, c]`',
        rationale:
          'Correct. `push` is `addFirst`, so "b" ends up in front of "a". `addLast` and `offer` append at the tail. `pop` removes the head ("b"), `pollLast` removes the tail ("d") and `peek` reads the head ("a").',
      },
      {
        id: 'push-tail',
        text: '`[a, b, c, d]`, `d`, `c`, `a`, `[a, b]`',
        rationale:
          'This treats `push` as an append at the tail, like `List.add`, and `pop` as removing the tail. A deque used as a stack works at the head: `push` is `addFirst` and `pop` is `removeFirst`.',
      },
      {
        id: 'peek-tail',
        text: '`[b, a, c, d]`, `b`, `d`, `c`, `[a, c]`',
        rationale:
          'The first three lines are right, but `peek` reads the head of the deque, the same end that `pop` uses. After the two removals the head is "a", not the tail "c".',
      },
      {
        id: 'pop-oldest',
        text: '`[b, a, c, d]`, `a`, `d`, `b`, `[b, c]`',
        rationale:
          'This reads `pop` as "remove the element pushed first". A stack removes the most recently pushed element, and because `push` inserts at the head, that element is "b", the first in the printed order.',
      },
    ],
    answer: 'push-front',
    explanation:
      'A **deque** (double-ended queue) can be changed at both ends. `ArrayDeque` names the ends **first** (head) and **last** (tail), and `toString` prints from first to last. The stack methods work at the head: `push(x)` is `addFirst(x)` and `pop()` is `removeFirst()`, so the most recently pushed element is the first one. The queue methods add at the tail and remove at the head: `offer(x)` is `addLast(x)` and `poll()` is `pollFirst()`. `peek()` reads the head.\n\nTrace of the five lines. `push("a")` gives `[a]`. `push("b")` puts "b" in front: `[b, a]`. `addLast("c")` gives `[b, a, c]` and `offer("d")` gives `[b, a, c, d]`, which is the first line. `pop()` removes and prints the head "b", leaving `[a, c, d]`. `pollLast()` removes and prints the tail "d", leaving `[a, c]`. `peek()` prints the head "a" without removing it, and the last line is `[a, c]`.\n\nA stack is **last in, first out** and a queue is **first in, first out**; a deque implements both because it can add and remove at either end.',
    productionImplications:
      'Use `ArrayDeque` for stacks and queues in Java: its documentation says it is likely to be faster than `Stack` as a stack and faster than `LinkedList` as a queue, and most of its operations run in amortized constant time. Pick one set of methods per use and name the variable after the role (`Deque<Node> stack`), because mixing stack and queue methods on one object is how a breadth-first search silently becomes depth-first. `ArrayDeque` rejects `null` elements.',
    misconceptions: [
      {
        claim: '`push` adds an element at the end of the collection, as `List.add` does.',
        correction: 'On a `Deque`, `push` is `addFirst`. The printed order of an `ArrayDeque` runs from head to tail, so a pushed element appears first.',
      },
      {
        claim: 'A stack and a queue need different classes.',
        correction: 'Both are disciplines over the ends of a sequence. A deque supports both, and the choice of methods decides whether it behaves as LIFO or FIFO.',
      },
    ],
    modelAnswer:
      'I think in terms of the two ends. Push is add-first and pop is remove-first, so the stack lives at the head. Offer and addLast go to the tail, pollLast takes from the tail, and peek looks at the head. So the deque prints b, a, c, d. Pop gives b, pollLast gives d, peek gives a and what remains is a, c.',
    followUps: [
      {
        prompt: 'A breadth-first search written with an `ArrayDeque` returns longer paths than it should. What is the first thing you check?',
        difficulty: 'intermediate',
        keyPoints: [
          'Whether elements are added at one end and removed from the other: `offer` with `poll`, not `push` with `poll` or `offer` with `pollLast`',
          'Using the stack methods turns the frontier into a stack, which is depth-first search',
          'The visited marking is then correct but the first path found is not the shortest',
        ],
      },
    ],
    prerequisites: ['Stacks', 'Queues', 'Arrays'],
    versions: [],
    references: [
      { title: 'ArrayDeque (Java SE 17 API)', url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/ArrayDeque.html', kind: 'official' },
      { title: 'NIST Dictionary of Algorithms and Data Structures: deque', url: 'https://xlinux.nist.gov/dads/HTML/deque.html', kind: 'article' },
    ],
    estimatedSeconds: 75,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'claims', 'executed'],
      limitations:
        'Checked: output of the program run on JDK 17.0.15; ArrayDeque method equivalences, null rejection and speed claims against the Java 17 Javadoc. Not verified: the BFS follow-up is judgement; NIST deque page not fetched.',
      fingerprint: '8b4a47246d5e2919',
    },
  },
  {
    id: 'algorithms-structures-017',
    tags: ['linked-list', 'pointer-manipulation', 'reversal', 'singly-linked-list'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'Reversing a singly linked list in place',
    prompt:
      'A job chain is stored as a singly linked list of three nodes holding 1, 2 and 3, and `reverse` is meant to reverse it in place. What does this program print? The two lines are shown in order.',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        code: code`
          class Node:
              def __init__(self, value, next=None):
                  self.value = value
                  self.next = next


          def build(values):
              head = None
              for v in reversed(values):
                  head = Node(v, head)
              return head


          def to_list(head):
              out = []
              while head:
                  out.append(head.value)
                  head = head.next
              return out


          def reverse(head):
              prev = None
              node = head
              while node:
                  node.next = prev
                  prev = node
                  node = node.next
              return prev


          head = build([1, 2, 3])
          print(to_list(reverse(head)))
          print(to_list(head))
        `,
        expectedOutput: '[1]\n[1]\n',
      },
    ],
    options: [
      {
        id: 'lost-nodes',
        text: '`[1]` and then `[1]`',
        rationale:
          'Correct. `node.next = prev` overwrites the only link to the rest of the list before it was saved, so `node = node.next` moves back to `prev` (None) and the loop ends after one node. Nodes 2 and 3 are unreachable, and the old head, node 1, now points to nothing.',
      },
      {
        id: 'reversed',
        text: '`[3, 2, 1]` and then `[1]`',
        rationale:
          'This is what a correct reversal prints: the new head is the old tail, and the old head now ends the list. The code here does not do that, because it loses the rest of the list on the first iteration.',
      },
      {
        id: 'untouched',
        text: '`[3, 2, 1]` and then `[1, 2, 3]`',
        rationale:
          'The reversal changes the nodes themselves, not a copy. After `reverse`, `head` still refers to node 1, whose `next` has been rewritten, so the second line cannot be the original list.',
      },
      {
        id: 'infinite',
        text: 'It never finishes, because the loop keeps following links in a cycle',
        rationale:
          'No cycle is created. The first assignment sets the next link of node 1 to None, and the update `node = node.next` then gives None, which ends the loop.',
      },
    ],
    answer: 'lost-nodes',
    explanation:
      'In a singly linked list each node holds a value and one reference to the next node, so the only way to reach the rest of the list is through that reference. Reversing in place means redirecting every `next` reference, and the order of the assignments matters: the old link must be saved **before** it is overwritten.\n\nIn the loop above, `node.next = prev` runs first, destroying the old link. `prev = node` then moves `prev` forward, and `node = node.next` reads the link just written, which is the previous node, `None` on the first iteration. The loop stops after one pass, returns node 1, and nodes 2 and 3 can no longer be reached from anywhere (they would be garbage collected).\n\nThe correct body saves first: `nxt = node.next`, then `node.next = prev`, `prev = node`, `node = nxt`. It does O(n) steps and O(1) extra memory, because it only rewires links. The same save-before-overwrite discipline applies to inserting and deleting a node, where updating one link too early loses the tail.',
    productionImplications:
      'Hand-written linked structures appear in LRU caches, free lists and queues. Their typical bugs are lost tails (a link overwritten before it was saved), a missing update of the `prev` link in a doubly linked list, and cycles that make a traversal loop forever. Cover them with tests on lists of length 0, 1 and 2, and prefer the standard library implementation (`LinkedHashMap`, `ArrayDeque`) over a hand-written list when one exists.',
    misconceptions: [
      {
        claim: 'Reversing a linked list needs a second list or an array to copy the values into.',
        correction: 'Three references (`prev`, `node` and a saved next) are enough: it rewires the links in O(n) time and O(1) extra memory.',
      },
      {
        claim: 'A node that is no longer referenced from the list is still reachable through its neighbours.',
        correction: 'A singly linked node knows only its successor. Once the link that pointed to it is overwritten, nothing refers to it and it is lost.',
      },
    ],
    modelAnswer:
      'It prints one-element lists twice. The loop overwrites node.next with prev before saving the old next, so when it then reads node.next it gets prev, which is None at first, and the loop stops after one node. Nodes two and three become unreachable and node one now points to nothing. The fix is to save the next node first, then rewire. A correct reversal is linear time and constant memory.',
    followUps: [
      {
        prompt: 'How would you detect that a linked list contains a cycle without extra memory?',
        difficulty: 'intermediate',
        keyPoints: [
          'Two references moving at different speeds: a slow one step at a time and a fast one two steps (Floyd cycle detection)',
          'If there is a cycle the fast reference eventually meets the slow one; otherwise it reaches the end',
          'O(n) time and O(1) memory, against O(n) memory for a hash set of visited nodes',
        ],
      },
    ],
    prerequisites: ['Linked lists', 'Python classes'],
    versions: [{ tech: 'Python', range: '3.x', note: 'Executed on Python 3.11.2.' }],
    references: [
      { title: 'NIST Dictionary of Algorithms and Data Structures: linked list', url: 'https://xlinux.nist.gov/dads/HTML/linkedList.html', kind: 'article' },
      { title: 'Introduction to Algorithms (Cormen, Leiserson, Rivest, Stein)', kind: 'book', locator: 'Chapter 10, Elementary Data Structures: linked lists' },
    ],
    estimatedSeconds: 100,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'claims', 'executed'],
      limitations:
        'Checked: both printed lines run on Python 3.11.2, the corrected body also run. Not verified: the Floyd cycle follow-up and the CLRS locator were not fetched.',
      fingerprint: 'f98368a85e2da057',
    },
  },
  {
    id: 'algorithms-structures-018',
    tags: ['graph', 'adjacency-list', 'adjacency-matrix', 'representation', 'sparse-graph'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'Storing a service dependency graph',
    prompt:
      'A platform team models 100,000 services and about 400,000 "calls" relationships between them as a directed graph. The main operations are listing the services that one service calls, and running a breadth-first search from one service. Memory is limited. Which representation fits, and what does it cost?',
    options: [
      {
        id: 'list',
        text: 'An adjacency list (a map from each service to the list of services it calls): O(V + E) memory, and listing the neighbours of a service costs the size of that list.',
        rationale:
          'Correct. The graph is sparse: 400,000 edges against 10 billion possible pairs. A list stores only the edges that exist, and a breadth-first search touches each service and each edge once, O(V + E).',
      },
      {
        id: 'matrix',
        text: 'An adjacency matrix with a row and a column per service: one cell per pair makes both "is there an edge" and "list the neighbours" constant time.',
        rationale:
          'The matrix has V squared cells, 10 billion here, and almost all are empty. Edge existence is O(1), but listing the neighbours means scanning a whole row of 100,000 cells, so a BFS costs O(V squared).',
      },
      {
        id: 'edge-list',
        text: 'A single flat list of (from, to) pairs: O(E) memory, and the neighbours of a service are found with a binary search.',
        rationale:
          'A flat list is compact, but the pairs are not sorted by source, so finding the neighbours of one service means scanning all 400,000 pairs. It is a fine format for storage and transport, not for traversal.',
      },
      {
        id: 'no-difference',
        text: 'Either one: a graph has the same cost in both forms, so the choice is a matter of code style.',
        rationale:
          'The costs differ by orders of magnitude here. A matrix needs O(V squared) memory regardless of the number of edges, and a list needs O(V + E).',
      },
    ],
    answer: 'list',
    explanation:
      'A **graph** is a set of vertices and a set of edges between them. Two standard representations store it:\n\n- **Adjacency list:** for each vertex, a list of its neighbours (and weights, if any). Memory is O(V + E). Listing the neighbours of a vertex costs the length of its list, and a check for one particular edge costs up to the same.\n- **Adjacency matrix:** a V by V table with one cell per ordered pair. Memory is O(V squared) however few edges exist. An edge check is O(1), but listing the neighbours costs O(V).\n\nHere V is 100,000 and E is 400,000, so the graph is sparse: on average each service calls four others. A matrix would need 10^10 cells, roughly 10 GB even at one byte per cell, to store 400,000 facts, and a breadth-first search would scan a full row per visited vertex. With adjacency lists a BFS visits each vertex once and each edge once, O(V + E), here about half a million steps. A matrix pays off for **dense** graphs (E close to V squared) or when constant-time edge checks dominate.',
    productionImplications:
      'Almost every graph in backend work is sparse: service calls, dependencies between jobs, followers, foreign-key relations. A map from id to a list or set of neighbours is the default, in memory or as an indexed edge table in a database. Choose a set of neighbours instead of a list when you need fast edge checks, and keep a reverse index when you also need incoming edges.',
    misconceptions: [
      {
        claim: 'An adjacency matrix is always faster, because an edge check is constant time.',
        correction: 'It makes one operation constant time at the price of O(V squared) memory and O(V) neighbour listing. Traversals need the neighbours, which a list gives in proportion to their number.',
      },
      {
        claim: 'The cost of a graph algorithm depends only on the number of vertices.',
        correction: 'Traversals are O(V + E) with lists. Both counts matter, and with a matrix the cost jumps to O(V squared).',
      },
    ],
    modelAnswer:
      'It is a sparse graph, four edges per vertex on average, so I would use adjacency lists: a map from service to the services it calls. Memory is V plus E, and a breadth-first search is V plus E too. A matrix would need ten billion cells for four hundred thousand edges and would scan a whole row per vertex. I would only choose a matrix for a dense graph or if I needed constant-time edge checks above all.',
    followUps: [
      {
        prompt: 'You also need to answer "who calls this service?" quickly. What do you add?',
        difficulty: 'intermediate',
        keyPoints: [
          'A second adjacency structure of reversed edges, built at the same time, costing another O(E) memory',
          'Without it the answer means scanning every list, O(V + E)',
          'In a database: an index on the target column of the edge table',
        ],
      },
    ],
    prerequisites: ['Big O notation', 'Arrays', 'Hash tables'],
    versions: [],
    references: [
      { title: 'Introduction to Algorithms (Cormen, Leiserson, Rivest, Stein)', kind: 'book', locator: 'Elementary Graph Algorithms: representations of graphs (Chapter 22 in the 3rd edition, 20 in the 4th)' },
    ],
    estimatedSeconds: 75,
    review: {
      status: 'reviewed',
      method: 'reasoning',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'claims'],
      limitations:
        'Checked: arithmetic by hand (10^10 cells, 400,000 edges, V+E steps) and the cost of each representation. Not verified: textbook locator (CLRS) not fetched; nothing executed.',
      fingerprint: 'a26d19e93feb32eb',
    },
  },
  {
    id: 'algorithms-structures-019',
    tags: ['balanced-tree', 'rotation', 'avl-tree', 'red-black-tree', 'tree-height'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'What a self-balancing search tree does on insert',
    prompt:
      'A plain binary search tree is replaced by a self-balancing one (AVL or red-black, as in Java `TreeMap`) in an index that receives keys in increasing order. Which statement about how it stays balanced and what that costs is correct?',
    options: [
      {
        id: 'rotations',
        text: 'After an insert it rotates a few nodes along the insertion path. A rotation changes a constant number of links and keeps the in-order key order, so insert, delete and lookup stay O(log n) in the worst case.',
        rationale:
          'Correct. A rotation lifts one node above its parent and moves one subtree across, which lowers the taller side without changing the order of the keys. Only O(log n) nodes on one path need checking, so the guarantee is worst case, not average.',
      },
      {
        id: 'resort',
        text: 'After an insert it re-sorts the affected keys and relinks the nodes, an O(n) step that is paid rarely, so inserts are O(log n) on average but O(n) in the worst case.',
        rationale:
          'The keys are already in order, and a rotation does not re-sort anything. The balancing work per insert is bounded by the height, so the worst case is logarithmic as well.',
      },
      {
        id: 'perfect',
        text: 'It keeps every leaf at exactly the same depth, which is why lookups take at most log2 of the number of keys comparisons.',
        rationale:
          'Perfect balance is too costly to maintain. AVL and red-black trees allow some slack, for example subtree heights that differ by one in an AVL tree, so the height stays within a constant factor of log2 n, not equal to it. (B-trees, by contrast, do keep all leaves at one depth.)',
      },
      {
        id: 'hash',
        text: 'It turns lookups into O(1) by hashing the key to a node, and uses the tree only to keep the keys sorted for iteration.',
        rationale:
          'A tree map does not hash. Lookup follows one root-to-node path, which is logarithmic in a balanced tree. Constant time belongs to hash tables, which give up the ordering.',
      },
    ],
    answer: 'rotations',
    explanation:
      'A binary search tree is only fast when it is **balanced**: its height is about log2 n. Sorted inserts into a plain tree build a chain of height n. A **self-balancing** tree restores balance during every insert and delete. Different families use different rules:\n\n- **AVL tree:** the heights of the two subtrees of every node differ by at most one. After an insert, the nodes on the path back to the root are checked, and a node that is out of balance is fixed with one or two rotations.\n- **Red-black tree:** nodes carry a colour, and the colouring rules guarantee that no leaf is more than twice as far from the root as any other. Java `TreeMap` uses it.\n\nA **rotation** is a local change of a constant number of links: the node moves up, its former parent becomes its child, and one subtree changes parent. Because the in-order sequence of keys is unchanged, the search-tree invariant still holds. Each insert walks down one path (O(log n)) and fixes at most a few nodes on the way back, so the guaranteed cost of insert, delete and lookup is O(log n) in the worst case, at the price of extra bookkeeping per node (a height or a colour) and more complex code.\n\nFor 1,023 keys inserted in increasing order, a plain tree has height 1,023, while an AVL tree has height 10.',
    productionImplications:
      'Use the library sorted map (`TreeMap`, `TreeSet`, or `ConcurrentSkipListMap` for concurrency) instead of writing a tree: its documentation guarantees log(n) cost. Expect a sorted map to be slower than a hash map for exact lookups, with more allocation and worse cache behaviour, and choose it for what a hash cannot do: ordered iteration, range queries and nearest-key lookups.',
    misconceptions: [
      {
        claim: 'Self-balancing trees keep the tree perfectly balanced.',
        correction: 'They keep the height within a constant factor of log2 n. A red-black tree guarantees that no leaf is more than twice as far from the root as any other.',
      },
      {
        claim: 'Rotations change the order of the keys.',
        correction: 'A rotation changes parent and child relationships only. The in-order sequence is the same before and after, which is why the structure remains a valid search tree.',
      },
    ],
    modelAnswer:
      'Self-balancing trees repair the shape on every insert and delete. After inserting, they walk back up the path and use rotations, which change a few links, keep the key order, and reduce the height of the heavier side. An AVL tree keeps sibling heights within one, a red-black tree uses colours so that no path is more than twice another, as in TreeMap. Each insert touches one path, so the worst case is logarithmic, and I pay with extra bits per node and more complex code.',
    followUps: [
      {
        prompt: 'When would you pick a B-tree rather than an AVL or red-black tree?',
        difficulty: 'intermediate',
        keyPoints: [
          'When nodes live on disk or in pages: a wide node holds many keys, so the tree has few levels and few page reads',
          'In memory a binary balanced tree has fewer wasted slots; on disk the cost is the number of page reads',
          'Database indexes and file systems use B-trees or variants for this reason',
        ],
      },
    ],
    prerequisites: ['Binary search trees', 'Big O notation'],
    versions: [],
    references: [
      { title: 'NIST Dictionary of Algorithms and Data Structures: AVL tree', url: 'https://xlinux.nist.gov/dads/HTML/avltree.html', kind: 'article' },
      { title: 'NIST Dictionary of Algorithms and Data Structures: red-black tree', url: 'https://xlinux.nist.gov/dads/HTML/redblack.html', kind: 'article' },
      { title: 'TreeMap (Java SE 21 API): red-black tree and log(n) cost of get, put and remove', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/TreeMap.html', kind: 'official' },
    ],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'claims', 'references'],
      limitations:
        'Checked: NIST AVL and red-black entries and TreeMap Javadoc; AVL implementation run (height 10 for 1,023 sorted keys, in-order preserved). Not verified: the one or two rotations per AVL insert and rotation mechanics are textbook, not fetched.',
      fingerprint: '0e8b54375b4ee6f4',
    },
  },
  {
    id: 'algorithms-structures-020',
    tags: ['b-tree', 'node-split', 'fan-out', 'tree-height', 'database-index'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'Inserting into a full page of a B-tree index',
    prompt:
      'A B-tree index stores keys in pages. Each page has up to 400 children (the order, m = 400), and every page except the root has at least 200. A new key belongs in a leaf page that is already full. Which statement about what happens and about the height of the tree is correct?',
    options: [
      {
        id: 'split-up',
        text: 'The page splits in two and the middle key moves up into the parent, which may split too. Only a root split adds a level, so a billion keys need at most four levels.',
        rationale:
          'Correct. Splits spread upward and the tree grows at the top, so all leaves stay at the same depth. With at least 200 children per page, a fifth level appears only above about three billion keys, so a billion keys fit in at most four.',
      },
      {
        id: 'grow-down',
        text: 'A new child page is chained below the full leaf, so the tree grows at the bottom and some leaves become deeper than others.',
        rationale:
          'A B-tree never lets one branch grow deeper than the rest. Overflow is handled by splitting, which pushes a key up, and the height changes only when the root splits.',
      },
      {
        id: 'rebuild',
        text: 'The whole index is rebuilt in sorted order, an O(n) step, because the pages can no longer be kept balanced.',
        rationale:
          'Rebuilding is not needed. A split touches the full page, a new sibling and the parent, a constant number of pages per level.',
      },
      {
        id: 'binary-depth',
        text: 'The page splits as above, but a billion keys still need about 30 levels, because every search compares one key per level, as in a binary tree.',
        rationale:
          'A page holds hundreds of sorted keys, so one page read narrows the search by a factor of up to 400 (the search inside the page is cheap compared with a read). The number of levels is about log base 200 to 400 of n, not log base 2.',
      },
    ],
    answer: 'split-up',
    explanation:
      'A **B-tree** of order m is a balanced search tree in which every node (page) has between about m/2 and m children (the root may have as few as two) and all leaves are at the same depth. A node holds sorted keys, and the key ranges between them select a child. The design suits data on disk: each node is one page, so the number of pages read per lookup is the height, which stays small when m is large.\n\n**Insert.** Descend from the root to the leaf and insert the key there. If the leaf overflows, **split** it into two pages with about half the keys each, and move the middle key into the parent as a separator. If the parent overflows, it splits in the same way. If the root splits, a new root with one key and two children is created and the height grows by one. This is why the tree stays balanced, and why growth happens at the top.\n\n**Height.** With at least 200 children per page, each level below the root has at least 200 times as many pages as the one above it, so a tree with n keys has about log base 200 of n levels at most. For 10^9 keys that is log base 200 of 5 x 10^8, about 3.8, which gives at most four levels (a fifth level would need at least about 3.2 x 10^9 keys), against about 30 for a balanced binary tree. A real index keeps the top levels in memory, so a lookup often costs one or two disk reads.',
    productionImplications:
      'This is why database indexes are B-trees (PostgreSQL B-tree indexes, InnoDB): a lookup in a table of a billion rows reads a handful of pages. It also explains behaviours seen in practice: wide keys mean fewer keys per page and a taller tree; random keys such as UUIDs land on random leaves and split pages all over the index, while increasing keys split only the rightmost page; and every index adds work to writes, because inserts may split pages.',
    misconceptions: [
      {
        claim: 'A B-tree is just a binary search tree with bigger nodes that grows downward like any tree.',
        correction: 'A B-tree grows upward: pages split, a key moves up, and only a root split adds a level. That keeps every leaf at the same depth.',
      },
      {
        claim: 'The depth of a database index grows noticeably as the table grows from millions to billions of rows.',
        correction: 'The height is logarithmic with a very large base (the fan-out), so it goes from perhaps three to four levels over that range.',
      },
    ],
    modelAnswer:
      'A full leaf splits into two half-full pages and the middle key goes up into the parent. If the parent is full it splits too, and only when the root splits does the tree get one level taller, so all leaves stay at the same depth. With hundreds of children per page the height is log base a few hundred of n: at most four levels for a billion keys, instead of thirty for a binary tree, and that is the number of page reads per lookup.',
    followUps: [
      {
        prompt: 'Why do UUID primary keys tend to hurt insert performance on a B-tree compared with sequential ids?',
        difficulty: 'advanced',
        keyPoints: [
          'Random keys land on random leaf pages, so inserts touch many different pages and split them throughout the index',
          'Sequential keys always append at the rightmost leaf, which stays hot in cache and splits predictably',
          'Wider keys also reduce the fan-out, increasing the height and index size',
          'Time-ordered identifiers keep the uniqueness and restore locality',
        ],
      },
    ],
    prerequisites: ['Binary search trees', 'Database indexes'],
    versions: [],
    references: [
      { title: 'NIST Dictionary of Algorithms and Data Structures: B-tree', url: 'https://xlinux.nist.gov/dads/HTML/btree.html', kind: 'article' },
      { title: 'Introduction to Algorithms (Cormen, Leiserson, Rivest, Stein)', kind: 'book', locator: 'Chapter 18 (3rd edition) or 18 (4th edition), B-Trees: height bound and insertion with splits' },
    ],
    estimatedSeconds: 100,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'claims'],
      limitations:
        'Checked: B-tree with min degree 3 run on 5,000 keys (equal leaf depth, height grows only at root splits, height under the bound); arithmetic of 200 and 400 children, four levels and 3.2 x 10^9 keys by hand. Not verified: NIST gives only the definition; CLRS and the UUID follow-up not fetched.',
      fingerprint: 'd05d9a7a816ffd9d',
    },
  },
  {
    id: 'algorithms-structures-021',
    tags: ['trie', 'prefix-tree', 'shared-prefix', 'node-count'],
    difficulty: 'foundational',
    format: 'complexity',
    interaction: 'numeric',
    title: 'Nodes in a prefix tree of six words',
    prompt:
      'A router stores the words `car`, `card`, `care`, `cart`, `cat` and `dog` in a trie: a tree with one node per letter, where a word is the path of letters from the root and a flag on its last node marks it as a word. The root represents the empty prefix and has no letter.\n\nHow many nodes does the trie have, not counting the root?',
    unit: 'nodes',
    expected: 10,
    fullWithinPct: 0,
    partialWithinFactor: 2.2,
    explanation:
      'A trie stores a string as a path from the root, one letter per edge, so words that share a prefix share the nodes of that prefix. Count only the nodes that no earlier word already created:\n\n- `car` creates c, a, r: 3 nodes.\n- `card` reuses c, a, r and adds d: 1 node, total 4.\n- `care` adds e: 1 node, total 5.\n- `cart` adds t: 1 node, total 6.\n- `cat` reuses c and a, and adds a new t under a: 1 node, total 7.\n- `dog` shares nothing and adds d, o, g: 3 nodes, total 10.\n\nThe words have 21 letters in total, but the trie needs only 10 nodes, because the prefix `car` is stored once for four words. Note that `car` is both a word and a prefix of three others, so the flag on its last node is needed: without end-of-word flags the trie could not tell that `car` was stored while `ca` was not. Lookup follows one path whose length is the length of the word (O(L)), no matter how many words are stored.',
    productionImplications:
      'Tries appear in autocomplete, routing tables (URL path matching and longest-prefix match for IP routing) and spell-checkers, because the cost of a lookup depends on the key length and not on the number of keys, and every key with a given prefix lies in one subtree. The cost is memory: each node carries a children structure (an array or a map), so a trie of unrelated words can be larger than a hash set of them. Compressed variants (radix trees) merge chains of single-child nodes.',
    misconceptions: [
      {
        claim: 'A trie needs one node for each letter of each word.',
        correction: 'Words with a common prefix share its nodes, so the node count is at most the total number of letters and usually much less.',
      },
      {
        claim: 'If `car` is stored, then every path that ends at the node for `car` or beyond it is a stored word.',
        correction: 'Only nodes flagged as the end of a word mark stored words. `ca` is a path in the trie but not a stored word.',
      },
    ],
    modelAnswer:
      'Ten. Each word is a path of letters from the root and words share prefixes. car makes three nodes; card, care and cart each add one more under car; cat adds a new t under a, one node; dog adds three. That is three, plus three, plus one, plus three, which is ten, against twenty-one letters in total. And I need an end-of-word flag, because car is a word and also a prefix of the others.',
    followUps: [
      {
        prompt: 'What does a lookup cost in a trie compared with a hash set, and what do you pay for it?',
        difficulty: 'intermediate',
        keyPoints: [
          'Trie lookup is O(L) for a key of length L, independent of the number of keys; a hash lookup is expected O(L) too, since hashing reads the whole key',
          'A trie additionally answers prefix queries and enumeration of all keys with a prefix',
          'It pays with memory per node and pointer-chasing, unless a compressed or array-packed form is used',
        ],
      },
    ],
    prerequisites: ['Trees', 'Strings'],
    versions: [],
    references: [
      { title: 'NIST Dictionary of Algorithms and Data Structures: trie', url: 'https://xlinux.nist.gov/dads/HTML/trie.html', kind: 'article' },
    ],
    estimatedSeconds: 75,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'claims', 'references'],
      limitations:
        'Checked: node count 10 against 21 letters run in Python 3.11; NIST trie definition (which stores strings in extra leaf nodes, a variant of the end-flag form). Not verified: O(L) lookup cost and the follow-up on expected hash cost are reasoning.',
      fingerprint: '75f86771dd9d5ae6',
    },
  },
  {
    id: 'algorithms-structures-022',
    tags: ['trie', 'longest-prefix-match', 'routing', 'hash-map', 'sorted-array'],
    difficulty: 'intermediate',
    format: 'compare-approaches',
    interaction: 'multi',
    title: 'Finding the longest registered prefix of a request path',
    prompt:
      'An API gateway has 40,000 registered path prefixes such as `/api/orders` and `/api/orders/export`. For every request it must find the **longest** registered prefix of the request path (paths are at most 200 characters). Let N be the number of prefixes and L the length of the path. **Select all statements that are correct.**',
    options: [
      {
        id: 'trie-walk',
        text: 'A trie over the path segments finds it in one walk from the root, remembering the last node that ends a registered prefix, in time proportional to the path length and independent of N.',
        rationale:
          'Correct. The walk follows the request path down the trie and stops where no child matches. The deepest end-of-prefix node passed is the longest match.',
      },
      {
        id: 'hash-shorten',
        text: 'A hash set of the prefixes works too: test the whole path, then shorter and shorter prefixes, until one is registered. That costs up to L lookups, each hashing up to L characters.',
        rationale:
          'Correct. It is simple and often fast enough for short paths, but it does L separate lookups and a hash of each candidate, so it does more work than a single walk.',
      },
      {
        id: 'scan',
        text: 'Scanning a list of all prefixes with `startsWith` and keeping the longest hit is correct, but costs O(N times L) per request.',
        rationale:
          'Correct. It needs no special structure, but every request touches all 40,000 prefixes, which is the cost that the other two approaches avoid.',
      },
      {
        id: 'floor',
        text: 'Keep the prefixes in a sorted array and take the greatest entry that is less than or equal to the path (a floor lookup). That entry is always the longest registered prefix.',
        rationale:
          'The floor entry is the closest smaller string, not necessarily a prefix. With prefixes `/a` and `/ab` and the path `/ac`, the floor is `/ab`, which is not a prefix, while the right answer is `/a`.',
      },
      {
        id: 'slower',
        text: 'A trie lookup gets slower as more prefixes are registered, because the walk has to pass through more nodes.',
        rationale:
          'The walk depends on the length of the path, not on the number of stored keys. More prefixes widen the nodes and add memory, but do not lengthen the walk.',
      },
      {
        id: 'smaller',
        text: 'A trie always uses less memory than a hash set holding the same prefixes, because shared leading characters are stored once.',
        rationale:
          'Sharing helps only when many keys share long prefixes. Each trie node also carries a child table and pointers, so a trie can be larger than the hash set. It depends on the data and on the node layout.',
      },
    ],
    answer: ['trie-walk', 'hash-shorten', 'scan'],
    explanation:
      'A **trie** (prefix tree) stores keys as paths of characters (or path segments, as here), so one root-to-node walk visits exactly the prefixes of the request path. That makes **longest-prefix match** natural: walk down while a child matches, remember the last node that is flagged as a registered prefix, and return it when the walk ends. The cost is O(L) whatever the number of stored prefixes N is.\n\nOther structures answer the same question at different costs. A hash set needs one lookup per candidate length, up to L lookups of strings up to L characters (O(L squared) character work in the worst case), which is acceptable for short paths. A plain scan is O(N times L). A sorted array does **not** solve it with a single floor lookup, because the nearest smaller string need not be a prefix of the path; a sorted structure does answer prefix queries ("all keys starting with p" form one contiguous range), but longest-prefix match needs more than one probe.\n\nThe trade-off against a hash set is memory and locality: trie nodes carry pointers and child tables. Compressed forms (radix trees) and array-packed nodes reduce that cost.',
    productionImplications:
      'Routers, API gateways and IP lookup tables use trie variants for longest-prefix matching, and autocomplete services use them for prefix enumeration. Measure before choosing: with a few hundred prefixes a hash set of shortened candidates or a plain list is simpler and fast enough, and the trie pays off at tens of thousands of entries or on hot paths. Segment-based tries (split on `/`) keep nodes small compared with character-based ones.',
    misconceptions: [
      {
        claim: 'A sorted array or TreeMap floor lookup finds the longest prefix.',
        correction: 'Floor finds the closest smaller key, which need not be a prefix. Sorted structures answer "all keys with this prefix" as a range, not "the longest key that is a prefix of this string".',
      },
      {
        claim: 'A trie is always the most memory-efficient way to store a set of strings.',
        correction: 'It saves memory only with heavy prefix sharing. Per-node overhead makes it larger than a hash set for unrelated strings.',
      },
    ],
    modelAnswer:
      'The natural structure is a trie over path segments: walk down the request path, remember the last node that ends a registered prefix, and stop when there is no matching child. The cost depends on the path length, not on the forty thousand prefixes. A hash set of shortened candidates also works with up to L lookups, and a scan of all prefixes works at N times L per request. A floor lookup in a sorted array does not, because the nearest smaller string can fail to be a prefix. And a trie is not automatically smaller than a hash set: it depends on how much the prefixes overlap.',
    followUps: [
      {
        prompt: 'The route table is updated while requests are being served. How would you update the trie safely?',
        difficulty: 'advanced',
        keyPoints: [
          'Build a new immutable trie off to the side and swap one reference atomically (copy-on-write), so readers never see a half-updated structure',
          'Alternatively use a read-write lock or a persistent (path-copying) structure',
          'Updates are rare compared with lookups, so the cost of rebuilding is acceptable',
        ],
      },
    ],
    prerequisites: ['Trees', 'Hash tables', 'Strings'],
    versions: [],
    references: [
      { title: 'NIST Dictionary of Algorithms and Data Structures: trie', url: 'https://xlinux.nist.gov/dads/HTML/trie.html', kind: 'article' },
    ],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'claims'],
      limitations:
        'Checked: longest-prefix walks and the floor counterexample (/a, /ab, /ac) run in Python 3.11; costs of trie, hash shortening and scan by reasoning. Not verified: memory comparison and the copy-on-write update follow-up are judgement; no source fetched for gateway practice.',
      fingerprint: '1f90b056e0b4af43',
    },
  },
  {
    id: 'algorithms-structures-023',
    tags: ['sorting', 'merge-sort', 'quicksort', 'lower-bound', 'worst-case', 'stability'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Properties of the standard sorting algorithms',
    prompt:
      'A team reviews a design document that makes claims about sorting algorithms for in-memory data. Select **all** statements that are correct.',
    options: [
      {
        id: 'merge',
        text: 'Merge sort takes O(n log n) time in the worst case, and the usual array implementation needs O(n) extra space and can be made stable.',
        rationale:
          'Correct. The recursion has log n levels and each level merges n elements. The merge step needs a temporary buffer, and taking from the left half on ties keeps equal elements in order.',
      },
      {
        id: 'lower-bound',
        text: 'No sort that works only by comparing pairs of elements can use fewer than about n log n comparisons in the worst case.',
        rationale:
          'Correct. There are n! possible orders, and each comparison has two outcomes, so distinguishing them takes at least log2(n!) comparisons, which grows like n log n.',
      },
      {
        id: 'quick-worst',
        text: 'A quicksort that picks the last element as the pivot makes about n squared over 2 comparisons on an input that is already sorted, though it is O(n log n) on average.',
        rationale:
          'Correct. On sorted input the pivot is the largest element, so every partition peels off one element and the recursion has depth n. Random or median-based pivots avoid this in practice.',
      },
      {
        id: 'counting',
        text: 'Counting sort contradicts the n log n lower bound, so the bound is wrong for integers.',
        rationale:
          'It does not contradict it. Counting sort never compares elements: it counts occurrences of keys in a range of size k, running in O(n + k). The lower bound covers only comparison sorts.',
      },
      {
        id: 'quick-best',
        text: 'Quicksort is O(n log n) on average, so it is the safe choice whenever worst-case running time matters.',
        rationale:
          'The average case is not a guarantee. Adversarial or already-ordered input can cause the quadratic worst case unless the pivot choice is protected. Merge sort or heap sort give n log n in the worst case.',
      },
      {
        id: 'stable-slower',
        text: 'A stable sort is always slower than an unstable one, which is why the standard library offers both.',
        rationale:
          'Stability is a property of the output order of equal keys, not a fixed cost. The library chooses by element type: equal primitives are indistinguishable, so stability is irrelevant for them.',
      },
    ],
    answer: ['merge', 'lower-bound', 'quick-worst'],
    explanation:
      'Three ideas organise sorting:\n\n- **Cost:** comparison sorts need Omega(n log n) comparisons in the worst case. **Merge sort** reaches it always (Theta(n log n)): split in halves, sort each, merge. Its merge step needs extra space, O(n) for the textbook array version. **Quicksort** partitions around a pivot and is O(n log n) on average and typically fast, but its worst case is O(n squared), for example with a fixed pivot on sorted input. Running the last-element-pivot version on 2,000 sorted keys makes 1,999,000 comparisons, which is exactly n(n-1)/2.\n- **Beyond comparisons:** counting and radix sorts use the keys themselves, giving O(n + k) for small integer ranges, and are outside the lower bound.\n- **Stability:** a stable sort keeps equal keys in their original order. Java sorts objects with a stable, merge-based sort (TimSort) and primitives with a dual-pivot quicksort; Python sorts are stable.\n\nWhen you quote a complexity, say which case it is: worst, average or best.',
    productionImplications:
      'In production you rarely write a sort; you choose between library calls. Sort objects with the stable library sort. Be cautious about writing your own quicksort for untrusted input. When only the top K are needed, a heap or a selection algorithm does less work than a full sort, and when keys are small integers a counting approach can beat n log n.',
    misconceptions: [
      {
        claim: 'Quicksort is the fastest sort in every case, so its average complexity is its complexity.',
        correction: 'Its average is O(n log n), but a poor pivot choice makes it O(n squared). Complexity claims must name the case.',
      },
      {
        claim: 'Counting sort shows that comparison sorts are not really limited to n log n.',
        correction: 'The limit applies to algorithms that learn about the order only by comparing elements. Counting sort uses extra information (a bounded integer key) and is not a comparison sort.',
      },
    ],
    modelAnswer:
      'Merge sort is n log n in the worst case, needs a buffer of order n, and is stable if ties take from the left half. Any comparison sort needs at least log of n factorial comparisons, which is n log n. Quicksort with a fixed pivot on sorted input degrades to n squared, about n squared over two comparisons. Counting sort is not a counterexample to the bound, since it does not compare, and quicksort being n log n on average does not make it safe when I need the worst case.',
    followUps: [
      {
        prompt: 'Why is the standard library sort for objects a merge-based sort and for primitives a quicksort?',
        difficulty: 'intermediate',
        keyPoints: [
          'Objects with equal keys can be distinguished, so callers may rely on stability, which merge-based TimSort provides',
          'Equal primitives are identical, so stability does not matter and the faster in-place dual-pivot quicksort is used',
          'TimSort also exploits existing runs, giving near-linear time on partly sorted input',
        ],
      },
    ],
    prerequisites: ['Big O notation', 'Recursion', 'Arrays'],
    versions: [],
    references: [
      { title: 'NIST Dictionary of Algorithms and Data Structures: quicksort', url: 'https://xlinux.nist.gov/dads/HTML/quicksort.html', kind: 'article' },
      { title: 'NIST Dictionary of Algorithms and Data Structures: merge sort', url: 'https://xlinux.nist.gov/dads/HTML/mergesort.html', kind: 'article' },
      { title: 'Arrays (Java SE 17 API): sort', url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/Arrays.html', kind: 'official' },
      { title: 'Introduction to Algorithms (Cormen, Leiserson, Rivest, Stein)', kind: 'book', locator: 'Chapters 2, 7 and 8: merge sort, quicksort, lower bounds for sorting and counting sort' },
    ],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'claims'],
      limitations:
        'Checked: NIST quicksort (typically O(n log n), Theta(n^2) worst), Java 17 Arrays.sort (dual-pivot quicksort for int[], stable mergesort for Object[]); quicksort 1,999,000 comparisons run. Not verified: NIST merge sort page, CLRS lower-bound argument, the TimSort follow-up.',
      fingerprint: '440c058db16086f8',
    },
  },
])
