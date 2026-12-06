import { code, defineQuestions } from '@/content/define'

export default defineQuestions('algorithms', 'complexity-analysis', [
  {
    id: 'algorithms-complexity-001',
    tags: ['hidden-quadratic', 'list-contains', 'hash-set', 'reconciliation'],
    difficulty: 'foundational',
    format: 'complexity',
    interaction: 'single',
    title: 'Cost of a nightly reconciliation loop',
    prompt:
      'A nightly job finds payments that have no ledger entry. It is called with `n` payments and `m` ledger ids, both about 300,000, and its running time has grown from seconds to many minutes as volumes increased.\n\nWhich statement describes the cost of this method and the most effective fix?',
    exhibits: [
      {
        id: 'method',
        kind: 'code',
        language: 'java',
        code: code`
          List<String> findUnposted(List<Payment> payments, List<String> ledgerIds) {   // both ArrayLists
              List<String> unposted = new ArrayList<>();
              for (Payment p : payments) {
                  if (!ledgerIds.contains(p.id())) {
                      unposted.add(p.id());
                  }
              }
              return unposted;
          }
        `,
      },
    ],
    options: [
      {
        id: 'quadratic-hashset',
        text: 'O(n × m): each `contains` scans the list. Copying `ledgerIds` into a `HashSet` once makes it O(n + m) expected.',
        rationale:
          'Correct. `ArrayList.contains` is a linear search, executed once per payment. A hash set answers the same question in expected constant time, after a single O(m) pass to build it.',
      },
      {
        id: 'log',
        text: 'O(n log m): `contains` uses binary search. Only parallelising the loop would help.',
        rationale:
          '`contains` cannot assume the list is sorted and does not use binary search. `Collections.binarySearch` on a sorted list would give O(log m) per lookup, but it must be called explicitly.',
      },
      {
        id: 'linear',
        text: 'O(n + m): `contains` is constant-time on an array-backed list. The time must be going into growing `unposted`.',
        rationale:
          'Array backing makes access *by index* constant-time. Searching *by value* still has to compare elements one by one. Growing an `ArrayList` is amortized constant time per append.',
      },
      {
        id: 'linked-list',
        text: 'O(n × m): the fix is to make `ledgerIds` a `LinkedList`, whose `contains` does not depend on array size.',
        rationale:
          'The diagnosis is right, the remedy is not. `LinkedList.contains` is also a linear scan, and slower in practice because it follows pointers through memory.',
      },
    ],
    answer: 'quadratic-hashset',
    explanation:
      'The loop runs n times, and each iteration calls `ledgerIds.contains`, which walks the list comparing with `equals` until it finds a match or reaches the end: up to m comparisons. The total is **O(n × m)**. With 300,000 of each that is up to 9 × 10^10 string comparisons for payments that are missing, and about half of that on average for payments that are present.\n\nThe quadratic cost is hidden because the inner loop is inside a library call that reads like a cheap question.\n\nReplace the lookup structure:\n\n```java\nSet<String> posted = new HashSet<>(ledgerIds);     // O(m), once\nfor (Payment p : payments) {\n    if (!posted.contains(p.id())) { ... }          // O(1) expected\n}\n```\n\nNow the work is n + m hash operations: about 600,000 instead of tens of billions. The price is O(m) additional memory for the set.',
    productionImplications:
      'Hidden quadratic loops pass every test with small data and degrade smoothly in production, so nobody notices until a batch job overruns its window. Doubling the data quadruples the time. The same shape hides in `list.remove(x)` inside a loop, `indexOf`, de-duplication with `!result.contains(x)`, and stream pipelines that call `anyMatch` on a list for each element. When both sides are too large for memory, do the anti-join where the data lives: `NOT EXISTS` in SQL, or a sort-merge over two cursors ordered by id.',
    misconceptions: [
      {
        claim: 'Collection methods like `contains` are cheap because they are one method call.',
        correction:
          'The cost depends on the data structure behind the call: linear for lists, expected constant for hash sets, logarithmic for tree sets.',
      },
      {
        claim: 'A loop with one level of nesting in my code is O(n).',
        correction: 'Count the loops inside the methods you call as well. A linear call inside a linear loop is quadratic.',
      },
    ],
    modelAnswer:
      'It is O of n times m, because contains on an ArrayList is a linear scan and it runs once per payment. With three hundred thousand on each side that is on the order of tens of billions of comparisons. I would build a HashSet from the ledger ids once and probe that, which makes it linear in n plus m at the cost of the memory for the set. If the data did not fit in memory I would not do this in the application at all: I would let the database do the anti-join, or stream both sides sorted by id and merge them.',
    followUps: [
      {
        prompt: 'What is the worst-case cost of a `HashSet` lookup, and why is it rarely a concern for `String` keys in Java?',
        difficulty: 'intermediate',
        keyPoints: [
          'Worst case is all keys in one bucket: linear in a plain chained table',
          'Java HashMap converts large buckets into balanced trees, bounding a lookup at O(log n)',
          'String caches its hash code, so repeated hashing is cheap',
          'Expected O(1) assumes a reasonable hash function and load factor',
        ],
      },
      {
        prompt: 'Each side has 300 million rows and neither fits in memory. How do you compute the same result?',
        difficulty: 'advanced',
        keyPoints: [
          'Push it to the database as an anti-join (NOT EXISTS or LEFT JOIN ... IS NULL) on an indexed key',
          'Or read both sides ordered by id and advance two cursors: a sort-merge, O(n + m) after sorting, constant memory',
          'Or partition both sides by a hash of the id and process partition pairs that fit in memory',
          'A Bloom filter over one side can cheaply skip most of the definite non-matches',
        ],
      },
    ],
    prerequisites: ['Big O notation', 'ArrayList and HashSet basics'],
    versions: [],
    references: [
      { title: 'ArrayList (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/ArrayList.html', kind: 'official' },
      { title: 'Introduction to Algorithms (Cormen, Leiserson, Rivest, Stein)', kind: 'book', locator: 'Chapter 11, Hash Tables' },
    ],
    hints: ['How does `ArrayList.contains` find an element?', 'How many times is it called?'],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'algorithms-complexity-002',
    tags: ['amortized-analysis', 'dynamic-array', 'resizing', 'geometric-growth'],
    difficulty: 'intermediate',
    format: 'complexity',
    interaction: 'numeric',
    title: 'Total copying done by a doubling array',
    prompt:
      'An append-only buffer is backed by an array. It starts with capacity 1. Whenever an append finds the array full, the buffer allocates an array of **twice** the capacity and copies every existing element into it.\n\nStarting from an empty buffer, you append 1,048,576 elements (2^20). How many element copies are caused by resizing, in total?',
    unit: 'element copies',
    expected: 1048575,
    fullWithinPct: 1,
    partialWithinFactor: 2.1,
    explanation:
      'A resize happens when the buffer is full and one more element arrives, that is at sizes 1, 2, 4, 8, …, 2^19. Each resize copies all elements present at that moment:\n\n1 + 2 + 4 + … + 2^19 = 2^20 − 1 = **1,048,575** copies.\n\n(The last append fills the array of capacity 2^20 exactly, so there is no further resize.)\n\nThe total is just under one copy **per appended element**. A single append can cost O(n) when it triggers a resize, but n appends cost O(n) altogether, so the **amortized** cost per append is O(1). This works because the capacity grows by a constant *factor*: each resize is twice as expensive as the previous one, but also twice as far away.\n\nCompare growth by a constant *amount*. Adding 10 slots at a time, a million appends cause about 100,000 resizes and roughly 5 × 10^10 copies: quadratic.\n\nJava\'s `ArrayList` grows by a factor of 1.5; a million appends from the default capacity cause about 2.4 million copies in 29 resizes. Still linear.',
    productionImplications:
      'Amortized cost describes throughput, not latency. The one append that triggers a resize of a 100-million-element list copies 100 million references and may need a contiguous allocation of that size, which shows up as a latency spike or a garbage-collection event. When the final size is known or can be estimated, pre-size: `new ArrayList<>(expected)`, `new StringBuilder(expected)`, `HashMap.newHashMap(expected)` (JDK 19+). Hash tables behave the same way: an insert that crosses the load-factor threshold rehashes the whole table.',
    misconceptions: [
      {
        claim: 'Amortized O(1) means every operation is fast.',
        correction:
          'It means the total over any sequence of n operations is O(n). Individual operations can be O(n), which matters for tail latency and real-time paths.',
      },
      {
        claim: 'Doubling wastes so much copying that growing in small fixed steps is more efficient.',
        correction:
          'Fixed steps copy far more in total, quadratically so. What doubling costs is memory: up to half of the array may be unused.',
      },
    ],
    modelAnswer:
      'About one million, precisely two to the twentieth minus one. The resizes happen at sizes one, two, four, up to two to the nineteenth, and each copies everything present, so it is a geometric series that sums to just under n. That is the amortized argument for dynamic arrays: a single append can be linear, but the total over n appends is linear too, so each append is constant on average. It depends on growing by a factor. With a fixed increment the same series becomes arithmetic and the total is quadratic. In practice I pre-size collections when I know the size, mainly to avoid the latency spike of the big resizes.',
    followUps: [
      {
        prompt: 'Why does the amortized bound hold for a growth factor of 1.5 but not for growth by a fixed 1,000 slots?',
        difficulty: 'intermediate',
        keyPoints: [
          'With a factor, resize costs form a geometric series whose sum is proportional to the final size',
          'With a fixed step, resize costs form an arithmetic series whose sum is proportional to n squared divided by the step',
          'Any factor greater than 1 gives amortized O(1); the factor trades copying against unused memory',
        ],
      },
      {
        prompt: 'Amortized constant time is fine for throughput. Name a situation where it is not good enough, and what you would do.',
        difficulty: 'advanced',
        keyPoints: [
          'Latency-sensitive paths: one request pays for the whole resize or rehash',
          'Pre-size when the volume is predictable',
          'Use structures with bounded worst-case steps: chunked or segmented lists, or incremental rehashing that spreads the move over many operations',
          'Consider the allocation itself: a huge contiguous array can trigger garbage-collection work',
        ],
      },
    ],
    prerequisites: ['Dynamic arrays', 'Geometric series'],
    versions: [{ tech: 'Java', range: '19+', note: 'HashMap.newHashMap(int), mentioned as a pre-sizing option, was added in JDK 19.' }],
    references: [
      { title: 'Introduction to Algorithms (Cormen, Leiserson, Rivest, Stein)', kind: 'book', locator: 'Chapter 17 (3rd edition) or 16 (4th edition), Amortized Analysis: dynamic tables' },
      { title: 'ArrayList (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/ArrayList.html', kind: 'official' },
    ],
    hints: ['At which sizes does a resize happen?', 'Add up the number of elements copied at each resize. What kind of series is it?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-06' },
  },
  {
    id: 'algorithms-complexity-003',
    tags: ['recursion', 'exponential-time', 'memoization', 'dag'],
    difficulty: 'advanced',
    format: 'complexity',
    interaction: 'numeric',
    title: 'Recursive permission resolution over layered roles',
    prompt:
      'Roles inherit permissions from parent roles. The inheritance graph has no cycles and is arranged in **21 layers with 2 roles per layer** (42 roles in total). Every role below the top layer inherits from **both** roles of the layer directly above it.\n\nHow many times is `effectivePermissions` invoked in total, counting the initial call, when it is called once for a role in the bottom layer?',
    exhibits: [
      {
        id: 'resolver',
        kind: 'code',
        language: 'java',
        code: code`
          Set<String> effectivePermissions(Role role) {
              Set<String> result = new HashSet<>(role.ownPermissions());
              for (Role parent : role.parents()) {
                  result.addAll(effectivePermissions(parent));
              }
              return result;
          }
        `,
      },
    ],
    unit: 'invocations',
    expected: 2097151,
    fullWithinPct: 1,
    partialWithinFactor: 2.1,
    explanation:
      'Let C(k) be the number of invocations for a role that has k layers above it. A top-layer role has no parents, so C(0) = 1. Any other role makes one call for itself and one full recursive call for each of its two parents:\n\nC(k) = 1 + 2 × C(k − 1), which gives C(k) = 2^(k+1) − 1.\n\nA bottom-layer role has 20 layers above it: C(20) = 2^21 − 1 = **2,097,151** invocations, for a graph of only 42 roles.\n\nThe recursion does not visit each role once. It follows every **path** from the starting role upward, and the number of paths doubles with each layer. Both roles of a layer share the same two parents, so the same sub-result is recomputed again and again; the two top roles are evaluated about half a million times each.\n\n**Memoization** fixes it: keep a map from role to its computed set and return the stored set when a role is seen again. Each of the 41 reachable roles is then computed once, and the cost becomes linear in the number of roles and inheritance edges.',
    productionImplications:
      'This pattern appears in permission and group resolution, dependency and build graphs, organisation hierarchies and configuration inheritance. It behaves well while the hierarchy is tree-like and collapses when someone introduces shared ancestors, because the cost depends on the shape of the data, not its size. A request that took a millisecond takes seconds after a harmless-looking administrative change. Besides memoizing within one resolution, cache the resolved sets across requests with invalidation on role changes, and guard against cycles, which make the naive recursion overflow the stack.',
    misconceptions: [
      {
        claim: 'A recursive traversal of a graph with V nodes makes about V calls.',
        correction:
          'Only with a visited set or memo. Without one it makes a call per path, and a graph with shared nodes can have exponentially many paths.',
      },
      {
        claim: 'Exponential behaviour needs big inputs.',
        correction: 'Here 42 nodes produce two million calls, and each additional layer doubles that. Small, diamond-shaped inputs are enough.',
      },
    ],
    modelAnswer:
      'About two million: two to the twenty-first minus one. Each call recurses into both parents, and nothing remembers what was already computed, so the call count satisfies C of k equals one plus two times C of k minus one. With twenty layers above the starting role that is two to the twenty-first minus one. The function is really enumerating paths, not roles, and in a layered graph where every role shares its parents the number of paths doubles per layer. I would memoize per role, which brings it down to one computation for each of the forty-one reachable roles, and I would add a visited check so a cycle in bad data produces an error instead of a stack overflow.',
    followUps: [
      {
        prompt: 'After adding memoization, what is the complexity, and what still costs time?',
        difficulty: 'advanced',
        keyPoints: [
          'Each role is resolved once and each inheritance edge is followed once: O(V + E) resolutions',
          'Each resolution still merges sets, so total work is also proportional to the sizes of the permission sets being copied',
          'Sharing immutable result sets or using bitsets reduces the copying',
          'The memo must have a defined lifetime: per call, or cached with invalidation when roles change',
        ],
      },
      {
        prompt: 'A data error introduces a cycle: role A inherits from B, and B from A. What happens, and how do you make the traversal robust?',
        difficulty: 'expert',
        keyPoints: [
          'The naive recursion never terminates and ends in StackOverflowError',
          'A memo that is filled only after a role completes does not help, because the role is revisited while still in progress',
          'Track three states (unvisited, in progress, done); meeting an in-progress role means a cycle and should produce a clear error naming the path',
          'Validate acyclicity when roles are written, so reads never have to handle it',
          'An iterative traversal with an explicit stack avoids depth limits for very deep hierarchies',
        ],
      },
    ],
    prerequisites: ['Recursion', 'Recurrence relations', 'Directed acyclic graphs'],
    versions: [],
    references: [
      { title: 'Introduction to Algorithms (Cormen, Leiserson, Rivest, Stein)', kind: 'book', locator: 'Chapter on Dynamic Programming: overlapping subproblems and memoization' },
      { title: 'The Algorithm Design Manual (Skiena)', kind: 'book', locator: 'Chapter on Dynamic Programming: caching versus computation' },
    ],
    hints: ['Write the number of calls for a role as a function of the number of calls for one role in the layer above.', 'How many layers are above the bottom layer?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-06' },
  },
  {
    id: 'algorithms-complexity-004',
    tags: ['two-pointers', 'amortized-analysis', 'nested-loops', 'sliding-window'],
    difficulty: 'intermediate',
    format: 'complexity',
    interaction: 'single',
    title: 'Running time of a loop with an inner while',
    prompt:
      '`timestamps` holds the arrival times of n requests in milliseconds, **sorted ascending**, and `window` is a positive number of milliseconds. The function returns the largest number of requests that arrived within any interval shorter than `window`.\n\nWhat is the **tightest** worst-case bound on its running time?',
    exhibits: [
      {
        id: 'function',
        kind: 'code',
        language: 'python',
        code: code`
          def longest_burst(timestamps, window):
              best = 0
              left = 0
              for right in range(len(timestamps)):
                  while timestamps[right] - timestamps[left] >= window:
                      left += 1
                  best = max(best, right - left + 1)
              return best
        `,
      },
    ],
    options: [
      {
        id: 'linear',
        text: 'O(n)',
        rationale:
          'Correct. `left` only moves forward and never passes `right`, so the body of the `while` loop executes at most n − 1 times over the *whole* run, not per iteration of the `for` loop.',
      },
      {
        id: 'quadratic',
        text: 'O(n²)',
        rationale:
          'This multiplies the worst case of the inner loop by the number of outer iterations. The inner loop cannot be long every time: each step it takes is one it can never take again.',
      },
      {
        id: 'nlogn',
        text: 'O(n log n)',
        rationale: 'Nothing here halves a range or sorts. The input is already sorted, and the function makes a single pass over it.',
      },
      {
        id: 'n-times-k',
        text: 'O(n × k), where k is the largest number of requests in one window',
        rationale:
          'It is a valid upper bound but not the tightest. The inner loop does not rescan the window for each element; the total number of inner steps is bounded by n regardless of k.',
      },
    ],
    answer: 'linear',
    explanation:
      'Counting "an outer loop of n times an inner loop of up to n" gives O(n²), and that is a valid but loose bound. The tight analysis counts the **total** work of the inner loop across the entire run.\n\nThe inner loop\'s only effect is `left += 1`. `left` starts at 0, never decreases, and stops before it passes `right` (when `left == right` the difference is 0, which is less than `window`). So `left` is incremented at most n − 1 times in total. The `while` condition is evaluated once per increment plus once per outer iteration to exit: fewer than 2n evaluations.\n\nTotal work: O(n) time, O(1) extra space.\n\nThis is aggregate (amortized) analysis: an individual outer iteration can be expensive, but expensive iterations use up a budget that cannot be refilled. The same argument explains why n appends to a dynamic array, or n pushes and pops on a monotonic stack, are linear overall.',
    productionImplications:
      'The two-pointer window is the standard way to answer "how many events in the last T" over ordered data: burst detection, rate counting, session grouping, deduplication within a time window. Recognising it as linear matters when choosing between this and a heavier structure. The precondition is the sort order: on unsorted input the function silently returns wrong results, so either sort first, at O(n log n), or assert the order at the boundary. In a streaming setting the same idea becomes a queue of timestamps from which expired entries are removed at the front.',
    misconceptions: [
      {
        claim: 'Nested loops mean quadratic time.',
        correction:
          'Nesting gives an upper bound. If the inner loop advances a pointer that never moves back, its total work across all outer iterations is linear.',
      },
      {
        claim: 'Amortized analysis is only about dynamic arrays and hash tables.',
        correction: 'It applies whenever expensive steps are paid for by cheap ones, including two-pointer scans, monotonic stacks and queues, and union-find.',
      },
    ],
    modelAnswer:
      'It is linear. It looks quadratic because there is a while loop inside a for loop, but the inner loop only advances the left pointer, and left never moves backwards and never passes right. So across the whole run the inner body executes at most n times, and the total is about two n steps with constant extra space. That is an amortized argument: one outer iteration may do a lot of work, but only by spending progress that cannot be spent twice. The thing I would check is the precondition that the timestamps are sorted, because the invariant depends on it.',
    followUps: [
      {
        prompt: 'What changes if the timestamps are not sorted?',
        difficulty: 'intermediate',
        keyPoints: [
          'The window invariant breaks and the result is wrong, without any error',
          'Sort first: O(n log n) time dominates, plus the memory the sort needs',
          'Or enforce the order at the source, for example by reading from a store that returns rows ordered by time',
        ],
      },
      {
        prompt: 'Events now arrive as an unbounded stream and you must report the number of requests in the last 60 seconds at any moment. Which structure do you use, and what are its costs?',
        difficulty: 'advanced',
        keyPoints: [
          'A FIFO queue (deque) of timestamps: append on arrival, remove expired entries from the front before reading the size',
          'Amortized O(1) per event, because each timestamp is added once and removed once',
          'Memory is proportional to the number of events in one window, which is unbounded under a traffic spike',
          'For bounded memory, use fixed buckets (for example one counter per second in a ring buffer), accepting bucket-sized imprecision',
          'Slightly out-of-order arrivals need a tolerance policy',
        ],
      },
    ],
    prerequisites: ['Big O notation', 'Loop invariants'],
    versions: [],
    references: [
      { title: 'Introduction to Algorithms (Cormen, Leiserson, Rivest, Stein)', kind: 'book', locator: 'Amortized Analysis: aggregate analysis' },
      { title: 'Python wiki: TimeComplexity', url: 'https://wiki.python.org/moin/TimeComplexity', kind: 'official' },
    ],
    hints: ['How many times can `left += 1` execute during the whole call?', 'Can `left` ever decrease or pass `right`?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-06' },
  },
])
