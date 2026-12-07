/**
 * Foundations checklist: discrete-math.
 *
 * The audit records what the content offered before Part 4 (2026-12-07). It was produced by a
 * model reading the content index and the items, and spot-checked by the maintainer; coverage
 * levels are editorial judgements. `concepts` lists the registry entries that now model a topic.
 */
import { defineFoundations } from '@/content/define'

export default defineFoundations('discrete-math', [
  {
    id: 'propositional-logic',
    title: 'Propositional logic',
    audit: { coverage: 'none', found: [], note: 'No item covers connectives, truth tables or equivalences.' },
    concepts: ['boolean-logic'],
  },
  {
    id: 'boolean-algebra',
    title: 'Boolean algebra',
    audit: { coverage: 'none', found: [], note: 'Nothing covers Boolean laws, simplification or normal forms.' },
    concepts: ['boolean-logic'],
  },
  {
    id: 'predicates-and-quantifiers',
    title: 'Predicates and quantifiers',
    audit: { coverage: 'none', found: [], note: 'Nothing covers predicates, quantifiers or their negation.' },
    deferred:
      'Quantifier notation and negating for-all and there-exists are rarely asked of backend engineers. Their practical forms (SQL EXISTS versus NOT IN, any-match tests) are only touched on in the boolean-logic lesson, with no objective of their own. Revisit if quantifier items are wanted.',
  },
  {
    id: 'sets-and-set-operations',
    title: 'Sets and set operations',
    audit: {
      coverage: 'none',
      found: [],
      note: 'No item assesses set algebra (union, intersection, complement, power set); only Java collection Sets appear.',
    },
    concepts: ['set-operations'],
  },
  {
    id: 'relations-and-functions',
    title: 'Relations and functions',
    audit: {
      coverage: 'none',
      found: [],
      note: 'No item covers relations, injective/surjective functions or composition.',
    },
    concepts: ['relations-functions-orders'],
  },
  {
    id: 'equivalence-relations',
    title: 'Equivalence relations',
    audit: {
      coverage: 'advanced-only',
      found: [
        { kind: 'question', id: 'java-contracts-008' },
        { kind: 'question', id: 'algorithms-structures-005' },
        { kind: 'primer', id: 'java-jvm/object-contracts' },
      ],
      note: 'The equals contract (reflexive, symmetric, transitive) is tested only via an advanced subclass-symmetry item and union-find; equivalence classes and partitions are never named or assessed.',
    },
    concepts: ['relations-functions-orders'],
  },
  {
    id: 'partial-orders',
    title: 'Partial orders',
    audit: {
      coverage: 'advanced-only',
      found: [
        { kind: 'question', id: 'algorithms-structures-003' },
        { kind: 'question', id: 'java-contracts-007' },
        { kind: 'primer', id: 'algorithms/core-structures' },
        { kind: 'exercise', id: 'exercise-py-deploy-order' },
      ],
      note: 'Topological ordering of dependencies and Comparable consistency appear, but partial order properties (antisymmetry, Hasse diagrams, total vs partial) are not assessed.',
    },
    concepts: ['relations-functions-orders'],
  },
  {
    id: 'mathematical-induction',
    title: 'Mathematical induction',
    audit: {
      coverage: 'none',
      found: [],
      note: 'No item teaches or assesses induction proofs; loop invariants are the nearest idea.',
    },
    concepts: ['loop-invariants-and-induction'],
  },
  {
    id: 'proof-by-contradiction',
    title: 'Proof by contradiction',
    audit: { coverage: 'none', found: [], note: 'Nothing covers it.' },
    deferred:
      'A formal proof technique with little direct backend use. The pigeonhole argument for hash collisions is taught in the relations lesson without the formal technique, and induction is covered separately. Revisit if a proofs module is added.',
  },
  {
    id: 'invariants',
    title: 'Invariants',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'algorithms-structures-002' },
        { kind: 'question', id: 'financial-ledger-006' },
        { kind: 'question', id: 'financial-ledger-004' },
        { kind: 'question', id: 'algorithms-patterns-002' },
        { kind: 'primer', id: 'algorithms/core-structures' },
        { kind: 'primer', id: 'financial/ledger-integrity' },
        { kind: 'flashcard', id: 'concept-financial-double-entry-invariant' },
        { kind: 'exercise', id: 'exercise-py-first-bad-build' },
        { kind: 'design', id: 'design-double-entry-ledger' },
      ],
      note: 'Loop invariants (binary search, k-way merge) and the ledger balance invariant are assessed; invariants as a general proof or design tool (preservation, termination, state-machine invariants) are not.',
    },
    concepts: ['loop-invariants', 'loop-invariants-and-induction'],
  },
  {
    id: 'basic-combinatorics',
    title: 'Basic combinatorics',
    audit: {
      coverage: 'none',
      found: [],
      note: 'No item covers counting, permutations, combinations or pigeonhole as maths; only exponential growth in complexity items.',
    },
    concepts: ['counting-and-collisions'],
  },
  {
    id: 'probability-fundamentals',
    title: 'Probability fundamentals',
    audit: {
      coverage: 'advanced-only',
      found: [
        { kind: 'question', id: 'algorithms-patterns-003' },
        { kind: 'question', id: 'algorithms-patterns-009' },
        { kind: 'primer', id: 'algorithms/backend-patterns' },
      ],
      note: 'Bloom filter false-positive rates and approximate counting appear only in advanced/expert items; basic probability, expectation and independence are not assessed.',
    },
    concepts: ['probability-basics'],
  },
  {
    id: 'graph-theory',
    title: 'Graph theory',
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
      note: 'BFS shortest paths, DFS/topological sort, cycles and connected components are covered in a backend setting; formal terminology, trees, bipartiteness, degree and flow are missing.',
    },
    concepts: ['graph-fundamentals'],
  },
  {
    id: 'recurrence-relations',
    title: 'Recurrence relations',
    audit: {
      coverage: 'advanced-only',
      found: [
        { kind: 'question', id: 'algorithms-complexity-003' },
        { kind: 'question', id: 'algorithms-complexity-002' },
        { kind: 'primer', id: 'algorithms/complexity-analysis' },
        { kind: 'flashcard', id: 'concept-algorithms-dynamic-programming' },
      ],
      note: 'Recursive cost and DP recurrences appear (exponential recursion, geometric doubling), but solving recurrences, master theorem and divide-and-conquer analysis are not taught.',
    },
    concepts: ['recurrence-relations'],
  },
  {
    id: 'applications-to-software-correctness',
    title: 'Applications to software correctness',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'algorithms-structures-002' },
        { kind: 'question', id: 'testing-strategy-006' },
        { kind: 'question', id: 'testing-strategy-008' },
        { kind: 'question', id: 'financial-ledger-004' },
        { kind: 'primer', id: 'testing/strategy-design' },
        { kind: 'primer', id: 'algorithms/core-structures' },
        { kind: 'flashcard', id: 'concept-financial-double-entry-invariant' },
        { kind: 'exercise', id: 'exercise-py-first-bad-build' },
      ],
      note: 'Loop invariants and property-based testing of invariants are assessed; pre/postconditions, formal reasoning about correctness and proof of termination are missing.',
    },
    concepts: ['loop-invariants-and-induction'],
  },
])
