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
])
