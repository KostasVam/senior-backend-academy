import { defineLessons } from '../define'

/**
 * Part 4.1 follow-up lesson for batch 6: heaps and priority queues, sorting, dynamic programming,
 * two pointers and sliding windows, and time-space trade-offs. Every practice step reuses an
 * existing mapped item. Every number and output below was produced by running Python 3.11.2
 * and Java 17.0.15.
 */
export default defineLessons([
  {
    id: 'dsa-core-techniques',
    title: 'Heaps, sorting, dynamic programming, windows and trade-offs',
    objectives: [
      { concept: 'heap-priority-queue', objective: 'hp-heap' },
      { concept: 'heap-priority-queue', objective: 'hp-priority-queue' },
      { concept: 'sorting-algorithms', objective: 'so-algorithms' },
      { concept: 'sorting-algorithms', objective: 'so-stable-multikey' },
      { concept: 'sorting-algorithms', objective: 'so-comparator-contract' },
      { concept: 'dynamic-programming', objective: 'dp-recognise' },
      { concept: 'dynamic-programming', objective: 'dp-memoize' },
      { concept: 'dynamic-programming', objective: 'dp-table' },
      { concept: 'two-pointers-sliding-window', objective: 'tp-pointers' },
      { concept: 'two-pointers-sliding-window', objective: 'tp-window' },
      { concept: 'time-space-tradeoff', objective: 'ts-recognise' },
      { concept: 'time-space-tradeoff', objective: 'ts-decide' },
    ],
    level: 3,
    prerequisites: ['array', 'big-o-notation', 'recursion', 'amortized-complexity', 'hash-table'],
    minutes: 100,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['array', 'big-o-notation', 'recursion', 'amortized-complexity', 'hash-table'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check: what a heap guarantees',
        items: [{ kind: 'question', id: 'algorithms-structures-009' }],
      },

      // ------------------------------------------------------------------ heaps
      {
        id: 'heap-explained',
        type: 'explanation',
        title: 'Binary heaps and priority queues',
        depths: {
          refresher: [
            '- A **binary heap** is a complete binary tree stored in an **array**: the children of index `i` are `2i+1` and `2i+2`, its parent is `(i-1)//2`. In a **min-heap** every parent is at most its children, so the minimum is at index 0.',
            '- **peek** O(1); **insert** (sift up) and **extract-min** (sift down) O(log n); **building** from n items (`heapq.heapify`) O(n).',
            '- A heap is **not sorted**: only parent against child is ordered. Iterating a `PriorityQueue` or printing a `heapq` list does not give sorted order; repeated extraction does.',
            '- A **priority queue** is the interface; the heap is the usual implementation. Use it for **top-K** (a min-heap of size K), **scheduling** by deadline, and **k-way merging**.',
            '- Never change an element priority in place, and avoid `PriorityQueue.remove(Object)`, which is O(n).',
          ].join('\n'),
          foundational: [
            '**Definition.** A **binary heap** is a *complete* binary tree (every level full except possibly the last, which fills from the left) with the **heap property**: in a min-heap each node is less than or equal to its children. Because the tree is complete it needs no pointers. It lives in an array where the node at index `i` has its children at `2i + 1` and `2i + 2` and its parent at `(i - 1) // 2`. The smallest element is always at index 0.',
            '',
            '**Why it matters.** A **priority queue** hands out the element with the best priority first: the next job by deadline, the next event by timestamp, the cheapest next step in a shortest-path search. A sorted array makes insertion O(n) and an unsorted one makes extraction O(n). A heap gives O(log n) for both, which is enough for the whole workload to cost O(n log n).',
            '',
            '**Mechanism.** *Insert* appends the new value at the end of the array (the next free leaf) and **sifts up**: while it is smaller than its parent, swap them. *Extract-min* removes the root, moves the **last** element to the root, and **sifts down**: while it is larger than one of its children, swap it with the **smaller** child. Each walks one root-to-leaf path, which has about log2 n steps, so both are O(log n). *Peek* reads index 0, O(1). *Building* a heap from n items by sifting down from the middle of the array to the root costs O(n), not O(n log n), because most nodes are near the bottom and move only a step or two (`heapq.heapify` is documented as linear time; counting the swaps of this build gave about 0.74n for n = 1,000 and for n = 100,000).',
            '',
            '**A heap is not a sorted list.** The property compares only a parent with its children; siblings and cousins are unordered. The array `[2, 3, 4, 5, 8, 7, 6, 9]` is a valid min-heap, but 8 sits before 7 and 6. Printing a `heapq` list or iterating a `PriorityQueue` shows the array order, which Java documents as unspecified. To get sorted output, extract repeatedly (n extractions, O(n log n): this is heap sort).',
            '',
            '**Practical use.** *Top-K:* to find the 3 largest of a stream, keep a **min-heap of size 3**; for each new value larger than the heap minimum, replace the minimum. It costs O(n log k) time and O(k) memory and never stores the stream; on `[5, 1, 9, 3, 7, 8, 2, 10]` it ends with 10, 9, 8. *K-way merge:* keep one heap entry per sorted input (its current head); pop the smallest, push that input next element. Merging k sorted logs of N entries in total costs O(N log k) (`heapq.merge([1,4,9],[2,3,10],[5,6,7])` gives `1 2 3 4 5 6 7 9 10`). *Scheduling:* a priority queue keyed by due time, as in a delayed-task executor.',
            '',
            '**What breaks a heap.** The structure trusts the priorities it saw at insertion. If you change an element priority **in place** (a mutable job object, or a list item), the element is not moved, the property is silently violated, and the next extraction returns the wrong element. In Python, setting `h[3] = 1` in the valid heap `[3, 5, 4, 9, 8, 7, 6]` and then calling `heappop` returned 3, not 1. The safe patterns are to remove and re-insert (which for `PriorityQueue.remove(Object)` costs **O(n)**, a linear search), or to insert a new entry and mark the old one stale, skipping stale entries when they surface.',
            '',
            '**Common misconceptions.** (1) "A heap keeps the data sorted": only the minimum is guaranteed. (2) "Building a heap is O(n log n)": it is O(n). (3) "`PriorityQueue.contains`, `remove(Object)` or a priority update are cheap": they scan. (4) "Java and Python heaps are both max-heaps": both are **min**-heaps; use a reversed comparator in Java and negated keys in Python.',
          ].join('\n'),
          production: [
            '- **Bounded top-K** (slowest endpoints, largest tenants) keeps memory O(k) however long the stream is.',
            '- **Priority changes** (a retry is rescheduled, a job is re-prioritised) are handled by lazy deletion or by re-inserting a new entry, not by mutating a queued object.',
            '- **Ties:** if equal priorities must come out in insertion order, add a sequence number to the key; a heap is not stable.',
            '- **Thread safety:** `PriorityQueue` is not synchronized; use `PriorityBlockingQueue` between threads.',
          ].join('\n'),
        },
        simplifications: [
          'Only the binary min-heap is covered. d-ary heaps, Fibonacci heaps and decrease-key structures are not.',
        ],
      },
      {
        id: 'heap-array',
        type: 'diagram',
        title: 'A heap as an array',
        purpose:
          'Notice that no node stores a pointer: the parent and children of each cell follow from its index alone. Also notice that the array is not sorted (8 comes before 7 and 6) although every parent is at most its children.',
        exhibit: {
          id: 'heap-array-table',
          kind: 'table',
          title: 'The min-heap [3, 5, 4, 9, 8, 7, 6]',
          columns: ['Index', 'Value', 'Parent index', 'Children indexes', 'Children values'],
          rows: [
            [0, 3, '(root)', '1, 2', '5, 4'],
            [1, 5, 0, '3, 4', '9, 8'],
            [2, 4, 0, '5, 6', '7, 6'],
            [3, 9, 1, '(none)', '-'],
            [4, 8, 1, '(none)', '-'],
            [5, 7, 2, '(none)', '-'],
            [6, 6, 2, '(none)', '-'],
          ],
          caption:
            'Parent of i is (i - 1) // 2; children of i are 2i + 1 and 2i + 2. Every value is at most its children values.',
        },
        alt: 'A table with one row for each of the seven cells of the array 3, 5, 4, 9, 8, 7, 6 stored as a binary min-heap. Index 0 holds 3 and is the root, with children at indexes 1 and 2 holding 5 and 4. Index 1 holds 5 with children 9 and 8 at indexes 3 and 4. Index 2 holds 4 with children 7 and 6 at indexes 5 and 6. Indexes 3 to 6 are leaves. Every parent value is smaller than its children values, yet the array is not in sorted order.',
      },
      {
        id: 'heap-example',
        type: 'worked-example',
        title: 'Worked example: insert 2, then extract the minimum',
        problem:
          'Start from the valid min-heap [3, 5, 4, 9, 8, 7, 6]. Insert 2, then extract the minimum, and show the array after each step. Then say what goes wrong if the value 9 is changed to 1 in place.',
        assumptions: [
          'A min-heap stored in an array; a swap moves a value one level.',
          'Children of i are 2i + 1 and 2i + 2; the parent of i is (i - 1) // 2.',
        ],
        steps: [
          {
            text: 'Append 2 at index 7: [3, 5, 4, 9, 8, 7, 6, 2]. Its parent is index 3 (value 9). 2 < 9, so swap.',
            why: 'The new value goes into the next free leaf so the tree stays complete; the heap property may now fail only between this leaf and its parent.',
            state: '[3, 5, 4, 2, 8, 7, 6, 9]',
          },
          {
            text: 'The value 2 is now at index 3. Its parent is index 1 (value 5). 2 < 5, so swap. Then its parent is index 0 (value 3). 2 < 3, so swap again.',
            why: 'Sifting up repeats while the value is smaller than its parent; each swap moves it one level, so at most log2 n swaps.',
            state: '[2, 3, 4, 5, 8, 7, 6, 9]',
            learnerCompletes: true,
          },
          {
            text: 'Extract the minimum: return 2, move the last element 9 to the root: [9, 3, 4, 5, 8, 7, 6]. Its children are 3 and 4; the smaller is 3, so swap with index 1.',
            why: 'Moving the last element keeps the tree complete. Swapping with the smaller child keeps the other child valid against its new parent.',
            state: '[3, 9, 4, 5, 8, 7, 6]',
          },
          {
            text: 'The value 9 is at index 1. Its children (indexes 3 and 4) are 5 and 8; the smaller is 5, so swap with index 3. Index 3 has no children, so stop.',
            why: 'Sifting down repeats until the value is no larger than both children or it is a leaf.',
            state: '[3, 5, 4, 9, 8, 7, 6]',
          },
        ],
        result:
          'After the insertion the array is [2, 3, 4, 5, 8, 7, 6, 9], which is not sorted; after the extraction it is back to [3, 5, 4, 9, 8, 7, 6]. Python 3.11 `heapq` and Java 17 `PriorityQueue` produce exactly these arrays, and the Java iteration order is the array order.',
        incorrectApproach: {
          approach:
            'Change the priority in place: set the value at index 3 (9) to 1, expecting it to come out first, then extract.',
          whyItFails:
            'Nothing moves the value 1 up: it is still below its parent 5, so the heap property is broken and the structure cannot see it. In Python 3.11, `h[3] = 1` followed by `heappop(h)` returned 3, not 1, and the array after the pop was [4, 5, 6, 1, 8, 7]. Remove and re-insert, or insert a new entry and ignore the stale one.',
        },
        next: { kind: 'question', id: 'algorithms-structures-004' },
      },
      {
        id: 'guided-heap',
        type: 'guided',
        title: 'Guided practice: a queue that serves the wrong element',
        item: { kind: 'question', id: 'collections-choice-006' },
        support:
          'Ask what the heap assumes about priorities after an element is inserted, and what a change in place does to that assumption. Hints are available.',
      },
      {
        id: 'recall-heap',
        type: 'recall',
        title: 'Recall: the heap property and its layout',
        item: { kind: 'question', id: 'algorithms-structures-004' },
      },
      {
        id: 'apply-pq',
        type: 'application',
        title: 'Application: choosing a priority queue',
        item: { kind: 'question', id: 'algorithms-patterns-002' },
      },

      // ---------------------------------------------------------------- sorting
      {
        id: 'sorting-explained',
        type: 'explanation',
        title: 'Sorting: merge sort, quicksort, stability and comparators',
        depths: {
          refresher: [
            '- **Merge sort:** split, sort halves, merge. `T(n) = 2T(n/2) + O(n)`: **O(n log n) always**, **O(n) extra space**, **stable**.',
            '- **Quicksort:** partition around a pivot, recurse. **O(n log n) on average, O(n^2) worst case** (NIST), small extra space, **not stable**. A first-element pivot on already sorted input of 2,000 items made 1,999,000 comparisons (n(n-1)/2).',
            '- **Lower bound:** a comparison sort must tell n! orders apart; a binary decision tree of height h has at most 2^h leaves, so 2^h >= n! and h >= log2(n!), about n log2 n; 10 items need at least 22 comparisons. **Counting sort** escapes it for small integer keys: O(n + k) time.',
            '- **Stable** means equal keys keep their input order, so a multi-key sort is a sequence of stable sorts from the **least significant key first**.',
            '- A **comparator** must be consistent (antisymmetric, transitive). `(a, b) -> a - b` overflows for extreme ints; use `Integer.compare`.',
          ].join('\n'),
          foundational: [
            '**Definition and why it matters.** Sorting arranges items by a key. Ordered data lets you search in O(log n), merge streams, group neighbours, de-duplicate and detect gaps, so sorting is often the first step of a faster algorithm. The questions to ask of a sort are: its **time** in the worst case, its **extra space**, and whether it is **stable**.',
            '',
            '**Merge sort** splits the array in half, sorts each half recursively and merges the two sorted halves with two pointers. Each of the log2 n levels does O(n) merge work, so it is **O(n log n) in every case**; the usual array merge needs an auxiliary array, so **O(n) extra space** (in-place merges exist but are more complex). Taking from the left half on ties keeps equal keys in order: it is **stable**. In Java, `Arrays.sort(Object[])` and `Collections.sort` are stable; Python `sorted` and `list.sort` are stable.',
            '',
            '**Quicksort** picks a pivot, partitions the array into smaller and larger parts and recurses on both. With balanced partitions it is O(n log n) and needs little extra space; with unbalanced ones (always taking the smallest or largest item as the pivot) the recursion goes n deep and does about n^2/2 work. NIST states it as typically O(n log n) and Theta(n^2) in the worst case. A quicksort that takes the first element as pivot made **1,999,000 comparisons** on the sorted input 0..1999, against about 24,000 on a shuffled copy. Production implementations choose pivots carefully: the Java SE 17 Javadoc says `Arrays.sort(int[])` uses a dual-pivot quicksort and claims O(n log n) on all data sets, while `Arrays.sort(Object[])` and `Collections.sort` are documented as **guaranteed stable** (a stable, adaptive, iterative mergesort, TimSort-derived). Python `list.sort` and `sorted` are documented as guaranteed stable too. Stability does not matter for primitives, because equal values are indistinguishable.',
            '',
            '**The n log n bound.** A comparison sort can be drawn as a binary **decision tree**: each internal node is one comparison with two outcomes, and each leaf is one final order. Every one of the n! possible input orders must reach a different leaf, and a binary tree of height h has at most 2^h leaves, so 2^h >= n! and the worst case needs h >= log2(n!) comparisons (the argument in CMU 15-451 lecture notes). Since n! >= (n/2)^(n/2), log2(n!) >= (n/2) log2(n/2), which grows like n log2 n. For 10 items, 10! = 3,628,800 and log2 of that is 21.8, so **at least 22 comparisons** in the worst case. For n = 1 to 5 an exhaustive search over all comparison strategies gave worst cases of 0, 1, 3, 5 and 7, equal to log2(n!) rounded up. This is why no comparison sort can be O(n) in the worst case. **Counting sort** does not compare: for integer keys in a range of size k it counts occurrences and writes the keys back, O(n + k) time and O(k) extra space when only the keys are rewritten (sorting records needs an output array of n more), which beats n log n when k is small, such as sorting events by hour or status code.',
            '',
            '**Stability and multi-key sorts.** A sort is **stable** if items with equal keys keep their relative input order. Stability lets you build an order on several keys from successive sorts: sort by the **least significant key first**, then by the next, finishing with the most significant. In Python, `sorted(sorted(rows, key=region), key=severity_desc)`. In Java, one chained comparator does the same: `Comparator.comparingInt(Alert::severity).reversed().thenComparing(Alert::region)`. Doing it in the wrong order gives a different, valid-looking order, which is why a test with ties is needed.',
            '',
            '**Comparator contract.** A comparator must define a consistent total order: if `compare(a, b) < 0` then `compare(b, a) > 0`, and it must be transitive. The common slip is `(a, b) -> a - b`: the subtraction overflows for values far apart. In Java 17, `Arrays.sort(new Integer[]{Integer.MIN_VALUE, 1}, (a, b) -> a - b)` left the array as `[1, -2147483648]` (wrong), while `Integer::compare` gave `[-2147483648, 1]`. An inconsistent comparator can also make a library sort fail: the `Comparator` Javadoc requires antisymmetry and transitivity, and `Arrays.sort` documents an `IllegalArgumentException` for a comparator found to violate the contract, but only as *optional* (it may not be thrown). In Java 17, sorting 2,000 `Integer` values drawn from 0..49 with `(p, q) -> p < q ? -1 : 1` (never 0, so `compare(a, a)` is 1) threw `Comparison method violates its general contract!` in 259 of 300 random trials, and a cyclic comparator threw in all 300, but a 1,000-element random-sign comparator and the overflow comparator above did not throw: the overflow one silently misordered. Use `Integer.compare`, `Comparator.comparingInt`, or `Long.compare` and `Double.compare` for other types.',
            '',
            '**Common misconceptions.** (1) "Quicksort is O(n log n)": on average; its worst case is O(n^2). (2) "Merge sort is in place": it needs O(n) extra space. (3) "Any sort keeps equal keys in order": only stable ones do. (4) "Sorting by region then by severity gives severity-major order": the last sort is the most significant key.',
          ].join('\n'),
          production: [
            '- **Sort once, then reuse the order** (binary search, merge, grouping) rather than sorting inside a loop.',
            '- **Test comparators with ties, extremes and nulls**; prefer `Comparator.comparing...` builders over hand-written subtraction.',
            '- **Sorting records by several keys** (priority, then age, then id) is a chained comparator or successive stable sorts; do not rely on an unstable sort to keep an earlier order.',
            '- **Large data:** merge-based external sorts handle data bigger than memory; counting or bucket methods help when keys are small integers.',
          ].join('\n'),
        },
        simplifications: [
          'Merge sort, quicksort and counting sort are described by their costs and mechanism, not implemented in full. The lower bound is the decision-tree argument for the worst case only (average case not covered). The exception for inconsistent comparators is optional and input-dependent, so it is shown by a trial count, not a guarantee.',
        ],
      },
      {
        id: 'stable-example',
        type: 'worked-example',
        title: 'Worked example: severity first, region second, with stable sorts',
        problem:
          'Alerts are (region, severity): (eu,2), (us,3), (eu,3), (us,1), (ap,3), (ap,1). Order them by severity **descending**, and within the same severity by region ascending, using two stable sorts.',
        assumptions: [
          'Both sorts are stable (Python `sorted`, or Java `Arrays.sort` on objects).',
          'The most significant key is severity; the least significant is region.',
        ],
        steps: [
          {
            text: 'First sort by the least significant key, region ascending: (ap,3), (ap,1), (eu,2), (eu,3), (us,3), (us,1).',
            why: 'This sort fixes the order of items that will tie on the second sort: within each severity they will already be in region order.',
            state: '[ap3, ap1, eu2, eu3, us3, us1]',
          },
          {
            text: 'Then sort by the most significant key, severity descending, with a stable sort. The severity-3 items keep their relative order (ap, eu, us), then severity 2, then the severity-1 items (ap, us).',
            why: 'A stable sort never reorders equal keys, so the region order from the first pass survives inside every severity group.',
            state: '[ap3, eu3, us3, eu2, ap1, us1]',
            learnerCompletes: true,
          },
          {
            text: 'Check the result against the rule: severity 3 (ap, eu, us), severity 2 (eu), severity 1 (ap, us).',
            why: 'Checking against the rule with ties present is the test that distinguishes the right order of passes from the wrong one.',
          },
        ],
        result:
          'The final order is [(ap,3), (eu,3), (us,3), (eu,2), (ap,1), (us,1)]. A Java 17 `Arrays.sort` with `Comparator.comparing(s -> -severity).thenComparing(region)` and Python 3.11 with two `sorted` calls give the same result.',
        incorrectApproach: {
          approach: 'Sort by severity first and by region second, as the requirement is worded, with two stable sorts.',
          whyItFails:
            'The last sort decides the primary order, so this gives region-major output: [(ap,3), (ap,1), (eu,3), (eu,2), (us,3), (us,1)] in Python 3.11. Severity now only breaks ties inside a region. With a single chained comparator the first key named is the most significant; with successive stable sorts the **last** sort is.',
        },
        next: { kind: 'question', id: 'algorithms-structures-007' },
      },
      {
        id: 'recall-sorting',
        type: 'recall',
        title: 'Recall: merge sort, quicksort and the lower bound',
        item: { kind: 'question', id: 'algorithms-structures-023' },
      },
      {
        id: 'apply-stable',
        type: 'application',
        title: 'Application: predicting two consecutive sorts',
        item: { kind: 'question', id: 'algorithms-structures-007' },
      },
      {
        id: 'apply-comparator',
        type: 'application',
        title: 'Application: a comparator that misorders',
        item: { kind: 'question', id: 'collections-choice-002' },
      },

      // ------------------------------------------------- dynamic programming
      {
        id: 'dp-explained',
        type: 'explanation',
        title: 'Dynamic programming: state, recurrence, memoization and tables',
        depths: {
          refresher: [
            '- **Use DP** when a problem has **overlapping subproblems** (plain recursion recomputes the same ones) and **optimal substructure** (the best answer is built from best answers to smaller states), and a **greedy** local choice can fail.',
            '- Define the **state** (what identifies a subproblem), the **recurrence** (how a state comes from smaller ones) and the **base cases**.',
            '- **Memoization** (top-down): check the cache **first**, then compute, store, return. **Tabulation** (bottom-up): fill a table in dependency order.',
            '- **Cost = number of states x work per state.** If row `i` depends only on row `i-1`, keep **two rows**.',
          ].join('\n'),
          foundational: [
            '**Definition.** Dynamic programming solves a problem by combining answers to smaller instances of itself, computing **each distinct subproblem once** and reusing it (NIST: caching subproblem solutions instead of recomputing them). It applies when subproblems **overlap** and when the best answer to a state is built from best answers to smaller states (**optimal substructure**).',
            '',
            '**Why it matters.** Many backend problems are best-cost or count problems over a growing input: minimum number of vouchers to pay an amount, cheapest way to split a batch, edit distance between two strings, number of ways to reach a state. A plain recursion is exponential on them and a greedy rule is often wrong.',
            '',
            '**Recognising it, and not confusing it with greedy.** Take coin change: fewest coins from {1, 3, 4} to make 6. The greedy rule "take the largest coin that fits" picks 4, 1, 1: **3 coins**. The best is 3 + 3: **2 coins**. A counterexample to the local choice, plus subproblems that repeat (making 2 is needed after 4 and after 3 + 1), signals DP. Then write down three things. The **state**: `f(a)` is the fewest coins for amount a. The **recurrence**: `f(a) = 1 + min over coins c <= a of f(a - c)`. The **base case**: `f(0) = 0`.',
            '',
            '**Memoization.** The plain recursion calls `f(30)` for coins {1, 3, 4} **2,550,408** times in total (it makes 24 calls for amount 6). Add a cache, but check it **first**: look up the state and return at once on a hit; otherwise compute, store, return. Each of the 31 states (0 to 30) is then computed once, and the whole run makes **86 calls** (including those that only hit the cache). The reason: the first request for a state computes it, and every later request returns the stored value. A cache that is read after the recursive calls (or keyed by too little) leaves the cost unchanged, as the Fibonacci-style example in the practice item shows: 2,692,537 calls with and without a misplaced cache, 59 with a correct one.',
            '',
            '**Tabulation and cost.** Bottom-up, fill `f[0..6]` in increasing order: `f = [0, 1, 2, 1, 1, 2, 2]`. The cost is **the number of states times the work per state**: 7 states times 3 coins is at most 21 transitions; for amount A and m coins it is O(A m) time and O(A) memory. **Reducing memory:** if a row depends only on the previous one, keep two rows. Edit distance between `kitten` and `sitting` has a 7 x 8 = 56 cell table, but each row uses only the row above and the cell to its left, so two rows of 8 cells compute the answer, **3**, using O(n) memory instead of O(mn) (the simple way to recover which edits to make keeps the whole table).',
            '',
            '**Memoization against a table.** Memoization computes only the states that are reached and is closest to the recurrence; recursion depth can be an issue in Python and Java. A table has no recursion, a predictable order, and permits the two-row trick; it computes every state even if some are unused.',
            '',
            '**Common misconceptions.** (1) "DP means a table": DP is the idea of solving each subproblem once; a table and a memo are two ways. (2) "A cache makes a recursion fast": only if it is checked before the recursive calls. (3) "Greedy is just a faster DP": greedy needs a proof, and the coin example shows it failing. (4) "DP is always polynomial": the cost is states times transitions, and the number of states can still be huge.',
          ].join('\n'),
          production: [
            '- **Check for repeated work** by counting calls or timing; shared ancestors in permission or pricing trees are the usual hidden source.',
            '- **Bound the cache** and key it by **every** parameter that changes the answer.',
            '- **Use iteration for deep states** (a million-step recursion overflows the stack); a table loop has no depth limit.',
            '- **Rolling rows** matter when the table would not fit in memory: string diffs, sequence alignment, batch partitioning.',
          ].join('\n'),
        },
        simplifications: [
          'Optimal substructure is stated, not proved. Knapsack-style variants and reconstruction of the chosen items are not covered.',
        ],
      },
      {
        id: 'dp-table-diagram',
        type: 'diagram',
        title: 'The coin-change table for coins {1, 3, 4}',
        purpose:
          'Notice that each cell uses only cells to its left (the amount minus a coin). Notice that amount 6 is best with 3 + 3, which a rule that always takes the largest coin never finds.',
        exhibit: {
          id: 'coin-table',
          kind: 'table',
          title: 'f(a): fewest coins to make amount a',
          columns: ['Amount a', 'f(a)', 'Best last coin', 'Candidates: 1 + f(a - c)'],
          rows: [
            [0, 0, '(base)', '-'],
            [1, 1, 1, 'c=1: 1'],
            [2, 2, 1, 'c=1: 2'],
            [3, 1, 3, 'c=1: 3, c=3: 1'],
            [4, 1, 4, 'c=1: 2, c=3: 2, c=4: 1'],
            [5, 2, '1 or 4', 'c=1: 2, c=3: 3, c=4: 2'],
            [6, 2, 3, 'c=1: 3, c=3: 2, c=4: 3'],
          ],
          caption:
            'Seven states, three coins: at most 21 candidates, and 13 here because a coin larger than the amount is skipped. The greedy rule gives 3 coins for 6 (4 + 1 + 1).',
        },
        alt: 'A table with one row for each amount from 0 to 6 for coins of values 1, 3 and 4. It lists the fewest coins f(a) for each amount: 0, 1, 2, 1, 1, 2, 2. For each amount it names the best last coin and lists the candidate values one plus f of the amount minus the coin. For amount 6 the candidates are 3, 2 and 3 for coins 1, 3 and 4, so the best is two coins, 3 and 3, while the greedy rule would use three coins: 4, 1 and 1.',
      },
      {
        id: 'dp-example',
        type: 'worked-example',
        title: 'Worked example: fewest coins for 6 with coins {1, 3, 4}',
        problem:
          'Find the fewest coins that sum to 6 using unlimited coins of values 1, 3 and 4. Define the state and recurrence, fill the table, and state the cost.',
        assumptions: [
          'Coins can be reused any number of times.',
          'The state is the amount still to be paid; f(0) = 0.',
        ],
        steps: [
          {
            text: 'State: f(a) is the fewest coins for amount a. Recurrence: f(a) = 1 + min of f(a - c) over coins c with c <= a. Base: f(0) = 0.',
            why: 'The last coin used can be 1, 3 or 4. Whichever it is, the rest is a smaller problem of the same kind, so the best total is one coin plus the best answer for the remainder.',
            state: 'f(0) = 0',
          },
          {
            text: 'Fill upwards: f(1) = 1, f(2) = 2, f(3) = min(1 + f(2), 1 + f(0)) = 1, f(4) = 1 (the coin 4).',
            why: 'Each state needs only smaller states, which are already in the table.',
            state: 'f = [0, 1, 2, 1, 1]',
            learnerCompletes: true,
          },
          {
            text: 'f(5) = min(1 + f(4), 1 + f(2), 1 + f(1)) = min(2, 3, 2) = 2. f(6) = min(1 + f(5), 1 + f(3), 1 + f(2)) = min(3, 2, 3) = 2.',
            why: 'For amount 6 the candidates come from the last coin being 1, 3 or 4; the coin 3 leaves f(3) = 1, giving 2.',
            state: 'f = [0, 1, 2, 1, 1, 2, 2]',
          },
          {
            text: 'Cost: 7 states, at most 3 candidates each: at most 21 transitions (13 actually computed, since a coin larger than the amount is skipped), O(A m) time and O(A) memory for amount A and m coins. The memoized recursion made 14 calls for amount 6, against 24 for the plain one.',
            why: 'Because each state is solved once, the cost is the number of states times the work per state, not the number of paths.',
          },
        ],
        result:
          'The answer is 2 coins (3 + 3), from the table [0, 1, 2, 1, 1, 2, 2]. The same results come from Python 3.11 and Java 17; for amount 30 the plain recursion made 2,550,408 calls and the memoized one 86.',
        incorrectApproach: {
          approach: 'Take the largest coin that fits, repeatedly (greedy): 4, then 1, then 1.',
          whyItFails:
            'It gives 3 coins for amount 6, but 3 + 3 uses 2. The largest coin is not part of an optimal solution here, so the local choice is wrong. For coins {1, 5, 10, 25} greedy happens to be right, which is why the bug survives tests with common coin sets. Find a counterexample, or fall back on the recurrence.',
        },
        next: { kind: 'question', id: 'algorithms-patterns-012' },
      },
      {
        id: 'recall-dp',
        type: 'recall',
        title: 'Recall: when greedy fails and DP is needed',
        item: { kind: 'question', id: 'algorithms-patterns-008' },
      },
      {
        id: 'apply-memo',
        type: 'application',
        title: 'Application: a memo that saves no work',
        item: { kind: 'question', id: 'algorithms-patterns-014' },
      },
      {
        id: 'apply-table',
        type: 'application',
        title: 'Application: the cost and memory of a table',
        item: { kind: 'question', id: 'algorithms-patterns-012' },
      },

      // ------------------------------------------------ two pointers and windows
      {
        id: 'window-explained',
        type: 'explanation',
        title: 'Two pointers and sliding windows',
        depths: {
          refresher: [
            '- **Two pointers** on **sorted** data: compare `a[lo] + a[hi]` with the target; if too small advance `lo` (it cannot pair with anything remaining), if too big retreat `hi`. Each step discards one element: **O(n)** time, O(1) memory.',
            '- The same idea merges two sorted lists and **de-duplicates in place** (a read pointer and a write pointer).',
            '- A **sliding window** keeps a contiguous range with running state: **expand right, shrink from the left while the constraint is violated**.',
            '- Each pointer only moves forward, so the loop is **O(n) in total** although the shrink loop is nested.',
          ].join('\n'),
          foundational: [
            '**Definition.** **Two pointers** scans sorted or structured data with two indexes and uses the order to discard one element per comparison. A **sliding window** is a contiguous range `[lo, hi]` with a running summary (a sum, a count, a set of seen characters) that is updated as the range grows on the right and shrinks on the left.',
            '',
            '**Why it matters.** Both replace an O(n^2) search over all pairs or all sub-ranges with one linear pass and constant or small extra memory: reconciling two sorted exports, finding two amounts that sum to a refund total, the longest period without an error, requests in the last 60 seconds for a rate limiter.',
            '',
            '**Pair sum.** For the sorted array `[1, 3, 4, 6, 9, 11]` and target 13, set `lo = 0`, `hi = 5`. Sum 12 is too small, so index 0 cannot be part of an answer (even with the largest remaining value it falls short): `lo = 1`. Sum 3 + 11 = 14 is too big, so 11 cannot be part of an answer with any remaining partner: `hi = 4`. Sum 3 + 9 = 12, too small: `lo = 2`. Sum 4 + 9 = 13: found. The argument that tells which pointer moves is the **order**: it guarantees that the discarded element has no partner left. On unsorted data the same moves would discard elements that belong to a solution. **De-duplicating in place** uses a read index that scans and a write index that marks the end of the unique prefix: `[1, 1, 2, 2, 2, 3, 5, 5]` becomes `[1, 2, 3, 5]` in one pass.',
            '',
            '**Sliding window.** For the longest run of characters without a repeat in `abcabcbb`: move the right end one character at a time, and when the new character is already in the window, move the left end just past its previous position. The window lengths are 1, 2, 3, 3, 3, 3, 2, 1, so the best is 3. The loop has an inner "shrink while violated" step, but the left end moves only forward and the right end moves only forward, so each moves at most n times: **O(n)** in total, not O(n^2). On 100,000 random characters from `abcd` the pointers moved 199,998 times in total in one Python run, within the bound 2n = 200,000. This is an **amortized** argument: the cost is counted over the whole loop, not per iteration.',
            '',
            '**Rate-limit window.** A limiter that allows 100 requests per 60 seconds keeps a queue of the timestamps in the window, drops timestamps older than 60 seconds from the front (each timestamp is added once and removed at most once) and rejects a request if 100 remain: O(1) amortized per request.',
            '',
            '**Common misconceptions.** (1) "Two pointers works on any array": the discard argument needs sorted data (or another structure that justifies it). (2) "A loop inside a loop is O(n^2)": not if the inner index never goes backwards. (3) "A window restarts from the repeated element": it must keep the part of the window after the previous occurrence; restarting loses valid characters.',
          ].join('\n'),
          production: [
            '- **Sorted by construction** (timestamps, ids, index scans, merge outputs) is where pointer scans replace hash sets and extra memory.',
            '- **Windows over streams:** time-based windows evict by timestamp and size-based windows by count; keep the running state incremental (add on the right, subtract on the left), never recomputed.',
            '- **Test** the empty input, one element, all equal, all distinct, and a window that never needs to shrink.',
          ].join('\n'),
        },
        simplifications: [
          'Only the windows that grow and shrink monotonically are covered; windows that need a monotonic queue (a moving maximum) are not.',
        ],
      },
      {
        id: 'window-example',
        type: 'worked-example',
        title: 'Worked example: the longest stretch without a repeated character',
        problem:
          'Find the length of the longest substring of `abcabcbb` that has no repeated character, in one pass, and say what the window holds at each step. Then explain why restarting the window at a repeated character fails on `dvdf`.',
        assumptions: [
          'The window is `[start, end]`; a map stores the last index of each character.',
          'The window always holds distinct characters.',
        ],
        steps: [
          {
            text: 'Read a, b, c: window `abc`, start 0, length 3.',
            why: 'No repeats yet, so only the right end moves.',
            state: 'start = 0 · length 3',
          },
          {
            text: 'Read a (index 3): a was last seen at index 0, which is inside the window, so move start to 1. Window `bca`, length 3. Read b (index 4): last seen at 1, so start = 2; window `cab`.',
            why: 'Moving the start just past the old position removes the earlier copy and keeps everything after it.',
            state: 'start = 2 · length 3',
            learnerCompletes: true,
          },
          {
            text: 'Read c (5): start = 3, window `abc`. Read b (6): last seen at 4, so start = 5, window `cb`, length 2. Read b (7): last seen at 6, so start = 7, window `b`, length 1.',
            why: 'Start only ever increases, and each character is read once, so the total work is linear.',
            state: 'start = 7 · length 1',
          },
          {
            text: 'The best length seen was 3.',
            why: 'The answer is the maximum window length over all positions of the right end.',
          },
        ],
        result:
          'The longest distinct-character stretch has length 3 (for example `abc`). The window lengths in order were 1, 2, 3, 3, 3, 3, 2, 1, and the pointers moved about 2n times in total.',
        incorrectApproach: {
          approach: 'When a repeated character appears, clear the window and start again from the repeated character.',
          whyItFails:
            'On `dvdf` the answer is 3 (`vdf`). Restarting at the second `d` gives the window `d`, then `df`, so the best found is 2 (run in Python 3.11: 2 against the correct 3). The characters after the previous `d`, here `v`, still belong in the window, so only the part up to and including the old copy may be dropped.',
        },
        next: { kind: 'question', id: 'algorithms-complexity-004' },
      },
      {
        id: 'apply-pointers',
        type: 'application',
        title: 'Application: which pointer moves in a pair-sum scan',
        item: { kind: 'question', id: 'algorithms-patterns-013' },
      },
      {
        id: 'apply-window',
        type: 'application',
        title: 'Application: why the nested window loop is linear',
        item: { kind: 'question', id: 'algorithms-complexity-004' },
      },
      {
        id: 'transfer-window',
        type: 'transfer',
        title: 'Transfer: a time window over a request stream',
        item: { kind: 'question', id: 'algorithms-patterns-006' },
        shift:
          'The window is defined by time, not by a count of characters, and the running state is a queue of timestamps instead of a map of characters.',
      },

      // --------------------------------------------------------- trade-offs
      {
        id: 'tradeoff-explained',
        type: 'explanation',
        title: 'Time-space trade-offs: spending memory, and saving it',
        depths: {
          refresher: [
            '- Many speed-ups **buy time with memory**: a hash set or index replaces a scan (O(m) extra memory), **prefix sums** answer range-sum queries in O(1) after O(n) preparation, **memoization** keeps results.',
            '- When memory is the constraint, choose between **exact in memory**, **sorted or partitioned** processing (more passes, less memory at once) and an **approximate sketch** (a Bloom filter for membership, HyperLogLog for distinct counts).',
            '- Decide from **input size, memory budget and the accuracy required**; state the extra memory every time.',
          ].join('\n'),
          foundational: [
            '**Definition.** A **time-space trade-off** exchanges memory for speed, or speed for memory, for the same answer or an answer that is almost the same. Naming the memory you spend is as important as naming the time you save.',
            '',
            '**Spending memory to save time.** *Index against scan:* checking whether each of n records appears in a list of m takes O(nm) with `list.contains`; building a hash set of the m entries first costs O(m) time and O(m) extra memory and makes the whole check O(n + m). *Prefix sums:* for the daily counts `[4, 2, 7, 1, 5, 3, 6]` build `pre = [0, 4, 6, 13, 14, 19, 22, 28]`, where `pre[i]` is the sum of the first i counts. The sum of positions 2 to 4 is `pre[5] - pre[2] = 19 - 6 = 13`, in O(1), matching `7 + 1 + 5`. *Memoization* stores subproblem answers (the earlier coin example: 86 calls instead of 2.5 million, for a cache of 31 entries). **Costs of the shortcut:** a loop from i to j for each of one million queries over one million minutes can reach 10^12 additions, while the prefix array costs one million extra numbers (about 8 MB as 64-bit values); the time saved is large, but the memory has to be named.',
            '',
            '**Deciding when memory is the constraint.** Take distinct visitors among 100 million 16-byte ids. An **exact** set needs at least 1.6 GB for the raw ids alone, before the overhead of a hash structure. A **sorted or partitioned** approach splits ids by a hash into, say, 64 files and counts the distinct ids of one file at a time: exact, more passes and disk I/O, and memory limited to one partition. An **approximate sketch** accepts an error: Redis HyperLogLog estimates the number of distinct items in at most 12 KB with a standard error of 0.81%. A **Bloom filter** answers "have I seen this?" with no false negatives and a tunable false-positive rate: for a 1% rate it needs about 9.6 bits per element with about 7 hash functions (the standard sizing formula, computed), so about 120 MB for 100 million items, under a tenth of the 1.6 GB exact set. A simulation of 100,000 inserted ids at that size measured a false-positive rate of 1.02% on 200,000 absent ids and no false negatives. **Sketches can be combined:** Redis HyperLogLogs merge (`PFMERGE`) into the sketch of the union, so per-shard sketches are merged, not summed (a user seen on many shards would be counted many times); a HyperLogLog counts distinct items and cannot say whether one item was seen.',
            '',
            '**How to choose.** (1) If the exact structure fits comfortably, use it: it is simplest and exact. (2) If the answer must be exact but the data does not fit, partition or sort (spend time and I/O). (3) If a small error is acceptable and the question is counting or membership, use a sketch, and state the error bound to the people who will read the number. Billing, reconciliation and anything that must be exact never use a sketch.',
            '',
            '**Common misconceptions.** (1) "A hash map is free speed": it costs O(m) memory and hashing time, and it is not worth it for a single small lookup. (2) "Prefix sums work for any query": they work for invertible operations such as sums and counts; a range **maximum** needs a different structure. (3) "Approximate means wrong": the error is bounded and documented, and it can be the right trade. (4) "Less memory is always better": a trade-off is a choice for a given budget.',
          ].join('\n'),
          production: [
            '- **Put a number on the memory** when you add an index or a cache, and on its **staleness** if the source changes.',
            '- **Memory budget first:** measure the per-entry overhead of real structures (Java collections use more than the raw data).',
            '- **Sketches** go with a stated error and a fallback: use an exact count for the cases that must be exact.',
          ].join('\n'),
        },
        simplifications: [
          'Bloom filter sizing is the standard formula, checked by a simulation, not a fetched source (NIST notes the textbook false-positive formula slightly underestimates the real rate). Prefix sums are standard technique; no fetched source states them. The HyperLogLog figures are those on the Redis documentation page.',
        ],
      },
      {
        id: 'recall-ts',
        type: 'recall',
        title: 'Recall: where a solution buys time with memory',
        item: { kind: 'question', id: 'algorithms-patterns-004' },
      },
      {
        id: 'apply-ts-recognise',
        type: 'application',
        title: 'Application: replacing a scan with an index',
        item: { kind: 'question', id: 'algorithms-complexity-001' },
      },
      {
        id: 'apply-ts-decide',
        type: 'application',
        title: 'Application: exact, partitioned or approximate',
        item: { kind: 'question', id: 'algorithms-patterns-009' },
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'A binary heap is a complete tree in an array (children 2i+1 and 2i+2): peek O(1), insert and extract O(log n), build O(n); it is not sorted, and a priority changed in place breaks it.',
          'Merge sort is O(n log n) always with O(n) space and is stable; quicksort is O(n log n) on average and O(n^2) worst; comparison sorts need about n log2 n comparisons, counting sort escapes it for small integer keys.',
          'Build multi-key orders with stable sorts from the least significant key first, and write comparators with Integer.compare, never subtraction.',
          'Dynamic programming: define state, recurrence and base cases; memoize by checking the cache first, or fill a table; cost is states times transitions, and two rows suffice when a row needs only the previous one.',
          'Two pointers use the sort order to discard one element per step; a sliding window is O(n) because each end only moves forward.',
          'Name the memory you spend for speed (an index, prefix sums, a memo) and choose between exact, partitioned and approximate from the data size, memory budget and accuracy required.',
        ],
      },
    ],
    completion: {
      attempt: [
        'recall-heap',
        'apply-pq',
        'recall-sorting',
        'apply-stable',
        'apply-comparator',
        'recall-dp',
        'apply-memo',
        'apply-table',
        'apply-pointers',
        'apply-window',
        'transfer-window',
        'recall-ts',
        'apply-ts-recognise',
        'apply-ts-decide',
      ],
    },
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked: every trace and count rerun in Python 3.11 and Java 17; Javadoc 17 (stability, optional IllegalArgumentException, PriorityQueue costs), Python docs, heapq, NIST, Redis HLL, CMU decision-tree bound; Bloom simulation 1.02%. Not verified: two-pointer and prefix-sum technique have no source (traces only); optimal substructure wording; 10^12 figure is arithmetic.',
      fingerprint: '44c73a39cecf7b17',
    },
  },
])
