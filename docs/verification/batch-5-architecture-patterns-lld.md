# Batch 5: Architecture, DDD, design patterns and low-level design

Date: 2026-12-07. Items: 7 primers, 16 open questions (6 discussion questions and 10 low-level design questions).

Method: claims were read against the sections named below. Pages were fetched once and reused across items. Reviewer: a model (`second-model`); no human has checked this batch. Web pages were read through the fetch tool, which summarises a page against a question, so a quoted phrase is the tool's quotation of the page. PDFs (Evans' DDD Reference, Vernon's aggregate essay, Evans and Fowler's Specifications paper, Fowler's accounting patterns) were converted with `pdftotext` and read from the text. Books were not available: book locators were not checked, and the record says so where a claim rests on a book only.

## Sources

| # | Source | Section | Version |
|---|---|---|---|
| S1 | Spring Boot reference, Aspect-Oriented Programming (https://docs.spring.io/spring-boot/reference/features/aop.html) | "Aspect-Oriented Programming": CGLIB proxies by default, `spring.aop.proxy-target-class=false` for JDK proxies | Spring Boot 4.x docs |
| S2 | Spring Boot 2.0 Migration Guide (https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-2.0-Migration-Guide) | CGLIB default for AOP | read only as a search-result summary |
| S3 | Spring Framework reference, Proxying Mechanisms (https://docs.spring.io/spring-framework/reference/core/aop/proxying.html) | CGLIB Class Proxies; Limits (final classes and methods); Self-Invocation | Spring Framework 7 docs |
| S4 | Spring Boot 3.0 Migration Guide (https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-3.0-Migration-Guide) | Before You Start (latest 2.7.x; Java 17); Jakarta EE; Hibernate 6.1 | Boot 3.0 |
| S5 | Spring Boot 4.0 Migration Guide (https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Migration-Guide) | Before You Start (latest 3.5.x; Java 17) | Boot 4.0 |
| S6 | Spring Framework reference, Bean scopes (https://docs.spring.io/spring-framework/reference/core/beans/factory-scopes.html) | Singleton scope (per container, not per ClassLoader); Request scope (web-aware context); Scoped proxies | current |
| S7 | Spring Framework reference, Using @Autowired (https://docs.spring.io/spring-framework/reference/core/beans/annotation-config/autowired.html) | typed `Map<String, T>` injection keyed by bean name | current |
| S8 | Spring Framework reference, Dependency injection (https://docs.spring.io/spring-framework/reference/core/beans/dependencies/factory-collaborators.html) | constructor-based versus setter-based DI | current |
| S9 | Spring Data Commons reference, Core concepts; Creating repository instances (https://docs.spring.io/spring-data/commons/reference/repositories/) | `Repository` interface; proxies created by a `FactoryBean` | current |
| S10 | Mockito `Mockito` Javadoc 5.14.2 (https://javadoc.io/static/org.mockito/mockito-core/5.14.2/org/mockito/Mockito.html) | `mock(Class)` ("class or interface"); section 39, mocking final types (inline mock maker default since 5.0.0) | Mockito 5 |
| S11 | Fowler, Integration Database (https://martinfowler.com/bliki/IntegrationDatabase.html) | whole article | bliki |
| S12 | Fowler and others, Patterns of Legacy Displacement (https://martinfowler.com/articles/patterns-legacy-displacement/) | Event Interception, Legacy Mimic, Transitional Architecture; big-bang cut-over criticism | article |
| S13 | Fowler, Strangler Fig Application (https://martinfowler.com/bliki/StranglerFigApplication.html) | incremental migration; big-bang rewrite "gone down in flames most of the time"; costs of transitional architecture | bliki |
| S14 | Fowler, Bounded Context (https://martinfowler.com/bliki/BoundedContext.html) | same word, different meaning; contexts and ubiquitous language | bliki |
| S15 | Fowler, Yagni (https://martinfowler.com/bliki/Yagni.html) | costs of presumptive features (build, delay, carry, repair); abstractions "presumed guilty" | bliki |
| S16 | Fowler, CQRS (https://martinfowler.com/bliki/CQRS.html) | separate models; eventual consistency; "very cautious" | bliki |
| S17 | Fowler, Event Sourcing (https://martinfowler.com/eaaDev/EventSourcing.html) | audit, replay, snapshots, temporal queries, difficulties with external systems | article |
| S18 | Fowler, Anemic Domain Model (https://martinfowler.com/bliki/AnemicDomainModel.html) | whole article | bliki |
| S19 | Fowler, PoEAA catalogue: Unit of Work; Repository (https://martinfowler.com/eaaCatalog/) | definitions | catalogue |
| S20 | Evans, Domain-Driven Design Reference, 2015 (https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf) | Entities; Value Objects; Domain Events; Services; Aggregates; Repositories; Context Map and its patterns (Partnership, Shared Kernel, Customer/Supplier, Conformist, Anticorruption Layer, Open Host Service, Published Language, Separate Ways); Core Domain, Generic Subdomains | 2015 |
| S21 | Vernon, Effective Aggregate Design Part II (https://www.dddcommunity.org/wp-content/uploads/files/pdf_articles/Vernon_2011_2.pdf) | Rule: Reference Other Aggregates By Identity; Rule: Use Eventual Consistency Outside the Boundary; Reasons To Break the Rules | 2011 |
| S22 | Martin, The Single Responsibility Principle (https://blog.cleancoder.com/uncle-bob/2014/05/08/SingleReponsibilityPrinciple.html) | one reason to change, one actor | 2014 blog |
| S23 | Martin, The Clean Architecture (https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html) | The Dependency Rule | 2012 blog |
| S24 | Cockburn, Hexagonal Architecture (https://alistair.cockburn.us/hexagonal-architecture/) | intent; ports and adapters | article |
| S25 | Nygard, Documenting Architecture Decisions (https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions) | title, context, decision, status, consequences | 2011 blog |
| S26 | Azure Architecture Center: CQRS; Event Sourcing (https://learn.microsoft.com/en-us/azure/architecture/patterns/cqrs and .../event-sourcing) | CQRS Problems and considerations; Combine Event Sourcing and CQRS; Event Sourcing: Versioning events, Event querying, Personal data and regulatory compliance | updated 2026 |
| S27 | InfoQ and ThoughtWorks Radar on architectural fitness functions (read as web search results) | definition from Building Evolutionary Architectures | secondary; the book was not read |
| S28 | Metz, The Wrong Abstraction (https://sandimetz.com/blog/2016/1/20/the-wrong-abstraction) | "duplication is far cheaper than the wrong abstraction" | 2016 blog |
| S29 | Liskov and Wing, A behavioral notion of subtyping, TOPLAS 1994 | invariants, history constraint, pre- and postconditions | read only as search-result summaries |
| S30 | SQLAlchemy 2.0, Session Basics (https://docs.sqlalchemy.org/en/20/orm/session_basics.html) | identity map; unit of work | 2.0 |
| S31 | Hibernate ORM 6.6 User Guide (https://docs.hibernate.org/orm/current/userguide/html_single/Hibernate_User_Guide.html) | 2.1 Architecture (Session as a Unit of Work, persistence context); 3.4.2 and 3.4.9 (runtime proxies, Byte Buddy) | 6.x |
| S32 | Java SE 21 API: `FilterInputStream`, `Proxy`, `ConcurrentHashMap`, `System.nanoTime`, `CompletableFuture`, `String.hashCode` (https://docs.oracle.com/en/java/javase/21/docs/api/) | class descriptions; `compute`/`computeIfAbsent` (updates may be blocked, `IllegalStateException` on recursive update); `nanoTime` (elapsed time only); `join` (`CompletionException`); `hashCode` formula | Java 21 |
| S33 | Jakarta Servlet 6.0 API, `FilterChain` (https://jakarta.ee/specifications/servlet/6.0/apidocs/jakarta.servlet/jakarta/servlet/FilterChain.html) | `doFilter` | 6.0 |
| S34 | Jakarta Persistence 3.1 specification (https://jakarta.ee/specifications/persistence/3.1/jakarta-persistence-spec-3.1) | 3.4 Locking and Concurrency: 3.4.1, 3.4.2, 3.4.5 (headings only; the body text was truncated by the fetch) | 3.1 |
| S35 | Debezium Oracle connector (https://debezium.io/documentation/reference/stable/connectors/oracle.html) | Adapter Modes (LogMiner is the default; OpenLogReplicator; XStream) | stable |
| S36 | Oracle Database 19c Security Guide, Introduction to Auditing; Reference, UNIFIED_AUDIT_TRAIL (https://docs.oracle.com/en/database/oracle/oracle-database/19/) | What Is Unified Auditing; columns `CLIENT_PROGRAM_NAME`, `USERHOST`, `OS_USERNAME` (no `MODULE` column) | 19c |
| S37 | Resilience4j: Getting started (Spring Boot) and CircuitBreaker (https://resilience4j.readme.io/docs/getting-started-3, .../circuitbreaker) | Aspect order `Retry ( CircuitBreaker ( RateLimiter ( TimeLimiter ( Bulkhead ( Function ) ) ) ) )`; states, half-open permitted calls, all exceptions recorded by default | page has no version number |
| S38 | AWS Builders' Library, Timeouts, retries and backoff with jitter (https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter; the old aws.amazon.com URL redirects here) | Timeouts; Retries and backoff (idempotency, capped backoff, multi-layer amplification, circuit breaker drawbacks); Jitter | current |
| S39 | Caffeine wiki: Design; Population (https://github.com/ben-manes/caffeine/wiki/Design, .../Population) | Read buffer (lossy, striped); lock amortization; `Cache.get(key, mappingFunction)` computes atomically | current |
| S40 | Guava `RateLimiter` Javadoc (https://guava.dev/releases/snapshot-jre/api/docs/com/google/common/util/concurrent/RateLimiter.html) | permits per second, bursts, `acquire` blocks (not described as a token bucket) | snapshot |
| S41 | RFC 6585 section 4 (https://www.rfc-editor.org/rfc/rfc6585.html) | 429: `Retry-After` optional; must not be cached | RFC |
| S42 | RFC 9110 section 9.2.2 (https://www.rfc-editor.org/rfc/rfc9110.html) | PUT, DELETE and safe methods are idempotent; POST is not listed | RFC |
| S43 | IETF Internet-Draft draft-ietf-httpapi-idempotency-key-header-09 (https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/) | 2.4 fingerprint; 2.6 concurrent request; 2.7 status codes (409, 422) | draft, not an RFC |
| S44 | Redis, Scripting with Lua (https://redis.io/docs/latest/develop/programmability/eval-intro/) | atomic script execution | current |
| S45 | Quartz 2.3.0: tutorial lesson 4; CronTrigger API (https://www.quartz-scheduler.org/documentation/quartz-2.3.0/tutorials/tutorial-lesson-04.html, https://www.quartz-scheduler.org/api/2.3.0/org/quartz/CronTrigger.html) | What is a misfire; `MISFIRE_INSTRUCTION_FIRE_ONCE_NOW`, `MISFIRE_INSTRUCTION_DO_NOTHING` | 2.3.0 |
| S46 | PostgreSQL 16 documentation: SELECT (Locking Clause); INSERT (ON CONFLICT); Transaction isolation (Read Committed); 5.4.1 Check Constraints; CREATE TRIGGER; 64.5 Index Uniqueness Checks; release notes 9.5 | `SKIP LOCKED` for queue-like tables; `ON CONFLICT DO NOTHING` under Read Committed; `WHERE` re-evaluated after a concurrent update; CHECK limited to the row; constraint triggers deferrable; inserter waits for an uncommitted conflicting row; `SKIP LOCKED` and `ON CONFLICT` added in 9.5 | 16 (9.5 for the feature dates) |
| S47 | microservices.io, Transactional outbox (https://microservices.io/patterns/data/transactional-outbox.html) | Solution; Drawbacks (duplicates, idempotent consumers) | pattern catalogue, not a specification |
| S48 | Fowler, Accounting Patterns; Specifications (Evans and Fowler) (https://martinfowler.com/apsupp/accounting.pdf, .../spec.pdf) | accounting: section outline only (Account, Accounting Entry, Reversal, Difference and Replacement Adjustments, Correcting mistakes); Specifications paper: title page read | papers |
| S49 | Fowler, Rules Engine (https://martinfowler.com/bliki/RulesEngine.html) | drawbacks (chaining, interactions, testing); when rules help | bliki |
| S50 | Fowler, Feature Toggles (https://martinfowler.com/articles/feature-toggles.html) | Toggle router and cohorts; Ops toggles (kill switch); carrying cost, removal | article |
| S51 | OpenFeature specification, Flag evaluation (https://openfeature.dev/specification/sections/flag-evaluation) | 1.4.3 to 1.4.10: evaluation details; default value returned on abnormal execution | current |
| S52 | Java compile and run in this batch, JDK 21.0.5 (`C:/Program Files/Eclipse Adoptium/jdk-21.0.5.11-hotspot`) | see Code | Java 21 |

## Items

### primer:architecture-ddd/design-principles
- Claims checked: SRP as "one actor" — Documented, S22 — corrected (the primer said "one actor or concern"; it now says one actor, a group of stakeholders, and credits the later wording). Dependency inversion as direction of source dependencies, with the domain owning the abstraction — Documented, S23 (The Dependency Rule); the "abstraction owned by the policy side" wording rests on Martin's book. Liskov substitution (preconditions, postconditions, history) — Documented, S29, read as summaries. YAGNI and the cost of abstractions — Documented, S15. "Duplication is cheaper than the wrong abstraction" — Documented, S28 — corrected (it is Metz's maxim, now credited; it was not in Fowler's Yagni).
- Judgement and guidance reviewed: design smells, pitfalls and the interview angle were read for balance; no change.
- Code: none.
- Changes: SRP wording; Metz attribution.
- Not verified: OCP and ISP wording, composition over inheritance (Effective Java), DRY; the book texts were not available.
- Review record: reviewed, method docs, checks claims.

### primer:architecture-ddd/tactical-ddd
- Claims checked: entity, value object, domain event, domain service, aggregate (root, outside references to the root only, invariants, transactions), repository per aggregate — Documented, S20 — confirmed. Small aggregates, reference by identity, one aggregate per transaction, eventual consistency outside the boundary — Documented, S21 — corrected (these are Vernon's rules of thumb, and he lists reasons to break them; the primer now says so). Anemic domain model — Documented, S18 — confirmed.
- Judgement and guidance reviewed: the application-service responsibilities, JPA entity pitfalls and interview angle were read for balance.
- Code: none.
- Changes: the rules-of-thumb bullet now credits Vernon and says they can be broken for a stated reason.
- Not verified: the application-service role is Vernon's usage; his book was not read.
- Review record: reviewed, method docs, checks claims.

### primer:architecture-ddd/boundaries
- Claims checked: bounded context and ubiquitous language; same word meaning different things — Documented, S14, S20 — confirmed. Context-map patterns — Documented, S20 — corrected (the list now matches Evans: partnership, shared kernel, customer-supplier, conformist, anti-corruption layer, open host service with published language, separate ways). Core and generic subdomains — Documented, S20 — confirmed; "supporting subdomain" — not in S20 — corrected (the primer says it is common usage and that Evans names core and generic only). Shared database as coupling — Documented, S11 — confirmed.
- Judgement and guidance reviewed: service-per-entity, canonical model and "contexts inside a modular monolith" were read for balance.
- Code: none.
- Changes: context-mapping bullet and subdomain bullet.
- Not verified: the supporting-subdomain category (Vernon's book).
- Review record: reviewed, method docs, checks claims.

### primer:architecture-ddd/styles-evolution
- Claims checked: hexagonal and clean architecture, domain at the centre with infrastructure plugging in — Documented, S23, S24 — confirmed. CQRS without event sourcing, eventual consistency, cost — Documented, S16, S26 — confirmed. Event sourcing (audit, replay, snapshots, temporal queries, schema evolution, deletion of personal data, querying) — Documented, S17, S26 — confirmed. Strangler Fig and big-bang rewrite — Documented, S13 — confirmed. ADR contents — Documented, S25 — confirmed. Fitness functions — Documented, S27 (secondary) — confirmed. Layered architecture — corrected to "in its classic form dependencies point down to the data layer".
- Judgement and guidance reviewed: modular monolith first, vertical slices, pitfalls and interview angle were read for balance.
- Code: none.
- Changes: layered-architecture wording.
- Not verified: vertical slices and modular monolith claims are judgement; fitness-function definition came from secondary sources.
- Review record: reviewed, method docs, checks claims.

### primer:design-patterns/creational-structural
- Claims checked: Spring singleton is per container, GoF singleton per ClassLoader — Documented, S6 — corrected (the primer said "per classloader or process"). Constructor injection — Documented, S8 — confirmed. Java I/O streams as decorators — Documented, S32 (`FilterInputStream`) — confirmed. Spring AOP proxies, self-invocation bypass — Documented, S3 — confirmed. JPA lazy loading uses proxies — Documented, S31 §3.4 — corrected to "Hibernate's lazy loading" (the Jakarta Persistence specification does not say it; Hibernate also supports bytecode enhancement).
- Judgement and guidance reviewed: Factory, Abstract Factory, Builder, Adapter, Facade, Decorator and Proxy intents were read for consistency with the Java examples; the pitfalls and interview angle were read for balance.
- Code: none.
- Changes: singleton scope wording; Hibernate wording.
- Not verified: the GoF intent statements (the book was not available).
- Review record: reviewed, method docs, checks claims.

### primer:design-patterns/behavioral
- Claims checked: servlet filters as a chain — Documented, S33 — confirmed. Strategy as a lambda, State versus Strategy, Template Method, Observer, Command, Specification — Judgement and vocabulary; the Specification paper title page was read (S48). 
- Judgement and guidance reviewed: pitfalls (Strategy for two cases, observer chains, flags instead of states) and the interview angle were read for balance.
- Code: none.
- Changes: none.
- Not verified: GoF definitions of Strategy, State, Template Method, Observer, Command and Chain of Responsibility were not checked against the book.
- Review record: reviewed, method docs, checks claims. The coordinator may prefer to keep this one draft, because most claims are book definitions that were not checked against the book.

### primer:design-patterns/applied-judgement
- Claims checked: Repository and Unit of Work — Documented, S19 — confirmed. Hibernate `Session` and SQLAlchemy `Session` as a Unit of Work with a first-level cache or identity map — Documented, S31 §2.1, S30 — corrected (the primer said "a JPA `EntityManager`"; the Hibernate Session is what the guide describes). Spring Data repositories — Documented, S9 — corrected (it generates a proxy implementation; the old wording called it a DAO).
- Judgement and guidance reviewed: overengineering signs and "add the abstraction at the second case" were read for balance and agree with S15.
- Code: none.
- Changes: Unit of Work bullet; Spring Data bullet.
- Not verified: none beyond the judgement.
- Review record: reviewed, method docs, checks claims.

### arch-boundaries-010
- Claims checked: integration database couples applications through the schema — Documented, S11 — confirmed. Strangler Fig, legacy displacement and big-bang criticism — Documented, S12, S13 — confirmed. Debezium Oracle connector reads the redo log through LogMiner by default — Documented, S35 — confirmed. Oracle unified auditing — Documented, S36 — confirmed. "Client host, program and module information" in sessions — Documented, S36 — corrected (the audit trail view has `USERHOST` and `CLIENT_PROGRAM_NAME`, not a module column; the follow-up key point and model answer now say host and program name). Added the Oracle auditing reference.
- Judgement and guidance reviewed: the migration approach, ownership of the finance write-back, wrap versus port allocation, and the organisational part were read for balance. Alternatives (wrap, port, leave) are named.
- Code: none.
- Changes: audit wording in the follow-up and model answer; one reference.
- Not verified: Newman and Feathers chapter locators.
- Review record: reviewed, method docs, checks explanation, rubric, references, claims, versions.

### arch-principles-006
- Claims checked: Spring Boot proxies classes with CGLIB by default and `final` classes and methods are the limit — Documented, S1, S3 — confirmed. The default dates from Boot 2.0 — S2, read only as a search summary — confirmed with that caveat. Mockito mocks concrete classes — Documented, S10 — confirmed. Dependency inversion is about direction across a boundary — Documented, S23 — confirmed. YAGNI and abstraction cost — Documented, S15 — confirmed.
- Judgement and guidance reviewed: the criteria for an abstraction, the feedback advice and the team-convention advice were read for balance; keeping ports at I/O boundaries is stated.
- Code: none.
- Changes: none to the text.
- Not verified: Clean Architecture chapter locator.
- Review record: reviewed, method docs, checks explanation, rubric, references, claims, versions.

### arch-styles-009
- Claims checked: Spring Boot 3 requires Java 17, moves to Jakarta EE 10, ships Hibernate 6.1, and the guide says to upgrade to the latest 2.7.x first — Documented, S4 — corrected (the item said "Jakarta EE 9+" and "Hibernate 6"; it now says Jakarta EE 10 and Hibernate 6.1 in Boot 3.0). "Spring Boot 4 follows the same route on from 3.x" — Documented, S5 — corrected (Boot 4 needs Java 17 and its guide asks for the latest 3.5.x first). Strangler Fig and big-bang rewrite — Documented, S13 — confirmed.
- Judgement and guidance reviewed: the recommendation for incremental modernisation, de-risking a rewrite and measures were read for balance; the item says when a rewrite is justified.
- Code: none.
- Changes: explanation and `versions` note.
- Not verified: Newman and Feathers locators; OpenRewrite recipes were not checked.
- Review record: reviewed, method docs, checks explanation, rubric, references, claims, versions.

### patterns-applied-007
- Claims checked: Spring subclass proxies need no interface — Documented, S3 — confirmed. Costs of speculative abstraction — Documented, S15 — confirmed. Hexagonal architecture requires a domain core independent of infrastructure, not an interface per class — Documented, S24 — confirmed.
- Judgement and guidance reviewed: the layer-by-layer assessment, keeping API DTOs, the "swap technologies" answer and the people advice were read for balance. The item keeps the heavier structure where there is a real domain.
- Code: none.
- Changes: none.
- Not verified: Ousterhout locators.
- Review record: reviewed, method docs, checks explanation, rubric, references, claims.

### patterns-behavioral-009
- Claims checked: optimistic locking with a version column (Jakarta Persistence 3.4.1, 3.4.2, 3.4.5) — Documented, S34, headings only — confirmed. The compare-and-set `UPDATE ... WHERE status = ?` pattern — Judgement, standard SQL. Idempotency key at the processor — Judgement.
- Judgement and guidance reviewed: the comparison of State, enum table and workflow engine, the pending-state follow-up and the 14-state follow-up were read for balance; the three options and their deciding trade-offs are named.
- Code: none (the SQL is an inline fragment, not a program).
- Changes: the specification reference now names sections 3.4.1, 3.4.2 and 3.4.5.
- Not verified: the specification body text (truncated by the fetch); the GoF State chapter.
- Review record: reviewed, method docs, checks explanation, rubric, references, claims.

### patterns-creational-009
- Claims checked: `Map<String, T>` injection keyed by bean name — Documented, S7 — confirmed. Singleton is the default scope, shared across requests — Documented, S6 — confirmed. Request scope needs a web-aware context and a scoped proxy inside singletons — Documented, S6 — corrected (the item said request-scoped beans "fail outside a request"; the documentation says they need an active web request and a scoped proxy, so it now says they do not fit batch jobs or listeners). Service Locator critique — Judgement.
- Judgement and guidance reviewed: resolver design, configuration validation, versioning and the in-flight batch follow-up were read for balance; request-scoped beans are named as the alternative.
- Code: none.
- Changes: request-scope sentence in the explanation.
- Not verified: the Seemann and van Deursen chapter locator.
- Review record: reviewed, method docs, checks explanation, rubric, references, claims, versions.

## Code and low-level design items

All commands were run in `C:\Users\vamva\AppData\Local\Temp\claude\s\322352746175\scratchpad\verify\lld\<id>\out\`. No scaffolding is in the repository. The listing in each item was extracted from `low-level-design.ts` by a script, top-level `public` modifiers were removed so that several types fit in one file, and the scaffolding below was appended. Compile: `"C:/Program Files/Eclipse Adoptium/jdk-21.0.5.11-hotspot/bin/javac" Main.java`; run: `"C:/Program Files/Eclipse Adoptium/jdk-21.0.5.11-hotspot/bin/java" Main`. For patterns-behavioral-011 the file is `lld/Main.java` (package `lld`, because the listing uses static imports of enum constants) and the run command is `java lld.Main`. The items declare no Java version, so JDK 21 was used (the listings also avoid Java 21-only syntax).

### patterns-creational-010 (retry, circuit breaker, timeout)
- Claims checked: policy order retry outside breaker outside timeout — Documented, S37 (default aspect order) — confirmed; the redFlag that said the breaker "inside the retry loop" hides failures was backwards and was corrected. Breaker states and half-open trial calls — Documented, S37 — confirmed. All exceptions are failures by default; a `recordExceptions` list narrows it — Documented, S37 — noted in the sketch comment. Retry only idempotent calls, capped backoff, jitter, multi-layer amplification — Documented, S38 — confirmed. Breakers are debatable: S38 prefers a local retry token bucket — added to the explanation as the alternative. `java.lang.reflect.Proxy` proxies interfaces only — Documented, S32 — confirmed.
- Code: compiled and run with the command above. Scaffolding added: `CircuitOpenException`, `TransientException`, `TimeoutPolicyException`, `Timeout` (executor-based, cancels on timeout), `Backoff`, `Retry`, `InventoryClient`, `ResilientProxy` (a `Proxy` that unwraps `InvocationTargetException`), and a `main` that includes the item's composition lines verbatim. Output: breaker opens after 3 failures and rejects without calling; after the fake clock advances 11 s one trial call succeeds and closes it; with retry outside a breaker of threshold 2, `calls=2` and retry stops on `CircuitOpenException`; a timeout is counted as a failure and opens a threshold-1 breaker; the proxy delegates; and a late success of a call started before the breaker opened leaves it open (`breaker stayed open after late success`).
- Design review and bug found: on the first compile and run the original sketch printed `RACE: breaker closed by a late success after it had opened`, because a success did `state.set(new Closed(0))` unconditionally. Fixed: `recordSuccess` and `recordFailure` keep an `Open` state. Also `HalfOpen(int trialsLeft)` carried an unused counter while the prose said "a few trial calls"; it is now `HalfOpen()` with one trial, and the text says so. A sentence labels the listing as a sketch with stubs.
- Changes: breaker code, redFlag, explanation (alternative order, S38 caveat), model answer note, a reference for the aspect order.
- Review record: reviewed, method executed, checks compiled, executed, output, explanation, rubric, claims. Design advice is judgement.

### patterns-creational-011 (TTL cache)
- Claims checked: `System.nanoTime` is for elapsed time only — Documented, S32 — confirmed. `computeIfAbsent` with a loader: other updates may be blocked, must not modify the map, `IllegalStateException` on recursive update — Documented, S32 — corrected (the misconception claimed a bin lock and deadlock; it now states what the Javadoc says). Caffeine uses striped lossy read buffers drained in batches — Documented, S39 — corrected (the explanation said "striped locks"). Caffeine computes a missing entry atomically — Documented, S39 (Population) — confirmed. `CompletableFuture.join` wraps failures in `CompletionException` — Documented, S32 — confirmed.
- Code: compiled and run. Scaffolding: a `LinkedHashSet` LRU `EvictionPolicy` and a `main`. Output: second get is a hit; expired entry reloaded after the fake clock advanced; LRU evicts `b` with bound 2; 50 concurrent callers produce one load; a different key loads while a slow load is in flight; a loader failure propagates and is not cached; a waiter receives `CompletionException` wrapping `IllegalStateException`; a waiter is released after an `Error` in the loader.
- Design review and bugs found: the class had no constructor (final fields never assigned, so it did not compile) — added. The sketch caught only `RuntimeException`, so an `Error` in the loader left waiters blocked forever; it now catches `Throwable` (verified by the `Error` test). The text admitted a window for a duplicate load; the re-check after registering the future closes it, and the text now says so.
- Changes: constructor, `catch (Throwable t)`, re-check, explanation and misconception wording, references (Caffeine Design and Population, Java 21 API links, `System.nanoTime`).
- Review record: reviewed, method executed, checks compiled, executed, output, explanation, rubric, claims. Design advice is judgement.

### patterns-behavioral-010 (rate limiter)
- Claims checked: 429 with optional `Retry-After` — Documented, S41 — confirmed. `ConcurrentHashMap.compute` — Documented, S32 — corrected (the explanation said it "locks only the bin"; the Javadoc says other updates may be blocked, so the step must be short). Atomic Lua scripts in Redis — Documented, S44 — confirmed. Guava `RateLimiter` — S40 — the reference is kept as an example of a limiter library (the page does not call it a token bucket).
- Code: compiled and run. Scaffolding: a `main` only. Output: free tier allows 2 then rejects with `retryAfter=PT0.5S`; after 500 ms of fake time exactly one more is allowed; the paid tier allows 10; a request above the burst capacity throws; tokens cap at capacity after a long idle; 1000 concurrent single-permit calls against a burst of 100 admit exactly 100.
- Design review and bugs found: `KeyedRateLimiter` had no constructor (did not compile) — added. The clock was read before `compute`, so a thread that read the clock early could apply an older `now` to a state already updated with a newer one, giving negative elapsed time and fewer tokens; the clock is now read inside `compute`. A request larger than the burst could never succeed but returned a finite `retryAfter`; it now throws. The text now names the `AtomicReference` plus CAS alternative and says the sweep is not in the listing.
- Changes: constructor, clock read, oversize guard, explanation, model answer, references.
- Review record: reviewed, method executed, checks compiled, executed, output, explanation, rubric, claims. Design advice is judgement.

### patterns-behavioral-011 (order lifecycle)
- Claims checked: transactional outbox solution and drawbacks (duplicates, idempotent consumers) — Documented, S47 — confirmed. Optimistic locking with a version — Judgement and standard practice (S34 for JPA).
- Code: compiled and run (package `lld`). Scaffolding: `@Transactional` annotation stub, `DomainEvent`, `OrderStateChanged`, `CommandContext`, two exception types, and in-memory `OrderRepository`, `AuditLog` and `Outbox` stubs, plus a `main`. Output: legal transitions work; a second `PAY` and `SHIP` from `PAID` are illegal; `SHIP` without tracking fails the `hasTracking` guard; cancel is blocked while a refund is pending and illegal after shipment; 7 of 30 (state, event) pairs are legal; events drain once; a replayed command id is applied once with one outbox event; a different command id for `PAY` on a paid order is rejected as an illegal transition.
- Design review and bugs found: `Order` called `drainEvents()` that did not exist, and its guards and `id()` were fixed stubs, so it could not be tested; `Order` now has an id, tracking number, refund flag and `drainEvents`. `OrderService` had undefined collaborators and no constructor; it now has them and is labelled as a sketch compiled only against stub interfaces. Added that a unique constraint on the command id closes the race between two concurrent copies of one command (the version check already stops the second write). The `OrderService` transaction, the version-conditional `UPDATE` and the audit append were not run against a database.
- Changes: `Order` and `OrderService` code, explanation, model-answer label.
- Review record: reviewed, method executed, checks compiled, executed, output, explanation, rubric, claims. Design advice is judgement.

### patterns-behavioral-012 (notification dispatcher)
- Claims checked: jitter, idempotent retries, per-layer amplification — Documented, S38 — confirmed. Outbox — Documented, S47 — confirmed.
- Code: compiled and run. Scaffolding: `RateLimiter`, `RetryPolicy` and `PendingDelivery` stubs and a `main` with an in-memory `DeliveryStore`. Output: `Sent` marks sent; `Permanent` marks failed with no retry; `Transient` with budget schedules attempt 2; `Transient` without budget marks failed "retries exhausted"; a `RuntimeException` from a channel is treated as transient.
- Design review and bugs found: `ChannelWorker` had final fields and no constructor (did not compile) — added. A buggy channel implementation that threw would kill the worker despite the "never throws" comment; the worker now treats it as a transient failure. The listing covers one part (the worker step) and is labelled so.
- Changes: constructor, try/catch, model-answer label, book locator reworded to pattern names (the chapter numbers were not checked).
- Review record: reviewed, method executed, checks compiled, executed, output, explanation, rubric, claims. Design advice is judgement.

### patterns-behavioral-013 (job scheduler)
- Claims checked: `FOR UPDATE SKIP LOCKED` suits queue-like tables and returns an inconsistent view — Documented, S46 (SELECT, Locking Clause) — confirmed. `LIMIT` with a locking clause is allowed — Documented, S46 — confirmed. `SKIP LOCKED` is available from PostgreSQL 9.5 — Documented, S46 (9.5 notes) — confirmed. Quartz misfire and `FIRE_ONCE_NOW` / `DO_NOTHING` — Documented, S45 — confirmed. Fencing token and lease expiry with paused processes — Judgement (Kleppmann's chapter locator not checked).
- Code: compiled and run. Scaffolding: `Once`, `FixedRate` and `Cron` schedule records, an in-memory `JobStore` that follows the comments of the interface (single lock, fake clock), a mutable clock and a `main`. The SQL was not run on a database. Output: with two pollers a one-off job runs once; `FIRE_ONCE_NOW` after 3 hours down runs once and sets the next fire to 11:00; `FIRE_ALL` computes the next fire from the scheduled time (08:00); a failing job is attempted 5 times and marked terminal; a second worker cannot claim while the first holds the lease; after the lease expires it reclaims with `attempt=2`; a stale `complete` from the first worker is rejected.
- Design review and bugs found: `Executor` had no constructor and referenced undefined `workerId`, `scheduler`, `MAX_ATTEMPTS`, `nextFire` and `backoff`, and `ClaimedJob` carried no schedule, so it could not compute the next fire; all were added. The text says how the `SKIP` policy completes an occurrence without running it is not shown.
- Changes: `ClaimedJob`, `Executor`, explanation label, Quartz references.
- Review record: reviewed, method executed, checks compiled, executed, output, explanation, rubric, claims. Design advice is judgement.

### patterns-applied-008 (ledger)
- Claims checked: a `CHECK` constraint cannot look at other rows in PostgreSQL — Documented, S46 (5.4.1) — corrected (the text said "deferred constraint, trigger or a check"; it now says the usual tool is a deferrable constraint trigger, S46 CREATE TRIGGER). Under Read Committed a conditional `UPDATE` re-evaluates its `WHERE` after waiting — Documented, S46 (Transaction isolation) — confirmed. Reversal adjustments for correcting mistakes — Documented, S48, section outline only.
- Code: compiled and run. Scaffolding: `UnbalancedTransactionException` and a `main`. Output: a balanced transaction constructs; an unbalanced one is rejected (`{EUR=1}`); 1000 EUR against 1000 USD is rejected per currency; a zero-amount and a single-entry transaction are rejected; the reversal references the original and flips the sides; the entry list is copied defensively and immutable. The `Ledger` interface is only a contract, so posting, locking and SQL were not run.
- Design review: no code bug found. The answer already names the alternatives (sum entries versus a maintained balance, `BigDecimal` versus minor units, conditional update versus lock versus serializable).
- Changes: explanation wording; model-answer label; references (CHECK and CREATE TRIGGER).
- Review record: reviewed, method executed, checks compiled, executed, output, explanation, rubric, claims. Design advice is judgement.

### patterns-applied-009 (pricing rules engine)
- Claims checked: rules engines hard to reason about under chaining, testing matters, build or buy — Documented, S49 — confirmed. Evans and Fowler Specifications paper — S48, title page read.
- Code: compiled and run. Scaffolding: small `Money`, `Basket`, `Customer`, `Voucher`, `Scope`, `LineResult`, `ExclusionResolver`, `Allocator` and `SimpleRule` stubs, and a `main`. Output: rules registered in the wrong order run in phase then priority order with a running total; the second voucher is excluded and recorded as rejected; the total is 6701 for the test basket; a rule that proposes nothing leaves its group free; evaluation is deterministic.
- Design review and bugs found: the original loop checked exclusion once per adjustment, so a rule that proposed two adjustments blocked itself, and `ExclusionResolver.blocks(rule, applied)` had no way to know the groups of applied adjustments. The loop now checks once per rule and records the group after a rule applies. The explanation and model answer claimed a resolver choosing after all proposals, but the code resolved in order; both now say the first applicable rule in order wins and that a best-offer group needs a resolver that sees all candidates (the first follow-up). Only exclusions are recorded as rejected in the listing; the text says so.
- Changes: engine code, explanation, model answer, label.
- Review record: reviewed, method executed, checks compiled, executed, output, explanation, rubric, claims. Design advice is judgement.

### patterns-applied-010 (idempotency-key store)
- Claims checked: same key and different payload returns 422; concurrent request returns 409; fingerprint; expiry optional — Documented, S43 — confirmed; the item now says the source is an Internet-Draft, not an RFC. POST is not idempotent by definition — Documented, S42 — confirmed. `INSERT ... ON CONFLICT DO NOTHING` and the waiting insert for an uncommitted conflicting row — Documented, S46 (INSERT; 64.5) — confirmed. Under Read Committed the follow-up read sees the row — Documented, S46 (Transaction isolation) — added as an assumption in the explanation. `ON CONFLICT` since 9.5 — Documented, S46 — confirmed.
- Code: compiled and run. Scaffolding: a stub `TransactionTemplate` (no rollback), an in-memory store using `putIfAbsent` that stands in for the unique index, and a `main`. No database was involved. Output: the first request runs once; the same key and body is replayed with `Idempotent-Replayed`; a different body returns 422 without running; the fingerprint is a 64-character SHA-256 hex and differs by body; keys are scoped per client; a duplicate while in progress returns 409 with `Retry-After`; after the lock expires the request takes over; 200 concurrent claims give exactly one owner.
- Design review and bugs found: the listing used undefined `sha256()`, `StoredResponse.withHeader`, `conflict` and `unprocessable`, and the filter had no constructor; all were added. In the single-transaction design another transaction never sees an in-progress row, so `InProgress` and the lock expiry only matter when the claim is committed separately; the explanation now says so.
- Changes: code, explanation, references, label.
- Review record: reviewed, method executed, checks compiled, executed, output, explanation, rubric, claims. Design advice is judgement.

### patterns-applied-011 (feature-flag evaluation)
- Claims checked: default value is returned on abnormal execution — Documented, S51 (1.4.10) — confirmed. Consistent per-user routing, kill switch as an ops toggle, removing toggles — Documented, S50 — confirmed. `String.hashCode()` is specified in Java — Documented, S32 — confirmed.
- Code: compiled and run. Scaffolding: a `SnapshotSource` stub and a `main`. Output: a missing flag returns the caller default; a killed flag is off even with override, rule and 100 percent rollout; an override beats a rule; a rule matches before rollout and default; 20000 users gave `in20=4069`, `in30=6010`; the result is stable per user; everyone in at 20 percent is in at 30 percent; two flags at 20 percent overlap in 767 of 3976 users (about 4 percent, so buckets are independent across flags); a failed refresh keeps the last good snapshot.
- Design review and bugs found: `InSet.matches` called `allowed.contains(null)` when the attribute was missing, which throws `NullPointerException` on an immutable `Set.of`; the override lookup did the same for a null user id; both are fixed and a null user id never enters the rollout. `FlagClient` had no constructor; added. The text now names the alternative of adopting an OpenFeature SDK and writing a provider.
- Changes: code, explanation label, OpenFeature reference with requirement numbers.
- Review record: reviewed, method executed, checks compiled, executed, output, explanation, rubric, claims. Design advice is judgement.

## Unverified

- GoF definitions of Strategy, State, Template Method, Observer, Command, Chain of Responsibility, Factory Method, Abstract Factory, Builder, Adapter, Facade, Decorator, Proxy (primers `design-patterns/creational-structural` and `behavioral`, and the State chapter locator in patterns-behavioral-009): the book was not available.
- OCP and ISP wording, composition over inheritance, DRY, the supporting subdomain category and the application-service role: books only (Martin, Bloch, Vernon).
- All book chapter locators (Newman, Feathers, Ousterhout, Seemann and van Deursen, Hohpe and Woolf, Kleppmann, Nygard's Release It!, Goetz, Evans' book chapters, Fowler's PoEAA chapters): not checked.
- The Jakarta Persistence 3.1 body text for 3.4.2 and 3.4.5 (headings only), the Boot 2.0 default change (search summary), Liskov and Wing 1994 (search summaries), the accounting patterns paper (section outline only).
- SQL in the scheduler, ledger and idempotency items was read against the PostgreSQL documentation and never run on a database. Transaction rollback, row locking and the unique index were represented by in-memory stand-ins.
- The thread-safety statements of the sketches were exercised by concurrent tests (50 callers, 1000 calls, 200 claims) but a passing test does not prove freedom from races.

## Needs a decision

- The two behavioural and creational pattern primers are `reviewed` although their GoF definitions were not checked against the book (the claims are vocabulary and were cross-checked against Java and Spring documentation). Revert them to draft if that is not acceptable.
- Open questions have no answer key, so no `rev` changed.

## Coordinator check

- **Primers returned to draft.** Three primers stay `draft`, because substantive definitions in them were not checked against a source. The rule is that an item with an unverified substantive claim stays draft. The checks that were done are still recorded in each review record.
  - `primer:design-patterns/creational-structural`: the Gang of Four intents.
  - `primer:design-patterns/behavioral`: the Gang of Four intents and the Specification pattern.
  - `primer:architecture-ddd/design-principles`: the OCP, ISP and DIP wording, and Liskov substitution, which was read only from search results.
- **Executed evidence re-run.** The coordinating reviewer ran `build.sh` again on three listings: `patterns-creational-010`, `patterns-applied-009` and `patterns-behavioral-010`. It extracts the Java code from the current `low-level-design.ts`, adds the recorded scaffolding, compiles with JDK 21.0.5 and runs. Every check printed PASS, including 1000 concurrent calls against a burst of 100 admitting exactly 100.
- **Circuit breaker red flag.** The `patterns-creational-010` correction was accepted. With Resilience4j's default aspect order, Retry wraps CircuitBreaker, so the breaker sees every attempt. A breaker placed outside the retry would see only the final outcome.

## Closure check (2026-12-07)

Method: a model (`second-model`) read the primary texts below. Martin's articles were fetched as PDFs from the Internet Archive copies of `objectmentor.com/resources/articles/{ocp,lsp,isp,dip}.pdf` (C++ Report, 1996; the ISP copy carries "Copyright (c) 1996 Object Mentor") and converted with `pdftotext`. Liskov and Wing, "A Behavioral Notion of Subtyping", TOPLAS 16(6), November 1994, was read from `cs.cmu.edu/~wing/publications/LiskovWing94.pdf` (text layer; OCR noise in places). Evans and Fowler, "Specifications", was read from `martinfowler.com/apsupp/spec.pdf`. The Gang of Four book could not be reached: the O'Reilly page returned 403 and the Google Books API returned 429 (quota). No further attempt was made.

### primer:architecture-ddd/design-principles
- Claims checked:
  - OCP: "open for extension, closed for modification"; extend by adding new code, not changing old code that works; abstraction (a fixed abstract base with unbounded derivatives) is the key — Documented, Martin, OCP article, Introduction and "Abstraction is the Key". Martin attributes the phrase to Meyer (OOSC, 1988, p 23); Meyer's book was not read.
  - LSP: derived classes must expect no more and promise no less than the base — Documented, Martin, LSP article ("Design by Contract" section, quoting Meyer on weaker preconditions and stronger postconditions) and the DIP article introduction. Invariants and history properties preserved by a subtype — Documented, Liskov and Wing 1994, section 5.2 (signature, methods and properties rules; the constraint clause states the history properties) and the Subtype Requirement.
  - ISP: "clients should not be forced to depend upon interfaces that they do not use"; clients should know cohesive abstract interfaces, not one "fat" class — Documented, Martin, ISP article.
  - DIP: both parts of the two-part statement (high-level modules do not depend on low-level modules, both depend on abstractions; abstractions do not depend on details) — Documented, Martin, DIP article, "The Dependency Inversion Principle" section.
- Changes:
  - OCP and LSP key point rewritten to the sources' wording, with Meyer credited as Martin presents it; "including exceptions" removed (exceptions are not part of what was read as Martin's or the paper's rule).
  - ISP rewritten ("small role-focused interfaces" became cohesive interfaces rather than one fat one).
  - DIP rewritten to Martin's statement. The old "an abstraction that it owns" is not in the 1996 article, so the Dependency Inversion versus Injection point now speaks of source-dependency direction and says that placing the abstraction with the high-level code is a design choice.
  - Composition over inheritance now says it is a widely used guideline, not a law.
- Left unverified: Meyer's OOSC text for OCP; composition over inheritance, DRY, coupling and cohesion definitions, separation of concerns and the design smells (judgement or common guidance, worded as such). Liskov and Wing: the paper was read for sections 5.2 and 5.3 structure, not proof-read line by line.
- Final status: reviewed (method docs, checks claims), with the limitations above in the record.

### primer:design-patterns/creational-structural
- Claims checked: none new. The Gang of Four text was not reachable.
- Changes: the summary now says the descriptions are working meanings used in practice, not quotations from the book. No claim is attributed to the book.
- Left unverified: the GoF intents of Factory Method, Abstract Factory, Builder, Adapter, Facade, Decorator and Proxy, and the Singleton definition. The Java and Spring parts (singleton scope, constructor injection, `FilterInputStream`, proxies, self-invocation, Hibernate lazy loading) were verified in the original batch.
- Final status: reviewed, on the basis that the remaining claims are vocabulary worded as common usage and that the primer does not attribute them to the book. `limitations` says the book text was not checked. Revert to draft if a book-checked definition is required.

### primer:design-patterns/behavioral
- Claims checked: Specification as an object that tests a candidate (`isSatisfiedBy`), composite specifications built with `and`, `or`, `not` nodes, and uses for selection, validation and building to order — Documented, Evans and Fowler, Specifications: introduction, the pattern summary table, and "Composite Specification". The paper also notes the hard-coded form treats a specification as a Strategy.
- Changes: the Specification key point now follows the paper and credits Evans and Fowler; "queries" is dropped from the uses because the paper lists selection, validation and building to order. The summary says the descriptions are working meanings, not quotations from the GoF book.
- Left unverified: the GoF definitions of Strategy, State, Template Method, Observer, Command and Chain of Responsibility (book unreachable). Strategy-as-lambda and State versus Strategy are judgement.
- Final status: reviewed on the same basis as the creational and structural primer; revert to draft if a book-checked definition is required.

### Coordinator decision on the closure check

- **`primer:architecture-ddd/design-principles` is accepted as `reviewed`.** Its definitions were checked against Martin's 1996 articles and Liskov and Wing (1994). What remains unchecked (DRY, coupling and cohesion, design smells) is worded as guidance.
- **`primer:design-patterns/creational-structural` and `primer:design-patterns/behavioral` stay `draft`.**
  - Their descriptions of the Gang of Four patterns are substantive technical claims. Calling them "common working meanings" does not supply a source.
  - The book could not be reached (O'Reilly 403, Google Books 429), so there is not enough evidence.
  - The corrections made in this check are kept: the Specification pattern now follows Evans and Fowler. The limitation in each record says what is unverified.
  - Not a release blocker: these primers are labelled as drafts in the app.
