import { definePrimers } from '@/content/define'

export default definePrimers('testing', [
  {
    subtopic: 'strategy-design',
    summary:
      'A test suite is an investment portfolio: each test buys confidence at a cost in runtime, maintenance and brittleness. The **test pyramid** is the heuristic that follows: many fast, isolated unit tests, fewer integration tests that cross a real boundary, and very few end-to-end tests through the whole system.\n\nAt senior level the questions are about what to test, at which level, and with which test double, and about whether tests describe behaviour or merely mirror the implementation.',
    keyPoints: [
      'A **unit test** exercises one unit in isolation and runs in milliseconds; an **integration test** exercises real collaborators such as a database or message broker; an **end-to-end test** drives the deployed system. Cost and flakiness rise and failure localisation falls as you go up.',
      'Test doubles, by role: a **stub** returns canned answers, a **mock** verifies interactions, a **fake** is a working lightweight implementation (an in-memory repository), a **spy** is a stub that also records how it was called, a **dummy** only fills a parameter. Stub for inputs, verify for outputs that are the behaviour (a message sent), and prefer fakes for stateful collaborators.',
      'Over-mocking couples tests to implementation: renaming a private collaborator breaks tests while behaviour is unchanged. Assert on observable outcomes (return values, state, messages emitted) before asserting on calls.',
      '**TDD** is red, green, refactor: write a failing test, make it pass in the simplest way, then clean up. Its main value is design feedback and a safety net for refactoring. **BDD** builds a shared language from concrete examples; in Gherkin they are written as given, when, then steps that people and tools can both read.',
      '**Property-based testing** states an invariant (decoding an encoded value returns the original) and checks it on many generated inputs, shrinking a failure to a minimal case. It finds edge cases a hand-picked list misses.',
      '**Mutation testing** changes the code (flips a condition, removes a call) and checks that some test fails. Surviving mutants show tests that run the code without asserting anything. Coverage tells you what executed, not what was verified.',
      'A good test is deterministic, independent of order, fast, and fails for one reason with a message that points at the cause. Control time, randomness and external state through injection.',
      'Code review complements testing: it can catch missing cases, unclear intent and risky changes that no test covers. Keep reviews small and prompt, and focus on correctness and design before style.',
    ],
    pitfalls: [
      'Chasing a coverage percentage. Tests that call code without meaningful assertions raise the number and verify nothing.',
      'Mocking the class under test\'s own collaborators so heavily that the test only restates the implementation, then fails on every refactor.',
      'Inverting the pyramid into an ice cream cone: most confidence from slow UI tests that are flaky and slow to diagnose.',
      'Sharing mutable state, such as a static fixture or a shared database row, between tests so results depend on order.',
      'Testing private methods directly instead of the behaviour reached through the public API, which freezes the internals.',
    ],
    interviewAngle:
      'Interviewers give a class or a service and ask what you would test, at which level and with which doubles, or ask why a suite is slow and fragile. A strong answer chooses levels by risk, separates stubs from mocks with a reason, asserts on behaviour, and can say what coverage does and does not prove. Staff-level answers describe a suite strategy for a team: where the pyramid bends (for example a thin service with a heavy database layer), and how to make tests a design tool.',
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'versions'],
      limitations:
        'Read against Fowler (test pyramid, Mocks Aren\'t Stubs, coverage, TDD), PIT, jqwik, Hypothesis and Cucumber. Advice on stubs versus mocks, fakes and review practice is judgement; mutation-testing wording follows PIT, not an independent run.',
      fingerprint: '0d8f7aa523ce5348',
    },
  },
  {
    subtopic: 'integration-contracts',
    summary:
      'Integration tests check that your code works with the things it actually depends on: the database, the broker, the HTTP client, the serialization format. They catch the class of bugs that mocks hide, such as SQL that does not run, a mapping that is wrong or a transaction that does not behave as assumed.\n\n**Contract testing** addresses a different problem: services owned by different teams drift apart. It verifies the agreement between a consumer and a provider without standing up the whole system.',
    keyPoints: [
      '**Testcontainers** starts real dependencies (PostgreSQL, Kafka, Redis) in disposable containers from the test. This gives compatibility with the production engine that an in-memory substitute such as H2 cannot guarantee: SQL dialect, locking and JSON support can differ. Reuse a container across a test class or suite for speed, and isolate data per test.',
      '**JUnit 5** structure: `@Test`, lifecycle hooks (`@BeforeEach`, `@AfterAll`), `@ParameterizedTest` for table-driven cases, `@Nested` for grouping, and extensions (`@ExtendWith`) as the composition mechanism. Mockito is the usual mocking library in Java; Spock is a Groovy framework with a given-when-then and data-table syntax.',
      'Mockito basics: `when(...).thenReturn(...)` stubs, `verify(...)` checks interactions, `ArgumentCaptor` inspects arguments. Strict stubs (`Strictness.STRICT_STUBS`) fail the test on unused stubbings, which surfaces dead setup.',
      '**WireMock** runs a stub HTTP server so a client can be tested against realistic responses, delays, faults and malformed bodies. Use it to test timeouts, retries and error handling, which a mock of the client interface cannot show.',
      '**Consumer-driven contract testing** (Pact is the common tool): the consumer records the requests it makes and responses it needs; the provider replays them against its real code in its own build. A broken expectation fails the provider\'s pipeline before release.',
      'A contract test checks shape and expected behaviour of the interaction, not business logic of the provider. It complements, but does not replace, a small number of integration tests in a shared environment.',
      'Testing database transactions: a test wrapped in a transaction that Spring rolls back by default is fast, but hides commit-time behaviour: deferred constraints are only checked at commit, `AFTER_COMMIT` listeners run only after a commit, and an ORM may not flush its changes. For those cases, commit for real (`@Commit` or `TestTransaction`) and clean up explicitly.',
      'A Spring test that loads the whole context is slow; use slice tests (`@WebMvcTest`, `@DataJpaTest`), which load one layer, and a full context only for real wiring checks. `@DataJpaTest` uses an embedded database by default; set `@AutoConfigureTestDatabase(replace = Replace.NONE)` to run against the real engine.',
    ],
    pitfalls: [
      'Testing against H2 or another in-memory database while production runs PostgreSQL, so queries pass in tests and fail or behave differently in production.',
      'Mocking the HTTP client interface and considering the retry and timeout logic tested. That logic is never exercised against a slow or failing server.',
      'Rolling back every test transaction, then shipping a bug that only appears on commit, such as a deferred constraint violation.',
      'Treating contract tests as end-to-end tests, or letting the contract grow to cover every field the consumer ignores, which makes harmless provider changes break builds.',
      'Sharing one container and database between tests without cleaning data, so test order decides the result.',
    ],
    interviewAngle:
      'Interviewers ask how you would test a repository, a Kafka consumer, or an integration with a third-party API, and how two teams avoid breaking each other. A strong answer picks real dependencies where behaviour matters, fakes the network edge to simulate failures, and explains the transaction-rollback trade-off. Senior answers describe where contract tests sit in the pipeline, who owns them, and how they keep suite time under control.',
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'versions'],
      limitations:
        'Read against Testcontainers, JUnit 5 (5.11 guide), Mockito, WireMock, Pact, Spring Framework and Spring Boot test docs, PostgreSQL 17 and Spock. Spring Boot docs read were version 4.2; the Mockito Javadoc read was 5.14. Contract-test ownership and pipeline placement are judgement.',
      fingerprint: '02d6aa20a7211766',
    },
  },
  {
    subtopic: 'async-reliability',
    summary:
      'Asynchronous behaviour is the main source of flaky tests: a result arrives eventually, in an order the test does not control, on a thread the test does not own. The cure is determinism: control time, ordering and external state, and wait on conditions rather than durations.\n\nNon-functional testing asks different questions: how does the system behave under load, how fast is it, and has a change made it worse? These tests need realistic data, a stable environment and a clear definition of pass.',
    keyPoints: [
      'Never wait with `Thread.sleep`. Poll for a condition with a timeout (Awaitility in Java), or synchronise on a `CountDownLatch` or a future. A sleep is either too short and flaky or too long and slow.',
      'Inject a `Clock` and a scheduler so time-dependent code can be driven by the test. Seed random generators, and generate identifiers through an injectable source.',
      'Testing a Kafka consumer: use a real broker (Testcontainers) or an embedded one, publish a record, and await the observable effect. Cover duplicate delivery and redelivery after failure, since at-least-once semantics make the handler\'s idempotency the property to test.',
      'Test the failure paths: poison messages routed to a dead-letter topic, a transient downstream failure retried with back-off, a rebalance in the middle of processing. The happy path is the least interesting test of a consumer.',
      'A **flaky test** passes and fails on the same code. Typical causes: timing assumptions, shared state, order dependence, uncontrolled time or randomness, and real network calls. Quarantine quickly, fix the cause and track the flake rate; retrying until green hides real race conditions.',
      '**Load testing** measures behaviour at expected load, a **stress test** goes beyond it to find the breaking point and failure mode, a **soak test** runs at typical load for hours to expose problems such as leaks, and a **spike test** applies a sudden surge. Report latency as percentiles (p95, p99), throughput and error rate.',
      'Avoid **coordinated omission**: a load generator that waits for each response before sending the next underestimates latency under stall. Use an open-model generator that starts requests at a fixed rate whatever the response times (for example k6 arrival-rate executors, or wrk2).',
      '**Regression testing** pins known behaviour: automated suites on every change, and performance baselines compared in the pipeline. Golden-file tests and characterization tests help when changing legacy code with no specification.',
    ],
    pitfalls: [
      'Fixing a flaky test by adding a longer sleep or a retry, which hides a real race and slows every run.',
      'Load testing an environment that is smaller than production or with a tiny dataset, then extrapolating. Caches, indexes and plans behave differently at scale.',
      'Reporting average latency. A healthy mean can hide a p99 that breaks callers.',
      'Testing the consumer only with unique messages, so a duplicate delivery that double-applies an effect goes unnoticed until production.',
      'Letting the load generator and the system under test share a machine, so the measurement reflects contention between them.',
    ],
    interviewAngle:
      'Interviewers ask how you would test an event-driven flow deterministically, or what you do about a flaky suite, or how you would load test a service before a launch. A strong answer replaces sleeps with conditions, controls time and ordering, tests duplicates and failures, and defines a load profile, a success criterion in percentiles and the environment. Staff-level answers treat flakiness as a tracked quality metric and tie performance tests to regression gates.',
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'versions'],
      limitations:
        'Read against Awaitility, Fowler (non-determinism), Software Engineering at Google ch. 14 (online edition), the Kafka 4.2 design chapter, k6 and wrk2 docs. Testing advice for dead-letter topics, rebalances and performance baselines is judgement, not documented in these sources.',
      fingerprint: '70befebef06be20b',
    },
  },
])
