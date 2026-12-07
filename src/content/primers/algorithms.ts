import { definePrimers } from '@/content/define'

export default definePrimers('algorithms', [
  {
    subtopic: 'complexity-analysis',
    summary:
      '**Big O** describes how the cost of an algorithm grows with input size, ignoring constants and lower-order terms. It is a tool for comparing growth, not for predicting wall-clock time: at small `n`, or when constants and cache behaviour dominate, an asymptotically worse algorithm can win.\n\nInterviews use it as a shared language. You are expected to state time and space complexity for what you write, to distinguish worst, average and amortized cost, and to analyse recursion, including its stack usage.',
    keyPoints: [
      'Common growth rates in order: `O(1)`, `O(log n)`, `O(n)`, `O(n log n)`, `O(n^2)`, `O(2^n)`, `O(n!)`. Know examples: hash lookup, binary search, a scan, an efficient sort, nested loops over the same input, subset enumeration, permutations.',
      'Drop constants and lower terms (`3n^2 + 10n` is `O(n^2)`), but keep distinct variables: iterating two different collections is `O(n + m)`, a nested loop over them is `O(n * m)`.',
      'Big O is an upper bound, and people use it loosely for the tight bound; `Omega` is a lower bound and `Theta` a tight bound. Say which case you mean: quicksort is `O(n log n)` on average and `O(n^2)` worst case; hash lookup is `O(1)` expected and `O(n)` worst.',
      '**Amortized** cost averages over a sequence of operations. Appending to a dynamic array is `O(1)` amortized: occasional `O(n)` resizes, with geometric growth, are spread over many cheap appends. The exact growth factor is an implementation detail (Java documents only the amortized constant cost). This is a guarantee over the sequence, not a probability, and a single operation can still be slow.',
      '**Space complexity** counts extra memory beyond the input, including the call stack. A recursive depth-first traversal uses `O(h)` stack for tree height `h`, which is `O(n)` on a degenerate tree.',
      'Recursion analysis: write the recurrence and solve it. Halving with constant work is `T(n) = T(n/2) + O(1)`, giving `O(log n)`; two halves plus a linear merge is `2T(n/2) + O(n)`, giving `O(n log n)`; naive Fibonacci branches twice with little shrinkage and is exponential until memoized.',
      'Hidden costs: string concatenation in a loop can be `O(n^2)` where strings are immutable; `list.contains` is `O(n)`; `ArrayList.remove(0)` shifts elements; a `LinkedList` `get(i)` is `O(n)`.',
      'Complexity versus practice: an `O(n log n)` job on 10 rows is irrelevant, but an `O(n^2)` join in a request path with 100,000 items is an outage. Know the input size and the budget before optimising.',
    ],
    pitfalls: [
      'Calling something `O(1)` because one line looks constant, while the called method (`contains`, `substring`, a sort) is not.',
      'Quoting the best or average case as if it were the guarantee, for example hash maps as always `O(1)` with adversarial keys or poor hash codes.',
      'Forgetting the stack in space analysis, so a recursive solution described as `O(1)` space overflows on deep input.',
      'Confusing amortized with average. Amortized holds for every sequence, while average relies on a distribution of inputs.',
      'Optimising constants or micro-details before checking the growth rate, or the reverse, rewriting for a better asymptote on input that is always tiny.',
    ],
    interviewAngle:
      'Interviewers ask for the complexity of what you just wrote, then change a constraint: what if the input does not fit in memory, or is nearly sorted, or the call is on the hot path? A strong answer gives time and space with the variables defined, names the case, finds hidden costs in library calls, and explains amortization correctly. Senior answers connect the bound to a real input size and a latency budget instead of reciting notation.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'versions'], limitations: 'Claims read against Java 21 and Python documentation, Open Data Structures and executed checks. The O, Omega and Theta definitions are convention and were not sourced. Interview angle and pitfalls were read for balance, not verified.', fingerprint: 'ebab39dc630c8096' },
  },
  {
    subtopic: 'core-structures',
    summary:
      'These are the structures behind nearly every backend problem: arrays, linked lists, hash tables, stacks, queues, heaps, trees and graphs, with the sorting and searching that go with them. The point is to know the cost of each operation and which structure a problem is really asking for, not to memorise implementations.\n\nA good interview answer states the operation the problem is dominated by (lookup, ordered iteration, min extraction, connectivity), then picks the structure that makes that operation cheap.',
    keyPoints: [
      'An **array** gives `O(1)` index access and cache-friendly scans; insertion in the middle is `O(n)`. A **linked list** gives `O(1)` insertion at a known node but `O(n)` access and poor cache locality, which is why arrays usually win in practice.',
      'A **hash table** gives expected `O(1)` insert, lookup and delete via a hash function and collision handling (chaining or open addressing); it has no ordering, and resizing is amortized. Worst case degrades to `O(n)` with heavy collisions.',
      '**Stack** (last in, first out) fits undo, parsing and DFS; **queue** (first in, first out) fits scheduling and BFS; a **deque** supports both ends. Both are `O(1)` per operation on a proper implementation.',
      'A **heap** is a complete binary tree stored in an array that keeps the minimum (or maximum) at the root: `O(log n)` insert and extract, `O(1)` peek, `O(n)` to build from an array. It backs priority queues, scheduling and top-K.',
      'A **binary search tree** keeps ordered data: lookup, insert and delete are `O(h)`, which is `O(log n)` only when balanced. Self-balancing trees (red-black, as used by Java `TreeMap`) guarantee `O(log n)` and give ordered iteration and range queries.',
      'A **graph** is stored as an adjacency list (`O(V + E)` space, good for sparse graphs) or matrix (`O(V^2)`). **BFS** uses a queue and finds shortest paths in unweighted graphs; **DFS** uses a stack or recursion and fits cycle detection, topological sort and connected components. Both are `O(V + E)`.',
      'Sorting: comparison sorts cannot beat `O(n log n)`. Merge sort is stable, `O(n log n)` worst case, with `O(n)` extra space; classic quicksort is `O(n log n)` expected, `O(n^2)` worst case, in place; counting sort is `O(n + k)` for keys in `0..k-1`. Library sorts are hybrids: Java sorts objects with stable TimSort and primitives with an unstable dual-pivot quicksort; Python\'s sort is stable.',
      '**Binary search** needs sorted input and runs in `O(log n)`. It also applies to any monotonic predicate ("smallest capacity such that the work fits"), and the bugs are off-by-one boundaries and overflow in computing the midpoint.',
    ],
    pitfalls: [
      'Reaching for a list scan where a hash set gives `O(1)` membership, turning a linear job into a quadratic one.',
      'Assuming a binary search tree is `O(log n)` without balance. Inserting sorted keys into a plain BST builds a linked list.',
      'Marking nodes as visited too late in BFS or DFS, or not at all, so cyclic graphs loop forever or revisit nodes exponentially.',
      'Using a hash map keyed by a mutable object, or with inconsistent `equals` and `hashCode`, so entries are lost.',
      'Writing binary search with an unclear loop invariant, giving an infinite loop or a missed boundary element.',
    ],
    interviewAngle:
      'Interviewers pose a problem and watch how you choose a structure: what is the dominant operation, what is the cost, and what are the edge cases? A strong answer states the complexity of the choice, mentions the alternative and why it loses, and tests empty input, duplicates and cycles. Senior answers also tie structures to real systems: a heap behind a scheduler, a B-tree behind an index, a hash ring behind a cache, and what changes when the data no longer fits in memory.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'versions'], limitations: 'Claims read against Java 21 and Python documentation, Open Data Structures and executed checks. Real-system examples in the interview angle were not checked. Interview angle and pitfalls were read for balance, not verified.', fingerprint: 'b8ed233063892348' },
  },
  {
    subtopic: 'backend-patterns',
    summary:
      'A small set of techniques covers most coding questions that resemble backend work: scanning a stream with a window or two pointers, finding the top K, grouping and counting, removing duplicates, caching with eviction, and breaking a problem into overlapping subproblems. Recognising which pattern fits is most of the work.\n\nThe common thread is trading memory for time, or a one-pass scan for repeated work, while staying correct on boundaries and under constraints such as streaming input or bounded memory.',
    keyPoints: [
      '**Sliding window** keeps a contiguous range with a running state (sum, counts, a set) and moves both ends forward, giving `O(n)` instead of `O(n * k)`. Use it for longest substring with a constraint, rate-limit windows and moving averages. Shrink from the left while the window violates the constraint.',
      '**Two pointers** move inward or in step across sorted or structured data: pair sum in a sorted array, partitioning, merging two sorted lists, removing duplicates in place. It works because sorted order lets one move decide which pointer to advance.',
      '**Top-K** with a min-heap of size `K` costs `O(n log K)` and `O(K)` memory and works on a stream; sorting costs `O(n log n)`; selection by quickselect is linear on average. For frequencies, count first with a hash map, then take the top K of the counts.',
      '**Aggregation and grouping**: build a hash map from key to running aggregate in one pass, `O(n)` time and `O(distinct keys)` space. When data exceeds memory, partition by key hash, aggregate each partition, and merge, which is the shape of a distributed group-by.',
      '**Deduplication** uses a hash set (exact, memory-bound), sort and scan (no extra memory, `O(n log n)`), or a Bloom filter (approximate, no false negatives, tunable false positives). For a stream, bound the memory with a time window or a probabilistic structure.',
      'An **LRU cache** pairs a hash map with a doubly linked list: lookup and update are `O(1)`, moving a touched node to the head and evicting from the tail. In Java a `LinkedHashMap` in access order with `removeEldestEntry` does it; it is not synchronized, and in access order even a `get` is a structural modification, so reads need the same protection as writes.',
      '**Dynamic programming** applies when a problem has overlapping subproblems and optimal substructure. Define the state, the recurrence and the base cases; implement top-down with memoization or bottom-up with a table, and reduce space when a row depends only on the previous one. Classic forms: knapsack, edit distance, coin change.',
      'State the invariant of the pattern and the boundaries explicitly: empty input, a single element, all duplicates, and the window or pointer crossing.',
    ],
    pitfalls: [
      'Sorting everything to get the top 10 of a huge stream, using `O(n log n)` time and memory for the whole input when a size-K heap does it in constant memory.',
      'Moving the left pointer of a sliding window only once per step, so the window stays invalid, or failing to update the running state when it shrinks.',
      'Implementing an LRU cache with a list and a scan, making each access `O(n)`, or forgetting that reads must update recency.',
      'Using a Bloom filter where a false positive is unacceptable, or sizing it without knowing the expected element count.',
      'Writing a recursive solution to an overlapping problem with no memoization, which is exponential, or defining a DP state that omits something the transition needs.',
    ],
    interviewAngle:
      'Interviewers present a problem phrased in backend terms, such as the busiest endpoints in a log stream, deduplicating events, or an in-process cache, and look for pattern recognition followed by clean implementation. A strong answer names the pattern, gives time and space, handles boundaries, and then deals with the constraint change: streaming data, memory limits, concurrency. Staff-level answers say where the in-memory approach stops and a distributed or approximate one starts.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'versions'], limitations: 'Claims read against Java 21, Python and Redis documentation and the C++ standard for selection. Pattern descriptions and group-by partitioning are standard technique, not sourced. Interview angle and pitfalls were read for balance.', fingerprint: '7d6db32b1dd9d140' },
  },
])
