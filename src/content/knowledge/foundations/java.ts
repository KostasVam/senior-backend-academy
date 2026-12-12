/**
 * Foundations checklist: java.
 *
 * The audit records what the content offered before Part 4 (2026-12-07). It was produced by a
 * model reading the content index and the items, and spot-checked by the maintainer; coverage
 * levels are editorial judgements. `concepts` lists the registry entries that now model a topic.
 */
import { defineFoundations } from '@/content/define'

export default defineFoundations('java', [
  {
    id: 'java-compilation-and-execution',
    title: 'Java compilation and execution',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'java-runtime-003' },
        { kind: 'question', id: 'java-runtime-004' },
        { kind: 'question', id: 'java-runtime-008' },
        { kind: 'question', id: 'java-runtime-009' },
        { kind: 'primer', id: 'java-jvm/jvm-runtime' },
      ],
      note: 'JIT, class initialisation and warm-up are assessed; javac, bytecode and the interpreter-versus-JIT basics have no direct item.',
    },
    concepts: ['java-compilation-and-class-loading', 'performance-investigation'],
  },
  {
    id: 'primitive-and-reference-types',
    title: 'Primitive and reference types',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'java-lang-005' },
        { kind: 'question', id: 'java-lang-006' },
        { kind: 'question', id: 'java-runtime-010' },
        { kind: 'primer', id: 'java-jvm/language-types' },
      ],
      note: 'Wrapper behaviour and memory footprint are assessed; primitive ranges, overflow and default values are not.',
    },
    concepts: ['java-primitives-and-boxing'],
  },
  {
    id: 'boxing-and-unboxing',
    title: 'Boxing and unboxing',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'java-lang-005' },
        { kind: 'question', id: 'java-lang-006' },
        { kind: 'question', id: 'java-runtime-010' },
        { kind: 'primer', id: 'java-jvm/language-types' },
      ],
      note: 'Integer cache, boxed keys, overloads and memory cost are assessed.',
    },
    concepts: ['java-primitives-and-boxing'],
  },
  {
    id: 'strings',
    title: 'Strings',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'collections-stream-003' },
        { kind: 'question', id: 'algorithms-complexity-008' },
        { kind: 'primer', id: 'algorithms/complexity-analysis' },
      ],
      note: 'Only string concatenation cost appears; immutability, the pool, equals and StringBuilder are not assessed.',
    },
    concepts: ['java-strings'],
  },
  {
    id: 'object-contracts',
    title: 'Object contracts',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'java-contracts-001' },
        { kind: 'question', id: 'java-contracts-007' },
        { kind: 'question', id: 'java-contracts-008' },
        { kind: 'question', id: 'java-contracts-010' },
        { kind: 'question', id: 'java-contracts-005' },
        { kind: 'primer', id: 'java-jvm/object-contracts' },
        { kind: 'flashcard', id: 'concept-java-equals-getclass-instanceof' },
      ],
      note: 'equals, hashCode, compareTo and toString contracts are covered thoroughly.',
    },
    concepts: ['object-equality-hashing'],
  },
  {
    id: 'access-modifiers',
    title: 'Access modifiers',
    audit: {
      coverage: 'none',
      found: [],
      note: 'No item or primer explains public, protected, package-private or private.',
    },
    concepts: ['encapsulation-and-abstraction'],
  },
  {
    id: 'overloading-and-overriding',
    title: 'Method overloading and overriding',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'java-lang-006' },
        { kind: 'question', id: 'java-contracts-001' },
        { kind: 'question', id: 'patterns-behavioral-008' },
        { kind: 'question', id: 'java-runtime-004' },
        { kind: 'primer', id: 'java-jvm/language-types' },
      ],
      note: 'Overload resolution and overload-versus-override of equals are assessed; override rules and covariance are not.',
    },
    concepts: ['inheritance-polymorphism-composition'],
  },
  {
    id: 'abstract-classes-and-interfaces',
    title: 'Abstract classes and interfaces',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'java-lang-010' },
        { kind: 'question', id: 'arch-principles-003' },
        { kind: 'question', id: 'patterns-behavioral-008' },
        { kind: 'primer', id: 'java-jvm/language-types' },
        { kind: 'primer', id: 'design-patterns/behavioral' },
      ],
      note: 'Default-method conflicts and template methods are assessed; abstract class versus interface choice is not.',
    },
    concepts: ['interfaces-and-contracts'],
  },
  {
    id: 'exceptions',
    title: 'Exceptions',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'java-contracts-003' },
        { kind: 'question', id: 'java-contracts-004' },
        { kind: 'question', id: 'java-contracts-006' },
        { kind: 'question', id: 'java-contracts-009' },
        { kind: 'primer', id: 'java-jvm/object-contracts' },
        { kind: 'flashcard', id: 'concept-java-finally-return' },
      ],
      note: 'finally, try-with-resources, translation and policy are assessed; checked versus unchecked is only a prerequisite.',
    },
    concepts: ['java-exceptions'],
  },
  {
    id: 'java-collections',
    title: 'Collections',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'collections-choice-001' },
        { kind: 'question', id: 'collections-choice-003' },
        { kind: 'question', id: 'collections-choice-004' },
        { kind: 'question', id: 'collections-choice-005' },
        { kind: 'question', id: 'collections-map-007' },
        { kind: 'question', id: 'collections-map-001' },
        { kind: 'primer', id: 'collections-streams/collection-choice' },
        { kind: 'primer', id: 'collections-streams/map-internals' },
        { kind: 'flashcard', id: 'concept-collections-arrays-aslist' },
      ],
      note: 'Collection choice, iteration, views and map internals are covered thoroughly.',
    },
    concepts: ['java-hashmap', 'concurrent-hash-map'],
  },
  {
    id: 'generics',
    title: 'Generics',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'java-lang-002' },
        { kind: 'question', id: 'java-lang-007' },
        { kind: 'primer', id: 'java-jvm/language-types' },
        { kind: 'flashcard', id: 'concept-java-type-erasure' },
      ],
      note: 'Wildcards, PECS and erasure are assessed; bounded types and generic methods basics are thin.',
    },
    concepts: ['java-generics'],
  },
  {
    id: 'streams',
    title: 'Streams',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'collections-stream-001' },
        { kind: 'question', id: 'collections-stream-003' },
        { kind: 'question', id: 'collections-stream-005' },
        { kind: 'question', id: 'collections-stream-006' },
        { kind: 'question', id: 'collections-stream-004' },
        { kind: 'question', id: 'collections-aggregation-003' },
        { kind: 'primer', id: 'collections-streams/stream-mechanics' },
        { kind: 'flashcard', id: 'concept-collections-map-vs-flatmap' },
      ],
      note: 'Laziness, short-circuiting, reduce, parallel streams and collectors are assessed and explained.',
    },
    concepts: ['java-streams'],
  },
  {
    id: 'lambdas',
    title: 'Lambdas',
    audit: {
      coverage: 'advanced-only',
      found: [
        { kind: 'question', id: 'java-gc-009' },
        { kind: 'primer', id: 'java-jvm/language-types' },
      ],
      note: 'The primer explains lambdas versus inner classes and a GC item covers lambda capture, but no foundational item assesses lambda syntax, functional interfaces or effectively final.',
    },
    concepts: ['functional-programming-basics'],
  },
  {
    id: 'records',
    title: 'Records',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'java-contracts-005' },
        { kind: 'question', id: 'java-contracts-010' },
        { kind: 'question', id: 'java-lang-001' },
        { kind: 'question', id: 'java-lang-009' },
        { kind: 'primer', id: 'java-jvm/language-types' },
      ],
      note: 'Record equality, array and double components, and sealed hierarchies are assessed.',
    },
    concepts: ['java-records-and-immutability'],
  },
  {
    id: 'immutability',
    title: 'Immutability',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'java-contracts-002' },
        { kind: 'question', id: 'java-contracts-005' },
        { kind: 'question', id: 'python-object-004' },
        { kind: 'primer', id: 'java-jvm/object-contracts' },
        { kind: 'exercise', id: 'exercise-py-money-value-object' },
      ],
      note: 'Defensive copies, unmodifiable views and shallowly immutable records are assessed.',
    },
    concepts: ['java-records-and-immutability'],
  },
  {
    id: 'basic-jvm-architecture',
    title: 'Basic JVM architecture',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'java-runtime-006' },
        { kind: 'question', id: 'java-runtime-001' },
        { kind: 'question', id: 'java-runtime-004' },
        { kind: 'question', id: 'java-runtime-002' },
        { kind: 'primer', id: 'java-jvm/jvm-runtime' },
        { kind: 'flashcard', id: 'concept-java-parent-delegation' },
        { kind: 'incident', id: 'incident-k8s-oomkilled' },
      ],
      note: 'Memory areas, class loading and initialisation are assessed and explained; execution engine basics are thin.',
    },
    concepts: ['jvm-memory-areas'],
  },
  {
    id: 'basic-garbage-collection',
    title: 'Basic garbage collection',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'java-gc-005' },
        { kind: 'question', id: 'java-gc-006' },
        { kind: 'question', id: 'java-gc-001' },
        { kind: 'question', id: 'java-gc-009' },
        { kind: 'primer', id: 'java-jvm/gc-diagnostics' },
        { kind: 'flashcard', id: 'concept-java-generational-hypothesis' },
        { kind: 'incident', id: 'incident-jvm-memory-leak' },
      ],
      note: 'Reachability, reference types, generations and G1 phases are assessed; most items lean to diagnostics.',
    },
    concepts: ['garbage-collection'],
  },
  {
    id: 'thread-fundamentals',
    title: 'Thread fundamentals',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'concurrency-jmm-009' },
        { kind: 'question', id: 'concurrency-locks-005' },
        { kind: 'question', id: 'concurrency-jmm-003' },
        { kind: 'question', id: 'concurrency-jmm-002' },
        { kind: 'question', id: 'concurrency-locks-001' },
        { kind: 'primer', id: 'concurrency/memory-model' },
        { kind: 'primer', id: 'concurrency/locks-atomics' },
        { kind: 'flashcard', id: 'concept-concurrency-happens-before' },
      ],
      note: 'Thread lifecycle, start versus run, synchronized and visibility are assessed with explanations.',
    },
    concepts: ['thread', 'shared-mutable-state'],
  },
  {
    id: 'orm-persistence-context',
    title: 'ORM persistence context',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'spring-jpa-005' },
        { kind: 'question', id: 'spring-jpa-006' },
        { kind: 'question', id: 'spring-jpa-010' },
        { kind: 'primer', id: 'spring-hibernate/jpa-persistence' },
        { kind: 'flashcard', id: 'concept-spring-dirty-checking' },
        { kind: 'flashcard', id: 'concept-spring-flush-vs-commit' },
      ],
      note: 'Recorded in Part 7D: entity states, dirty checking and flush order were assessed and explained in a primer, but no concept modelled them and no item covered cascade, orphan removal or merge of a detached graph.',
    },
    concepts: ['persistence-context'],
  },
])
