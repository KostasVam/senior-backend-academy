/**
 * Foundations checklist: data-structures.
 *
 * The audit records what the content offered before Part 4 (2026-12-07). It was produced by a
 * model reading the content index and the items, and spot-checked by the maintainer; coverage
 * levels are editorial judgements. `concepts` lists the registry entries that now model a topic.
 */
import { defineFoundations } from '@/content/define'

export default defineFoundations('data-structures', [
  {
    id: 'arrays',
    title: 'Arrays',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'collections-choice-005' },
        { kind: 'question', id: 'collections-choice-001' },
        { kind: 'question', id: 'algorithms-structures-006' },
        { kind: 'question', id: 'algorithms-complexity-001' },
        { kind: 'primer', id: 'algorithms/core-structures' },
        { kind: 'flashcard', id: 'concept-collections-arrays-aslist' },
      ],
      note: 'Array indexing cost, Arrays.asList and binary search on sorted arrays appear, but contiguous layout, fixed size and basic index operations are never assessed directly.',
    },
    concepts: ['array'],
  },
  {
    id: 'dynamic-arrays',
    title: 'Dynamic arrays',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'algorithms-complexity-002' },
        { kind: 'question', id: 'collections-choice-001' },
        { kind: 'question', id: 'algorithms-complexity-006' },
        { kind: 'primer', id: 'algorithms/complexity-analysis' },
        { kind: 'flashcard', id: 'concept-algorithms-amortized-vs-expected' },
      ],
      note: 'Doubling growth and amortized append cost are assessed directly and explained; ArrayList internals beyond insertion cost are thin.',
    },
    concepts: ['array', 'amortized-complexity'],
  },
  {
    id: 'linked-lists',
    title: 'Linked lists',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'collections-choice-001' },
        { kind: 'question', id: 'algorithms-patterns-001' },
        { kind: 'primer', id: 'algorithms/core-structures' },
        { kind: 'flashcard', id: 'concept-collections-linkedhashmap-lru' },
        { kind: 'exercise', id: 'exercise-py-lru-cache' },
      ],
      note: 'Only ArrayList versus LinkedList cost and the LRU doubly linked list use appear; no pointer manipulation, reversal or cycle questions.',
    },
    concepts: ['linear-structures'],
  },
  {
    id: 'stacks',
    title: 'Stacks',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'algorithms-structures-001' },
        { kind: 'question', id: 'algorithms-patterns-004' },
        { kind: 'question', id: 'algorithms-complexity-005' },
        { kind: 'primer', id: 'algorithms/core-structures' },
      ],
      note: 'Stacks appear in a matching question, monotonic stack and call stack depth; LIFO behaviour itself is never tested directly.',
    },
    concepts: ['linear-structures'],
  },
  {
    id: 'queues',
    title: 'Queues',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'algorithms-structures-008' },
        { kind: 'question', id: 'algorithms-structures-001' },
        { kind: 'question', id: 'algorithms-structures-004' },
        { kind: 'primer', id: 'algorithms/core-structures' },
      ],
      note: 'Queues show up as the BFS engine and in a matching item; FIFO semantics, circular buffers and queue implementations are not assessed.',
    },
    concepts: ['linear-structures'],
  },
  {
    id: 'deques',
    title: 'Deques',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'algorithms-complexity-006' },
        { kind: 'question', id: 'algorithms-patterns-006' },
        { kind: 'question', id: 'algorithms-structures-008' },
        { kind: 'primer', id: 'algorithms/core-structures' },
      ],
      note: 'A foundational Python deque versus list.pop(0) item and an advanced sliding-log limiter exist; Java ArrayDeque and double-ended operations are not directly assessed.',
    },
    concepts: ['linear-structures'],
  },
  {
    id: 'hash-tables',
    title: 'Hash tables',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'collections-map-001' },
        { kind: 'question', id: 'collections-map-007' },
        { kind: 'question', id: 'collections-map-002' },
        { kind: 'question', id: 'algorithms-complexity-001' },
        { kind: 'question', id: 'java-contracts-001' },
        { kind: 'primer', id: 'algorithms/core-structures' },
        { kind: 'primer', id: 'collections-streams/map-internals' },
        { kind: 'flashcard', id: 'concept-collections-hashmap-presize' },
      ],
      note: 'Collisions, resizing, load factor, hashCode contracts and lost entries are assessed and explained in depth.',
    },
    concepts: ['hash-function', 'hash-table'],
  },
  {
    id: 'sets',
    title: 'Sets',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'algorithms-complexity-001' },
        { kind: 'question', id: 'collections-map-004' },
        { kind: 'question', id: 'python-object-002' },
        { kind: 'question', id: 'collections-choice-004' },
        { kind: 'primer', id: 'algorithms/core-structures' },
      ],
      note: 'HashSet membership cost and set equality quirks appear, but set operations, uniqueness semantics and choosing between set types are not directly assessed.',
    },
    concepts: ['set-data-structure'],
  },
  {
    id: 'maps',
    title: 'Maps',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'collections-map-001' },
        { kind: 'question', id: 'collections-map-005' },
        { kind: 'question', id: 'collections-map-004' },
        { kind: 'question', id: 'collections-aggregation-001' },
        { kind: 'question', id: 'collections-aggregation-002' },
        { kind: 'question', id: 'collections-choice-004' },
        { kind: 'primer', id: 'collections-streams/map-internals' },
        { kind: 'primer', id: 'collections-streams/aggregation' },
        { kind: 'flashcard', id: 'concept-collections-hashmap-presize' },
        { kind: 'flashcard', id: 'concept-collections-linkedhashmap-lru' },
      ],
      note: 'HashMap, TreeMap, merge and computeIfAbsent are assessed directly with primers; Python dict is less covered.',
    },
    concepts: ['hash-table', 'java-hashmap'],
  },
  {
    id: 'binary-trees',
    title: 'Binary trees',
    audit: {
      coverage: 'none',
      found: [{ kind: 'primer', id: 'algorithms/core-structures' }],
      note: 'Only a primer sentence on tree height and a heap as complete binary tree; no traversal, height or structure questions.',
    },
    concepts: ['binary-search-tree'],
  },
  {
    id: 'binary-search-trees',
    title: 'Binary search trees',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'collections-map-005' },
        { kind: 'question', id: 'collections-map-004' },
        { kind: 'question', id: 'algorithms-structures-001' },
        { kind: 'primer', id: 'algorithms/core-structures' },
      ],
      note: 'TreeMap behaviour is assessed, and the primer notes degenerate BSTs, but no item tests BST insert, search or degeneration directly.',
    },
    concepts: ['binary-search-tree'],
  },
  {
    id: 'balanced-trees',
    title: 'Balanced trees',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'collections-map-001' },
        { kind: 'question', id: 'collections-map-005' },
        { kind: 'question', id: 'algorithms-structures-001' },
        { kind: 'primer', id: 'algorithms/core-structures' },
        { kind: 'primer', id: 'collections-streams/map-internals' },
      ],
      note: 'Red-black treeification and TreeMap are met through the Java API; rotations and balance guarantees are only mentioned in primers.',
    },
    concepts: ['balanced-search-trees'],
  },
  {
    id: 'b-trees',
    title: 'B-trees',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'databases-plans-002' },
        { kind: 'question', id: 'algorithms-complexity-007' },
        { kind: 'question', id: 'databases-plans-006' },
        { kind: 'question', id: 'algorithms-structures-006' },
        { kind: 'primer', id: 'databases/indexing-plans' },
        { kind: 'primer', id: 'algorithms/core-structures' },
        { kind: 'exercise', id: 'exercise-sql-keyset-page' },
      ],
      note: 'B-tree indexes are assessed from the database angle (column order, descent cost, fanout in an explanation); node structure and splits are not.',
    },
    concepts: ['balanced-search-trees'],
  },
  {
    id: 'heaps',
    title: 'Heaps',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'algorithms-structures-004' },
        { kind: 'question', id: 'algorithms-structures-009' },
        { kind: 'question', id: 'algorithms-structures-010' },
        { kind: 'question', id: 'algorithms-patterns-002' },
        { kind: 'question', id: 'collections-choice-006' },
        { kind: 'primer', id: 'algorithms/core-structures' },
        { kind: 'flashcard', id: 'concept-algorithms-binary-heap-costs' },
        { kind: 'exercise', id: 'exercise-py-top-k' },
      ],
      note: 'Heap property, heapify cost, iteration order and mutable-element breakage are assessed and explained.',
    },
    concepts: ['heap-priority-queue'],
  },
  {
    id: 'priority-queues',
    title: 'Priority queues',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'algorithms-structures-004' },
        { kind: 'question', id: 'collections-choice-006' },
        { kind: 'question', id: 'algorithms-patterns-002' },
        { kind: 'question', id: 'algorithms-structures-010' },
        { kind: 'primer', id: 'algorithms/core-structures' },
        { kind: 'flashcard', id: 'concept-algorithms-binary-heap-costs' },
        { kind: 'exercise', id: 'exercise-py-top-k' },
        { kind: 'design', id: 'design-job-scheduler' },
      ],
      note: 'Java PriorityQueue behaviour, scheduling and k-way merge are covered; the delayed-jobs design builds on them.',
    },
    concepts: ['heap-priority-queue'],
  },
  {
    id: 'graphs',
    title: 'Graphs',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'algorithms-structures-008' },
        { kind: 'question', id: 'algorithms-structures-003' },
        { kind: 'question', id: 'algorithms-structures-005' },
        { kind: 'question', id: 'algorithms-structures-001' },
        { kind: 'primer', id: 'algorithms/core-structures' },
        { kind: 'flashcard', id: 'concept-algorithms-bfs-vs-dfs' },
        { kind: 'exercise', id: 'exercise-py-deploy-order' },
      ],
      note: 'BFS shortest paths is assessed at intermediate level, other graph items are advanced; representation (adjacency list or matrix) is not assessed directly.',
    },
    concepts: ['graph-traversal'],
  },
  {
    id: 'tries',
    title: 'Tries',
    audit: { coverage: 'none', found: [], note: 'No item or primer mentions tries or prefix trees.' },
    concepts: ['trie'],
  },
])
