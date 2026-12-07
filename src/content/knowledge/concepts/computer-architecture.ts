/** Concept registry: computer-architecture. See src/domain/content/knowledge.ts. */
import { defineKnowledge } from '@/content/define'

export default defineKnowledge([
  {
    id: 'binary-representation',
    title: "Binary integers, two's complement and overflow",
    aliases: ["two's complement", 'integer overflow', 'signed integers', 'narrowing conversion', 'wraparound'],
    domain: 'computer-architecture',
    summary:
      "Integers are stored as fixed-width bit patterns; signed values use two's complement, so an n-bit type holds -2^(n-1) to 2^(n-1)-1 and the minimum has no positive counterpart. In Java, arithmetic beyond the range wraps silently and narrowing casts discard high bits. Python integers do not overflow.",
    modules: [
      {
        module: 'collections-streams',
        subtopic: 'collection-choice',
      },
      {
        module: 'kafka',
        subtopic: 'producers',
      },
      {
        module: 'financial',
        subtopic: 'numeric-precision',
      },
      {
        module: 'testing',
        subtopic: 'strategy-design',
      },
    ],
    objectives: [
      {
        id: 'br-range',
        level: 1,
        text: "State the range of a signed n-bit integer in two's complement and explain why Integer.MIN_VALUE has no positive counterpart.",
        relevance: 'essential',
      },
      {
        id: 'br-overflow',
        level: 2,
        text: 'Predict the result of overflowing addition, narrowing casts and Math.abs(Integer.MIN_VALUE) in Java, including the sign of the remainder operator.',
        relevance: 'essential',
      },
      {
        id: 'br-safe-code',
        level: 3,
        text: 'Choose safe code for counters, sums, comparators and hash indexes: wider types, Math.addExact, Integer.compare instead of subtraction, floorMod instead of abs then modulo.',
        relevance: 'expected',
      },
    ],
    related: ['hash-function'],
    assessments: [
      {
        kind: 'question',
        id: 'java-lang-011',
        objective: 'br-range',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'kafka-producers-004',
        objective: 'br-overflow',
        dimensions: ['mechanism'],
      },
      {
        kind: 'question',
        id: 'collections-choice-002',
        objective: 'br-safe-code',
        dimensions: ['troubleshooting', 'mechanism'],
      },
    ],
    readings: [
      {
        title: 'Java SE 17 API: Math.abs(int)',
        url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/lang/Math.html#abs(int)',
        kind: 'official',
      },
      {
        title: 'The Java Language Specification, Java SE 17: 4.2 Primitive Types and Values',
        url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-4.html#jls-4.2',
        kind: 'spec',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        "Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: nothing material; two's complement, overflow and remainder signs were checked in the JLS.",
      fingerprint: 'f37702bf3bbf3359',
    },
  },
  {
    id: 'floating-point',
    title: 'Binary floating point (IEEE 754) and its representation error',
    aliases: ['IEEE 754', 'float and double', 'representation error', '0.1 + 0.2', 'NaN'],
    domain: 'computer-architecture',
    summary:
      'IEEE 754 binary floating point stores a sign, an exponent and a binary fraction of fixed width. Most decimal fractions, such as 0.1, have no exact binary form, so results carry representation error and == comparison is unreliable. NaN is unequal to itself under ==.',
    modules: [
      {
        module: 'financial',
        subtopic: 'numeric-precision',
      },
      {
        module: 'java-jvm',
        subtopic: 'object-contracts',
      },
      {
        module: 'python',
        subtopic: 'functions-protocols',
      },
      {
        module: 'spring-hibernate',
        subtopic: 'jpa-persistence',
      },
      {
        module: 'system-design',
        subtopic: 'data-api-modeling',
      },
    ],
    objectives: [
      {
        id: 'fp-error',
        level: 1,
        text: 'Explain why 0.1 + 0.2 != 0.3 in binary floating point: most decimal fractions have no exact binary representation.',
        relevance: 'essential',
      },
      {
        id: 'fp-money-defects',
        level: 2,
        text: 'Predict double results such as rounding of 2.675 or scaling by 100, and find the lines in code where binary floating point is used for money.',
        relevance: 'essential',
      },
      {
        id: 'fp-boundaries',
        level: 3,
        text: 'Decide where binary floating point is acceptable (models, measurements) and where exact decimals or integers are required, and where the conversion happens.',
        relevance: 'advanced',
      },
      {
        id: 'fp-equality',
        level: 4,
        text: 'Distinguish IEEE 754 comparison from the total-order equality of Double.equals and records, including NaN and signed zero, and the effect on hash keys.',
        relevance: 'specialist',
      },
    ],
    prerequisites: ['binary-representation'],
    resources: [
      {
        kind: 'primer',
        id: 'financial/numeric-precision',
      },
      {
        kind: 'flashcard',
        id: 'concept-financial-binary-fractions',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'financial-precision-004',
        objective: 'fp-error',
        dimensions: ['mechanism'],
      },
      {
        kind: 'question',
        id: 'financial-precision-005',
        objective: 'fp-money-defects',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'python-functions-040',
        objective: 'fp-money-defects',
        dimensions: ['troubleshooting'],
      },
      {
        kind: 'question',
        id: 'spring-jpa-040',
        objective: 'fp-money-defects',
        dimensions: ['troubleshooting'],
      },
      {
        kind: 'question',
        id: 'financial-precision-007',
        objective: 'fp-boundaries',
        dimensions: ['recall', 'communication'],
      },
      {
        kind: 'question',
        id: 'java-contracts-010',
        objective: 'fp-equality',
        dimensions: ['mechanism'],
      },
    ],
    readings: [
      {
        title: 'Python tutorial: Floating-Point Arithmetic, Issues and Limitations',
        url: 'https://docs.python.org/3/tutorial/floatingpoint.html',
        kind: 'official',
      },
      {
        title: 'David Goldberg: What Every Computer Scientist Should Know About Floating-Point Arithmetic',
        url: 'https://docs.oracle.com/cd/E19957-01/806-3568/ncg_goldberg.html',
        kind: 'paper',
      },
      {
        title: 'Python library: round() (round(2.675, 2) gives 2.67)',
        url: 'https://docs.python.org/3/library/functions.html#round',
        kind: 'official',
      },
      {
        title: 'Java SE 21 API: Double (Floating-Point Equality, Equivalence, and Comparison)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Double.html',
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
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: NaN != NaN against IEEE 754 or the JLS text.',
      fingerprint: 'f3d9fbee0bf6c611',
    },
  },
  {
    id: 'memory-hierarchy',
    title: 'The memory hierarchy and locality',
    aliases: ['CPU cache', 'cache line', 'spatial locality', 'false sharing', 'latency numbers', 'cache miss'],
    domain: 'computer-architecture',
    summary:
      'Storage is arranged in levels that get bigger and slower: registers, CPU caches, main memory, solid-state storage and then the network. Memory moves through the caches in cache lines, so access patterns that stay close together run much faster than scattered ones.',
    modules: [
      { module: 'concurrency', subtopic: 'memory-model' },
      { module: 'collections-streams', subtopic: 'collection-choice' },
      { module: 'algorithms', subtopic: 'complexity-analysis' },
    ],
    objectives: [
      {
        id: 'memhier-order',
        level: 1,
        text: 'Order registers, CPU caches, main memory, solid-state storage and a network round trip by access latency, in orders of magnitude.',
        relevance: 'expected',
      },
      {
        id: 'memhier-locality',
        level: 3,
        text: 'Explain cache lines and spatial locality, why scanning an array is faster than following a linked list, and why counters updated by different threads on one cache line slow each other down.',
        relevance: 'advanced',
      },
    ],
    related: ['array', 'shared-mutable-state'],
    assessments: [
      {
        kind: 'question',
        id: 'algorithms-complexity-013',
        objective: 'memhier-order',
        dimensions: ['recognition'],
      },
      {
        kind: 'question',
        id: 'algorithms-complexity-014',
        objective: 'memhier-locality',
        dimensions: ['recognition', 'mechanism'],
      },
    ],
    readings: [
      {
        title: 'Linux kernel documentation: Avoiding and Debugging False Sharing',
        url: 'https://docs.kernel.org/kernel-hacking/false-sharing.html',
        kind: 'official',
        locator: 'What is False Sharing and Possible Mitigations',
      },
      {
        title: 'Ulrich Drepper: What Every Programmer Should Know About Memory',
        url: 'https://www.akkadia.org/drepper/cpumemory.pdf',
        kind: 'paper',
        locator: 'Section 3.1, CPU Caches in the Big Picture; Section 3.3.2, Measurements of Cache Effects',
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
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: latency figures for SSD and network round trips; the SSD-versus-network ordering depends on context.',
      fingerprint: '5d6a9da2c95d62e7',
    },
  },
])
