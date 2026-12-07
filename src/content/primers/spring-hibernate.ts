import { definePrimers } from '@/content/define'

export default definePrimers('spring-hibernate', [
  {
    subtopic: 'container-proxies',
    summary:
      'Spring Boot is a container that creates, wires and manages **beans**, plus auto-configuration that registers sensible defaults when libraries are on the classpath. Most behaviour that engineers call "magic", such as `@Transactional`, `@Async` and `@Cacheable`, is implemented by wrapping a bean in a **proxy**.\n\nKnowing how the proxy is built explains most of the surprising failures: annotations that are ignored, beans that are not what you injected, and circular dependencies.',
    keyPoints: [
      '**Dependency injection** hands a class its collaborators instead of letting it construct them. Prefer constructor injection for mandatory dependencies: they are explicit and can be final, the class is testable without Spring, and a circular dependency fails at startup (`BeanCurrentlyInCreationException`) instead of being papered over. Spring Boot also prohibits circular references by default since 2.6.',
      'Bean lifecycle: instantiate, inject, `BeanPostProcessor` before-init, init callbacks (`@PostConstruct`, `afterPropertiesSet`, custom init method), post-processor after-init (where auto-proxying wraps the bean), use, then `@PreDestroy`, `destroy` and a custom destroy method on shutdown. Singleton scope is the default and means one instance per container, not per JVM or class loader.',
      'Injecting a shorter-lived scope (request, prototype) into a singleton resolves it once, unless injected as a scoped proxy, `ObjectProvider` or `ObjectFactory`. Singleton beans must be stateless or thread safe.',
      '**Auto-configuration** is conditional: `@ConditionalOnClass`, `@ConditionalOnMissingBean` and properties decide which beans exist, and your own bean definition normally backs the default off. `--debug` logs a conditions report; the Actuator `conditions` endpoint shows the same. A starter is an empty dependency-bundle jar; the auto-configuration code lives in another module.',
      'AOP is applied by **proxies**. A JDK dynamic proxy implements the bean\'s interfaces; a CGLIB proxy subclasses the class, so it cannot proxy `final` classes and cannot advise `final` or `private` methods. The core framework picks a JDK proxy when the bean has an interface, but Spring Boot configures class-based CGLIB proxies by default (`spring.aop.proxy-target-class`).',
      'A call goes through the proxy only when it comes from another bean. A **self-invocation** (`this.method()`) bypasses advice, as does a `private` or `final` method that the proxy cannot override.',
    ],
    pitfalls: [
      'Annotating a method that is called from within the same class with `@Transactional`, `@Async` or `@Cacheable` and wondering why nothing happens.',
      'Using field injection and `@Autowired` everywhere, which hides how many dependencies a class has and prevents plain-Java unit tests.',
      'Keeping per-request state in a singleton field, which is shared between all threads and leaks data between users.',
      'Resolving a circular dependency with `@Lazy` or setter injection instead of removing the cycle, which hides a design problem.',
    ],
    interviewAngle:
      'Interviewers ask why an annotation had no effect or how a bean is created from definition to use. A strong answer names the post-processor stage where the proxy is created, distinguishes JDK from CGLIB proxies and their limits, and explains the self-invocation fix (restructure into another bean, not a hack). Senior answers also discuss designing auto-configuration and testing slices without starting the full context.',
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['explanation', 'claims', 'versions'],
      limitations: 'Checked against Spring Framework and Spring Boot reference documentation (Boot 4.x pages) and the Boot 2.6 release notes. Advice on constructor injection, scope design and testing slices is judgement, not verified.',
      fingerprint: '6b5d53ec9fb22eca',
    },
  },
  {
    subtopic: 'transactions',
    summary:
      'Declarative transactions in Spring are an aspect: a proxy opens a transaction before the method, and commits or rolls back after it. The default rules are simple and surprising in specific ways, and the surprises are what interviews test.\n\nThe transaction is bound to the current thread (through `TransactionSynchronizationManager`), so it does not follow work onto other threads or reactive chains.',
    keyPoints: [
      '`@Transactional` works through the proxy, so it applies only to calls entering the bean from outside, and not to self-invocation. With interface-based proxies the method must be `public` and declared in the interface; with class-based proxies (the Boot default) `protected` and package-visible methods also work since Spring Framework 6.0. Put it on the service layer, where a use case defines the unit of work.',
      '**Rollback rule**: by default a transaction rolls back on `RuntimeException` and `Error`, and commits on checked exceptions. Use `rollbackFor` to change that (since Spring Framework 6.2 the global default can be changed with `@EnableTransactionManagement(rollbackOn = ...)`). Catching the exception inside the method means the proxy never sees it and commits.',
      '**Propagation**: `REQUIRED` (default) joins an existing transaction or starts one; `REQUIRES_NEW` suspends the current one and runs an independent transaction on a separate connection; `NESTED` uses a savepoint within one physical transaction (JDBC resource transactions only, with `DataSourceTransactionManager` out of the box); `SUPPORTS`, `MANDATORY`, `NOT_SUPPORTED` and `NEVER` express other contracts.',
      'With `REQUIRED`, an inner method that throws marks the shared transaction **rollback-only**, so the outer method\'s commit fails with `UnexpectedRollbackException` even if it caught the exception.',
      '`isolation`, `timeout` and `readOnly` apply only when a new transaction starts, not when joining an existing one (unless `validateExistingTransaction` rejects a mismatch). `readOnly = true` is a hint: Spring\'s Hibernate integration switches the session to manual flush, skipping dirty checking, and passes the flag to the JDBC connection, but a transaction manager may ignore it and writes are not guaranteed to fail.',
      'Actions that must happen only after a successful commit (publishing an event, sending a message) belong in `@TransactionalEventListener(phase = AFTER_COMMIT)` or an outbox, not inline. `AFTER_COMMIT` is the default phase, and the listener is skipped when no transaction is running unless `fallbackExecution` is set.',
    ],
    pitfalls: [
      'Calling a `@Transactional` method from another method of the same class and assuming a new transaction started.',
      'Throwing a checked exception out of a `@Transactional` method and finding that the data was committed anyway, because the default does not roll back checked exceptions.',
      'Using `REQUIRES_NEW` inside a loop or while holding a connection. It needs a second connection, and under load this deadlocks the pool, with every thread holding one and waiting for another.',
      'Starting a transaction around a remote HTTP call, which holds a connection and locks for as long as the remote service takes.',
    ],
    interviewAngle:
      'Interviewers give a service with nested calls and ask what is committed when something throws. A strong answer walks the proxy boundaries, the rollback rules, propagation and the rollback-only marker, and finishes by saying what should happen outside the transaction. Staff candidates discuss transaction scope design, connection pool consumption and consistency across the database and a message broker.',
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['explanation', 'claims', 'versions'],
      limitations: 'Checked against Spring Framework reference and Javadoc (7.x pages) and the HibernateJpaDialect source for read-only handling. Advice on transaction scope and outbox use is judgement, not verified. Nothing was run.',
      fingerprint: 'd33022e2d4966e04',
    },
  },
  {
    subtopic: 'jpa-persistence',
    summary:
      'JPA with Hibernate maps objects to rows, and it does so through a **persistence context**: a per-transaction identity map that tracks every managed entity. Most of its power and most of its production incidents come from this state tracking: automatic updates, lazy loading, surprising queries, and cache behaviour.\n\nA senior engineer should be able to predict the SQL a piece of code produces, since performance and correctness problems here show up in the SQL log, not in the Java.',
    keyPoints: [
      'Entity states: **transient**, **managed**, **detached**, **removed**. Managed entities are tracked: at flush, **dirty checking** compares each against its loaded snapshot and issues `UPDATE` automatically, so no `save` call is needed after changing a managed entity.',
      '**Flush** sends pending SQL to the database; **commit** ends the transaction. Flush happens before a query that might be affected (in auto mode), and at commit. Flushed changes are still rolled back if the transaction rolls back.',
      'The **first-level cache** is the persistence context itself: loading the same id twice in one session returns the same instance with no second query. The **second-level cache** is optional, shared across sessions, and requires a cache provider and per-entity configuration.',
      '`LAZY` associations load on first access through a proxy or a collection wrapper and throw `LazyInitializationException` when accessed outside the session. `@ManyToOne` and `@OneToOne` default to `EAGER` in JPA, which should usually be overridden to `LAZY`.',
      '**N+1**: loading N parents and then touching a lazy association issues one extra query per parent. Fixes are `JOIN FETCH`, an entity graph, batch fetching (`@BatchSize`) or a projection. Fetch-joining several collections multiplies the rows returned (a cartesian product per parent), and a collection fetch combined with a limit makes Hibernate apply the limit in memory after loading every matching row.',
      '**Optimistic locking** uses a `@Version` column and fails with `OptimisticLockException` when the version moved; it suits low contention and detects lost updates without holding locks. **Pessimistic locking** (`PESSIMISTIC_WRITE`) issues `SELECT ... FOR UPDATE`.',
      '**Batching** of inserts and updates needs `hibernate.jdbc.batch_size`; identity-generated ids (`GenerationType.IDENTITY`) disable insert batching because the id is needed immediately, whereas sequences allow it.',
    ],
    pitfalls: [
      'Leaving Open EntityManager in View on (Spring Boot enables it by default for web applications) and letting controllers or views trigger lazy loads. The loads run after the service-layer transactions have completed, and N+1 problems ship unnoticed. `spring.jpa.open-in-view=false` turns it off.',
      'Defining `equals` and `hashCode` on a generated id or on all fields of an entity with collections, which breaks sets and triggers lazy loading.',
      'Using `FetchType.EAGER` as the fix for `LazyInitializationException`. It pulls the association into every query, which is the cause of many performance incidents.',
      'Bulk `update` or `delete` through JPQL and then reading managed entities. Bulk statements bypass the persistence context, which holds stale state.',
    ],
    interviewAngle:
      'Interviewers show an entity model and a loop and ask how many queries run, then how to reduce them. A strong answer explains the persistence context, predicts the flush timing and the lazy loads, and picks the fix that fits (fetch join, entity graph, batch size, DTO projection) with its side effects. Senior candidates add locking choices for concurrent updates and are comfortable saying when plain SQL is better than the ORM.',
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['explanation', 'claims', 'versions'],
      limitations: 'Checked against the Hibernate 6.6 guides and the Jakarta Persistence API source. The row multiplication from fetching several collections is derived from SQL join semantics, not quoted from Hibernate. Nothing was run.',
      fingerprint: '31d3b8774c573edb',
    },
  },
  {
    subtopic: 'web-cloud',
    summary:
      'This subtopic is the runtime edge of a Spring service: how a request reaches your code (servlet or reactive stack, filters, security), how it reaches the database (the connection pool), and how services find and protect each other in a cloud setting.\n\nThe common thread is capacity: a service is limited by threads, connections and the slowest dependency, and each of these components is a place where load becomes a failure.',
    keyPoints: [
      '**Spring MVC** is thread-per-request on a servlet container with a large thread pool: a blocked thread is lost capacity. **WebFlux** is non-blocking on a small fixed pool of event-loop threads, so one blocking call stalls many requests. It pays off for high-concurrency I/O, not CPU-bound or JDBC-heavy code; the Spring reference recommends MVC for blocking APIs such as JPA and JDBC.',
      '**Filters** are servlet-container components that wrap the whole request, before Spring MVC, and can replace the request and response; **interceptors** (`HandlerInterceptor`) are configured in the Spring context, run around the handler, and know which handler was selected. Spring Security is a chain of filters whose fixed order puts authentication filters before the authorization filter.',
      'Spring Security\'s `FilterChainProxy` invokes the first `SecurityFilterChain` whose request matcher matches; authentication produces an `Authentication` held in the `SecurityContext` (thread-local by default), and method security (`@PreAuthorize`) is built on Spring AOP proxies, so it shares the self-invocation limit.',
      '**HikariCP** pool size should be small: the HikariCP sizing guide starts from roughly `(cores * 2) + effective spindles` and says to load-test, which gives tens of connections, not hundreds. Threads waiting beyond `maximumPoolSize` (default 10) block up to `connectionTimeout` (default 30 seconds) and then get an exception, so a slow query turns into thread starvation and timeouts.',
      '**Spring Cloud Gateway** routes, filters and rate-limits at the edge; service discovery lets clients find instances without fixed addresses. On Kubernetes the platform often already provides discovery, so a second layer needs a reason.',
      '**Resilience4j** provides circuit breaker, retry, rate limiter, bulkhead, time limiter and cache modules. Retries need a limit, backoff with jitter and idempotent calls, otherwise they amplify an outage; a circuit breaker opens when the failure rate reaches a threshold, then half-opens after a wait and lets a few trial calls through.',
    ],
    pitfalls: [
      'Increasing the pool size to cure connection timeouts. A bigger pool moves the contention into the database and often makes latency worse; find the slow query or the held transaction first.',
      'Calling a blocking client or `Thread.sleep` inside a WebFlux handler, which blocks the event loop.',
      'Placing retries at every layer, which multiplies calls: three layers with three attempts each produce 27 calls to the failing dependency.',
      'Putting a filter in the wrong order, so that logging, tracing or error handling runs after (or without) authentication.',
    ],
    interviewAngle:
      'Interviewers trace a request from the load balancer to the database and ask where it can wait or fail. A strong answer names each queue (accept queue, request threads, pool, database), sizes them consistently, and applies timeouts, circuit breakers and bulkheads deliberately. Staff-level answers justify the stack choice (MVC with virtual threads versus WebFlux) by workload, not fashion.',
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['explanation', 'claims', 'versions'],
      limitations: 'Checked against Spring, Spring Security, HikariCP, Resilience4j and Kubernetes documentation. Pool sizing, retry layering and the choice between MVC and WebFlux are judgement, read for balance, not verified. Nothing was run.',
      fingerprint: 'f9a9b15de9b1455f',
    },
  },
])
