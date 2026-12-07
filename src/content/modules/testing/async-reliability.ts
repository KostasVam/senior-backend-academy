import { code, defineQuestions } from '@/content/define'

export default defineQuestions('testing', 'async-reliability', [
  {
    id: 'testing-async-001',
    tags: ['kafka-consumer', 'flaky-tests', 'awaitility', 'auto-offset-reset', 'integration-tests'],
    difficulty: 'advanced',
    format: 'identify-bug',
    interaction: 'single',
    title: 'A Kafka listener test that times out one run in four',
    prompt:
      'This integration test passes on developer laptops and fails about one run in four on CI with an Awaitility timeout. In failing runs the broker confirms that the record was written, and the application log shows the listener\'s consumer reporting `partitions assigned: [payments-0]` shortly **after** the send.\n\nWhat is the root cause?',
    exhibits: [
      {
        id: 'test',
        kind: 'code',
        language: 'java',
        title: 'Test (Kafka and PostgreSQL run in Testcontainers; set-up omitted)',
        code: code`
          @SpringBootTest
          class PaymentListenerIT {

              @Autowired KafkaTemplate<String, PaymentEvent> template;
              @Autowired PaymentRepository payments;

              @Test
              void storesPaymentWhenEventArrives() throws Exception {
                  template.send("payments", "p-1", new PaymentEvent("p-1", 4_200)).get();

                  await().atMost(Duration.ofSeconds(30))
                         .untilAsserted(() -> assertThat(payments.findById("p-1")).isPresent());
              }
          }
        `,
      },
      {
        id: 'listener',
        kind: 'code',
        language: 'java',
        title: 'Listener under test',
        code: code`
          @KafkaListener(topics = "payments")
          public void onPayment(PaymentEvent event) {
              payments.save(Payment.from(event));
          }
        `,
      },
      {
        id: 'config',
        kind: 'code',
        language: 'yaml',
        title: 'application-test.yml',
        code: code`
          spring:
            kafka:
              consumer:
                group-id: payments-it
                # auto-offset-reset is not set
        `,
      },
    ],
    options: [
      {
        id: 'timeout',
        text: 'Thirty seconds is not enough for a container-based test on a busy CI agent; the listener would get to the record with a longer timeout.',
        rationale:
          'In the failing runs the consumer is assigned its partition within moments of the send and then sits idle. The record is behind its starting position; no amount of waiting will deliver it.',
      },
      {
        id: 'async-send',
        text: '`KafkaTemplate.send` is asynchronous, so the record may not have reached the broker when the test starts waiting.',
        rationale:
          'The test calls `.get()` on the returned future, which blocks until the broker has acknowledged the record. The broker log confirms it was written.',
      },
      {
        id: 'offset-reset',
        text: 'With no committed offset the consumer starts at the end of the partition, so a record written before its assignment is skipped.',
        rationale:
          'Correct. With no committed offset, `auto.offset.reset` decides the starting position, and its default is `latest`. When the send wins the race against the listener\'s group join, the record lies before the starting offset and is skipped for good.',
      },
      {
        id: 'commit',
        text: 'The listener container commits offsets asynchronously, so a rebalance during the test can roll back the repository write.',
        rationale:
          'Offset commits and database writes are independent; a rebalance cannot undo a committed insert. Late or lost commits cause redelivery, which would produce duplicates, not a missing record.',
      },
    ],
    answer: 'offset-reset',
    explanation:
      'The Spring context is "started" as soon as the listener containers have been launched, but each container\'s consumer still has to join its group and be assigned partitions, which happens on another thread and takes a variable amount of time. The test method can therefore run before the consumer is ready.\n\nWhen a consumer is assigned a partition for which its group has **no committed offset**, the `auto.offset.reset` setting chooses where to begin. The Kafka default is `latest`: start after the last record currently in the partition.\n\nSo there are two orderings:\n\n- assignment first, then send: the record arrives after the starting position and is consumed (the usual case on a fast laptop);\n- send first, then assignment: the consumer starts *after* the record and never reads it. Awaitility waits 30 seconds for something that cannot happen.\n\nTwo sound fixes, which can be combined:\n\n- make the test consumer start from the beginning: `auto-offset-reset: earliest` in the test configuration, with a topic or group id that is unique per test so that earlier records do not leak in;\n- wait until the listener containers have their assignments before sending, with `ContainerTestUtils.waitForAssignment` for each container from the `KafkaListenerEndpointRegistry`.\n\nThe test already does the other important thing right: it polls for the outcome with a deadline instead of sleeping for a fixed time.',
    productionImplications:
      'The same race exists outside tests: a brand-new consumer group with `latest` silently skips everything produced before it first joined, which matters when deploying a new service that is expected to process existing events. Choose `auto.offset.reset` deliberately per consumer. For test suites, timing-dependent failures that appear only on slower machines are a signal of an unsynchronised start, and raising timeouts or adding retries hides the race while making the suite slower. Use unique topics or group ids per test class so that tests cannot consume each other\'s records.',
    misconceptions: [
      {
        claim: 'When the Spring application context has started, Kafka listeners are ready to receive.',
        correction:
          'The listener containers have been started, but joining the group and receiving partition assignments completes asynchronously afterwards.',
      },
      {
        claim: 'A test that fails intermittently on CI needs a longer timeout.',
        correction:
          'A longer timeout helps only if the outcome is merely slow. First establish whether the awaited condition can still become true; here it cannot.',
      },
    ],
    modelAnswer:
      'It is a race between the test sending the record and the listener\'s consumer joining its group. The group is new, so there is no committed offset, and the default auto offset reset is latest, meaning the consumer starts at the end of the partition. If the send happens before the assignment, the record is already behind the starting position and is never delivered, so waiting longer cannot help. On a laptop the consumer usually wins the race; on a slower CI agent it sometimes loses. I would set auto offset reset to earliest for tests with a unique group or topic per test, or wait for partition assignment before sending, and keep the polling assertion that is already there.',
    followUps: [
      {
        prompt: 'How do you assert in such a test that a message was **not** processed, for example that an invalid event is skipped?',
        difficulty: 'advanced',
        keyPoints: [
          'Absence cannot be awaited directly: "nothing yet" and "nothing ever" look the same',
          'Send a valid marker event after the invalid one on the same partition and wait for the marker\'s effect; ordering then guarantees the invalid one has been handled',
          'Then assert the absence of the effect and, if applicable, the presence of the record on the dead-letter topic',
          'Fixed sleeps followed by a negative assertion are both slow and unreliable',
        ],
      },
      {
        prompt: 'Which parts of consumer behaviour would you test with a real broker, and which without one?',
        difficulty: 'advanced',
        keyPoints: [
          'Without a broker: the handler\'s business logic and idempotency, called directly with records, including the same record twice',
          'With a real broker: deserialisation and schema handling, error handler and retry or dead-letter configuration, offset commit behaviour, rebalance listeners',
          'A real broker in a container rather than an in-memory substitute, for the same fidelity reasons as with databases',
          'Keep broker-based tests few; they are slower and need careful synchronisation',
        ],
      },
    ],
    prerequisites: ['Consumer groups and offsets', 'Polling assertions', 'Spring for Apache Kafka listeners'],
    versions: [
      { tech: 'Apache Kafka', range: '0.10+', note: 'auto.offset.reset defaults to latest.' },
      { tech: 'Spring for Apache Kafka', range: '2.5+', note: 'KafkaTestUtils.consumerProps sets earliest for test consumers; listener containers configured through Spring Boot properties do not.' },
    ],
    references: [
      { title: 'Spring for Apache Kafka reference: Testing Applications', url: 'https://docs.spring.io/spring-kafka/reference/testing.html', kind: 'official' },
      { title: 'Apache Kafka documentation: Consumer configs (auto.offset.reset)', url: 'https://kafka.apache.org/documentation/#consumerconfigs_auto.offset.reset', kind: 'official' },
      { title: 'Awaitility: Usage', url: 'https://github.com/awaitility/awaitility/wiki/Usage', kind: 'official' },
    ],
    hints: [
      'Where does a consumer start reading when its group has never committed an offset?',
      'What decides whether the record is before or after that position?',
    ],
    estimatedSeconds: 130,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'testing-async-002',
    tags: ['load-testing', 'coordinated-omission', 'percentiles', 'open-workload-model', 'slo'],
    difficulty: 'expert',
    format: 'open-ended',
    interaction: 'open',
    title: 'Judging a load test result before a launch',
    prompt:
      'Before a launch you must show that the payments API meets its objective: **p99 latency below 300 ms at 2,000 requests per second**.\n\nA colleague ran a five-minute test with 200 virtual users, each looping "send a request, wait for the response, send the next". The tool reported about 2,000 requests per second and p99 = 180 ms. During the run a database failover was triggered on purpose, and the API did not respond for 10 seconds.\n\nDo you accept the result? Explain what is wrong with the measurement, how you would design the test, and what would make its numbers trustworthy.',
    rubric: [
      { id: 'closed-loop', text: 'Identifies the closed-loop flaw: each virtual user waits for its response, so during the stall the generator stops sending, and the requests that would have been slow are never issued or measured (coordinated omission)', weight: 3, level: 'must' },
      { id: 'open-model', text: 'Proposes an open workload model: a constant arrival rate independent of response times, with latency measured from the intended send time', weight: 3, level: 'must' },
      { id: 'quantify', text: 'Reasons quantitatively that the reported p99 cannot be right, for example by estimating how many requests should have arrived during the 10-second stall', weight: 2, level: 'must' },
      { id: 'distributions', text: 'Works with full latency distributions: percentiles from histograms, never averages of percentiles across generators or intervals; reports errors alongside latency', weight: 2, level: 'must' },
      { id: 'workload-realism', text: 'Designs a realistic workload: endpoint mix, data variety (many accounts, not one), payload sizes, production-like data volume and environment', weight: 2, level: 'senior' },
      { id: 'phases', text: 'Separates warm-up from measurement and runs long enough to include periodic events such as GC cycles and scheduled jobs; distinguishes load, stress and soak runs', weight: 2, level: 'senior' },
      { id: 'validate-rig', text: 'Validates the test rig: generator not saturated, achieved rate equals target rate, client-side numbers cross-checked with server-side metrics', weight: 2, level: 'senior' },
      { id: 'headroom', text: 'Looks beyond pass or fail: finds the saturation point by stepping the load, identifies the limiting resource and states the headroom', weight: 2, level: 'staff' },
      { id: 'failure-under-load', text: 'Treats the failover as its own scenario with its own objective (recovery time, error budget consumed) instead of folding it into a steady-state percentile', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Accepts p99 = 180 ms because the tool reported it',
      'Reports only average latency, or averages percentiles from several machines',
      'Sees no difference between a fixed number of looping users and a fixed arrival rate',
      'Tests with a single account or a single cached request',
    ],
    explanation:
      '**Why the number is wrong.** The generator is a *closed loop*: a virtual user sends its next request only after the previous one has returned. When the API stalled for 10 seconds, all 200 users were stuck waiting, and the generator sent nothing. It recorded 200 samples of about 10 seconds. At a true 2,000 requests per second, **20,000** requests would have arrived during the stall, waiting anywhere from 0 to 10 seconds.\n\nIn the closed-loop run those 200 slow samples are about 0.03% of roughly 580,000 samples, so even p99.9 is untouched. In reality about 3.3% of the requests in the five minutes would have been affected, and the worst 1% (6,000 requests, those arriving in the first three seconds of the stall) would each have waited more than 7 seconds. The honest p99 for this run is measured in seconds, not 180 ms. The load generator and the system coordinated to omit the bad measurements, hence *coordinated omission*.\n\n**How to measure properly.**\n\n- Use an **open model**: schedule requests at a constant arrival rate regardless of responses, and measure each latency from the time the request was *supposed* to be sent. Most tools offer this (arrival-rate executors or injection profiles); a tool that cannot must at least correct for it.\n- Record full distributions in histograms, and merge histograms when combining generators. Percentiles cannot be averaged.\n- Report throughput achieved against throughput intended, and the error rate. A fast error is not a success.\n\n**How to make it representative.** A realistic mix of operations and data (many accounts, realistic payloads, production-sized tables, caches not artificially warm), an environment comparable to production, a warm-up phase excluded from the results, and a steady-state phase long enough to include garbage collection cycles and periodic jobs.\n\n**How to make it trustworthy.** Check that the generator itself is not the bottleneck, compare its numbers with server-side metrics, and repeat the run to see the variance.\n\n**What to conclude.** A pass at 2,000 says little without knowing where the system saturates. Step the load upward until latency bends, identify the resource that runs out, and state the headroom. Test the failover separately, against a recovery objective.',
    productionImplications:
      'A coordinated-omission-affected test is dangerous because it errs in the reassuring direction: the worse the system behaves, the fewer samples it records. The same trap exists in production monitoring when latency is measured only for requests that completed, or when percentiles are averaged across instances in a dashboard. Real users behave like an open system: they keep arriving while the service is stalled, and a queue builds up that takes time to drain after recovery. Load tests should also run regularly against a stored baseline, since performance regressions arrive one small change at a time.',
    misconceptions: [
      {
        claim: 'A load test with N virtual users at about X requests per second is the same as X requests per second arriving.',
        correction:
          'With looping users the request rate depends on response time: when the system slows down, the load drops. Real traffic does not slow down because the server is struggling.',
      },
      {
        claim: 'The p99 reported by the tool is the latency that 99% of users would experience.',
        correction:
          'It is the 99th percentile of the requests the tool sent. If the tool sent fewer requests while the system was slow, the percentile describes a friendlier workload than the real one.',
      },
    ],
    modelAnswer:
      'I would not accept it, and the failover gives the reason. The test is a closed loop: two hundred users, each waiting for its response before sending again. When the API froze for ten seconds, the generator froze with it, so it recorded two hundred slow samples. At a real two thousand requests per second, twenty thousand requests would have arrived in those ten seconds. That is over three percent of the whole run, so the true p99 is several seconds; I estimate around seven. The tool reports 180 milliseconds because the slow requests were never sent. That is coordinated omission.\n\nI would rerun it with an open model: a constant arrival rate of two thousand per second, independent of response times, with latency measured from the scheduled send time. I would keep full histograms, merge them across generators rather than averaging percentiles, and report the error rate and the achieved rate next to the latency.\n\nFor the result to mean something, the workload has to look like production: a mix of endpoints, many different accounts, realistic data volume, and a warm-up I exclude from the numbers. I would verify that the generators are not saturated and compare with server-side metrics.\n\nFinally, I would separate two questions. Steady state: does p99 hold at two thousand, and where does it break if I step the load up, so I can state the headroom. And failover: how long are we unavailable and how fast does the backlog drain, judged against its own objective.',
    followUps: [
      {
        prompt: 'You run the open-model test from four load generator machines. Each reports its own p99: 210, 220, 240 and 900 ms. What do you report, and what do you investigate?',
        difficulty: 'advanced',
        keyPoints: [
          'Percentiles are not additive: neither the mean (about 390 ms) nor the maximum of the four is the overall p99',
          'Merge the underlying histograms or raw samples and compute the percentile of the combined distribution',
          'Investigate the outlier machine: generator saturation, network path, or a different target instance behind the load balancer',
          'If one backend instance is slow, that is a finding about the system, visible only when results are broken down per target',
        ],
        modelAnswer:
          'I cannot compute the overall p99 from those four numbers. Averaging gives about 390 milliseconds, which is meaningless, and the true value depends on the full distributions. So I would merge the four histograms and read the percentile from the combined data. Separately, the 900 is a finding. I would check whether that generator was overloaded or on a worse network path, and whether its connections were pinned to one backend instance that is slower than the others. If it is the generator, the run is invalid and I fix the rig; if it is one instance, I have found a real problem that an aggregate would have hidden.',
      },
      {
        prompt: 'The corrected test passes at 2,000 requests per second. What else do you want to know before telling the business that the launch is safe?',
        difficulty: 'expert',
        keyPoints: [
          'Headroom: the load at which latency or errors degrade, the limiting resource, and how it compares with the expected peak and its uncertainty',
          'Behaviour beyond the limit: does the service shed load and recover, or collapse and stay down',
          'Failure under load: dependency slow-down, instance loss, failover, and the time to drain the backlog',
          'Endurance: a soak run for leaks, connection or thread exhaustion, and growth of data',
          'How the test differs from production (traffic shape, data, dependencies stubbed) and how the launch will be observed and limited: canary, feature flags, alerts on the SLO',
        ],
        modelAnswer:
          'A pass at the target is one point; I want the curve. I would step the load until latency bends, so I can say we saturate at, for example, three and a half thousand because the connection pool runs out, and that this gives us a known margin over the forecast peak, whose own uncertainty I would ask about. Then I want to know how we fail: above the limit, do we reject excess requests quickly and recover, or do queues grow until everything times out. I would run the failure scenarios under load, a slow dependency, the loss of an instance, the database failover, and measure recovery time and backlog drain. I would run a soak for several hours to catch leaks. And I would be explicit about what the test did not cover, such as stubbed partners and synthetic data, and compensate at launch with a gradual ramp, a canary and alerts on the objective, so that we find out with one percent of traffic rather than all of it.',
      },
    ],
    prerequisites: ['Latency percentiles', 'Queueing under overload', 'Service level objectives'],
    versions: [],
    references: [
      {
        title: 'Grafana k6 documentation: Open and closed models',
        url: 'https://grafana.com/docs/k6/latest/using-k6/scenarios/concepts/open-vs-closed/',
        kind: 'official',
      },
      { title: 'HdrHistogram: A High Dynamic Range Histogram', url: 'https://hdrhistogram.org/', kind: 'official' },
      { title: 'Gil Tene: How NOT to Measure Latency', kind: 'talk', locator: 'Section on the coordinated omission problem' },
    ],
    estimatedSeconds: 600,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'testing-async-003',
    tags: ['deterministic-tests', 'clock', 'time', 'boundary-values', 'dependency-injection'],
    difficulty: 'intermediate',
    format: 'complete-code',
    interaction: 'fill-blanks',
    title: 'Testing an expiry rule without the wall clock',
    prompt:
      'Complete the service and its test so that the expiry rule is checked **at its boundary** and the test gives the same result on every run, on any machine, at any time of day.',
    template: {
      language: 'java',
      code: code`
        public class QuoteService {
            private final Clock clock;

            public QuoteService(Clock clock) { this.clock = clock; }

            /** A quote may be used up to and including its validUntil instant. */
            public boolean isExpired(Quote quote) {
                return {{now}}.isAfter(quote.validUntil());
            }
        }

        class QuoteServiceTest {

            @Test
            void quoteIsStillValidAtItsExactExpiryInstant() {
                Instant validUntil = Instant.parse("2026-03-01T12:00:00Z");
                QuoteService service = new QuoteService({{clock}});

                assertThat(service.isExpired(new Quote(validUntil))).{{expected}}();
            }
        }
      `,
    },
    blanks: [
      {
        id: 'now',
        options: [
          {
            id: 'injected',
            text: '`Instant.now(clock)`',
            rationale: 'Correct. The current time is read from the injected `Clock`, so a test can decide what "now" is.',
          },
          {
            id: 'system',
            text: '`Instant.now()`',
            rationale:
              'This reads the system clock and ignores the injected one. The result of the test would then depend on when it runs: it would have passed before March 2026 and fails ever after.',
          },
          {
            id: 'millis',
            text: '`Instant.ofEpochMilli(System.currentTimeMillis())`',
            rationale: 'Still the system clock, reached by a different route, and truncated to milliseconds as well.',
          },
        ],
        answer: 'injected',
      },
      {
        id: 'clock',
        options: [
          {
            id: 'fixed-at-boundary',
            text: '`Clock.fixed(validUntil, ZoneOffset.UTC)`',
            rationale: 'Correct. Time stands still at exactly the expiry instant, which is the boundary named in the test.',
          },
          {
            id: 'system-utc',
            text: '`Clock.systemUTC()`',
            rationale: 'This is the real clock. The test would depend on the date of the run and could never hit the boundary instant on purpose.',
          },
          {
            id: 'offset-zero',
            text: '`Clock.offset(Clock.systemUTC(), Duration.ZERO)`',
            rationale: 'An offset of zero from the system clock is the system clock. Nothing is under the test\'s control.',
          },
          {
            id: 'fixed-later',
            text: '`Clock.fixed(validUntil.plusSeconds(1), ZoneOffset.UTC)`',
            rationale:
              'Deterministic, but it tests one second after expiry, not the boundary. An implementation that wrongly treated the exact instant as expired would not be noticed.',
          },
        ],
        answer: 'fixed-at-boundary',
      },
      {
        id: 'expected',
        options: [
          {
            id: 'is-false',
            text: '`isFalse`',
            rationale: 'Correct. `isAfter` is strict: an instant is not after itself, so at exactly `validUntil` the quote has not expired, as the rule requires.',
          },
          {
            id: 'is-true',
            text: '`isTrue`',
            rationale: 'That would assert that the quote is already expired at its own `validUntil` instant, contradicting "up to and including" and the name of the test.',
          },
        ],
        answer: 'is-false',
      },
    ],
    explanation:
      'Time is an input. Code that reads it from a global (`Instant.now()`, `LocalDate.now()`, `System.currentTimeMillis()`) has a hidden input that tests cannot set, so tests either avoid the interesting cases or become dependent on when they run.\n\n`java.time.Clock` makes the input explicit. Production wiring provides `Clock.systemUTC()`; a test provides `Clock.fixed(instant, zone)`, or a mutable test clock when time has to advance.\n\nWith the clock under control, the boundary can be tested exactly. The rule says a quote is valid *up to and including* `validUntil`. `Instant.isAfter` is a strict comparison, so at precisely `validUntil` it returns `false` and the quote is still valid. A second test one nanosecond later (`Clock.offset(fixedClock, Duration.ofNanos(1))`) should expect `true`. Together they pin the boundary on both sides, so changing `isAfter` to `!isBefore` would break a test.\n\nA clock fixed one second after expiry is deterministic too, but it leaves the boundary itself unverified.',
    productionImplications:
      'Tests that read the real clock produce the classic calendar failures: red builds at midnight, on the last day of the month, on 29 February, at daylight-saving changes, or on a CI agent in another time zone. In a Spring application, declare one `Clock` bean and inject it everywhere, and consider a static-analysis rule that forbids the zero-argument `now()` methods in production code. Remember that the database has its own clock: mixing `now()` in SQL with application time creates the same hidden input, plus clock skew between the two.',
    misconceptions: [
      {
        claim: 'A time-dependent test is acceptable as long as it uses dates far in the future or the past.',
        correction:
          'That avoids one failure date but still leaves the boundary cases untestable and the result dependent on the environment\'s clock and zone.',
      },
      {
        claim: 'Controlling time in tests requires mocking static methods.',
        correction:
          'Passing a `Clock` is ordinary dependency injection. No mocking library is involved, and the production code states its dependency on time openly.',
      },
    ],
    modelAnswer:
      'I treat time as a dependency. The service takes a Clock and asks it for the current instant, so in production I pass the system clock and in the test a fixed one. Here I fix the clock at exactly the valid-until instant, because the rule says the quote is valid up to and including that instant, and the boundary is where an off-by-one would hide. IsAfter is strict, so at that instant the quote is not expired and I assert false. I would add a second test a nanosecond later that expects true, so both sides of the boundary are pinned. Reading the system clock directly would make the result depend on the day the build runs.',
    followUps: [
      {
        prompt: 'How do you test behaviour that depends on time passing, such as "retry after 30 seconds" or "expire the session after 15 minutes of inactivity"?',
        difficulty: 'intermediate',
        keyPoints: [
          'Use a mutable test clock that the test advances explicitly, rather than sleeping',
          'For scheduled work, invoke the task directly or use a scheduler abstraction with virtual time',
          'Reactive code: virtual-time support such as Reactor\'s `StepVerifier.withVirtualTime`',
          'Keep a very small number of real-time tests for the wiring of the actual scheduler',
        ],
      },
      {
        prompt: 'Besides the clock, which hidden inputs commonly make tests non-deterministic, and how do you control each?',
        difficulty: 'advanced',
        keyPoints: [
          'Randomness and generated ids: inject the generator or seed it and log the seed',
          'Default time zone and locale of the machine: pass them explicitly, and run CI in a zone different from the developers\'',
          'Iteration order of hash-based collections and unordered query results: assert without order or sort explicitly',
          'Shared mutable state between tests: static fields, caches, database rows, files, ports',
          'Concurrency and asynchronous completion: synchronise on conditions, not on elapsed time',
        ],
      },
    ],
    prerequisites: ['java.time basics', 'Dependency injection', 'Boundary value analysis'],
    versions: [{ tech: 'Java', range: '8+' }],
    references: [
      { title: 'Clock (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/time/Clock.html', kind: 'official' },
      { title: 'Martin Fowler: Eradicating Non-Determinism in Tests', url: 'https://martinfowler.com/articles/nonDeterminism.html', kind: 'article' },
    ],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'testing-async-004',
    tags: ['flaky-tests', 'test-isolation', 'shared-state', 'test-order', 'junit5'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'A test that fails only after another class has run',
    prompt:
      'The test `FeeCalculatorTest.appliesPremiumDiscount` passes when run alone and passes in the developers\' IDEs. In CI, where JUnit is configured to run test classes in a random order with a new seed on each build, it fails in about one build in three. In every failing build, `FeatureFlagsTest` ran earlier in the same JVM; in passing builds it ran later.\n\nWhat is the most likely cause?',
    options: [
      {
        id: 'leaked-state',
        text: 'Shared mutable state leaks between tests: `FeatureFlagsTest` changes a static or singleton setting that the fee test depends on and does not restore it.',
        rationale:
          'Correct. The failure depends only on which test ran before it in the same JVM. That is the signature of an order dependency through state that outlives a test.',
      },
      {
        id: 'slow-ci',
        text: 'The CI machines are slower than developer laptops, so a timeout inside `appliesPremiumDiscount` expires under load.',
        rationale: 'Slowness would not correlate perfectly with whether one particular class ran earlier. The evidence points at order, not speed.',
      },
      {
        id: 'seed-data',
        text: 'The random ordering seed also changes the input values that `appliesPremiumDiscount` uses, and some of those values trigger a bug.',
        rationale: 'The ordering seed decides the sequence of classes; it does not feed test data. And the failures line up with one specific predecessor, not with arbitrary seeds.',
      },
      {
        id: 'prod-race',
        text: 'The production code has a race condition between threads that only shows up under the CPU contention of CI builds.',
        rationale: 'A race would appear regardless of which class ran before, and nothing suggests the fee calculation is concurrent. The order correlation rules this out as the first hypothesis.',
      },
    ],
    answer: 'leaked-state',
    explanation:
      'When a test passes alone but fails after a specific other test, the earlier test (the "polluter") has left behind state that the later test (the "victim") reads. Typical carriers are static fields and singletons (feature flag registries, configuration holders, caches), system properties, the default `Locale` or `TimeZone`, files, database rows, and Spring contexts reused from the cache.\n\nRandom ordering did not create the problem; it **exposed** it. With a fixed order the polluter happened to run after the victim, so the suite was green by luck.\n\nTo confirm, run only the two classes, polluter first, with the recorded seed. To fix, remove the shared mutable state (inject the flags instead of reading a global registry) or restore it reliably in `@AfterEach`, preferably through an extension that saves and restores the value. Keep random ordering in CI, and make sure the seed is logged so that any failure can be replayed.',
    productionImplications:
      'Order-dependent tests erode trust: people learn to rerun red builds, and real regressions get rerun too. A static feature flag registry that tests modify is also a hint that production code reads global mutable state, which complicates concurrency and multi-tenant behaviour. JUnit Jupiter supports random ordering of methods and classes, and the seed is configurable with `junit.jupiter.execution.order.random.seed` for replaying a failing order.',
    misconceptions: [
      {
        claim: 'Random test ordering makes a suite flaky.',
        correction: 'It reveals dependencies that already exist. A suite that only passes in one order is already broken.',
      },
      {
        claim: 'A test that passes on its own is correct.',
        correction: 'It may depend on state that only exists when it runs first or alone. Isolation means passing in any order and any combination.',
      },
    ],
    modelAnswer:
      'The failure correlates with one class running earlier in the same JVM, so I suspect leaked shared state: FeatureFlagsTest changes something static, a flag registry or a system property, and never restores it, so the fee test sees the wrong flag. Random ordering just exposed it. I would reproduce with the seed or by running the two classes in that order, then remove the global state by injecting the flags, or at least restore it in an AfterEach. And I would keep random ordering in CI with the seed logged.',
    followUps: [
      {
        prompt: 'With 3,000 test classes, how do you find the polluter when you only know the victim?',
        difficulty: 'intermediate',
        keyPoints: [
          'Take the list of classes that ran before the victim in a failing build',
          'Bisect: run half of them followed by the victim, keep the half that reproduces, repeat',
          'Tools and build plugins can automate this kind of bisection',
          'Then inspect what the polluter mutates: statics, system properties, singletons, database rows',
        ],
      },
    ],
    prerequisites: ['JUnit 5 basics', 'Test isolation'],
    versions: [{ tech: 'JUnit Jupiter', range: '5.8+', note: 'Class ordering (`junit.jupiter.testclass.order.default`) was added in 5.8; method ordering with `MethodOrderer.Random` exists since 5.4.' }],
    references: [
      { title: 'JUnit User Guide: Test Execution Order', url: 'https://docs.junit.org/current/user-guide/#writing-tests-test-execution-order', kind: 'official' },
      { title: 'Martin Fowler: Eradicating Non-Determinism in Tests', url: 'https://martinfowler.com/articles/nonDeterminism.html', kind: 'article' },
    ],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'testing-async-005',
    tags: ['completablefuture', 'asynchronous-testing', 'swallowed-assertions', 'java'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'Assertions inside a CompletableFuture callback',
    prompt:
      'Two test-like methods check the result of an asynchronous price lookup by asserting inside a `thenAccept` callback. The `main` method runs both the way a test runner would, reporting a test as failed if it throws.\n\nWhat does the program print?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          import java.util.concurrent.CompletableFuture;
          import java.util.concurrent.CompletionException;

          public class AsyncAssertions {

              static CompletableFuture<Integer> priceService() {
                  return CompletableFuture.supplyAsync(() -> 41);
              }

              static void check(int price) {
                  if (price != 42) {
                      throw new AssertionError("expected 42 but was " + price);
                  }
              }

              static void testA() {
                  priceService().thenAccept(AsyncAssertions::check);
                  System.out.println("testA: returned normally");
              }

              static void testB() {
                  priceService().thenAccept(AsyncAssertions::check).join();
                  System.out.println("testB: returned normally");
              }

              public static void main(String[] args) {
                  for (Runnable test : new Runnable[] {AsyncAssertions::testA, AsyncAssertions::testB}) {
                      try {
                          test.run();
                      } catch (CompletionException e) {
                          System.out.println("failed: CompletionException caused by " + e.getCause().getClass().getSimpleName());
                      } catch (AssertionError e) {
                          System.out.println("failed: AssertionError");
                      }
                  }
              }
          }
        `,
        expectedOutput: 'testA: returned normally\nfailed: CompletionException caused by AssertionError',
      },
    ],
    options: [
      {
        id: 'a-passes',
        text: '`testA: returned normally`, then `failed: CompletionException caused by AssertionError`',
        rationale:
          'Correct. In `testA` the assertion error is captured in the future returned by `thenAccept`, which nobody looks at. In `testB`, `join()` rethrows it wrapped in a `CompletionException`.',
      },
      {
        id: 'both-assertion',
        text: '`failed: AssertionError`, then `failed: CompletionException caused by AssertionError`',
        rationale:
          'This assumes the error reaches the caller of `testA`. Exceptions thrown by a `thenAccept` action complete the dependent future exceptionally, even when the action runs on the calling thread.',
      },
      {
        id: 'both-pass',
        text: '`testA: returned normally`, then `testB: returned normally`',
        rationale: '`join()` waits for the dependent future and throws if it completed exceptionally, so `testB` cannot print its success line.',
      },
      {
        id: 'b-unwrapped',
        text: '`testA: returned normally`, then `failed: AssertionError`',
        rationale: '`join()` wraps the failure in an unchecked `CompletionException` with the original error as its cause; it does not rethrow the `AssertionError` itself.',
      },
    ],
    answer: 'a-passes',
    explanation:
      'A `CompletableFuture` stage never lets an exception from its action escape to whoever registered it. If `check` throws, the future returned by `thenAccept` completes **exceptionally** and holds the error. This happens whether the action ran on a pool thread (the supplier was still running) or immediately on the calling thread (the supplier had already finished), so the result is deterministic.\n\nIn `testA` nothing ever inspects that future. The method returns normally, and a test runner would report a pass while the assertion failed. Worse, the main thread may even finish before the callback runs.\n\nIn `testB`, `join()` waits for the dependent stage and, because it completed exceptionally, throws a `CompletionException` whose cause is the `AssertionError`. A test runner reports it as a failure. `get()` would throw an `ExecutionException` instead.\n\nThe general rule for asynchronous tests: assertions must run on the test thread, after the test has **synchronised** with the asynchronous work. Join with a timeout (`orTimeout` or `get(5, SECONDS)`), use AssertJ\'s `succeedsWithin`, or use Awaitility for side effects that become visible later.',
    productionImplications:
      'Silent passes like `testA` give false confidence for exactly the code that is hardest to test. The same pattern appears in assertions inside callbacks of reactive pipelines, message listeners, executor tasks and mock answers on other threads. In production code it is a lost error: a `thenAccept` chain whose result is never joined or handled drops exceptions without a log line. Terminate chains with `exceptionally`, `handle` or `whenComplete` that log, or return the future to a caller that does.',
    misconceptions: [
      {
        claim: 'An assertion that fails anywhere during a test makes the test fail.',
        correction: 'Only failures that reach the test thread count. An assertion failing on another thread, or captured in a future, is invisible to the runner unless the test collects it.',
      },
      {
        claim: '`thenAccept` runs the action asynchronously, so the error is thrown on another thread.',
        correction: 'The action may run on the calling thread if the future is already complete, but either way its exception is stored in the returned future, not thrown.',
      },
    ],
    modelAnswer:
      'TestA prints that it returned normally, and testB fails with a CompletionException caused by the AssertionError. A thenAccept action never throws to the caller: its exception completes the returned future exceptionally, and in testA nobody looks at that future, so a runner would report a green test. In testB, join waits and rethrows the failure wrapped in a CompletionException. So in async tests I make the test thread synchronise with the result, by joining with a timeout or using AssertJ or Awaitility, and assert on that thread.',
    followUps: [
      {
        prompt: 'A Mockito `doAnswer` on a mock used by a background thread contains an assertion. Under what conditions does the test notice a failure?',
        difficulty: 'intermediate',
        keyPoints: [
          'The answer runs on the background thread, so its AssertionError is thrown there',
          'The test notices only if the background code propagates the error back, for example through a future the test joins',
          'Otherwise the error may be logged by an executor or swallowed entirely',
          'Better: capture arguments (ArgumentCaptor or a concurrent queue) and assert on the test thread after synchronising',
        ],
      },
    ],
    prerequisites: ['CompletableFuture basics', 'Unit test runners'],
    versions: [{ tech: 'Java', range: '9+', note: '`orTimeout` and `completeOnTimeout` were added in Java 9; the behaviour shown is unchanged since Java 8.' }],
    references: [
      { title: 'Java SE 17 API: CompletableFuture', url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/concurrent/CompletableFuture.html', kind: 'official' },
      { title: 'Awaitility: Usage', url: 'https://github.com/awaitility/awaitility/wiki/Usage', kind: 'official' },
    ],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'testing-async-006',
    tags: ['countdownlatch', 'asynchronous-testing', 'false-positive', 'event-driven'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'An event test that stays green when no event is published',
    prompt:
      'The event bus delivers events asynchronously on its own thread. During a refactoring, `markPaid` stopped publishing `OrderPaid` entirely, yet this test kept passing after a five-second pause.\n\nSelect the **two lines** that together let the test pass when no event is published.',
    snippet: {
      language: 'java',
      code: code`
        @Test
        void publishesOrderPaidEvent() throws Exception {
            CountDownLatch received = new CountDownLatch(1);
            List<OrderPaid> events = new CopyOnWriteArrayList<>();
            eventBus.subscribe(OrderPaid.class, event -> {
                events.add(event);
                received.countDown();
            });

            orderService.markPaid("ord-1001");

            received.await(5, TimeUnit.SECONDS);
            for (OrderPaid event : events) {
                assertEquals("ord-1001", event.orderId());
            }
        }
      `,
    },
    answer: [12, 13],
    lineNotes: {
      '4': 'A thread-safe list is the right choice, because the subscriber runs on the bus thread while the test thread reads the list.',
      '5': 'Subscribing before triggering the action is the correct order; subscribing afterwards could miss the event.',
      '7': 'Counting down after adding the event is correct: the latch\'s happens-before guarantee makes the added element visible to the thread that returns from `await`.',
      '14': 'The assertion itself is fine. It simply never executes when the list is empty.',
    },
    explanation:
      'Two defects combine.\n\n- **Line 12** ignores the return value of `await(timeout, unit)`. That method returns `true` if the count reached zero and `false` if the timeout elapsed. Ignoring it turns the latch into a five-second sleep, which explains the pause.\n- **Line 13** asserts inside a loop over the received events. With no events, the loop body never runs, so no assertion is evaluated: a **vacuous pass**.\n\nEither fix alone would catch the regression; both belong in the test:\n\n```java\nassertTrue(received.await(5, TimeUnit.SECONDS), "OrderPaid was not published");\nassertEquals(List.of("ord-1001"), events.stream().map(OrderPaid::orderId).toList());\n```\n\nThe second assertion also checks that exactly one event arrived, which the loop could not. Awaitility expresses the same intent compactly: `await().atMost(5, SECONDS).untilAsserted(() -> assertThat(events).extracting(OrderPaid::orderId).containsExactly("ord-1001"))`.',
    productionImplications:
      'Tests that cannot fail are worse than no tests, because they suggest coverage of behaviour that is not checked. In reviews, look for ignored return values of `await`, `offer`, `tryLock` and `CompletableFuture.complete`, and for assertions inside loops or callbacks. Static analysis can flag some of these: for example, Error Prone reports ignored results of methods annotated `@CheckReturnValue`. A quick sanity check for any new test is to break the production code and watch the test fail.',
    misconceptions: [
      {
        claim: '`latch.await(timeout, unit)` fails the test when the timeout elapses.',
        correction: 'It only returns `false`. The caller must check the result.',
      },
      {
        claim: 'Asserting on every element of a collection checks that the expected elements are present.',
        correction: 'A loop of assertions passes for an empty collection. Assert on the size or the exact contents.',
      },
    ],
    modelAnswer:
      'Line 12 and line 13. Await with a timeout returns false when it times out, and the test ignores that, so the latch is just a five-second sleep. Then the assertions are in a loop over the received events, and with no events the loop body never runs, so nothing is asserted. I would assert that await returned true and assert the exact list of order ids, or use Awaitility with containsExactly. And I would check any new async test by breaking the code once to see it go red.',
    followUps: [
      {
        prompt: 'How do you test that an event is **not** published, for example when payment fails?',
        difficulty: 'advanced',
        keyPoints: [
          'Absence cannot be observed directly; waiting a fixed time only gives bounded confidence',
          'Use a marker: trigger a second, later action that does publish, wait for it, and then assert the first event is absent, relying on ordering guarantees',
          'If the bus offers a flush or synchronous test mode, drain it and assert',
          'Keep the waiting window short and documented, and accept that it trades speed against confidence',
        ],
      },
    ],
    prerequisites: ['CountDownLatch', 'Asynchronous event delivery'],
    versions: [],
    references: [
      { title: 'Java SE 17 API: CountDownLatch.await(long, TimeUnit)', url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/concurrent/CountDownLatch.html', kind: 'official' },
      { title: 'Awaitility: Usage', url: 'https://github.com/awaitility/awaitility/wiki/Usage', kind: 'official' },
    ],
    hints: ['What does `await` return when the time is up?', 'How many times does the loop body run if the list is empty?'],
    estimatedSeconds: 80,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'testing-async-007',
    tags: ['load-testing', 'littles-law', 'closed-workload-model', 'think-time', 'capacity'],
    difficulty: 'foundational',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Virtual users needed for a target request rate',
    prompt:
      'A load test must reproduce a peak of 1,500 requests per second against a checkout API. It uses a **closed** workload model: each virtual user sends a request, waits for the response, then pauses for a think time of 1.8 seconds before sending the next. At this load the API\'s mean response time is 200 ms.\n\nHow many virtual users are needed to generate the target rate?',
    unit: 'virtual users',
    expected: 3000,
    fullWithinPct: 10,
    partialWithinFactor: 2,
    explanation:
      'Each virtual user completes one cycle of request plus think time, then starts the next. One cycle takes the response time plus the think time:\n\n0.2 s + 1.8 s = 2.0 s per request per user, so each user generates 0.5 requests per second.\n\nTo reach 1,500 requests per second: 1,500 / 0.5 = **3,000 virtual users**.\n\nThis is Little\'s law applied to the closed loop, often written as the interactive response time law: N = X × (R + Z), with N users, throughput X, response time R and think time Z. So N = 1,500 × (0.2 + 1.8) = 3,000.\n\nThe formula also shows the weakness of the closed model. If the API slows down to 1 s under load, the same 3,000 users produce only 3,000 / 2.8 ≈ 1,071 requests per second. The load drops exactly when the system struggles, which hides the overload that real traffic would cause. Real users arriving from the internet do not wait for each other; an open model with a fixed arrival rate represents that.',
    productionImplications:
      'Choose the workload model from the traffic: public APIs and web traffic are better modelled as open (constant or ramping arrival rate), while a fixed pool of clients such as a batch of workers is closed. When using a closed model, report the achieved request rate next to latency, because a test can "pass" at a lower rate than intended. Make sure the load generators themselves can sustain the number of virtual users without becoming the bottleneck.',
    misconceptions: [
      {
        claim: 'The number of virtual users equals the number of requests per second.',
        correction: 'Each user produces one request per cycle of response time plus think time. Users and rate are related by that cycle length.',
      },
      {
        claim: 'A closed-model load test applies constant pressure regardless of how the system behaves.',
        correction: 'Users wait for responses, so slower responses automatically reduce the request rate.',
      },
    ],
    modelAnswer:
      'Each user does one request every 2 seconds, 200 milliseconds of response plus 1.8 seconds of think time, so half a request per second. For 1,500 requests per second I need 3,000 users. That is Little\'s law: users equal throughput times the response time plus think time. I would also point out that this closed model backs off when the API slows down: at a one-second response time the same users only produce about 1,070 requests per second, so for internet traffic I would rather drive an open model with a fixed arrival rate.',
    followUps: [
      {
        prompt: 'In an open-model test at 1,500 arrivals per second, response time rises from 200 ms to 2 s. How many requests are in flight, and what does that mean for the system?',
        difficulty: 'intermediate',
        keyPoints: [
          'Little\'s law: in-flight requests = arrival rate × response time',
          'At 200 ms: 1,500 × 0.2 = 300 concurrent requests; at 2 s: 1,500 × 2 = 3,000',
          'Ten times the concurrency means ten times the threads, connections and memory in use, which can push the system further into overload',
          'Hence timeouts, bounded queues and load shedding to stop the spiral',
        ],
      },
    ],
    prerequisites: ['Little\'s law', 'Load testing basics'],
    versions: [],
    references: [
      { title: 'Grafana k6 documentation: Open and closed models', url: 'https://grafana.com/docs/k6/latest/using-k6/scenarios/concepts/open-vs-closed/', kind: 'official' },
      { title: 'The Art of Computer Systems Performance Analysis (Raj Jain)', kind: 'book', locator: 'Chapter 33, Operational Laws (interactive response time law)' },
    ],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'testing-async-008',
    tags: ['microbenchmarks', 'jmh', 'performance-regression', 'jit', 'dead-code-elimination'],
    difficulty: 'advanced',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Reviewing a hand-written benchmark used as a CI gate',
    prompt:
      'To catch performance regressions, a team added the benchmark in the exhibit to CI. The build fails if "ns per parse" is more than 5% higher than in the previous build. The CI agents are shared virtual machines.\n\nWhich criticisms are valid? Select all that apply.',
    exhibits: [
      {
        id: 'benchmark',
        kind: 'code',
        language: 'java',
        title: 'ParserBenchmark.java',
        code: code`
          public class ParserBenchmark {

              public static void main(String[] args) throws IOException {
                  String json = Files.readString(Path.of("order.json"));
                  OrderParser parser = new OrderParser();

                  long start = System.nanoTime();
                  for (int i = 0; i < 1_000; i++) {
                      parser.parse(json);
                  }
                  long elapsed = System.nanoTime() - start;

                  System.out.println("ns per parse: " + elapsed / 1_000);
              }
          }
        `,
      },
    ],
    options: [
      {
        id: 'warmup',
        text: 'There is no warm-up, so much of the time is spent before the JIT compiler has optimised `parse` and the number is not a steady-state figure.',
        rationale:
          'Correct. The number mixes interpretation, profiling and compilation. A thousand calls in a fresh JVM fall largely in the interpreted and early-compiled phases. The result depends on compilation timing more than on the parser.',
      },
      {
        id: 'dead-code',
        text: 'The result of `parse` is discarded, so the JIT may remove work whose result is never used.',
        rationale:
          'Correct. Dead-code elimination is a standard microbenchmark pitfall. JMH avoids it by returning the value from the benchmark method or consuming it with a `Blackhole`.',
      },
      {
        id: 'noise',
        text: 'One run on a shared machine is a single sample with unknown variance, so a 5% threshold flags noise and can miss real regressions.',
        rationale:
          'Correct. Without several forks and iterations and an error estimate, there is no way to tell a 5% change from run-to-run variation, which on shared virtual machines often exceeds 5%.',
      },
      {
        id: 'nanotime',
        text: '`System.nanoTime()` returns wall-clock time with about one millisecond of resolution, so `System.currentTimeMillis()` is the more precise timer for measuring elapsed time.',
        rationale:
          'Reversed. The `System.nanoTime` Javadoc says it can only be used to measure elapsed time, is not related to any notion of wall-clock time, and has a resolution at least as good as `currentTimeMillis()`. `currentTimeMillis` is wall-clock time, whose granularity may be tens of milliseconds on some operating systems.',
      },
      {
        id: 'same-jvm',
        text: 'The benchmark should run inside the same JVM as the unit tests, so that classes are already loaded and the JIT has already compiled the shared code paths.',
        rationale:
          'The JMH forking sample explains that profile data gathered by other code in the same JVM carries over and can mix into the measurement. That would make the result depend on which other code ran first, including the profile the JIT collected from it. JMH forks a fresh JVM per trial precisely to isolate measurements.',
      },
      {
        id: 'integer-division',
        text: 'Integer division by 1,000 makes the result meaningless: `long` division rounds the figure to whole microseconds, so the elapsed time must be converted to `double` first.',
        rationale: 'The divisor is the loop count, not a unit conversion. Integer division rounds toward zero (JLS 15.17.2), so the figure is truncated to a whole nanosecond and loses less than one nanosecond per operation, which is irrelevant compared with the other problems.',
      },
    ],
    answer: ['warmup', 'dead-code', 'noise'],
    explanation:
      'Measuring Java code with a timing loop runs into the JVM\'s adaptive optimisation.\n\n- **Warm-up.** Code starts interpreted, gets profiled, is compiled by C1 and later by C2 with optimisations based on the profile. The first thousand calls of `parse` measure mostly that transition. JMH runs warm-up iterations before measurement iterations.\n- **Dead-code elimination and constant folding.** If the JIT can prove that a result is unused, it may skip computing parts of it. JMH\'s `Blackhole` and returned values make results observably used.\n- **Statistics.** Performance varies between runs because of JIT decisions, memory layout, CPU frequency scaling and neighbours on a shared host. JMH runs several forks (fresh JVMs) and iterations and reports a mean with a confidence interval. A regression gate must compare distributions with a threshold larger than the measured noise, ideally on dedicated hardware.\n\nThe three distractors are wrong: `nanoTime` is the right timer, sharing a JVM with other code makes results depend on that code, and integer truncation is negligible here.',
    productionImplications:
      'Use JMH for microbenchmarks, run them on dedicated or at least consistent hardware, and gate on changes that clearly exceed the measured error, or report trends instead of failing builds. For end-to-end performance regressions, a short load test with fixed rate and fixed data often gives more meaningful signals than microbenchmarks. Always record the JVM version and flags with results, because a JDK upgrade changes the baseline.',
    misconceptions: [
      {
        claim: 'Running the code many times in a loop and dividing gives the cost per call.',
        correction: 'It gives the average over warm-up, compilation and possibly optimised-away work. Steady-state cost needs warm-up, result consumption and repeated forks.',
      },
      {
        claim: 'A benchmark that ran in CI once is a reliable baseline.',
        correction: 'A single sample says nothing about variance. Without an error estimate, a 5% difference cannot be interpreted.',
      },
    ],
    modelAnswer:
      'Three of these are real. There is no warm-up, so a thousand calls in a fresh JVM mostly measure interpretation and JIT compilation. The parse result is thrown away, so the JIT may eliminate work, which JMH prevents with Blackhole or by returning the value. And one sample on a shared VM has unknown variance, so a 5% gate will fire on noise. The others are wrong: nanoTime is the correct monotonic timer, running inside the test JVM would pollute the profile, and integer division loses under a nanosecond. I would rewrite it in JMH with forks, warm-up and error bars, and gate only on changes well beyond the noise.',
    followUps: [
      {
        prompt: 'The JMH version reports 412 ± 38 ns/op on one build and 431 ± 41 ns/op on the next. Should the build fail?',
        difficulty: 'advanced',
        keyPoints: [
          'The difference of 19 ns is well inside the overlapping error intervals, so it is not evidence of a regression',
          'A gate needs a threshold based on measured variance, or a statistical comparison of samples from both versions',
          'Run baseline and candidate on the same machine in the same job to cancel environmental drift',
          'Track trends over many builds; small regressions accumulate and show up as a slope',
        ],
      },
    ],
    prerequisites: ['JIT compilation', 'Basic statistics'],
    versions: [],
    references: [
      { title: 'OpenJDK JMH (Java Microbenchmark Harness)', url: 'https://github.com/openjdk/jmh', kind: 'official' },
      { title: 'JMH sample: dead code elimination (JMHSample_08_DeadCode)', url: 'https://github.com/openjdk/jmh/blob/master/jmh-samples/src/main/java/org/openjdk/jmh/samples/JMHSample_08_DeadCode.java', kind: 'official' },
      { title: 'Aleksey Shipilev: Nanotrusting the Nanotime', url: 'https://shipilev.net/blog/2014/nanotrusting-nanotime/', kind: 'article' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07', fingerprint: 'c294f34e0fe0d2a5', limitations: 'Options reworded to remove answer cues on 2026-12-07; new distractors checked against the System.nanoTime Javadoc, JLS 15.17.2 and the JMH forking sample.' },
  },
  {
    id: 'testing-async-009',
    tags: ['flaky-tests', 'quarantine', 'ci-reliability', 'engineering-leadership', 'test-ownership'],
    difficulty: 'expert',
    format: 'open-ended',
    interaction: 'open',
    title: 'Leading the clean-up of a flaky monorepo build',
    prompt:
      'In a monorepo with about 40,000 tests and 150 engineers, 28% of main-branch CI runs fail and then pass on retry without any code change. Engineers rerun pipelines by habit, and a real regression recently shipped because its failing test was assumed to be flaky.\n\nYou are asked to lead the fix. What do you do, in which order, and how do you measure progress?',
    rubric: [
      { id: 'measure', text: 'Starts by measuring flakiness per test from CI history (different results on the same commit) and ranks tests by impact', weight: 3, level: 'must' },
      { id: 'quarantine', text: 'Introduces quarantine: flaky tests leave the blocking path but keep running and reporting, each with an owner and a deadline', weight: 3, level: 'must' },
      { id: 'root-causes', text: 'Classifies root causes (order dependence, timing and sleeps, unsynchronised async code, external dependencies, shared resources, time and randomness, infrastructure) and fixes them by class', weight: 2, level: 'senior' },
      { id: 'retries', text: 'Uses retries only to detect flakiness, marking pass-on-retry as flaky rather than green, and avoids blanket retries that hide regressions', weight: 2, level: 'senior' },
      { id: 'prevention', text: 'Prevents new flakiness: new or changed tests run repeatedly before merge, ownership routing, team-level flakiness budgets', weight: 2, level: 'staff' },
      { id: 'metrics', text: 'Defines progress metrics: share of runs with a flaky failure, time to quarantine and to fix, quarantine size, and trust signals such as rerun rates', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Blanket automatic retries of every failing test',
      'Deleting flaky tests without anyone deciding what coverage is lost',
      'Treating flakiness purely as an infrastructure problem',
      'Quarantining tests with no owner or deadline',
    ],
    explanation:
      'A strong answer treats flakiness as a reliability problem with data, policy and ownership.\n\n1. **Measure.** CI history shows which tests produced different results on the same commit. Ranking tests by how many builds they break gives the first targets.\n2. **Restore the signal quickly.** Quarantine the worst tests: they still run and report, but do not block merges. Each gets an owner (from code ownership) and a deadline; at the deadline it is fixed or deliberately deleted. Main-branch failures then mean something again, which is what lets people stop rerunning.\n3. **Fix by root cause.** Common classes: order dependence and leaked state; fixed sleeps and tight timeouts; asynchronous code without proper synchronisation; real network or third-party dependencies; shared ports, files or databases; reliance on time, time zones or randomness; and infrastructure failures (runner out of memory, image pulls), which must be counted separately from test failures.\n4. **Use retries carefully.** One automatic retry can classify a failure as flaky, but a pass on retry must be recorded as flaky, not as green, or regressions with intermittent symptoms disappear.\n5. **Prevent regressions.** Run new or modified tests many times in a pre-merge job, give teams a flakiness budget, and show per-team numbers.\n\nMetrics: percentage of main-branch runs with a flaky failure (target in low single digits), median time from first flaky signal to quarantine and to fix, quarantine size and age, and rerun rate as a proxy for trust.',
    productionImplications:
      'A flaky suite costs more than CI minutes: it trains engineers to ignore red builds, which is how the regression in this scenario shipped. Some flaky tests reveal real races in production code, so quarantine must not mean "ignore". Communicate the policy clearly, because quarantine and deletion touch team ownership, and report progress regularly to keep management support for the fix-it work.',
    misconceptions: [
      {
        claim: 'Automatic retries solve flaky tests.',
        correction: 'They hide the symptom, including real intermittent bugs. Retries are useful only as a detection mechanism whose results are tracked.',
      },
      {
        claim: 'Flaky tests are a test problem, not a product problem.',
        correction: 'A meaningful share point at real concurrency or timing defects in the code under test, which users will eventually hit.',
      },
    ],
    modelAnswer:
      'First I would get data: from CI history, which tests flip on the same commit, ranked by how many builds they break, so the first targets are clear. Then I would restore trust in red builds by quarantining the worst offenders: they keep running and reporting, but do not block, and each has an owning team and a deadline to fix or consciously delete. In parallel I would group root causes, such as order dependence, sleeps, unsynchronised async code, external calls, shared resources, and infrastructure failures counted separately, and fix them by class, often with shared test utilities. Retries would only detect flakiness: a pass on retry is recorded as flaky. To stop new flakiness, changed tests run many times before merge and teams see their own numbers. I would track the share of main runs with flaky failures, time to quarantine and fix, quarantine size and the rerun rate.',
    followUps: [
      {
        prompt: 'A test fails one run in fifty and passes on retry. How do you decide whether the test or the production code is at fault?',
        difficulty: 'advanced',
        keyPoints: [
          'Reproduce under stress: run it thousands of times, in parallel, with CPU contention or randomised scheduling',
          'Inspect the failure: is the failing state possible in production (lost update, wrong event order), or only an artefact of the test (sleep too short, shared fixture)?',
          'Check whether the production code makes assumptions about timing or ordering that are not guaranteed',
          'If the code is at fault, fix it and keep the test; if the test is at fault, fix its synchronisation or isolation',
        ],
        modelAnswer:
          'I would first make it reproducible by running it thousands of times under contention, then look at what actually differs in the failing runs. If the failing state could happen in production, such as two events processed out of order or an update lost, the test has found a real bug and stays. If it is a test artefact, like a sleep that is too short or a shared fixture, I fix the test\'s synchronisation or isolation. Many flaky tests turn out to be the first.',
      },
      {
        prompt: 'Three months later, 600 tests are in quarantine and nobody is fixing them. What do you change?',
        difficulty: 'expert',
        keyPoints: [
          'Make the cost visible per team: quarantine counts and ages in team dashboards and planning',
          'Enforce deadlines: at expiry, the owning team must fix, delete with an explicit decision, or justify an extension',
          'Cap quarantine per team, with consequences such as blocking new quarantines or requiring fix-it time',
          'Look for systemic causes, such as one flaky shared fixture behind hundreds of tests, and fund platform work for them',
        ],
        modelAnswer:
          'Quarantine without pressure becomes a graveyard. I would make it visible per team and put it in planning, enforce the deadlines so each test is fixed or deleted by an explicit decision, and cap how many quarantined tests a team may hold. I would also look at the 600 for shared causes, because often one bad fixture or test container setup is behind a large share, and that is platform work worth funding centrally.',
      },
    ],
    prerequisites: ['Continuous integration', 'Test isolation', 'Asynchronous testing'],
    versions: [],
    references: [
      { title: 'Martin Fowler: Eradicating Non-Determinism in Tests', url: 'https://martinfowler.com/articles/nonDeterminism.html', kind: 'article', locator: 'Quarantine; Lack of Isolation; Asynchronous Behavior; Remote Services; Time' },
      { title: 'Software Engineering at Google (Winters, Manshreck, Wright)', kind: 'book', locator: 'Chapter 14, Larger Testing: Why Not Have Larger Tests?; Driving out flakiness' },
    ],
    estimatedSeconds: 900,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references', 'explanation', 'rubric'],
      limitations:
        'Quarantine, isolation, async and time causes checked against Fowler and Software Engineering at Google ch. 14. The Google Testing Blog article was removed: its body could not be read. Rollout steps, metrics targets and the retry policy are judgement.',
      fingerprint: 'cfa74d132fd45dfe',
    },
  },
])
