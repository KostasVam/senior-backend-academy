/** Concept registry: algorithms. See src/domain/content/knowledge.ts. */
import { defineKnowledge } from '@/content/define'

export default defineKnowledge([
  {
    id: 'big-o-notation',
    title: 'Asymptotic notation (Big O, Omega, Theta)',
    aliases: ['Big O', 'time complexity', 'space complexity', 'growth rate', 'Landau notation'],
    domain: 'algorithms',
    summary:
      'Big O gives an upper bound on how the cost of an algorithm grows with input size, ignoring constants and lower-order terms; Omega is a lower bound and Theta a tight bound. It compares growth, not absolute running time.',
    modules: [
      {
        module: 'algorithms',
        subtopic: 'complexity-analysis',
      },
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
        id: 'bo-recognise',
        level: 1,
        text: 'Identify O(1), O(log n), O(n), O(n log n) and O(n^2) growth from a description or code, and read what each means for a tenfold larger input.',
        relevance: 'essential',
      },
      {
        id: 'bo-analyse',
        level: 2,
        text: 'Derive the complexity of loops, nested loops and library calls with hidden linear cost, such as list membership tests inside a loop or OFFSET paging.',
        relevance: 'essential',
      },
      {
        id: 'bo-evaluate',
        level: 3,
        text: 'Evaluate real code for hidden quadratic or exponential behaviour, state the cost with the right variables, and explain when constants or I/O matter more than the asymptotic class.',
        relevance: 'expected',
      },
    ],
    resources: [
      {
        kind: 'primer',
        id: 'algorithms/complexity-analysis',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'algorithms-complexity-001',
        objective: 'bo-recognise',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'algorithms-structures-006',
        objective: 'bo-recognise',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-complexity-005',
        objective: 'bo-recognise',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-complexity-006',
        objective: 'bo-analyse',
        dimensions: ['troubleshooting', 'application'],
      },
      {
        kind: 'question',
        id: 'algorithms-complexity-007',
        objective: 'bo-analyse',
        dimensions: ['application'],
      },
      {
        kind: 'question',
        id: 'algorithms-complexity-010',
        objective: 'bo-evaluate',
        dimensions: ['recall', 'communication'],
      },
      {
        kind: 'question',
        id: 'algorithms-complexity-008',
        objective: 'bo-evaluate',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-complexity-003',
        objective: 'bo-evaluate',
        dimensions: ['application'],
      },
    ],
    readings: [
      {
        title: 'Python documentation: Time complexity of operations on built-in types',
        url: 'https://docs.python.org/3/library/time-complexity.html',
        kind: 'official',
      },
    ],
    review: {
      status: 'draft',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims'],
      limitations:
        'Reviewed by a second model; a dead reading was replaced. No authoritative text for the O, Omega and Theta definitions was checked. Stays draft.',
    },
  },
  {
    id: 'amortized-complexity',
    title: 'Amortized complexity',
    aliases: ['amortized analysis', 'amortised cost', 'aggregate analysis', 'amortized O(1)'],
    domain: 'algorithms',
    summary:
      'Amortized cost is the cost per operation averaged over a worst-case sequence of operations, with no probability involved. Appending to a dynamic array that grows geometrically is amortized O(1) although a single append can cost O(n).',
    modules: [
      {
        module: 'algorithms',
        subtopic: 'complexity-analysis',
      },
      {
        module: 'collections-streams',
        subtopic: 'map-internals',
      },
    ],
    objectives: [
      {
        id: 'am-define',
        level: 1,
        text: 'Define amortized cost as an average over a worst-case sequence of operations, and name examples: dynamic array append, two-pointer loops, hash table resizing.',
        relevance: 'essential',
      },
      {
        id: 'am-analyse',
        level: 2,
        text: 'Compute the total cost of an operation sequence by aggregate analysis, for example the copying done by a doubling array or the pointer moves of a sliding window.',
        relevance: 'essential',
      },
      {
        id: 'am-contrast',
        level: 3,
        text: 'Distinguish amortized, expected (average-case) and worst-case cost, and explain why geometric growth gives an amortized bound while a fixed growth step does not.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['big-o-notation', 'array'],
    resources: [
      {
        kind: 'primer',
        id: 'algorithms/complexity-analysis',
      },
      {
        kind: 'flashcard',
        id: 'concept-algorithms-amortized-vs-expected',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'algorithms-complexity-011',
        objective: 'am-define',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-complexity-012',
        objective: 'am-contrast',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-complexity-002',
        objective: 'am-analyse',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-complexity-004',
        objective: 'am-analyse',
        dimensions: ['recognition', 'mechanism'],
      },
    ],
    readings: [
      {
        title: 'Introduction to Algorithms (Cormen, Leiserson, Rivest, Stein)',
        kind: 'book',
        locator: 'Chapter 17 (3rd edition) or 16 (4th edition), Amortized Analysis: dynamic tables',
      },
      {
        title: 'ArrayList (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/ArrayList.html',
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
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: the CLRS chapter (not fetched).',
      fingerprint: '61ef587e06eee5b2',
    },
  },
])
