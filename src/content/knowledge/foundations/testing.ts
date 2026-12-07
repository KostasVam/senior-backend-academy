/**
 * Foundations checklist: testing.
 *
 * The audit records what the content offered before Part 4 (2026-12-07). It was produced by a
 * model reading the content index and the items, and spot-checked by the maintainer; coverage
 * levels are editorial judgements. `concepts` lists the registry entries that now model a topic.
 */
import { defineFoundations } from '@/content/define'

export default defineFoundations('testing', [
  {
    id: 'assertions',
    title: 'Assertions',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'testing-async-005' },
        { kind: 'question', id: 'testing-async-006' },
        { kind: 'question', id: 'testing-strategy-007' },
        { kind: 'question', id: 'testing-strategy-004' },
        { kind: 'primer', id: 'testing/strategy-design' },
      ],
      note: 'Swallowed and vacuous assertions and assertion smells are assessed; what makes a good assertion (state versus behaviour, messages, exact matching) is only partly covered.',
    },
    concepts: ['test-case-design'],
  },
  {
    id: 'test-cases',
    title: 'Test cases',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'testing-strategy-007' },
        { kind: 'question', id: 'testing-strategy-003' },
        { kind: 'question', id: 'testing-strategy-004' },
        { kind: 'primer', id: 'testing/strategy-design' },
      ],
      note: 'Test smells and adequacy are covered; structuring a test case (arrange-act-assert, one reason to fail, naming) has no direct foundational item.',
    },
    concepts: ['test-case-design'],
  },
  {
    id: 'boundary-values',
    title: 'Boundary values',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'testing-async-003' },
        { kind: 'question', id: 'testing-strategy-003' },
        { kind: 'question', id: 'testing-strategy-008' },
        { kind: 'primer', id: 'testing/strategy-design' },
      ],
      note: 'Boundary values appear inside a clock-based expiry test and a mutation-testing question; no item teaches boundary value analysis itself (off-by-one boundaries, min/max/just-outside).',
    },
    concepts: ['test-case-design'],
  },
  {
    id: 'equivalence-partitioning',
    title: 'Equivalence partitioning',
    audit: {
      coverage: 'none',
      found: [],
      note: 'Equivalence classes and choosing representative inputs are not assessed or explained.',
    },
    concepts: ['test-case-design'],
  },
  {
    id: 'unit-tests',
    title: 'Unit tests',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'testing-strategy-002' },
        { kind: 'question', id: 'testing-strategy-004' },
        { kind: 'question', id: 'testing-strategy-005' },
        { kind: 'question', id: 'testing-strategy-007' },
        { kind: 'question', id: 'testing-async-004' },
        { kind: 'primer', id: 'testing/strategy-design' },
        { kind: 'flashcard', id: 'concept-testing-lowest-level' },
      ],
      note: 'Unit isolation, doubles, coverage and test smells are covered with a primer and flashcard; a plain what-is-a-unit-test question is missing.',
    },
    concepts: ['test-levels'],
  },
  {
    id: 'integration-tests',
    title: 'Integration tests',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'testing-integration-004' },
        { kind: 'question', id: 'testing-integration-001' },
        { kind: 'question', id: 'testing-integration-005' },
        { kind: 'question', id: 'testing-integration-002' },
        { kind: 'question', id: 'testing-integration-006' },
        { kind: 'primer', id: 'testing/integration-contracts' },
        { kind: 'flashcard', id: 'concept-testing-data-jpa-slice' },
        { kind: 'flashcard', id: 'concept-testing-context-cache' },
      ],
      note: 'Real database/HTTP boundaries, Testcontainers and contract tests are well covered, though many items are Spring-specific.',
    },
    concepts: ['test-levels'],
  },
  {
    id: 'end-to-end-tests',
    title: 'End-to-end tests',
    audit: {
      coverage: 'advanced-only',
      found: [
        { kind: 'question', id: 'testing-strategy-001' },
        { kind: 'primer', id: 'testing/strategy-design' },
        { kind: 'flashcard', id: 'concept-testing-lowest-level' },
      ],
      note: 'E2E tests appear only as the top of the pyramid in an advanced suite-reshaping case and in the primer; no item checks their cost, flakiness or when to use them.',
    },
    concepts: ['test-levels'],
  },
  {
    id: 'test-doubles',
    title: 'Test doubles',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'testing-strategy-002' },
        { kind: 'question', id: 'testing-integration-004' },
        { kind: 'question', id: 'testing-strategy-005' },
        { kind: 'question', id: 'testing-strategy-007' },
        { kind: 'primer', id: 'testing/strategy-design' },
      ],
      note: 'Dummy, stub, fake, mock distinctions, patching and over-mocking are covered; spies are only implicit.',
    },
    concepts: ['test-doubles'],
  },
  {
    id: 'mocks-and-stubs',
    title: 'Mocks and stubs',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'testing-strategy-002' },
        { kind: 'question', id: 'testing-strategy-007' },
        { kind: 'question', id: 'testing-integration-004' },
        { kind: 'question', id: 'testing-strategy-005' },
        { kind: 'primer', id: 'testing/strategy-design' },
      ],
      note: 'State versus interaction verification, stub versus mock and mocked client versus stub server are assessed; Mockito basics themselves are assumed.',
    },
    concepts: ['test-doubles'],
  },
  {
    id: 'deterministic-testing',
    title: 'Deterministic testing',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'testing-async-004' },
        { kind: 'question', id: 'testing-async-003' },
        { kind: 'question', id: 'testing-async-005' },
        { kind: 'question', id: 'testing-async-006' },
        { kind: 'question', id: 'testing-async-001' },
        { kind: 'primer', id: 'testing/async-reliability' },
        { kind: 'flashcard', id: 'concept-testing-flaky-causes' },
      ],
      note: 'Test isolation, controlled clocks, flaky causes and async waiting are covered; seeding randomness and controlling ordering are only briefly mentioned.',
    },
    concepts: ['deterministic-tests'],
  },
  {
    id: 'regression-tests',
    title: 'Regression tests',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'patterns-applied-005' },
        { kind: 'question', id: 'testing-strategy-006' },
        { kind: 'question', id: 'testing-async-008' },
        { kind: 'question', id: 'testing-integration-003' },
        { kind: 'question', id: 'arch-styles-009' },
        { kind: 'primer', id: 'testing/async-reliability' },
      ],
      note: 'Characterization tests, perf-regression gates and contract tests touch regression protection; writing a regression test for a fixed bug has no direct item.',
    },
    concepts: ['regression-tests'],
  },
  {
    id: 'property-based-testing-fundamentals',
    title: 'Property-based testing fundamentals',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'testing-strategy-006' },
        { kind: 'question', id: 'testing-strategy-008' },
        { kind: 'primer', id: 'testing/strategy-design' },
        { kind: 'flashcard', id: 'concept-testing-property-based' },
      ],
      note: 'A flashcard explains properties versus examples and one matching question includes it; generators, shrinking and choosing properties are only in an advanced money-split item.',
    },
    concepts: ['property-based-testing'],
  },
  {
    id: 'test-design',
    title: 'Test design',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'testing-strategy-001' },
        { kind: 'question', id: 'testing-strategy-002' },
        { kind: 'question', id: 'testing-strategy-003' },
        { kind: 'question', id: 'testing-strategy-006' },
        { kind: 'question', id: 'testing-strategy-007' },
        { kind: 'primer', id: 'testing/strategy-design' },
        { kind: 'flashcard', id: 'concept-testing-lowest-level' },
      ],
      note: 'Test pyramid, technique choice, mutation testing and test smells are covered; systematic derivation of cases (partitions, decision tables) is missing.',
    },
    concepts: ['test-case-design'],
  },
  {
    id: 'coverage-and-its-limitations',
    title: 'Coverage and its limitations',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'testing-strategy-004' },
        { kind: 'question', id: 'testing-strategy-003' },
        { kind: 'primer', id: 'testing/strategy-design' },
      ],
      note: 'Line versus branch coverage and mutation testing showing weak assertions in covered code are directly assessed.',
    },
    concepts: ['test-coverage'],
  },
])
