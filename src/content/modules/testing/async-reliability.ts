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
])
