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
  {
    id: 'patterns-behavioral-004',
    tags: ['command', 'queueing', 'undo', 'pattern-identification'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'Back-office adjustments that run later and can be reversed',
    prompt:
      'Operators of a lending platform issue account adjustments: waive a fee, extend a due date, correct an interest charge. The requirements:\n\n- each adjustment is recorded with all its parameters and the operator who requested it, before anything is executed;\n- a worker executes recorded adjustments later, and retries an adjustment after a transient failure;\n- an operator can reverse an executed adjustment.\n\nWhich pattern describes representing each adjustment as an object that meets these requirements?',
    options: [
      {
        id: 'command',
        text: 'Command',
        rationale:
          'Correct. Command turns a request into an object that carries everything needed to perform it. Because the request is an object, it can be stored, queued, logged, executed by someone other than its creator, retried and, with an inverse operation, undone.',
      },
      {
        id: 'strategy',
        text: 'Strategy',
        rationale:
          'Strategy makes interchangeable algorithms selectable behind one interface, such as different fee formulas. A strategy is not a particular request with its own parameters, and storing, queueing or reversing it is not what the pattern is about.',
      },
      {
        id: 'memento',
        text: 'Memento',
        rationale:
          'Memento captures an object\'s internal state so that it can be restored later. It could support reversal by restoring a snapshot, but it does not represent the adjustment, its parameters or its deferred execution.',
      },
      {
        id: 'observer',
        text: 'Observer',
        rationale:
          'Observer notifies dependents when a subject changes. It could tell other components that an adjustment was executed, but it does not model the adjustment itself.',
      },
      {
        id: 'template-method',
        text: 'Template Method',
        rationale:
          'Template Method fixes the steps of an algorithm in a base class and lets subclasses fill in some of them. It could structure the execution of an adjustment, but not its recording, queueing or reversal.',
      },
    ],
    answer: 'command',
    explanation:
      'The **Command** pattern encapsulates a request as an object. The GoF intent lists exactly the needs in this prompt: parameterising, queueing and logging requests, and supporting undoable operations.\n\nA typical shape:\n\n```java\nsealed interface Adjustment permits WaiveFee, ExtendDueDate, CorrectInterest {\n    UUID id();\n    String requestedBy();\n    void execute(AccountService accounts);\n    Adjustment inverse();\n}\n```\n\n- **Recorded before execution:** the command is serialised to a table or a queue with its parameters and requester.\n- **Executed later by someone else:** the worker does not need to know which kind of adjustment it has; it calls `execute`.\n- **Retried:** a command with a stable `id` can be executed idempotently, so a retry after a timeout does not apply the adjustment twice.\n- **Reversed:** each command can produce its inverse.\n\nIn financial systems "undo" rarely means deleting history. Reversing a fee waiver is a new, compensating adjustment that is itself recorded, so the audit trail shows both. That is still Command, with the inverse modelled as another command.',
    productionImplications:
      'Persisted commands become a contract: the serialised form of an adjustment queued today must still be readable by the code deployed next week, so version the payload. Retries make idempotency mandatory; key each execution by the command id and record its outcome. Reversal should be a compensating command, not an in-place edit, so that statements already sent to customers remain explainable. The stored commands double as an audit log, which back-office tools in regulated environments usually need anyway.',
    misconceptions: [
      {
        claim: 'Command is just an interface with an `execute()` method, which is the same as Strategy.',
        correction:
          'The shapes are similar. A strategy is an interchangeable algorithm used by a context; a command is a specific request, with its parameters, that can be stored, passed around and executed later.',
      },
      {
        claim: 'Undo in a Command means restoring the previous state.',
        correction:
          'It can, but in systems with an audit requirement it is usually a new compensating command. History is appended to, not rewritten.',
      },
    ],
    modelAnswer:
      'That is Command. Each adjustment becomes an object that carries its parameters and the requesting operator, so I can persist it before executing it, have a worker execute it later without knowing its type, retry it safely if it carries an id I use for idempotency, and reverse it by producing an inverse command. Strategy has a similar shape but is about choosing among algorithms, and Memento would only give me a state snapshot. In a financial system I would make the reversal a new compensating adjustment rather than restoring state, so the audit trail shows both.',
    followUps: [
      {
        prompt: 'A worker crashes after executing an adjustment but before marking it as done. What prevents the retry from applying it twice?',
        difficulty: 'intermediate',
        keyPoints: [
          'Give each command a stable id and record its execution in the same transaction as its effect',
          'On retry, check the record and skip commands already applied',
          'If the effect is in another system, pass the id as an idempotency key',
          'Marking done in a separate step after the effect is exactly what creates the window',
        ],
      },
    ],
    prerequisites: ['Interfaces and polymorphism', 'Idempotency'],
    versions: [],
    references: [
      { title: 'Design Patterns (Gamma, Helm, Johnson, Vlissides)', kind: 'book', locator: 'Chapter 5, Command' },
      { title: 'Refactoring.Guru: Command', url: 'https://refactoring.guru/design-patterns/command', kind: 'article' },
    ],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'patterns-behavioral-005',
    tags: ['chain-of-responsibility', 'validation-chain', 'payments'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'A payment check chain that skips a check',
    prompt:
      'Outgoing payments pass through a chain of checks: authentication, an amount limit, then a sanctions screen. `AuthenticationCheck` (not shown) is written like `SanctionsCheck`. The rules are that payments above 10,000.00 are rejected and every payment is screened.\n\nAn audit finds that payments of 10,000.00 or less are approved without being screened, while larger payments are rejected as expected. Select the line that causes this.',
    snippet: {
      language: 'java',
      code: code`
        public abstract class PaymentCheck {
            private PaymentCheck next;

            public PaymentCheck linkWith(PaymentCheck next) {
                this.next = next;
                return next;
            }

            public abstract CheckResult check(Payment payment);

            protected CheckResult checkNext(Payment payment) {
                return next == null ? CheckResult.approved() : next.check(payment);
            }
        }

        public class AmountLimitCheck extends PaymentCheck {
            private final BigDecimal limit;

            public AmountLimitCheck(BigDecimal limit) {
                this.limit = limit;
            }

            @Override
            public CheckResult check(Payment payment) {
                if (payment.amount().compareTo(limit) > 0) {
                    return CheckResult.rejected("amount above limit");
                }
                return CheckResult.approved();
            }
        }

        public class SanctionsCheck extends PaymentCheck {
            private final SanctionsList sanctions;

            public SanctionsCheck(SanctionsList sanctions) {
                this.sanctions = sanctions;
            }

            @Override
            public CheckResult check(Payment payment) {
                if (sanctions.matches(payment.beneficiary())) {
                    return CheckResult.rejected("beneficiary is sanctioned");
                }
                return checkNext(payment);
            }
        }

        // wiring
        PaymentCheck chain = new AuthenticationCheck();
        chain.linkWith(new AmountLimitCheck(new BigDecimal("10000.00")))
             .linkWith(new SanctionsCheck(sanctionsList));
      `,
    },
    answer: [28],
    lineNotes: {
      '6': 'Returning the newly linked handler is what makes the fluent wiring on lines 50 and 51 build a chain of three. Returning `this` would instead link both checks to `AuthenticationCheck`, the second replacing the first.',
      '12': 'Approving at the end of the chain is a design decision: a payment that no check rejected is approved. It is consistent with how the other checks pass control on.',
      '25': '`> 0` rejects amounts strictly above the limit and allows exactly 10,000.00, which matches the rule. `compareTo` is also the right comparison for `BigDecimal`, unlike `equals`, which considers scale.',
      '44': 'This is the correct way for a check to pass a request it does not reject to the rest of the chain.',
    },
    explanation:
      'In a Chain of Responsibility each handler decides one of two things: handle the request itself (here, reject it) or pass it to the next handler. A handler that returns a final result without passing it on **ends the chain** for that request.\n\n`AmountLimitCheck` rejects correctly, but for an amount within the limit it returns `CheckResult.approved()` on line 28. That is a final answer: control never reaches `SanctionsCheck`, which is linked after it. The fix is to pass the request on:\n\n```java\nreturn checkNext(payment);\n```\n\nLarger payments behave as expected only because they are rejected before the missing hand-off matters, which is why the bug survives tests that focus on rejections.\n\nThis failure mode is built into the classic form of the pattern: every handler must remember to delegate, and forgetting looks like ordinary code. Two structural defences:\n\n- Make the base class own the flow, with a `final` method that runs the handler\'s own rule and then calls the next one, so subclasses only return "reject" or "no objection" (a Template Method around the chain).\n- Replace the linked list with a `List<PaymentCheck>` iterated by a runner that stops at the first rejection, so no handler controls whether the others run.',
    productionImplications:
      'Silent skipping of a compliance check is among the most expensive bugs a payments system can have, because nothing fails and nothing is logged. Defences beyond the code fix: record which checks ran for each payment and alert when the recorded set differs from the expected set; write tests that assert every check is consulted for an approved payment, not only that bad payments are rejected; and keep the order and membership of the chain in one place that compliance can review. Mutable linking through `linkWith` also means the chain can be rewired accidentally at run time if handler instances are shared, so build it once and treat it as immutable.',
    misconceptions: [
      {
        claim: 'In a Chain of Responsibility every handler always runs.',
        correction:
          'Each handler decides whether to pass the request on. In validation chains that is exactly the risk: one handler returning early silently disables all those after it.',
      },
      {
        claim: 'Testing that invalid requests are rejected proves the chain works.',
        correction:
          'It proves the rejecting handlers are reached for those inputs. The skip appears only on the approval path, so tests must also show that an approved request passed every check.',
      },
    ],
    modelAnswer:
      'Line twenty-eight. When the amount is within the limit, AmountLimitCheck returns approved instead of handing the payment to the next check, so the chain stops there and the sanctions screen never runs. Big payments look fine only because they are rejected before that point. The fix is return checkNext of payment. I would also change the structure, because in this classic form every handler has to remember to delegate. Either the base class owns the flow with a final method that runs the rule and then the next check, or the checks go in a list that a runner walks until one rejects. And I would record which checks ran for each payment, so a missing one is visible.',
    followUps: [
      {
        prompt: 'Redesign the chain so that a handler cannot forget to pass the payment on.',
        difficulty: 'intermediate',
        keyPoints: [
          'Each check returns an outcome (reject with a reason, or no objection) and has no reference to the next check',
          'A runner iterates an ordered, immutable list and stops at the first rejection',
          'Order and membership live in one place and can be asserted in a test',
          'The runner can record which checks ran, which supports auditing',
        ],
      },
    ],
    prerequisites: ['Chain of Responsibility', 'BigDecimal comparison'],
    versions: [],
    references: [
      { title: 'Design Patterns (Gamma, Helm, Johnson, Vlissides)', kind: 'book', locator: 'Chapter 5, Chain of Responsibility' },
      { title: 'Refactoring.Guru: Chain of Responsibility', url: 'https://refactoring.guru/design-patterns/chain-of-responsibility', kind: 'article' },
    ],
    hints: ['Which handlers pass a payment on, and which return a final result?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'patterns-behavioral-006',
    tags: ['observer', 'python', 'iteration', 'unsubscribe'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'A one-shot listener in a Python event bus',
    prompt: 'The `welcome_once` listener unsubscribes itself the first time it runs. What does the script print with CPython 3.11?',
    exhibits: [
      {
        id: 'script',
        kind: 'code',
        language: 'python',
        code: code`
          class EventBus:
              def __init__(self):
                  self._listeners = []

              def subscribe(self, listener):
                  self._listeners.append(listener)

              def unsubscribe(self, listener):
                  self._listeners.remove(listener)

              def publish(self, event):
                  for listener in self._listeners:
                      listener(event)


          bus = EventBus()


          def welcome_once(event):
              print(f"welcome {event}")
              bus.unsubscribe(welcome_once)


          def audit(event):
              print(f"audit {event}")


          def metrics(event):
              print(f"metrics {event}")


          bus.subscribe(welcome_once)
          bus.subscribe(audit)
          bus.subscribe(metrics)

          bus.publish("order-1")
          bus.publish("order-2")
        `,
        expectedOutput: 'welcome order-1\nmetrics order-1\naudit order-2\nmetrics order-2\n',
      },
    ],
    options: [
      {
        id: 'skips-audit',
        text: '`welcome order-1`, `metrics order-1`, `audit order-2`, `metrics order-2`',
        rationale:
          'Correct. The list iterator works by index. After index 0 runs and removes itself, `audit` moves to index 0 and `metrics` to index 1; the iterator continues at index 1, so `audit` is skipped for the first event.',
      },
      {
        id: 'all-run',
        text: '`welcome order-1`, `audit order-1`, `metrics order-1`, `audit order-2`, `metrics order-2`',
        rationale:
          'This is what the author intended. It would happen if `publish` iterated over a copy, for example `list(self._listeners)`, but the loop iterates over the live list.',
      },
      {
        id: 'runtime-error',
        text: '`welcome order-1`, then a `RuntimeError` because the list changed size during iteration',
        rationale:
          'Python raises that error for dictionaries and sets that change size during iteration. A list iterator performs no such check; it simply continues with the next index.',
      },
      {
        id: 'skips-metrics',
        text: '`welcome order-1`, `audit order-1`, `audit order-2`, `metrics order-2`',
        rationale:
          'The element that is skipped is the one that moves into the position just visited, which is `audit`, not the one after it.',
      },
    ],
    answer: 'skips-audit',
    explanation:
      'A `for` loop over a list uses an iterator that keeps an index. The Python documentation states that iterators over mutable sequences access values by index and that the index keeps advancing even if the sequence is mutated.\n\nTrace of the first `publish`:\n\n1. Index 0 is `welcome_once`. It prints and removes itself. The list is now `[audit, metrics]`.\n2. The iterator advances to index 1, which is now `metrics`. It prints.\n3. Index 2 is past the end; the loop ends.\n\n`audit` slid into index 0, a position the iterator had already passed, so it did not run for `order-1`. For `order-2` the list is stable and both remaining listeners run.\n\nNo error is raised. Unlike Java\'s `ArrayList` iterator, which fails fast with `ConcurrentModificationException`, and unlike Python\'s own `dict` and `set` iterators, a list iterator does not detect modification.\n\nThe fix is to iterate over a snapshot: `for listener in list(self._listeners):` or `tuple(...)`. Then removal during notification takes effect from the next event, and every listener registered at the start of `publish` is called once.',
    productionImplications:
      'Self-removing listeners are common: one-shot callbacks, listeners for a connection that closes, handlers that unsubscribe when a condition is met. With a live list, each removal silently skips a different listener depending on registration order, which produces intermittent symptoms such as an audit record missing for some events. Snapshot the listener list at the start of notification. In threaded code also guard subscription changes, since a snapshot taken while another thread modifies the list needs a lock, or use an immutable tuple that `subscribe` and `unsubscribe` replace.',
    misconceptions: [
      {
        claim: 'Python raises an error if a list is modified while it is being iterated.',
        correction:
          'Only dictionaries and sets detect size changes during iteration. List iteration continues by index and silently skips or repeats elements.',
      },
      {
        claim: 'Removing an element during iteration skips the element after it.',
        correction:
          'It skips the element that moves into the removed position, because the iterator has already passed that index.',
      },
    ],
    modelAnswer:
      'It prints welcome order-1, metrics order-1, then audit order-2 and metrics order-2. The list iterator works by index. When welcome_once removes itself at index zero, audit slides down into index zero, the iterator moves on to index one, which is now metrics, so audit is silently skipped for the first event. Python only raises for dicts and sets changing size, not lists. The fix is to iterate over a snapshot of the listeners in publish, so an unsubscribe takes effect from the next event.',
    followUps: [
      {
        prompt: 'What would the Java equivalent do, iterating an `ArrayList` with an enhanced `for` loop while a listener removes itself? And with a `CopyOnWriteArrayList`?',
        difficulty: 'intermediate',
        keyPoints: [
          '`ArrayList` iterators are fail-fast: the next call to `next()` throws `ConcurrentModificationException`, on a best-effort basis',
          'A special case: removing the second-to-last element makes `hasNext()` return false, so the loop ends silently without the exception',
          '`CopyOnWriteArrayList` iterates over a snapshot, so all listeners present at the start are notified and the removal applies to later iterations',
          'Copy-on-write suits listener lists: rare writes, frequent iteration',
        ],
      },
    ],
    prerequisites: ['Observer', 'Python iteration protocol'],
    versions: [
      { tech: 'Python', range: '3.x', note: 'List iteration by index without modification checks is the behaviour of all CPython 3 versions, including free-threaded builds.' },
    ],
    references: [
      { title: 'Python 3.11 documentation: Common Sequence Operations', url: 'https://docs.python.org/3.11/library/stdtypes.html#common-sequence-operations', kind: 'official' },
      { title: 'Python 3.11 tutorial: for Statements', url: 'https://docs.python.org/3.11/tutorial/controlflow.html#for-statements', kind: 'official' },
      { title: 'Refactoring.Guru: Observer', url: 'https://refactoring.guru/design-patterns/observer', kind: 'article' },
    ],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'patterns-behavioral-007',
    tags: ['specification', 'spring-data-jpa', 'criteria-api', 'query-translation'],
    difficulty: 'advanced',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Business rules as specifications, in memory and in the database',
    prompt:
      'A collections team models eligibility rules with the Specification pattern. An in-house `Spec<T>` interface has `isSatisfiedBy(T)` and the combinators `and`, `or` and `not`. For queries they also write Spring Data JPA `Specification<T>` versions of some rules, passed to a repository that extends `JpaSpecificationExecutor`.\n\nWhich statements are accurate? Select all that apply.',
    options: [
      {
        id: 'compose',
        text: 'A rule such as "overdue and not disputed" can be built once from `and`, `or` and `not`, then reused to validate one account and to select accounts.',
        rationale:
          'Correct. This is the purpose of the pattern: business predicates as named, combinable objects instead of conditions repeated across services.',
      },
      {
        id: 'in-memory',
        text: 'Filtering the result of `findAll()` with `isSatisfiedBy` selects the right accounts but reads every account into memory.',
        rationale:
          'Correct. For selection over a large table the rule has to be expressed in the query. The in-memory form is ideal for checking one object. Used for selection it turns a filter into a full table read plus entity materialisation.',
      },
      {
        id: 'criteria',
        text: 'A Spring Data JPA `Specification` produces a Criteria API `Predicate` from the root, the query and the `CriteriaBuilder`, so the condition becomes part of the SQL `WHERE` clause.',
        rationale:
          'Correct. `toPredicate(Root, CriteriaQuery, CriteriaBuilder)` returns a JPA `Predicate` that Hibernate renders into SQL, so the database does the filtering.',
      },
      {
        id: 'equivalent',
        text: 'When the in-memory and the JPA version of a rule are written from the same requirement, they are guaranteed to select the same accounts, because both apply the same predicate logic.',
        rationale:
          'Two implementations can disagree: SQL\'s three-valued logic treats `NULL` differently from Java\'s `null` checks, string comparison depends on the database collation, and date conditions depend on time zones. Equivalence has to be tested, not assumed.',
      },
      {
        id: 'class-per-combination',
        text: 'The pattern requires a separate class for every combination of conditions that the business uses, so that each combination can be named and tested.',
        rationale:
          'The opposite: combinators build combinations from a small set of leaf specifications at run time. Classes are needed for leaf rules, not for each combination.',
      },
      {
        id: 'lazy-free',
        text: 'Calling `isSatisfiedBy` on loaded entities costs no further queries even when the rule navigates a lazy association, because the association belongs to an entity that is already loaded.',
        rationale:
          'Navigating an uninitialised lazy association triggers a query for it. Applying such a rule to many entities causes one query per entity, the N+1 problem, unless the association is fetched up front.',
      },
    ],
    answer: ['compose', 'in-memory', 'criteria'],
    explanation:
      'The **Specification** pattern, described by Eric Evans and Martin Fowler, represents a business rule as an object with a single question: does this candidate satisfy me? Composite specifications (`and`, `or`, `not`) build complex rules from simple ones. Evans names three uses: **validation** (is this object acceptable?), **selection** (which objects qualify?) and **building to order**.\n\nThe practical tension is selection. An in-memory predicate is executed in the JVM, so selecting with it means loading every candidate first. Spring Data JPA\'s `Specification<T>` solves this differently: `toPredicate(Root<T>, CriteriaQuery<?>, CriteriaBuilder)` builds a JPA Criteria `Predicate`, Hibernate translates it into SQL, and the database filters and can use indexes. Spring Data\'s `Specification` also offers `and`, `or` and a static `not`.\n\nTeams that keep both forms have two implementations of one rule, and they can drift:\n\n- `NULL` in SQL makes `disputed = false` exclude rows where `disputed` is `NULL`, while a Java check `!Boolean.TRUE.equals(disputed)` includes them;\n- string equality may be case-insensitive under the database collation;\n- "overdue" computed with `LocalDate.now()` in the JVM and `current_date` in the database can differ around midnight if the time zones differ.\n\nA contract test that runs both forms over the same fixture data catches drift. Finally, in-memory rules that navigate lazy associations quietly issue a query per entity.',
    productionImplications:
      'Choose one form per use. For checks on a single aggregate during a command, the in-memory form is simple and fast. For batch selection, query the database with the JPA form, page through results, and fetch any associations the rule needs. Where both forms exist for one rule, keep them side by side, name them identically and cover them with one shared test fixture, including `NULL` values and boundary dates. Watch for jobs that "work" in test with a hundred rows and read the whole table in production.',
    misconceptions: [
      {
        claim: 'A specification object can be executed in memory and in the database with identical semantics.',
        correction:
          'Each execution environment has its own semantics for nulls, collation, time and numeric precision. Equivalence is a property to test.',
      },
      {
        claim: 'Specification is only useful with a query framework.',
        correction:
          'Its original uses include validating single objects and making business rules explicit and reusable in domain code, with no database involved.',
      },
    ],
    modelAnswer:
      'Three are right. Composition is the point of the pattern: a rule like overdue and not disputed gets a name and is reused for validation and selection. Filtering findAll in memory is correct but loads the whole table, so selection should go to the database. And Spring Data\'s Specification builds a Criteria predicate that ends up in the WHERE clause. The other three are wrong. Two implementations of a rule can disagree, especially on nulls, collation and time zones, so I would test them against the same data. You do not need a class per combination; combinators handle that. And a rule that walks a lazy association triggers a query per entity.',
    followUps: [
      {
        prompt: 'How would you test that the in-memory and the JPA versions of a rule agree?',
        difficulty: 'advanced',
        keyPoints: [
          'One fixture of accounts covering boundaries: nulls, exact due dates, time zone edges, case differences',
          'Run the JPA version against a real database of the production type, for example with Testcontainers',
          'Run the in-memory version over the same entities and compare the selected ids',
          'Add each production discrepancy found as a new fixture row',
        ],
      },
    ],
    prerequisites: ['JPA Criteria API', 'Lazy loading and N+1 queries', 'SQL NULL semantics'],
    versions: [
      { tech: 'Spring Data JPA', range: '3.x and 4.x', note: 'Specification.toPredicate(Root, CriteriaQuery, CriteriaBuilder) exists in both; 4.0 adds PredicateSpecification and related query-type-agnostic variants.' },
    ],
    references: [
      { title: 'Eric Evans and Martin Fowler: Specifications', url: 'https://martinfowler.com/apsupp/spec.pdf', kind: 'paper' },
      { title: 'Spring Data JPA reference: Specifications', url: 'https://docs.spring.io/spring-data/jpa/reference/jpa/specifications.html', kind: 'official' },
      { title: 'Domain-Driven Design (Evans)', kind: 'book', locator: 'Chapter 9, Making Implicit Concepts Explicit: Specification' },
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', fingerprint: '9eac849cf5329ea6', limitations: 'Options reworded to remove answer cues on 2026-12-07; new distractors checked against Spring Data JPA Specification Javadoc.' },
  },
  {
    id: 'patterns-behavioral-008',
    tags: ['template-method', 'constructor', 'initialisation-order', 'constant-variables'],
    difficulty: 'expert',
    format: 'predict-output',
    interaction: 'single',
    title: 'A template step called from a base-class constructor',
    prompt:
      'A base class runs a step of its template from its constructor, and the subclass implements the step using its own fields. What does the program print on Java 17?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          import java.math.BigDecimal;

          public class Main {
              static abstract class StatementJob {
                  StatementJob() {
                      System.out.println("header: " + header());
                  }

                  protected abstract String header();
              }

              static final class InvoiceJob extends StatementJob {
                  private final String currency = "EUR";
                  private final BigDecimal minimum = new BigDecimal("50.00");
                  private String region = "EU";

                  InvoiceJob() {
                      System.out.println("ready: " + header());
                  }

                  @Override
                  protected String header() {
                      return currency + " " + minimum + " " + region;
                  }
              }

              public static void main(String[] args) {
                  new InvoiceJob();
              }
          }
        `,
        expectedOutput: 'header: EUR null null\nready: EUR 50.00 EU\n',
      },
    ],
    options: [
      {
        id: 'constant-inlined',
        text: '`header: EUR null null` then `ready: EUR 50.00 EU`',
        rationale:
          'Correct. The subclass field initialisers have not run when the superclass constructor calls `header()`, so `minimum` and `region` are still `null`. `currency` is a constant variable, a `final String` initialised with a constant expression, and the compiler replaces its use with the value `"EUR"`.',
      },
      {
        id: 'all-null',
        text: '`header: null null null` then `ready: EUR 50.00 EU`',
        rationale:
          'This applies the initialisation order correctly but misses that `currency` is a compile-time constant. Its value is inlined into `header()`, so it does not depend on the field having been assigned yet.',
      },
      {
        id: 'initialised',
        text: '`header: EUR 50.00 EU` then `ready: EUR 50.00 EU`',
        rationale:
          'This assumes field initialisers run before the superclass constructor. They run after it returns, as part of the subclass constructor.',
      },
      {
        id: 'npe',
        text: 'A `NullPointerException` from the superclass constructor',
        rationale:
          'String concatenation converts a `null` reference to the text `"null"`; it does not dereference it. The values are wrong but no exception is thrown here.',
      },
    ],
    answer: 'constant-inlined',
    explanation:
      'Two rules of the Java Language Specification combine here.\n\n**Initialisation order (JLS 12.5).** `new InvoiceJob()` first allocates the object with every field at its default value (`null`, `0`, `false`). The `InvoiceJob` constructor begins with an implicit `super()`. Only after the superclass constructor returns are the instance variable initialisers of `InvoiceJob` executed, followed by the rest of its constructor body. Method calls are dispatched dynamically even during construction, so the `header()` call in `StatementJob`\'s constructor runs the subclass\'s override, which reads fields not yet initialised: `minimum` and `region` are `null`.\n\n**Constant variables (JLS 4.12.4 and 13.1).** `private final String currency = "EUR"` is a constant variable: `final`, of type `String`, initialised with a constant expression. References to it are resolved at compile time to the value, so `header()` contains the literal `"EUR"` and does not read the field. `minimum` is `final` too, but `new BigDecimal(...)` is not a constant expression, so it is an ordinary field read.\n\nAfter `super()` returns, the initialisers run, and the second call sees all values.\n\nThis is why Effective Java says constructors must not invoke overridable methods, and why a Template Method should be run by an explicit call after construction, not from the constructor. Note how the constant makes the bug harder to spot: the first field looks fine in a quick test.',
    productionImplications:
      'Calling overridable methods from constructors creates objects that are observed half-built: `null` fields in logs, a `NullPointerException` in a subclass that calls a method on its field, or a listener registered with `this` before the object is complete. The constant-variable rule makes such bugs intermittent across refactorings: changing `"EUR"` to a value read from configuration turns a working class into a failing one without touching the template. Defences: keep constructors to field assignment, make template methods `final` and invoke them explicitly (`job.run()`), or pass the varying parts into the base constructor as arguments so they are available before the template needs them.',
    misconceptions: [
      {
        claim: 'Field initialisers of a class run before any constructor code, including the superclass constructor.',
        correction:
          'They run after the superclass constructor returns and before the remaining statements of the class\'s own constructor.',
      },
      {
        claim: 'All `final` fields behave the same way during construction.',
        correction:
          'Only constant variables, primitive or `String` `final` fields initialised with constant expressions, are inlined by the compiler. Other `final` fields are read normally and can be observed at their default value.',
      },
    ],
    modelAnswer:
      'It prints header: EUR null null, then ready: EUR 50.00 EU. The superclass constructor runs before the subclass field initialisers, and the header call is dispatched to the override, so minimum and region are still null. Currency is the subtle one: it is a final String initialised with a literal, so it is a constant variable and the compiler inlines EUR into the method; the field is never read. That is why it looks fine. The lesson for Template Method is not to run the template from the constructor: keep constructors to assignment and call the template explicitly, or pass what the steps need into the base constructor.',
    followUps: [
      {
        prompt: 'Restructure the job so that the base class still controls the order of the steps but no step can observe an uninitialised subclass.',
        difficulty: 'expert',
        keyPoints: [
          'Move the template out of the constructor into a `final` method such as `run()`, called after construction',
          'Or pass the varying data to the base constructor so it is assigned before any step runs',
          'Or replace inheritance with composition: the job receives step objects (strategies) that are fully built before the job is',
          'A static factory can create and then start the object, keeping construction and execution separate for callers',
        ],
      },
    ],
    prerequisites: ['Template Method', 'Object construction order in Java'],
    versions: [{ tech: 'Java', range: '17+', note: 'The initialisation order and constant-variable rules are unchanged in later versions. Flexible constructor bodies (JEP 513, Java 25) allow statements before super(), but field initialisers still run after it.' }],
    references: [
      { title: 'JLS 21, 12.5: Creation of New Class Instances', url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-12.html#jls-12.5', kind: 'spec' },
      { title: 'JLS 21, 4.12.4: final Variables', url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-4.html#jls-4.12.4', kind: 'spec' },
      { title: 'Effective Java, 3rd edition (Bloch)', kind: 'book', locator: 'Item 19: Design and document for inheritance or else prohibit it' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'patterns-behavioral-009',
    tags: ['state', 'state-machine', 'enum-transitions', 'optimistic-locking', 'payments'],
    difficulty: 'advanced',
    format: 'compare-approaches',
    interaction: 'open',
    title: 'Modelling a payment lifecycle with explicit states',
    prompt:
      'A payment moves through the statuses `CREATED`, `AUTHORISED`, `CAPTURED`, `REFUNDED`, `FAILED` and `CANCELLED`. Today the transitions are scattered: four services contain checks such as `if (payment.getStatus() == AUTHORISED) { ... payment.setStatus(CAPTURED); }`. Two defects reached production: a refund was issued for a payment that had never been captured, and a payment was captured twice when two capture requests arrived at the same time.\n\nCompare the State pattern, an enum with an explicit transition table, and a workflow engine for this lifecycle. Which would you choose, and how do you prevent both defects?',
    rubric: [
      { id: 'centralise', text: 'Identifies the root problem as transition rules spread over several services, and centralises them in one place that rejects illegal transitions', weight: 3, level: 'must' },
      { id: 'state-pattern', text: 'Describes the State pattern correctly: one class per state, the payment delegates operations to its current state object, each state allows or rejects operations', weight: 2, level: 'must' },
      { id: 'enum-table', text: 'Describes the enum-based alternative: a table of allowed transitions per status, checked by a single `transitionTo` method, and when it is enough', weight: 2, level: 'must' },
      { id: 'concurrency', text: 'Recognises that the double capture is a concurrency problem that no in-memory pattern solves, and fixes it in the database: optimistic locking with a version or a conditional update on the expected status', weight: 3, level: 'must' },
      { id: 'external-idempotency', text: 'Makes the call to the payment processor idempotent, for example with an idempotency key derived from the payment, since the status check alone does not protect the external side effect', weight: 2, level: 'senior' },
      { id: 'choice', text: 'Chooses with reasons tied to the case: few states and behaviour mostly uniform favour the table; per-state behaviour favours State; long-running, timer-driven multi-step flows favour a workflow engine', weight: 2, level: 'senior' },
      { id: 'persistence', text: 'Notes that the status is persisted as data and state objects are rebuilt from it, so the persisted value stays the source of truth', weight: 1, level: 'senior' },
      { id: 'history', text: 'Records transitions as an append-only history with reason and actor, for audit and reconciliation with the processor', weight: 1, level: 'staff' },
      { id: 'migration', text: 'Plans the migration: introduce the central transition method, route the four services through it, then forbid direct status setters', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Believes the State pattern by itself prevents the double capture',
      'Proposes a workflow engine without weighing its operational cost for six states',
      'Keeps a public `setStatus` that bypasses the transition rules',
      'Fixes the race with a JVM `synchronized` block in a service that runs several instances',
      'Does not consider the external processor call when reasoning about duplicates',
    ],
    explanation:
      'The two defects have different causes and need different fixes.\n\n**Illegal transition (refund before capture).** The rule "refund only from `CAPTURED`" exists only where someone remembered it. Any of the three designs fixes this by making transitions go through one place.\n\n- **Enum with a transition table.** `Map<Status, Set<Status>>` of allowed targets and one `payment.transitionTo(target)` that throws on anything else, plus removal of the public setter. Simple, data-like, easy to print as a diagram and to test exhaustively. Best when behaviour does not differ much by state.\n- **State pattern.** An interface with `authorise`, `capture`, `refund`, `cancel`; one class per state; the payment delegates to its current state, which performs the allowed operations and returns the next state, and rejects the rest. Best when each state carries different behaviour, such as different fees or side effects. Costs one class per state and spreads the transition overview over several files.\n- **Workflow engine.** Durable, long-running orchestration with timers, retries and human steps. Valuable when a lifecycle spans days and several systems (for example chargebacks with deadlines), heavy for six states inside one service.\n\nFor this case a transition table, or State if per-state behaviour is significant, is proportionate.\n\n**Double capture.** Two requests load the payment as `AUTHORISED` at the same time; both pass the check; both capture. No in-memory structure prevents that across threads or instances. The fix is in the database: a conditional update `UPDATE payment SET status = \'CAPTURED\' WHERE id = ? AND status = \'AUTHORISED\'` that only one request can win, or optimistic locking with a `@Version` column so the second commit fails. And because the capture calls an external processor, that call must carry an idempotency key derived from the payment, so that even a retried or duplicated request results in a single capture at the processor.',
    productionImplications:
      'Payment state is shared between your database and the processor, and they can disagree after timeouts. Persist each transition as an append-only record with time, actor and reason; it explains disputes and drives reconciliation. Expose the allowed-transition table in documentation generated from code, so support and finance see the real rules. Alert on rejected transitions: a spike usually means a client is retrying incorrectly or an integration is out of order. When moving from scattered checks to a central model, add the central method first, log instead of throwing for a while to discover undocumented transitions that production relies on, then enforce.',
    misconceptions: [
      {
        claim: 'Implementing the State pattern makes illegal transitions impossible, including under concurrency.',
        correction:
          'It prevents illegal transitions within one object in one thread. Two requests holding two copies of the same payment can both make a legal transition; only the database can arbitrate.',
      },
      {
        claim: 'A switch over the status is always inferior to the State pattern.',
        correction:
          'For a small lifecycle with uniform behaviour, an enum and a transition table is clearer and easier to verify. State earns its classes when behaviour truly differs per state.',
      },
    ],
    modelAnswer:
      'The two bugs have different causes. The refund before capture happened because the transition rules live wherever someone remembered them. I would put them in one place, and for six states with fairly uniform behaviour I would start with an enum and a table of allowed transitions, one transitionTo method that throws on anything else, and no public setter. If states had substantially different behaviour, different fees or side effects, I would use the State pattern, with the payment delegating to a state object that returns the next state. A workflow engine I would keep for long-running flows with timers and human steps, like chargebacks; for this it is operational weight with little benefit.\n\nThe double capture is a race, and no in-memory pattern fixes it, because two instances each hold their own copy of the payment. I would make the database arbitrate, with a conditional update on the expected status or an optimistic lock with a version column, so only one request wins. And the call to the processor needs an idempotency key derived from the payment, so that even a duplicate that slips through results in one capture. Finally, I would record every transition in an append-only history, which is what lets us reconcile with the processor later.',
    followUps: [
      {
        prompt: 'The capture call to the processor times out. You do not know whether the capture happened. What state is the payment in, and what happens next?',
        difficulty: 'advanced',
        keyPoints: [
          'Do not mark it captured or failed; introduce an explicit pending or unknown state such as `CAPTURE_PENDING`',
          'Resolve by querying the processor or retrying with the same idempotency key, which is safe',
          'A reconciliation job settles payments left pending, using the processor\'s records as evidence',
          'Clients see the pending state honestly instead of a guess',
        ],
        modelAnswer:
          'Neither captured nor failed, because either could be wrong. I would add an explicit state such as CAPTURE_PENDING, entered before the call. After a timeout the payment stays there, and I resolve it by retrying the capture with the same idempotency key, which the processor deduplicates, or by querying the processor for the payment. Anything still pending after a while is picked up by reconciliation against the processor\'s settlement data. The point is to model uncertainty as a state rather than hide it behind a guess.',
      },
      {
        prompt: 'Six months later the lifecycle has grown to fourteen states with chargebacks, partial refunds and deadlines measured in days. Does your choice still hold?',
        difficulty: 'expert',
        keyPoints: [
          'Re-evaluate: timers, deadlines and multi-day waits push towards durable orchestration',
          'Separate the core payment state, which stays simple and local, from long-running processes such as disputes, which can be their own state machines or workflows',
          'A workflow engine brings durable timers, retries and visibility but adds infrastructure, versioning of running workflows and new failure modes',
          'Migrate incrementally: new processes on the new model, existing payments unchanged',
        ],
        modelAnswer:
          'Probably not as a single table. When states involve waiting days for a deadline, the hard part is no longer validating transitions but driving them: timers, reminders, escalation. I would first split the model. The payment itself keeps a small lifecycle. A chargeback or a partial refund becomes its own process with its own states that refers to the payment. For those long-running processes a workflow engine, or at least a persisted state machine with a scheduler, starts to pay off, because durable timers and visibility into stuck instances matter. I would weigh that against the cost of operating the engine and of versioning workflows that are already running, and move new process types first rather than migrating live payments.',
      },
    ],
    prerequisites: ['State pattern', 'Optimistic locking', 'Idempotency keys'],
    versions: [],
    references: [
      { title: 'Design Patterns (Gamma, Helm, Johnson, Vlissides)', kind: 'book', locator: 'Chapter 5, State' },
      { title: 'Refactoring.Guru: State', url: 'https://refactoring.guru/design-patterns/state', kind: 'article' },
      { title: 'Jakarta Persistence 3.1 specification', url: 'https://jakarta.ee/specifications/persistence/3.1/jakarta-persistence-spec-3.1', kind: 'spec', locator: 'Section 3.4, Locking and Concurrency (3.4.1 Optimistic Locking, 3.4.2 Version Attributes, 3.4.5 OptimisticLockException)' },
    ],
    estimatedSeconds: 600,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['explanation', 'rubric', 'references', 'claims'], limitations: 'The Jakarta Persistence 3.1 locking sections were checked by their headings only. The conditional-update and idempotency-key advice is design judgement; the Gang of Four State chapter was not checked. No code in the item.', fingerprint: 'c4f8e770aaf22d03' },
  },
])
