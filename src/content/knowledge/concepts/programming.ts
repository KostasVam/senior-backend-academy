/** Concept registry: programming. See src/domain/content/knowledge.ts. */
import { defineKnowledge } from '@/content/define'

export default defineKnowledge([
  {
    id: 'decimal-arithmetic',
    title: 'Decimal arithmetic: precision and scale',
    aliases: ['BigDecimal', 'Decimal', 'NUMERIC', 'DECIMAL', 'precision and scale', 'fixed-point decimal'],
    domain: 'programming',
    summary:
      'Decimal types store an integer unscaled value and a decimal scale, so base-10 fractions such as 0.10 are exact. Scale is the number of digits after the point and precision the number of significant digits. Operations define the result scale; division can throw or round, and a limited context precision rounds silently.',
    modules: [
      {
        module: 'financial',
        subtopic: 'numeric-precision',
      },
      {
        module: 'financial',
        subtopic: 'interest-accrual',
      },
    ],
    objectives: [
      {
        id: 'da-define',
        level: 1,
        text: 'Define precision, scale and unscaled value, and explain why a decimal type holds 0.10 exactly where a double cannot.',
        relevance: 'essential',
      },
      {
        id: 'da-operations',
        level: 2,
        text: 'Predict and control the scale and value of add, multiply, divide, setScale and quantize results, and compare values regardless of scale.',
        relevance: 'essential',
      },
      {
        id: 'da-pitfalls',
        level: 3,
        text: 'Diagnose silent precision loss: a limited Decimal context precision, divide using the scale of the receiver, and construction from a double.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['floating-point'],
    alternatives: ['floating-point'],
    resources: [
      {
        kind: 'primer',
        id: 'financial/numeric-precision',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'financial-precision-008',
        objective: 'da-define',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'financial-precision-001',
        objective: 'da-operations',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'financial-precision-006',
        objective: 'da-operations',
        dimensions: ['mechanism'],
      },
      {
        kind: 'question',
        id: 'financial-accrual-005',
        objective: 'da-operations',
        dimensions: ['application'],
      },
      {
        kind: 'question',
        id: 'financial-precision-002',
        objective: 'da-pitfalls',
        dimensions: ['mechanism'],
      },
      {
        kind: 'question',
        id: 'financial-accrual-006',
        objective: 'da-pitfalls',
        dimensions: ['troubleshooting', 'mechanism'],
      },
    ],
    readings: [
      {
        title: 'BigDecimal (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/BigDecimal.html',
        kind: 'official',
      },
      {
        title: 'decimal: context objects, signals and quantize',
        url: 'https://docs.python.org/3/library/decimal.html#context-objects',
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
        "Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: the last part of the BigDecimal page; Python's 28-digit default precision.",
      fingerprint: '6b31f901eeaac730',
    },
  },
  {
    id: 'rounding-modes',
    title: 'Rounding modes and when to round (HALF_EVEN, HALF_UP, allocation of remainders)',
    aliases: ["banker's rounding", 'HALF_EVEN', 'HALF_UP', 'RoundingMode', 'largest remainder', 'penny allocation'],
    domain: 'programming',
    summary:
      "A rounding mode fixes how a value is reduced to fewer digits: HALF_UP sends ties away from zero, HALF_EVEN (banker's rounding) sends ties to the even neighbour and minimises cumulative error over repeated rounding, DOWN truncates. Financial code names the mode, rounds at defined points and allocates remainders so parts sum to the total.",
    modules: [
      {
        module: 'financial',
        subtopic: 'numeric-precision',
      },
      {
        module: 'financial',
        subtopic: 'interest-accrual',
      },
      {
        module: 'testing',
        subtopic: 'strategy-design',
      },
    ],
    objectives: [
      {
        id: 'rm-define',
        level: 1,
        text: 'Name the common rounding modes (HALF_UP, HALF_EVEN, DOWN, FLOOR), say how each treats a tie, and identify which one minimises cumulative error over repeated rounding.',
        relevance: 'essential',
      },
      {
        id: 'rm-apply',
        level: 2,
        text: 'Apply HALF_UP, HALF_EVEN and truncation to given values and in integer arithmetic, rounding an exact result only once.',
        relevance: 'essential',
      },
      {
        id: 'rm-when',
        level: 3,
        text: 'Decide when to round, once at posting rather than at every step, and quantify the cumulative difference and bias.',
        relevance: 'essential',
      },
      {
        id: 'rm-allocate',
        level: 3,
        text: 'Allocate a total across parts by ratio with a remainder rule so that the parts sum exactly to the total, and state the properties to test.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['decimal-arithmetic'],
    resources: [
      {
        kind: 'primer',
        id: 'financial/numeric-precision',
      },
      {
        kind: 'primer',
        id: 'financial/interest-accrual',
      },
      {
        kind: 'flashcard',
        id: 'concept-financial-remainder-allocation',
      },
    ],
    assessments: [
      {
        kind: 'design',
        id: 'design-interest-accrual-engine',
        objective: 'rm-when',
        dimensions: ['application', 'transfer'],
      },
      {
        kind: 'question',
        id: 'financial-precision-004',
        objective: 'rm-define',
        dimensions: ['mechanism'],
      },
      {
        kind: 'exercise',
        id: 'exercise-py-interest-half-even',
        objective: 'rm-apply',
        dimensions: ['application'],
      },
      {
        kind: 'question',
        id: 'financial-accrual-003',
        objective: 'rm-when',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'exercise',
        id: 'exercise-py-allocate',
        objective: 'rm-allocate',
        dimensions: ['application'],
      },
      {
        kind: 'question',
        id: 'testing-strategy-008',
        objective: 'rm-allocate',
        dimensions: ['recall', 'communication'],
      },
    ],
    readings: [
      {
        title: 'RoundingMode (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/RoundingMode.html',
        kind: 'official',
      },
      {
        title: 'Patterns of Enterprise Application Architecture (Martin Fowler)',
        kind: 'book',
        locator: 'Chapter 18, Base Patterns: Money (allocation and rounding)',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: 'd01c642e22cf326a',
      limitations:
        "Reviewed earlier (2026-12-07); that review's scope still applies. Part 7A added design assessment links only; an independent model checked that each linked design's scored criteria assess the objective. No human review.",
    },
  },
  {
    id: 'money-representation',
    title: 'Representing money (minor units, currency, NUMERIC columns)',
    aliases: ['minor units', 'cents', 'ISO 4217', 'currency exponent', 'Money value object', 'NUMERIC column'],
    domain: 'programming',
    summary:
      'Money is stored as an exact amount tied to a currency: integer minor units or a fixed-point decimal such as NUMERIC(p,s), never binary floating point. The number of minor-unit digits depends on the currency (JPY 0, EUR 2, KWD 3 in ISO 4217), so amounts without a currency are ambiguous.',
    modules: [
      {
        module: 'financial',
        subtopic: 'numeric-precision',
      },
      {
        module: 'python',
        subtopic: 'object-model',
      },
      {
        module: 'system-design',
        subtopic: 'data-api-modeling',
      },
      {
        module: 'spring-hibernate',
        subtopic: 'jpa-persistence',
      },
    ],
    objectives: [
      {
        id: 'mr-no-float',
        level: 1,
        text: 'Recognise fields, columns and variables that store money as binary floating point, and name exact alternatives: NUMERIC with a scale, or integer minor units.',
        relevance: 'essential',
      },
      {
        id: 'mr-value-object',
        level: 2,
        text: 'Implement an immutable Money value object with currency, exact amount, value equality and a currency-mismatch check.',
        relevance: 'essential',
      },
      {
        id: 'mr-minor-units',
        level: 3,
        text: 'Compare integer minor units with decimal amounts for a multi-currency system: currency exponents, conversion, serialisation and storage.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['decimal-arithmetic', 'rounding-modes'],
    resources: [
      {
        kind: 'primer',
        id: 'financial/numeric-precision',
      },
      {
        kind: 'flashcard',
        id: 'concept-financial-currency-exponent',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'sysdesign-modeling-006',
        objective: 'mr-no-float',
        dimensions: ['troubleshooting'],
      },
      {
        kind: 'exercise',
        id: 'exercise-py-money-value-object',
        objective: 'mr-value-object',
        dimensions: ['application'],
      },
      {
        kind: 'question',
        id: 'financial-precision-003',
        objective: 'mr-minor-units',
        dimensions: ['recognition'],
      },
      {
        kind: 'question',
        id: 'python-object-004',
        objective: 'mr-minor-units',
        dimensions: ['recall', 'communication'],
      },
    ],
    readings: [
      {
        title: 'ISO 4217 Currency codes (lists the minor unit per currency)',
        url: 'https://www.iso.org/iso-4217-currency-codes.html',
        kind: 'spec',
      },
      {
        title: 'Martin Fowler: Money (Patterns of Enterprise Application Architecture catalog)',
        url: 'https://martinfowler.com/eaaCatalog/money.html',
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
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: JPY and KWD minor units (the ISO 4217 page refused automated access); NUMERIC(p,s).',
      fingerprint: 'eb1340e3a51dbe27',
    },
  },
  {
    id: 'shared-mutable-state',
    title: 'Shared mutable state between threads',
    aliases: ['data race', 'race condition', 'visibility', 'happens-before', 'check-then-act', 'thread safety'],
    domain: 'programming',
    summary:
      'When threads access the same mutable data without synchronisation, data races can lose updates, show stale values or expose half-built objects. The Java Memory Model guarantees visibility only along happens-before edges such as monitor release/acquire, volatile, thread start/join and safe publication.',
    modules: [
      {
        module: 'concurrency',
        subtopic: 'memory-model',
      },
      {
        module: 'concurrency',
        subtopic: 'locks-atomics',
      },
      {
        module: 'spring-hibernate',
        subtopic: 'container-proxies',
      },
    ],
    objectives: [
      {
        id: 'shared-state-race-recognition',
        level: 1,
        text: 'Recognise shared mutable state and check-then-act or read-modify-write races in code, including state in singleton beans.',
        relevance: 'essential',
      },
      {
        id: 'hb-visibility',
        level: 2,
        text: 'Apply happens-before rules (monitors, volatile, thread start and join) and final-field semantics to decide whether one thread must see another thread write.',
        relevance: 'essential',
      },
      {
        id: 'safe-publication-review',
        level: 3,
        text: 'Evaluate publication, initialisation and shared-cache code for races, and choose atomics, locks, volatile or immutability.',
        relevance: 'expected',
      },
      {
        id: 'race-deterministic-test',
        level: 3,
        text: 'Write a test that forces the interleaving behind a race and asserts the invariant, so it fails on every run, and explain what such a test, a stress test and a proof each establish.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['thread'],
    related: ['concurrent-hash-map', 'lost-update', 'server-thread-pool'],
    resources: [
      {
        kind: 'primer',
        id: 'concurrency/memory-model',
      },
      {
        kind: 'primer',
        id: 'concurrency/locks-atomics',
      },
      {
        kind: 'flashcard',
        id: 'concept-concurrency-happens-before',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'concurrency-jmm-007',
        objective: 'shared-state-race-recognition',
        dimensions: ['recognition', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'concurrency-locks-005',
        objective: 'shared-state-race-recognition',
        dimensions: ['recognition', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'spring-container-001',
        objective: 'shared-state-race-recognition',
        dimensions: ['recognition', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'concurrency-jmm-005',
        objective: 'hb-visibility',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'concurrency-jmm-002',
        objective: 'hb-visibility',
        dimensions: ['troubleshooting', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'concurrency-jmm-006',
        objective: 'hb-visibility',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'concurrency-jmm-003',
        objective: 'hb-visibility',
        dimensions: ['mechanism'],
      },
      {
        kind: 'question',
        id: 'concurrency-jmm-008',
        objective: 'hb-visibility',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'concurrency-jmm-001',
        objective: 'safe-publication-review',
        dimensions: ['troubleshooting', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'concurrency-jmm-004',
        objective: 'safe-publication-review',
        dimensions: ['troubleshooting', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'concurrency-locks-040',
        objective: 'safe-publication-review',
        dimensions: ['troubleshooting'],
      },
      {
        kind: 'question',
        id: 'collections-map-006',
        objective: 'safe-publication-review',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'concurrency-locks-009',
        objective: 'safe-publication-review',
        dimensions: ['recognition', 'mechanism', 'troubleshooting'],
      },
      { kind: 'question', id: 'concurrency-jmm-041', objective: 'hb-visibility', dimensions: ['mechanism', 'communication'] },
      { kind: 'exercise', id: 'exercise-py-scripted-interleaving', objective: 'race-deterministic-test', dimensions: ['application'] },
    ],
    readings: [
      {
        title: 'Java Language Specification, section 17.4.5: Happens-before Order',
        url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-17.html#jls-17.4.5',
        kind: 'spec',
      },
      {
        title: 'Java Concurrency in Practice (Goetz et al.)',
        kind: 'book',
        locator: 'Section 3.1.3, Locking and visibility',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations: 'Checked by an independent model against the Java SE 21 API and JLS 17.4, the Python asyncio docs, and Lamport 1978 and Mattern; the Java demos were re-run on JDK 21. Findings applied and re-reviewed. No human expert review.',
      fingerprint: '22e7e31f052ba77f',
    },
  },
  {
    id: 'variables-types-and-scope',
    title: 'Variables, types and scope',
    aliases: ['static typing', 'dynamic typing', 'type system', 'block scope', 'shadowing', 'variable lifetime'],
    domain: 'programming',
    summary:
      'A variable names a place that holds a value of some type; the type fixes which values and operations are allowed. A statically typed language checks this before running, a dynamically typed one as operations execute. Scope is where a name is visible, lifetime is how long the variable or object lives.',
    modules: [
      { module: 'java-jvm', subtopic: 'language-types' },
      { module: 'python', subtopic: 'functions-protocols' },
    ],
    objectives: [
      {
        id: 'vts-types',
        level: 1,
        text: 'Explain what a type determines, and distinguish static typing (checked from declarations before the program runs) from dynamic typing (checked as operations execute), including what each catches and misses.',
        relevance: 'essential',
      },
      {
        id: 'vts-scope',
        level: 2,
        text: 'Predict which declaration a name refers to under block scope and shadowing, and tell the scope of a name from the lifetime of the variable or object behind it, including what a closure keeps alive.',
        relevance: 'essential',
      },
    ],
    related: [
      'python-names-and-mutability',
      'python-functions-and-scope',
      'python-type-hints',
      'java-primitives-and-boxing',
      'stack-and-heap',
    ],
    assessments: [
      { kind: 'question', id: 'java-contracts-012', objective: 'vts-types', dimensions: ['recognition', 'mechanism'] },
      { kind: 'question', id: 'java-contracts-011', objective: 'vts-scope', dimensions: ['mechanism'] },
      { kind: 'question', id: 'python-functions-001', objective: 'vts-scope', dimensions: ['mechanism'] },
      { kind: 'question', id: 'java-gc-009', objective: 'vts-scope', dimensions: ['troubleshooting'] },
    ],
    readings: [
      {
        title: 'Java Language Specification, chapter 4: Types, Values, and Variables',
        url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-4.html',
        kind: 'spec',
      },
      {
        title: 'Java Language Specification, section 6.3: Scope of a Declaration',
        url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-6.html#jls-6.3',
        kind: 'spec',
      },
      {
        title: 'Java Language Specification, section 6.4.1: Shadowing',
        url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-6.html#jls-6.4.1',
        kind: 'spec',
      },
      {
        title: 'The Python Language Reference: Naming and binding',
        url: 'https://docs.python.org/3/reference/executionmodel.html#naming-and-binding',
        kind: 'spec',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked: JLS 4, 6.3, 6.4 and 6.4.1 (scope, shadowing, no redeclared parameter), Python naming and binding, and the examples compiled or run on JDK 17.0.15. Not verified: the statement that the interpreter ignores Python type hints (typing docs not read).',
      fingerprint: '05fa23ea71d82964',
    },
  },
  {
    id: 'values-references-and-parameter-passing',
    title: 'Values, references and parameter passing',
    aliases: [
      'pass by value',
      'pass by reference',
      'aliasing',
      'reference semantics',
      'call by sharing',
      'defensive copy',
    ],
    domain: 'programming',
    summary:
      'A variable holds either a value or a reference to an object. Assignment and argument passing copy what the variable holds, so two references can alias one object: a callee that mutates it is seen by the caller, while a callee that reassigns its own parameter is not.',
    modules: [
      { module: 'java-jvm', subtopic: 'object-contracts' },
      { module: 'python', subtopic: 'object-model' },
    ],
    objectives: [
      {
        id: 'vrp-model',
        level: 1,
        text: 'Explain that assignment and argument passing copy the contents of a variable (a primitive value or a reference), and that Java passes everything by value while Python binds the parameter name to the caller object.',
        relevance: 'essential',
      },
      {
        id: 'vrp-effects',
        level: 2,
        text: 'Predict what a caller sees after a callee mutates a shared object, reassigns its parameter, or relies on a default argument or a shallow copy, and choose a copy or an immutable type to prevent the surprise.',
        relevance: 'essential',
      },
    ],
    prerequisites: ['variables-types-and-scope'],
    related: [
      'python-names-and-mutability',
      'object-equality-hashing',
      'shared-mutable-state',
      'java-records-and-immutability',
      'stack-and-heap',
    ],
    assessments: [
      { kind: 'question', id: 'java-contracts-013', objective: 'vrp-model', dimensions: ['mechanism', 'recognition'] },
      {
        kind: 'question',
        id: 'python-object-005',
        objective: 'vrp-model',
        dimensions: ['mechanism', 'recognition', 'transfer'],
      },
      { kind: 'question', id: 'python-object-001', objective: 'vrp-effects', dimensions: ['mechanism', 'recognition'] },
      {
        kind: 'question',
        id: 'python-object-003',
        objective: 'vrp-effects',
        dimensions: ['troubleshooting', 'mechanism'],
      },
    ],
    readings: [
      {
        title: 'Java Language Specification, section 8.4.1: Formal Parameters',
        url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-8.html#jls-8.4.1',
        kind: 'spec',
      },
      {
        title: 'Java Language Specification, section 4.3.1: Objects',
        url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-4.html#jls-4.3.1',
        kind: 'spec',
      },
      {
        title: 'Python FAQ: How do I write a function with output parameters (call by reference)?',
        url: 'https://docs.python.org/3/faq/programming.html#how-do-i-write-a-function-with-output-parameters-call-by-reference',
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
        'Checked: JLS 8.4.1, 4.3.1 and 15.12.4.5 (argument values initialise parameters), the Python FAQ on call by assignment, and the Java examples run on JDK 17.0.15. Not verified: the shallow-copy remark (general knowledge, taught by python-object-003); defensive-copy advice is judgement.',
      fingerprint: '58bdc15a783101d0',
    },
  },
  {
    id: 'functions-and-control-flow',
    title: 'Functions, methods and control flow',
    aliases: [
      'branching',
      'loops',
      'short-circuit evaluation',
      'switch fall-through',
      'method signature',
      'overload resolution',
      'side effects of a function',
    ],
    domain: 'programming',
    summary:
      'Control flow decides which statements run and in what order: branches, loops, early exits, short-circuit operators and finally blocks. A function packages a computation behind a signature, parameters and a result; what it also does to the world (side effects) is part of its meaning.',
    modules: [
      { module: 'java-jvm', subtopic: 'object-contracts' },
      { module: 'python', subtopic: 'functions-protocols' },
    ],
    objectives: [
      {
        id: 'fcf-control',
        level: 1,
        text: 'Trace the order of execution through branches, loops, short-circuit operators, fall-through switches, labelled exits and finally blocks, and predict which side effects happen.',
        relevance: 'essential',
      },
      {
        id: 'fcf-functions',
        level: 2,
        text: 'Read a function signature as a contract (parameters, result, side effects), explain default arguments and how overloads are selected from the static argument types, and prefer a returned result to a changed argument.',
        relevance: 'essential',
      },
    ],
    prerequisites: ['values-references-and-parameter-passing'],
    related: ['recursion', 'python-functions-and-scope', 'functional-programming-basics', 'java-exceptions'],
    assessments: [
      { kind: 'question', id: 'java-contracts-014', objective: 'fcf-control', dimensions: ['mechanism'] },
      {
        kind: 'question',
        id: 'python-functions-004',
        objective: 'fcf-control',
        dimensions: ['recognition', 'mechanism'],
      },
      { kind: 'question', id: 'java-contracts-004', objective: 'fcf-control', dimensions: ['mechanism'] },
      { kind: 'question', id: 'java-lang-006', objective: 'fcf-functions', dimensions: ['mechanism'] },
      { kind: 'question', id: 'python-object-001', objective: 'fcf-functions', dimensions: ['mechanism'] },
    ],
    readings: [
      {
        title: 'Java Language Specification, section 15.23: Conditional-And Operator &&',
        url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-15.html#jls-15.23',
        kind: 'spec',
      },
      {
        title: 'Java Language Specification, section 14.11: The switch Statement',
        url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-14.html#jls-14.11',
        kind: 'spec',
      },
      {
        title: 'Java Language Specification, section 15.12.2: Compile-Time Step 2: Determine Method Signature',
        url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-15.html#jls-15.12.2',
        kind: 'spec',
      },
      {
        title: 'The Python Tutorial: More on defining functions',
        url: 'https://docs.python.org/3/tutorial/controlflow.html#more-on-defining-functions',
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
        'Checked: JLS 15.23, 15.24, 14.11, 14.15 and 15.12.2 (three overload phases), the Python tutorial (defaults evaluated once) and the examples run on JDK 17.0.15, including -Xlint:fallthrough. Not verified: reading a signature as a contract and returning results rather than mutating arguments are judgement.',
      fingerprint: '02e22a85b68a2ade',
    },
  },
  {
    id: 'encapsulation-and-abstraction',
    title: 'Encapsulation, access control and abstraction',
    aliases: [
      'information hiding',
      'access modifiers',
      'private protected public',
      'class invariants',
      'leaky abstraction',
      'over-abstraction',
    ],
    domain: 'programming',
    summary:
      'Encapsulation means a class alone controls every way its state changes, so its invariants hold; access modifiers are the language tool. Abstraction means callers depend on what a component does, not how; it costs indirection and must earn it.',
    modules: [
      { module: 'java-jvm', subtopic: 'object-contracts' },
      { module: 'architecture-ddd', subtopic: 'design-principles' },
      { module: 'architecture-ddd', subtopic: 'tactical-ddd' },
    ],
    objectives: [
      {
        id: 'ea-access',
        level: 1,
        text: 'Choose between private, package-private, protected and public for a member, and say which code can reach each, including the protected rule across packages.',
        relevance: 'essential',
      },
      {
        id: 'ea-invariants',
        level: 2,
        text: 'Explain encapsulation as the class alone controlling every change to its state, and find the leaks that break an invariant: public fields, returned internals, stored mutable arguments.',
        relevance: 'essential',
      },
      {
        id: 'ea-abstraction',
        level: 3,
        text: 'Explain abstraction as depending on what a component does rather than how it does it, and judge whether a given abstraction earns its indirection compared with using the class directly.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['values-references-and-parameter-passing'],
    related: [
      'modularity-coupling-cohesion',
      'solid-principles',
      'java-records-and-immutability',
      'interfaces-and-contracts',
    ],
    assessments: [
      { kind: 'question', id: 'java-contracts-015', objective: 'ea-access', dimensions: ['recognition', 'mechanism'] },
      {
        kind: 'question',
        id: 'arch-tactical-001',
        objective: 'ea-invariants',
        dimensions: ['troubleshooting', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'java-contracts-002',
        objective: 'ea-invariants',
        dimensions: ['troubleshooting', 'recognition'],
      },
      {
        kind: 'question',
        id: 'arch-principles-006',
        objective: 'ea-abstraction',
        dimensions: ['communication', 'application'],
      },
    ],
    readings: [
      {
        title: 'Java Language Specification, section 6.6: Access Control',
        url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-6.html#jls-6.6',
        kind: 'spec',
      },
      {
        title: 'Java Language Specification, section 6.6.2.1: Access to a protected Member',
        url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-6.html#jls-6.6.2.1',
        kind: 'spec',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked: JLS 6.6.1 and 6.6.2.1 (private is per top-level class; protected outside the package needs the subclass type), compiled with two packages on javac 17. Not verified: invariants and abstraction must earn its cost are design judgement from the reviewed principles items, not from a source.',
      fingerprint: 'a15bb42dbc7e414e',
    },
  },
  {
    id: 'inheritance-polymorphism-composition',
    title: 'Inheritance, polymorphism and composition',
    aliases: [
      'subtyping',
      'dynamic dispatch',
      'method overriding',
      'overloading versus overriding',
      'composition over inheritance',
      'delegation',
      'fragile base class',
    ],
    domain: 'programming',
    summary:
      'Inheritance lets a subclass reuse and override a superclass; polymorphism means a call through a supertype runs the override of the actual object. Inheritance couples the subclass to the superclass implementation, so composition and delegation are often the safer way to add behaviour.',
    modules: [
      { module: 'java-jvm', subtopic: 'object-contracts' },
      { module: 'java-jvm', subtopic: 'jvm-runtime' },
      { module: 'architecture-ddd', subtopic: 'design-principles' },
      { module: 'design-patterns', subtopic: 'behavioral' },
    ],
    objectives: [
      {
        id: 'ipc-dispatch',
        level: 1,
        text: 'Explain that a call through a supertype runs the override of the actual object, while fields, statics and the choice among overloads follow declared types, and that a different parameter type overloads, not overrides.',
        relevance: 'essential',
      },
      {
        id: 'ipc-inheritance',
        level: 2,
        text: 'Decide when inheritance is justified (a true is-a relationship that keeps the superclass contract) and name its risks, such as a subclass breaking when the superclass changes how its methods call each other.',
        relevance: 'essential',
      },
      {
        id: 'ipc-composition',
        level: 2,
        text: 'Replace inheritance with composition and delegation behind an interface, and use polymorphism instead of a type switch so that new behaviour is added without editing existing code.',
        relevance: 'essential',
      },
    ],
    prerequisites: ['encapsulation-and-abstraction'],
    related: ['solid-principles', 'design-patterns-intent', 'interfaces-and-contracts', 'object-equality-hashing'],
    assessments: [
      { kind: 'question', id: 'java-contracts-016', objective: 'ipc-dispatch', dimensions: ['mechanism'] },
      {
        kind: 'question',
        id: 'java-contracts-001',
        objective: 'ipc-dispatch',
        dimensions: ['troubleshooting', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'arch-principles-001',
        objective: 'ipc-inheritance',
        dimensions: ['mechanism', 'recognition'],
      },
      {
        kind: 'question',
        id: 'arch-principles-005',
        objective: 'ipc-composition',
        dimensions: ['application', 'recognition'],
      },
      {
        kind: 'question',
        id: 'patterns-behavioral-001',
        objective: 'ipc-composition',
        dimensions: ['application', 'transfer'],
      },
    ],
    readings: [
      {
        title: 'Java Language Specification, section 8.4.8: Inheritance, Overriding, and Hiding',
        url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-8.html#jls-8.4.8',
        kind: 'spec',
      },
      {
        title: 'Java Language Specification, section 15.12.4: Run-Time Evaluation of Method Invocation',
        url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-15.html#jls-15.12.4',
        kind: 'spec',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked: JLS 8.3, 8.4.8, 15.12.2 and 15.12.4 (field and static hiding; signature fixed at compile time, override chosen at run time); dispatch program run on JDK 17.0.15. Not verified: fragile base class and composition over inheritance rest on the reviewed arch-principles items; Effective Java not opened.',
      fingerprint: '9cba39e10ad56915',
    },
  },
  {
    id: 'interfaces-and-contracts',
    title: 'Interfaces, abstract classes and contracts',
    aliases: [
      'interface versus abstract class',
      'default methods',
      'design by contract',
      'preconditions and postconditions',
      'Liskov substitution',
      'Comparable contract',
    ],
    domain: 'programming',
    summary:
      'An interface is a contract that separates what a type promises from how it is implemented; an abstract class adds shared state and partial implementation. The contract is more than the signature: documented preconditions, postconditions and invariants that every subtype must honour.',
    modules: [
      { module: 'java-jvm', subtopic: 'language-types' },
      { module: 'java-jvm', subtopic: 'object-contracts' },
      { module: 'architecture-ddd', subtopic: 'design-principles' },
    ],
    objectives: [
      {
        id: 'ic-interface',
        level: 1,
        text: 'Explain an interface as a contract separate from its implementations, and choose between an interface and an abstract class from instance state, multiple supertypes and how the type will evolve (default methods).',
        relevance: 'essential',
      },
      {
        id: 'ic-contract',
        level: 2,
        text: 'State a contract as preconditions, postconditions and invariants beyond the signature, and implement Comparable and equals so that they honour their documented contracts.',
        relevance: 'essential',
      },
      {
        id: 'ic-substitution',
        level: 3,
        text: 'Judge whether a subtype honours the contract of its supertype (Liskov substitution), including equals symmetry across a hierarchy, and find the lines that expect more or promise less.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['encapsulation-and-abstraction'],
    related: ['solid-principles', 'object-equality-hashing', 'inheritance-polymorphism-composition'],
    assessments: [
      {
        kind: 'question',
        id: 'java-contracts-017',
        objective: 'ic-interface',
        dimensions: ['recognition', 'mechanism'],
      },
      { kind: 'question', id: 'java-lang-010', objective: 'ic-interface', dimensions: ['recognition', 'mechanism'] },
      {
        kind: 'question',
        id: 'java-contracts-007',
        objective: 'ic-contract',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'java-contracts-008',
        objective: 'ic-substitution',
        dimensions: ['mechanism', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'arch-principles-002',
        objective: 'ic-substitution',
        dimensions: ['troubleshooting', 'mechanism'],
      },
    ],
    readings: [
      {
        title: 'Java Language Specification, chapter 9: Interfaces',
        url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-9.html',
        kind: 'spec',
      },
      {
        title: 'Java Language Specification, section 9.4.3: Interface Method Body',
        url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-9.html#jls-9.4.3',
        kind: 'spec',
      },
      {
        title: 'Comparable (Java SE 17 API)',
        url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/lang/Comparable.html',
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
        'Checked: JLS 9.3, 9.4.3, 8.1.1.1 and 13.5.7, and the Comparable API (signum antisymmetry, transitivity, consistency with equals). Not verified: Liskov substitution rests on reviewed arch-principles-002 and java-contracts-008; the original paper was not read. The lesson states what the contracts require; it does not walk through implementing equals.',
      fingerprint: '4e37901395c1d91c',
    },
  },
  {
    id: 'dependency-injection-and-inversion',
    title: 'Dependency injection and dependency inversion',
    aliases: [
      'DI',
      'constructor injection',
      'inversion of control',
      'service locator',
      'DIP',
      'ports and adapters',
      'dependency direction',
    ],
    domain: 'programming',
    summary:
      'A class that is given its collaborators, usually through its constructor, instead of creating or looking them up, can be tested and reconfigured. Dependency inversion goes further: high-level policy owns the abstraction and infrastructure implements it, so source dependencies point inward.',
    modules: [
      { module: 'architecture-ddd', subtopic: 'design-principles' },
      { module: 'design-patterns', subtopic: 'creational-structural' },
      { module: 'spring-hibernate', subtopic: 'container-proxies' },
    ],
    objectives: [
      {
        id: 'di-injection',
        level: 2,
        text: 'Replace a static or hard-wired dependency with constructor injection of an interface, and explain how that makes the dependency visible and substitutable in a test.',
        relevance: 'essential',
      },
      {
        id: 'di-container',
        level: 2,
        text: 'Predict how a dependency-injection container picks the bean for an injection point when several candidates share a type (qualifier, primary, name).',
        relevance: 'expected',
      },
      {
        id: 'di-inversion',
        level: 3,
        text: 'Apply the dependency inversion principle so that the domain owns the abstraction and infrastructure implements it, and contrast injection with a service locator that hides dependencies.',
        relevance: 'expected',
      },
      {
        id: 'di-startup-failures',
        level: 3,
        text: 'Diagnose Spring Boot start-up failures (a dependency cycle, a missing or conditional bean) from the failure report, and fix the cause instead of using @Lazy or allowing circular references.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['interfaces-and-contracts'],
    related: ['solid-principles', 'modularity-coupling-cohesion', 'test-doubles', 'architecture-basics'],
    assessments: [
      {
        kind: 'question',
        id: 'patterns-creational-002',
        objective: 'di-injection',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'spring-container-004',
        objective: 'di-container',
        dimensions: ['mechanism', 'recognition'],
      },
      { kind: 'question', id: 'arch-styles-001', objective: 'di-inversion', dimensions: ['application', 'mechanism'] },
      {
        kind: 'question',
        id: 'patterns-creational-009',
        objective: 'di-inversion',
        dimensions: ['communication', 'application'],
      },
      { kind: 'question', id: 'spring-container-050', objective: 'di-startup-failures', dimensions: ['troubleshooting', 'mechanism', 'application'] },
      { kind: 'question', id: 'spring-container-051', objective: 'di-startup-failures', dimensions: ['troubleshooting', 'recognition'] },
    ],
    readings: [
      {
        title: 'Martin Fowler: Inversion of Control Containers and the Dependency Injection pattern',
        url: 'https://martinfowler.com/articles/injection.html',
        kind: 'article',
      },
      {
        title: 'Robert C. Martin: The Dependency Inversion Principle (C++ Report, 1996)',
        url: 'https://web.archive.org/web/2020/https://www.cs.utexas.edu/~downing/papers/DIP-1996.pdf',
        kind: 'article',
      },
      {
        title: 'Spring Framework reference: Fine-tuning annotation-based autowiring with qualifiers',
        url: 'https://docs.spring.io/spring-framework/reference/core/beans/annotation-config/autowired-qualifiers.html',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked by an independent model against the JDK 21 jstack, jcmd and Thread.State docs, the Spring Boot reference and Framework docs, Kleppmann (2016) and the Chubby paper; exhibits matched line by line to the recorded JDK 21.0.5 and Spring Boot 4.2.0 output. Findings applied and re-reviewed. No human expert review.',
      fingerprint: '09dfc719170038ae',
    },
  },
  {
    id: 'functional-programming-basics',
    title: 'Functional basics: pure functions, higher-order functions and lambdas',
    aliases: [
      'pure function',
      'side effect',
      'referential transparency',
      'higher-order function',
      'lambda',
      'closure',
      'effectively final',
    ],
    domain: 'programming',
    summary:
      'A pure function depends only on its arguments and does nothing else, so it can be tested, cached, retried and run in parallel. Functions are values: higher-order functions take or return them, and lambdas capture variables from their surroundings. Side effects belong at the edges.',
    modules: [
      { module: 'collections-streams', subtopic: 'stream-mechanics' },
      { module: 'java-jvm', subtopic: 'language-types' },
      { module: 'python', subtopic: 'functions-protocols' },
    ],
    objectives: [
      {
        id: 'fp-pure',
        level: 1,
        text: 'Distinguish pure functions from functions with side effects or hidden inputs (clock, randomness, shared state), and explain why purity makes code easier to test, retry and parallelise.',
        relevance: 'essential',
      },
      {
        id: 'fp-higher-order',
        level: 2,
        text: 'Use functions as values: pass a lambda or method reference to a higher-order function, return a function from a function, and state what a lambda may capture (effectively final locals in Java).',
        relevance: 'essential',
      },
      {
        id: 'fp-effects',
        level: 3,
        text: 'Explain why side effects inside lazily evaluated or parallel pipelines make results depend on evaluation order and number of runs, and move such effects to the edge of the pipeline.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['functions-and-control-flow'],
    related: [
      'java-streams',
      'python-iteration-and-generators',
      'shared-mutable-state',
      'variables-types-and-scope',
      'idempotency',
    ],
    assessments: [
      {
        kind: 'question',
        id: 'collections-stream-008',
        objective: 'fp-pure',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'python-functions-002',
        objective: 'fp-higher-order',
        dimensions: ['application', 'mechanism', 'transfer'],
      },
      { kind: 'question', id: 'collections-stream-005', objective: 'fp-effects', dimensions: ['mechanism'] },
    ],
    readings: [
      {
        title: 'java.util.stream package summary: Side-effects, Non-interference and Statelessness (Java SE 17 API)',
        url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/stream/package-summary.html',
        kind: 'official',
      },
      {
        title: 'Java Language Specification, section 15.27: Lambda Expressions',
        url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-15.html#jls-15.27',
        kind: 'spec',
      },
      {
        title: 'java.util.function package summary (Java SE 17 API)',
        url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/function/package-summary.html',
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
        'Checked: stream package summary (stateless, non-interfering, side effects), java.util.function summary, JLS 15.27.2 (effectively final) and the lambda compile error on JDK 17.0.15. Not verified: functional core and imperative shell is a design idiom without a cited source; the Python closure contrast rests on reviewed python-functions-001.',
      fingerprint: '7be1658dcf41831b',
    },
  },
])
