import { code, defineQuestions } from '@/content/define'

export default [
  ...defineQuestions('spring-hibernate', 'jpa-persistence', [
  {
    id: 'spring-jpa-040',
    tags: ['code-review', 'n-plus-one', 'jpql', 'sql-injection', 'money-rounding'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'Review: order report service and its query class',
    prompt:
      'A pull request adds a read-only order report for support staff (Spring Boot 3, Hibernate 6, PostgreSQL). `Order.lines` is a lazy `@OneToMany` of `OrderLine`, `unitPrice` is a `BigDecimal`, and `status` arrives from a request parameter. The report covers several thousand orders per call.\n\nSelect every line that contains a defect that must be fixed before merge.',
    snippet: {
      language: 'java',
      code: code`
        @Service
        public class OrderReportService {

            private final OrderQueries queries;
            private final CustomerRepository customers;

            public OrderReportService(OrderQueries queries, CustomerRepository customers) {
                this.queries = queries;
                this.customers = customers;
            }

            @Transactional(readOnly = true)
            public List<OrderRow> report(String status, Instant since) {
                List<Order> found = queries.findByStatus(status, since);
                List<OrderRow> rows = new ArrayList<>(found.size());
                for (Order order : found) {
                    Customer customer = customers.findById(order.getCustomerId()).orElseThrow();
                    double total = order.getLines().stream().mapToDouble(l -> l.getUnitPrice().doubleValue() * l.getQuantity()).sum();
                    rows.add(new OrderRow(order.getId(), customer.getName(), total));
                }
                return rows;
            }
        }

        @Repository
        class OrderQueries {

            @PersistenceContext
            private EntityManager em;

            List<Order> findByStatus(String status, Instant since) {
                return em.createQuery(
                        "select o from Order o join fetch o.lines where o.status = '" + status + "' and o.createdAt >= :since", Order.class)
                    .setParameter("since", since)
                    .getResultList();
            }
        }
      `,
    },
    answer: [17, 18, 33],
    lineNotes: {
      '12': 'A read-only transaction is the right boundary for a report: one persistence context, and a read-only hint that lets Hibernate skip dirty checking and flushing.',
      '14': 'One query that fetches the orders together with their lines. That is the right shape; the problem is what happens per order afterwards.',
      '34': 'Binding `since` as a named parameter is correct. The defect is that `status` was not bound the same way.',
    },
    explanation:
      'There are three defects.\n\n**1. N+1 query (line 17).** `customers.findById` runs once per order inside the loop. For 5,000 orders that is 5,000 extra round trips on top of the first query, and latency grows linearly with the report size. The persistence context only helps when the same customer id repeats. Fix: collect the distinct customer ids, load them once with `customers.findAllById(ids)` into a `Map<Long, Customer>`, or select only the needed columns in the first query with a DTO projection.\n\n**2. Money in `double` (line 18).** `unitPrice` is a `BigDecimal`, but the sum is computed in binary floating point. Values such as 0.10 have no exact `double` representation, so totals drift by fractions of a cent and can disagree with the invoices. Fix: sum in `BigDecimal` and round once with an explicit mode.\n\n**3. SQL injection through JPQL concatenation (line 33).** `status` is concatenated into the query string, so a value such as `x\' or \'1\'=\'1` changes the query. A JPQL query is parsed from that string; only bound parameters are safe. Fix: use a named parameter.\n\nThe `join fetch o.lines` is correct and is why `order.getLines()` triggers no extra queries (Hibernate 6 also de-duplicates the parent entities automatically).\n\nCorrected code:\n\n```java\nMap<Long, Customer> byId = customers.findAllById(\n        found.stream().map(Order::getCustomerId).collect(Collectors.toSet()))\n    .stream().collect(Collectors.toMap(Customer::getId, Function.identity()));\nfor (Order order : found) {\n    Customer customer = byId.get(order.getCustomerId());\n    BigDecimal total = order.getLines().stream()\n        .map(l -> l.getUnitPrice().multiply(BigDecimal.valueOf(l.getQuantity())))\n        .reduce(BigDecimal.ZERO, BigDecimal::add)\n        .setScale(2, RoundingMode.HALF_EVEN);\n    rows.add(new OrderRow(order.getId(), customer.getName(), total));\n}\n\nem.createQuery(\n        "select o from Order o join fetch o.lines where o.status = :status and o.createdAt >= :since", Order.class)\n    .setParameter("status", status)\n    .setParameter("since", since)\n    .getResultList();\n```',
    productionImplications:
      'N+1 patterns pass code review and local tests with ten rows, then show up as connection-pool pressure and slow endpoints in production. Enable Hibernate statistics or a query counter in integration tests and assert the number of statements. Treat string-built JPQL and SQL as a security finding regardless of where the value comes from today. Money should be `BigDecimal` (or integer minor units) end to end, with one documented rounding mode.',
    misconceptions: [
      {
        claim: 'The persistence context caches `findById`, so calling it in a loop is cheap.',
        correction:
          'The first-level cache avoids repeated loads of the same id within one persistence context. Every distinct id is still a separate query, so a loop over many orders from many customers is N+1.',
      },
      {
        claim: 'JPQL is not SQL, so injection is not a risk.',
        correction:
          'JPQL is parsed from the string you give it. Concatenated input can change the predicate, add conditions or, with some providers and functions, reach native features. Bind parameters instead.',
      },
    ],
    modelAnswer:
      'Three problems. The `findById` inside the loop is an N+1: one query per order, so latency scales with report size. I would batch it with `findAllById` into a map, or project what I need in the first query. The total is computed with `doubleValue` and a double sum, which is wrong for money; I would sum `BigDecimal` and round once with an explicit mode. And the JPQL concatenates `status`, which is injectable; it must be a named parameter. The fetch join and the read-only transaction are fine.',
    followUps: [
      {
        prompt: 'You replace the loop lookup with `findAllById`. With 200,000 matching orders, what else could go wrong in this endpoint?',
        difficulty: 'advanced',
        keyPoints: [
          'The whole result set and all lines are materialised in memory at once',
          'Paginate or stream the report, and fetch-join a collection only with care: a collection fetch join cannot be combined with database-side paging',
          '`IN` lists with very many ids can hit parameter limits or plan problems; chunk them',
        ],
      },
    ],
    prerequisites: ['JPA lazy loading', 'Parameter binding', 'BigDecimal'],
    versions: [{ tech: 'Hibernate ORM', range: '6 to 7' }, { tech: 'Spring Boot', range: '3.x to 4.x' }],
    references: [
      {
        title: 'Hibernate ORM 6.6 User Guide: Fetching',
        url: 'https://docs.jboss.org/hibernate/orm/6.6/userguide/html_single/Hibernate_User_Guide.html#fetching',
        kind: 'official',
      },
      {
        title: 'OWASP Query Parameterization Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Query_Parameterization_Cheat_Sheet.html',
        kind: 'article',
      },
      {
        title: 'Java SE 21 API: BigDecimal',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/BigDecimal.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 240,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
]),
  ...defineQuestions('spring-hibernate', 'transactions', [
  {
    id: 'spring-transactions-040',
    tags: ['code-review', 'transactional', 'self-invocation', 'logging-pii', 'swallowed-exception'],
    difficulty: 'advanced',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'Review: transfer endpoint and its transactional helper',
    prompt:
      'A pull request adds an account transfer service (Spring Boot 3, Spring Data JPA, Spring Framework 6 proxies). `Account` has a `@Version` field, so concurrent updates to one account fail with an optimistic locking exception that the caller handles. `TransferRequest` is a record holding `fromIban`, `toIban`, `holderName`, `fromId`, `toId` and `amount`. `AuditPublisher.publish` throws an unchecked exception when the audit sink is down. Audit records are a regulatory requirement for every applied transfer.\n\nSelect every line that contains a defect that must be fixed before merge.',
    snippet: {
      language: 'java',
      code: code`
        @Service
        public class TransferService {

            private static final Logger log = LoggerFactory.getLogger(TransferService.class);

            private final AccountRepository accounts;
            private final AuditPublisher audit;

            public TransferService(AccountRepository accounts, AuditPublisher audit) {
                this.accounts = accounts;
                this.audit = audit;
            }

            public TransferResult transfer(TransferRequest request) {
                log.info("Transfer requested: {}", request);
                try {
                    applyTransfer(request);
                    return TransferResult.ok();
                } catch (InsufficientFundsException e) {
                    return TransferResult.rejected(e.getMessage());
                }
            }

            @Transactional
            void applyTransfer(TransferRequest request) {
                Account from = accounts.findById(request.fromId()).orElseThrow();
                Account to = accounts.findById(request.toId()).orElseThrow();
                if (from.getBalance().compareTo(request.amount()) < 0) {
                    throw new InsufficientFundsException(from.getId());
                }
                from.debit(request.amount());
                to.credit(request.amount());
                try {
                    audit.publish(new TransferApplied(from.getId(), to.getId(), request.amount()));
                } catch (Exception ignored) { }
            }
        }
      `,
    },
    answer: [15, 17, 35],
    lineNotes: {
      '19': 'Catching the specific business exception and mapping it to a rejected result is fine. It is a checked outcome of the operation, not an unexpected failure.',
      '24': 'The annotation itself is acceptable: Spring Framework 6 class-based proxies also apply it to package-private methods. The problem is that the call on line 17 never reaches the proxy.',
      '26': 'Plain `findById` is sufficient because of the optimistic `@Version` stated in the prompt.',
      '28': 'The balance check is safe here because `@Version` makes a concurrent modification fail at flush time instead of being lost.',
    },
    explanation:
      'There are three defects.\n\n**1. Personal data in the log (line 15).** `TransferRequest` contains IBANs and the holder name. Logging the whole record writes personal and financial identifiers to log storage that is retained, indexed and read by many more people than the database. Fix: log only an opaque transfer or correlation id and the amount range if needed, or give the record a redacting `toString`.\n\n**2. Self-invocation (line 17).** `transfer` calls `applyTransfer` on `this`. Spring applies `@Transactional` through a proxy, and a call from inside the same object bypasses it, so no transaction is ever started. Each `findById` then runs in its own short transaction, and `debit` and `credit` change objects that are never flushed (they are detached, or still managed by an open-session-in-view context that has no transaction to flush in): the method returns `ok` and nothing is persisted. Fix: move `applyTransfer` to another bean, or put `@Transactional` on the public entry point that callers invoke through the proxy.\n\n**3. Swallowed audit failure (line 35).** An empty `catch (Exception ignored)` means that when the audit sink is down, the transfer commits with no audit record. Since an audit record is mandatory, the failure must abort the transfer. Fix: let the exception propagate so the transaction rolls back, or write an audit row (outbox) in the same transaction and publish it asynchronously.\n\nCorrected code:\n\n```java\n@Transactional\npublic TransferResult transfer(TransferRequest request) {\n    log.info("Transfer requested: from={} to={}", request.fromId(), request.toId());\n    try {\n        // ... debit, credit\n        audit.publish(new TransferApplied(from.getId(), to.getId(), request.amount()));\n        return TransferResult.ok();\n    } catch (InsufficientFundsException e) {\n        return TransferResult.rejected(e.getMessage());\n    }\n}\n```\n\nNote that a rejected result returned from inside a transaction commits it; that is harmless here because nothing was modified before the exception.',
    productionImplications:
      'Self-invocation is silent: tests that mock the repository still pass, and the bug shows up as "successful" transfers that never happened. Add an integration test that checks the database after the call. Personal data in logs is a compliance incident that is expensive to clean up, because logs are copied to several systems. Swallowed exceptions on mandatory side effects convert an outage of a dependency into silent data loss.',
    misconceptions: [
      {
        claim: 'An `@Transactional` method works whenever it is in a Spring bean.',
        correction:
          'The transaction is started by the proxy around the bean. Calls from other methods of the same instance do not go through the proxy, so the annotation is ignored.',
      },
      {
        claim: 'Logging a request object is fine if it is not printed to the user.',
        correction:
          'Log retention and access are broader than database access. Personal and financial identifiers should not enter logs at all, not only be hidden from end users.',
      },
    ],
    modelAnswer:
      'Three defects. First, the log line prints the whole request, which includes IBANs and the holder name; I would log ids only. Second, `transfer` calls `applyTransfer` on `this`, which bypasses the transactional proxy, so no transaction exists and the debit and credit are never flushed even though the method returns ok. I would move the transactional work to another bean or annotate the entry point. Third, the audit publish failure is swallowed, so a transfer can commit without its mandatory audit record; it should propagate and roll back, or use an outbox in the same transaction.',
    followUps: [
      {
        prompt: 'You move the audit publish to a `@TransactionalEventListener(phase = AFTER_COMMIT)` handler. What property of the audit trail have you lost, and what is the alternative?',
        difficulty: 'advanced',
        keyPoints: [
          'After-commit publication can fail or the process can crash after the commit, so a committed transfer may have no audit record',
          'A transactional outbox row written in the same transaction as the transfer makes the record durable atomically',
          'A relay then publishes it at least once, so consumers must tolerate duplicates',
        ],
      },
    ],
    prerequisites: ['Spring AOP proxies', 'Transaction propagation', 'Optimistic locking'],
    versions: [{ tech: 'Spring Framework', range: '6.x to 7.x', note: 'Package-private and protected methods are proxied with class-based proxies since 6.0' }, { tech: 'Spring Boot', range: '3.x to 4.x' }],
    references: [
      {
        title: 'Spring Framework reference: Using @Transactional',
        url: 'https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html',
        kind: 'official',
      },
      {
        title: 'Spring Framework reference: Proxying Mechanisms',
        url: 'https://docs.spring.io/spring-framework/reference/core/aop/proxying.html',
        kind: 'official',
      },
      {
        title: 'OWASP Logging Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html',
        kind: 'article',
      },
    ],
    estimatedSeconds: 270,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
]),
  ...defineQuestions('spring-hibernate', 'web-cloud', [
  {
    id: 'spring-web-040',
    tags: ['code-review', 'http-client', 'timeouts', 'retries', 'secrets-in-logs'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'Review: quote endpoint that calls a pricing service',
    prompt:
      'A pull request adds an endpoint that returns a live price quote by calling an internal pricing service over HTTPS (Spring Boot 3, `RestTemplate`). The pricing service is occasionally slow, sometimes returns 5xx during deployments and returns 404 for unknown SKUs. The API key is injected from a secret store into the property `pricing.api-key`.\n\nSelect every line that contains a defect that must be fixed before merge.',
    snippet: {
      language: 'java',
      code: code`
        @RestController
        @RequestMapping("/api/quotes")
        public class QuoteController {

            private static final Logger log = LoggerFactory.getLogger(QuoteController.class);

            private final RestTemplate http = new RestTemplate();
            private final String apiKey;

            public QuoteController(@Value("\${pricing.api-key}") String apiKey) {
                this.apiKey = apiKey;
                log.info("Pricing client configured with key {}", apiKey);
            }

            @GetMapping("/{sku}")
            public Quote quote(@PathVariable String sku) {
                HttpHeaders headers = new HttpHeaders();
                headers.setBearerAuth(apiKey);
                HttpEntity<Void> entity = new HttpEntity<>(headers);
                while (true) {
                    try {
                        return http.exchange(
                                "https://pricing.example.com/v1/quotes/{sku}", HttpMethod.GET, entity, Quote.class, sku)
                            .getBody();
                    } catch (RestClientException e) {
                        log.warn("Pricing call failed for {}, retrying", sku, e);
                    }
                }
            }
        }
      `,
    },
    answer: [7, 12, 20],
    lineNotes: {
      '10': 'Injecting the secret from configuration is correct. Nothing is hard-coded.',
      '18': 'Sending the key in the `Authorization` header over HTTPS is the normal way to authenticate; it is not logged here.',
      '23': 'Using a URI template variable lets `RestTemplate` encode the value. That is safer than concatenating the SKU into the URL.',
      '25': 'Catching every `RestClientException` is too broad, because it includes the 4xx errors that can never succeed. That is part of the retry defect, which is keyed on the loop that never ends (line 20).',
      '26': 'Passing the exception as the last argument keeps the stack trace and the cause. The log call is fine; the loop around it is not.',
    },
    explanation:
      'There are three defects.\n\n**1. No timeouts (line 7).** `new RestTemplate()` uses the JDK `HttpURLConnection` with no connect or read timeout (an infinite wait). One hung pricing instance parks request threads indefinitely until the Tomcat thread pool is exhausted and the whole service stops answering. Fix: build the client with `RestTemplateBuilder` (or `RestClient` with a request factory) and set explicit connect and read timeouts, for example 500 ms and 2 s.\n\n**2. Secret written to the log (line 12).** The API key is logged at startup, so it lands in log storage and anyone with log access can use it. Fix: remove the line, or log only that a key is configured.\n\n**3. Unbounded retry (line 20).** `while (true)` retries every `RestClientException`, with no limit, no delay and no distinction between failures. A 404 for an unknown SKU, which will never succeed, loops forever and floods the log; during a pricing outage every request thread spins hot and adds load to a service that is already failing. Fix: a bounded number of attempts (for example 3), exponential backoff with jitter, retry only idempotent calls on 5xx or I/O errors, and let 4xx propagate. Resilience4j `@Retry` or Spring Framework 7 `@Retryable` can express this declaratively.\n\nCorrected code:\n\n```java\npublic QuoteController(RestTemplateBuilder builder, @Value("${pricing.api-key}") String apiKey) {\n    this.http = builder\n        .connectTimeout(Duration.ofMillis(500))\n        .readTimeout(Duration.ofSeconds(2))\n        .build();\n    this.apiKey = apiKey;\n}\n\nfor (int attempt = 1; ; attempt++) {\n    try {\n        return http.exchange(URL, HttpMethod.GET, entity, Quote.class, sku).getBody();\n    } catch (HttpServerErrorException | ResourceAccessException e) {\n        if (attempt == 3) throw e;\n        sleepWithJitter(attempt);\n    }\n}\n```',
    productionImplications:
      'Missing timeouts and unbounded retries are the two most common causes of a slow dependency turning into a full outage: threads pile up and retries multiply the load. Set a timeout on every outbound call, budget retries per request and across the fleet, and add a circuit breaker. Never log secrets; treat a leaked key as compromised and rotate it.',
    misconceptions: [
      {
        claim: 'A retry loop makes the service more reliable.',
        correction:
          'Retries only help for transient failures. Unbounded or immediate retries of permanent errors, or of an overloaded dependency, increase load and latency and can cause a retry storm.',
      },
      {
        claim: '`RestTemplate` has sensible default timeouts.',
        correction:
          'A plain `new RestTemplate()` has none. Spring Boot\'s `RestTemplateBuilder` also leaves them to the underlying factory unless you configure them.',
      },
    ],
    modelAnswer:
      'Three problems. `new RestTemplate()` has no connect or read timeout, so a hung pricing instance blocks request threads forever; I would use the builder with explicit timeouts. The constructor logs the API key, which leaks a secret into the logs. And `while (true)` retries every failure with no limit or backoff, so a 404 loops forever and an outage turns into a retry storm. I would retry a bounded number of times with jittered backoff, only on 5xx and I/O errors, and add a circuit breaker.',
    followUps: [
      {
        prompt: 'After adding 3 attempts to this call, 50 instances serve 2,000 requests per second during a pricing brownout. What happens to pricing, and how do you prevent it?',
        difficulty: 'advanced',
        keyPoints: [
          'Retries multiply the offered load up to 3 times, which can keep the dependency down',
          'Use a circuit breaker and a retry budget (a cap on the ratio of retries to first attempts)',
          'Add jitter and respect a per-request deadline so retries do not outlive the caller',
        ],
      },
    ],
    prerequisites: ['HTTP client timeouts', 'Retry and backoff', 'Secrets handling'],
    versions: [{ tech: 'Spring Boot', range: '3.x to 4.x' }, { tech: 'Spring Framework', range: '6.x to 7.x' }],
    references: [
      {
        title: 'Spring Framework reference: REST Clients',
        url: 'https://docs.spring.io/spring-framework/reference/integration/rest-clients.html',
        kind: 'official',
      },
      {
        title: 'Google SRE Book: Handling Overload',
        url: 'https://sre.google/sre-book/handling-overload/',
        kind: 'book',
      },
      {
        title: 'OWASP Logging Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html',
        kind: 'article',
      },
    ],
    estimatedSeconds: 200,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
]),
]
