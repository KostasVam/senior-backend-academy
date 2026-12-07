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
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: the allocation part of the PoEAA locator.',
      fingerprint: 'f451ea939043a1e8',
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
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: the JCIP locator.',
      fingerprint: 'fce909bd3493761c',
    },
  },
])
