/** Concept registry: testing. See src/domain/content/knowledge.ts. */
import { defineKnowledge } from '@/content/define'

export default defineKnowledge([
  {
    id: 'test-case-design',
    title: 'Designing test cases: structure, assertions, partitions and boundaries',
    aliases: [
      'arrange act assert',
      'given when then',
      'equivalence partitioning',
      'boundary value analysis',
      'test assertions',
      'test naming',
    ],
    domain: 'testing',
    summary:
      'A test case is one scenario with its own data, one action and assertions on the observable outcome, named for the behaviour. Cases are derived systematically: equivalence partitioning picks one input per class the program treats alike, and boundary value analysis adds the values on both sides of each edge.',
    modules: [{ module: 'testing', subtopic: 'strategy-design' }],
    objectives: [
      {
        id: 'tcd-structure',
        level: 1,
        text: 'Structure a test as arrange, act, assert with a behaviour-based name, its own data and one reason to fail.',
        relevance: 'essential',
      },
      {
        id: 'tcd-assertions',
        level: 2,
        text: 'Write assertions that can fail: check outcomes rather than only calls, and spot assertions that are vacuous, swallowed in a callback or never reached.',
        relevance: 'essential',
      },
      {
        id: 'tcd-partitions-boundaries',
        level: 2,
        text: 'Derive cases from a rule with equivalence partitions, including invalid inputs, and add boundary values at the smallest step on both sides of each edge.',
        relevance: 'essential',
      },
    ],
    related: ['test-levels', 'test-coverage', 'regression-tests'],
    resources: [{ kind: 'primer', id: 'testing/strategy-design' }],
    assessments: [
      {
        kind: 'question',
        id: 'testing-strategy-009',
        objective: 'tcd-structure',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'testing-strategy-007',
        objective: 'tcd-assertions',
        dimensions: ['recognition', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'testing-async-005',
        objective: 'tcd-assertions',
        dimensions: ['mechanism'],
      },
      { kind: 'question', id: 'testing-async-006', objective: 'tcd-assertions', dimensions: ['troubleshooting'] },
      {
        kind: 'question',
        id: 'testing-strategy-010',
        objective: 'tcd-partitions-boundaries',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'testing-strategy-011',
        objective: 'tcd-partitions-boundaries',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'testing-async-003',
        objective: 'tcd-partitions-boundaries',
        dimensions: ['application', 'transfer'],
      },
      {
        kind: 'question',
        id: 'testing-strategy-003',
        objective: 'tcd-partitions-boundaries',
        dimensions: ['application', 'troubleshooting'],
      },
    ],
    readings: [
      {
        title: 'Martin Fowler: GivenWhenThen',
        url: 'https://martinfowler.com/bliki/GivenWhenThen.html',
        kind: 'article',
      },
      {
        title: 'ISTQB Certified Tester Foundation Level syllabus v4.0.1, sections 4.2.1 and 4.2.2',
        url: 'https://istqb.org/wp-content/uploads/2024/11/ISTQB_CTFL_Syllabus_v4.0.1.pdf',
        kind: 'official',
      },
      {
        title: 'PIT documentation: Mutators (Conditionals Boundary)',
        url: 'https://pitest.org/quickstart/mutators/',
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
        'Equivalence partitioning and boundary analysis checked against ISTQB CTFL v4.0.1 4.2.1-4.2.2; given-when-then on the Fowler page; CountDownLatch.await javadoc; fare example run on Python 3.11. Not covered: decision tables, pairwise, state-transition testing. Naming and one-reason-to-fail are practice, not a standard.',
      fingerprint: '53aec1e90b0a1a3c',
    },
  },
  {
    id: 'test-levels',
    title: 'Test levels: unit, integration and end-to-end',
    aliases: ['test pyramid', 'unit tests', 'integration tests', 'end-to-end tests', 'testing trophy'],
    domain: 'testing',
    summary:
      'A unit test runs one unit in isolation in milliseconds; an integration test runs real collaborators such as a database; an end-to-end test drives the deployed system. Realism rises up the levels, and so do runtime, flakiness and the difficulty of finding the cause, so each risk is tested at the lowest level that can fail for it.',
    modules: [
      { module: 'testing', subtopic: 'strategy-design' },
      { module: 'testing', subtopic: 'integration-contracts' },
    ],
    objectives: [
      {
        id: 'tl-levels',
        level: 1,
        text: 'Define unit, integration and end-to-end tests and compare them by speed, realism, flakiness and failure localisation.',
        relevance: 'essential',
      },
      {
        id: 'tl-choose',
        level: 3,
        text: 'Choose the lowest test level that can fail for a given risk, and reshape a suite whose mocks hide boundary failures and whose end-to-end tests are slow and flaky.',
        relevance: 'expected',
      },
    ],
    related: ['test-doubles', 'test-case-design', 'deterministic-tests'],
    resources: [
      { kind: 'primer', id: 'testing/strategy-design' },
      { kind: 'primer', id: 'testing/integration-contracts' },
      { kind: 'flashcard', id: 'concept-testing-lowest-level' },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'testing-strategy-012',
        objective: 'tl-levels',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'testing-integration-004',
        objective: 'tl-levels',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'testing-integration-001',
        objective: 'tl-choose',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'testing-strategy-001',
        objective: 'tl-choose',
        dimensions: ['application', 'communication', 'transfer'],
      },
    ],
    readings: [
      {
        title: 'Martin Fowler (Ham Vocke): The Practical Test Pyramid',
        url: 'https://martinfowler.com/articles/practical-test-pyramid.html',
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
        'Checked against the Fowler Practical Test Pyramid (few end-to-end tests, lowest level, flakiness and cost). Definitions of the three levels are common usage; no standard was checked. Spring-specific items mapped to tl-choose were read, not re-run.',
      fingerprint: 'e5604be71f51612d',
    },
  },
  {
    id: 'test-doubles',
    title: 'Test doubles: dummies, stubs, fakes, mocks and spies',
    aliases: [
      'mocks and stubs',
      'mock vs stub',
      'fake',
      'spy',
      'Mockito',
      'over-mocking',
      'state vs interaction verification',
    ],
    domain: 'testing',
    summary:
      'A test double replaces a collaborator in a test. Dummies fill parameters, stubs return canned answers, fakes are working shortcuts, spies record calls and mocks verify them. Stubs and real objects are checked by their results, mocks by interactions, and heavy interaction checking couples tests to the implementation.',
    modules: [
      { module: 'testing', subtopic: 'strategy-design' },
      { module: 'testing', subtopic: 'integration-contracts' },
    ],
    objectives: [
      {
        id: 'td-roles',
        level: 1,
        text: 'Name dummy, stub, fake, spy and mock by the role each plays in a test.',
        relevance: 'essential',
      },
      {
        id: 'td-verification',
        level: 2,
        text: 'Choose between state and interaction verification, and explain what a mocked client cannot show that a stub server or real dependency can.',
        relevance: 'essential',
      },
    ],
    related: ['test-levels', 'deterministic-tests'],
    resources: [
      { kind: 'primer', id: 'testing/strategy-design' },
      { kind: 'primer', id: 'testing/integration-contracts' },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'testing-strategy-002',
        objective: 'td-roles',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'testing-integration-004',
        objective: 'td-verification',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'testing-strategy-007',
        objective: 'td-verification',
        dimensions: ['recognition', 'troubleshooting'],
      },
    ],
    readings: [
      {
        title: "Martin Fowler: Mocks Aren't Stubs",
        url: 'https://martinfowler.com/articles/mocksArentStubs.html',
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
        'Role definitions (dummy, stub, fake, spy, mock) and state versus behaviour verification checked on the Fowler article citing Meszaros. Mocked client versus stub server rests on the reviewed integration primer. Substitution by injection or patching is not an objective: no primer teaches it.',
      fingerprint: 'ee2ceda712579b73',
    },
  },
  {
    id: 'deterministic-tests',
    title: 'Deterministic and independent tests, and flaky tests',
    aliases: ['flaky tests', 'test isolation', 'controlled clock', 'test order dependence', 'non-deterministic tests'],
    domain: 'testing',
    summary:
      'A deterministic test gives the same result on the same code whatever the order, machine or time. Flakiness comes from shared state, order dependence, uncontrolled time, randomness, real networks and unsynchronised asynchronous work; the cure is to control those inputs and wait on conditions.',
    modules: [{ module: 'testing', subtopic: 'async-reliability' }],
    objectives: [
      {
        id: 'det-independence',
        level: 1,
        text: 'Explain why tests must not share mutable state or depend on order, and recognise leaked state as the cause of an order-dependent failure.',
        relevance: 'essential',
      },
      {
        id: 'det-control',
        level: 2,
        text: 'Make time-dependent code testable by injecting a clock instead of reading the wall clock, and place a test exactly on a time boundary.',
        relevance: 'essential',
      },
      {
        id: 'det-flaky-diagnosis',
        level: 3,
        text: 'Diagnose an intermittent integration-test failure from timing evidence in the logs and the ordering of events, rather than lengthening a timeout.',
        relevance: 'advanced',
      },
    ],
    related: ['test-doubles', 'test-levels'],
    resources: [
      { kind: 'primer', id: 'testing/async-reliability' },
      { kind: 'flashcard', id: 'concept-testing-flaky-causes' },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'testing-async-004',
        objective: 'det-independence',
        dimensions: ['recognition', 'troubleshooting'],
      },
      { kind: 'question', id: 'testing-async-003', objective: 'det-control', dimensions: ['application'] },
      {
        kind: 'question',
        id: 'testing-async-001',
        objective: 'det-flaky-diagnosis',
        dimensions: ['recognition', 'troubleshooting'],
      },
    ],
    readings: [
      {
        title: 'Java SE 17 API: java.time.Clock',
        url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/time/Clock.html',
        kind: 'official',
      },
      {
        title: 'JUnit 5 User Guide: test method execution order',
        url: 'https://docs.junit.org/5.11.4/user-guide/index.html',
        kind: 'official',
        locator: 'Test Classes and Methods, Method Order',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Clock injection and Clock.fixed checked against the java.time.Clock docs; order independence against the JUnit 5 guide (unit tests should not rely on order). Flaky-cause list and the Kafka diagnosis rest on the reviewed async primer and item; not re-run. Patching a name in Python is not taught here.',
      fingerprint: 'dba176774f64271f',
    },
  },
  {
    id: 'test-coverage',
    title: 'Code coverage and what it does not prove',
    aliases: ['line coverage', 'branch coverage', 'mutation testing', 'coverage targets', 'JaCoCo'],
    domain: 'testing',
    summary:
      'Coverage records which lines or branches ran during tests. Full line coverage can leave an if branch unexecuted, and any coverage figure says nothing about whether results were checked; mutation testing probes that by changing the code and seeing whether a test fails.',
    modules: [{ module: 'testing', subtopic: 'strategy-design' }],
    objectives: [
      {
        id: 'tcov-line-branch',
        level: 1,
        text: 'Distinguish line from branch coverage, and show why a single test can give full line coverage of an if without executing its false outcome.',
        relevance: 'essential',
      },
      {
        id: 'tcov-limits',
        level: 2,
        text: 'Explain why coverage does not measure verification, read a surviving mutant as a missing assertion or boundary test, and use coverage to find gaps rather than as a target.',
        relevance: 'essential',
      },
    ],
    related: ['test-case-design', 'property-based-testing'],
    resources: [{ kind: 'primer', id: 'testing/strategy-design' }],
    assessments: [
      {
        kind: 'question',
        id: 'testing-strategy-004',
        objective: 'tcov-line-branch',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'testing-strategy-003',
        objective: 'tcov-limits',
        dimensions: ['recognition', 'mechanism', 'application'],
      },
    ],
    readings: [
      {
        title: 'JaCoCo documentation: Coverage Counters',
        url: 'https://www.jacoco.org/jacoco/trunk/doc/counters.html',
        kind: 'official',
      },
      {
        title: 'Martin Fowler: TestCoverage',
        url: 'https://martinfowler.com/bliki/TestCoverage.html',
        kind: 'article',
      },
      { title: 'PIT mutation testing: Overview', url: 'https://pitest.org/', kind: 'official' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Line versus branch checked against JaCoCo counters, coverage.py branch docs and Fowler TestCoverage; coverage.py 7.18 run (86 percent, 3->5 missing); PIT overview and boundary mutator pages read. The surviving-mutant example was reasoned by hand, not run in PIT. MC/DC and path coverage not covered.',
      fingerprint: '4c6c34886efc7f50',
    },
  },
  {
    id: 'property-based-testing',
    title: 'Property-based testing',
    aliases: ['property testing', 'generators and shrinking', 'jqwik', 'Hypothesis', 'invariants'],
    domain: 'testing',
    summary:
      'A property-based test states an invariant that must hold for all valid inputs and checks it on many generated inputs, shrinking a failure to a minimal counterexample. It complements example tests by finding edge cases nobody listed.',
    modules: [{ module: 'testing', subtopic: 'strategy-design' }],
    objectives: [
      {
        id: 'pbt-idea',
        level: 2,
        text: 'Explain how a property test differs from an example test, name generators and shrinking, and recognise code such as a codec for which it fits.',
        relevance: 'expected',
      },
      {
        id: 'pbt-properties',
        level: 3,
        text: 'State useful properties for a function (round trip, invariants, comparison with a simple model), choose generators, and combine them with example-based tests.',
        relevance: 'advanced',
      },
    ],
    related: ['test-coverage', 'test-case-design'],
    resources: [
      { kind: 'primer', id: 'testing/strategy-design' },
      { kind: 'flashcard', id: 'concept-testing-property-based' },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'testing-strategy-006',
        objective: 'pbt-idea',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'testing-strategy-008',
        objective: 'pbt-properties',
        dimensions: ['application', 'communication', 'transfer'],
      },
    ],
    readings: [
      {
        title: 'jqwik User Guide',
        url: 'https://jqwik.net/docs/current/user-guide.html',
        kind: 'official',
        locator: 'Shrinking; random seed; rerunning falsified properties',
      },
      {
        title: 'Hypothesis documentation (property-based testing for Python)',
        url: 'https://hypothesis.readthedocs.io/en/latest/',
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
        'Shrinking, generators and seeds checked in the jqwik guide (first part read); Hypothesis 6.170 run (shrinks to amount=1, weights=[1, 1], example database created). Hypothesis docs pages fetched did not describe shrinking. Properties for the Java money item rest on the existing reviewed item.',
      fingerprint: 'eae50ebe96cdb67f',
    },
  },
  {
    id: 'regression-tests',
    title: 'Regression tests: fixed bugs, characterization and contracts',
    aliases: ['regression testing', 'characterization tests', 'golden master', 'test-first bug fix'],
    domain: 'testing',
    summary:
      'A regression test pins behaviour that once broke or must not change, so the suite fails if it changes. For a bug, write the failing test first; for legacy code, characterization tests pin what it does today; across teams, contract tests protect the interface.',
    modules: [
      { module: 'testing', subtopic: 'strategy-design' },
      { module: 'testing', subtopic: 'async-reliability' },
    ],
    objectives: [
      {
        id: 'reg-reproduce-first',
        level: 2,
        text: 'Fix a bug test-first: write the smallest failing test, see it fail for the expected reason, fix, and keep the test.',
        relevance: 'essential',
      },
      {
        id: 'reg-safety-net',
        level: 3,
        text: 'Choose the regression protection for a change: characterization tests around untested code before restructuring, or consumer-driven contract tests across a team boundary.',
        relevance: 'expected',
      },
    ],
    related: ['test-case-design', 'refactoring-and-technical-debt'],
    resources: [
      { kind: 'primer', id: 'testing/async-reliability' },
      { kind: 'primer', id: 'testing/integration-contracts' },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'testing-strategy-013',
        objective: 'reg-reproduce-first',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'patterns-applied-005',
        objective: 'reg-safety-net',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'testing-integration-003',
        objective: 'reg-safety-net',
        dimensions: ['recognition', 'application'],
      },
    ],
    readings: [
      {
        title: 'Martin Fowler: Self Testing Code',
        url: 'https://martinfowler.com/bliki/SelfTestingCode.html',
        kind: 'article',
      },
      {
        title: 'Working Effectively with Legacy Code (Michael Feathers)',
        kind: 'book',
        locator: "Chapter 13, I Need to Make a Change, but I Don't Know What Tests to Write",
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Test-first bug fix and the lowest-level rule checked on Fowler Self Testing Code and the Practical Test Pyramid. Characterization and contract tests rest on the reviewed testing primers; the Feathers chapter was not opened. Choosing between them (reg-safety-net) is judgement.',
      fingerprint: '82609d7426fb5d16',
    },
  },
])
