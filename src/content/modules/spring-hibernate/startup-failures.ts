import { code, defineQuestions } from '@/content/define'

/**
 * Part 7B Spring Boot start-up failure questions. Output exhibits are real Spring Boot 4.2.0
 * output on JDK 21.0.5 from docs/verification/part7b/spring-startup/ (record:
 * spring-startup.md), labelled "observed" or "trimmed from observed".
 */
export default defineQuestions('spring-hibernate', 'container-proxies', [
  {
    id: 'spring-container-050',
    tags: ['startup-failure', 'circular-dependency', 'failure-analyzer', 'constructor-injection', 'lazy'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'Orders and payments that need each other at start-up',
    prompt:
      'After a refactoring, a Spring Boot 4.2 service fails to start with the output below. The two classes are shown in the second exhibit. A colleague proposes adding `spring.main.allow-circular-references=true`, because the Action mentions it.\n\nWhich change should you make?',
    exhibits: [
      {
        id: 'startup-output',
        kind: 'code',
        title:
          'Start-up output (trimmed from observed: Spring Boot 4.2.0, JDK 21.0.5; INFO lines omitted; cause: lines printed by main)',
        language: 'plaintext',
        code: "2026-12-12T11:27:29.699+02:00  WARN 10620 --- [           main] s.c.a.AnnotationConfigApplicationContext : Exception encountered during context initialization - cancelling refresh attempt: org.springframework.beans.factory.UnsatisfiedDependencyException: Error creating bean with name 'orderService' defined in file [<project>\\target\\classes\\academy\\verification\\startup\\cycle\\OrderService.class]: Unsatisfied dependency expressed through constructor parameter 0: Error creating bean with name 'paymentService' defined in file [<project>\\target\\classes\\academy\\verification\\startup\\cycle\\PaymentService.class]: Unsatisfied dependency expressed through constructor parameter 0: Error creating bean with name 'orderService': Requested bean is currently in creation: Is there an unresolvable circular reference or an asynchronous initialization dependency?\n\n***************************\nAPPLICATION FAILED TO START\n***************************\n\nDescription:\n\nThe dependencies of some of the beans in the application context form a cycle:\n\n┌─────┐\n|  orderService defined in file [<project>\\target\\classes\\academy\\verification\\startup\\cycle\\OrderService.class]\n↑     ↓\n|  paymentService defined in file [<project>\\target\\classes\\academy\\verification\\startup\\cycle\\PaymentService.class]\n└─────┘\n\n\nAction:\n\nRelying upon circular references is discouraged and they are prohibited by default. Update your application to remove the dependency cycle between beans. As a last resort, it may be possible to break the cycle automatically by setting spring.main.allow-circular-references to true.\n\ncause: org.springframework.beans.factory.UnsatisfiedDependencyException\ncause: org.springframework.beans.factory.UnsatisfiedDependencyException\ncause: org.springframework.beans.factory.BeanCurrentlyInCreationException",
      },
      {
        id: 'services',
        kind: 'code',
        title: 'The two services (as run)',
        language: 'java',
        code: code`
          @Service
          public class OrderService {
              private final PaymentService payments;

              public OrderService(PaymentService payments) {
                  this.payments = payments;
              }

              public String place(String orderId) {
                  return payments.charge(orderId);
              }

              public void markPaid(String orderId) {
              }
          }

          @Service
          public class PaymentService {
              private final OrderService orders;

              public PaymentService(OrderService orders) {
                  this.orders = orders;
              }

              public String charge(String orderId) {
                  orders.markPaid(orderId);
                  return "charged " + orderId;
              }
          }
        `,
      },
    ],
    options: [
      {
        id: 'allow-circular',
        text: 'Set `spring.main.allow-circular-references=true`, as the Action suggests as a last resort.',
        rationale:
          'For this constructor cycle it does nothing: run with the flag, the same service still failed, with the Action "Despite circular references being allowed, the dependency cycle between beans could not be broken." Even where it works (field injection) it only lets the container inject a half-initialized bean; the cycle stays.',
      },
      {
        id: 'lazy',
        text: "Annotate `PaymentService`'s constructor parameter with `@Lazy`, so the container injects a proxy for `OrderService`.",
        rationale:
          'It starts (observed: the injected object was `OrderService$$SpringCGLIB$$0`), but the cycle is unchanged. The proxy resolves the real bean on first call, so wiring problems move from start-up to run time, and the coupling that caused the cycle stays to attract the next one.',
      },
      {
        id: 'field-injection',
        text: 'Switch both services to `@Autowired` fields, because only constructor injection forms an unresolvable cycle.',
        rationale:
          'Observed: the field-injected version fails too, with the same cycle analysis, because circular references are prohibited by default. It starts only with the allow flag as well, which hides the cycle and gives up immutable, testable constructors.',
      },
      {
        id: 'break-cycle',
        text: 'Let `charge` report the outcome and have `OrderService` mark the order paid itself, so only `OrderService` depends on `PaymentService`.',
        rationale:
          'Correct. The cycle exists because payment code calls back into order code. Moving that step to the caller (or publishing a payment-completed event for an order-status component) leaves one direction of dependency, so the default settings start the application.',
      },
    ],
    answer: 'break-cycle',
    explanation:
      '**Reading the output.** The Description draws the cycle: `orderService` needs `paymentService` through constructor parameter 0 and `paymentService` needs `orderService` the same way. The WARN line ends in "Requested bean is currently in creation", and the printed cause chain ends in `BeanCurrentlyInCreationException`, which the Spring Framework reference names for exactly this case: two beans that require each other through constructors.\n\n**Why not the workarounds.**\n\n- `spring.main.allow-circular-references=true` was tried on this code: it still failed, because no bean in a constructor cycle can be created first. Spring Boot prohibits circular references by default since 2.6; the flag re-enables the old behaviour of injecting a bean that is not yet fully initialized, which works only for field or setter injection and hides the cycle.\n- `@Lazy` on one parameter makes it start by injecting a lazy-resolution proxy. The Spring `@Lazy` Javadoc warns that such a proxy is always injected and a missing target appears only "through an exception on invocation". The cycle and its coupling remain.\n- Field injection fails the same way by default and only starts with the flag.\n\n**The fix.** Remove one direction of the dependency. Here `PaymentService` should not know about orders: it charges and returns a result, and `OrderService` records that the order is paid. If several components must react to a payment, publish an event instead of calling back.',
    productionImplications:
      'Cycles usually appear in refactorings that move a method to the "wrong" class. Breaking them at the design level keeps start-up failures as a safety net for the next one; the allow flag or `@Lazy` removes that net for the whole application or the injection point. A context-loading test in the build catches the cycle before deployment.',
    misconceptions: [
      {
        claim: 'If the application starts with `@Lazy`, the circular dependency is resolved.',
        correction:
          'It is deferred, not resolved. The proxy is resolved on first call, and the two classes still depend on each other.',
      },
      {
        claim: '`spring.main.allow-circular-references=true` makes any cycle work.',
        correction:
          'It cannot help a constructor cycle (observed failing on Boot 4.2.0), and for field or setter cycles it works by injecting a partly initialized bean.',
      },
    ],
    modelAnswer:
      'The report shows a constructor cycle between orderService and paymentService, and the root exception is BeanCurrentlyInCreationException. I would not use the allow-circular-references flag, which does nothing for constructor cycles and otherwise injects a half-built bean, nor @Lazy, which only injects a proxy and moves wiring problems to the first call. I would remove the back-call: PaymentService charges and returns a result, and OrderService marks the order paid, or I would publish a payment event. Then there is one direction of dependency and the defaults work.',
    followUps: [
      {
        prompt:
          'Three teams each need to react when a payment completes. How would you avoid both the cycle and a `PaymentService` that knows all three?',
        difficulty: 'advanced',
        keyPoints: [
          'PaymentService publishes a PaymentCompleted application event (or a message after commit)',
          'Each team adds a listener; PaymentService depends on none of them',
          'Use transactional event listeners or an outbox if the reaction must follow the commit',
        ],
      },
    ],
    prerequisites: ['Constructor injection', 'Spring bean creation', 'Spring Boot failure analysis'],
    versions: [
      {
        tech: 'Spring Boot',
        range: '2.6+',
        note: 'Circular references prohibited by default since 2.6; output captured on 4.2.0.',
      },
      { tech: 'Java', range: '17 to 25' },
    ],
    references: [
      {
        title: 'Spring Framework reference: Dependency Resolution Process (circular dependencies)',
        url: 'https://docs.spring.io/spring-framework/reference/core/beans/dependencies/factory-collaborators.html#beans-dependency-resolution',
        kind: 'official',
      },
      {
        title: 'Spring Boot reference: Startup Failure',
        url: 'https://docs.spring.io/spring-boot/reference/features/spring-application.html#features.spring-application.startup-failure',
        kind: 'official',
      },
      {
        title: 'Spring Boot 2.6 release notes: Circular References Prohibited by Default',
        url: 'https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-2.6-Release-Notes#circular-references-prohibited-by-default',
        kind: 'official',
      },
      {
        title: 'Spring Framework Javadoc: @Lazy',
        url: 'https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/context/annotation/Lazy.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 180,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked by an independent model against the JDK 21 jstack, jcmd and Thread.State docs, the Spring Boot reference and Framework docs, Kleppmann (2016) and the Chubby paper; exhibits matched line by line to the recorded JDK 21.0.5 and Spring Boot 4.2.0 output. Findings applied and re-reviewed. No human expert review.',
      fingerprint: '65106bb6ae1b3f25',
    },
  },
  {
    id: 'spring-container-051',
    tags: ['startup-failure', 'missing-bean', 'conditional-on-property', 'condition-evaluation-report', 'lazy'],
    difficulty: 'intermediate',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'A tax client bean that cannot be found in a new environment',
    prompt:
      'A checkout service starts on developer machines but fails in a new staging environment. The only `TaxRateClient` implementation in the code is `HttpTaxRateClient`, annotated `@Component` and `@ConditionalOnProperty(name = "tax.client.enabled", havingValue = "true")`. You have the failure report and a second run with `--debug`.\n\nWhat is the cause, and what should you change?',
    exhibits: [
      {
        id: 'startup-output',
        kind: 'code',
        title: 'Start-up output (trimmed from observed: Spring Boot 4.2.0, JDK 21.0.5; cause: lines printed by main)',
        language: 'plaintext',
        code: "2026-12-12T11:27:48.223+02:00  WARN 12380 --- [           main] s.c.a.AnnotationConfigApplicationContext : Exception encountered during context initialization - cancelling refresh attempt: org.springframework.beans.factory.UnsatisfiedDependencyException: Error creating bean with name 'checkoutService' defined in file [<project>\\target\\classes\\academy\\verification\\startup\\missing\\CheckoutService.class]: Unsatisfied dependency expressed through constructor parameter 0: No qualifying bean of type 'academy.verification.startup.missing.TaxRateClient' available: expected at least 1 bean which qualifies as autowire candidate. Dependency annotations: {}\n\n***************************\nAPPLICATION FAILED TO START\n***************************\n\nDescription:\n\nParameter 0 of constructor in academy.verification.startup.missing.CheckoutService required a bean of type 'academy.verification.startup.missing.TaxRateClient' that could not be found.\n\n\nAction:\n\nConsider defining a bean of type 'academy.verification.startup.missing.TaxRateClient' in your configuration.\n\ncause: org.springframework.beans.factory.UnsatisfiedDependencyException\ncause: org.springframework.beans.factory.NoSuchBeanDefinitionException",
      },
      {
        id: 'debug-output',
        kind: 'code',
        title: 'Condition evaluation report, negative matches (excerpt, observed: same run with --debug)',
        language: 'plaintext',
        code: "   HttpTaxRateClient:\n      Did not match:\n         - @ConditionalOnProperty (tax.client.enabled=true) did not find property 'tax.client.enabled' (OnPropertyCondition)",
      },
    ],
    options: [
      {
        id: 'missing-annotation',
        text: '`HttpTaxRateClient` is outside the scanned packages or lacks a stereotype annotation; add `@Component` or a `@ComponentScan`.',
        rationale:
          'The debug report lists `HttpTaxRateClient` as evaluated and rejected, so it was found by scanning. It was skipped because its condition did not match.',
      },
      {
        id: 'property-unset',
        text: '`tax.client.enabled` is not set in staging, so the conditional client was skipped; set it there, or define what `TaxRateClient` should be when it is off.',
        rationale:
          'Correct. The negative match says `@ConditionalOnProperty (tax.client.enabled=true) did not find property \'tax.client.enabled\'`. Set the property in the staging configuration, and if "off" is a valid state, provide a fallback bean for it (or make `CheckoutService` conditional too).',
      },
      {
        id: 'lazy',
        text: 'Mark the constructor parameter `@Lazy`, so the service starts and the client is resolved when it is first needed.',
        rationale:
          'The service would start with a lazy-resolution proxy that has no target; the Spring `@Lazy` Javadoc says a missing target is found only through an exception on invocation, so the first checkout fails in production instead of the deployment failing in staging.',
      },
      {
        id: 'allow-circular',
        text: 'Set `spring.main.allow-circular-references=true`; the client depends indirectly on `CheckoutService`, so it cannot be created first.',
        rationale:
          'Nothing in the report suggests a cycle: the root is `NoSuchBeanDefinitionException` and the Description says the bean "could not be found". The flag would change nothing, and for real cycles it is not a fix either.',
      },
    ],
    answer: 'property-unset',
    explanation:
      '**The report.** The failure analyzer says that constructor parameter 0 of `CheckoutService` needs a `TaxRateClient` and none exists, and the cause chain ends in `NoSuchBeanDefinitionException`. It does not mention the conditional implementation. The Spring Boot reference documents `--debug` for the full conditions report (it recommends it mainly when no failure analyzer handles the failure, but the report helps here too).\n\n**The debug run.** `HttpTaxRateClient` appears under negative matches with the reason: `@ConditionalOnProperty (tax.client.enabled=true) did not find property \'tax.client.enabled\'`. The developer machines have the property; staging does not.\n\n**The fix.** Set `tax.client.enabled=true` in the staging configuration if the real client is wanted there. Then decide what "off" should mean: if it is a supported state, provide an explicit fallback `TaxRateClient` (for example `@ConditionalOnProperty(..., havingValue = "false", matchIfMissing = true)`) or make `CheckoutService` conditional as well, so the context is consistent either way.\n\n**Not fixes.** `@Lazy` on the parameter or an optional injection point lets the application start without a client and moves the failure to the first checkout. `spring.main.allow-circular-references` is irrelevant here: there is no cycle, and for a real cycle it hides the problem rather than fixing it.',
    productionImplications:
      'Feature flags implemented with conditional beans create configurations that were never started together. A start-up failure in staging is the cheap outcome; a lazy proxy or an optional dependency that turns it into a run-time failure is the expensive one. Keep a context-loading test per deployed profile so every combination of flags that ships has started at least once in the build.',
    misconceptions: [
      {
        claim: '"Could not be found" means the class is not on the classpath or not annotated.',
        correction:
          'A class can be scanned and still excluded by a condition. The condition evaluation report lists such classes under negative matches with the reason.',
      },
      {
        claim: 'Making the dependency lazy or optional is a safe way to get the service running.',
        correction: 'It removes the start-up check and fails at the first call instead, in production.',
      },
    ],
    modelAnswer:
      'The only TaxRateClient is conditional on tax.client.enabled=true, and the debug report shows the condition did not match because staging does not set the property, so the bean was never registered and CheckoutService cannot be created. I would set the property in staging and, if disabling is a valid state, add an explicit fallback bean for the off case. I would not use @Lazy or an optional dependency, which would just move the failure to the first checkout.',
    followUps: [
      {
        prompt:
          'How would you make sure every flag combination you deploy has been started at least once before it reaches an environment?',
        difficulty: 'intermediate',
        keyPoints: [
          "A context-loading test (@SpringBootTest) per deployed profile with that profile's properties",
          'Or ApplicationContextRunner tests that load the configuration with each flag value',
          'Fail the build on any start-up failure',
        ],
      },
    ],
    prerequisites: ['Component scanning', 'Conditional beans', 'Spring Boot failure analysis'],
    versions: [{ tech: 'Spring Boot', range: '2.x to 4.x', note: 'Output captured on 4.2.0.' }],
    references: [
      {
        title: 'Spring Boot reference: Startup Failure (FailureAnalyzers and the debug conditions report)',
        url: 'https://docs.spring.io/spring-boot/reference/features/spring-application.html#features.spring-application.startup-failure',
        kind: 'official',
      },
      {
        title: 'Spring Framework Javadoc: @Lazy',
        url: 'https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/context/annotation/Lazy.html',
        kind: 'official',
      },
      {
        title: 'Spring Boot Javadoc: @ConditionalOnProperty',
        url: 'https://docs.spring.io/spring-boot/api/java/org/springframework/boot/autoconfigure/condition/ConditionalOnProperty.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 150,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked by an independent model against the JDK 21 jstack, jcmd and Thread.State docs, the Spring Boot reference and Framework docs, Kleppmann (2016) and the Chubby paper; exhibits matched line by line to the recorded JDK 21.0.5 and Spring Boot 4.2.0 output. Findings applied and re-reviewed. No human expert review.',
      fingerprint: '2acc920a4ab43c55',
    },
  },
])
