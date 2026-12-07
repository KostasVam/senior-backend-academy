# Batch 8: Testing, SRE and Technical Leadership

Date: 2026-12-07. Items: 9 primers, 13 open questions.

Method: every technical claim was read against the section named below. Pages were fetched once and reused across items. Documentation was read in its current online version; each claim states the version it holds for. The testing and SRE items contain no code exhibit, so they carry `method: 'docs'`. Claims that could be run (the allocation properties and the overflow in `testing-strategy-008`, arithmetic in the SRE primers) were run in scratch folders outside the repository and are recorded here as executed evidence, not as a `compiled` or `executed` check. The leadership items are behavioural guidance: they carry `method: 'reasoning'` unless they also rest on documented claims. Reviewer: a model (`second-model`); no human has checked this batch.

## Sources

| # | Source | Section | Version |
|---|---|---|---|
| S1 | Prometheus docs: Instrumentation practices, Histograms and summaries, Metric types, Pushing metrics, Overview (https://prometheus.io/docs/practices/instrumentation/, .../practices/histograms/, .../concepts/metric_types/, .../practices/pushing/, .../introduction/overview/) | "Do not overuse labels"; "Batch jobs"; "Counter vs. gauge, summary vs. histogram"; aggregating histograms, "cannot aggregate quantiles" for summaries; counter, gauge, histogram definitions; Pushgateway for service-level batch jobs and loss of the `up` metric; pull model, PromQL, Alertmanager | current docs |
| S2 | W3C Trace Context (https://www.w3.org/TR/trace-context/) | 3.2 `traceparent` (3.2.2.x fields), 3.3 `tracestate` | W3C Recommendation, Level 1 (23 November 2021) |
| S3 | OpenTelemetry docs: What is OpenTelemetry, Traces, Context propagation, Sampling (https://opentelemetry.io/docs/...); Logs specification (https://opentelemetry.io/docs/specs/otel/logs/); Semantic conventions, Messaging spans (https://opentelemetry.io/docs/specs/semconv/messaging/messaging-spans/) | signals, collector, vendor neutrality; spans form a tree; default propagator is W3C Trace Context; tail sampling keeps errors and slow traces; logs carry TraceId and SpanId; messaging "Context Propagation" and "Span Links" | current docs |
| S4 | Site Reliability Engineering (Google): Monitoring Distributed Systems, Service Level Objectives, Embracing Risk, Software Engineering in SRE, Managing Incidents, Effective Troubleshooting, Postmortem Culture, Testing for Reliability, Data Integrity, Eliminating Toil (https://sre.google/sre-book/...) | symptoms versus causes, black-box monitoring, four golden signals, "sense of urgency"; SLI, SLO, SLA, internal SLO tighter than the SLA; 100 percent is the wrong target; capacity planning, N+1 mentioned; incident roles; "Stopping the bleeding"; "What touched it last"; blameless postmortems; "Testing Disaster", "Production Tests"; "Knowing That Data Recovery Will Work"; toil below 50 percent | online edition |
| S5 | The Site Reliability Workbook: Implementing SLOs, Alerting on SLOs, Incident Response, Data Processing Pipelines (https://sre.google/workbook/...) | SLI as good events over valid events, error budget is 100 percent minus the SLO, load balancer measurement, error budget policy; burn rate, multiwindow multi-burn-rate table (14.4 over 1 hour and 5 minutes pages, 1 over 3 days and 6 hours opens a ticket); "prioritize mitigation above all else"; pipeline SLOs: freshness, correctness, coverage, end-to-end measurement | online edition |
| S6 | Brendan Gregg, The USE Method (https://www.brendangregg.com/usemethod.html); Tom Wilkie, The RED Method (https://grafana.com/blog/the-red-method-how-to-instrument-your-services/) | definitions of utilisation, saturation, errors; rate, errors, duration | current pages |
| S7 | Principles of Chaos Engineering (https://principlesofchaos.org/) | steady-state hypothesis, minimise blast radius | current page |
| S8 | AWS Well-Architected Framework, Reliability Pillar (docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/...): Disaster Recovery objectives; REL13-BP03; REL09-BP02; REL09-BP04; AWS Backup Vault Lock (docs.aws.amazon.com/aws-backup/latest/devguide/vault-lock.html) | RTO and RPO definitions; test failover regularly; "Not implementing immutability" and "Using the same security domain" as anti-patterns; periodic test restore; WORM vault lock | pages state they are historical reference |
| S9 | PostgreSQL 17 docs: warm-standby (26.2, 26.2.5, 26.2.8), pg_rewind, continuous-archiving (25.3), transaction-iso (13.2.1 to 13.2.3), explicit-locking (13.3.2, 13.3.4), sql-select (The Locking Clause), runtime-config-client (19.11.1 `lock_timeout`), sql-set-constraints | asynchronous replication can lose unshipped transactions, streaming lag, synchronous commit waits at least a round trip and ties availability to the standby; pg_rewind resynchronises a diverged old primary and needs `wal_log_hints` or checksums; PITR needs base backup plus continuous WAL archive; read committed re-evaluates `WHERE` after a concurrent commit and allows a read-then-write lost update; `FOR UPDATE` blocks writers; deadlocks abort one transaction, consistent lock order avoids them; `SKIP LOCKED` for queue-like tables; deferrable constraints are checked at commit | PostgreSQL 17 |
| S10 | Apache Kafka 4.2 documentation, Design, Message Delivery Semantics (https://kafka.apache.org/42/design/design/) | at-least-once default; transactions give exactly-once within Kafka (since 0.11.0.0); exactly-once to an external system needs the destination to cooperate, for example offsets stored with the output | Kafka 4.2 docs (older version banner) |
| S11 | Fowler: Practical Test Pyramid, Mocks Aren't Stubs, Test Coverage, Test Driven Development, Eradicating Non-Determinism in Tests, Strangler Fig Application, Event Sourcing (https://martinfowler.com/...) | pyramid layers, ice-cream cone; dummy, fake, stub, spy, mock definitions; coverage finds untested code, not test quality; red, green, refactor; quarantine with a limit, isolation, async, time, resource leaks; strangler fig; event sourcing capabilities and drawbacks | articles as published |
| S12 | PIT (https://pitest.org/); jqwik User Guide 1.10.2 (https://jqwik.net/docs/current/user-guide.html); Hypothesis reference, API (https://hypothesis.readthedocs.io/en/latest/reference/api.html); Cucumber BDD and Gherkin reference (https://cucumber.io/docs/bdd/, .../gherkin/reference/); Spock primer (https://spockframework.org/spock/docs/2.3/spock_primer.html) | mutation killed or lived; shrinking, seed reporting, `afterFailure`; example database, `@seed`, `reproduce_failure`; shared language and Given/When/Then; Specification, blocks, `where` data tables | as listed |
| S13 | JUnit user guide 5.11.4, 2.1 Annotations (https://docs.junit.org/5.11.4/user-guide/); Mockito 5.14.2 Javadoc `Strictness`, `ArgumentCaptor`; Testcontainers for Java (https://java.testcontainers.org/); WireMock, Simulating faults; Pact docs (https://docs.pact.io/); Awaitility usage (github.com/awaitility/awaitility/wiki/Usage) | `@Test`, `@ParameterizedTest`, `@Nested`, `@BeforeEach`, `@AfterAll`, `@ExtendWith`; `STRICT_STUBS` reports unused stubs; throwaway containers, static `@Container` shared by a class, real database versus H2; delays and `Fault` options; consumer contract, provider verification, "not functional testing of the provider"; polling with timeout | as listed |
| S14 | Spring Framework reference, Testing, Transaction Management (TestContext) and Transaction-bound events (docs.spring.io/spring-framework/reference/...); Spring Boot 4.2 reference, Testing Spring Boot Applications (docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html) | test-managed transactions roll back by default, `@Commit`, `TestTransaction`, flush callout; `@TransactionalEventListener` default `AFTER_COMMIT`; `@WebMvcTest` and `@DataJpaTest` slices, embedded database by default, `replace = NONE` | Spring Framework current, Spring Boot 4.2 |
| S15 | k6 docs: Open and closed models, Test types (https://grafana.com/docs/k6/latest/...); wrk2 README (https://github.com/giltene/wrk2); Software Engineering at Google, ch. 14 Larger Testing (https://abseil.io/resources/swe-book/html/ch14.html) | coordinated omission in the closed model, arrival-rate executors; smoke, load, stress, soak, spike, breakpoint; constant rate and corrected latency; "Why Not Have Larger Tests?", "Driving out flakiness" | current docs, online edition |
| S16 | Jakarta Persistence 3.1 specification (https://jakarta.ee/specifications/persistence/3.1/jakarta-persistence-spec-3.1); Hibernate ORM 6.6 Query Language guide (https://docs.hibernate.org/orm/6.6/querylanguage/html_single/Hibernate_Query_Language.html) | 3.4.1 Optimistic Locking, 3.4.2 Version Attributes, 4.10 Bulk Update and Delete ("bypassing optimistic locking checks"); 1.5.1 Update statements (`update versioned`) | Jakarta Persistence 3.1, Hibernate 6.6 |
| S17 | Nygard, Documenting Architecture Decisions (https://www.cognitect.com/blog/2011/11/15/documenting-architecture-decisions); Richardson, Transactional outbox (https://microservices.io/patterns/data/transactional-outbox.html) | ADR parts: title, context, decision, status, consequences; outbox written in the same transaction, relay may publish more than once | articles as published |
| S18 | Book chapter titles: O'Reilly listings for The Staff Engineer's Path (Reilly) and Working Effectively with Legacy Code (Feathers), Wikipedia for The Mythical Man-Month, search-result tables of contents for Getting to Yes and Software Engineering at Google | Reilly ch. 1 to 3, 5 ("Leading Big Projects"), 6 ("Why Have We Stopped?"); Feathers ch. 13; Getting to Yes ch. 2 to 4; SWE at Google ch. 14; Brooks's law (training and communication overhead) | secondary listings; the books were not read |
| S19 | Executed checks in the scratchpad `verify/b8`: `javac Alloc.java`, `java Alloc`; `javac Df.java Alloc.java`, `java Df`; `javac Fl.java`, `java Fl`; `javap java.lang.Math`; `python -I -c` for arithmetic | outputs quoted under the items | JDK 21.0.5, Python 3.11.2 |

Executed outputs referred to below (JDK 21.0.5, `javac` then `java`): `(1L<<62)*2` is `-9223372036854775808`; a naive `amount * weight / total` allocation of `2^62` over weights `[2, 1]` gives `[-3074457345618258601, 1537228672809129302]`; exact largest-remainder allocation (BigInteger, ties to the lower index) gives `[3074457345618258603, 1537228672809129301]`; `allocate(100, [1,1,1])` gives `[34, 33, 33]`. Over 200,000 random cases (amounts from 0 to near `Long.MAX_VALUE`, 1 to 6 weights, some zero) the exact allocation had 0 violations of conservation, of the bound `|part - amount*w/W| < 1` and of "zero weight gets zero", and 0 mismatches when all weights are multiplied by 3. For the divide-first formula `q*w + r*w/W` (q and r the quotient and remainder of amount by total weight W), over 287,590 cases it equalled the exact floor of `amount*w/W` in every case, with no `Math.multiplyExact` exception. `javap java.lang.Math` lists `multiplyExact(long, long)` and `multiplyHigh(long, long)`. Python: `0.001*30*24*60` is `43.199999999999996`; `0.999**3` is `0.997002999`; `9+6+19+8` is `42`.

## Items

### primer:sre/observability
- Claims checked: counters only increase and `rate()` is applied to them, gauges go up and down, histograms bucket observations — Documented, S1 (Counter vs. gauge; Metric types) — confirmed. Pull scraping, series identified by name and labels, PromQL — Documented, S1 Overview — confirmed. Short-lived jobs and the Pushgateway — Documented, S1 Pushing, Batch jobs — corrected (the primer said short-lived jobs "need a push gateway or a different approach"; it now says Prometheus recommends the Pushgateway mainly for service-level batch jobs). Alertmanager routes alerts, Grafana visualises — Documented, S1 Overview; the primer said Grafana alerts, and the Grafana overview page does not name Prometheus, so the wording was changed — corrected. Cardinality — Documented, S1 "Do not overuse labels" (most metrics should have no labels; per-user labels reach millions of series) — corrected ("creates millions" became "can create millions", with the Prometheus advice). Trace context — Documented, S2 3.2 and S3 Context propagation — corrected (`traceparent` is the HTTP header; for messaging the context is attached to each message and the messaging conventions link consumer spans, S3 Messaging spans). Spans form a tree — Documented, S3 Traces — confirmed. OpenTelemetry is vendor neutral, covers three signals, collector — Documented, S3 — confirmed. RED and USE — Documented, S6 — confirmed. Do not average percentiles — Documented, S1 Histograms ("cannot aggregate quantiles", histogram buckets can be summed) — confirmed and expanded to name summaries. Alert on symptoms, causes for diagnosis; percentiles over averages — Documented, S4 Monitoring Distributed Systems — confirmed. Tail-based sampling can keep errors and slow traces — Documented, S3 Sampling — confirmed. Logs carry trace and span IDs — Documented, S3 Logs spec.
- Judgement and guidance reviewed: structured JSON logging, pitfalls and interview angle read for balance.
- Code: none.
- Changes: tracing bullet, Prometheus bullet, cardinality bullet, percentile bullet.
- Not verified: "structured (JSON)" logging as a practice, and the dashboard advice, are guidance.
- Review record: reviewed, method docs, checks claims and versions.

### primer:sre/reliability-targets
- Claims checked: SLI, SLO, SLA, SLA looser than the internal SLO, do not pick targets from current performance — Documented, S4 Service Level Objectives — confirmed. 100 percent is the wrong target — Documented, S4 Embracing Risk — confirmed. SLI as good over valid events, budget is 100 percent minus SLO, measured at the load balancer, a policy for a spent budget — Documented, S5 Implementing SLOs — confirmed. 99.9 percent over 30 days is about 43 minutes — Executed, S19 (43.2 minutes). Burn-rate alerting with several windows, fast burn pages and slow burn opens a ticket — Documented, S5 Alerting on SLOs — confirmed. Alert fatigue, urgent and actionable pages — Documented, S4 Monitoring Distributed Systems — confirmed. Capacity planning from forecasts and load measurement; N+1 — Documented, S4 Software Engineering in SRE (demand forecasting, load testing; N+1 appears only as an example of redundancy) — corrected (headroom for loss of a node or zone is now stated as planned redundancy such as N+1 and the word "headroom" no longer implies a source). Chaos engineering — Documented, S7 (steady-state hypothesis, minimise blast radius) — corrected ("abort condition" is not in the principles; now "a way to stop the experiment"). Serial dependencies multiply — arithmetic, Executed, S19 (0.999 cubed is 0.997) — confirmed, the figure was added.
- Judgement and guidance reviewed: pitfalls (budget as a quota or stick), interview angle read for balance.
- Code: none.
- Changes: capacity-planning bullet, chaos bullet, dependency maths.
- Not verified: the practice of reviewing the alert list after incidents; the claim that autoscaling does not remove the need to know a dependency's limit (reasoning).
- Review record: reviewed, method docs, checks claims and versions.

### primer:sre/incident-recovery
- Claims checked: incident roles — Documented, S4 Managing Incidents (commander holds the picture and delegates, operations is the group that modifies the system, communications sends periodic updates) — corrected ("the commander does not debug" is not stated; "fixed cadence" is not stated). Mitigate before diagnosing — Documented, S4 Effective Troubleshooting ("Stopping the bleeding should be your first priority") and S5 Incident Response — confirmed. Recent changes — Documented, S4 "What touched it last" — corrected ("most likely cause" became "a productive place to start"). Five whys — S4 Effective Troubleshooting footnote (a similar technique) — confirmed as a technique. Blameless postmortem — Documented, S4 Postmortem Culture — confirmed; the source lists impact, mitigation, root causes and follow-up actions and does not require an owner or date, so that part is now stated as practice — corrected. RPO and RTO — Documented, S8 DR objectives — confirmed. Test restores — Documented, S8 REL09-BP04 and S4 Data Integrity — confirmed. Immutable copies in a separate security domain — Documented, S8 REL09-BP02 — corrected ("separate account and region" had no source for the region). Point-in-time recovery needs continuous log archiving — Documented, S9 25.3 — confirmed. Heap dumps — Documented, `jcmd` manual (JDK 21, GC.heap_dump "High" impact, full GC by default) — corrected ("avoid attaching tools that pause a loaded process" replaced).
- Judgement and guidance reviewed: runbook advice, pitfalls, interview angle.
- Code: none.
- Changes: roles bullet, recent-changes wording, postmortem contents, backup copies, production-debugging bullet.
- Not verified: "replication copies a bad delete to every copy" (reasoning from asynchronous replay, not a quoted source); the runbook advice.
- Review record: reviewed, method docs, checks claims and versions.

### primer:testing/strategy-design
- Claims checked: pyramid, cost and fragility rise with level, ice-cream cone — Documented, S11 Practical Test Pyramid — confirmed. Stub, mock, fake, spy, dummy — Documented, S11 Mocks Aren't Stubs — corrected (a spy is "a stub that also records how it was called"; "on a real object" was Mockito's usage, not the definition). TDD cycle — Documented, S11 — confirmed. BDD — Documented, S12 Cucumber BDD and Gherkin — corrected (shared language built from examples; Given, When, Then are Gherkin steps). Property-based shrinking — Documented, S12 jqwik and Hypothesis — confirmed. Mutation testing, survivors — Documented, S12 PIT ("lived") — confirmed. Coverage shows what executed — Documented, S11 Test Coverage, S12 PIT — confirmed. Code review — corrected ("Code review is a testing practice" is not what the Google review standard says; now "complements testing").
- Judgement and guidance reviewed: over-mocking, level choice, pitfalls, interview angle.
- Code: none.
- Changes: spy definition, BDD sentence, code-review bullet.
- Not verified: "prefer fakes for stateful collaborators" is advice.
- Review record: reviewed, method docs, checks claims and versions.

### primer:testing/integration-contracts
- Claims checked: Testcontainers starts throwaway containers, reuse across a class — Documented, S13 (static `@Container`) — confirmed. Real engine versus H2 — Documented, S13 Testcontainers databases ("100% database compatibility", H2 faster) — corrected ("dialect, locking, JSON and index behaviour differ" became "can differ", and the list is now said to be possible differences). JUnit 5 annotations — Documented, S13 2.1 — confirmed. Mockito strict stubs and `ArgumentCaptor` — Documented, S13 — confirmed. Spock — Documented, S12 — confirmed. WireMock delays and faults — Documented, S13 — confirmed. Consumer-driven contracts with Pact — Documented, S13 Pact "How Pact works" and "What Pact is not" — confirmed. Rolled-back test transactions hide commit-time behaviour — Documented, S14 (rollback by default, flush callout), S9 sql-set-constraints (deferred constraints checked at commit), S14 transaction events (`AFTER_COMMIT`) — confirmed and made precise. Slice tests — Documented, S14 Boot docs — confirmed; `@DataJpaTest` uses an embedded database by default — Documented, S14 — added.
- Judgement and guidance reviewed: pitfalls, interview angle, placement of contract tests.
- Code: none.
- Changes: H2 wording, strict stubs, transaction bullet, slice-test bullet.
- Not verified: ownership of contract tests in a pipeline is judgement.
- Review record: reviewed, method docs, checks claims and versions.

### primer:testing/async-reliability
- Claims checked: wait on a condition rather than sleep — Documented, S13 Awaitility; S11 Non-Determinism (fixed sleeps are slow or unreliable); S15 SWE at Google ch. 14 — confirmed. Inject a clock — Documented, S11 (Time) — confirmed. At-least-once consumer, idempotency — Documented, S10 — confirmed. Flaky tests, causes, quarantine — Documented, S11 — confirmed. Load, stress, soak, spike — Documented, S15 k6 test types — corrected (soak "at typical load", "problems such as leaks"). Coordinated omission and open model — Documented, S15 k6 and wrk2 — confirmed, with the tools named. Characterization and golden-file tests — Documented, S18 Feathers ch. 13 (title) — confirmed.
- Judgement and guidance reviewed: dead-letter, back-off and rebalance test advice; regression gates.
- Code: none.
- Changes: soak and open-model wording.
- Not verified: "retrying until green hides real race conditions" and the dead-letter and rebalance tests are practice guidance.
- Review record: reviewed, method docs, checks claims and versions.

### primer:leadership/ownership-decisions
- Claims checked: ADR captures context, decision and consequences — Documented, S17 Nygard (also status) — confirmed. Remaining content (reversible versus irreversible decisions, build versus buy, risk responses, estimation, prioritisation, technical debt) — Judgement.
- Judgement and guidance reviewed: all key points, pitfalls and interview angle read for balance and consistency; no change.
- Code: none.
- Changes: none.
- Not verified: no source was checked for the decision frameworks.
- Review record: reviewed, method reasoning, checks explanation; limitations state it is guidance.

### primer:leadership/collaboration-influence
- Claims checked: none documented; the content is interview guidance and judgement (mentoring, review feedback, disagree and commit, influence).
- Judgement and guidance reviewed: read for balance and consistency; no change.
- Code: none.
- Changes: none.
- Not verified: no source checked.
- Review record: reviewed, method reasoning, checks explanation; limitations state it is guidance.

### primer:leadership/delivery-incidents
- Claims checked: strangling a legacy system gradually, and the cost of rewrites — Documented, S11 Strangler Fig — confirmed. Characterization tests — Documented, S18 Feathers ch. 13 — confirmed. Blameless review — Documented, S4 Postmortem Culture — confirmed. STAR, migration and impact advice — Judgement.
- Judgement and guidance reviewed: pitfalls and interview angle.
- Code: none.
- Changes: none.
- Not verified: STAR structure and the migration steps are guidance.
- Review record: reviewed, method reasoning, checks explanation and claims.

### leadership-collab-005
- Claims checked: none documented; behavioural guidance. References: Getting to Yes ch. 3 "Focus on Interests, Not Positions" and Staff Engineer's Path ch. 5 "Leading Big Projects" — titles confirmed, S18.
- Judgement and guidance reviewed: rubric, red flags, follow-ups and model answer read for balance; the story and numbers are fictional.
- Code: none.
- Changes: none.
- Not verified: how closely the chapters support each point.
- Review record: reviewed, method reasoning, checks explanation, rubric, references.

### leadership-collab-006
- Claims checked: none documented. References: Reilly ch. 6 "Why Have We Stopped?" and Getting to Yes ch. 4 "Invent Options for Mutual Gain" — titles confirmed, S18.
- Judgement and guidance reviewed: rubric, red flags, follow-ups (contribution to another team's code, build-your-own) read for balance.
- Code: none.
- Changes: none.
- Not verified: chapter content.
- Review record: reviewed, method reasoning, checks explanation, rubric, references.

### leadership-collab-007
- Claims checked: none documented. The SRE book Embracing Risk chapter is read (cost of reliability, error budgets), S4.
- Judgement and guidance reviewed: rubric, follow-ups on false precision and an overruling executive.
- Code: none.
- Changes: removed the Reilly chapter 3 reference, which was not shown to support communicating trade-offs.
- Not verified: none left in the text.
- Review record: reviewed, method reasoning, checks explanation, rubric, references.

### leadership-delivery-005
- Claims checked: a rewrite has to rediscover undocumented behaviour; the strangler approach — Documented, S11 Strangler Fig — confirmed. Characterization tests record current behaviour — S18 Feathers ch. 13 title; the term is standard — confirmed.
- Judgement and guidance reviewed: rubric, follow-ups (hidden bug found by tests, rewrite question).
- Code: none.
- Changes: none.
- Not verified: Feathers' text was not read, only the chapter title.
- Review record: reviewed, method docs, checks claims, references, explanation, rubric.

### leadership-delivery-006
- Claims checked: Brooks's law, that adding people to a late project makes it later because of training and communication — Documented, S18 (Wikipedia on The Mythical Man-Month; chapter 2 title from a listing) — confirmed. Reilly ch. 6 title — S18.
- Judgement and guidance reviewed: re-estimation, scope, overtime and communication advice; follow-ups.
- Code: none.
- Changes: none.
- Not verified: the book itself; the chapter number of Brooks's essay comes from a listing.
- Review record: reviewed, method docs, checks claims, references, explanation, rubric.

### leadership-ownership-005
- Claims checked: ADR format and blameless postmortem principles — Documented, S17, S4 — confirmed. Sunk cost reasoning — general reasoning.
- Judgement and guidance reviewed: rubric, model answer and follow-ups; the document-database story is fictional.
- Code: none.
- Changes: none.
- Not verified: no source for the sunk-cost framing.
- Review record: reviewed, method reasoning, checks explanation, rubric, references.

### leadership-ownership-006
- Claims checked: toil definition and the 50 percent goal — Documented, S4 Eliminating Toil, ch. 5 — confirmed. Reilly ch. 4 "Finite Time" — title from listings, chapter number by order.
- Judgement and guidance reviewed: the plan (guard first, interim restriction, then launch), communication and the capacity reserve are judgement and read for balance; the scenario offers alternatives.
- Code: none.
- Changes: none.
- Not verified: the proportion of capacity to reserve is not sourced.
- Review record: reviewed, method reasoning, checks explanation, rubric, references.

### leadership-ownership-007
- Claims checked: event sourcing gives temporal queries and rebuilds, and costs snapshots, eventual consistency and awkward code changes — Documented, S11 Event Sourcing — corrected ("event schema evolution" is not in the article; now "replaying old events through changed code and rules"). ADR contents — Documented, S17 — confirmed. Transactional outbox, relay may publish more than once — Documented, S17 — added with the idempotency consequence. An append-only ledger gives a complete history — reasoning, stated in the item as a design property.
- Judgement and guidance reviewed: the decision process, criteria, middle path and follow-ups on disengagement and voting.
- Code: none.
- Changes: event-sourcing cost wording; outbox idempotency note; replaced the Reilly chapter 3 reference with the outbox article.
- Not verified: the comparison of the two ledger designs for a bank is judgement.
- Review record: reviewed, method docs, checks claims, references, explanation, rubric.

### sre-incidents-008
- Claims checked: RPO for an asynchronous standby is the lag when the primary is lost — Documented, S9 26.2 and 26.2.5 — confirmed. RTO is the delay between interruption and restoration — Documented, S8 DR objectives — corrected (the item measured RTO from the decision to fail over; it now counts from the interruption, so detection and decision time are included; the 42-minute follow-up arithmetic 9+6+19+8 was run, S19). Synchronous replication adds a round trip and ties commits to the standby — Documented, S9 26.2.8 — confirmed. The old primary is rebuilt or rewound with `pg_rewind` — Documented, S9 pg_rewind — confirmed. Regular failover tests in production, tabletop first — Documented, S8 REL13-BP03 and S4 Testing for Reliability — confirmed. DNS TTL — Documented (AWS Route 53 TTL page: resolvers cache for the TTL, lower it before a change) — wording about caching beyond the TTL softened to "whatever extra delay ... add (to be measured)" — corrected. Version note narrowed from 16 to 18 to 17 (the version read).
- Judgement and guidance reviewed: rubric, redFlags, follow-ups, staged approach.
- Code: none.
- Changes: RTO definition in rubric, explanation and model answer; DNS wording; PostgreSQL version note; reference locators and added AWS references.
- Not verified: fencing of the old primary is not described in the PostgreSQL pages read (the page says only that an isolated primary should fail over to the best candidate); the item treats it as general practice. Client DNS caching beyond the TTL is general knowledge, not a quoted source.
- Review record: reviewed, method docs, checks claims, references, explanation, rubric, versions.

### sre-targets-008
- Claims checked: freshness as a share within a window or the age of the oldest data, completeness as delivered over published, correctness against golden data, end-to-end and independent measurement — Documented, S5 Data Processing Pipelines — confirmed. Burn-rate alerting — S5. Kafka's exactly-once covers Kafka only; for PostgreSQL store the offset with the output or use a unique key — Documented, S10 Message Delivery Semantics — confirmed. Lag summed over partitions hides one stalled partition and offsets advance on skipped records — reasoning from the semantics in S10 — confirmed. The Workbook accepts correctness targets of "a small share incorrect" for some pipelines — Documented, S5 — the item's money stance is now labelled a design judgement — corrected.
- Judgement and guidance reviewed: canary events, the alert design, the stricter completeness position for money, follow-ups on quiet hours and a missed file. The Workbook does not describe probers.
- Code: none.
- Changes: judgement note on money; Kafka reference and version note; locators.
- Not verified: canary events as an end-to-end signal (technique, not documented in the pages read).
- Review record: reviewed, method docs, checks claims, references, explanation, rubric, versions.

### testing-async-009
- Claims checked: quarantine with a cap, isolation, async sleeps, time, remote services, resource leaks as causes — Documented, S11 Non-Determinism — confirmed. Sleeps replaced by polling, timeouts, larger tests are flakier — Documented, S15 SWE at Google ch. 14 — confirmed. Removed: "flakiness is usually concentrated in a small share of tests" (no source read) and "usually a few hundred tests cause most of it".
- Judgement and guidance reviewed: rubric, rollout steps, retry policy, metric targets (low single digits) and follow-ups.
- Code: none.
- Changes: removed the concentration claim; removed the Google Testing Blog reference (its article body could not be read, only the comments); locators added to Fowler and the book.
- Not verified: "a pass on retry must be recorded as flaky" is policy, not documented.
- Review record: reviewed, method docs, checks claims, references, explanation, rubric.

### testing-integration-008
- Claims checked: read committed is the default and a second `UPDATE` waits, then re-evaluates its `WHERE` clause — Documented, S9 13.2.1 — confirmed, and the explanation now says so. Read-then-write loses an update under read committed — Documented, S9 13.2.1 — confirmed. `@Version` causes an optimistic lock exception on conflict; the provider checks the version — Documented, S16 3.4.1 and 3.4.2 — confirmed. JPQL bulk updates bypass the version check — Documented, S16 4.10, S16 Hibernate 1.5.1 (`update versioned`) — confirmed and expanded. `FOR UPDATE` blocks other writers until commit and returns the updated row — Documented, S9 13.3.2 — confirmed. Deadlocks abort one transaction; consistent order avoids them — Documented, S9 13.3.4 — confirmed. `lock_timeout` — Documented, S9 19.11.1 — confirmed. `SKIP LOCKED` for queue-like tables — Documented, S9 The Locking Clause — confirmed. A test-managed transaction rolls back and does not cover other threads — Documented, S14 — corrected ("serialise it" was wrong).
- Judgement and guidance reviewed: the forced-interleaving design and the "remove `@Version` and see it fail" check are testing practice.
- Code: none; no database test was run.
- Changes: explanation of the version check under read committed; `@Transactional` wording; bulk update wording; versions narrowed to PostgreSQL 17 and Hibernate 6.6; references with locators and two additions.
- Not verified: the shape `UPDATE ... SET version = version + 1 WHERE id = ? AND version = ?` was seen only in a search extract of the Hibernate 6.0 guide (`where id = 1 and version = 0`); section 11 of the 6.6 guide could not be read through the fetch tool. Hibernate 7.x not read.
- Review record: reviewed, method docs, checks claims, references, explanation, rubric, versions.

### testing-strategy-008
- Claims checked: `2^62 * 2` overflows `long` — Executed, S19 (`-9223372036854775808`), the naive allocation gives a negative part — confirmed. Conservation, the bound `|part - exact| < 1` and zero weights, with an exact BigInteger reference — Executed, S19 (0 violations in 200,000 cases) — confirmed. Scaling all weights by k changes nothing — Executed (0 mismatches for k = 3 with largest remainder and lower-index tie-break) — corrected: it holds only for a leftover rule that depends on the weight ratios, now stated. `q*w + r*w/W` equals the exact floor of the share — Executed, S19 (0 mismatches in 287,590 cases) — confirmed; the item had said the remaining product "only multiplies small numbers": `r*w` can still overflow for very large weights, so the text now says to check it. My own probe handed leftover units to the first parties and broke the bound (403 violations in 188,833 cases, because a party with an exact share received an extra unit), which shows why the leftover rule must be a stated business rule. `allocate(100, [1,1,1])` is `[34, 33, 33]` — Executed, S19. jqwik reports the seed, shrinks, reruns the last sample first — Documented, S12 jqwik — confirmed; Hypothesis replays saved failures and prints its seed only for unexpected failures — Documented, S12 Hypothesis — corrected (the item said both report the seed). `Math.multiplyExact` and `multiplyHigh` exist in Java 21 — Executed, S19 (`javap`).
- Judgement and guidance reviewed: property selection, PR versus nightly cadence, follow-ups.
- Code: none in the item; the probes were run only for this check. They are not recorded as a `compiled` or `executed` check.
- Changes: metamorphic rubric text and explanation; seed and failure-database wording; overflow fix wording and model answer; reference locators and the Hypothesis URL.
- Not verified: the split between a bounded number of tries in pull requests and a larger nightly run is advice, not a documented rule.
- Review record: reviewed, method docs, checks claims, references, explanation, rubric.

## Unverified

- Book chapter content (Reilly, Feathers, Brooks, Fisher and Ury, Winters et al.): only titles and chapter positions were confirmed, through listings; the books were not read. Reilly's chapter 4 number comes from order. Brooks's chapter number comes from a listing (Wikipedia gives no number).
- The Hibernate `@Version` UPDATE statement shape and exception names (`testing-integration-008`): seen in a search extract of the 6.0 guide; the 6.6 section was not readable.
- Google Testing Blog "Flaky Tests at Google and How We Mitigate Them": the body could not be fetched; the reference was removed from `testing-async-009`.
- Fencing of an old primary and DNS caching beyond the TTL (`sre-incidents-008`): not in the pages read; general practice.
- Practice guidance without a source: structured JSON logging, alert-list review, runbook upkeep, dead-letter and rebalance testing, retry policy for flaky tests, canary events for pipeline freshness, capacity reserve for operational work, leadership frameworks (decision reversibility, build versus buy, risk responses, STAR).
- Prometheus, OpenTelemetry and Grafana pages were read in their current versions; no version-by-version differences were checked.

## Coordinator check

The coordinating reviewer closed the two documentation gaps this batch left.

- **`testing-integration-008`**
  - Read the Hibernate 6.6 User Guide, 11.1 Optimistic locking. Its example SQL is `update Phone set ..., version = 1 where id = 1 and version = 0`. Hibernate therefore binds the new version value; it does not write `version = version + 1`.
  - The explanation now shows `SET version = ? WHERE id = ? AND version = ?`.
  - Read the Jakarta Persistence 3.1 specification, 3.4.5 OptimisticLockException, and the `EntityManager` Javadoc in the same document ("@throws OptimisticLockException if the optimistic version check fails"). This confirms the exception the item names. Both sources are now among the references, and the limitation no longer lists the UPDATE shape as unverified.
- **`sre-incidents-008`**
  - Read PostgreSQL 17, 26.3 Failover. It says the old primary must be told that it is no longer the primary ("STONITH"), to avoid two primaries and data loss. This documents the fencing step.
  - Added the page as a reference and updated the limitation. Client DNS caching beyond the TTL stays worded as something to measure.
- New fingerprints were taken for both items.
- The other corrections were accepted on the evidence recorded above. The leadership items remain `reviewed` as guidance only, with `method: 'reasoning'`.
