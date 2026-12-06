import { code, defineQuestions } from '@/content/define'

export default defineQuestions('design-patterns', 'behavioral', [
  {
    id: 'patterns-behavioral-001',
    tags: ['strategy', 'switch-on-type', 'open-closed', 'spring-injection'],
    difficulty: 'intermediate',
    format: 'complete-code',
    interaction: 'fill-blanks',
    title: 'Replacing a switch on account type with Strategy',
    prompt:
      'The same `switch (account.type())` appears in fee calculation, statement rendering and limit checks, and every new account type means editing all of them. The team moves fee calculation to Strategy. Each `FeePolicy` implementation is a Spring bean, and Spring injects all of them into `FeeCalculator` as a list.\n\nComplete `FeeCalculator` so that it selects the policy for the account\'s type and delegates to it. `account.type()` returns an `AccountType`.',
    exhibits: [
      {
        id: 'before',
        kind: 'code',
        language: 'java',
        title: 'Before: fee calculation with a switch',
        code: code`
          public BigDecimal fee(Account account, BigDecimal amount) {
              switch (account.type()) {
                  case STANDARD:
                      return amount.multiply(new BigDecimal("0.010"))
                              .setScale(2, RoundingMode.HALF_EVEN);
                  case PREMIUM:
                      return BigDecimal.ZERO.setScale(2);
                  case BUSINESS:
                      return amount.multiply(new BigDecimal("0.004"))
                              .max(new BigDecimal("1.50"))
                              .setScale(2, RoundingMode.HALF_EVEN);
                  default:
                      throw new IllegalStateException("No fee rule for " + account.type());
              }
          }
        `,
      },
    ],
    template: {
      language: 'java',
      code: code`
        public interface FeePolicy {
            AccountType supports();
            BigDecimal fee(BigDecimal amount);
        }

        @Service
        public class FeeCalculator {
            private final Map<AccountType, FeePolicy> policies;

            public FeeCalculator(List<FeePolicy> allPolicies) {
                this.policies = allPolicies.stream()
                        .collect(Collectors.toMap({{key}}, Function.identity()));
            }

            public BigDecimal fee(Account account, BigDecimal amount) {
                FeePolicy policy = {{lookup}};
                if (policy == null) {
                    throw new IllegalStateException("No fee policy for " + account.type());
                }
                return {{delegate}};
            }
        }
      `,
    },
    blanks: [
      {
        id: 'key',
        options: [
          {
            id: 'supports',
            text: '`FeePolicy::supports`',
            rationale: 'Correct. Each policy declares the account type it handles, and that value becomes its key in the registry.',
          },
          {
            id: 'get-class',
            text: '`FeePolicy::getClass`',
            rationale:
              'This would key the map by implementation class. The result is not a `Map<AccountType, FeePolicy>`, so the assignment does not compile, and a lookup by account type would be impossible anyway.',
          },
          {
            id: 'constant',
            text: '`policy -> AccountType.STANDARD`',
            rationale:
              'It compiles, but every policy gets the same key. `Collectors.toMap` without a merge function throws `IllegalStateException` on a duplicate key, so the application fails at startup as soon as two policies exist.',
          },
        ],
        answer: 'supports',
      },
      {
        id: 'lookup',
        options: [
          {
            id: 'by-type',
            text: '`policies.get(account.type())`',
            rationale: 'Correct. The selection that the switch performed is now a lookup in the registry.',
          },
          {
            id: 'by-account',
            text: '`policies.get(account)`',
            rationale:
              'This compiles, because `Map.get` accepts any `Object`, but an `Account` never equals an `AccountType` key. The result is always `null` and every call throws.',
          },
          {
            id: 'hard-coded',
            text: '`new StandardFeePolicy()`',
            rationale:
              'This compiles and ignores the account type: every account is charged the standard fee. It also makes the calculator depend on one concrete policy class again.',
          },
          {
            id: 'by-ordinal',
            text: '`allPolicies.get(account.type().ordinal())`',
            rationale:
              '`allPolicies` is a constructor parameter and is not in scope here. Even if the list were kept in a field, this would rely on the injection order of the beans matching the order of the enum constants.',
          },
        ],
        answer: 'by-type',
      },
      {
        id: 'delegate',
        options: [
          {
            id: 'policy-fee',
            text: '`policy.fee(amount)`',
            rationale: 'Correct. The calculator knows which policy applies but not how any of them computes the fee.',
          },
          {
            id: 'recursive',
            text: '`fee(account, amount)`',
            rationale: 'This calls the method itself with the same arguments and ends in a `StackOverflowError`.',
          },
          {
            id: 'standard-only',
            text: '`policies.get(AccountType.STANDARD).fee(amount)`',
            rationale: 'This discards the policy that was just selected and applies the standard fee to every account.',
          },
          {
            id: 'as-rate',
            text: '`amount.multiply(policy.fee(BigDecimal.ONE))`',
            rationale:
              'This assumes every policy is a plain percentage. It is wrong for the business policy, whose minimum of 1.50 would be multiplied by the amount, and it breaks the rounding to two decimals. The context must not assume anything about the algorithm.',
          },
        ],
        answer: 'policy-fee',
      },
    ],
    explanation:
      'Strategy turns each branch of the switch into an object behind a common interface. The calculator (the *context*) keeps one responsibility: pick the strategy and delegate.\n\n- **Registration.** Spring injects every bean of type `FeePolicy` into the `List<FeePolicy>` parameter. `Collectors.toMap(FeePolicy::supports, Function.identity())` builds a registry keyed by account type. Without a merge function, `toMap` throws `IllegalStateException` on a duplicate key, so two policies claiming the same type stop the application at startup.\n- **Selection.** `policies.get(account.type())` replaces the `switch`. Note that `policies.get(account)` also compiles, because `Map.get` takes `Object`, and silently returns `null`.\n- **Delegation.** `policy.fee(amount)`. The calculator makes no assumption about how a fee is computed, which is what allows the business policy to have a minimum.\n\nAdding an account type now means adding one class for fees; `FeeCalculator` is not edited.\n\nTwo honest caveats. The compiler no longer knows whether every `AccountType` has a policy; that check has moved to run time, so it should be made at startup. And Strategy is not automatically better than a switch: one switch in one place over a small, stable set of cases is simpler, and a `switch` expression without a `default` branch over an enum (Java 14 and later) or over a sealed hierarchy (Java 21 and later) makes the compiler report a missing case.',
    productionImplications:
      'With a registry, a missing policy is discovered when the first affected request arrives, possibly days after a deployment. Validate in the constructor that every `AccountType` constant has a policy and fail startup otherwise; add a test that asserts the same. Because the wiring is implicit, an implementation that is not a bean (a forgotten `@Component`, a profile that excludes it) simply does not appear in the list. Keep strategies stateless so that the singleton beans are safe under concurrency. Finally, moving only the fee switch to Strategy leaves the statement and limit switches behind; if they vary by the same type, consider one object per account type that carries all three behaviours.',
    misconceptions: [
      {
        claim: 'Strategy removes the conditional logic.',
        correction:
          'It relocates the selection, here into a map lookup. The benefit is that the selection exists once and the variants are separate classes, not that no decision is made.',
      },
      {
        claim: 'A switch on a type is always a design smell that should be replaced by polymorphism.',
        correction:
          'The smell is the same switch duplicated in many places and changing often. A single, exhaustive switch over a closed set of cases is clear and compiler-checked.',
      },
    ],
    modelAnswer:
      'I key the registry by what each policy says it supports, so toMap with FeePolicy supports as the key function. Selection is then a lookup by the account\'s type, and the calculator delegates with policy dot fee of amount without knowing anything about the calculation. Two details I would point out. toMap throws on duplicate keys, which is useful because two policies for the same type fail at startup. And the map does not give me compile-time exhaustiveness like a switch does, so I would check in the constructor that every enum constant has a policy. I would also be clear that I am doing this because the same switch is repeated in three places; for a single small switch I would keep the switch.',
    followUps: [
      {
        prompt: 'The lookup can fail at run time for an account type that has no policy. How do you turn that into a startup failure?',
        difficulty: 'intermediate',
        keyPoints: [
          'In the constructor, compare the registry keys with `AccountType.values()` and throw if any constant is missing',
          'Use an `EnumMap` to make the intent explicit',
          'Add a test that loads the application context, so the check runs in the build',
          'Duplicates already fail through `toMap` without a merge function',
        ],
      },
      {
        prompt: 'When would you keep the switch instead of introducing Strategy?',
        difficulty: 'advanced',
        keyPoints: [
          'The switch exists in one place and the set of cases is small and stable',
          'The cases form a closed set where compiler-checked exhaustiveness is valuable: a switch expression over an enum or a sealed type',
          'The branches are short and share context, so separate classes would scatter simple logic',
          'New operations are added more often than new types, which is the situation where a switch per operation is easier to extend than a class per type',
        ],
      },
    ],
    prerequisites: ['Interfaces and polymorphism', 'Collectors.toMap', 'Spring bean injection'],
    versions: [
      { tech: 'Java', range: '8+', note: 'Switch expressions, mentioned in the explanation, are final since Java 14; pattern matching over sealed types since Java 21.' },
      { tech: 'Spring Framework', range: '5+', note: 'All supported versions inject every bean of a type into a List constructor parameter.' },
    ],
    references: [
      { title: 'Refactoring.Guru: Strategy', url: 'https://refactoring.guru/design-patterns/strategy', kind: 'article' },
      { title: 'Collectors (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/stream/Collectors.html', kind: 'official' },
      { title: 'Spring Framework reference: Using @Autowired', url: 'https://docs.spring.io/spring-framework/reference/core/beans/annotation-config/autowired.html', kind: 'official' },
      { title: 'JEP 441: Pattern Matching for switch', url: 'https://openjdk.org/jeps/441', kind: 'spec' },
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'patterns-behavioral-002',
    tags: ['chain-of-responsibility', 'servlet-filter', 'filter-chain', 'request-lifecycle'],
    difficulty: 'intermediate',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'Order of execution in a servlet filter chain',
    prompt:
      'A servlet container maps `/orders/*` to `OrderServlet` and applies two filters to that path: `CorrelationFilter` first, `AuthFilter` second. A request with a **valid** token arrives and the servlet completes normally.\n\nPut the events in the order in which they happen.',
    exhibits: [
      {
        id: 'filters',
        kind: 'code',
        language: 'java',
        code: code`
          public class CorrelationFilter implements Filter {
              @Override
              public void doFilter(ServletRequest req, ServletResponse res, FilterChain chain)
                      throws IOException, ServletException {
                  MDC.put("correlationId", correlationIdOf(req));
                  try {
                      chain.doFilter(req, res);
                  } finally {
                      MDC.remove("correlationId");
                  }
              }
          }

          public class AuthFilter implements Filter {
              @Override
              public void doFilter(ServletRequest req, ServletResponse res, FilterChain chain)
                      throws IOException, ServletException {
                  if (!hasValidToken(req)) {
                      ((HttpServletResponse) res).sendError(401);
                      return;
                  }
                  chain.doFilter(req, res);
                  audit(req, res);
              }
          }
        `,
      },
    ],
    items: [
      { id: 'build', text: 'The container assembles the `FilterChain` for this request from the filters mapped to its path.' },
      { id: 'mdc-put', text: '`CorrelationFilter` puts the correlation id into the MDC.' },
      { id: 'token', text: '`AuthFilter` checks the token.' },
      { id: 'servlet', text: '`OrderServlet` handles the request.' },
      { id: 'audit', text: '`AuthFilter` calls `audit`.' },
      { id: 'mdc-remove', text: '`CorrelationFilter` removes the correlation id from the MDC.' },
    ],
    order: ['build', 'mdc-put', 'token', 'servlet', 'audit', 'mdc-remove'],
    explanation:
      'A filter chain is a sequence of **nested calls**. The container determines which filters apply and invokes the first one, handing it a `FilterChain`. When a filter calls `chain.doFilter(req, res)`, the next filter runs, and after the last filter the same call invokes the servlet. Each `chain.doFilter` call returns only when everything further down has finished.\n\nSo the code before `chain.doFilter` runs in filter order on the way in, and the code after it runs in **reverse** order on the way out:\n\n1. chain assembled\n2. `CorrelationFilter` before (MDC put)\n3. `AuthFilter` before (token check)\n4. servlet\n5. `AuthFilter` after (`audit`)\n6. `CorrelationFilter` after (MDC remove, in `finally`)\n\nThis is why the correlation id is still in the MDC while `audit` runs, and why the filter that sets up context must be the outermost one.\n\nThe structure is a Chain of Responsibility: each link receives the request and decides whether to pass it on. `AuthFilter` shows the other branch: for an invalid token it does not call `chain.doFilter`, so neither the servlet nor `audit` runs, and control returns to `CorrelationFilter`, whose `finally` block still executes.',
    productionImplications:
      'Filter order is configuration, and getting it wrong produces subtle faults: log lines without correlation ids because the logging filter runs inside the one that fails, rate limiting applied before authentication so that limits cannot be per user, or a response wrapper installed too late to see what was written. In Spring Boot the order comes from `@Order` or `FilterRegistrationBean`, and the whole Spring Security chain is itself one filter in the container\'s chain. Cleanup in the outgoing half must be in `finally`, otherwise an exception from further down leaks thread-bound state such as MDC entries into the next request served by the same pooled thread. With asynchronous request processing, the code after `chain.doFilter` runs when the container thread is released, not when the response is complete.',
    misconceptions: [
      {
        claim: 'Filters run one after another, each completing before the next begins.',
        correction:
          'They are nested. A filter is suspended inside its call to `chain.doFilter` while the rest of the chain and the servlet run, and resumes afterwards.',
      },
      {
        claim: 'If a filter rejects the request, no further filter code runs.',
        correction:
          'Nothing further down the chain runs, but the filters that already called `chain.doFilter` resume and execute their code after that call.',
      },
    ],
    modelAnswer:
      'The container builds the chain, then calls the correlation filter, which puts the id into the MDC and calls chain do-filter. That invokes the auth filter, which checks the token and calls chain do-filter, and that call reaches the servlet. When the servlet returns, control unwinds: the auth filter runs its audit call, then returns into the correlation filter, whose finally block removes the id. So the before parts run in filter order and the after parts in reverse, like a call stack, because that is what it is. For an invalid token the auth filter returns without calling the chain, so the servlet and the audit never run, but the correlation filter\'s cleanup still does.',
    followUps: [
      {
        prompt: 'What happens for a request with an invalid token?',
        difficulty: 'intermediate',
        keyPoints: [
          'The chain is built and the correlation id is put into the MDC as before',
          '`AuthFilter` sends 401 and returns without calling `chain.doFilter`',
          'The servlet and `audit` do not run',
          '`CorrelationFilter` resumes and removes the MDC entry in its `finally` block',
        ],
      },
      {
        prompt: 'How does a servlet filter chain differ from the Chain of Responsibility as described by the Gang of Four, and from a Spring MVC `HandlerInterceptor`?',
        difficulty: 'advanced',
        keyPoints: [
          'In the GoF description a request travels along the chain until one handler handles it; in a filter chain every link normally takes part and wraps the rest',
          'A filter is "around" style: one method that surrounds the downstream call and may replace the request or response objects',
          'A `HandlerInterceptor` has separate callbacks (`preHandle`, `postHandle`, `afterCompletion`) and runs inside the `DispatcherServlet`, with knowledge of the selected handler',
          'Filters are a servlet-container concept and apply to all requests on a path, including those not handled by Spring MVC',
        ],
      },
    ],
    prerequisites: ['Servlet request lifecycle', 'try/finally semantics'],
    versions: [{ tech: 'Jakarta Servlet', range: '5.0+', note: 'The same behaviour applies to javax.servlet in Servlet 4.0 and earlier; only the package name differs.' }],
    references: [
      { title: 'Jakarta Servlet 6.0 specification', url: 'https://jakarta.ee/specifications/servlet/6.0/jakarta-servlet-spec-6.0', kind: 'spec', locator: 'Chapter 6, Filtering' },
      { title: 'Refactoring.Guru: Chain of Responsibility', url: 'https://refactoring.guru/design-patterns/chain-of-responsibility', kind: 'article' },
      { title: 'Spring Security reference: Servlet architecture', url: 'https://docs.spring.io/spring-security/reference/servlet/architecture.html', kind: 'official' },
    ],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'patterns-behavioral-003',
    tags: ['observer', 'memory-leak', 'event-listeners', 'transaction-boundaries', 'ordering'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'Four production symptoms of an in-process event publisher',
    prompt:
      'An order service uses the Observer pattern in-process. A singleton `OrderEvents` object holds a `List<OrderListener>` and, inside the transactional `placeOrder` method, calls `onOrderPlaced(order)` on each listener in a loop. Registered listeners are a `LoyaltyPointsListener`, a `ConfirmationEmailListener`, and one `LiveDashboardListener` per connected WebSocket session, added when the session opens.\n\nFour symptoms have been reported:\n\n1. Heap usage grows steadily; a heap dump shows tens of thousands of `LiveDashboardListener` objects for sessions that closed long ago.\n2. During an SMTP outage, customers could not place orders.\n3. Some customers received a confirmation email for an order that does not exist.\n4. A newly added `FraudFlagListener` is expected to run before loyalty points are granted, and sometimes does not.\n\nExplain each symptom in terms of how Observer works, and say what you would change.',
    rubric: [
      { id: 'lapsed-listener', text: 'Explains the leak: the long-lived subject holds strong references to listeners that are never unregistered, and fixes it by unregistering when the session closes', weight: 3, level: 'must' },
      { id: 'synchronous', text: 'Explains that notification is synchronous on the publisher\'s thread, so a listener\'s exception or slowness becomes the publisher\'s, and proposes isolation', weight: 3, level: 'must' },
      { id: 'before-commit', text: 'Explains the phantom email: the listener ran inside the transaction, which later rolled back; side effects must wait until after commit', weight: 3, level: 'must' },
      { id: 'no-ordering', text: 'States that Observer gives no ordering contract between listeners, and makes a required sequence explicit instead of relying on registration order', weight: 2, level: 'must' },
      { id: 'after-commit-gap', text: 'Notes that an after-commit action is not atomic with the commit and can be lost on a crash; uses an outbox where the notification must not be lost', weight: 2, level: 'senior' },
      { id: 'classify-listeners', text: 'Distinguishes listeners that are part of the business transaction (loyalty points) from those that are side effects (email, dashboard) and treats them differently', weight: 2, level: 'senior' },
      { id: 'concurrent-registration', text: 'Addresses listeners being added and removed while notification is in progress, for example with a copy-on-write list', weight: 1, level: 'senior' },
      { id: 'async-trade-offs', text: 'States what asynchronous dispatch costs: lost context and transaction, error handling, back-pressure, ordering', weight: 2, level: 'senior' },
      { id: 'when-to-leave', text: 'Judges when in-process Observer is the wrong tool and durable messaging or an explicit call is the better design', weight: 2, level: 'staff' },
      { id: 'observability', text: 'Addresses the hidden control flow: tracing, metrics per listener, and how a failing listener is detected', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Proposes weak references as the complete fix for the leak, without mentioning unregistration',
      'Wraps each listener call in a try/catch that swallows the exception, with no logging, metrics or retry',
      'Makes everything asynchronous without considering that loyalty points may need to be transactional with the order',
      'Relies on the order in which listeners were registered to guarantee the fraud check runs first',
      'Does not connect the phantom email to transaction rollback',
    ],
    explanation:
      'Observer decouples the publisher from the listeners at compile time. At run time they remain tightly connected in four ways, and each symptom is one of them.\n\n**1. Lifetime (the lapsed listener).** The subject holds a strong reference to every listener. `OrderEvents` is a singleton and lives for the life of the process; a `LiveDashboardListener` should live as long as its session. Nothing removes it when the session closes, so it stays reachable, together with everything it references. The fix is symmetrical registration: unregister in the session-close callback. Weak references are sometimes suggested, but they make listener lifetime depend on the garbage collector and silently drop listeners that nothing else references.\n\n**2. Synchronous dispatch.** The loop calls each listener on the publisher\'s thread. An exception from the email listener propagates out of `placeOrder`; a 30-second SMTP timeout becomes a 30-second order. Listeners that are side effects must be isolated: errors caught and reported per listener, slow work moved off the request thread.\n\n**3. Transaction timing.** The listeners run inside the transaction, before commit. The email is sent, a later step fails, the transaction rolls back, and the email cannot be recalled. Irreversible side effects belong after commit. In Spring this is `@TransactionalEventListener` with the `AFTER_COMMIT` phase. That still leaves a gap: the process can crash between commit and send. If the email must not be lost, record the intent in the same transaction (an outbox) and deliver from there.\n\n**4. Ordering.** The pattern does not define an order between listeners. Registration order is an implementation accident that changes with refactoring or bean initialisation order. If fraud flagging must precede loyalty points, that is a dependency and should be visible: call both in sequence from one place, or have the fraud step emit its own event that loyalty reacts to.\n\nIt helps to sort the listeners into two kinds. Loyalty points may well need to be atomic with the order: then it should run in the transaction and its failure should fail the order, and arguably it should be an explicit call. Email and dashboards are reactions: after commit, isolated, and durable if they matter.\n\nThe listener list itself also needs care: sessions register and unregister on other threads while a notification is iterating, so a plain `ArrayList` throws `ConcurrentModificationException` or misbehaves. A `CopyOnWriteArrayList` suits this read-mostly use.',
    productionImplications:
      'In-process events make the control flow invisible in the code that publishes them, so they need deliberate observability: a timer and error counter per listener, a log entry naming the listener that failed, and a gauge of the number of registered listeners, which would have revealed the leak long before the heap dump. Moving listeners to an executor changes failure modes instead of removing them: the queue needs a bound, the thread loses the MDC, security context and transaction of the publisher, and work in the queue is lost on shutdown unless it is drained. When a reaction must survive a crash, in-process Observer is the wrong tool and an outbox with a message broker is the right one.',
    misconceptions: [
      {
        claim: 'Observer decouples the publisher from its listeners, so a listener cannot affect the publisher.',
        correction:
          'The decoupling is in the type dependencies. With synchronous dispatch the listeners share the publisher\'s thread, transaction and failure, unless that is changed deliberately.',
      },
      {
        claim: 'The garbage collector removes listeners that are no longer needed.',
        correction:
          'A listener referenced from a live subject is reachable and is never collected. It must be unregistered explicitly.',
      },
      {
        claim: 'Listeners are called in the order in which they were registered, and that can be relied on.',
        correction: 'Some implementations happen to do that, but it is not part of the pattern\'s contract and changes with wiring. A required order must be expressed explicitly.',
      },
    ],
    modelAnswer:
      'All four come from the fact that Observer only decouples the types. At run time the listeners share the publisher\'s lifetime, thread and transaction.\n\nThe heap growth is the lapsed-listener problem: the singleton publisher holds strong references to dashboard listeners and nobody removes them when the session closes. I would unregister in the close callback and add a gauge on listener count. I would not rely on weak references.\n\nOrders failing during the SMTP outage is synchronous dispatch: the email listener throws or blocks on the order thread. Email is a side effect, so it should not be able to fail or slow the order.\n\nThe email for a non-existent order is timing: the listener ran inside the transaction and the transaction rolled back afterwards. Side effects like that must happen after commit. And because the process could die between commit and send, if the email matters I would write an outbox record in the transaction and send from there.\n\nThe fraud ordering issue is that the pattern promises no order. If one step must precede another, that is a dependency, and I would make it explicit: an orchestrating call, or the fraud step publishing its own event.\n\nMore generally I would split the listeners. Loyalty points probably belong in the transaction, perhaps as a direct call. Email and dashboards are after-commit reactions, isolated from each other, with metrics per listener.',
    followUps: [
      {
        prompt: 'A colleague suggests storing listeners in weak references so they clean themselves up. What are the problems with that?',
        difficulty: 'advanced',
        keyPoints: [
          'A listener that nothing else references, such as a lambda or anonymous class registered inline, can be collected immediately and silently stops receiving events',
          'Cleanup happens at an unpredictable time: until the collector runs, dead listeners are still notified',
          'The behaviour depends on heap pressure and collector, which makes failures unreproducible',
          'It hides a lifecycle bug instead of fixing it; explicit unregistration tied to the owner\'s lifecycle is deterministic',
        ],
        modelAnswer:
          'Weak references make the listener\'s lifetime the garbage collector\'s decision. That fails in both directions. A listener registered as a lambda or an anonymous object has no other strong reference, so it can disappear after the next collection and events are silently dropped. In the other direction, a listener for a closed session keeps being notified until a collection happens to run, so I still do work for dead sessions and may hit errors writing to a closed socket. And it all varies with heap size and collector, so it is hard to reproduce. The actual defect is that registration has no matching unregistration. I would fix that, by tying it to the session lifecycle, and at most use weak references as a safety net with a metric.',
      },
      {
        prompt:
          'You move the email listener to Spring\'s `@TransactionalEventListener` with the default `AFTER_COMMIT` phase. It also saves an `EmailLog` entity through a repository, and the row never appears. Why, and what are the options?',
        difficulty: 'expert',
        keyPoints: [
          'After commit, the original transaction is complete but its resources are still bound to the thread; data access joins that context and nothing commits the new changes',
          'The listener needs its own transaction: `@Transactional(propagation = REQUIRES_NEW)` on the listener method, or dispatch to another thread with its own transaction',
          'A failure in an after-commit listener cannot roll back the order, and Spring logs rather than propagates such exceptions',
          'If the log entry or the email must not be lost, write an outbox row inside the original transaction instead',
        ],
        modelAnswer:
          'In the after-commit phase the original transaction has already committed, but its resources are still bound to the thread. The repository call participates in that finished transactional context, so the entity is put into a persistence context that nobody will flush and commit. The row is never written and no error is raised. The fix is to give the listener its own transaction, with propagation REQUIRES_NEW on the listener method, or to run it asynchronously where it starts a fresh one. I would also remember that whatever happens there can no longer affect the order: an exception is logged, not propagated. So if the email log is important, I would not rely on after-commit at all. I would insert an outbox row in the original transaction and let a separate process send the email and record the result.',
      },
    ],
    prerequisites: ['Observer pattern', 'Transaction commit and rollback', 'Java reachability and garbage collection'],
    versions: [
      { tech: 'Spring Framework', range: '4.2+', note: 'The second follow-up refers to @TransactionalEventListener, introduced in 4.2.' },
      { tech: 'Spring Framework', range: '6.1+', note: 'A @Transactional annotation on a @TransactionalEventListener method must declare REQUIRES_NEW propagation (NOT_SUPPORTED is also accepted in later 6.x releases); other propagation is rejected at startup.' },
    ],
    references: [
      { title: 'Design Patterns (Gamma, Helm, Johnson, Vlissides)', kind: 'book', locator: 'Chapter 5, Observer: Consequences and Implementation' },
      { title: 'Refactoring.Guru: Observer', url: 'https://refactoring.guru/design-patterns/observer', kind: 'article' },
      { title: 'Spring Framework reference: Transaction-bound events', url: 'https://docs.spring.io/spring-framework/reference/data-access/transaction/event.html', kind: 'official' },
      { title: 'TransactionalEventListener (Spring Framework API)', url: 'https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/transaction/event/TransactionalEventListener.html', kind: 'official' },
      { title: 'Microservices.io: Transactional outbox', url: 'https://microservices.io/patterns/data/transactional-outbox.html', kind: 'article' },
    ],
    estimatedSeconds: 600,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
])
