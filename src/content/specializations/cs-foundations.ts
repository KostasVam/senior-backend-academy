import { defineSpecialization } from '@/domain/content/specialization'

export default defineSpecialization({
  id: 'cs-foundations',
  kind: 'track',
  title: 'Computer science and backend foundations',
  summary:
    'The computer science that backend work rests on: how hardware and the operating system run a program, the discrete mathematics behind hashing and graphs, core data structures and algorithms, networking, relational databases, and the habits of programming and testing.',
  audience:
    'Engineers who learned backend work by doing it and want the underlying theory, and learners moving from a first language towards backend roles. No prior knowledge beyond basic programming is assumed.',
  foundations: ['http-semantics'],
  objectives: [
    'Explain how data is represented and moved by hardware, including integer overflow, floating-point error, caches and durable storage.',
    'Describe how an operating system runs processes and threads (from practice questions and the process-memory visualizer), and diagnose deadlock and unsafe shared state.',
    'Apply sets, relations, graphs, probability and induction to reason about backend code.',
    'Choose a data structure and an algorithm for a task and justify the choice with complexity analysis.',
    'Trace a request through DNS, TCP, TLS and routing, and explain what each layer guarantees.',
    'Write relational queries and design tables, keys and indexes that keep data consistent.',
    'Design test cases, and reason about test levels, doubles and determinism through practice questions.',
  ],
  stages: [
    {
      id: 'architecture',
      title: 'Computer architecture',
      summary:
        'Numbers, memory and storage as the machine sees them: two\'s complement, floating-point rounding, the memory hierarchy, pipelines, multicore memory ordering and what durable actually means.',
      concepts: ['binary-representation', 'floating-point', 'memory-hierarchy', 'cpu-pipelines', 'multicore-memory-ordering', 'storage-and-durability'],
      steps: [
        { kind: 'lesson', ref: 'hardware-integers-bits-and-overflow', why: 'Bits, hexadecimal, two\'s complement and integer overflow.' },
        { kind: 'visualizer', ref: 'binary-floating-point', why: 'Byte overflow, two\'s complement and floating-point rounding on one screen.' },
        { kind: 'lesson', ref: 'hardware-memory-hierarchy-and-storage', why: 'Locality, caches, the page cache and what a durable write requires.' },
        { kind: 'lesson', ref: 'hardware-pipelines-and-cores', why: 'Pipelines, branch prediction, multicore scaling and memory ordering.' },
      ],
      practice: [],
    },
    {
      id: 'operating-systems',
      title: 'Operating systems',
      summary:
        'What the kernel gives a program: processes with address spaces, threads, virtual memory, system calls, scheduling, signals, and the synchronization and deadlock problems that shared state creates. Processes, threads and virtual memory come from practice questions and the process-memory visualizer, not from a lesson.',
      concepts: ['process', 'thread', 'virtual-memory', 'stack-and-heap', 'system-call', 'kernel-user-space', 'file-descriptor', 'cpu-scheduling', 'unix-signals', 'deadlock', 'synchronization'],
      steps: [
        { kind: 'lesson', ref: 'os-kernel-signals-and-scheduling', why: 'The kernel boundary, system calls, file descriptors, signals, scheduling and deadlock.' },
        { kind: 'comparison', ref: 'stack-vs-heap', why: 'Where call frames and long-lived objects live.' },
        { kind: 'visualizer', ref: 'process-memory', why: 'Stack frames, the heap and resident pages of a running process.' },
        { kind: 'lesson', ref: 'concurrency-synchronization-and-thread-pools', why: 'Locks, monitors and semaphores, then sizing a thread pool.' },
        { kind: 'visualizer', ref: 'java-thread-interleaving', why: 'Lost increments, monitors and deadlock shown as thread interleavings.' },
      ],
      practice: [],
    },
    {
      id: 'discrete-math',
      title: 'Discrete mathematics',
      summary:
        'The mathematics used in backend reasoning: sets and Boolean logic (including SQL three-valued logic), counting and collisions, probability, relations and orders, graphs, induction and recurrences.',
      concepts: ['set-operations', 'boolean-logic', 'counting-and-collisions', 'probability-basics', 'relations-functions-orders', 'graph-fundamentals', 'loop-invariants-and-induction', 'recurrence-relations'],
      steps: [
        { kind: 'lesson', ref: 'math-sets-logic-and-counting', why: 'Sets, logic, counting and probability applied to backend problems.' },
        { kind: 'lesson', ref: 'math-relations-orders-and-graphs', why: 'Equivalence relations, orderings, DAGs and trees in backend code.' },
        { kind: 'lesson', ref: 'math-invariants-induction-and-recurrences', why: 'Proving components correct and costing recursive algorithms.' },
      ],
      practice: [],
    },
    {
      id: 'data-structures',
      title: 'Data structures',
      summary:
        'Arrays, hash tables, lists, stacks and queues, sets, heaps, search trees, tries and graphs: how each works, what it costs, and the use of several together in an LRU cache. Heaps are taught in the dsa-core-techniques lesson, in the next stage.',
      concepts: ['array', 'hash-function', 'hash-table', 'binary-search-tree', 'linear-structures', 'set-data-structure', 'heap-priority-queue', 'balanced-search-trees', 'trie', 'graph-traversal'],
      steps: [
        { kind: 'lesson', ref: 'hash-tables-and-hashmap', why: 'Buckets, collisions, resizing and a real HashMap.' },
        { kind: 'visualizer', ref: 'hash-tables', why: 'Collisions, replacement and resizing step by step.' },
        { kind: 'lesson', ref: 'dsa-linear-structures-and-sets', why: 'Linked lists, stacks, queues, deques and sets.' },
        { kind: 'lesson', ref: 'dsa-balanced-trees-and-tries', why: 'Balanced trees, B-trees and tries.' },
        { kind: 'visualizer', ref: 'search-trees', why: 'Why an unbalanced tree degrades and a B-tree does not.' },
        { kind: 'lesson', ref: 'dsa-graph-traversal', why: 'Graph representation, BFS and DFS.' },
        { kind: 'visualizer', ref: 'graph-traversal', why: 'BFS, DFS and Dijkstra on one small graph.' },
        { kind: 'project', ref: 'lru-cache/core-structure', why: 'After the earlier stages of this project (contract): Combine a hash map and a linked list into an O(1) cache.' },
      ],
      practice: ['algorithms/core-structures'],
    },
    {
      id: 'algorithms',
      title: 'Algorithms and complexity',
      summary:
        'Asymptotic analysis and the standard techniques: searching, sorting, recursion, dynamic programming, greedy choice, windows and hash-based counting, with the time and space trade-offs between them. Big-O and amortized complexity are practice only (algorithms/complexity-analysis).',
      concepts: ['big-o-notation', 'amortized-complexity', 'searching-algorithms', 'sorting-algorithms', 'recursion', 'dynamic-programming', 'greedy-algorithms', 'two-pointers-sliding-window', 'hash-aggregation', 'time-space-tradeoff', 'loop-invariants'],
      steps: [
        { kind: 'lesson', ref: 'dsa-search-invariants-and-recursion', why: 'Binary search, loop invariants and recursion.' },
        { kind: 'lesson', ref: 'dsa-core-techniques', why: 'Heaps, sorting, dynamic programming, windows and trade-offs.' },
        { kind: 'lesson', ref: 'dsa-greedy-choice', why: 'When a local choice is enough and when it is not.' },
        { kind: 'exercise', ref: 'exercise-py-first-bad-build', why: 'Binary search applied to finding the first bad build.' },
        { kind: 'exercise', ref: 'exercise-py-top-k', why: 'Hash counting and a heap for the k most frequent values.' },
        { kind: 'exercise', ref: 'exercise-py-merge-intervals', why: 'Sorting plus a single pass over overlapping intervals.' },
      ],
      practice: ['algorithms/complexity-analysis', 'algorithms/backend-patterns'],
    },
    {
      id: 'networking',
      title: 'Networking',
      summary:
        'From a name to a connection: DNS, IP addressing and routing, NAT, TCP and congestion control, TLS and reverse proxies, as they appear in one HTTP request.',
      concepts: ['dns-resolution', 'tcp-connection', 'tls-handshake', 'reverse-proxy', 'tcp-flow-congestion', 'nat', 'network-layers-and-ethernet', 'ip-addressing-and-routing'],
      steps: [
        { kind: 'lesson', ref: 'network-addressing-and-transport', why: 'Layers, addresses, routes, NAT and TCP windows.' },
        { kind: 'lesson', ref: 'the-life-of-a-request', why: 'DNS, TCP, TLS and a waiting connection pool in one request.' },
        { kind: 'visualizer', ref: 'request-lifecycle', why: 'Each phase of a request with keep-alive and pool waiting.' },
        { kind: 'comparison', ref: 'tcp-vs-udp', why: 'What TCP guarantees that UDP does not, and the cost.' },
      ],
      practice: ['networking-api/transport-protocols'],
    },
    {
      id: 'databases',
      title: 'Database fundamentals',
      summary:
        'The relational model, relational algebra and SQL, integrity constraints, normalization, indexes and query plans, and the guarantees of a transaction.',
      concepts: ['relational-model', 'relational-algebra', 'sql-dml-basics', 'sql-joins-subqueries', 'sql-aggregation-null', 'relational-integrity', 'normalization', 'database-indexes', 'query-execution-plans', 'transaction-acid'],
      steps: [
        { kind: 'lesson', ref: 'data-relational-model-and-sql', why: 'Tables, algebra, joins, aggregates and NULL.' },
        { kind: 'lesson', ref: 'data-normalization-indexes-and-plans', why: 'Normal forms, index design and reading a query plan.' },
        { kind: 'comparison', ref: 'btree-vs-hash-index', why: 'Which queries each index type can serve.' },
        { kind: 'exercise', ref: 'exercise-sql-never-paid', why: 'An anti-join: customers with no matching payment.' },
        { kind: 'exercise', ref: 'exercise-sql-not-in-null', why: 'How one NULL breaks NOT IN.' },
        { kind: 'lesson', ref: 'transactions-and-concurrency-control', why: 'Transactions, isolation and lost updates, as an introduction to ACID.' },
      ],
      practice: ['databases/sql-modeling'],
    },
    {
      id: 'programming-and-testing',
      title: 'Programming and testing',
      summary:
        'Language-independent programming: scope, references, functions, encapsulation and contracts; then how to design test cases. Test levels, test doubles and determinism are practice questions only (testing/strategy-design), with no lesson.',
      concepts: ['variables-types-and-scope', 'values-references-and-parameter-passing', 'functions-and-control-flow', 'encapsulation-and-abstraction', 'interfaces-and-contracts', 'test-case-design', 'test-levels', 'test-doubles', 'deterministic-tests', 'regression-tests'],
      steps: [
        { kind: 'lesson', ref: 'programming-values-scope-and-functions', why: 'Types, scope, references and functions.' },
        { kind: 'lesson', ref: 'programming-object-oriented-design', why: 'Encapsulation, polymorphism, contracts and dependencies.' },
        { kind: 'lesson', ref: 'testing-test-case-design', why: 'Structure, assertions, partitions, boundaries and regression tests.' },
        { kind: 'project', ref: 'lru-cache/contract', why: 'Write the contract and invariants of a cache before implementing it.' },
        { kind: 'project', ref: 'lru-cache/concurrency', why: 'After the earlier stages of this project (core-structure and eviction): Make the cache safe for concurrent use and test it.' },
      ],
      practice: ['testing/strategy-design'],
    },
  ],
  advanced: ['java-hashmap', 'shared-mutable-state', 'isolation-levels'],
  projects: [
    { ref: 'lru-cache', why: 'Hash map plus linked list with eviction, concurrency and measured cost: data structures, complexity and testing together.' },
    { ref: 'rest-api', why: 'Applies HTTP, SQL, transactions and tests in one service, as a second project after the cache.' },
  ],
  capstone: { project: 'lru-cache', why: 'It exercises data structures, complexity, invariants, memory, concurrency and testing in one small, fully specified component; the REST API is better after this track because it needs a framework.' },
  goalId: 'cs-foundations',
  boundaries: [
    'This track is not a computer science degree and not a certification. It covers the concepts that backend work uses, not the full theory.',
    'Coverage of computer architecture, discrete mathematics and networking is selective: no assembly, computability, formal proofs beyond induction, or protocol implementation.',
    'Programming and testing are taught language-independently; use a language track for syntax and tooling.',
  ],
  review: {
    status: 'reviewed',
    method: 'reasoning',
    on: '2026-12-11',
    by: 'second-model',
    checks: ['claims', 'references'],
    limitations:
      'Two second models checked every reference, why, summary, objective and boundary against the items; a further model agent applied their findings, checked by the validator (references, assessability, goal scope, project-stage order) without a re-review. No human review.',
    fingerprint: '6276b74cf8a24a9a',
  },
})
