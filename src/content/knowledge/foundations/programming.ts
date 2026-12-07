/**
 * Foundations checklist: programming.
 *
 * The audit records what the content offered before Part 4 (2026-12-07). It was produced by a
 * model reading the content index and the items, and spot-checked by the maintainer; coverage
 * levels are editorial judgements. `concepts` lists the registry entries that now model a topic.
 */
import { defineFoundations } from '@/content/define'

export default defineFoundations('programming', [
  {
    id: 'variables-and-types',
    title: 'Variables and types',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'java-lang-005' },
        { kind: 'question', id: 'java-lang-006' },
        { kind: 'question', id: 'python-object-006' },
        { kind: 'question', id: 'java-runtime-010' },
        { kind: 'primer', id: 'java-jvm/language-types' },
        { kind: 'primer', id: 'python/object-model' },
      ],
      note: 'Wrapper types, overload resolution and type hints are assessed; static versus dynamic typing and basic type semantics are not.',
    },
    concepts: ['variables-types-and-scope'],
  },
  {
    id: 'scope-and-lifetime',
    title: 'Scope and lifetime',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'python-functions-001' },
        { kind: 'question', id: 'python-runtime-004' },
        { kind: 'question', id: 'java-gc-009' },
        { kind: 'primer', id: 'python/functions-protocols' },
      ],
      note: 'Closure scope and object lifetime via refcounts are assessed; block scope, shadowing and Java variable lifetime are not.',
    },
    concepts: ['variables-types-and-scope'],
  },
  {
    id: 'values-and-references',
    title: 'Values and references',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'python-object-001' },
        { kind: 'question', id: 'python-object-003' },
        { kind: 'question', id: 'python-object-005' },
        { kind: 'question', id: 'python-object-007' },
        { kind: 'question', id: 'java-contracts-002' },
        { kind: 'primer', id: 'python/object-model' },
        { kind: 'flashcard', id: 'concept-python-is-versus-eq' },
      ],
      note: 'Aliasing, shallow copies and mutation through references are covered well in Python, less in Java.',
    },
    concepts: ['values-references-and-parameter-passing'],
  },
  {
    id: 'parameter-passing',
    title: 'Parameter passing',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'python-object-005' },
        { kind: 'question', id: 'python-object-001' },
        { kind: 'primer', id: 'python/object-model' },
        { kind: 'primer', id: 'python/functions-protocols' },
      ],
      note: 'Python pass by assignment is assessed and explained; Java pass-by-value has no item.',
    },
    concepts: ['values-references-and-parameter-passing'],
  },
  {
    id: 'functions-and-methods',
    title: 'Functions and methods',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'java-lang-006' },
        { kind: 'question', id: 'python-functions-001' },
        { kind: 'question', id: 'python-functions-002' },
        { kind: 'question', id: 'python-functions-003' },
        { kind: 'primer', id: 'python/functions-protocols' },
        { kind: 'exercise', id: 'exercise-py-retry-backoff' },
        { kind: 'exercise', id: 'exercise-py-batched' },
      ],
      note: 'Overload resolution, closures and decorators are assessed; basic signatures, defaults and return values are assumed.',
    },
    concepts: ['functions-and-control-flow'],
  },
  {
    id: 'mutability',
    title: 'Mutability',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'python-object-001' },
        { kind: 'question', id: 'python-object-007' },
        { kind: 'question', id: 'java-contracts-002' },
        { kind: 'question', id: 'python-object-004' },
        { kind: 'question', id: 'collections-map-002' },
        { kind: 'primer', id: 'python/object-model' },
        { kind: 'flashcard', id: 'concept-python-default-factory' },
        { kind: 'exercise', id: 'exercise-py-money-value-object' },
      ],
      note: 'Mutable defaults, tuple of lists, defensive copies and mutable map keys are assessed.',
    },
    concepts: ['shared-mutable-state'],
  },
  {
    id: 'control-flow',
    title: 'Control flow',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'java-contracts-004' },
        { kind: 'question', id: 'python-functions-004' },
        { kind: 'question', id: 'java-lang-008' },
        { kind: 'primer', id: 'java-jvm/object-contracts' },
        { kind: 'flashcard', id: 'concept-java-finally-return' },
      ],
      note: 'Only finally-return and pattern switch behaviour are assessed; loops, branching and early exits are assumed.',
    },
    concepts: ['functions-and-control-flow'],
  },
  {
    id: 'error-handling',
    title: 'Error handling',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'java-contracts-003' },
        { kind: 'question', id: 'java-contracts-006' },
        { kind: 'question', id: 'java-contracts-009' },
        { kind: 'question', id: 'python-functions-005' },
        { kind: 'question', id: 'python-functions-006' },
        { kind: 'question', id: 'java-contracts-004' },
        { kind: 'primer', id: 'java-jvm/object-contracts' },
        { kind: 'primer', id: 'python/functions-protocols' },
        { kind: 'flashcard', id: 'concept-java-finally-return' },
        { kind: 'flashcard', id: 'concept-python-exit-suppression' },
        { kind: 'exercise', id: 'exercise-py-transaction-context' },
      ],
      note: 'Try-with-resources, finally, exception chaining and error policy are assessed in Java and Python.',
    },
    concepts: ['java-exceptions', 'python-exceptions-and-context-managers'],
  },
  {
    id: 'encapsulation',
    title: 'Encapsulation',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'arch-tactical-001' },
        { kind: 'question', id: 'patterns-creational-007' },
        { kind: 'question', id: 'java-contracts-002' },
        { kind: 'primer', id: 'architecture-ddd/tactical-ddd' },
      ],
      note: 'Aggregate invariants, facades and defensive copying are assessed; access control as such is not.',
    },
    concepts: ['encapsulation-and-abstraction'],
  },
  {
    id: 'abstraction',
    title: 'Abstraction',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'arch-principles-003' },
        { kind: 'question', id: 'patterns-applied-001' },
        { kind: 'question', id: 'arch-principles-006' },
        { kind: 'primer', id: 'architecture-ddd/design-principles' },
      ],
      note: 'Abstraction appears as over-abstraction and SOLID matching; what abstraction is and how to choose a boundary is not assessed.',
    },
    concepts: ['encapsulation-and-abstraction'],
  },
  {
    id: 'inheritance',
    title: 'Inheritance',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'arch-principles-001' },
        { kind: 'question', id: 'arch-principles-002' },
        { kind: 'question', id: 'java-contracts-008' },
        { kind: 'question', id: 'patterns-behavioral-008' },
        { kind: 'primer', id: 'architecture-ddd/design-principles' },
      ],
      note: 'Fragile base class, Liskov and equals across subclasses are assessed; basic extends semantics and super calls are assumed.',
    },
    concepts: ['inheritance-polymorphism-composition'],
  },
  {
    id: 'polymorphism',
    title: 'Polymorphism',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'arch-principles-002' },
        { kind: 'question', id: 'patterns-behavioral-001' },
        { kind: 'question', id: 'java-runtime-004' },
        { kind: 'question', id: 'java-runtime-009' },
        { kind: 'primer', id: 'design-patterns/behavioral' },
      ],
      note: 'Polymorphism is reached via Strategy, Liskov and dispatch quirks; no item directly tests dynamic dispatch.',
    },
    concepts: ['inheritance-polymorphism-composition'],
  },
  {
    id: 'composition',
    title: 'Composition',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'arch-principles-001' },
        { kind: 'question', id: 'arch-principles-005' },
        { kind: 'question', id: 'patterns-creational-005' },
        { kind: 'primer', id: 'architecture-ddd/design-principles' },
      ],
      note: 'Composition over inheritance is assessed with a decorator example and an inheritance counter-example.',
    },
    concepts: ['inheritance-polymorphism-composition'],
  },
  {
    id: 'interfaces',
    title: 'Interfaces',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'java-lang-010' },
        { kind: 'question', id: 'arch-principles-003' },
        { kind: 'question', id: 'python-object-006' },
        { kind: 'primer', id: 'java-jvm/language-types' },
      ],
      note: 'Default methods, interface segregation and Python protocols are assessed; interface as a contract and Java interface basics are not.',
    },
    concepts: ['interfaces-and-contracts'],
  },
  {
    id: 'contracts',
    title: 'Contracts',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'java-contracts-001' },
        { kind: 'question', id: 'java-contracts-007' },
        { kind: 'question', id: 'java-contracts-008' },
        { kind: 'question', id: 'arch-principles-002' },
        { kind: 'primer', id: 'java-jvm/object-contracts' },
        { kind: 'flashcard', id: 'concept-java-equals-getclass-instanceof' },
      ],
      note: 'equals, hashCode, Comparable and design by contract in Liskov are assessed.',
    },
    concepts: ['interfaces-and-contracts'],
  },
  {
    id: 'equality-and-identity',
    title: 'Equality and identity',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'java-contracts-001' },
        { kind: 'question', id: 'java-contracts-008' },
        { kind: 'question', id: 'java-contracts-005' },
        { kind: 'question', id: 'java-lang-005' },
        { kind: 'question', id: 'python-object-002' },
        { kind: 'primer', id: 'java-jvm/object-contracts' },
        { kind: 'primer', id: 'python/object-model' },
        { kind: 'flashcard', id: 'concept-python-is-versus-eq' },
        { kind: 'flashcard', id: 'concept-java-equals-getclass-instanceof' },
      ],
      note: 'equals versus == and is versus == are assessed directly in both languages.',
    },
    concepts: ['object-equality-hashing'],
  },
  {
    id: 'dependency-management',
    title: 'Dependency management',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'spring-container-004' },
        { kind: 'question', id: 'patterns-creational-002' },
        { kind: 'question', id: 'patterns-creational-009' },
        { kind: 'question', id: 'arch-principles-006' },
        { kind: 'primer', id: 'architecture-ddd/design-principles' },
      ],
      note: 'Dependency injection and inversion are assessed; build-tool dependency management, versions and transitive dependencies are absent.',
    },
    deferred:
      'Not covered: as a checklist item "dependency management" means managing third-party libraries (versions, transitive dependencies, lockfiles), which nothing teaches. Injection and inversion are design topics, kept as a concept but not credited to this topic.',
  },
  {
    id: 'functional-programming-fundamentals',
    title: 'Functional programming fundamentals',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'collections-stream-001' },
        { kind: 'question', id: 'collections-stream-004' },
        { kind: 'question', id: 'collections-stream-003' },
        { kind: 'question', id: 'python-functions-001' },
        { kind: 'question', id: 'collections-aggregation-003' },
        { kind: 'primer', id: 'collections-streams/stream-mechanics' },
        { kind: 'primer', id: 'python/functions-protocols' },
        { kind: 'flashcard', id: 'concept-collections-map-vs-flatmap' },
      ],
      note: 'Streams, laziness and closures are assessed; pure functions, higher-order functions and immutability as a paradigm are not.',
    },
    concepts: ['functional-programming-basics'],
  },
])
