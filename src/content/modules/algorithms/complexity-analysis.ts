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
  {
    id: 'algorithms-complexity-005',
    tags: ['recursion', 'space-complexity', 'tail-call', 'stack-overflow'],
    difficulty: 'foundational',
    format: 'true-false',
    interaction: 'boolean',
    title: 'Stack space of a recursive walk up a parent chain',
    prompt:
      'An account hierarchy is stored as parent references, and the method below finds the top-level account. Hierarchies are normally 3 to 5 levels deep, but a faulty data migration can create chains of several hundred thousand accounts.\n\n**Statement:** because the recursive call is the last thing the method does (a tail call), the JVM reuses the current stack frame, so the method needs O(1) stack space and works for chains of any length.',
    exhibits: [
      {
        id: 'method',
        kind: 'code',
        language: 'java',
        code: code`
          Account rootOf(Account account) {
              Account parent = account.parent();
              return parent == null ? account : rootOf(parent);
          }
        `,
      },
    ],
    answer: false,
    explanation:
      'The statement is **false**. Neither `javac` nor the HotSpot JIT performs tail-call elimination for ordinary Java methods. Every call to `rootOf` pushes a new frame onto the thread\'s stack, and the frame is popped only when the call returns. A chain of n accounts therefore needs n frames: **O(n) stack space**, even though the method allocates no collections.\n\nThe thread stack has a fixed maximum size (set with `-Xss` or per thread at creation), which is enough for some thousands to a few tens of thousands of frames of a small method like this one. A chain of several hundred thousand accounts ends in `StackOverflowError`. Python behaves the same way: it has no tail-call elimination either, and its default recursion limit of 1,000 frames raises `RecursionError` much earlier.\n\nThe fix is to write the walk as a loop, which really does use O(1) space:\n\n```java\nAccount rootOf(Account account) {\n    while (account.parent() != null) {\n        account = account.parent();\n    }\n    return account;\n}\n```\n\nThe same faulty data can also contain a **cycle**. The recursive version then overflows the stack, and the loop spins forever, so a robust version also caps the depth or tracks visited ids.',
    productionImplications:
      'Recursion over data whose depth is controlled by users or by migrations (comment threads, organisation charts, category trees, linked ledger entries) is a latent outage: it works for every realistic test and fails on one pathological record, often inside a request thread where the `StackOverflowError` surfaces as an unexplained 500. Prefer iteration, or an explicit stack for tree traversals, whenever depth is not bounded by design. Validate depth and acyclicity when the data is written, and alert on it, rather than discovering it on a read path.',
    misconceptions: [
      {
        claim: 'A recursive method that allocates nothing uses constant memory.',
        correction:
          'Each active call occupies a stack frame with its parameters, locals and return address. Recursion depth n costs O(n) stack space.',
      },
      {
        claim: 'The JVM optimises tail calls, as some functional languages do.',
        correction:
          'Java does not eliminate tail calls; the frame of the caller stays on the stack until the callee returns. Languages on the JVM that offer it, such as Scala with `@tailrec`, do so by having the compiler rewrite self-recursion into a loop.',
      },
    ],
    modelAnswer:
      'That is false. Java does not do tail-call elimination, so every recursive call keeps its frame on the stack until it returns, and a chain of n accounts needs n frames. It is O of n in stack space even though nothing is allocated on the heap. With a few hundred thousand levels it ends in StackOverflowError, and in Python it would hit the recursion limit at about a thousand. I would rewrite it as a while loop, which is genuinely constant space, and add a depth cap or a visited set, because bad data that creates a chain that long can just as easily create a cycle.',
    followUps: [
      {
        prompt: 'Would raising `-Xss` be an acceptable fix?',
        difficulty: 'intermediate',
        keyPoints: [
          'It moves the limit but does not remove it: the depth is still controlled by the data',
          'It applies to every thread, so it multiplies the reserved stack memory by the thread count',
          'A loop removes the problem at no cost',
        ],
      },
      {
        prompt: 'Recursion is natural for walking a tree of categories, not just a chain. How do you traverse a tree of unknown depth without risking a stack overflow?',
        difficulty: 'advanced',
        keyPoints: [
          'Use an explicit stack (`ArrayDeque`) for depth-first order or a queue for breadth-first order',
          'Heap memory for the explicit stack is far larger than the thread stack and grows only as needed',
          'Keep a visited set if the structure could contain cycles or shared nodes',
          'Alternatively bound the depth at write time and keep recursion',
        ],
      },
    ],
    prerequisites: ['Call stack', 'Recursion'],
    versions: [],
    references: [
      { title: 'The Java Virtual Machine Specification, Java SE 21: 2.5.2 Java Virtual Machine Stacks', url: 'https://docs.oracle.com/javase/specs/jvms/se21/html/jvms-2.html#jvms-2.5.2', kind: 'spec' },
      { title: 'Python standard library: sys.setrecursionlimit', url: 'https://docs.python.org/3/library/sys.html#sys.setrecursionlimit', kind: 'official' },
    ],
    estimatedSeconds: 45,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'algorithms-complexity-006',
    tags: ['hidden-quadratic', 'list-pop', 'deque', 'membership-test'],
    difficulty: 'foundational',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'A batch job that slows down as volumes grow',
    prompt:
      'A Python batch job is called with about 500,000 jobs and a list of about 50,000 blocked customer ids. It took seconds a year ago and now takes far longer, although the code has not changed.\n\nSelect **every** line whose cost per execution grows with the size of a collection, making the whole function grow faster than linearly in its input sizes.',
    snippet: {
      language: 'python',
      code: code`
        def build_report(jobs, blocked_customers):
            # jobs: list of Job objects; blocked_customers: list of customer ids
            pending = list(jobs)
            seen_ids = set()
            lines = []
            while pending:
                job = pending.pop(0)
                if job.id in seen_ids:
                    continue
                seen_ids.add(job.id)
                if job.customer_id in blocked_customers:
                    continue
                lines.append(f"{job.id},{job.amount}")
            return "\n".join(lines)
      `,
    },
    answer: [7, 11],
    lineNotes: {
      '3': 'Copying the list is O(n), but it happens once. It does not change the growth rate of the function.',
      '8': '`seen_ids` is a `set`, so membership is an expected O(1) hash lookup.',
      '10': 'Adding to a set is expected O(1), amortized over occasional resizes.',
      '13': '`list.append` is amortized O(1).',
      '14': '`str.join` computes the total length first and copies each line once: linear in the size of the output.',
    },
    explanation:
      'Two lines hide a loop inside a call.\n\n**Line 7: `pending.pop(0)`.** A Python list is a dynamic array. Removing the first element shifts every remaining element one slot to the left, which is O(k) for a list of k elements. Done once per job, the total is about n²/2 element moves: roughly 1.25 × 10^11 for 500,000 jobs. Use `collections.deque` and `popleft()`, which is O(1), or simply iterate with `for job in jobs:`, since nothing is ever added to `pending`.\n\n**Line 11: `job.customer_id in blocked_customers`.** Membership in a list is a linear scan, so each job costs up to m comparisons: up to 2.5 × 10^10 in total for 500,000 jobs and 50,000 ids. Convert once with `blocked = set(blocked_customers)` and probe the set.\n\nWith both fixes the function is O(n + m), and each job costs a constant number of hash operations.',
    productionImplications:
      'Both patterns pass every unit test, because test inputs are small, and both degrade gradually as data grows, so nobody sees a cliff. Profilers attribute the time to `list.pop` or to the line with `in`, which looks innocent unless you know the data structure behind it. In code review, look for `pop(0)`, `insert(0, x)`, `x in some_list` and `list.remove(x)` inside loops, and the Java equivalents `ArrayList.remove(0)` and `List.contains`. When the input is a queue that is consumed from the front, the right structure is a deque.',
    misconceptions: [
      {
        claim: '`list.pop(0)` is as cheap as `list.pop()`.',
        correction:
          'Popping the last element is O(1). Popping the first shifts all remaining elements, which is O(n). The Python documentation calls this out as the reason `deque` exists.',
      },
      {
        claim: 'The `in` operator is a fast built-in, so it is constant time.',
        correction: 'Its cost depends on the container: expected O(1) for `set` and `dict`, O(n) for `list` and `tuple`.',
      },
    ],
    modelAnswer:
      'Two lines. pop zero on a list shifts every remaining element, so draining the list from the front is quadratic in the number of jobs. And the membership test against blocked customers is a linear scan of a list, so that is jobs times blocked customers. The set lookups, the appends and the join are all fine. I would iterate the jobs directly, or use a deque if it really is a queue, and convert the blocked ids to a set once. That makes the whole function linear.',
    followUps: [
      {
        prompt: 'Roughly how much faster would you expect the fixed version to be at these sizes, and why can you not just multiply the operation counts?',
        difficulty: 'intermediate',
        keyPoints: [
          'Operation counts drop from about 10^11 to about 10^6, so several orders of magnitude',
          'The shifts in `pop(0)` are a fast `memmove`, much cheaper per element than an interpreted comparison',
          'Measure with realistic sizes instead of extrapolating from counts',
        ],
      },
      {
        prompt: 'The job list no longer fits in memory and arrives as a stream. Which parts of the function have to change?',
        difficulty: 'advanced',
        keyPoints: [
          'Iterate the stream instead of materialising `pending`',
          '`seen_ids` grows with the number of distinct jobs; bound it by a time window, partition by id, or rely on an idempotent sink',
          'The blocked-customer set is small and can stay in memory',
          'Write output lines incrementally instead of joining one large string',
        ],
      },
    ],
    prerequisites: ['Python lists and sets', 'Big O notation'],
    versions: [],
    references: [
      { title: 'Python standard library: collections.deque', url: 'https://docs.python.org/3/library/collections.html#collections.deque', kind: 'official' },
      { title: 'Python wiki: TimeComplexity', url: 'https://wiki.python.org/moin/TimeComplexity', kind: 'official' },
    ],
    hints: ['What does a list have to do to its other elements when the first one is removed?'],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'algorithms-complexity-007',
    tags: ['pagination', 'offset', 'keyset-pagination', 'hidden-quadratic', 'sql'],
    difficulty: 'intermediate',
    format: 'complexity',
    interaction: 'numeric',
    title: 'Rows produced by an export that pages with OFFSET',
    prompt:
      'A nightly export reads a `payments` table of exactly 1,000,000 rows, which has a B-tree primary key on `id`. It reads 1,000 pages of 1,000 rows each with the query below, using offsets 0, 1,000, 2,000, … 999,000, and stops after the 1,000th page.\n\nAssume that for each query the database walks the index from the beginning, produces every row up to `offset + 1000`, and discards the first `offset` of them.\n\nHow many rows does the database produce in total over the 1,000 queries, counting discarded rows?',
    exhibits: [
      {
        id: 'query',
        kind: 'code',
        language: 'sql',
        code: code`
          SELECT id, amount, created_at
          FROM payments
          ORDER BY id
          LIMIT 1000 OFFSET :offset;
        `,
      },
    ],
    unit: 'rows',
    expected: 500500000,
    fullWithinPct: 2,
    partialWithinFactor: 2.1,
    explanation:
      'Page k (counting from 0) uses offset 1,000k, so the query produces 1,000k + 1,000 = 1,000 × (k + 1) rows and returns only the last 1,000.\n\nTotal = 1,000 × (1 + 2 + … + 1,000) = 1,000 × 500,500 = **500,500,000 rows**.\n\nThe export needs 1,000,000 rows and makes the database produce about 500 times as many. The cost per page grows linearly with the page number, so the total is **quadratic** in the number of pages: doubling the table quadruples the work, and the last pages are the slowest.\n\n**Keyset pagination** fixes it. Remember the last `id` of the previous page and ask for the next one directly:\n\n```sql\nSELECT id, amount, created_at\nFROM payments\nWHERE id > :last_id\nORDER BY id\nLIMIT 1000;\n```\n\nEach query descends the B-tree to `last_id` in O(log n) and reads 1,000 rows, so the export produces 1,000,000 rows in total. It also behaves better under concurrent writes: with `OFFSET`, a row inserted or deleted before the current position shifts later pages, so rows are skipped or repeated.',
    productionImplications:
      'Offset pagination is the default in many frameworks (`Pageable` in Spring Data, `LIMIT/OFFSET` in most ORMs), so exports, backfills and API clients that walk every page are quadratic by default. The symptom is a job whose duration grows faster than the table, with query times that rise steadily through the run. Use keyset (cursor) pagination for anything that walks a whole table or serves deep pages, expose an opaque cursor in public APIs instead of a page number, and make sure the sort key is unique (add `id` as a tie-breaker) so the cursor is unambiguous.',
    misconceptions: [
      {
        claim: 'With an index on the sort column, `OFFSET` jumps directly to the requested position.',
        correction:
          'A B-tree index can find a key quickly, not a position. The skipped rows still have to be produced and discarded, as the PostgreSQL documentation states.',
      },
      {
        claim: 'Each page costs the same because each returns 1,000 rows.',
        correction: 'The work is proportional to offset plus limit. The returned row count says nothing about how many rows were read.',
      },
    ],
    modelAnswer:
      'About half a billion: page k produces a thousand times k plus one rows, and summing that over a thousand pages gives a thousand times five hundred thousand five hundred, so 500.5 million rows to export one million. The database cannot jump to an offset, it has to walk past the skipped rows, so the cost per page grows linearly and the whole export is quadratic in the number of pages. I would switch to keyset pagination: where id is greater than the last id seen, order by id, limit a thousand. Each page is then a short index descent plus a thousand rows, a million rows in total, and pages also stop shifting when rows are inserted during the export.',
    followUps: [
      {
        prompt: 'The export must be sorted by `created_at`, which is not unique. How do you build the keyset query?',
        difficulty: 'intermediate',
        keyPoints: [
          'Sort by (`created_at`, `id`) so the order is total',
          'Use a row-value comparison: `WHERE (created_at, id) > (:last_created_at, :last_id)`',
          'Back it with a composite index on (`created_at`, `id`)',
          'Comparing on `created_at` alone skips or repeats rows that share a timestamp',
        ],
      },
      {
        prompt: 'A public API offers "jump to page 500". What are your options if you move to cursors?',
        difficulty: 'advanced',
        keyPoints: [
          'Cursors support next and previous, not random access to a page number',
          'Most users do not need deep random access; offer filters and search instead',
          'If page numbers are required, cap the maximum offset or precompute page boundaries',
          'Opaque cursors let the server change the underlying key later',
        ],
      },
    ],
    prerequisites: ['B-tree indexes', 'Arithmetic series'],
    versions: [],
    references: [
      { title: 'PostgreSQL 17 documentation: LIMIT and OFFSET', url: 'https://www.postgresql.org/docs/17/queries-limit.html', kind: 'official' },
      { title: 'Use The Index, Luke: Paging Through Results', url: 'https://use-the-index-luke.com/sql/partial-results/fetch-next-page', kind: 'article' },
    ],
    hints: ['How many rows does the query for page k produce?', 'Sum that over k = 0 to 999.'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'algorithms-complexity-008',
    tags: ['hidden-quadratic', 'slicing', 'bytes', 'memoryview', 'parsing'],
    difficulty: 'advanced',
    format: 'complexity',
    interaction: 'numeric',
    title: 'Bytes copied while splitting a buffer into frames',
    prompt:
      'A Python service splits a binary message of exactly 1,048,576 bytes (1 MiB) into fixed 64-byte frames with the function below. `buf` is a `bytes` object; slicing a `bytes` object creates a new `bytes` object containing a copy of the selected range.\n\nOver one call, approximately how many bytes in total are copied by the statement `buf = buf[64:]`?',
    exhibits: [
      {
        id: 'parser',
        kind: 'code',
        language: 'python',
        code: code`
          def split_frames(buf: bytes) -> list[bytes]:
              frames = []
              while buf:
                  frames.append(buf[:64])
                  buf = buf[64:]
              return frames
        `,
      },
    ],
    unit: 'bytes',
    expected: 8589410304,
    fullWithinPct: 5,
    partialWithinFactor: 2.1,
    explanation:
      'Let N = 1,048,576 and F = N / 64 = 16,384 frames. After the k-th frame is taken, `buf[64:]` copies the N − 64k bytes that remain:\n\nTotal = Σ (N − 64k) for k = 1 … F = F × N − 64 × F(F + 1)/2 = 17,179,869,184 − 8,590,458,880 = **8,589,410,304 bytes**, about N²/128 or 8.6 GB.\n\nThe function copies about 8,000 times the size of its input. Each step copies what is left, so the total is an arithmetic series and the cost is **quadratic** in the message size: a 2 MiB message costs four times as much. (The `buf[:64]` slices copy only 64 bytes each, N bytes in total.)\n\nTwo linear alternatives:\n\n```python\n# index arithmetic: each byte is copied once\nframes = [buf[i:i + 64] for i in range(0, len(buf), 64)]\n\n# memoryview: slicing a view copies nothing until bytes are needed\nview = memoryview(buf)\nframes = [view[i:i + 64] for i in range(0, len(view), 64)]\n```\n\nThe general rule: consuming a sequence by repeatedly slicing off its head is quadratic whenever slicing copies. That holds for Python `bytes`, `str` and `list`, and for Java `String.substring`, which has copied since Java 7u6.',
    productionImplications:
      'This pattern is common in hand-written protocol parsers, socket read loops that append to and trim a buffer, and recursive-descent parsers that pass `text[1:]` to the next call. It is invisible with small messages and becomes the dominant cost, plus heavy allocation and garbage collection, as soon as someone sends a large payload, which also makes it a cheap denial-of-service vector. Keep an offset into an immutable buffer, use `memoryview`, or use a growable buffer designed for consumption from the front. Test parsers with inputs several orders of magnitude larger than typical.',
    misconceptions: [
      {
        claim: 'Slicing is a cheap view onto the original data.',
        correction:
          'For `bytes`, `str` and `list` in Python, a slice is a new object with a copy of the elements. `memoryview` (and NumPy arrays) provide real views.',
      },
      {
        claim: 'The loop runs n/64 times, so it is linear.',
        correction: 'The iteration count is linear, but each iteration copies the remaining buffer, which is O(n). Linear iterations times linear work is quadratic.',
      },
    ],
    modelAnswer:
      'About eight and a half billion bytes. There are sixteen thousand frames, and each iteration copies whatever remains, so it is N minus 64 k summed over k, which is roughly N squared over 128: 8.6 gigabytes copied to parse one megabyte. The loop count is linear, but the work inside it is linear too, so the function is quadratic. I would index into the buffer with an offset, or slice a memoryview, so every byte is copied at most once. This is a classic way for a parser to become a denial-of-service target, so I would also test it with very large inputs.',
    followUps: [
      {
        prompt: 'How would you have found this in production if you had not read the code?',
        difficulty: 'advanced',
        keyPoints: [
          'Latency grows faster than payload size; plot duration against message size',
          'A CPU profiler shows time in the slicing line and in allocation or memory copying',
          'Allocation rate and garbage-collection activity are far higher than the payload size explains',
          'A benchmark with doubling input sizes shows a fourfold increase in time',
        ],
      },
      {
        prompt: 'The frames arrive from a socket in chunks of arbitrary size. Design the buffering so the parser stays linear.',
        difficulty: 'advanced',
        keyPoints: [
          'Append incoming chunks to a growable buffer and keep a read offset instead of trimming after every frame',
          'Compact (discard the consumed prefix) only occasionally, for example when the offset passes half the buffer, so each byte is moved a bounded number of times',
          'Alternatively keep a list of chunks and assemble a frame only when it spans a boundary',
          'Bound the buffer size to protect against a peer that never completes a frame',
        ],
      },
    ],
    prerequisites: ['Arithmetic series', 'Immutable sequences'],
    versions: [],
    references: [
      { title: 'Python standard library: memoryview', url: 'https://docs.python.org/3/library/stdtypes.html#memoryview', kind: 'official' },
      { title: 'Python standard library: Common sequence operations', url: 'https://docs.python.org/3/library/stdtypes.html#common-sequence-operations', kind: 'official' },
    ],
    hints: ['How many bytes remain to be copied after the k-th frame has been taken?', 'Sum N − 64k for k from 1 to N/64.'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'algorithms-complexity-009',
    tags: ['regex', 'backtracking', 'redos', 'exponential-time'],
    difficulty: 'expert',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'A display-name validator that pins a CPU',
    prompt:
      'A sign-up endpoint running on Python 3.11 validates display names with the function below. Normal sign-ups take microseconds, but requests with names such as `"a" * 30 + "!"` keep a worker at 100% CPU until they time out.\n\nSelect **all** statements that are true.',
    exhibits: [
      {
        id: 'validator',
        kind: 'code',
        language: 'python',
        code: code`
          import re

          DISPLAY_NAME = re.compile(r"^([a-zA-Z0-9]+\s?)*$")

          def is_valid_display_name(name: str) -> bool:
              return DISPLAY_NAME.match(name) is not None
        `,
      },
    ],
    options: [
      {
        id: 'splits',
        text: 'Before failing at the final `!`, the engine tries every way of splitting the run of letters among repetitions of the group, and that number doubles with each extra letter.',
        rationale:
          'True. `[a-zA-Z0-9]+` and the outer `*` can share a run of letters in 2^(n−1) ways, and since `\\s?` may match nothing, every division is a legal path. A backtracking engine explores them all before concluding there is no match.',
      },
      {
        id: 'rewrite',
        text: 'The rewrite `^(?:[a-zA-Z0-9]+(?:\\s[a-zA-Z0-9]+)*\\s?)?$` accepts exactly the same names and rejects such input in linear time.',
        rationale:
          'True. Every repetition of the inner group must start with a whitespace character, so a run of letters can only be matched in one way. The language is unchanged: empty, or words separated by single whitespace characters with an optional trailing one.',
      },
      {
        id: 'compile',
        text: 'The time goes into compiling the pattern on every call; caching the compiled object across requests would remove the problem.',
        rationale:
          'False. The pattern is already compiled once at module level. The cost is in matching, and it depends on the input, not on compilation.',
      },
      {
        id: 'truncate',
        text: 'Rejecting names longer than 1,000 characters before matching bounds the work to a few milliseconds and makes the check safe.',
        rationale:
          'False. Thirty characters already take tens of seconds, and every extra character doubles that. A length cap helps only if it is small enough for the worst case, which for this pattern means a few dozen characters.',
      },
      {
        id: 'linear-engines',
        text: 'Linear-time engines such as RE2 cannot blow up on any pattern, and give up features such as backreferences.',
        rationale:
          'True. RE2 simulates an automaton over the input and guarantees time linear in the input size. Backreferences cannot be expressed that way, so RE2 does not support them.',
      },
      {
        id: 'dfa',
        text: 'Python\'s `re` compiles this pattern into a deterministic automaton, so the slowdown must come from elsewhere, such as Unicode handling in `\\s`.',
        rationale:
          'False. CPython\'s `re` is a backtracking engine. That is what lets it support backreferences and lookaround, and what exposes it to exponential backtracking.',
      },
    ],
    answer: ['splits', 'rewrite', 'linear-engines'],
    explanation:
      'This is **catastrophic backtracking**, the cause of regular-expression denial of service (ReDoS).\n\nThe group `([a-zA-Z0-9]+\\s?)` repeated by `*` can consume a run of n letters as one repetition, or two, or n, with the split points anywhere: 2^(n−1) ways. On a valid name the first attempt succeeds. On `"a" * 30 + "!"` every attempt reaches the `!`, fails at `$`, and the engine backtracks into the next division. Measured on Python 3.11, each additional letter roughly doubles the time; 24 letters took about a second, so 30 letters take about a minute and 40 letters would take about a day.\n\nThe fix is to make the pattern **unambiguous**: give every way of matching a string only one path. In `^(?:[a-zA-Z0-9]+(?:\\s[a-zA-Z0-9]+)*\\s?)?$` a repetition cannot start until a whitespace character has been consumed, so the letters of a word belong to exactly one quantifier. Since Python 3.11, `re` also supports possessive quantifiers and atomic groups, which forbid backtracking into what they matched: `^([a-zA-Z0-9]++\\s?)*$` fails just as fast.\n\nEngines that guarantee linear time, such as RE2 or Rust\'s `regex` crate, are immune by construction and give up backreferences and some lookaround.\n\nA note on Java: `java.util.regex` is also a backtracking engine, but on JDK 17 and 21 this particular pattern fails quickly, because the engine memoizes some failed repetitions of a group. That is an implementation optimisation, not a guarantee for every pattern, so the design rules are the same.',
    productionImplications:
      'Any regular expression applied to user-controlled input is part of the attack surface: validation of names, emails and URLs, log parsing, routing rules and WAF rules have all caused outages this way. Review patterns for nested or adjacent quantifiers that can match the same characters, prefer simple anchored patterns or hand-written parsers for validation, cap input length before matching, and run untrusted patterns or inputs on a linear-time engine. Because matching cannot be interrupted from inside in CPython, a slow match blocks its worker until the request times out; under a handful of malicious requests a whole pool can stall.',
    misconceptions: [
      {
        claim: 'A regular expression runs in time linear in the input.',
        correction:
          'Only automaton-based engines guarantee that. The backtracking engines in Python, Java, JavaScript, Perl and .NET can take exponential time on ambiguous patterns.',
      },
      {
        claim: 'ReDoS needs long inputs, so length limits in the kilobytes are protection enough.',
        correction:
          'Exponential backtracking makes a few dozen characters sufficient. The limit must be derived from the pattern, or the pattern made unambiguous.',
      },
    ],
    modelAnswer:
      'This is catastrophic backtracking. The inner plus and the outer star can split a run of letters in two to the n minus one ways, the optional whitespace makes every split legal, and when the trailing exclamation mark makes the match fail, Python\'s backtracking engine tries all of them. So the rewrite that forces a whitespace between repetitions is right, because each string then has only one parse, and it is the same language. RE2-style engines are immune because they run in linear time, at the cost of features like backreferences. Compilation has nothing to do with it, Python\'s re is not a DFA, and a thousand-character limit does nothing when thirty characters already take a minute. On 3.11 or later I could also use a possessive quantifier or an atomic group.',
    followUps: [
      {
        prompt: 'How would you find other vulnerable patterns in a large codebase before an attacker does?',
        difficulty: 'advanced',
        keyPoints: [
          'Static analysis for ambiguous constructs: nested quantifiers, alternations whose branches overlap, adjacent quantifiers over the same character class',
          'Dedicated ReDoS checkers and fuzzing with generated near-miss inputs and a time budget',
          'Inventory where patterns meet untrusted input; internal-only patterns matter less',
          'Add a regression test with a pathological input and a timeout for each fixed pattern',
        ],
        modelAnswer:
          'I would start with an inventory of patterns that are applied to untrusted input, since those are the ones that matter. Then I would look for ambiguity: a quantified group containing a quantifier, alternatives that can match the same text, or two adjacent quantifiers over overlapping character classes. There are checkers that do this statically, and fuzzing with near-miss inputs under a time budget finds the rest. For every pattern I fix, I add a test with the pathological input and a timeout, so the problem cannot come back.',
      },
      {
        prompt: 'You cannot change the pattern quickly because it comes from customer-defined routing rules. How do you protect the service?',
        difficulty: 'expert',
        keyPoints: [
          'Evaluate customer-supplied patterns with a linear-time engine (RE2 bindings) and reject unsupported features at save time',
          'Validate patterns when they are saved, including a timed test against adversarial inputs',
          'Isolate evaluation: a separate worker pool or process with a hard timeout that can be killed',
          'Cap input length and pattern complexity, and monitor match latency per rule',
        ],
        modelAnswer:
          'Customer-defined patterns are untrusted code, so I would not run them on a backtracking engine at all. I would evaluate them with a linear-time engine such as RE2 and reject features it does not support when the rule is saved, with a clear message. Until that is in place, I would run matching in a separate process pool with a hard timeout, because in CPython I cannot interrupt a running match from another thread, and I would cap input length and record match latency per rule so a slow rule is visible and can be disabled.',
      },
    ],
    prerequisites: ['Regular expressions', 'Exponential growth'],
    versions: [
      { tech: 'Python', range: '3.11+', note: 'Possessive quantifiers and atomic groups, mentioned as a fix, were added to the re module in 3.11.' },
      { tech: 'Java', range: '17 and 21', note: 'Measured: this exact pattern fails quickly on JDK 17 and 21; other patterns may still backtrack badly.' },
    ],
    references: [
      { title: 'Python standard library: re (regular expression syntax)', url: 'https://docs.python.org/3/library/re.html', kind: 'official' },
      { title: 'RE2 syntax reference', url: 'https://github.com/google/re2/wiki/Syntax', kind: 'official' },
      { title: 'OWASP: Regular expression Denial of Service (ReDoS)', url: 'https://owasp.org/www-community/attacks/Regular_expression_Denial_of_Service_-_ReDoS', kind: 'article' },
      { title: 'Russ Cox: Regular Expression Matching Can Be Simple And Fast', url: 'https://swtch.com/~rsc/regexp/regexp1.html', kind: 'article' },
    ],
    estimatedSeconds: 180,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07', fingerprint: 'fb1baabdc802f382', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against OWASP ReDoS page (path count doubles per extra character), RE2 syntax wiki (backreferences and lookaround unsupported), Cox, Regular Expression Matching Can Be Simple And Fast (linear-time automata), and an executed Python 3.11 equivalence and timing test of the rewrite.' },
  },
  {
    id: 'algorithms-complexity-010',
    tags: ['code-review', 'n-plus-one', 'hidden-quadratic', 'constant-factors', 'latency'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'Reviewing the cost of an order-summary endpoint',
    prompt:
      'In a code review you are shown the method below, which backs an endpoint listing a customer\'s orders with their discounted totals. Most customers have a few dozen orders, but business customers can have 5,000 orders with about 3 line items each, and there are 2,000 active discounts. Each repository call is one database round trip of about 1 ms.\n\nWalk through the cost of this method: which parts grow with which inputs, what dominates for the largest customers, and what you would change, in which order.',
    exhibits: [
      {
        id: 'service',
        title: 'Sketch, not a complete program: the repository and domain types are assumed',
        kind: 'code',
        language: 'java',
        code: code`
          public List<OrderSummary> summaries(long customerId) {
              List<Order> orders = orderRepository.findByCustomerId(customerId);
              List<Discount> discounts = discountRepository.findAllActive();
              List<OrderSummary> result = new ArrayList<>();
              for (Order order : orders) {
                  List<LineItem> items = lineItemRepository.findByOrderId(order.id());
                  BigDecimal total = BigDecimal.ZERO;
                  for (LineItem item : items) {
                      BigDecimal price = item.price();
                      for (Discount discount : discounts) {
                          if (discount.sku().equals(item.sku())) {
                              price = discount.applyTo(price);
                          }
                      }
                      total = total.add(price);
                  }
                  result.add(new OrderSummary(order.id(), total));
                  result.sort(Comparator.comparing(OrderSummary::total).reversed());
              }
              return result;
          }
        `,
      },
    ],
    rubric: [
      { id: 'n-plus-one', text: 'Identifies one line-item query per order (N+1) and estimates it: 5,000 round trips at about 1 ms is about 5 seconds', weight: 3, level: 'must' },
      { id: 'discount-scan', text: 'Identifies the discount scan as O(line items × discounts), about 30 million comparisons, and proposes a map from SKU to discounts built once', weight: 3, level: 'must' },
      { id: 'sort-in-loop', text: 'Notices the sort inside the loop, which makes sorting quadratic in the number of orders, and moves it after the loop', weight: 2, level: 'must' },
      { id: 'dominant', text: 'Ranks by measured or estimated cost rather than by Big O: the round trips dominate even though the in-memory loops have the worse growth rate', weight: 3, level: 'senior' },
      { id: 'fix-queries', text: 'Fixes the queries concretely: one query for all line items of the customer\'s orders (IN list or join), or aggregation in SQL', weight: 2, level: 'senior' },
      { id: 'semantics', text: 'Checks behaviour the rewrite must preserve, such as several discounts for one SKU being applied in sequence', weight: 1, level: 'senior' },
      { id: 'unbounded', text: 'Questions the unbounded response: pagination or limits for customers with thousands of orders, and memory per request', weight: 2, level: 'staff' },
      { id: 'verify', text: 'Proposes to verify with a test or benchmark at the large-customer size and to watch query counts per request in production', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Calls the method O(n) because it has one visible loop over orders',
      'Proposes caching or parallel streams before removing the per-order queries',
      'Optimises the discount loop first without estimating the cost of the database calls',
      'Moves the sort but leaves 5,000 round trips in place and calls it fixed',
    ],
    explanation:
      'Let n be the number of orders, m the line items per order and d the number of discounts.\n\n**Database round trips: O(n) queries.** One `findByOrderId` per order is the N+1 pattern. For 5,000 orders at 1 ms each that is about **5 seconds** of pure waiting, before any computation. This dominates.\n\n**Discount matching: O(n × m × d).** 15,000 line items × 2,000 discounts = 30 million `equals` calls on short strings: on the order of 100 ms (about 0.1 s in a measurement on one machine). Worse growth, smaller cost today. Build `Map<String, List<Discount>>` by SKU once, outside the loop, and the matching becomes O(n × m). Preserve the semantics: if several discounts share a SKU, they are applied in sequence, so the map must keep a list in the original order.\n\n**Sorting inside the loop.** `result.sort` runs after every insert. Each call is at least linear, because the sort must look at every element; TimSort is adaptive and handles a sorted list plus one element in roughly linear time, so the total is about n²/2 comparisons: about 12.5 million `BigDecimal` comparisons for 5,000 orders. Sort once after the loop: O(n log n).\n\n**Order of fixes.** Remove the N+1 first: fetch all line items for the customer\'s orders in one query (`WHERE order_id IN (...)` in batches, or a join on `customer_id`), and group them by order in memory with a hash map. Then index the discounts by SKU and move the sort out of the loop. Total: three queries and O(n × m + d + n log n) in memory, which is small next to the round trips.\n\n**Beyond the method.** A response of 5,000 summaries is itself a design question: paginate (with keyset pagination) or compute totals in SQL with a join and `GROUP BY`. Add a test that counts queries for a customer with many orders, so the N+1 cannot return unnoticed.',
    productionImplications:
      'Big O tells you how cost grows; it does not tell you which term is largest at today\'s sizes. A network round trip costs roughly a million times more than a string comparison (about 1 ms against about 1 ns), so an O(n) loop of queries usually beats an O(n²) loop of comparisons to the top of the profile. Tracing per request (query count and time spent in the database) makes N+1 patterns visible immediately, and a query-count assertion in integration tests prevents regressions. The in-memory hidden quadratics still matter: they are the ones that surprise you a year later when the data has grown.',
    misconceptions: [
      {
        claim: 'The term with the worst Big O is always the one to fix first.',
        correction:
          'Constant factors differ by orders of magnitude between memory operations and I/O. Estimate or measure each term at real sizes before choosing.',
      },
      {
        claim: 'Sorting an already sorted list is O(n log n), so sorting in the loop costs O(n² log n).',
        correction:
          'Adaptive sorts such as TimSort, used by `List.sort` for objects, detect existing runs and take about linear time on nearly sorted input. The loop is still quadratic, just not worse.',
      },
    ],
    modelAnswer:
      'I would separate I/O from computation. The method makes one line-item query per order, so for the large customers that is five thousand round trips, about five seconds, and that dominates everything else. The discount matching is orders times items times discounts, around thirty million string comparisons, which is on the order of a tenth of a second today but grows the fastest. And sorting inside the loop makes the sorting quadratic in the number of orders, roughly twelve million comparisons, for no reason.\n\nSo my order is: first, load all line items for the customer\'s orders in one query and group them by order id in a map. Second, build a map from SKU to its discounts once, keeping the order in which discounts are applied when several share a SKU. Third, sort once after the loop. That gives three queries and near-linear work. Then I would question whether the endpoint should return five thousand rows at all, or paginate, and I would add an integration test that asserts the number of queries for a big customer, so the N+1 does not come back.',
    followUps: [
      {
        prompt: 'The ORM hides the queries: `order.getLineItems()` is a lazy collection. How do you detect and fix the same N+1 pattern?',
        difficulty: 'advanced',
        keyPoints: [
          'Enable SQL logging or statistics in tests and count statements per request',
          'Use a fetch join or entity graph for this use case, or batch fetching of the lazy collection',
          'Avoid making the association eager globally, which moves the cost to every other query',
          'Combined with a limit or pagination, a fetch join makes Hibernate load all matching rows and apply the limit in memory; fetch the page of parents first and load their collections in a second query or with batch fetching',
        ],
        modelAnswer:
          'With lazy collections the loop looks harmless, so I rely on measurement: in integration tests I enable the ORM\'s statistics or a query-counting data source and assert the number of statements per request. To fix it I fetch the collection for this use case only, with a fetch join or an entity graph, or I enable batch fetching so the lazy loads are grouped into IN queries. I would not make the association eager everywhere, because that just moves the cost into every other query. And I would not combine a collection fetch join with pagination, because the Hibernate guide advises against fetch joins in paged queries.',
      },
      {
        prompt: 'The totals are needed for a dashboard that shows the top 20 customers by discounted order value across 2 million customers. Does your design still work?',
        difficulty: 'expert',
        keyPoints: [
          'Per-customer computation in the application does not scale to a global ranking',
          'Aggregate in the database with a join and GROUP BY, or maintain a precomputed total per customer updated when orders change',
          'Top 20 needs either a full aggregation or a maintained ordered structure (an index on the stored total, or a sorted set)',
          'Discount rules that change retroactively force recomputation; decide whether totals are as of order time',
        ],
        modelAnswer:
          'No. Looping over customers in the application would be two million times the work I just optimised. A global ranking needs the totals in one place: either an aggregation query that joins orders, items and discounts and groups by customer, run periodically, or a total per customer that is maintained whenever an order changes and indexed so the top twenty is a short index scan. The second is cheaper to read but needs a clear rule for discounts: if a discount changes, do old orders change their value? Usually the value should be fixed at order time, which also makes the maintained total stable.',
      },
    ],
    prerequisites: ['Big O notation', 'N+1 query problem', 'Hash maps'],
    versions: [],
    references: [
      { title: 'List.sort (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/List.html#sort(java.util.Comparator)', kind: 'official', locator: 'sort(Comparator): stable; implementation note on the adaptive merge sort (about n comparisons for nearly sorted input)' },
      { title: 'Hibernate Query Language guide (6.6)', url: 'https://docs.hibernate.org/orm/6.6/querylanguage/html_single/Hibernate_Query_Language.html', kind: 'official', locator: 'Limits and offsets (fetch joins with limits are applied in memory); Association fetching' },
      { title: 'Hibernate ORM User Guide: Fetching', url: 'https://docs.jboss.org/hibernate/orm/6.6/userguide/html_single/Hibernate_User_Guide.html#fetching', kind: 'official', locator: 'Chapter 12 (fetch strategies SELECT, JOIN, BATCH; the N+1 pattern; Batch fetching) and HQL join fetch (Fetch joins and paged queries)' },
      { title: 'Introduction to Algorithms (Cormen, Leiserson, Rivest, Stein)', kind: 'book', locator: 'Chapter 3, Characterizing Running Times: asymptotic notation and its limits' },
    ],
    estimatedSeconds: 480,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'references', 'explanation', 'rubric'], limitations: 'Counts and timings were measured outside the item (stub types, JDK 21); the exhibit is a sketch and is not recorded as compiled. The CLRS reference was not read. Judgement on fix order was read for balance, not verified.', fingerprint: '43bd0645963d886b' },
  },
  {
    id: 'algorithms-complexity-011',
    tags: ['amortized-analysis', 'dynamic-array', 'two-pointers', 'hash-table-resizing'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'What an amortized bound claims',
    prompt:
      'A teammate reviews performance notes that use the word "amortized". **Select all statements that use it correctly.**',
    options: [
      {
        id: 'doubling',
        text: 'Appending n items one by one to a dynamic array that doubles its capacity when full does O(n) work in total, so each append is O(1) amortized, although one append that triggers a resize costs O(n).',
        rationale:
          'Correct. The occasional resize is paid for by the many cheap appends before it. The bound is about the total cost of the whole sequence divided by its length.',
      },
      {
        id: 'two-pointer',
        text: 'In a two-pointer scan over n items, the inner `while` loop can run many times for one outer step, but each pointer only moves forward and never passes n, so the total is O(n) and the cost per step is O(1) amortized.',
        rationale:
          'Correct. Counting the total number of pointer moves over the whole run gives at most 2n, whatever the data looks like. That is aggregate analysis, with no probability involved.',
      },
      {
        id: 'resize',
        text: 'A hash table that grows its bucket array by a constant factor when its load limit is reached does O(n) rehash work at a resize, but averaged over the inserts since the previous resize that is O(1) per insert.',
        rationale:
          'Correct. The elements moved at each resize are paid for by the inserts that filled the table since the last one, so the resize work adds a constant per insert.',
      },
      {
        id: 'random-inputs',
        text: 'Amortized cost is the cost averaged over random inputs, so an amortized O(1) claim only holds when the keys or values are drawn at random.',
        rationale:
          'That describes **expected** (average-case) cost, which depends on a probability assumption about the input. An amortized bound holds for the worst possible sequence of operations.',
      },
      {
        id: 'each-op',
        text: 'If an operation is amortized O(1), every single call of it finishes in constant time, so it is safe on a latency-critical path.',
        rationale:
          'An amortized bound limits the total over a sequence, not each call. A single call may cost O(n), which shows up as a latency spike on a request that happens to trigger the resize.',
      },
      {
        id: 'best-case',
        text: 'Amortized cost is the cost of the cheapest operations in a sequence, because the expensive ones are rare and can be ignored.',
        rationale:
          'The expensive operations are not ignored: their cost is included in the total and spread over the sequence. Ignoring them would give a best-case figure.',
      },
      {
        id: 'single-resize',
        text: 'Because one resize copies every element, appending to a dynamic array is O(n) amortized per append.',
        rationale:
          'This takes the worst single call as the cost of every call. A resize happens only after many cheap appends, and the total copying for n appends stays below about 2n elements when capacity doubles.',
      },
    ],
    answer: ['doubling', 'two-pointer', 'resize'],
    explanation:
      'In the standard analysis, **amortized cost** is the total cost of a sequence of operations, in the worst case over all sequences of that length, divided by the number of operations. No probability is involved, which separates it from expected cost.\n\nThree standard examples:\n\n- **Dynamic array append.** With doubling, resizes copy 1, 2, 4, ... elements, a geometric sum below 2n for n appends. The total is O(n), so O(1) per append, while a single append can cost O(n).\n- **Two-pointer and sliding-window loops.** A nested loop looks quadratic, but if each pointer only advances, the total number of moves is at most 2n. The cost is charged to the pointer moves, not to the outer iterations.\n- **Hash table resizing.** Rehashing is O(n) once per resize, and resizes are triggered by a number of inserts proportional to the table size, so the cost per insert stays constant.\n\nThe wrong statements each shift the meaning: averaging over random inputs is expected cost, the cheapest calls give a best case, and treating one expensive call as typical overstates the cost. An amortized bound also says nothing about the latency of the worst single call.',
    productionImplications:
      'Amortized O(1) is the right figure for throughput and total CPU, and the wrong one for tail latency. A request that triggers a resize of a large `ArrayList` or `HashMap` pays for it alone, so services with strict latency targets presize collections when the final size is known, or avoid structures that rehash everything at once. Always ask whether a claim is about the total over many operations or about each call.',
    misconceptions: [
      {
        claim: 'Amortized and average-case mean the same thing.',
        correction:
          'Average-case cost needs a probability distribution over inputs. Amortized cost needs none: it is a worst-case guarantee for a sequence of operations.',
      },
      {
        claim: 'An amortized O(1) operation never takes longer than O(1).',
        correction: 'Individual calls can be expensive. Only the total over a sequence is bounded.',
      },
    ],
    modelAnswer:
      'Amortized cost is the total cost of a worst-case sequence of operations divided by the number of operations, so it needs no randomness. Appending to a doubling array is the classic case: one append may copy n elements, but n appends copy fewer than two n in total, so each is constant on average. A two-pointer loop is the same idea, because the pointers only move forward and the total moves are bounded by two n even though the inner loop looks nested. Hash table resizing works the same way. What I would not say is that each call is constant: the guarantee is about the total, so tail latency can still spike on the call that resizes.',
    followUps: [
      {
        prompt: 'How does amortized O(1) differ from the expected O(1) of a hash table lookup?',
        difficulty: 'intermediate',
        keyPoints: [
          'Expected cost averages over a probability distribution, for example over hash values of random keys',
          'Amortized cost holds for every sequence, with no distribution assumed',
          'A hash table insert is both: expected O(1) for the bucket work and amortized O(1) for resizing',
        ],
      },
      {
        prompt:
          'A service appends to a very large list on every request and has occasional latency spikes. What would you check?',
        difficulty: 'advanced',
        keyPoints: [
          'Whether the spike coincides with a resize: copying a large backing array stalls that one request',
          'Presize the collection if the size is known or can be estimated',
          'Allocation of the new array can also trigger garbage collection pressure',
        ],
      },
    ],
    prerequisites: ['Big O notation', 'Dynamic arrays'],
    versions: [],
    references: [
      {
        title: 'ArrayList (Java SE 21 API): amortized constant time for add',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/ArrayList.html',
        kind: 'official',
      },
      {
        title: 'HashMap (Java SE 21 API): rehash when entries exceed load factor times capacity, about twice the buckets',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/HashMap.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: 'c7203b9489a33939',
      limitations:
        'Checked against the ArrayList and HashMap Javadoc. The definition of amortized cost and the two-pointer argument are the standard analysis, not checked against a cited source. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'algorithms-complexity-012',
    tags: ['amortized-analysis', 'expected-cost', 'worst-case', 'growth-policy'],
    difficulty: 'advanced',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Amortized, expected and worst-case cost of a growing list',
    prompt:
      'Two teams implement an array-backed list. Team A starts at capacity 1 and doubles the capacity whenever the array is full. Team B adds a fixed 1,000 slots whenever it is full. Both start empty, and a resize allocates a new array and copies every element.\n\n**Select all statements that are correct.**',
    options: [
      {
        id: 'a-amortized',
        text: 'For Team A the cost of one append is O(n) in the worst case but O(1) amortized, and no assumption about the data is needed for that.',
        rationale:
          'Correct. Doubling makes the resize sizes a geometric series, so the copying over n appends totals O(n) for every possible sequence. The worst single call stays O(n).',
      },
      {
        id: 'b-quadratic',
        text: 'For Team B, n appends copy about n^2 / 2,000 elements in total, so the amortized cost per append grows linearly with n.',
        rationale:
          'Correct. Resizes happen every 1,000 appends and the k-th one copies about 1,000 k elements. For n = 1,000,000 that is roughly 500 million copies, against about 1 million for doubling.',
      },
      {
        id: 'expected-needs-model',
        text: 'An "expected O(1)" claim, such as for a hash table lookup, is a different kind of statement from an amortized one, because it relies on a probability assumption about the keys or the hash function.',
        rationale:
          'Correct. Expected cost averages over a distribution. Amortized cost averages over a sequence of operations and holds for the worst sequence.',
      },
      {
        id: 'large-step',
        text: 'If the fixed step is made large enough, for example 1,000,000 slots, Team B also becomes amortized O(1) per append.',
        rationale:
          'A larger constant reduces the work for realistic sizes but not asymptotically: the number of resizes still grows linearly with n, so the total copying still grows as n squared once n is much larger than the step.',
      },
      {
        id: 'only-two',
        text: 'Only a growth factor of exactly 2 gives an amortized O(1) append. A factor such as 1.5 gives a worse bound.',
        rationale:
          'Any constant factor greater than 1 gives a geometric series and so an amortized O(1) bound. The factor changes the constant (copies per append and wasted space), not the bound.',
      },
      {
        id: 'average-of-random',
        text: "Team A's amortized O(1) bound is an average over random insertion sequences, so a sequence chosen by an adversary can force O(n) per append.",
        rationale:
          'The bound does not depend on the sequence. Whatever the operations, doubling means the total copying over n appends stays below about 2n.',
      },
    ],
    answer: ['a-amortized', 'b-quadratic', 'expected-needs-model'],
    explanation:
      '**Doubling.** After a resize the array has room for as many new elements as it holds. The next resize therefore copies twice as many elements as the previous one, after twice as many appends. Resize costs form 1, 2, 4, ... up to about n, which sums to less than 2n. The total for n appends is O(n), so the amortized cost per append is O(1), and the bound holds for every sequence. A growth factor of 1.5 gives the same kind of series with a larger constant.\n\n**Fixed step c.** The array is resized every c appends, and each resize copies everything present. Total copying is c + 2c + 3c + ... up to n, about n^2 / (2c). That is quadratic in n, so the amortized cost per append is O(n / c), which is linear in n for any fixed c. A large c delays the problem but cannot remove it.\n\n**Three kinds of cost.** Worst-case cost is for one call (O(n) for either team). Amortized cost is for a call averaged over a worst-case sequence, no probability. Expected cost averages over a probability distribution, for example hash lookups assuming the keys spread evenly. The first two are guarantees, while expected cost holds only if the assumption about the data holds.',
    productionImplications:
      'Growth policy is a performance decision hidden inside a library. In OpenJDK, `ArrayList` and `HashMap` grow geometrically (an implementation detail: the `ArrayList` Javadoc only promises amortized constant time for `add`), and hand-rolled buffers that grow by a fixed increment pass tests on small data and degrade quadratically on large inputs, for example when accumulating a response body or a batch in a loop. If you build a growable buffer, grow it by a factor, and presize it when you know the size.',
    misconceptions: [
      {
        claim: 'Growing by a big fixed chunk is as good as growing by a factor.',
        correction:
          'A fixed chunk makes the number of resizes proportional to n, so total copying is quadratic. Only growth proportional to the current size keeps the total linear.',
      },
      {
        claim: 'Amortized O(1) is an average-case result that depends on the data.',
        correction:
          'It is a worst-case guarantee over any sequence of operations. Average-case (expected) cost is the one that depends on assumptions about the input.',
      },
    ],
    modelAnswer:
      'There are three different claims. Worst-case is the cost of one call, which is O of n for a resize in both teams. Amortized is the total cost of a worst-case sequence divided by its length, with no randomness. Expected is an average over a probability assumption, like hash lookups with evenly spread keys. Team A doubles, so resizes copy one, two, four and so on, a geometric sum under two n, which is amortized constant for every sequence. Team B adds a fixed step, so the resizes copy c, two c, three c and so on, about n squared over two c in total, and the amortized cost per append grows with n. A bigger step only moves the problem out. And a factor of one and a half works as well as two: any constant factor above one gives the geometric series.',
    followUps: [
      {
        prompt: 'Why do some implementations grow by 1.5 instead of 2?',
        difficulty: 'advanced',
        keyPoints: [
          'Both are amortized O(1); the factor trades copies per append against wasted capacity (OpenJDK ArrayList grows by 1.5, an implementation choice that the Javadoc does not specify)',
          'A smaller factor wastes less memory and copies more often',
          'The factor is a tuning constant; it does not change the asymptotic bound',
        ],
      },
      {
        prompt: 'Does shrinking the array when it becomes half empty keep removal amortized O(1)?',
        difficulty: 'expert',
        keyPoints: [
          'Shrinking at half-full can thrash: alternating insert and remove at the boundary resizes every time',
          'Shrink only when the array is a quarter full, halving its capacity, to restore a constant-factor gap',
          'The potential argument needs slack between the grow and shrink thresholds',
        ],
      },
    ],
    prerequisites: ['Amortized cost', 'Dynamic arrays', 'Geometric series'],
    versions: [],
    references: [
      {
        title: 'ArrayList (Java SE 21 API): add runs in amortized constant time; growth policy details are not specified',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/ArrayList.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 150,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: 'c4858faf9cd330f3',
      limitations:
        'Checked against the ArrayList Javadoc, and the arithmetic was recomputed. The fixed-step and expected-cost arguments are the standard analysis without a cited source; OpenJDK growth factors were not checked. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'algorithms-complexity-013',
    tags: ['memory-hierarchy', 'latency', 'cpu-cache', 'ssd', 'network-round-trip'],
    difficulty: 'foundational',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'Access latency from registers to the network',
    prompt:
      'Put these places a program can get a value from in order of access latency, from the fastest to the slowest. The typical latencies differ by orders of magnitude, so use the typical order of magnitude and not exact measurements, which vary by hardware.\n\nThe network entry is a round trip between two distant regions. (A round trip inside one data center is often of the same order as an SSD read, so it is deliberately not ranked here.)',
    items: [
      { id: 'reg', text: 'A CPU register (well under a nanosecond)' },
      { id: 'cache', text: 'A CPU cache (about one to a few tens of nanoseconds, depending on the level)' },
      { id: 'ram', text: 'Main memory (about a hundred nanoseconds)' },
      { id: 'ssd', text: 'A random read from a solid-state drive (about tens to hundreds of microseconds)' },
      { id: 'net', text: 'A network round trip between two distant regions (about tens of milliseconds to a hundred)' },
    ],
    order: ['reg', 'cache', 'ram', 'ssd', 'net'],
    explanation:
      'Each step down the hierarchy is bigger, cheaper per byte and slower. The figures below are approximate orders of magnitude for typical current hardware, not measurements or guarantees.\n\n1. **Registers**: part of the CPU core, accessed within the instruction, well under a nanosecond.\n2. **CPU caches**: small, on the chip, roughly one nanosecond for the first level to a few tens of nanoseconds for the last level.\n3. **Main memory**: roughly a hundred nanoseconds, roughly ten to a hundred times slower than the caches.\n4. **Solid-state drive**: tens to hundreds of microseconds for a random read, hundreds to a thousand times slower than memory.\n5. **Network round trip between distant regions**: tens of milliseconds to about a hundred, limited largely by distance and the speed of light in fibre. Inside one data center a round trip is commonly quoted as around half a millisecond, but on fast networks it can be well below that, so it can fall on either side of an SSD read and is not ranked here.\n\nThe point is the ratios. One trip to memory costs as much as many cache hits, and one cross-region network call costs as much as hundreds of thousands of memory accesses.',
    productionImplications:
      'These ratios explain why batching, caching and locality matter. A loop that makes one remote call per item is dominated by round trips even when the code is fast. Memory-bound code speeds up when data is laid out so that the cache is used well, and an in-process cache is orders of magnitude cheaper than a remote one. The same-data-center round trip, often quoted at around half a millisecond, is a rough figure that varies a lot with the network. Use the numbers for judgement and back-of-the-envelope estimates, and measure on the real hardware before deciding.',
    misconceptions: [
      {
        claim: 'Reading from memory and reading from a CPU cache cost about the same.',
        correction:
          'A cache hit is one to two orders of magnitude faster than a trip to main memory, which is why programs that reuse nearby data run much faster.',
      },
      {
        claim: 'A call to a service in the same data center is nearly free compared with reading from disk.',
        correction:
          'A round trip inside a data center is often of the same order as a random read from a solid-state drive (the exact order depends on the hardware and the network), and thousands of times more than a memory access.',
      },
    ],
    modelAnswer:
      'From fastest to slowest: registers, then the CPU caches, then main memory, then an SSD read, then a cross-region network round trip. Roughly, a register is below a nanosecond, a cache is a nanosecond to tens of nanoseconds, memory is around a hundred nanoseconds, an SSD random read is tens to hundreds of microseconds and a round trip between distant regions is tens of milliseconds. These are orders of magnitude, so the practical lesson is that each step down is roughly ten to a thousand times slower, so I batch remote calls and keep hot data close.',
    followUps: [
      {
        prompt: 'A request handler makes 50 sequential calls to another service in the same data center. Roughly what latency does that add, and what do you change?',
        difficulty: 'intermediate',
        keyPoints: [
          'About 50 times the round trip time; with an assumed 0.5 ms per call that is tens of milliseconds, even if the other service is fast',
          'Batch the calls, run them in parallel or cache results to cut the number of round trips',
          'Treat the figure as an estimate and measure the real round trip time',
        ],
      },
    ],
    prerequisites: ['Orders of magnitude', 'What a CPU cache is'],
    versions: [],
    references: [
      {
        title: 'Linux kernel documentation: Avoiding and Debugging False Sharing (cache lines in CPU caches)',
        url: 'https://docs.kernel.org/kernel-hacking/false-sharing.html',
        kind: 'official',
        locator: 'What is False Sharing (cache lines in CPU caches; the latency figures are the standard approximate model and are not taken from this page)',
      },
    ],
    estimatedSeconds: 75,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'explanation', 'references', 'claims'],
      fingerprint: '36b54c59f658e67f',
      limitations:
        'The latency figures are approximate orders of magnitude from the standard model, without a cited source; the same-data-center round trip is deliberately not ranked against an SSD read. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'algorithms-complexity-014',
    tags: ['cache-line', 'spatial-locality', 'false-sharing', 'linked-list', 'array'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Cache lines: array scans, linked lists and shared counters',
    prompt:
      'Two services handle large volumes of data. Service A sums 10 million numbers, once stored in an array and once in a linked list with one node per number. Service B keeps one 8-byte counter per worker thread in an array, and each thread updates only its own counter. Select all statements that are true on a typical current CPU.',
    options: [
      {
        id: 'line-neighbours',
        text: 'Memory is moved into the CPU cache in cache lines of typically 64 bytes, so reading one array element also brings its neighbours into the cache.',
        rationale:
          'Correct. A cache line holds a block of adjacent bytes (usually 64 bytes or more). A scan over an array finds the next elements already in the cache, which is spatial locality.',
      },
      {
        id: 'list-misses',
        text: 'Scanning the array is usually much faster than following the list, although both do 10 million steps, because list nodes can be scattered in memory and each hop may need a new cache line from memory.',
        rationale:
          'Correct. Both are O(n), but big O ignores the cost per step. The array step is mostly a cache hit, the list step is often a slow trip to main memory, and the next address is only known after the current node is loaded.',
      },
      {
        id: 'false-sharing',
        text: 'The eight counters can share one cache line, and then each write by one thread invalidates the line in the caches of the other cores, which slows all threads although they use different counters.',
        rationale:
          'Correct. This is false sharing: the variables are independent, but the hardware keeps caches consistent per line, so a write to any byte of the line takes ownership of the whole line away from the other cores.',
      },
      {
        id: 'same-speed',
        text: 'Both scans take about the same time, because both are O(n) and so do the same amount of work.',
        rationale:
          'Big O counts steps, not how long each step takes. A step that misses the cache can cost tens of times more than one that hits.',
      },
      {
        id: 'sharing-bug',
        text: 'The counters on one cache line are a data race, so the sums can be wrong unless the counter updates are synchronized.',
        rationale:
          'Each thread writes only its own counter, so there is no race on any variable and each value is correct. The problem is speed, not correctness, which is why it is hard to notice.',
      },
      {
        id: 'pointer-size',
        text: 'The list is slower than the array only because each node also stores a pointer, so it uses more memory in total.',
        rationale:
          'The extra memory plays a part, but the main effect is the access pattern. Even a list whose nodes took the same space as the array would suffer when its nodes are scattered.',
      },
    ],
    answer: ['line-neighbours', 'list-misses', 'false-sharing'],
    explanation:
      'The CPU does not fetch single bytes from memory. It fetches a **cache line**, typically 64 bytes (the Linux kernel documentation says "usually 64 bytes or more"). After the first access to an array element, the following elements are in the cache already, so a sequential scan mostly hits the cache. That is **spatial locality**. Linked list nodes are allocated separately and may lie far apart, and the address of the next node is stored in the current one, so each hop may be a miss that waits for main memory, which is roughly tens to a hundred times slower than a first-level cache hit (approximate; it varies by hardware). Big O hides this constant factor.\n\nThe same line granularity causes **false sharing**. In the standard coherence model, caches keep a line consistent by letting only one core write it at a time. If eight per-thread counters sit next to each other in one 64-byte line, each increment moves the line to the writing core and invalidates the copies in the others, so the threads slow each other down even though they share no variable. The kernel documentation describes this effect with one line held in several CPU caches. Padding or separating hot data into its own line removes it, at the cost of memory.',
    productionImplications:
      'Prefer arrays and contiguous structures for hot scans, and treat large pointer-based structures with suspicion in performance-sensitive code. When per-thread counters or statistics show poor scaling, suspect false sharing and measure with a profiler that reports cache misses. The Java class LongAdder is designed for counters updated by many threads. Padding costs memory, so apply it only to proven hot spots.',
    misconceptions: [
      {
        claim: 'Two algorithms with the same big O take about the same time.',
        correction:
          'Big O ignores constant factors such as cache behaviour. A contiguous scan and a pointer chase over the same number of elements can differ by a large factor.',
      },
      {
        claim: 'Threads that write different variables cannot slow each other down.',
        correction:
          'If the variables share a cache line, each write invalidates the line for the other cores, so independent variables can still interfere.',
      },
    ],
    modelAnswer:
      'The CPU loads memory in cache lines, typically 64 bytes, so an array scan gets neighbouring elements for free, which is spatial locality. A linked list has the same O(n) steps, but its nodes may be scattered, so many hops miss the cache and wait for main memory. For the counters, if they sit on one cache line, every write by one thread invalidates that line for the other cores, so they slow each other down without any shared variable. That is false sharing, and I fix it by separating the hot counters onto their own lines.',
    followUps: [
      {
        prompt: 'Per-thread counters scale badly on a 32-core machine. How do you confirm false sharing and what do you change?',
        difficulty: 'advanced',
        keyPoints: [
          'Check whether the counters are adjacent in memory and measure cache misses or coherence traffic with a profiler',
          'Separate the counters onto distinct cache lines with padding or alignment, or use a structure designed for contention such as LongAdder',
          'Re-measure, since padding costs memory and helps only for hot variables',
        ],
      },
    ],
    prerequisites: ['Arrays and linked lists', 'Big O notation', 'Threads'],
    versions: [],
    references: [
      {
        title: 'Linux kernel documentation: Avoiding and Debugging False Sharing',
        url: 'https://docs.kernel.org/kernel-hacking/false-sharing.html',
        kind: 'official',
        locator: 'What is False Sharing and Possible Mitigations',
      },
    ],
    estimatedSeconds: 130,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: 'eccea44965f2dc78',
      limitations:
        'Cache lines and false sharing checked against the kernel documentation on false sharing. Latency ratios and the coherence rule are the standard model without a cited source. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'algorithms-complexity-015',
    tags: ['recursion', 'iteration', 'explicit-stack', 'stack-overflow', 'tail-call'],
    difficulty: 'intermediate',
    format: 'compare-approaches',
    interaction: 'single',
    title: 'A recursive category walk that overflows the stack',
    prompt:
      'A catalogue service counts all categories below a root with the recursive method below. Categories are normally 4 to 6 levels deep, but a faulty import created one chain of 300,000 nested categories, and the method now fails with `StackOverflowError` on that chain. Which change fixes the problem for any depth, and keeps the result the same?',
    exhibits: [
      {
        id: 'method',
        kind: 'code',
        language: 'java',
        code: code`
          static int countCategories(Category c) {
              int total = 1;
              for (Category child : c.children()) {
                  total += countCategories(child);
              }
              return total;
          }
        `,
      },
    ],
    options: [
      {
        id: 'explicit-stack',
        text: 'Replace the recursion with a loop that keeps the categories still to visit in an `ArrayDeque` used as a stack, counting each one as it is popped.',
        rationale:
          'Correct. The pending work moves from the call stack, whose size is small and fixed per thread, to a heap-allocated structure that grows as needed. The visits still happen in the same depth-first fashion and the count is identical.',
      },
      {
        id: 'tail-call',
        text: 'Rewrite the method with an accumulator so that the recursive call is the last statement, because the JVM then reuses the stack frame.',
        rationale:
          'HotSpot Java (JDK 17 was run) does not eliminate tail calls, so a recursive call in tail position still keeps its frame. The loop over several children is also not a single tail call. The rewrite changes nothing about the depth.',
      },
      {
        id: 'memoize',
        text: 'Cache the result for each category in a map, so that no category is counted twice and the recursion becomes shallower.',
        rationale:
          'Memoization removes repeated work on overlapping subproblems. A chain has none, since every category is reached once, so the recursion is exactly as deep as before.',
      },
      {
        id: 'bigger-stack',
        text: 'Run the walk in a thread created with a larger stack size, which removes the depth limit for good.',
        rationale:
          'A bigger stack moves the limit but does not remove it: the next import with a longer chain fails again, and every thread of that size reserves more memory. It can be a stopgap, not a fix for any depth.',
      },
    ],
    answer: 'explicit-stack',
    explanation:
      '**Recursion** solves a problem by calling the same function on smaller subproblems, until a base case is reached. Each active call occupies a **stack frame** holding its parameters and local variables, so the memory used by the call stack is proportional to the **depth** of the recursion. For a tree walk the depth is the height of the tree: small for a balanced tree, but n for a chain. The call stack of a thread is limited (often around a megabyte on the JVM), so a depth of hundreds of thousands overflows it. HotSpot Java and CPython keep the frame of a call in tail position (a tail-recursive version of this kind of walk also overflowed when run on JDK 17.0.15 and Python 3.11.2, and Guido van Rossum explains why CPython does not eliminate tail calls), so rewriting into tail form does not help.\n\nAny recursion can be turned into a loop by managing the stack yourself: push the root; while the stack is not empty, pop a node, process it, and push its children. The pending nodes now live on the heap, where the limit is the available memory, and the traversal cost is still O(n). Order matters only if the output order does: pushing children in reverse order reproduces the recursive visiting order.\n\nThis was run on JDK 17.0.15 with a chain of 300,000 categories: the recursive version threw `StackOverflowError`, and the loop version returned 300,000.',
    productionImplications:
      'Recursion over data you do not control (nested JSON, directory trees, category or permission hierarchies, parser input) is a denial-of-service risk, because depth comes from the input. Either cap the depth and reject deeper input explicitly, or traverse iteratively with an explicit stack or queue. Recursion remains the clearest form for shallow, bounded structures, and for divide and conquer where the depth is logarithmic.',
    misconceptions: [
      {
        claim: 'Making the recursive call the last statement lets the JVM run it in constant stack space.',
        correction: 'HotSpot Java and CPython keep the frame of a tail-position call (observed by running a 10 million level tail-recursive method on JDK 17.0.15 and a 100,000 level one on Python 3.11.2). Each call keeps its frame whatever its position.',
      },
      {
        claim: 'Recursion is always slower and should be avoided.',
        correction: 'Its cost is the same order as the loop for a traversal. The risk is the depth limit of the call stack, which matters when depth depends on input.',
      },
    ],
    modelAnswer:
      'The recursion depth equals the height of the category tree, and the call stack has a fixed size, so a 300,000-deep chain overflows it. Tail-call rewriting does not help in Java, memoization does not help on a chain, and a bigger stack only moves the limit. The fix is an explicit stack: push the root, pop, count, and push the children. The pending work lives on the heap and the cost is still linear. I would also consider capping the allowed depth on import.',
    followUps: [
      {
        prompt: 'The old code visited children in list order. How do you keep that order with an explicit stack?',
        difficulty: 'intermediate',
        keyPoints: [
          'A stack pops the last pushed item first, so push the children in reverse order',
          'For a count the order does not matter, but for output or for side effects it does',
          'For breadth-first order use a queue instead of a stack',
        ],
      },
    ],
    prerequisites: ['Recursion', 'Stacks', 'Trees'],
    versions: [{ tech: 'Java', range: '17+', note: 'Executed on JDK 17.0.15 with the default thread stack size; the depth at which the overflow occurs depends on the JVM and its stack settings.' }],
    references: [
      { title: 'NIST Dictionary of Algorithms and Data Structures: depth-first search', url: 'https://xlinux.nist.gov/dads/HTML/depthfirst.html', kind: 'article' },
      { title: 'Guido van Rossum: Tail Recursion Elimination (2009)', url: 'https://neopythonic.blogspot.com/2009/04/tail-recursion-elimination.html', kind: 'article' },
    ],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'claims', 'references', 'executed'],
      limitations:
        'Checked: StackOverflowError for a 300,000 chain and the loop result 300,000 on JDK 17.0.15; tail-form methods also overflow on JDK 17 and Python 3.11; Guido van Rossum post on Python. Not verified: no JLS or JVMS statement on tail calls; overflow depth depends on stack settings.',
      fingerprint: '116ef50a065f0848',
    },
  },
  {
    id: 'algorithms-complexity-016',
    tags: ['divide-and-conquer', 'recurrence', 'recursion', 'complexity'],
    difficulty: 'intermediate',
    format: 'complexity',
    interaction: 'single',
    title: 'The recurrence of a recursive maximum',
    prompt:
      'A report service finds the largest value in an array of n numbers with the recursive method below, which splits the range into two halves, recurses into both, and combines the answers with **one comparison**. Which recurrence describes its running time, and what does it solve to?',
    exhibits: [
      {
        id: 'max-method',
        kind: 'code',
        language: 'java',
        code: code`
          static int max(int[] a, int lo, int hi) {   // range [lo, hi), at least one element
              if (hi - lo == 1) return a[lo];
              int mid = (lo + hi) / 2;
              return Math.max(max(a, lo, mid), max(a, mid, hi));
          }
        `,
      },
    ],
    options: [
      {
        id: 'linear',
        text: 'T(n) = 2T(n/2) + O(1), which solves to O(n): the calls form a tree with n leaves.',
        rationale:
          'Correct. Two recursive calls on halves, constant work to combine. Each level doubles the number of calls while the work per call stays constant, so the total is proportional to the number of calls: 2n - 1 (2,047 calls for n = 1,024, counted by running it).',
      },
      {
        id: 'nlogn',
        text: 'T(n) = 2T(n/2) + O(n), which solves to O(n log n), as in merge sort.',
        rationale:
          'The merge sort recurrence has a linear combine step at every level. Here the combine step is one comparison, so the work per level is the number of calls on that level, not n.',
      },
      {
        id: 'log',
        text: 'T(n) = T(n/2) + O(1), which solves to O(log n), as in binary search.',
        rationale:
          'Binary search recurses into one half, because the order lets it discard the other. This method recurses into both halves, because any element may be the maximum.',
      },
      {
        id: 'exponential',
        text: 'T(n) = 2T(n - 1) + O(1), which solves to O(2^n), because it makes two calls per level.',
        rationale:
          'The range halves in each call, not shrinks by one, so the depth is log2 n and the tree has about n leaves. Two calls per level only becomes exponential when the input shrinks slowly.',
      },
    ],
    answer: 'linear',
    explanation:
      'A divide-and-conquer cost is a **recurrence**: the number of subproblems, their size, and the work to split and combine. Here there are two subproblems of size n/2 and constant work, so `T(n) = 2T(n/2) + O(1)`.\n\nCount by levels. The tree has log2 n levels. Level k has 2^k calls and each does constant work, so the total is 1 + 2 + 4 + ... + n = **2n - 1** calls, which is O(n). Running the method on 1,024 elements made 2,047 calls, and on 2^20 elements 2,097,151, both equal to 2n - 1.\n\nCompare the three common shapes. Halving and recursing into **one** half with constant work, `T(n/2) + O(1)`, is O(log n) (binary search). Two halves with constant combine is O(n). Two halves with a **linear** combine, `2T(n/2) + O(n)`, does n work on each of log2 n levels, which is O(n log n) (merge sort). Recursing into both halves does not by itself make an algorithm slower than a loop: this method does the same work as a plain scan, and its recursion depth is only log2 n.',
    productionImplications:
      'Recursive splitting appears in parallel reductions (fork/join sums and maxima), merge sort and tree-shaped aggregations. The recurrence tells you what parallelism buys: the work stays O(n) but the depth is O(log n), so many workers can help. It also tells you when a recursive design is safe from stack overflow: depth log2 n is tiny, unlike a recursion over a chain.',
    misconceptions: [
      {
        claim: 'Any recursion that splits in half is O(n log n).',
        correction: 'The log n factor comes from a linear combine step on every level. With constant combine work the total is O(n), and with one recursive call it is O(log n).',
      },
      {
        claim: 'Two recursive calls per level means exponential time.',
        correction: 'Only if the subproblem barely shrinks. When each call gets half the input, the number of leaves is n, not 2^n.',
      },
    ],
    modelAnswer:
      'It makes two calls on halves and combines in constant time, so T(n) = 2T(n/2) + O(1). The call tree has log2 n levels and level k has 2^k calls, so the total is 2n - 1 calls, O(n). It is not n log n, because that needs linear work to combine at each level, and it is not log n, because it recurses into both halves. The stack depth is only log2 n.',
    followUps: [
      {
        prompt: 'Change the method to merge two sorted halves after the recursive calls, as merge sort does. What is the recurrence and the total cost?',
        difficulty: 'intermediate',
        keyPoints: [
          'T(n) = 2T(n/2) + O(n): each level does O(n) work in total',
          'There are log2 n levels, so the cost is O(n log n)',
          'The merge needs O(n) extra space',
        ],
      },
    ],
    prerequisites: ['Recursion', 'Big-O notation', 'Summing a geometric series'],
    versions: [],
    references: [
      { title: 'Jeff Erickson, Algorithms, Chapter 1: Recursion (recursion trees: equal levels give O(f(n) log n), levels growing geometrically give O(n^(log_c r)); Tower of Hanoi T(n) = 2T(n-1) + 1 = 2^n - 1)', url: 'https://jeffe.cs.illinois.edu/teaching/algorithms/book/01-recursion.pdf', kind: 'book', locator: 'Chapter 1, Recursion Trees' },
    ],
    hints: ['Count the calls level by level: how many calls are on level k, and what does each one do?'],
    estimatedSeconds: 100,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'claims', 'references', 'executed'],
      limitations:
        'Checked: the method run in Java 17.0.15 (2,047 calls for 1,024 elements, 2,097,151 for 2^20, equal to 2n - 1); Erickson ch. 1 recursion trees (equal levels n log n, growing levels O(n^log_c r), Hanoi 2T(n-1)+1). Not verified: the 2T(n/2)+O(1) closed form is the geometric sum, not quoted from a source.',
      fingerprint: '83ef59d9e010b61b',
    },
  },
])
