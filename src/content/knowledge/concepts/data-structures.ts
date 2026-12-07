/** Concept registry: data-structures. See src/domain/content/knowledge.ts. */
import { defineKnowledge } from '@/content/define'

export default defineKnowledge([
  {
    id: 'array',
    title: 'Arrays',
    aliases: ['array basics', 'contiguous memory', 'ArrayList', 'dynamic array'],
    domain: 'data-structures',
    summary:
      'An array is a fixed-size block of equally sized elements in contiguous memory, so reading or writing element i takes constant time. Inserting or removing in the middle shifts the following elements (linear time). ArrayList and Python list are resizable arrays built on this.',
    modules: [
      {
        module: 'algorithms',
        subtopic: 'core-structures',
      },
      {
        module: 'collections-streams',
        subtopic: 'collection-choice',
      },
    ],
    objectives: [
      {
        id: 'array-layout',
        level: 1,
        text: 'Describe an array as a fixed-size contiguous block with constant-time access by index, and say why inserting or removing in the middle costs linear time.',
        relevance: 'essential',
      },
      {
        id: 'array-list-costs',
        level: 2,
        text: 'Work out the total cost of building and editing an array-backed list, including element shifts on middle insertion, and compare it with a linked list.',
        relevance: 'essential',
      },
      {
        id: 'array-views',
        level: 2,
        text: 'Predict what happens when a fixed-size list view shares its backing array with the source: write-through changes, no resizing, and the contrast with a copy.',
        relevance: 'expected',
      },
    ],
    related: ['amortized-complexity'],
    resources: [
      {
        kind: 'primer',
        id: 'algorithms/core-structures',
      },
      {
        kind: 'primer',
        id: 'collections-streams/collection-choice',
      },
      {
        kind: 'flashcard',
        id: 'concept-collections-arrays-aslist',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'algorithms-structures-011',
        objective: 'array-layout',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'collections-choice-005',
        objective: 'array-views',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'collections-choice-001',
        objective: 'array-list-costs',
        dimensions: ['recognition', 'application'],
      },
    ],
    readings: [
      {
        title: 'ArrayList (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/ArrayList.html',
        kind: 'official',
      },
      {
        title: 'LinkedList (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/LinkedList.html',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: that a Python list is a resizable array of pointers (CPython detail).',
      fingerprint: 'e94150e89a23fd64',
    },
  },
  {
    id: 'hash-function',
    title: 'Hash functions',
    aliases: ['hashing', 'hash code', 'non-cryptographic hash'],
    domain: 'data-structures',
    summary:
      'A hash function maps a key of any size to a fixed-size integer, deterministically: equal keys always give equal hashes. A good non-cryptographic hash spreads typical keys evenly over its range, but since the range is finite, distinct keys can collide.',
    modules: [
      {
        module: 'algorithms',
        subtopic: 'core-structures',
      },
      {
        module: 'collections-streams',
        subtopic: 'map-internals',
      },
      {
        module: 'distributed-systems',
        subtopic: 'scaling-topology',
      },
      {
        module: 'kafka',
        subtopic: 'producers',
      },
    ],
    objectives: [
      {
        id: 'hf-properties',
        level: 1,
        text: 'State the properties a hash function needs in data structures: deterministic, fixed-range output, even spread over typical keys, and unavoidable collisions.',
        relevance: 'essential',
      },
      {
        id: 'hf-bucket-index',
        level: 2,
        text: 'Reduce a hash value to a bucket or partition index safely, including negative hashes and the Math.abs(Integer.MIN_VALUE) edge case, and predict how the index changes with the range size.',
        relevance: 'essential',
      },
      {
        id: 'hf-choose',
        level: 3,
        text: 'Choose and seed a hash for a purpose such as percentage rollout bucketing, so assignment is stable, evenly spread and not correlated across flags.',
        relevance: 'advanced',
      },
    ],
    resources: [
      {
        kind: 'primer',
        id: 'algorithms/core-structures',
      },
      {
        kind: 'primer',
        id: 'distributed-systems/scaling-topology',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'algorithms-structures-012',
        objective: 'hf-properties',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-patterns-011',
        objective: 'hf-choose',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'kafka-producers-004',
        objective: 'hf-bucket-index',
        dimensions: ['mechanism', 'transfer'],
      },
    ],
    readings: [
      {
        title: 'Java SE 17 API: Math.abs(int)',
        url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/lang/Math.html#abs(int)',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: the claim on uncorrelated percentage rollouts across flags; the reading covers only Math.abs.',
      fingerprint: '881d15364981e075',
    },
  },
  {
    id: 'hash-table',
    title: 'Hash tables: buckets, collisions, load factor and resizing',
    aliases: ['hash map', 'dictionary', 'hash set', 'associative array', 'chaining', 'open addressing'],
    domain: 'data-structures',
    summary:
      'A hash table stores entries in an array of buckets chosen by hashing the key. Colliding keys share a bucket (chaining) or probe to another slot (open addressing). Lookup is expected O(1) and O(n) in the worst case; resizing at a load-factor limit keeps inserts amortized O(1).',
    modules: [
      {
        module: 'algorithms',
        subtopic: 'core-structures',
      },
      {
        module: 'algorithms',
        subtopic: 'complexity-analysis',
      },
      {
        module: 'collections-streams',
        subtopic: 'map-internals',
      },
      {
        module: 'algorithms',
        subtopic: 'backend-patterns',
      },
    ],
    objectives: [
      {
        id: 'ht-structure',
        level: 1,
        text: 'Describe a hash table as an array of buckets indexed by a hash of the key, define a collision, and name chaining and open addressing as the standard resolutions.',
        relevance: 'essential',
      },
      {
        id: 'ht-cost',
        level: 2,
        text: 'Explain why lookups are expected O(1) but O(n) in the worst case (all keys in one bucket; OpenJDK tree bins give O(log n) for Comparable keys), and replace linear membership scans over lists with hash-based sets and maps in realistic code.',
        relevance: 'essential',
      },
      {
        id: 'ht-resize',
        level: 3,
        text: 'Explain how load factor and resizing trade memory against collision length, and why rehashing keeps inserts amortized O(1) while a single resize is O(n).',
        relevance: 'expected',
      },
    ],
    prerequisites: ['array', 'hash-function', 'amortized-complexity'],
    resources: [
      {
        kind: 'primer',
        id: 'algorithms/core-structures',
      },
      {
        kind: 'primer',
        id: 'collections-streams/map-internals',
      },
      {
        kind: 'flashcard',
        id: 'concept-collections-hashmap-presize',
      },
      {
        kind: 'flashcard',
        id: 'concept-algorithms-amortized-vs-expected',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'algorithms-structures-013',
        objective: 'ht-structure',
        dimensions: ['recognition'],
      },
      {
        kind: 'question',
        id: 'algorithms-complexity-001',
        objective: 'ht-cost',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'collections-map-007',
        objective: 'ht-resize',
        dimensions: ['recognition', 'mechanism'],
      },
    ],
    readings: [
      {
        title: 'Introduction to Algorithms (Cormen, Leiserson, Rivest, Stein)',
        kind: 'book',
        locator: 'Chapter 11, Hash Tables',
      },
      {
        title: 'NIST Dictionary of Algorithms and Data Structures: hash table',
        url: 'https://xlinux.nist.gov/dads/HTML/hashtab.html',
        kind: 'article',
      },
      {
        title: 'HashMap (Java SE 17 API): capacity, load factor, rehashing and constant-time performance',
        url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/HashMap.html',
        kind: 'official',
      },
      {
        title: 'OpenJDK 17 source: java.util.HashMap (hash spreading, table sizing, tree bins)',
        url: 'https://raw.githubusercontent.com/openjdk/jdk17u/master/src/java.base/share/classes/java/util/HashMap.java',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked: NIST hash table entry and Java 17 HashMap Javadoc (buckets, collisions, load factor, doubling, constant time given dispersion); O(n) worst case, tree-bin O(log n) for Comparable keys and amortized resize cost (under 2 moves per insert) by running JDK 17 and Python 3.11. Not verified: CLRS ch. 11, open addressing details.',
      fingerprint: '9a555626f486ce83',
    },
  },
  {
    id: 'binary-search-tree',
    title: 'Binary search trees and ordered maps',
    aliases: ['BST', 'sorted map', 'TreeMap', 'red-black tree', 'ordered map'],
    domain: 'data-structures',
    summary:
      'A binary search tree keeps keys ordered so that a lookup follows one path whose length is the tree height, logarithmic when balanced and linear when degenerate. Ordered structures support range queries and nearest-key lookups that a hash table cannot, and databases use wide B-tree nodes to keep the tree shallow on disk.',
    modules: [
      { module: 'algorithms', subtopic: 'core-structures' },
      { module: 'collections-streams', subtopic: 'collection-choice' },
      { module: 'databases', subtopic: 'indexing-plans' },
    ],
    objectives: [
      {
        id: 'bst-invariant',
        level: 1,
        text: 'Describe the ordering invariant of a binary search tree and why lookup costs time proportional to its height: logarithmic when balanced, linear when degenerate.',
        relevance: 'essential',
      },
      {
        id: 'bst-ordered-uses',
        level: 2,
        text: 'Explain what an ordered structure offers that a hash table does not (range queries, ordered iteration, nearest key), and why databases use wide B-tree nodes rather than binary trees.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['big-o-notation'],
    related: ['hash-table', 'java-hashmap', 'array'],
    alternatives: ['hash-table'],
    resources: [{ kind: 'primer', id: 'algorithms/core-structures' }],
    assessments: [
      {
        kind: 'question',
        id: 'algorithms-structures-014',
        objective: 'bst-invariant',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-structures-015',
        objective: 'bst-ordered-uses',
        dimensions: ['recognition', 'application'],
      },
    ],
    readings: [
      {
        title: 'TreeMap (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/TreeMap.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL 16 documentation: Index Types (B-tree)',
        url: 'https://www.postgresql.org/docs/16/indexes-types.html',
        kind: 'official',
        locator: 'Section 11.2.1',
      },
    ],
    versions: [],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: that wide B-tree nodes keep on-disk trees shallow.',
      fingerprint: '657ce7154e448e63',
    },
  },
  {
    id: 'linear-structures',
    title: 'Linked lists, stacks, queues and deques',
    aliases: [
      'linked list',
      'singly linked list',
      'doubly linked list',
      'stack',
      'queue',
      'deque',
      'LIFO',
      'FIFO',
      'ArrayDeque',
      'circular buffer',
    ],
    domain: 'data-structures',
    summary:
      'A linked list chains nodes by references, giving constant-time insertion at a known node but linear access by position. A stack is last in, first out, a queue is first in, first out, and a deque works at both ends; array-backed implementations make each end operation amortized constant time.',
    modules: [
      { module: 'algorithms', subtopic: 'core-structures' },
      { module: 'collections-streams', subtopic: 'collection-choice' },
      { module: 'algorithms', subtopic: 'backend-patterns' },
    ],
    objectives: [
      {
        id: 'ls-linked-list',
        level: 1,
        text: 'Describe a linked list as nodes joined by next (and previous) references, give its costs, and rewire links without losing the rest of the list.',
        relevance: 'essential',
      },
      {
        id: 'ls-lifo-fifo',
        level: 1,
        text: 'State the stack (last in, first out), queue (first in, first out) and deque disciplines, and map their operations to the methods of a double-ended queue.',
        relevance: 'essential',
      },
      {
        id: 'ls-implementations',
        level: 2,
        text: 'Choose an implementation for a stack or queue by cost: an array-backed deque for both ends, and avoid removing from the front of an array list.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['array'],
    related: ['heap-priority-queue', 'graph-traversal'],
    assessments: [
      {
        kind: 'question',
        id: 'collections-choice-001',
        objective: 'ls-linked-list',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'algorithms-structures-017',
        objective: 'ls-linked-list',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-structures-016',
        objective: 'ls-lifo-fifo',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-complexity-006',
        objective: 'ls-implementations',
        dimensions: ['application', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'algorithms-patterns-006',
        objective: 'ls-implementations',
        dimensions: ['application', 'transfer'],
      },
    ],
    readings: [
      {
        title: 'NIST Dictionary of Algorithms and Data Structures: linked list',
        url: 'https://xlinux.nist.gov/dads/HTML/linkedList.html',
        kind: 'article',
      },
      {
        title: 'NIST Dictionary of Algorithms and Data Structures: stack',
        url: 'https://xlinux.nist.gov/dads/HTML/stack.html',
        kind: 'article',
      },
      {
        title: 'NIST Dictionary of Algorithms and Data Structures: queue',
        url: 'https://xlinux.nist.gov/dads/HTML/queue.html',
        kind: 'article',
      },
      {
        title: 'NIST Dictionary of Algorithms and Data Structures: deque',
        url: 'https://xlinux.nist.gov/dads/HTML/deque.html',
        kind: 'article',
      },
      {
        title: 'ArrayDeque (Java SE 17 API)',
        url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/ArrayDeque.html',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims'],
      limitations:
        'Checked: ArrayDeque Javadoc 17 (method equivalences, null rejected, amortized constant time), Python collections docs (deque O(1) ends, list pop(0) O(n)), list reversal and deque output run on Python 3.11 and JDK 17. Not verified: NIST linked list, stack, queue, deque pages (not fetched), practice claims on node overhead.',
      fingerprint: '63bfd4f04cccadb5',
    },
  },
  {
    id: 'set-data-structure',
    title: 'Sets: uniqueness, hash sets, linked sets and tree sets',
    aliases: ['HashSet', 'TreeSet', 'LinkedHashSet', 'set membership', 'deduplication', 'unique elements'],
    domain: 'data-structures',
    summary:
      'A set stores each element at most once. A hash set decides sameness with equals and hashCode and gives expected constant-time membership, a linked hash set adds insertion order, and a tree set decides sameness with its ordering and keeps sorted order at logarithmic cost.',
    modules: [
      { module: 'collections-streams', subtopic: 'collection-choice' },
      { module: 'collections-streams', subtopic: 'map-internals' },
      { module: 'algorithms', subtopic: 'core-structures' },
    ],
    objectives: [
      {
        id: 'sd-semantics',
        level: 1,
        text: 'Predict what a set keeps for duplicates and in what order it iterates for a hash set, a linked hash set and a tree set, including a comparator that disagrees with equals.',
        relevance: 'essential',
      },
      {
        id: 'sd-choose',
        level: 2,
        text: 'Replace list scans with a set for membership and de-duplication, and choose the set type by the order and cost required.',
        relevance: 'essential',
      },
    ],
    prerequisites: ['hash-table'],
    related: ['set-operations', 'binary-search-tree', 'object-equality-hashing'],
    assessments: [
      {
        kind: 'question',
        id: 'collections-choice-008',
        objective: 'sd-semantics',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-complexity-001',
        objective: 'sd-choose',
        dimensions: ['recognition', 'application'],
      },
    ],
    readings: [
      {
        title: 'HashSet (Java SE 17 API)',
        url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/HashSet.html',
        kind: 'official',
      },
      {
        title: 'LinkedHashSet (Java SE 17 API)',
        url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/LinkedHashSet.html',
        kind: 'official',
      },
      {
        title: 'TreeSet (Java SE 17 API)',
        url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/TreeSet.html',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims'],
      limitations:
        'Checked: TreeSet Javadoc 17 (comparator decides equality, log(n), consistency with equals) and the LinkedHashSet, HashSet and TreeSet behaviours by running JDK 17.0.15. Not verified: HashSet and LinkedHashSet Javadoc pages were not fetched by the reviewer; memory remarks are judgement.',
      fingerprint: 'fe7bc77b40652b4f',
    },
  },
  {
    id: 'heap-priority-queue',
    title: 'Binary heaps and priority queues',
    aliases: ['heap', 'min-heap', 'max-heap', 'PriorityQueue', 'heapq', 'top-K', 'k-way merge'],
    domain: 'data-structures',
    summary:
      'A binary heap is a complete tree stored in an array in which every parent is no larger than its children, so the minimum is at the root: peek is constant, insert and extract are logarithmic, and building from n items is linear. It implements a priority queue, but is not sorted.',
    modules: [
      { module: 'algorithms', subtopic: 'core-structures' },
      { module: 'algorithms', subtopic: 'backend-patterns' },
      { module: 'collections-streams', subtopic: 'collection-choice' },
    ],
    objectives: [
      {
        id: 'hp-heap',
        level: 1,
        text: 'Describe the heap property and array layout, state the costs of peek, insert, extract and building a heap, and explain why iterating a heap does not give sorted order.',
        relevance: 'essential',
      },
      {
        id: 'hp-priority-queue',
        level: 2,
        text: 'Use a priority queue for top-K, scheduling and k-way merging, and avoid breaking it by changing an element priority in place or by relying on remove(Object).',
        relevance: 'essential',
      },
    ],
    prerequisites: ['array', 'big-o-notation'],
    related: ['linear-structures', 'binary-search-tree'],
    resources: [{ kind: 'flashcard', id: 'concept-algorithms-binary-heap-costs' }],
    assessments: [
      {
        kind: 'question',
        id: 'algorithms-structures-004',
        objective: 'hp-heap',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-structures-009',
        objective: 'hp-heap',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'collections-choice-006',
        objective: 'hp-priority-queue',
        dimensions: ['troubleshooting', 'mechanism'],
      },
      { kind: 'question', id: 'algorithms-patterns-002', objective: 'hp-priority-queue', dimensions: ['application'] },
    ],
    readings: [
      {
        title: 'NIST Dictionary of Algorithms and Data Structures: heap',
        url: 'https://xlinux.nist.gov/dads/HTML/heap.html',
        kind: 'article',
      },
      {
        title: 'PriorityQueue (Java SE 17 API)',
        url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/PriorityQueue.html',
        kind: 'official',
      },
      {
        title: 'heapq: Heap queue algorithm (Python 3 documentation)',
        url: 'https://docs.python.org/3/library/heapq.html',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked: NIST heap definition, PriorityQueue Javadoc 17 (O(log n) offer/poll, constant peek, linear remove(Object), iteration order unspecified), heapq docs (heapify linear, heap invariant, changing priority breaks it). Not verified: array layout is from the heapq invariant only; k-way merge and top-K uses rest on the existing items.',
      fingerprint: '40471a2242d27dc2',
    },
  },
  {
    id: 'balanced-search-trees',
    title: 'Balanced search trees and B-trees',
    aliases: [
      'AVL tree',
      'red-black tree',
      'rotation',
      'B-tree',
      'B+ tree',
      'self-balancing tree',
      'node split',
      'fan-out',
    ],
    domain: 'data-structures',
    summary:
      'Self-balancing search trees (AVL, red-black) use rotations to keep their height proportional to log n, so insert, delete and lookup are logarithmic in the worst case. A B-tree packs many keys into each node and splits full nodes upward, keeping every leaf at one depth and the tree very shallow for disk pages.',
    modules: [
      { module: 'algorithms', subtopic: 'core-structures' },
      { module: 'databases', subtopic: 'indexing-plans' },
      { module: 'collections-streams', subtopic: 'collection-choice' },
    ],
    objectives: [
      {
        id: 'bt-balance',
        level: 2,
        text: 'Explain how rotations restore balance after an insert without changing the key order, and what guarantee a balanced tree gives that a plain search tree does not.',
        relevance: 'expected',
      },
      {
        id: 'bt-btree',
        level: 2,
        text: 'Explain how a B-tree node splits when full, why the tree grows only at the root, and how fan-out sets the height and the page reads of an index lookup.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['binary-search-tree'],
    related: ['hash-table', 'array'],
    assessments: [
      {
        kind: 'question',
        id: 'algorithms-structures-019',
        objective: 'bt-balance',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-structures-020',
        objective: 'bt-btree',
        dimensions: ['recognition', 'mechanism'],
      },
    ],
    readings: [
      {
        title: 'NIST Dictionary of Algorithms and Data Structures: AVL tree',
        url: 'https://xlinux.nist.gov/dads/HTML/avltree.html',
        kind: 'article',
      },
      {
        title: 'NIST Dictionary of Algorithms and Data Structures: red-black tree',
        url: 'https://xlinux.nist.gov/dads/HTML/redblack.html',
        kind: 'article',
      },
      {
        title: 'NIST Dictionary of Algorithms and Data Structures: B-tree',
        url: 'https://xlinux.nist.gov/dads/HTML/btree.html',
        kind: 'article',
      },
      {
        title: 'TreeMap (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/TreeMap.html',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims'],
      limitations:
        'Checked: NIST AVL and red-black entries (height balance, no leaf twice as far, 2 log2(n+1)), TreeMap Javadoc log(n); ran an AVL tree (height 10 for 1,023 sorted keys, in-order kept) and a B-tree (leaves at one depth, height grows only at root splits, bound holds). Not verified: NIST B-tree page gives only the definition; CLRS not fetched.',
      fingerprint: '3ea038c001de7c72',
    },
  },
  {
    id: 'trie',
    title: 'Tries (prefix trees)',
    aliases: ['prefix tree', 'radix tree', 'autocomplete', 'longest prefix match', 'digital tree'],
    domain: 'data-structures',
    summary:
      'A trie stores strings as paths of characters from the root, so keys with a common prefix share nodes and a lookup costs time proportional to the key length, whatever the number of keys. It answers prefix queries and longest-prefix matches, at the price of per-node memory.',
    modules: [
      { module: 'algorithms', subtopic: 'core-structures' },
      { module: 'algorithms', subtopic: 'backend-patterns' },
    ],
    objectives: [
      {
        id: 'tr-structure',
        level: 1,
        text: 'Describe a trie with shared prefixes and end-of-word flags, count its nodes for a word list, and state that a lookup costs the key length, not the number of keys.',
        relevance: 'expected',
      },
      {
        id: 'tr-choose',
        level: 2,
        text: 'Choose between a trie, a hash set and a sorted structure for prefix queries and longest-prefix matching, and name the memory cost of a trie.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['hash-table'],
    related: ['binary-search-tree', 'balanced-search-trees'],
    assessments: [
      {
        kind: 'question',
        id: 'algorithms-structures-021',
        objective: 'tr-structure',
        dimensions: ['mechanism', 'application'],
      },
      {
        kind: 'question',
        id: 'algorithms-structures-022',
        objective: 'tr-choose',
        dimensions: ['recognition', 'application', 'transfer'],
      },
    ],
    readings: [
      {
        title: 'NIST Dictionary of Algorithms and Data Structures: trie',
        url: 'https://xlinux.nist.gov/dads/HTML/trie.html',
        kind: 'article',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked: NIST trie entry (one node per common prefix; it stores strings in extra leaf nodes, a variant of the end-flag form used here), node count 10 against 21 letters, longest-prefix walks and the floor counterexample run in Python 3.11. Not verified: O(L) lookup cost is reasoning, not in NIST; memory comparison with hash sets is judgement.',
      fingerprint: '5a88140bf1dfe653',
    },
  },
  {
    id: 'graph-traversal',
    title: 'Graphs: representation, BFS and DFS',
    aliases: [
      'graph',
      'adjacency list',
      'adjacency matrix',
      'breadth-first search',
      'depth-first search',
      'BFS',
      'DFS',
      'topological sort',
      'connected components',
      'shortest path unweighted',
    ],
    domain: 'data-structures',
    summary:
      'A graph of vertices and edges is stored as adjacency lists (O(V+E) memory, suited to sparse graphs) or a matrix (O(V squared)). Breadth-first search uses a queue and finds fewest-edge paths; depth-first search uses a stack or recursion. Both cost O(V+E) when each vertex is marked visited when first discovered.',
    modules: [
      { module: 'algorithms', subtopic: 'core-structures' },
      { module: 'algorithms', subtopic: 'backend-patterns' },
    ],
    objectives: [
      {
        id: 'gt-represent',
        level: 1,
        text: 'Choose between an adjacency list and an adjacency matrix for a graph, with the memory and neighbour-listing cost of each.',
        relevance: 'essential',
      },
      {
        id: 'gt-bfs-dfs',
        level: 2,
        text: 'Run BFS (queue, fewest edges in an unweighted graph) and DFS (stack or recursion), mark vertices visited when discovered, and diagnose a search that uses the wrong end of its deque.',
        relevance: 'essential',
      },
      {
        id: 'gt-apply',
        level: 3,
        text: 'Model a backend problem as a graph and solve it with a traversal: dependency ordering with cycle detection, connected components, reachability.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['linear-structures', 'big-o-notation', 'graph-fundamentals'],
    related: ['hash-table', 'array'],
    assessments: [
      {
        kind: 'question',
        id: 'algorithms-structures-018',
        objective: 'gt-represent',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-structures-008',
        objective: 'gt-bfs-dfs',
        dimensions: ['troubleshooting', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-structures-003',
        objective: 'gt-apply',
        dimensions: ['application', 'communication'],
      },
      {
        kind: 'question',
        id: 'algorithms-structures-005',
        objective: 'gt-apply',
        dimensions: ['application', 'transfer'],
      },
      { kind: 'exercise', id: 'exercise-py-deploy-order', objective: 'gt-apply', dimensions: ['application'] },
    ],
    readings: [
      {
        title: 'NIST Dictionary of Algorithms and Data Structures: breadth-first search',
        url: 'https://xlinux.nist.gov/dads/HTML/breadthfirst.html',
        kind: 'article',
      },
      {
        title: 'NIST Dictionary of Algorithms and Data Structures: depth-first search',
        url: 'https://xlinux.nist.gov/dads/HTML/depthfirst.html',
        kind: 'article',
      },
      {
        title: 'Introduction to Algorithms (Cormen, Leiserson, Rivest, Stein)',
        kind: 'book',
        locator:
          'Elementary Graph Algorithms: representations, breadth-first search, depth-first search, topological sort (Chapter 22 in the 3rd edition, 20 in the 4th)',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked: NIST breadth-first (queue) and depth-first (recursion) entries, BFS and DFS distances on the example graph, edge looks at most E on random graphs, marking at dequeue pops vertices repeatedly. Not verified: O(V+E) bounds and adjacency list and matrix costs are textbook (CLRS not fetched); NIST does not mention shortest paths.',
      fingerprint: '7271a5e65b461506',
    },
  },
])
