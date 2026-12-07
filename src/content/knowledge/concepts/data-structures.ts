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
        text: 'Explain why lookups are expected O(1) but O(n) in the worst case, and replace linear membership scans over lists with hash-based sets and maps in realistic code.',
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
    ],
    review: {
      status: 'draft',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims'],
      limitations:
        'Reviewed by a second model; wording on worst-case and amortised cost is consistent, but the only reading (CLRS) was not checked. Stays draft.',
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
])
