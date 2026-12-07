/**
 * Foundations checklist: algorithms.
 *
 * The audit records what the content offered before Part 4 (2026-12-07). It was produced by a
 * model reading the content index and the items, and spot-checked by the maintainer; coverage
 * levels are editorial judgements. `concepts` lists the registry entries that now model a topic.
 */
import { defineFoundations } from '@/content/define'

export default defineFoundations('algorithms', [
  {
    id: 'linear-search',
    title: 'Linear search',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'algorithms-complexity-001' },
        { kind: 'question', id: 'algorithms-complexity-006' },
        { kind: 'primer', id: 'algorithms/complexity-analysis' },
      ],
      note: 'Linear scans appear only as hidden O(n) membership tests; linear search itself and when it beats binary search are not assessed.',
    },
    concepts: ['searching-algorithms'],
  },
  {
    id: 'binary-search',
    title: 'Binary search',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'algorithms-structures-006' },
        { kind: 'question', id: 'algorithms-structures-002' },
        { kind: 'question', id: 'algorithms-patterns-005' },
        { kind: 'primer', id: 'algorithms/core-structures' },
        { kind: 'exercise', id: 'exercise-py-first-bad-build' },
      ],
      note: 'Probe counts, loop invariant bugs and binary search on an answer are assessed and explained.',
    },
    concepts: ['searching-algorithms'],
  },
  {
    id: 'sorting-algorithms',
    title: 'Sorting algorithms',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'algorithms-structures-007' },
        { kind: 'question', id: 'collections-choice-007' },
        { kind: 'question', id: 'collections-choice-002' },
        { kind: 'primer', id: 'algorithms/core-structures' },
        { kind: 'flashcard', id: 'concept-algorithms-stable-sort' },
      ],
      note: 'Stability and comparators are assessed; merge sort, quicksort and counting sort are explained only in the primer with no questions on how they work.',
    },
    concepts: ['sorting-algorithms'],
  },
  {
    id: 'recursion',
    title: 'Recursion',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'algorithms-complexity-005' },
        { kind: 'question', id: 'algorithms-complexity-003' },
        { kind: 'primer', id: 'algorithms/complexity-analysis' },
        { kind: 'flashcard', id: 'concept-algorithms-recursion-space' },
      ],
      note: 'Stack depth of recursion is assessed at foundational level and exponential recursion with memoization at advanced; writing base cases or tracing recursion is not.',
    },
    concepts: ['recursion'],
  },
  {
    id: 'iteration',
    title: 'Iteration',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'algorithms-complexity-004' },
        { kind: 'question', id: 'collections-choice-003' },
        { kind: 'primer', id: 'algorithms/complexity-analysis' },
        { kind: 'exercise', id: 'exercise-py-batched' },
      ],
      note: 'Loop cost analysis and safe iteration with removal appear; iteration versus recursion and basic loop construction are not assessed.',
    },
    concepts: ['functions-and-control-flow', 'recursion'],
  },
  {
    id: 'big-o-omega-theta',
    title: 'Big O, Big Omega and Big Theta',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'algorithms-complexity-001' },
        { kind: 'question', id: 'algorithms-complexity-004' },
        { kind: 'question', id: 'algorithms-complexity-007' },
        { kind: 'primer', id: 'algorithms/complexity-analysis' },
      ],
      note: 'Big O growth is assessed widely, but Omega and Theta are defined only in one primer bullet and no item distinguishes them.',
    },
    concepts: ['big-o-notation'],
  },
  {
    id: 'best-average-worst-cases',
    title: 'Best, average and worst cases',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'algorithms-structures-006' },
        { kind: 'question', id: 'algorithms-structures-009' },
        { kind: 'question', id: 'collections-map-001' },
        { kind: 'primer', id: 'algorithms/complexity-analysis' },
        { kind: 'flashcard', id: 'concept-algorithms-amortized-vs-expected' },
      ],
      note: 'Worst-case probes and expected versus amortized cost are touched; no item asks for best, average and worst case of quicksort, hash lookup or insertion sort.',
    },
    concepts: ['big-o-notation'],
  },
  {
    id: 'amortized-complexity',
    title: 'Amortized complexity',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'algorithms-complexity-002' },
        { kind: 'question', id: 'algorithms-complexity-004' },
        { kind: 'question', id: 'algorithms-structures-009' },
        { kind: 'primer', id: 'algorithms/complexity-analysis' },
        { kind: 'flashcard', id: 'concept-algorithms-amortized-vs-expected' },
      ],
      note: 'Doubling arrays and two-pointer loops are analysed amortized, with a flashcard separating amortized from expected.',
    },
    concepts: ['amortized-complexity'],
  },
  {
    id: 'time-space-trade-offs',
    title: 'Time versus space trade-offs',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'algorithms-complexity-001' },
        { kind: 'question', id: 'algorithms-complexity-005' },
        { kind: 'question', id: 'algorithms-patterns-009' },
        { kind: 'question', id: 'algorithms-patterns-003' },
        { kind: 'primer', id: 'algorithms/complexity-analysis' },
        { kind: 'primer', id: 'algorithms/backend-patterns' },
        { kind: 'flashcard', id: 'concept-algorithms-dynamic-programming' },
      ],
      note: 'Hash set for speed, recursion stack space and probabilistic structures are covered piecemeal; the trade-off is never assessed as a topic.',
    },
    concepts: ['time-space-tradeoff'],
  },
  {
    id: 'bfs-and-dfs',
    title: 'BFS and DFS',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'algorithms-structures-008' },
        { kind: 'question', id: 'algorithms-structures-003' },
        { kind: 'primer', id: 'algorithms/core-structures' },
        { kind: 'flashcard', id: 'concept-algorithms-bfs-vs-dfs' },
        { kind: 'exercise', id: 'exercise-py-deploy-order' },
      ],
      note: 'BFS is assessed at intermediate level and DFS only inside advanced topological sort; no basic DFS, cycle or visited-set item.',
    },
    concepts: ['graph-traversal'],
  },
  {
    id: 'graph-traversal',
    title: 'Graph traversal',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'algorithms-structures-008' },
        { kind: 'question', id: 'algorithms-structures-003' },
        { kind: 'question', id: 'algorithms-structures-005' },
        { kind: 'primer', id: 'algorithms/core-structures' },
        { kind: 'flashcard', id: 'concept-algorithms-bfs-vs-dfs' },
        { kind: 'exercise', id: 'exercise-py-deploy-order' },
      ],
      note: 'Shortest hops with BFS is covered; traversal order, visited marking and component finding appear only at advanced level.',
    },
    concepts: ['graph-traversal'],
  },
  {
    id: 'hash-based-aggregation',
    title: 'Hash-based aggregation',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'collections-aggregation-001' },
        { kind: 'question', id: 'collections-aggregation-002' },
        { kind: 'question', id: 'collections-aggregation-003' },
        { kind: 'question', id: 'collections-aggregation-004' },
        { kind: 'question', id: 'algorithms-patterns-004' },
        { kind: 'question', id: 'algorithms-patterns-003' },
        { kind: 'primer', id: 'collections-streams/aggregation' },
        { kind: 'primer', id: 'algorithms/backend-patterns' },
        { kind: 'flashcard', id: 'concept-collections-partitioningby' },
        { kind: 'exercise', id: 'exercise-py-top-k' },
      ],
      note: 'Grouping, counting and merging into maps are widely assessed and explained, up to partitioned aggregation at scale.',
    },
    concepts: ['hash-aggregation'],
  },
  {
    id: 'sliding-windows',
    title: 'Sliding windows',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'algorithms-patterns-004' },
        { kind: 'question', id: 'algorithms-complexity-004' },
        { kind: 'question', id: 'algorithms-patterns-006' },
        { kind: 'primer', id: 'algorithms/backend-patterns' },
      ],
      note: 'Window pattern recognition and amortized cost are assessed; writing the shrink-while-invalid loop is only in an advanced fill-in.',
    },
    concepts: ['two-pointers-sliding-window'],
  },
  {
    id: 'two-pointers',
    title: 'Two pointers',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'algorithms-complexity-004' },
        { kind: 'question', id: 'algorithms-patterns-004' },
        { kind: 'primer', id: 'algorithms/backend-patterns' },
        { kind: 'exercise', id: 'exercise-py-merge-intervals' },
      ],
      note: 'Two pointers is assessed through a matching item and a loop-cost item; no direct pair-sum or in-place partition question.',
    },
    concepts: ['two-pointers-sliding-window'],
  },
  {
    id: 'greedy-algorithms',
    title: 'Greedy algorithms',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'algorithms-patterns-008' },
        { kind: 'question', id: 'algorithms-patterns-005' },
        { kind: 'question', id: 'algorithms-patterns-007' },
        { kind: 'primer', id: 'algorithms/backend-patterns' },
        { kind: 'exercise', id: 'exercise-py-merge-intervals' },
      ],
      note: 'Greedy versus DP on coin change and greedy splitting are assessed with explanations; the primer has no greedy section.',
    },
    concepts: ['greedy-algorithms'],
  },
  {
    id: 'divide-and-conquer',
    title: 'Divide and conquer',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'algorithms-structures-006' },
        { kind: 'question', id: 'algorithms-patterns-002' },
        { kind: 'primer', id: 'algorithms/complexity-analysis' },
        { kind: 'exercise', id: 'exercise-py-first-bad-build' },
      ],
      note: 'Halving recurrences and merging sorted runs appear indirectly; no item addresses divide and conquer as a technique.',
    },
    concepts: ['recursion'],
  },
  {
    id: 'dynamic-programming-fundamentals',
    title: 'Dynamic programming fundamentals',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'algorithms-patterns-008' },
        { kind: 'question', id: 'algorithms-complexity-003' },
        { kind: 'primer', id: 'algorithms/backend-patterns' },
        { kind: 'flashcard', id: 'concept-algorithms-dynamic-programming' },
      ],
      note: 'Coin change and memoization are assessed and a flashcard gives the two properties; only two questions, no table-building or state design.',
    },
    concepts: ['dynamic-programming'],
  },
  {
    id: 'algorithm-correctness',
    title: 'Algorithm correctness',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'algorithms-structures-002' },
        { kind: 'question', id: 'algorithms-structures-008' },
        { kind: 'question', id: 'algorithms-patterns-002' },
        { kind: 'primer', id: 'algorithms/core-structures' },
      ],
      note: 'Correctness appears only through bug-finding items (boundaries, visited marking); no proof or reasoning item.',
    },
    concepts: ['loop-invariants'],
  },
  {
    id: 'loop-invariants',
    title: 'Loop invariants',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'algorithms-structures-002' },
        { kind: 'question', id: 'algorithms-patterns-002' },
        { kind: 'primer', id: 'algorithms/core-structures' },
      ],
      note: 'A binary search invariant bug and the heap invariant of k-way merge are assessed, but there are only two items.',
    },
    concepts: ['loop-invariants'],
  },
  {
    id: 'practical-complexity-analysis',
    title: 'Practical complexity analysis',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'algorithms-complexity-001' },
        { kind: 'question', id: 'algorithms-complexity-006' },
        { kind: 'question', id: 'algorithms-complexity-007' },
        { kind: 'question', id: 'algorithms-complexity-010' },
        { kind: 'question', id: 'algorithms-complexity-008' },
        { kind: 'primer', id: 'algorithms/complexity-analysis' },
        { kind: 'flashcard', id: 'concept-algorithms-amortized-vs-expected' },
      ],
      note: 'Hidden quadratics, pagination cost and code review of costs are covered thoroughly with real-input framing.',
    },
    concepts: ['big-o-notation'],
  },
])
