import { defineConcepts } from '@/content/define'

export default defineConcepts('testing', [
  {
    id: 'concept-testing-lowest-level',
    subtopic: 'strategy-design',
    front: 'What is the rule of thumb behind the test pyramid for deciding where a check belongs?',
    back: 'Put each check at the lowest level that can fail for the reason you care about. Lower levels are faster, more stable and point at the cause. Move up a level only when the risk lives in the interaction itself: SQL against the real database, serialisation over the wire, wiring of the deployed system.',
    tags: ['test-pyramid', 'test-strategy'],
  },
  {
    id: 'concept-testing-property-based',
    subtopic: 'strategy-design',
    front: 'What does a property-based test state that an example-based test does not?',
    back: 'An invariant that must hold for all generated inputs, not an expected output for one input. Typical properties: round trips (`parse(format(x)) == x`), idempotence, conservation (the parts of a split sum to the total), and agreement with a simpler reference implementation. On failure the framework shrinks the input to a minimal counterexample and reports the seed for replay.',
    tags: ['property-based-testing', 'invariants'],
  },
  {
    id: 'concept-testing-context-cache',
    subtopic: 'integration-contracts',
    front: 'Why can adding a bean override such as `@MockitoBean` to a single Spring test class slow down the whole suite?',
    back: 'The TestContext framework caches application contexts by their configuration: classes, properties, profiles and bean overrides. A test class with a different set of mocked beans has a different cache key, so a whole new context is started for it. Keep the number of distinct configurations small: shared base classes, the same overrides everywhere, and sparing use of `@DirtiesContext`.',
    tags: ['spring-test', 'context-caching', 'build-time'],
  },
  {
    id: 'concept-testing-data-jpa-slice',
    subtopic: 'integration-contracts',
    front: 'What does `@DataJpaTest` set up, and which default should you change when testing against a real database?',
    back: 'It loads only the JPA slice (entities, repositories, `EntityManager`), not services or controllers, and wraps each test in a transaction that is rolled back. It may also replace your `DataSource` with an embedded in-memory database. Up to Spring Boot 3.3 it always does, so a real database needs `@AutoConfigureTestDatabase(replace = Replace.NONE)`. From 3.4 the default (`Replace.NON_TEST`) keeps a `DataSource` that already points at a test database, such as a Testcontainers `@ServiceConnection`, a `@DynamicPropertySource` URL or a `jdbc:tc:` URL, but it still replaces one configured for any other server, so `Replace.NONE` is needed there.',
    tags: ['spring-boot-test', 'test-slices', 'testcontainers'],
  },
  {
    id: 'concept-testing-flaky-causes',
    subtopic: 'async-reliability',
    front: 'What are the usual root causes of a flaky test?',
    back: 'Something the test does not control: shared state left by other tests (order dependence), real time and time zones, fixed sleeps around asynchronous work, races between threads, unordered collections or query results, and external services or ports. Re-running hides the cause. Quarantine the test, reproduce it by repetition or by reordering, and remove the uncontrolled input.',
    tags: ['flaky-tests', 'determinism'],
  },
  {
    id: 'concept-testing-percentiles-not-averaged',
    subtopic: 'async-reliability',
    front: 'Three instances report p99 latencies of 100, 120 and 900 ms. Why is the service-wide p99 not their average?',
    back: 'A percentile is a position in a distribution, and positions do not add up: the result depends on how many requests each instance served and on the shape of each tail. Compute it from the combined data instead, by merging histograms or bucket counts and reading the percentile from the merged distribution. The same applies to combining time windows.',
    tags: ['percentiles', 'latency', 'load-testing'],
  },
])
