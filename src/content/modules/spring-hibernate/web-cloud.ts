import { code, defineQuestions } from '@/content/define'

export default defineQuestions('spring-hibernate', 'web-cloud', [
  {
    id: 'spring-web-001',
    tags: ['servlet-filter', 'handler-interceptor', 'spring-security', 'filter-chain', 'request-lifecycle'],
    difficulty: 'intermediate',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'Path of an authenticated request through a Spring MVC application',
    prompt:
      'A Spring Boot 3 MVC application (servlet stack, Spring Security as a resource server) receives `POST /transfers` with a valid bearer token and a JSON body. It has a correlation-id servlet `Filter` registered with `Ordered.HIGHEST_PRECEDENCE`, a `HandlerInterceptor`, and a `@RestController` that calls a `@Transactional` service.\n\nPut the events in the order in which they happen for this request.',
    items: [
      { id: 'correlation', text: 'The correlation-id `Filter` runs.' },
      {
        id: 'authentication',
        text: 'Inside Spring Security\'s filter chain, `BearerTokenAuthenticationFilter` validates the token and populates the `SecurityContext`.',
      },
      { id: 'authorization', text: '`AuthorizationFilter` evaluates the `authorizeHttpRequests` rules for the URL.' },
      { id: 'pre-handle', text: '`DispatcherServlet` finds the handler method and calls `HandlerInterceptor.preHandle`.' },
      { id: 'binding', text: 'The JSON body is converted into the `@RequestBody` argument and validated (`@Valid`).' },
      { id: 'transaction', text: 'The controller calls the service through its proxy, and the transaction interceptor begins a transaction.' },
      { id: 'after-completion', text: '`HandlerInterceptor.afterCompletion` runs.' },
    ],
    order: ['correlation', 'authentication', 'authorization', 'pre-handle', 'binding', 'transaction', 'after-completion'],
    explanation:
      'There are three nested layers, each knowing more about the application than the one outside it.\n\n1. **Servlet filters** are called by the container before any servlet. Spring Security is itself one filter (`FilterChainProxy`, registered through a `DelegatingFilterProxy`) at order -100 by default in Spring Boot, so a filter with highest precedence runs before it. Inside the security chain, authentication filters come first and `AuthorizationFilter` is last. A request without a valid token, or without permission for the URL, is answered here with 401 or 403 and never reaches Spring MVC.\n2. **`DispatcherServlet`** maps the request to a handler, then calls interceptors\' `preHandle`. Interceptors know *which* handler method will run, which filters do not. Only after `preHandle` does the handler adapter resolve the method arguments: reading and converting the body, then validation.\n3. **Method-level proxies** (transactions, `@PreAuthorize`, caching) wrap individual bean methods and know nothing about HTTP.\n\nOn the way out, `afterCompletion` is called once the handler has finished and the response has been produced, and then the filters unwind in reverse order.',
    productionImplications:
      'The layering decides who can handle what. Exceptions thrown in filters, including Spring Security\'s 401 and 403, never reach `@ControllerAdvice`; they need the security entry point and access-denied handler, or a filter of their own. Anything that must cover every request, including rejected ones (correlation ids, request logging, rate limiting before authentication), belongs in a filter placed before the security chain. Logic that needs the handler method or its annotations belongs in an interceptor. Logic about a business operation belongs in AOP or in the service. Putting tenant or user context into a thread-local in a filter requires clearing it in a `finally` block, because container threads are pooled.',
    misconceptions: [
      {
        claim: 'A `@ControllerAdvice` exception handler formats every error response of the application.',
        correction:
          'It handles exceptions raised inside `DispatcherServlet` handling. Errors produced by filters, including authentication and URL-level authorisation failures, are generated before the dispatcher is involved.',
      },
      {
        claim: 'A `HandlerInterceptor` and a servlet `Filter` are interchangeable.',
        correction:
          'A filter sees every request to the container and can wrap the request and response objects. An interceptor runs only for requests that reached a Spring MVC handler, and it knows which handler that is.',
      },
    ],
    modelAnswer:
      'From the outside in. Servlet filters run first, in order, so the correlation filter with highest precedence comes before Spring Security, which is itself a filter. Inside the security chain the bearer token is authenticated first, and the authorization filter, the last one in the chain, checks the URL rules. Only then does the request reach the dispatcher servlet, which resolves the handler and calls the interceptor\'s preHandle. After that the handler adapter reads and validates the body, the controller runs and calls the service through its proxy, where the transaction starts. AfterCompletion runs at the end, once the response has been produced. The practical consequence is that a 401 or 403 from the security chain never reaches interceptors or controller advice.',
    followUps: [
      {
        prompt: 'You need to log every request with its outcome, including requests rejected with 401. Where do you implement it, and why not in an interceptor?',
        difficulty: 'intermediate',
        keyPoints: [
          'In a servlet filter ordered before the security filter chain',
          'Rejected requests never reach `DispatcherServlet`, so interceptors and controller advice do not see them',
          'Wrap `chain.doFilter` in try/finally to log status and duration and to clear thread-locals such as the MDC',
          'Asynchronous requests need care: the response may complete on another thread',
        ],
      },
      {
        prompt: 'What is the difference between authorising with `authorizeHttpRequests` rules and with `@PreAuthorize`, and when would you use both?',
        difficulty: 'advanced',
        keyPoints: [
          'URL rules are enforced by `AuthorizationFilter` before the dispatcher; they are coarse and know only the request',
          '`@PreAuthorize` is enforced by a method interceptor on the bean and can use method arguments and domain data',
          'Method security also protects code paths that are not reached through HTTP, such as message listeners',
          'Layering both gives defence in depth: deny by default at the URL level, fine-grained rules on the method',
          'Method security is proxy-based, so self-invocation bypasses it',
        ],
      },
    ],
    prerequisites: ['Servlet API basics', 'Spring MVC request handling', 'Spring AOP proxies'],
    versions: [
      { tech: 'Spring Security', range: '6.x', note: 'AuthorizationFilter replaced FilterSecurityInterceptor as the default.' },
      { tech: 'Spring Boot', range: '3.x' },
    ],
    references: [
      {
        title: 'Spring Security reference: Servlet Architecture (FilterChainProxy, security filters)',
        url: 'https://docs.spring.io/spring-security/reference/servlet/architecture.html',
        kind: 'official',
      },
      {
        title: 'Spring Framework reference: Interception (HandlerInterceptor)',
        url: 'https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-servlet/handlermapping-interceptor.html',
        kind: 'official',
      },
    ],
    hints: ['Spring Security is installed as a servlet filter. What does that imply about its position relative to `DispatcherServlet`?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'spring-web-002',
    tags: ['webflux', 'event-loop', 'blocking-call', 'reactor', 'thread-model'],
    difficulty: 'advanced',
    format: 'single-choice',
    interaction: 'single',
    title: 'A WebFlux endpoint that stops scaling at twenty requests per second',
    prompt:
      'A service was migrated from Spring MVC to WebFlux on Netty "for scalability", keeping its Spring Data JPA repositories. Under a load test with 100 concurrent clients it behaves as shown.\n\nWhat explains the throughput ceiling?',
    exhibits: [
      {
        id: 'handler',
        kind: 'code',
        language: 'java',
        code: code`
          @GetMapping("/accounts/{id}/limits")
          public Mono<LimitView> limits(@PathVariable long id) {
              return Mono.just(id)
                      .map(limitRepository::findByAccountId)   // JPA query, about 200 ms
                      .map(LimitView::from);
          }
        `,
      },
      {
        id: 'observations',
        kind: 'table',
        title: 'Observations during the test',
        columns: ['Signal', 'Value'],
        rows: [
          ['Container CPU limit', '4 cores'],
          ['Throughput', 'flat at about 20 requests/s'],
          ['CPU utilisation', '7%'],
          ['HikariCP (maximum 10)', '4 active, 6 idle, 0 threads waiting'],
          ['Thread dump', 'reactor-http-epoll-1 to -4 are all in a socket read inside the JDBC driver'],
          ['GET /actuator/health', 'takes up to 4 s to answer'],
        ],
      },
    ],
    options: [
      {
        id: 'pool',
        text: 'The connection pool is the bottleneck: requests queue while waiting for a JDBC connection.',
        rationale:
          'The pool has six idle connections and no thread waiting. A pool limit of 10 with 200 ms queries would also give about 50 requests per second, not 20.',
      },
      {
        id: 'backpressure',
        text: 'Reactive backpressure slows the pipeline down because each subscriber requests only one element at a time.',
        rationale:
          'Backpressure regulates how fast elements flow within one stream. Each request here is a `Mono` with a single element; it has no bearing on how many requests are processed concurrently.',
      },
      {
        id: 'event-loop',
        text: 'The blocking query runs on the four event-loop threads, so only four requests can make progress at any moment.',
        rationale:
          'Correct. `map` executes on the thread that delivers the signal, here a Netty event-loop thread. Four threads each blocked for 200 ms give 4 / 0.2 s = 20 requests per second, and nothing else, health checks included, can be served meanwhile.',
      },
      {
        id: 'parallel-scheduler',
        text: 'The `map` operators run on Reactor\'s `parallel` scheduler, which has one thread per core and is saturated by the mapping work.',
        rationale:
          'Operators do not change threads unless `publishOn` or `subscribeOn` tells them to. The thread dump shows the event-loop threads doing the work, and at 7% CPU nothing is saturated by computation.',
      },
    ],
    answer: 'event-loop',
    explanation:
      'A servlet container assumes that request handling may block and therefore keeps a large pool of threads, 200 by default in Tomcat. A non-blocking server makes the opposite assumption: handlers never block, so a handful of event-loop threads is enough. Reactor Netty creates as many as there are CPU cores, with a minimum of four.\n\nA reactive pipeline does not move work to other threads by itself. `Mono.just(id).map(f)` runs `f` on whatever thread subscribes and delivers the value, which for a WebFlux handler is the event loop. A JDBC call inside `map` therefore parks an event-loop thread in a socket read for 200 ms.\n\nThe arithmetic matches the observation: 4 threads / 0.2 s per call = **20 requests per second**. The low CPU and the idle connections rule out computation and the pool. The slow health endpoint is the tell-tale sign: while all event loops are blocked, the server cannot even accept or answer unrelated requests.\n\nOptions for fixing it:\n\n- keep WebFlux and isolate the blocking call: `Mono.fromCallable(() -> repo.findByAccountId(id)).subscribeOn(Schedulers.boundedElastic())`;\n- use a non-blocking driver (R2DBC) and give up JPA;\n- or accept that this is a blocking application and run it on Spring MVC, with virtual threads on Java 21 if thread count is the concern.\n\nThe Spring documentation itself advises MVC when the application depends on blocking persistence APIs.',
    productionImplications:
      'One blocking call on an event loop degrades the whole service, not one endpoint, and it does so at trivially low load. Liveness probes start timing out and the orchestrator restarts healthy pods, which turns a throughput problem into an outage. Detect it early with BlockHound in tests and with thread dumps in production (event-loop threads should never sit in socket reads or locks). Offloading to `boundedElastic` works, but it is thread-per-request again, with a default cap of ten threads per core and a queue behind it; the database pool remains the real concurrency limit.',
    misconceptions: [
      {
        claim: 'Returning a `Mono` makes the code non-blocking.',
        correction:
          'The return type only describes how the result is delivered. Whatever runs inside the operators still runs on some thread, and if it blocks, that thread is blocked.',
      },
      {
        claim: 'WebFlux is faster than Spring MVC.',
        correction:
          'It handles many concurrent, mostly idle connections with few threads. It does not make an individual request faster, and with blocking dependencies it performs worse than MVC.',
      },
    ],
    modelAnswer:
      'The JPA call is blocking and it runs inside a map operator, which executes on the thread delivering the signal, so on the Netty event loop. With four cores there are four event-loop threads, each stuck for two hundred milliseconds per request, which gives exactly the twenty requests per second we see. The other numbers confirm it: CPU is idle, the pool has free connections, and even the health endpoint is slow because no event loop is free to serve it. I would either move the blocking call onto the bounded elastic scheduler with fromCallable and subscribeOn, or, more honestly, run this service on MVC, perhaps with virtual threads, since it depends on JDBC anyway.',
    followUps: [
      {
        prompt: 'You wrap the repository call in `Mono.fromCallable(...).subscribeOn(Schedulers.boundedElastic())`. What limits throughput now, and what new failure modes appear?',
        difficulty: 'advanced',
        keyPoints: [
          'Concurrency is now bounded by the elastic scheduler (default ten threads per core) and, before that, by the JDBC pool size',
          'Tasks queue behind the scheduler when all its threads are busy; latency grows instead of failing fast',
          'Transactions bound to thread-locals do not follow a reactive chain across threads: keep the whole transactional unit inside one callable',
          'Timeouts and cancellation do not interrupt a JDBC call reliably; set query and socket timeouts',
        ],
      },
      {
        prompt: 'With virtual threads available in Java 21, when is WebFlux still the better choice?',
        difficulty: 'expert',
        keyPoints: [
          'Virtual threads make blocking code cheap in threads, covering the common "many slow calls" case with ordinary imperative code',
          'WebFlux remains valuable for streaming with backpressure, long-lived connections such as SSE and WebSocket, and composition of many concurrent non-blocking calls',
          'A fully reactive stack end to end (drivers, clients) is required to benefit; one blocking dependency negates it',
          'Virtual threads still need limits on downstream resources: the connection pool, not the thread count, becomes the bottleneck',
          'Team familiarity and debuggability are legitimate deciding factors',
        ],
      },
    ],
    prerequisites: ['Thread pools', 'Blocking versus non-blocking I/O', 'Reactor basics'],
    versions: [
      { tech: 'Spring Framework', range: '5.x to 7.x' },
      { tech: 'Reactor Netty', range: '1.x', note: 'Default event-loop worker count is the number of processors, minimum 4.' },
      { tech: 'Java', range: '21+', note: 'Virtual threads, mentioned as an alternative.' },
    ],
    references: [
      {
        title: 'Spring Framework reference: WebFlux overview (concurrency model, applicability)',
        url: 'https://docs.spring.io/spring-framework/reference/web/webflux/new-framework.html',
        kind: 'official',
      },
      {
        title: 'Project Reactor reference: How do I wrap a synchronous, blocking call?',
        url: 'https://projectreactor.io/docs/core/release/reference/faq.html',
        kind: 'official',
      },
    ],
    hints: ['Divide the number of busy threads by the duration of one query.', 'On which thread does a `map` operator run when nothing in the chain switches threads?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'spring-web-003',
    tags: ['resilience4j', 'retry', 'circuit-breaker', 'aspect-order'],
    difficulty: 'advanced',
    format: 'true-false',
    interaction: 'boolean',
    title: 'Retry and circuit breaker annotations on the same method',
    prompt:
      'The method below uses the Resilience4j Spring Boot starter with its **default aspect order**. The partner API is failing, and the circuit breaker is closed and stays closed during the call in question.\n\n**Statement:** when another bean calls `fetchQuote` once and all three attempts fail, the circuit breaker records **one** failed call.',
    exhibits: [
      {
        id: 'client',
        kind: 'code',
        language: 'java',
        code: code`
          @Retry(name = "partner")            // max-attempts: 3
          @CircuitBreaker(name = "partner")   // sliding window: 20 calls, failure-rate-threshold: 50
          public Quote fetchQuote(String id) {
              return partnerClient.get(id);   // throws on timeout or HTTP 5xx
          }
        `,
      },
    ],
    answer: false,
    explanation:
      'The breaker records **three** failed calls.\n\nResilience4j documents its default aspect order as `Retry ( CircuitBreaker ( RateLimiter ( TimeLimiter ( Bulkhead ( Function ) ) ) ) )`. Retry is the outermost aspect. Each attempt made by the retry is therefore a separate pass through the circuit breaker, and the breaker counts each one.\n\nThis has two consequences worth knowing.\n\n- The breaker measures the health of the **dependency** per physical call, which is usually what you want: three failures are three data points.\n- Once the breaker opens, each remaining attempt fails immediately with `CallNotPermittedException`. Unless that exception is listed under the retry\'s `ignore-exceptions`, the retry keeps waiting and retrying against an open breaker, which only adds latency for the caller.\n\nThe order can be changed with the `retryAspectOrder` and `circuitBreakerAspectOrder` properties. With the breaker outside the retry, it sees one outcome per logical call, after the retries have been used up.',
    productionImplications:
      'Size the breaker with the retry in mind: with three attempts per call, a sliding window of 20 calls represents as few as seven user requests, so the breaker trips sooner than the configuration suggests at first reading. Add `CallNotPermittedException` to the retry\'s ignored exceptions, and make sure the retried operation is idempotent. Remember that retries multiply load on a struggling dependency; combine them with backoff and jitter and keep them at one layer of the call chain. Because these are proxy-based aspects, a call from within the same class bypasses all of them.',
    misconceptions: [
      {
        claim: 'The order of the annotations in the source determines which wraps which.',
        correction:
          'Annotation order is irrelevant. Nesting is decided by the order values of the aspects, which have documented defaults and can be configured.',
      },
      {
        claim: 'A circuit breaker and a retry do the same job, so one of them is enough.',
        correction:
          'Retry handles transient failures of individual calls. A circuit breaker stops calling a dependency that is failing persistently. They complement each other, and they interact.',
      },
    ],
    modelAnswer:
      'False, it records three. In Resilience4j\'s default aspect order the retry is outermost and the circuit breaker sits inside it, so every attempt goes through the breaker and is counted individually. I would keep two things in mind. First, when the breaker opens, the retry will by default also retry the call-not-permitted exception, so I add that to the ignored exceptions. Second, the window fills three times faster than the number of user requests suggests. If I wanted the breaker to judge logical calls instead, I would change the aspect order so that the breaker wraps the retry.',
    followUps: [
      {
        prompt: 'The breaker opens after the second attempt of a call. What does the caller experience with the default configuration, and how do you improve it?',
        difficulty: 'advanced',
        keyPoints: [
          'The third attempt is rejected immediately with `CallNotPermittedException`',
          'By default the retry treats it like any other exception and would retry it if attempts remained, after waiting',
          'List `CallNotPermittedException` in the retry\'s `ignore-exceptions` so that an open breaker fails fast',
          'Provide a fallback or map the exception to a clear 503 with a retry hint for the client',
        ],
      },
      {
        prompt: 'When would you put the circuit breaker outside the retry, and what changes in its behaviour?',
        difficulty: 'expert',
        keyPoints: [
          'The breaker then records one outcome per logical call: a call that succeeds on the second attempt counts as a success',
          'It opens later and only when retries no longer help, which suits dependencies with frequent brief blips',
          'It hides the raw failure rate of the dependency from the breaker\'s metrics',
          'While the breaker is open, no retries happen at all, which is the fail-fast behaviour you want',
          'Whichever order is chosen, it should be explicit in configuration and covered by a test with a failing stub',
        ],
      },
    ],
    prerequisites: ['Circuit breaker states', 'Retry with backoff', 'Spring AOP ordering'],
    versions: [{ tech: 'Resilience4j', range: '1.x and 2.x', note: 'Default aspect order as documented for the Spring Boot starters.' }],
    references: [
      {
        title: 'Resilience4j documentation: Getting Started with Spring Boot (aspect order)',
        url: 'https://resilience4j.readme.io/docs/getting-started-3',
        kind: 'official',
      },
      {
        title: 'Resilience4j documentation: Retry',
        url: 'https://resilience4j.readme.io/docs/retry',
        kind: 'official',
      },
    ],
    hints: ['Which of the two aspects is the outer one by default?'],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'spring-web-004',
    tags: ['hikaricp', 'connection-pool', 'connection-timeout', 'pool-exhaustion'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'The request that finds every pooled connection busy',
    prompt:
      'A Spring Boot 3 service uses HikariCP with default settings except `maximum-pool-size=10`. All 10 connections are currently checked out by requests in long transactions. An eleventh request now enters a `@Transactional` method.\n\nWhat happens to the eleventh request?',
    options: [
      {
        id: 'immediate-fail',
        text: 'It fails at once with an exception, because the pool has no free connection to hand out.',
        rationale:
          'HikariCP does not fail fast by default. The caller waits for a connection to be returned, up to `connectionTimeout`.',
      },
      {
        id: 'overflow',
        text: 'HikariCP opens a temporary eleventh connection and closes it when the request finishes.',
        rationale:
          '`maximumPoolSize` is a hard limit on idle plus in-use connections. HikariCP has no overflow mechanism.',
      },
      {
        id: 'wait-then-fail',
        text: 'It waits up to 30 seconds for a connection to be returned, then fails with an `SQLException`.',
        rationale:
          'Correct. The default `connectionTimeout` is 30,000 ms. When it expires, HikariCP throws `SQLTransientConnectionException`, which Spring reports as a failure to open the transaction.',
      },
      {
        id: 'wait-forever',
        text: 'Its thread blocks until another request returns a connection to the pool, however long that takes.',
        rationale:
          'With the default settings the wait is bounded by `connectionTimeout`, 30 seconds. An effectively unbounded wait would have to be configured explicitly, and would be a poor idea.',
      },
    ],
    answer: 'wait-then-fail',
    explanation:
      'The transaction manager needs a connection to begin the transaction, so the request asks the pool for one. HikariCP\'s behaviour when the pool is exhausted:\n\n- the calling thread **waits** for a connection to be returned;\n- the wait is bounded by `connectionTimeout`, **30 seconds** by default;\n- if no connection becomes available in time, it throws `SQLTransientConnectionException` ("Connection is not available, request timed out after 30000ms"). Spring wraps the failure in `CannotCreateTransactionException`.\n\nThe pool never grows beyond `maximumPoolSize`. By default `minimumIdle` equals `maximumPoolSize`, so HikariCP behaves as a fixed-size pool.\n\nThe important consequence is that the waiting request holds its own request thread for the whole wait. When connections are held for a long time, request threads pile up behind the pool, and the service stops responding although the database may be nearly idle.',
    productionImplications:
      'A 30-second default wait is longer than most client timeouts, so callers give up and retry while the server keeps working on abandoned requests, which amplifies the overload. Set `connectionTimeout` below the end-to-end request budget, alert on `hikaricp_connections_pending` and on acquisition time, and look at connection usage time to find what holds connections (often remote calls inside transactions). `leakDetectionThreshold` helps find code paths that never return a connection.',
    misconceptions: [
      {
        claim: 'When the pool is exhausted, new requests fail immediately.',
        correction:
          'They wait up to `connectionTimeout`, 30 seconds by default, which ties up request threads and often looks like a hang rather than an error.',
      },
      {
        claim: 'A connection pool grows under load and shrinks when idle.',
        correction:
          'HikariCP never exceeds `maximumPoolSize`. With the default `minimumIdle` equal to the maximum, it is effectively a fixed-size pool.',
      },
    ],
    modelAnswer:
      'It waits. HikariCP blocks the calling thread until a connection comes back, for up to connectionTimeout, which defaults to thirty seconds. If none is returned in time it throws an SQLTransientConnectionException, and Spring reports that it could not open the transaction. The pool never exceeds its maximum size. In practice I set the timeout well below the request budget and alert on pending connections, because thirty seconds of waiting usually turns slow transactions into a pile-up of request threads.',
    followUps: [
      {
        prompt: 'Dashboards show pending connection requests rising while the database CPU is at 10%. What do you look at next?',
        difficulty: 'intermediate',
        keyPoints: [
          'Connection usage time per checkout: long hold times mean work is done while holding a connection',
          'Remote calls, slow serialisation or open-in-view lazy loading inside the connection hold',
          'Thread dumps showing threads waiting in the pool versus threads holding connections',
          'Leak detection for connections that are never returned',
        ],
      },
    ],
    prerequisites: ['Connection pools', 'Declarative transactions'],
    versions: [{ tech: 'HikariCP', range: '5.x and 6.x', note: 'Defaults: maximumPoolSize 10, connectionTimeout 30 s, minimumIdle equal to maximumPoolSize.' }],
    references: [
      {
        title: 'HikariCP README: configuration (connectionTimeout, maximumPoolSize, minimumIdle)',
        url: 'https://github.com/brettwooldridge/HikariCP',
        kind: 'official',
      },
      {
        title: 'Spring Boot reference: SQL Databases (connection pool configuration)',
        url: 'https://docs.spring.io/spring-boot/reference/data/sql.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 50,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'spring-web-005',
    tags: ['hikaricp', 'pool-sizing', 'littles-law', 'capacity'],
    difficulty: 'intermediate',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Connections in use per instance at peak',
    prompt:
      'A checkout service runs as 6 identical instances behind a load balancer that spreads traffic evenly. At peak the whole service handles 1,200 requests per second. Every request runs exactly one transaction, and a connection is checked out of the pool for 35 ms on average per request.\n\nOn average, how many connections are in use at the same time in **one** instance at peak?',
    unit: 'connections',
    expected: 7,
    fullWithinPct: 10,
    partialWithinFactor: 2,
    explanation:
      'Little\'s law: the average number of items in a system equals the arrival rate times the average time each item spends in it, `L = λ × W`.\n\n1. Arrival rate per instance: 1,200 / 6 = **200 requests per second**.\n2. Time each request holds a connection: 35 ms = **0.035 s**.\n3. Connections in use on average: 200 × 0.035 = **7**.\n\nThis is an average. Arrivals are bursty and hold times vary, so the pool needs headroom above 7, and the right size is checked against the pending-connection and acquisition-time metrics under real load. The calculation also shows which lever matters most: halving the hold time, for example by moving a remote call out of the transaction, halves the connections needed, while adding instances multiplies the total number of database connections (here 6 × the pool size) that PostgreSQL has to serve.',
    productionImplications:
      'Pool size is a property of the whole fleet: 6 instances with a pool of 20 means up to 120 server connections, and autoscaling to 15 instances means 300, which may exceed `max_connections` or overwhelm the database with concurrent work. Size pools from measured hold times and the database\'s capacity, not from request thread counts. Track connection usage time as a first-class metric; it is the `W` in the formula and the number regressions change.',
    misconceptions: [
      {
        claim: 'The pool should be as large as the number of request threads.',
        correction:
          'Connections are needed only while a request is inside a transaction. Little\'s law gives the concurrency actually required, which is usually far below the thread count.',
      },
      {
        claim: 'A bigger pool always increases throughput.',
        correction:
          'Beyond what the database can execute in parallel, more connections add contention and context switching on the server. Throughput is limited by the database, and hold time is the lever.',
      },
    ],
    modelAnswer:
      'Little\'s law: concurrency equals arrival rate times time in the system. Each instance gets 1,200 divided by 6, so 200 requests per second, and each holds a connection for 0.035 seconds, so on average 7 connections are busy. I would size the pool with headroom above that, maybe 10 to 12, verify it with the pending and acquisition-time metrics, and remember that the database sees six times the pool size. The biggest lever is the hold time, not the pool size.',
    followUps: [
      {
        prompt: 'A release adds a 120 ms call to a fraud service inside the same transaction. Recompute, and explain what you would change.',
        difficulty: 'intermediate',
        keyPoints: [
          'Hold time becomes 155 ms, so 200 × 0.155 = 31 connections on average per instance',
          'With a pool of 10 to 12, requests queue in the pool and latency explodes',
          'Moving the remote call before or after the transaction restores the 35 ms hold time',
          'Raising the pool to over 31 per instance means over 186 connections fleet-wide, which the database may not sustain',
        ],
      },
    ],
    prerequisites: ['Little\'s law', 'Connection pools'],
    versions: [],
    references: [
      {
        title: 'HikariCP wiki: About Pool Sizing',
        url: 'https://github.com/brettwooldridge/HikariCP/wiki/About-Pool-Sizing',
        kind: 'official',
      },
      {
        title: 'Performance Modeling and Design of Computer Systems (Mor Harchol-Balter)',
        kind: 'book',
        locator: 'Chapter 6, Little\'s Law and other operational laws',
      },
    ],
    hints: ['Multiply the request rate of one instance by the time each request holds a connection.'],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'spring-web-006',
    tags: ['spring-security', 'authorize-http-requests', 'request-matchers', 'access-control'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'Ordinary users can open the admin reports',
    prompt:
      'A Spring Boot 3 resource server (Spring Security 6) exposes `GET /api/admin/reports`. A penetration test shows that any user with a valid token can call it, although it is meant for administrators only.\n\nSelect the line that causes ordinary users to be granted access.',
    snippet: {
      language: 'java',
      code: code`
        @Bean
        SecurityFilterChain api(HttpSecurity http) throws Exception {
            http
                .authorizeHttpRequests(auth -> auth
                    .requestMatchers("/actuator/health").permitAll()
                    .requestMatchers("/api/**").authenticated()
                    .requestMatchers("/api/admin/**").hasRole("ADMIN")
                    .anyRequest().denyAll())
                .oauth2ResourceServer(rs -> rs.jwt(Customizer.withDefaults()));
            return http.build();
        }
      `,
    },
    answer: [6],
    lineNotes: {
      '5': 'Leaving the health endpoint open is a common, deliberate choice for load balancer probes and does not affect the admin path.',
      '7': 'This rule is never reached for `/api/admin/reports`, because an earlier rule already matched. It also hides a second problem: with default JWT settings, authorities are `SCOPE_...`, so `hasRole("ADMIN")` would deny everyone unless roles are mapped from a claim.',
      '8': 'Denying everything not matched above is good practice and is not the cause.',
    },
    explanation:
      '`authorizeHttpRequests` rules are evaluated **in declaration order, and the first matching rule decides**. For `GET /api/admin/reports`:\n\n1. line 5: `/actuator/health` does not match;\n2. line 6: `/api/**` matches, and the rule is `authenticated()`. Any user with a valid token is allowed, and evaluation stops.\n\nThe `hasRole("ADMIN")` rule on line 7 is never consulted for that path. The fix is to order rules from most specific to least specific: put `/api/admin/**` before `/api/**`.\n\nThere is a second latent problem that appears once the order is fixed. With `jwt(Customizer.withDefaults())`, Spring Security derives authorities from the token\'s `scope` or `scp` claim with the prefix `SCOPE_`. `hasRole("ADMIN")` checks for `ROLE_ADMIN`, which such a token never has, so administrators would be denied. Either map a roles claim with a `JwtAuthenticationConverter`, or express the rule as `hasAuthority("SCOPE_reports:admin")`.',
    productionImplications:
      'Broken access control through rule ordering passes functional tests that only use administrator tokens. Write authorization tests per endpoint and role that assert denials as well as grants, for example with `@WebMvcTest` and `jwt()` request post-processors. Defence in depth with method security (`@PreAuthorize`) on admin services means a URL-rule mistake does not expose the data by itself. Review security configuration changes with the same care as code that handles money.',
    misconceptions: [
      {
        claim: 'Spring Security applies the most specific matching rule, regardless of order.',
        correction:
          'Rules are checked in the order they are declared, and the first match wins. Specific rules must come before general ones.',
      },
      {
        claim: '`hasRole("ADMIN")` works with any authentication mechanism as long as the user is an administrator.',
        correction:
          'It checks for the authority `ROLE_ADMIN`. With default JWT handling the authorities are scopes prefixed with `SCOPE_`, so roles must be mapped explicitly.',
      },
    ],
    modelAnswer:
      'Line 6. Authorization rules are evaluated in order and the first match wins, so a request to the admin reports matches the broad api rule, which only requires authentication, and the admin rule below it is never reached. I would move the admin matcher above the general one. And I would fix a second issue at the same time: with default JWT settings the authorities are SCOPE-prefixed scopes, so hasRole ADMIN would deny every token until I map a roles claim or check a scope authority instead. Then I would add tests that assert a normal user gets 403 on that path.',
    followUps: [
      {
        prompt: 'How would you add method-level security as a second layer for the admin service, and what are its own pitfalls?',
        difficulty: 'advanced',
        keyPoints: [
          'Enable `@EnableMethodSecurity` and annotate service methods with `@PreAuthorize`',
          'It protects the service from every entry point, including message listeners and schedulers',
          'It is proxy-based, so self-invocation bypasses it',
          'Its failures produce `AccessDeniedException` inside the dispatcher, which exception handlers must map to 403 rather than 500',
        ],
      },
    ],
    prerequisites: ['Spring Security filter chain', 'JWT bearer tokens'],
    versions: [
      { tech: 'Spring Security', range: '6.x and 7.x', note: 'authorizeHttpRequests with requestMatchers; authorities from scope claims with the SCOPE_ prefix by default.' },
    ],
    references: [
      {
        title: 'Spring Security reference: Authorize HttpServletRequests',
        url: 'https://docs.spring.io/spring-security/reference/servlet/authorization/authorize-http-requests.html',
        kind: 'official',
      },
      {
        title: 'Spring Security reference: OAuth 2.0 Resource Server JWT (extracting authorities)',
        url: 'https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/jwt.html',
        kind: 'official',
      },
    ],
    hints: ['Which rule is the first one to match `/api/admin/reports`?'],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'spring-web-007',
    tags: ['virtual-threads', 'tomcat', 'hikaricp', 'pinning', 'concurrency-limits'],
    difficulty: 'advanced',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Switching an MVC service to virtual threads',
    prompt:
      'A Spring MVC service on Tomcat (Spring Boot 3.4, Java 21) has a HikariCP pool of 20 connections and handles bursts of up to 2,000 concurrent requests, most of which run a short database transaction. The team sets `spring.threads.virtual.enabled=true` and changes nothing else.\n\nWhich statements are correct? Select all that apply.',
    options: [
      {
        id: 'thread-limit-gone',
        text: '`server.tomcat.threads.max` (200 by default) no longer limits how many requests are processed concurrently.',
        rationale:
          'Correct. Requests run on virtual threads, and thread-pool sizing properties no longer have an effect. Concurrency is now bounded by other limits, such as Tomcat\'s connection limit and downstream resources.',
      },
      {
        id: 'pool-is-limit',
        text: 'The HikariCP pool becomes the effective concurrency limit for database work: requests beyond 20 wait for a connection.',
        rationale:
          'Correct. They wait for up to `connectionTimeout`. Many more requests now reach the transactional code at once, and all of them compete for 20 connections. Previously 200 platform threads acted as a coarse limiter in front of the pool.',
      },
      {
        id: 'non-blocking-jdbc',
        text: 'JDBC calls become non-blocking, so one connection can serve several concurrent transactions and the pool can be made smaller.',
        rationale:
          'JDBC is still blocking; a blocked virtual thread simply releases its carrier thread. A connection is still held for the whole transaction, so the number of connections needed is unchanged.',
      },
      {
        id: 'pinning-21',
        text: 'On Java 21, a virtual thread that blocks inside `synchronized` pins its carrier thread; Java 24 removes this for monitors.',
        rationale:
          'Correct. JEP 491, delivered in Java 24, lets virtual threads unmount while holding monitors. On Java 21 to 23, blocking inside `synchronized` (in application code or libraries) keeps the carrier occupied, and Spring Boot\'s documentation recommends Java 24 or later.',
      },
      {
        id: 'threadlocal-broken',
        text: '`@Transactional` stops working, because virtual threads do not support `ThreadLocal` and Spring binds the transaction\'s connection to the thread.',
        rationale:
          'Virtual threads support thread-locals, and Spring\'s thread-bound transaction management works unchanged for a request handled on one virtual thread. Very large thread-local caches per thread become a memory concern, not a correctness one.',
      },
      {
        id: 'pool-2000',
        text: 'The recommended adjustment is to raise the pool to 2,000 connections so that no request waits and the database absorbs the extra concurrency.',
        rationale:
          'The database cannot execute 2,000 concurrent transactions efficiently, and with several instances the total would exceed typical `max_connections`. Size the pool for the database and limit concurrency in front of it.',
      },
    ],
    answer: ['thread-limit-gone', 'pool-is-limit', 'pinning-21'],
    explanation:
      'With virtual threads enabled, Spring Boot runs Tomcat request handling (and other executors it configures) on virtual threads. A blocked virtual thread unmounts from its carrier, so blocking is cheap and the number of threads stops being the limit. The Spring Boot documentation states that thread-pool properties no longer have an effect.\n\nThat moves the bottleneck rather than removing it:\n\n- Previously, at most 200 requests were inside the application at once, and at most those could compete for 20 connections. Now up to 2,000 can, so up to 1,980 wait in HikariCP. The pool, not the thread count, now decides throughput, and `connectionTimeout` decides how long requests wait before failing.\n- JDBC remains blocking I/O; virtual threads make the waiting cheap, not shorter. Each transaction still needs a connection for its full duration.\n- **Pinning**: on Java 21 to 23, a virtual thread that blocks inside a `synchronized` block cannot unmount, so it occupies one of the few carrier threads. JEP 491 (Java 24) fixed this for monitors. Blocking in native code still pins.\n\nThe practical design consequence: protect scarce downstream resources with explicit limits (a bulkhead or semaphore, a sensible pool `connectionTimeout`, load shedding) instead of relying on the thread pool as an accidental limiter.',
    productionImplications:
      'Teams often see higher latency and pool timeouts after enabling virtual threads, because the old thread pool was silently protecting the database. Before the switch, decide on explicit concurrency limits, review `connectionTimeout`, and load-test with realistic bursts. On Java 21, check for pinning with JFR (`jdk.VirtualThreadPinned` events); prefer Java 24 or later. Virtual threads are daemon threads, so applications kept alive only by scheduled tasks need `spring.main.keep-alive=true`.',
    misconceptions: [
      {
        claim: 'Virtual threads make blocking calls non-blocking.',
        correction:
          'The call still blocks the virtual thread for the same time. What changes is that the carrier platform thread is released, so blocked threads are cheap.',
      },
      {
        claim: 'With virtual threads you no longer need to think about concurrency limits.',
        correction:
          'Thread count stops being a limit, so limits on scarce resources such as connections and downstream capacity must be explicit.',
      },
    ],
    modelAnswer:
      'Requests now run on virtual threads, so Tomcat\'s two-hundred-thread pool no longer caps concurrency. That sounds good, but it means far more requests reach the transactional code at once and all of them queue for twenty connections, so the Hikari pool and its connection timeout become the real limit. JDBC is still blocking; virtual threads only make the waiting cheap, so I would not shrink the pool, and I would certainly not grow it to two thousand. On Java 21, blocking inside synchronized pins the carrier thread; Java 24 fixed that with JEP 491. Thread-locals and transactions keep working. I would add an explicit concurrency limit in front of the database and load-test bursts before enabling it.',
    followUps: [
      {
        prompt: 'How would you implement an explicit concurrency limit in front of the database in this service, and how do you choose its value?',
        difficulty: 'advanced',
        keyPoints: [
          'A semaphore or Resilience4j bulkhead around the transactional entry points, sized near the pool size',
          'Fail fast or wait briefly when the limit is reached, returning 503 with a retry hint rather than queueing for 30 seconds',
          'Choose the value from Little\'s law and database capacity, then validate with load tests and pending-connection metrics',
          'Keep the HikariCP connectionTimeout shorter than the request budget as a backstop',
        ],
      },
    ],
    prerequisites: ['Virtual threads', 'Connection pools', 'Servlet thread model'],
    versions: [
      { tech: 'Spring Boot', range: '3.2+', note: 'spring.threads.virtual.enabled; thread-pool properties have no effect when it is on.' },
      { tech: 'Java', range: '21 to 23', note: 'Blocking inside synchronized pins the carrier thread.' },
      { tech: 'Java', range: '24+', note: 'JEP 491: synchronized no longer pins virtual threads.' },
    ],
    references: [
      {
        title: 'Spring Boot reference: SpringApplication (virtual threads)',
        url: 'https://docs.spring.io/spring-boot/reference/features/spring-application.html',
        kind: 'official',
      },
      {
        title: 'JEP 491: Synchronize Virtual Threads without Pinning',
        url: 'https://openjdk.org/jeps/491',
        kind: 'spec',
      },
      {
        title: 'JEP 444: Virtual Threads',
        url: 'https://openjdk.org/jeps/444',
        kind: 'spec',
      },
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', fingerprint: 'e8c0dd1a15c0f680', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against Spring Boot reference, virtual threads, and Oracle Java 21 virtual threads guide (JEP 491 page returned 403; its title and JDK 24 target were confirmed through inside.java).' },
  },
  {
    id: 'spring-web-008',
    tags: ['spring-security', 'jwt', 'resource-server', 'key-rotation', 'multi-tenancy'],
    difficulty: 'expert',
    format: 'open-ended',
    interaction: 'open',
    title: 'Validating JWTs from two identity providers in a resource server',
    prompt:
      'Your Spring Boot 3 API, configured as an OAuth 2.0 resource server, currently accepts JWTs from one identity provider using `spring.security.oauth2.resourceserver.jwt.issuer-uri`. After an acquisition it must also accept tokens from a second provider for a transition period of a year. Tokens from both carry different claim layouts for roles.\n\nWalk through what Spring Security validates today, what you would change, and what can go wrong in operation.',
    rubric: [
      { id: 'defaults', text: 'Describes default validation: signature with keys from the issuer\'s JWK set, `iss` matching the configured issuer, `exp` and `nbf` with a 60-second clock skew', weight: 3, level: 'must' },
      { id: 'audience', text: 'Notices that the audience is not validated by default and adds an `aud` check so tokens issued for other APIs are rejected', weight: 3, level: 'must' },
      { id: 'multi-issuer', text: 'Proposes issuer-based selection (for example `JwtIssuerAuthenticationManagerResolver` with an explicit allow-list of issuers), not trusting the `iss` claim before validation', weight: 3, level: 'must' },
      { id: 'authorities', text: 'Maps each provider\'s role claims to one internal set of authorities with a per-issuer converter, instead of leaking provider-specific claims into authorization rules', weight: 2, level: 'senior' },
      { id: 'keys', text: 'Explains key handling: JWK sets are fetched lazily and cached (five minutes by default), key rotation, and the effect of an identity provider outage on validation', weight: 2, level: 'senior' },
      { id: 'testing', text: 'Plans tests with tokens from both issuers, expired and wrong-audience tokens, and unknown issuers', weight: 1, level: 'senior' },
      { id: 'transition', text: 'Treats the transition as a project: user identity mapping between providers, metrics per issuer, and a planned removal date for the second issuer', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Decodes tokens without verifying the signature to read the issuer and pick a key',
      'Accepts any issuer that publishes a JWK set',
      'Believes the resource server calls the identity provider for every request by default',
      'Hard-codes provider-specific claim names throughout the authorization rules',
    ],
    explanation:
      '**What happens today.** With `issuer-uri`, Spring Security discovers the provider\'s metadata and JWK set URL lazily, on the first request with a token, so start-up does not depend on the provider. For each token it verifies the signature with the provider\'s keys, checks that `iss` equals the configured issuer, and checks `exp` and `nbf` with a default clock skew of 60 seconds. Only `RS256` is trusted unless other algorithms are configured. Authorities come from the `scope` or `scp` claim, prefixed with `SCOPE_`. The **audience is not validated by default**, so a token the same provider issued for a different API is accepted unless an `aud` check is configured (in Boot, `spring.security.oauth2.resourceserver.jwt.audiences`).\n\n**Two issuers.** Spring Security supports this with `JwtIssuerAuthenticationManagerResolver`: it reads the `iss` claim only to choose an authentication manager from an **explicit allow-list**, and that manager then fully validates the token with that issuer\'s keys and rules. An unknown issuer is rejected before any key is fetched. Each issuer gets its own `JwtDecoder` with its own validators (issuer, timestamps, audience) and its own `JwtAuthenticationConverter` that maps the provider\'s role claims to a common internal set of authorities, so `@PreAuthorize` rules and URL rules stay provider-neutral.\n\n**Keys and availability.** JWK sets are cached in memory (five minutes by default) and refreshed, so normal key rotation by a provider is picked up. If a provider becomes unreachable, tokens signed with cached keys keep validating only while the cached set is still fresh. Once the cache has expired the set must be fetched again, and unless the decoder is built with an outage-tolerant key source (an opt-in feature of the underlying Nimbus library), validation for that issuer fails until the provider answers. A token signed with a new key cannot be verified until the JWK set can be fetched. Monitor validation failures per issuer and per reason.\n\n**The transition.** The same person may exist in both providers with different subject identifiers, so data keyed by `sub` needs a mapping. Emit metrics on token counts per issuer to know when the second provider can be retired, and put that removal date in the plan; temporary trust relationships tend to become permanent.',
    productionImplications:
      'Accepting tokens from an additional issuer widens the trust boundary of the API: every application that can obtain a token from that provider for the right audience can now call it. Keep the allow-list in configuration under change control, validate audience for every issuer, and log the issuer with each authenticated request for audits. Load-test the first requests after start-up and after cache expiry, since lazy discovery and JWK fetching add latency and depend on the provider being reachable.',
    misconceptions: [
      {
        claim: 'A resource server validates a JWT by calling the identity provider for each request.',
        correction:
          'JWT validation is local: signature, issuer and timestamps are checked with cached public keys. Only opaque tokens require introspection calls.',
      },
      {
        claim: 'If the signature and expiry are valid, the token is meant for this API.',
        correction:
          'Without an audience check, any token from the trusted issuer is accepted, including tokens issued for other services.',
      },
    ],
    modelAnswer:
      'Today the resource server lazily discovers the issuer\'s metadata and JWK set on the first request, then for each token verifies the signature with cached keys, checks that iss matches, and checks exp and nbf with sixty seconds of clock skew. Authorities come from the scope claim with a SCOPE prefix. One gap I would close regardless: the audience is not checked by default, so I would add an audience validator.\n\nFor two providers I would use the issuer-based authentication manager resolver with an explicit allow-list of the two issuers. It only peeks at iss to choose the manager; full validation then happens with that issuer\'s keys and validators, and unknown issuers are rejected outright. Each issuer gets its own converter that maps its role claims to our internal authorities, so the authorization rules do not care where the token came from.\n\nOperationally, keys are cached for five minutes and then refreshed, so rotation works, but a provider outage means new signing keys cannot be fetched, and once the cache expires validation fails unless the key source tolerates outages. I would track requests and failures per issuer, plan how the same user maps across both providers\' subject ids, and set a date for removing the second issuer, using the metrics to confirm nobody still depends on it.',
    followUps: [
      {
        prompt: 'The second provider signs tokens with a key that is not yet in your cached JWK set, right after a rotation. Walk through what happens, and what you would monitor.',
        difficulty: 'expert',
        keyPoints: [
          'Signature verification needs the public key identified by the token header; it is missing from the cached set',
          'The decoder refreshes the JWK set from the provider; if the provider is reachable, validation succeeds after the refresh',
          'If the provider is unreachable, those tokens fail with 401; tokens signed with cached keys still work only until the cached set expires, unless an outage-tolerant key source is configured',
          'Monitor 401 rates by issuer and failure reason, and JWK fetch latency and errors',
        ],
        modelAnswer:
          'The token header names a key id that the cached JWK set does not contain, so the decoder cannot verify the signature with what it has and fetches the JWK set again. If the provider is reachable, the new key is there and validation succeeds, with one slower request. If the provider is down at that moment, every token signed with the new key gets a 401 while older tokens still pass until the cached key set expires, which looks like a partial, user-dependent outage. So I would monitor 401s per issuer and per failure reason, and the latency and errors of JWK fetches, and agree with the provider that new keys are published in the JWK set before they are used for signing.',
      },
      {
        prompt: 'Security asks whether the API could instead require tokens to be exchanged for tokens from the original provider at the edge. Compare that with accepting both issuers in every service.',
        difficulty: 'expert',
        keyPoints: [
          'Token exchange (RFC 8693) at a gateway gives services one issuer, one audience model and one claim layout',
          'It centralises trust decisions and claim mapping, so each service stays simple',
          'It adds a hop, a critical dependency at the edge, and the need to carry user identity across providers',
          'Accepting both issuers per service is quicker for one API but multiplies configuration and risk across many services',
        ],
        modelAnswer:
          'Exchanging at the edge means a gateway validates the second provider\'s token and swaps it, through token exchange, for one issued by our main provider with our audience and claim layout. Every service behind it keeps trusting a single issuer, and claim mapping and trust decisions live in one place, which is a real security win if many services are affected. The costs are an extra hop and a component on the critical path, plus the identity mapping between providers has to happen there. For a single API, accepting both issuers directly is faster to ship; across dozens of services I would prefer the exchange, because otherwise every team implements and maintains the dual-issuer configuration and every one of them is a place to get it wrong.',
      },
    ],
    prerequisites: ['OAuth 2.0 and JWT', 'Spring Security filter chain', 'Public key signatures'],
    versions: [
      { tech: 'Spring Security', range: '6.x and 7.x', note: 'Lazy issuer discovery, 60-second default clock skew, JWK set cached for five minutes by default. Key handling and issuer selection were tested on 6.5.11 and 7.2.0.' },
    ],
    references: [
      {
        title: 'Spring Security reference: OAuth 2.0 Resource Server JWT',
        url: 'https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/jwt.html',
        kind: 'official',
        locator: 'Minimal configuration; Startup expectations; Specifying audiences; How JWT authentication works (clock skew, JWK set caching)',
      },
      {
        title: 'Spring Security reference: OAuth 2.0 Resource Server Multi-tenancy',
        url: 'https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/multitenancy.html',
        kind: 'official',
        locator: 'JwtIssuerAuthenticationManagerResolver',
      },
      {
        title: 'RFC 8725: JSON Web Token Best Current Practices',
        url: 'https://www.rfc-editor.org/rfc/rfc8725',
        kind: 'spec',
        locator: '3.1 Perform Algorithm Verification; 3.8 Validate Issuer and Subject; 3.9 Use and Validate Audience',
      },
      {
        title: 'RFC 8693: OAuth 2.0 Token Exchange',
        url: 'https://www.rfc-editor.org/rfc/rfc8693',
        kind: 'spec',
        locator: 'Abstract; 1 Introduction',
      },
    ],
    estimatedSeconds: 480,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references', 'explanation', 'rubric', 'versions'],
      limitations:
        'Defaults checked against the Spring Security reference and RFCs 8725 and 8693. Issuer selection, lazy discovery, JWK caching and refresh, outage behaviour and per-issuer converters were confirmed by an integration test on Spring Security 6.5.11 and 7.2.0 (docs/verification/evidence/spring-web-008). Transition advice is judgement.',
      fingerprint: '96c52a80d44818b1',
    },
  },
  {
    id: 'spring-web-009',
    tags: ['validation', 'bean-validation', 'request-body', 'valid', 'spring-mvc'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'Invalid orders accepted although the request class has constraints',
    prompt:
      'A Spring Boot 3 application (`spring-boot-starter-web` and `spring-boot-starter-validation` are on the classpath) exposes `POST /orders`. The request class declares constraints, but a client that sends `{"customerId": "", "quantity": -3}` receives `201 Created` and an order with quantity -3 is stored.\n\nSelect the line that causes the constraints to be ignored.',
    snippet: {
      language: 'java',
      code: code`
        public record CreateOrderRequest(
                @NotBlank String customerId,
                @Positive int quantity) {}
        @RestController
        @RequestMapping("/orders")
        class OrderController {
            private final OrderService orders;
            OrderController(OrderService orders) { this.orders = orders; }
            @PostMapping
            ResponseEntity<OrderDto> create(@RequestBody CreateOrderRequest request) {
                OrderDto created = orders.place(request.customerId(), request.quantity());
                return ResponseEntity.created(URI.create("/orders/" + created.id())).body(created);
            }
        }
      `,
    },
    answer: [10],
    lineNotes: {
      '2': 'Correct use of a Bean Validation constraint: a customer id must contain at least one non-whitespace character. The annotation is fine; it is just never evaluated here.',
      '3': 'A correct constraint for a quantity that must be greater than zero. Constraints on record components apply to the record\'s accessors and fields.',
      '12': 'Returning `201 Created` with a `Location` header is the right response for a successful create. The problem is that the method is reached with invalid data.',
    },
    explanation:
      'Constraint annotations such as `@NotBlank` and `@Positive` are only metadata. Something has to ask the validator to check an object. In Spring MVC, an `@RequestBody` argument is validated when it is annotated with `jakarta.validation.Valid` or with Spring\'s `@Validated`. The `create` method on line 10 has neither, so the body is deserialised and passed to the service unchecked. Adding `@Valid` makes Spring MVC validate the object before the method runs. If a constraint fails, a `MethodArgumentNotValidException` is thrown and, by default, answered with `400 Bad Request` (Spring Framework reference, `@RequestBody`). If you prefer to handle failures inside the method, add an `Errors` or `BindingResult` parameter right after the validated one. Validation of a nested object needs `@Valid` on the field too, and the service layer should still defend its invariants, since not every caller comes through the controller.',
    productionImplications:
      'Missing `@Valid` is easy to miss, because everything works for well-formed data and the constraints look as if they were active. A test that sends an invalid body and expects `400` catches it. Decide how validation failures are reported: a global handler (`@RestControllerAdvice`) can turn `MethodArgumentNotValidException` into a consistent error body that lists every invalid field, ideally as RFC 9457 problem details. Validate at the boundary for shape and range, and enforce business rules, such as stock levels, in the domain layer, because they cannot be known from the request alone.',
    misconceptions: [
      {
        claim: 'Annotating the fields of a request class with constraints is enough to have them enforced.',
        correction: 'Something must trigger validation: `@Valid` or `@Validated` on the controller parameter, or a call to a `Validator`. Without it the annotations are ignored.',
      },
      {
        claim: 'The validation starter makes Spring validate every request body by default.',
        correction: 'The starter provides the validator. Which arguments are validated is decided by `@Valid` or `@Validated` on them.',
      },
    ],
    modelAnswer:
      'Line 10. The constraints on the record are never evaluated, because the @RequestBody parameter has no @Valid or @Validated. Spring MVC only validates a request body when asked. With @Valid, a violation raises MethodArgumentNotValidException, which becomes a 400 by default, and I would map it in a controller advice to a consistent error body listing all failed fields. I would also add a test posting an invalid body and expecting 400, and keep business rules in the service because they cannot be checked from the request alone.',
    followUps: [
      {
        prompt: 'Which status code would you return for a body that parses but breaks a constraint, and why do teams disagree between 400 and 422?',
        difficulty: 'intermediate',
        keyPoints: [
          'Spring answers 400 by default; 422 Unprocessable Content says the syntax is fine but the content cannot be processed',
          'Either is defensible if used consistently and documented in the contract',
          'The body should list every invalid field in a machine-readable form, not stop at the first',
        ],
      },
    ],
    prerequisites: ['Spring MVC controllers', 'Bean Validation annotations'],
    versions: [
      { tech: 'Spring Boot', range: '3.x', note: 'Bean Validation is in the jakarta.validation package and needs spring-boot-starter-validation on the classpath.' },
    ],
    references: [
      {
        title: 'Spring Framework reference: @RequestBody',
        url: 'https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods/requestbody.html',
        kind: 'official',
      },
      {
        title: 'Spring Framework reference: Validation in Spring MVC',
        url: 'https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-validation.html',
        kind: 'official',
      },
    ],
    hints: ['What tells Spring MVC to run the validator on the request body?'],
    estimatedSeconds: 70,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims', 'compiled', 'executed', 'output'], limitations: 'Snippet compiled and run in MockMvc with Spring Framework 6.1.14 and Hibernate Validator 8.0.1: 201 without @Valid, 400 with it; line 10 is correct. Not run inside a full Spring Boot 3 application; the reference text on @RequestBody was read.', fingerprint: '8dd7de5a1ae7323d' },
  },
  {
    id: 'spring-web-010',
    tags: ['logging', 'log-levels', 'slf4j', 'structured-logging', 'pii', 'exceptions'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Which of these log statements are good practice',
    prompt:
      'A team writes logging guidelines for a Java checkout service that uses SLF4J. Their convention is: `ERROR` means a person should look at it, `WARN` means something degraded but the service recovered by itself, `INFO` records business events, and `DEBUG` is for diagnosis and is off in production. Logs are read by a log platform, so lines should be parseable. Select **all** the statements that follow good practice.',
    options: [
      {
        id: 'info-event',
        text: '`log.info("order placed orderId={} customerId={} totalCents={}", order.id(), order.customerId(), order.totalCents());`',
        rationale:
          'Good. A business event at `INFO`, with stable key=value fields that a log platform can parse, ids rather than personal data, and `{}` placeholders so no string is built when the level is disabled.',
      },
      {
        id: 'warn-retry',
        text: '`log.warn("payment provider timed out, retrying attempt={}/3 orderId={}", attempt, orderId);`',
        rationale:
          'Good. A recoverable degradation is a warning: nobody needs to act yet, but a rise in these lines is a useful signal.',
      },
      {
        id: 'handler-once',
        text: 'In the global exception handler: `log.error("Unhandled exception requestId={}", requestId, ex);`',
        rationale:
          'Good. The failure is logged once, where it is finally handled, with the exception as the last argument so that the stack trace and its causes are written, and with a correlation id to find the request.',
      },
      {
        id: 'decline-error',
        text: '`log.error("Card declined orderId={}", orderId);` for every card that the issuer declines.',
        rationale:
          'A declined card is an expected business outcome, not a fault of the service. At `ERROR` it would raise alerts and bury real failures, so it belongs at `INFO`, or in a metric.',
      },
      {
        id: 'debug-concat',
        text: '`log.debug("Loaded user " + objectMapper.writeValueAsString(user));` in the request path.',
        rationale:
          'The string is built and the object serialised even when `DEBUG` is off, because the argument is evaluated before the call. It also writes the whole user, probably including personal data, into the logs.',
      },
      {
        id: 'password',
        text: '`log.info("Login attempt user={} password={}", username, password);` to help support check failed logins.',
        rationale:
          'Credentials and other secrets must never be logged. Log the user name and the outcome, not the password.',
      },
      {
        id: 'log-and-rethrow',
        text: 'In the repository: `catch (SQLException e) { log.error("db failed", e); throw new RepositoryException("db failed", e); }`',
        rationale:
          'Logging and rethrowing writes the same failure once in every layer it passes through, which makes the log noisy and misleading. Wrap the exception with its cause and let the layer that handles it log it.',
      },
    ],
    answer: ['info-event', 'warn-retry', 'handler-once'],
    explanation:
      'A log line is a record for a reader who was not there. Good practice has a few parts. **Levels** express who must act: with the usual convention, `ERROR` is for a failure that needs attention, `WARN` for degraded but handled situations, `INFO` for business events and lifecycle, `DEBUG` and `TRACE` for diagnosis. Expected outcomes, like a declined card or a validation failure, are not errors of the service. **Structure** matters because machines read logs: use a consistent format, stable key=value or JSON fields, a timestamp and a correlation id that you also pass downstream. **Cost**: use `{}` placeholders (SLF4J) so that the message is only formatted when the level is enabled, and never serialise large objects for a message that may not be written. **Content**: never log secrets or unnecessary personal data. **Exceptions**: pass the throwable as the last argument so the stack trace is kept, and log it **once**, where it is handled, not in every layer that rethrows it.',
    productionImplications:
      'Logging is a production dependency: it consumes CPU, disk and money, and a log platform bills by volume. Expected failures logged at `ERROR` train people to ignore alerts. Logs that contain personal data or tokens become a data breach and a compliance problem, and are hard to purge. Without correlation ids, a request that crosses services cannot be followed. Make levels configurable at run time (for example per logger) so that `DEBUG` can be enabled briefly for a single component, and sample or aggregate very frequent events instead of logging each one.',
    misconceptions: [
      {
        claim: 'Everything that goes wrong should be logged at ERROR where it happens.',
        correction: 'ERROR should mean that someone has to look. Expected outcomes and recovered problems belong at lower levels, and an exception should be logged once, where it is handled.',
      },
      {
        claim: 'Debug statements cost nothing in production when DEBUG is disabled.',
        correction: 'The call is cheap only if its arguments are cheap. Concatenation or serialisation in the argument runs before the logger checks the level; placeholders defer the formatting, not the evaluation of expensive arguments.',
      },
    ],
    modelAnswer:
      'The info statement with key=value fields and placeholders is fine, the warn for a retried timeout is fine, and so is a single error log with the throwable in the global handler. Logging every card decline at error is wrong, because it is an expected outcome and would drown real alerts. Serialising the user in a debug message builds the string even when debug is off and leaks personal data. Logging passwords is never acceptable. And log-and-rethrow produces duplicate entries in every layer. I would also add a correlation id to every line, through MDC.',
    followUps: [
      {
        prompt: 'A request id must appear in every log line of a request, including lines written from other threads. How do you do it in a Spring application?',
        difficulty: 'advanced',
        keyPoints: [
          'Put the id into the logging context (MDC) in a servlet filter at the start of the request and clear it at the end',
          'MDC is thread-local: when work moves to another thread or executor, the context must be copied explicitly, for example with a task decorator',
          'Return the id in a response header and pass it to downstream calls so that logs and traces can be joined across services',
        ],
      },
    ],
    prerequisites: ['Java exceptions', 'Application logging basics'],
    versions: [],
    references: [
      {
        title: 'SLF4J user manual',
        url: 'https://www.slf4j.org/manual.html',
        kind: 'official',
        locator: 'Typical usage pattern ({}-placeholders)',
      },
      {
        title: 'OWASP Logging Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html',
        kind: 'official',
        locator: 'Data to exclude',
      },
    ],
    hints: ['Ask for each line: who has to act on it, what does it cost when it is off, and what does it reveal?'],
    estimatedSeconds: 110,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims'], limitations: 'Levels, placeholders and secret exclusion read against the SLF4J manual and the OWASP Logging cheat sheet. Not verified: the rule that SLF4J treats a trailing Throwable as the exception was not located in the fetched page; level convention is the one stated in the prompt.', fingerprint: 'de3a282431dd1374' },
  },
])
